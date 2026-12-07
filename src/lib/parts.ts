// Teilelisten der Sets laden und zu einer Steine-Übersicht zusammenfassen.
import type { Manufacturer } from '../data/manufacturers';
import type { AltModel, BrickSet, PartLot, PartsList, SetStatus } from '../types';
import { getSettings, notifyChange, storePromise } from './db';
import { basePart } from './partnum';
import staticCats from '../data/rb-categories.json';
import { RebrickableError, fetchAlternates, fetchCategories, fetchSetParts, toSetNum } from './rebrickable';

/** Für welche Sets es automatische Teilelisten gibt (Rebrickable kennt LEGO und Duplo). */
export function partsAvailable(set: BrickSet, m: Manufacturer): boolean {
  return m.dataSource === 'rebrickable' && !!set.setNumber.trim();
}

/** Teileliste und Bauideen eines Sets laden und speichern. */
export async function loadParts(set: BrickSet, key?: string): Promise<PartsList> {
  const k = key ?? (await getSettings()).rebrickableKey;
  if (!k) throw new RebrickableError('Für Teilelisten wird ein kostenloser Rebrickable-Schlüssel benötigt (Einstellungen).');
  const setNum = toSetNum(set.setNumber);
  const lots = await fetchSetParts(setNum, k);
  let alternates: AltModel[] = [];
  try {
    alternates = await fetchAlternates(setNum, k);
  } catch (e) {
    if (e instanceof RebrickableError && /ungültig/.test(e.message)) throw e;
    /* Bauideen sind optional */
  }
  const s = await storePromise;
  const now = Date.now();
  const list: PartsList = {
    id: set.id,
    setId: set.id,
    source: 'rebrickable',
    setNum,
    lots,
    alternates,
    fetchedAt: now,
    updatedAt: now,
  };
  await s.parts.put(list);
  notifyChange();
  return list;
}

/** Nach dem Speichern eines Sets im Hintergrund laden, wenn möglich und noch nicht vorhanden. */
export async function loadPartsInBackground(set: BrickSet, m: Manufacturer) {
  if (!partsAvailable(set, m)) return;
  const { rebrickableKey } = await getSettings();
  if (!rebrickableKey) return;
  const s = await storePromise;
  const have = await s.parts.get(set.id);
  if (have && have.setNum === toSetNum(set.setNumber)) return;
  try {
    await loadParts(set, rebrickableKey);
  } catch {
    /* still: kann in der Set-Ansicht erneut versucht werden */
  }
}

/** Alle fehlenden Teilelisten nacheinander laden. */
export async function loadMissingParts(
  sets: { set: BrickSet; m: Manufacturer }[],
  onProgress: (done: number, total: number, current?: string) => void,
  signal?: AbortSignal,
): Promise<{ loaded: number; failed: { set: BrickSet; error: string }[] }> {
  const { rebrickableKey } = await getSettings();
  if (!rebrickableKey) throw new RebrickableError('Für Teilelisten wird ein kostenloser Rebrickable-Schlüssel benötigt (Einstellungen).');
  const s = await storePromise;
  const todo: BrickSet[] = [];
  for (const { set, m } of sets) {
    if (!partsAvailable(set, m)) continue;
    const have = await s.parts.get(set.id);
    if (!have || have.setNum !== toSetNum(set.setNumber)) todo.push(set);
  }
  const failed: { set: BrickSet; error: string }[] = [];
  let loaded = 0;
  for (let i = 0; i < todo.length; i++) {
    if (signal?.aborted) break;
    onProgress(i, todo.length, todo[i].name);
    try {
      await loadParts(todo[i], rebrickableKey);
      loaded++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Fehler';
      if (/ungültig/.test(msg)) throw e;
      failed.push({ set: todo[i], error: msg });
    }
  }
  onProgress(todo.length, todo.length);
  return { loaded, failed };
}

// --- Zusammenfassung ---

export { basePart };

export interface MergedLot extends PartLot {
  /** In welchen Sets der Posten steckt und wie oft */
  sets: { setId: string; qty: number }[];
}

export interface Inventory {
  lots: MergedLot[];
  totalQty: number;
  setCount: number;
}

/** Sets, deren Steine frei zum Bauen sind. */
export const FREE_STATUS: SetStatus[] = ['zerlegt'];

