// Zwischenstand beim Auslesen einer Teileliste aus der Anleitung: ausgeschnittene
// Teile, Erkennungsergebnisse und Korrekturen. Liegt nur auf diesem Gerät (kv).
import type { PartLot, PartsList } from '../types';
import { toLot, type BgResult } from './brickognize';
import { colorById, colorByName, drawingDistance, rbColors } from './colors';
import type { Store } from './db';
import { basePart } from './partnum';

export interface DraftPart {
  id: string;
  /** Seitenindex (0-basiert) */
  page: number;
  qty: number;
  /** Sicherheit beim Lesen der Mengenangabe */
  conf: number;
  /** Ausschnitt der Zeichnung (JPEG) */
  crop?: Blob;
  /** gemessene Farbe der Zeichnung (Hex ohne #) */
  rgb?: string;
  result?: BgResult;
  error?: string;
  /** gewählter Treffer (Index in result.items) */
  item: number;
  /** gewählte Farbe (Rebrickable-ID) */
  colorId?: number;
  /** Teil bzw. Farbe vom Nutzer bestätigt */
  picked?: boolean;
  colorPicked?: boolean;
  removed?: boolean;
}

export interface PartsDraft {
  setId: string;
  /** erste Anleitung (PDF), aus der gelesen wurde */
  insId: string;
  /** alle gelesenen Seiten (0-basiert) */
  pages: number[];
  /** bei mehrteiligen Anleitungen: Seiten je PDF */
  sources?: { insId: string; pages: number[] }[];
  parts: DraftPart[];
  createdAt: number;
  updatedAt: number;
}

const key = (setId: string) => `pl-draft|${setId}`;

export async function loadDraft(store: Store, setId: string): Promise<PartsDraft | undefined> {
  return (await store.kv.get(key(setId)))?.value as PartsDraft | undefined;
}

export async function saveDraft(store: Store, d: PartsDraft): Promise<void> {
  await store.kv.put({ id: key(d.setId), value: { ...d, updatedAt: Date.now() } });
}

export async function deleteDraft(store: Store, setId: string): Promise<void> {
  await store.kv.delete(key(setId));
}

/** Gewichte für die Farbwahl (an echten Teilelisten abgestimmt). */
const DIST_SCALE = 12; // Farbabstand, der so viel zählt wie eine volle Erkennungssicherheit
const MAX_DIST = 16; // weiter entfernte Farben gelten als offensichtlich falsch
const NEAREST = 4; // so viele nächstgelegene Farben kommen als Vorschlag dazu
const COMMON = 110; // nur unter den häufigsten Farben …
// … ohne Sonderfarben; Metallic- und Perlfarben nur, wenn die Bilderkennung sie nennt
const SPECIAL = /^(Modulex|Chrome|Glow|Opal|Satin|Glitter|Speckle|Fabuland|Maersk|Pearl|Metallic|Flat Silver)/i;

export interface ColorOption {
  id: number;
  /** Sicherheit der Bilderkennung für diese Farbe (0, wenn nur gemessen) */
  score: number;
  /** Abstand zur gemessenen Farbe der Zeichnung */
  dist?: number;
  cost: number;
}

const validRgb = (rgb?: string): rgb is string => !!rgb && /^[0-9a-f]{6}$/i.test(rgb);

/**
 * Farbvorschläge für ein Teil, der beste zuerst: die Farben der Bilderkennung und die Farben,
 * die der gemessenen Farbe der Zeichnung am nächsten liegen. Farben, die offensichtlich nicht
 * passen (braun gemessen, Gelb vorgeschlagen), fallen weg.
 */
