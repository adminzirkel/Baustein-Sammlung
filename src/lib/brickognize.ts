// Teile-Erkennung per Bild über den kostenlosen Dienst Brickognize (brickognize.com).
// Es werden nur kleine Ausschnitte einzelner Teile geschickt – nie ganze Seiten oder PDFs.
import type { PartLot } from '../types';
import { colorById, colorByName } from './colors';

import { t } from '../i18n';

const ENDPOINT = 'https://api.brickognize.com/predict/parts/';
const PARAMS = 'top_k_items=3&min_similarity_items=0.2&predict_color=true&top_k_colors=3&min_similarity_colors=0.05';

/** Ein Treffer: Teilenummer (BrickLink), Name, Vorschaubild, Ähnlichkeit 0..1 */
export interface BgItem {
  id: string;
  name: string;
  img?: string;
  score: number;
}
/** Eine Farbe (BrickLink-ID und -Name) */
export interface BgColor {
  id: string;
  name: string;
  score: number;
}
export interface BgResult {
  items: BgItem[];
  colors: BgColor[];
}

export class BrickognizeError extends Error {}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Abgebrochen', 'AbortError'));
    });
  });

function parse(json: unknown): BgResult {
  const j = (json ?? {}) as { items?: unknown[]; colors?: unknown[] };
  const items: BgItem[] = [];
  for (const raw of j.items ?? []) {
    const it = raw as Record<string, unknown>;
    if (typeof it.id !== 'string' || !it.id) continue;
    items.push({
      id: it.id,
      name: typeof it.name === 'string' ? it.name : it.id,
      img: typeof it.img_url === 'string' && /^https:\/\//.test(it.img_url) ? it.img_url : undefined,
      score: typeof it.score === 'number' ? it.score : 0,
    });
  }
  const colors: BgColor[] = [];
  for (const raw of j.colors ?? []) {
    const c = raw as Record<string, unknown>;
    if (typeof c.name !== 'string') continue;
    colors.push({ id: String(c.id ?? ''), name: c.name, score: typeof c.score === 'number' ? c.score : 0 });
  }
  colors.sort((a, b) => b.score - a.score);
  return { items: items.slice(0, 3), colors: colors.slice(0, 3) };
}

/** Erkennt ein Teil auf einem Bild. Wiederholt bei Überlastung bis zu dreimal. */
export async function recognizePart(image: Blob, signal?: AbortSignal, fetchFn: typeof fetch = fetch): Promise<BgResult> {
  for (let attempt = 0; ; attempt++) {
    const form = new FormData();
    form.append('query_image', image, 'teil.jpg');
    let res: Response;
    try {
      res = await fetchFn(`${ENDPOINT}?${PARAMS}`, { method: 'POST', body: form, signal });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      if (attempt < 2) {
        await sleep(2000 * (attempt + 1), signal);
        continue;
      }
      throw new BrickognizeError(t('Die Teile-Erkennung ist gerade nicht erreichbar. Bitte später weitermachen.'));
    }
    if (res.ok) return parse(await res.json());
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      const wait = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(wait) && wait > 0 ? Math.min(wait, 30) * 1000 : 3000 * 2 ** attempt, signal);
      continue;
    }
    if (res.status === 429)
      throw new BrickognizeError(t('Die Teile-Erkennung ist gerade überlastet. Bitte in ein paar Minuten weitermachen.'));
    throw new BrickognizeError(t('Die Teile-Erkennung hat einen Fehler gemeldet ({0}).', [res.status]));
  }
}

// Kategorie (Rebrickable-ID) aus dem englischen Teilenamen ableiten
const CAT_RULES: [RegExp, number][] = [
  [/^Baseplate/, 1],
  [/^(Plate, Round|Dish)/, 21],
  [/^Wedge, Plate/, 49],
  [/^(Plate, Modified|Bracket)/, 9],
  [/^Plate\b/, 14],
  [/^Tile, Round/, 67],
  [/^Tile, (Modified|Decorated)/, 15],
  [/^Tile\b/, 19],
  [/^(Slope, Curved|Arch)/, 37],
  [/^Slope\b/, 3],
  [/^Wedge\b/, 6],
  [/^(Brick, Round|Cone|Cylinder)/, 20],
  [/^Brick, (Modified|Decorated)/, 5],
  [/^Brick\b/, 11],
  [/^Technic, Pin/, 53],
  [/^Technic, Axle/, 46],
  [/^Technic, (Liftarm|Beam)/, 51],
  [/^Technic, Gear/, 52],
  [/^Technic, Brick/, 8],
  [/^Technic/, 26],
  [/^Minifigure, Head\b/, 59],
  [/^Minifigure, (Headgear|Hair|Helmet)/, 65],
  [/^Minifigure, (Utensil|Weapon|Shield)/, 27],
  [/^Minifigure/, 13],
  [/^(Plant|Tree|Flower)/, 76],
  [/^(Door|Window|Glass for|Shutter)/, 16],
  [/^Windscreen/, 47],
  [/^Panel/, 23],
  [/^(Bar|Fence|Ladder|Antenna|Lever)\b/, 32],
  [/^(Hinge|Turntable)/, 18],
  [/^(Wheel|Tire)/, 29],
  [/^(Container|Box|Crate|Barrel)/, 7],
  [/^Flag/, 38],
  [/^Support/, 34],
  [/^Rock/, 33],
  [/^Animal/, 28],
  [/^Duplo/, 4],
];

export function partCategory(name: string): number | undefined {
  for (const [re, id] of CAT_RULES) if (re.test(name)) return id;
  return undefined;
}

/** Erkanntes Teil in einen Teileposten umwandeln; Farbe als Rebrickable-ID oder BrickLink-Name. */
export function toLot(item: BgItem, color: number | BgColor | undefined, qty: number): PartLot {
  const rb = typeof color === 'number' ? colorById(color) : color ? colorByName(color.name) : undefined;
  const fallback = typeof color === 'object' ? color.name : undefined;
  return {
    part: item.id,
    name: item.name,
    colorId: rb?.id ?? -1,
    color: rb?.name ?? fallback ?? 'Unbekannt',
    rgb: rb?.rgb ?? 'B0B0B0',
    trans: rb?.trans || undefined,
    qty,
    img: item.img,
    cat: partCategory(item.name),
  };
}