export function mergeInventory(lists: PartsList[], setIds?: Set<string>): Inventory {
  const map = new Map<string, MergedLot>();
  let totalQty = 0;
  let setCount = 0;
  for (const list of lists) {
    if (setIds && !setIds.has(list.setId)) continue;
    setCount++;
    for (const lot of list.lots) {
      if (lot.qty <= 0) continue;
      const id = `${basePart(lot.part)}|${lot.colorId}`;
      let m = map.get(id);
      if (!m) {
        m = { ...lot, qty: 0, spare: undefined, sets: [] };
        map.set(id, m);
      }
      m.qty += lot.qty;
      m.sets.push({ setId: list.setId, qty: lot.qty });
      if (!m.img && lot.img) m.img = lot.img;
      totalQty += lot.qty;
    }
  }
  const lots = [...map.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
  return { lots, totalQty, setCount };
}

/** Häufigste Farben (nach Stückzahl). */
export function topColors(
  lots: PartLot[],
  n = 14,
): {
  colorId: number;
  color: string;
  rgb: string;
  trans?: boolean;
  qty: number;
}[] {
  const map = new Map<
    number,
    {
      colorId: number;
      color: string;
      rgb: string;
      trans?: boolean;
      qty: number;
    }
  >();
  for (const l of lots) {
    const c = map.get(l.colorId) ?? {
      colorId: l.colorId,
      color: l.color,
      rgb: l.rgb,
      trans: l.trans,
      qty: 0,
    };
    c.qty += l.qty;
    map.set(l.colorId, c);
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, n);
}

// --- Kategorien (pro Gerät zwischengespeichert, nicht abgeglichen) ---
const CAT_KEY = 'rb-categories';
const CAT_MAX_AGE = 30 * 24 * 3600 * 1000;
/** Kategorien aus dem öffentlichen Rebrickable-Download, falls kein Schlüssel da ist */
const STATIC_CATS = staticCats as Record<number, string>;

export async function getCategories(): Promise<Record<number, string>> {
  const s = await storePromise;
  const row = (await s.kv.get(CAT_KEY))?.value as { at: number; map: Record<number, string> } | undefined;
  if (row && Date.now() - row.at < CAT_MAX_AGE) return row.map;
  const { rebrickableKey } = await getSettings();
  if (!rebrickableKey) return row?.map ?? STATIC_CATS;
  try {
    const map = await fetchCategories(rebrickableKey);
    await s.kv.put({ id: CAT_KEY, value: { at: Date.now(), map } });
    return map;
  } catch {
    return row?.map ?? STATIC_CATS;
  }
}

// Deutsche Namen für die häufigsten Kategorien und Farben (Rebrickable liefert Englisch).
const CAT_DE: Record<string, string> = {
  Bricks: 'Steine',
  'Bricks Sloped': 'Dachsteine',
  'Bricks Curved': 'Bogensteine',
  'Bricks Round and Cones': 'Runde Steine & Kegel',
  'Bricks Special': 'Spezialsteine',
  'Bricks Wedged': 'Keilsteine',
  Plates: 'Platten',
  'Plates Round Curved and Dishes': 'Runde Platten',
  'Plates Special': 'Spezialplatten',
  'Plates Angled': 'Schräge Platten',
  Tiles: 'Fliesen',
  'Tiles Round and Curved': 'Runde Fliesen',
  'Tiles Special': 'Spezialfliesen',
  'Tiles Printed': 'Bedruckte Fliesen',
  Baseplates: 'Grundplatten',
  'Windows and Doors': 'Fenster & Türen',
  'Minifig Accessories': 'Minifiguren-Zubehör',
  'Minifig Heads': 'Minifiguren-Köpfe',
  'Minifig Upper Body': 'Minifiguren-Oberkörper',
  'Minifig Lower Body': 'Minifiguren-Beine',
  'Minifig Headwear': 'Minifiguren-Kopfbedeckung',
  Plants: 'Pflanzen',
  'Plants & Trees': 'Pflanzen & Bäume',
  'Plates Wedged': 'Keilplatten',
  Minifigs: 'Minifiguren',
  'Windscreens and Fuselage': 'Windschutzscheiben',
  'Technic Special': 'Technic-Sonderteile',
  'Hinges, Arms and Turntables': 'Scharniere & Drehteller',
  Wheels: 'Räder',
  'Wheels and Tyres': 'Räder & Reifen',
  Tyres: 'Reifen',
  'Technic Beams': 'Technic-Balken',
  'Technic Pins': 'Technic-Pins',
  'Technic Axles': 'Technic-Achsen',
  'Technic Connectors': 'Technic-Verbinder',
  'Technic Gears': 'Technic-Zahnräder',
  'Technic Bushes': 'Technic-Buchsen',
  'Technic Bricks': 'Technic-Steine',
  'Technic Panels': 'Technic-Paneele',
  Panels: 'Paneele',
  'Bars, Ladders and Fences': 'Stangen, Leitern & Zäune',
  'Transportation - Land': 'Fahrzeugteile',
  Supports: 'Stützen',
  Containers: 'Behälter',
  Flags: 'Fahnen',
  'Flags, Signs, Plastics and Cloth': 'Fahnen, Schilder & Stoff',
  Stickers: 'Aufkleber',
  'Clips and Bars': 'Clips & Stangen',
  Duplo: 'Duplo',
  'Duplo, Quatro and Primo': 'Duplo',
  Rock: 'Felsen',
  'Non-LEGO': 'Fremdteile',
  Other: 'Sonstiges',
};
export const categoryName = (map: Record<number, string>, id?: number) => {
  if (!id) return 'Sonstiges';
  const en = map[id];
  return en ? (CAT_DE[en] ?? en) : `Kategorie ${id}`;
};

const COLOR_DE: Record<string, string> = {
  Black: 'Schwarz',
  White: 'Weiß',
  Red: 'Rot',
  Blue: 'Blau',
  Yellow: 'Gelb',
  Green: 'Grün',
  'Bright Green': 'Hellgrün',
  'Dark Green': 'Dunkelgrün',
  'Light Bluish Gray': 'Hellgrau',
  'Dark Bluish Gray': 'Dunkelgrau',
  'Light Gray': 'Hellgrau (alt)',
  'Dark Gray': 'Dunkelgrau (alt)',
  Tan: 'Beige',
  'Dark Tan': 'Dunkelbeige',
  'Reddish Brown': 'Rotbraun',
  Brown: 'Braun',
  'Dark Brown': 'Dunkelbraun',
  Orange: 'Orange',
  'Dark Orange': 'Dunkelorange',
  'Dark Red': 'Dunkelrot',
  'Dark Blue': 'Dunkelblau',
  'Medium Blue': 'Mittelblau',
  'Dark Azure': 'Azurblau',
  'Medium Azure': 'Hellazur',
  Lime: 'Limette',
  'Olive Green': 'Olivgrün',
  'Sand Green': 'Sandgrün',
  'Sand Blue': 'Sandblau',
  Pink: 'Rosa',
  'Bright Pink': 'Pink',
  'Dark Pink': 'Dunkelpink',
  Magenta: 'Magenta',
  'Medium Lavender': 'Lavendel',
  Lavender: 'Hell-Lavendel',
  'Dark Purple': 'Dunkellila',
  'Bright Light Orange': 'Hellorange',
  'Bright Light Yellow': 'Hellgelb',
  'Pearl Gold': 'Perlgold',
  'Flat Silver': 'Silber',
  'Metallic Silver': 'Metallsilber',
  'Medium Nougat': 'Nougat',
  Nougat: 'Hell-Nougat',
  'Light Nougat': 'Hautfarbe',
  'Trans-Clear': 'Transparent',
  'Trans-Black': 'Transparent Schwarz',
  'Trans-Red': 'Transparent Rot',
  'Trans-Light Blue': 'Transparent Hellblau',
  'Trans-Dark Blue': 'Transparent Blau',
  'Trans-Yellow': 'Transparent Gelb',
  'Trans-Orange': 'Transparent Orange',
  'Trans-Green': 'Transparent Grün',
  'Trans-Neon Green': 'Transparent Neongrün',
  'Trans-Brown': 'Transparent Braun',
  'Trans-Medium Blue': 'Transparent Mittelblau',
  'Trans-Dark Pink': 'Transparent Pink',
  'Trans-Purple': 'Transparent Lila',
  'Light Aqua': 'Hell-Aqua',
  Coral: 'Koralle',
  'Dark Turquoise': 'Dunkeltürkis',
  'Medium Green': 'Mittelgrün',
  'Light Yellow': 'Hellgelb (alt)',
  'Yellowish Green': 'Gelbgrün',
  'Dark Nougat': 'Dunkel-Nougat',
  'Pearl Dark Gray': 'Perl-Dunkelgrau',
  'Very Light Bluish Gray': 'Sehr Hellgrau',
  'Royal Blue': 'Königsblau',
  'Glow In Dark White': 'Leuchtweiß',
  Aqua: 'Aqua',
  'Bright Light Blue': 'Hellblau',
};
export const colorName = (en: string) => COLOR_DE[en] ?? en;