export function colorOptions(r: BgResult | undefined, rgb?: string, max = 6): ColorOption[] {
  const bg = new Map<number, number>();
  for (const c of r?.colors ?? []) {
    const rb = colorByName(c.name);
    if (rb && (bg.get(rb.id) ?? -1) < c.score) bg.set(rb.id, c.score);
  }
  if (!validRgb(rgb)) {
    return [...bg]
      .map(([id, score]) => ({ id, score, cost: -score }))
      .sort((a, b) => a.cost - b.cost)
      .slice(0, max);
  }
  const hex = rgb.toUpperCase();
  const all = rbColors();
  const rank = new Map(all.map((c, i) => [c.id, i]));
  const opts = new Map<number, ColorOption>();
  const add = (id: number) => {
    if (opts.has(id)) return;
    const c = colorById(id);
    if (!c) return;
    const dist = drawingDistance(hex, c);
    const score = bg.get(id) ?? 0;
    // seltene Farben brauchen etwas mehr Beleg
    const rare = Math.min(0.15, (rank.get(id) ?? 300) / 600);
    opts.set(id, { id, score, dist, cost: dist / DIST_SCALE - score + rare });
  };
  for (const id of bg.keys()) add(id);
  // durchsichtige Farben nur, wenn auch die Bilderkennung eher etwas Durchsichtiges sieht
  let trans = 0,
    solid = 0;
  for (const [id, score] of bg) {
    if (colorById(id)?.trans) trans += score;
    else solid += score;
  }
  const near = all
    .slice(0, COMMON)
    .filter((c) => c.trans === trans > solid && c.id >= 0 && !SPECIAL.test(c.name))
    .map((c) => ({ c, d: drawingDistance(hex, c) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, NEAREST);
  for (const { c } of near) add(c.id);
  const list = [...opts.values()].sort((a, b) => a.cost - b.cost);
  const plausible = list.filter((o) => o.dist! <= MAX_DIST);
  return (plausible.length ? plausible : list).slice(0, max);
}

/** Farbe, die vorbelegt wird (Rebrickable-ID). */
export function suggestedColor(r: BgResult | undefined, rgb?: string): number | undefined {
  return colorOptions(r, rgb, 1)[0]?.id;
}

/** Ergebnis übernehmen und die Vorschläge vorbelegen. */
export function withResult(p: DraftPart, r: BgResult): DraftPart {
  return { ...p, result: r, error: undefined, item: 0, colorId: suggestedColor(r, p.rgb) };
}

export type DraftState = 'offen' | 'fehlt' | 'unsicher' | 'ok';

/** Ist die vorbelegte Farbe fraglich (passt schlecht zur Zeichnung oder knapp vor einer anderen)? */
export function colorDoubt(p: DraftPart): boolean {
  if (p.colorPicked) return false;
  const [best, second] = colorOptions(p.result, p.rgb, 2);
  if (!best) return true;
  if (best.dist === undefined) return best.score < 0.4 || (!!second && second.score > best.score - 0.12);
  return best.dist > 10 || (!!second && second.cost - best.cost < 0.12);
}

export type Doubt = 'teil' | 'farbe' | 'menge';

/** Was sollte der Nutzer prüfen? */
export function draftDoubts(p: DraftPart): Doubt[] {
  const items = p.result?.items ?? [];
  if (!items.length) return [];
  const it = items[p.item] ?? items[0];
  const out: Doubt[] = [];
  // vom Nutzer gewählte Treffer gelten als geprüft
  const close = items.length > 1 && items[1].score > it.score - 0.12;
  if (!(p.picked || p.item > 0 || (it.score >= 0.7 && !close))) out.push('teil');
  if (colorDoubt(p)) out.push('farbe');
  if (p.conf < 0.4) out.push('menge');
  return out;
}

/** Wie verlässlich ist der Vorschlag? */
export function draftState(p: DraftPart): DraftState {
  if (!p.result) return p.crop && !p.error ? 'offen' : 'fehlt';
  if (!p.result.items.length) return 'fehlt';
  return draftDoubts(p).length ? 'unsicher' : 'ok';
}

/** Farben eines älteren Zwischenstands mit der aktuellen Farbwahl neu vorbelegen (außer selbst gewählte). */
export function refreshColors(d: PartsDraft): PartsDraft {
  return { ...d, parts: d.parts.map((p) => (p.result && !p.colorPicked ? { ...p, colorId: suggestedColor(p.result, p.rgb) } : p)) };
}

/** Teileposten aus dem Zwischenstand; gleiche Teile in gleicher Farbe werden zusammengezählt. */
export function draftLots(parts: DraftPart[]): PartLot[] {
  const map = new Map<string, PartLot>();
  for (const p of parts) {
    if (p.removed || !p.result?.items.length || p.qty <= 0) continue;
    const it = p.result.items[p.item] ?? p.result.items[0];
    const lot = toLot(it, p.colorId ?? p.result.colors[0], p.qty);
    const k = `${basePart(lot.part)}|${lot.colorId}|${lot.colorId < 0 ? lot.color : ''}`;
    const have = map.get(k);
    if (have) have.qty += lot.qty;
    else map.set(k, lot);
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
}

/** Fertige Teileliste aus dem Zwischenstand. */
export function draftToList(d: PartsDraft, setNum: string, now = Date.now()): PartsList {
  return { id: d.setId, setId: d.setId, source: 'anleitung', setNum, lots: draftLots(d.parts), fetchedAt: now, updatedAt: now };
}
