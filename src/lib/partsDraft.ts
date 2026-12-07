// Zwischenstand beim Auslesen einer Teileliste aus der Anleitung: ausgeschnittene
// Teile, Erkennungsergebnisse und Korrekturen. Liegt nur auf diesem Gerät (kv).
import type { PartLot, PartsList } from '../types';
import { toLot, type BgResult } from './brickognize';
import { colorByName } from './colors';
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
  removed?: boolean;
}

export interface PartsDraft {
  setId: string;
  insId: string;
  pages: number[];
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

const hexDist = (a: string, b: string) => {
  let d = 0;
  for (let i = 0; i < 6; i += 2) d += Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16));
  return d;
};

/**
 * Farbe, die die Erkennung vorschlägt (nur Farben, die es bei Rebrickable gibt). Liegen
 * die Vorschläge dicht beieinander, entscheidet die gemessene Farbe der Zeichnung mit.
 */
export function suggestedColor(r: BgResult | undefined, rgb?: string): number | undefined {
  const cands = (r?.colors ?? []).map((c) => ({ c, rb: colorByName(c.name) })).filter((x) => x.rb);
  if (!cands.length) return undefined;
  if (!rgb || !/^[0-9a-f]{6}$/i.test(rgb) || cands[0].c.score >= 0.6) return cands[0].rb!.id;
  let best = cands[0],
    bestCost = Infinity;
  for (const x of cands) {
    if (x.c.score < 0.1) continue;
    const cost = hexDist(rgb, x.rb!.rgb) / 255 - x.c.score;
    if (cost < bestCost) {
      bestCost = cost;
      best = x;
    }
  }
  return best.rb!.id;
}

/** Ergebnis übernehmen und die Vorschläge vorbelegen. */
export function withResult(p: DraftPart, r: BgResult): DraftPart {
  return { ...p, result: r, error: undefined, item: 0, colorId: suggestedColor(r, p.rgb) };
}

export type DraftState = 'offen' | 'fehlt' | 'unsicher' | 'ok';

/** Wie verlässlich ist der Vorschlag? */
export function draftState(p: DraftPart): DraftState {
  if (!p.result) return p.crop && !p.error ? 'offen' : 'fehlt';
  const items = p.result.items;
  if (!items.length) return 'fehlt';
  const it = items[p.item] ?? items[0];
  const top = p.result.colors[0];
  // vom Nutzer gewählte Treffer gelten als geprüft
  if (p.item > 0) return 'ok';
  const close = items.length > 1 && items[1].score > it.score - 0.12;
  if (it.score < 0.7 || close || !top || top.score < 0.4 || p.conf < 0.4) return 'unsicher';
  return 'ok';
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
