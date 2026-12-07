// Abruf von Set-Daten, Teilelisten und alternativen Modellen (LEGO, Duplo) über die Rebrickable-API.
// Der API-Schlüssel wird nur an rebrickable.com gesendet (und, mit Online-Konto, verschlüsselt abgeglichen).
import type { AltModel, PartLot } from '../types';

import { t } from '../i18n';

export interface RebrickableSet {
  setNum: string;
  name: string;
  year: number;
  pieces: number;
  imageUrl?: string;
  theme?: string;
}

/** Fehler von Rebrickable; code ist unabhängig von der Sprache der Meldung */
export class RebrickableError extends Error {
  constructor(
    message: string,
    readonly code: 'offline' | 'key' | 'notfound' | 'busy' | 'http' = 'http',
    readonly status?: number,
  ) {
    super(message);
  }
}

const API = 'https://rebrickable.com/api/v3';

// Rebrickable erlaubt etwa eine Anfrage pro Sekunde: alle Anfragen laufen nacheinander mit Abstand.
let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;
const GAP_MS = 1100;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function call<T>(path: string, key: string): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      return await callNow<T>(path, key);
    } finally {
      lastCall = Date.now();
    }
  });
  queue = run.catch(() => undefined);
  return run;
}

async function callNow<T>(path: string, key: string, retry = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path.startsWith('https://') ? path : `${API}${path}`, {
      headers: { Authorization: `key ${key}`, Accept: 'application/json' },
    });
  } catch {
    throw new RebrickableError(t('Keine Verbindung zu Rebrickable. Bist du online?'), 'offline');
  }
  if (res.status === 401) throw new RebrickableError(t('Der Rebrickable-Schlüssel ist ungültig.'), 'key', 401);
  if (res.status === 404) throw new RebrickableError(t('Set bei Rebrickable nicht gefunden. Setnummer prüfen.'), 'notfound', 404);
  if (res.status === 429) {
    if (retry) {
      await sleep(3000);
      return callNow<T>(path, key, false);
    }
    throw new RebrickableError(t('Zu viele Anfragen. Bitte kurz warten.'), 'busy', 429);
  }
  if (!res.ok) throw new RebrickableError(t('Rebrickable antwortet mit Fehler {0}.', [res.status]), 'http', res.status);
  return res.json() as Promise<T>;
}

/** Rebrickable-Schlüssel aus eingefügtem Text holen (32 Hex-Zeichen, auch mitten im Text). */
export function extractKey(text: string): string | null {
  const m = text.match(/(?:^|[^0-9a-f])([0-9a-f]{32})(?![0-9a-f])/i);
  return m ? m[1].toLowerCase() : null;
}

export type KeyCheck = 'ok' | 'ungueltig' | 'offline' | 'besetzt' | 'fehler';

/** Prüft einen Schlüssel mit einer kleinen Anfrage (eine Farbe). */
export async function checkKey(key: string, fetchFn: typeof fetch = fetch): Promise<KeyCheck> {
  let res: Response;
  try {
    res = await fetchFn(`${API}/lego/colors/?page_size=1`, { headers: { Authorization: `key ${key}`, Accept: 'application/json' } });
  } catch {
    return 'offline';
  }
  if (res.ok) return 'ok';
  if (res.status === 401 || res.status === 403) return 'ungueltig';
  if (res.status === 429) return 'besetzt';
  return 'fehler';
}

/** Setnummer im Rebrickable-Format („60367“ → „60367-1“). */
export function toSetNum(setNumber: string): string {
  const num = setNumber.trim();
  return /-\d+$/.test(num) ? num : `${num}-1`;
}

export async function lookupSet(setNumber: string, key: string): Promise<RebrickableSet> {
  const setNum = toSetNum(setNumber);
  const s = await call<{ set_num: string; name: string; year: number; num_parts: number; set_img_url: string | null; theme_id: number }>(
    `/lego/sets/${encodeURIComponent(setNum)}/`,
    key,
  );
  let theme: string | undefined;
  try {
    const t = await call<{ name: string }>(`/lego/themes/${s.theme_id}/`, key);
    theme = t.name;
  } catch {
    /* Thema ist optional */
  }
  return {
    setNum: s.set_num,
    name: s.name,
    year: s.year,
    pieces: s.num_parts,
    imageUrl: s.set_img_url ?? undefined,
    theme,
  };
}

interface Page<T> {
  next: string | null;
  results: T[];
}

/** Alle Seiten eines Listen-Endpunkts laden (nur Folgeseiten von rebrickable.com). */
async function all<T>(path: string, key: string, max = 20): Promise<T[]> {
  const out: T[] = [];
  let next: string | null = path;
  for (let i = 0; next && i < max; i++) {
    const page: Page<T> = await call<Page<T>>(next, key);
    out.push(...(page.results ?? []));
    next = page.next && page.next.startsWith(API + '/') ? page.next : null;
  }
  return out;
}

interface RbInvPart {
  part: { part_num: string; name: string; part_cat_id?: number; part_img_url?: string | null };
  color: { id: number; name: string; rgb: string; is_trans?: boolean };
  quantity: number;
  is_spare: boolean;
}

/** Teileliste eines Sets, inklusive Minifiguren-Teile. Ersatzteile werden beim Posten vermerkt. */
export async function fetchSetParts(setNum: string, key: string): Promise<PartLot[]> {
  return toLots(await all<RbInvPart>(`/lego/sets/${encodeURIComponent(setNum)}/parts/?page_size=1000&inc_minifig_parts=1`, key));
}

/** Teileliste eines Fan-Modells (MOC, z. B. „MOC-12345“); null, wenn Rebrickable sie nicht herausgibt. */
export async function fetchMocParts(mocNum: string, key: string): Promise<PartLot[] | null> {
  try {
    return toLots(await all<RbInvPart>(`/lego/mocs/${encodeURIComponent(mocNum)}/parts/?page_size=1000`, key, 5));
  } catch (e) {
    if (e instanceof RebrickableError && (e.code === 'notfound' || e.status === 403)) return null;
    throw e;
  }
}

function toLots(rows: RbInvPart[]): PartLot[] {
  const lots = new Map<string, PartLot>();
  for (const r of rows) {
    if (!r?.part?.part_num || !r.color) continue;
    const id = `${r.part.part_num}|${r.color.id}`;
    let lot = lots.get(id);
    if (!lot) {
      lot = {
        part: r.part.part_num,
        name: r.part.name,
        colorId: r.color.id,
        color: r.color.name,
        rgb: r.color.rgb,
        qty: 0,
      };
      if (r.color.is_trans) lot.trans = true;
      if (r.part.part_img_url) lot.img = r.part.part_img_url;
      if (r.part.part_cat_id) lot.cat = r.part.part_cat_id;
      lots.set(id, lot);
    }
    if (r.is_spare) lot.spare = (lot.spare ?? 0) + r.quantity;
    else lot.qty += r.quantity;
  }
  return [...lots.values()];
}

interface RbAlt {
  set_num: string;
  name: string;
  year?: number;
  num_parts: number;
  moc_img_url?: string | null;
  moc_url?: string | null;
  designer_name?: string | null;
}

/** Alternative Modelle, die sich (fast) nur aus den Teilen dieses Sets bauen lassen. */
export async function fetchAlternates(setNum: string, key: string): Promise<AltModel[]> {
  const rows = await all<RbAlt>(`/lego/sets/${encodeURIComponent(setNum)}/alternates/?page_size=1000`, key, 3);
  return rows
    .filter((r) => r?.set_num && r.name)
    .map((r) => {
      const a: AltModel = { setNum: r.set_num, name: r.name, pieces: r.num_parts };
      if (r.year) a.year = r.year;
      if (r.moc_img_url) a.img = r.moc_img_url;
      if (r.moc_url && /^https:\/\/rebrickable\.com\//.test(r.moc_url)) a.url = r.moc_url;
      if (r.designer_name) a.designer = r.designer_name;
      return a;
    });
}

/** Teile-Kategorien (z. B. „Bricks“, „Plates“) als ID → Name. */
export async function fetchCategories(key: string): Promise<Record<number, string>> {
  const rows = await all<{ id: number; name: string }>('/lego/part_categories/?page_size=1000', key, 2);
  const out: Record<number, string> = {};
  for (const r of rows) out[r.id] = r.name;
  return out;
}
