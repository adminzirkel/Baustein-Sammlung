// Fehlteile eines Sets: notieren, zählen und beim Bestand abziehen (ohne Abhängigkeiten, auch in Tests nutzbar).
import type { MissingPart, PartLot, PartsList } from '../types';
import type { MissingLot } from './builds';
import { basePart } from './partnum';

export const MAX_MISSING = 500;

export const missingKey = (part: string, colorId: number) => `${basePart(part)}|${colorId}`;

/** Wie viele Steine dieses Teils in dieser Farbe fehlen. */
export function missingQty(list: MissingPart[] | undefined, part: string, colorId: number): number {
  const k = missingKey(part, colorId);
  return list?.find((m) => missingKey(m.part, m.colorId) === k)?.qty ?? 0;
}

/** Anzahl für ein Teil setzen (0 entfernt es); gibt eine neue Liste zurück. */
export function setMissing(
  list: MissingPart[] | undefined,
  lot: Pick<PartLot, 'part' | 'colorId' | 'name' | 'color' | 'rgb' | 'img'>,
  qty: number,
): MissingPart[] {
  const k = missingKey(lot.part, lot.colorId);
  const rest = (list ?? []).filter((m) => missingKey(m.part, m.colorId) !== k);
  const n = Math.max(0, Math.min(9999, Math.floor(qty) || 0));
  if (!n) return rest;
  const entry: MissingPart = { part: lot.part, colorId: lot.colorId, qty: n, name: lot.name, color: lot.color, rgb: lot.rgb };
  if (lot.img) entry.img = lot.img;
  const at = (list ?? []).findIndex((m) => missingKey(m.part, m.colorId) === k);
  if (at < 0) return [...rest, entry].slice(0, MAX_MISSING);
  rest.splice(Math.min(at, rest.length), 0, entry);
  return rest;
}

/** Summe der fehlenden Steine. */
export const missingTotal = (list?: MissingPart[]) => (list ?? []).reduce((n, m) => n + m.qty, 0);

/** Teileliste ohne die fehlenden Teile: erst von der Stückzahl, dann von den Ersatzteilen abziehen. */
export function applyMissing(list: PartsList, missing?: MissingPart[]): PartsList {
  if (!missing?.length) return list;
  const left = new Map<string, number>();
  for (const m of missing) left.set(missingKey(m.part, m.colorId), (left.get(missingKey(m.part, m.colorId)) ?? 0) + m.qty);
  const lots: PartLot[] = [];
  for (const lot of list.lots) {
    const k = missingKey(lot.part, lot.colorId);
    let miss = left.get(k) ?? 0;
    if (!miss) {
      lots.push(lot);
      continue;
    }
    const qty = Math.max(0, lot.qty - miss);
    miss -= lot.qty - qty;
    const spare = Math.max(0, (lot.spare ?? 0) - miss);
    miss -= (lot.spare ?? 0) - spare;
    left.set(k, miss);
    if (qty || spare) lots.push({ ...lot, qty, spare: spare || undefined });
  }
  return { ...list, lots };
}

/** Für Kopieren und CSV-Export (gleiches Format wie bei den Bauideen). */
export const toMissingLots = (missing: MissingPart[] = []): MissingLot[] => missing.map((m) => ({ ...m, otherColor: 0 }));

/** Fehlteile aus Sicherung oder Abgleich prüfen. */
export const validMissing = (v: unknown) =>
  v === undefined ||
  (Array.isArray(v) &&
    v.length <= MAX_MISSING &&
    v.every((m) => {
      if (!m || typeof m !== 'object') return false;
      const x = m as MissingPart;
      return (
        typeof x.part === 'string' &&
        x.part.length > 0 &&
        x.part.length <= 60 &&
        Number.isInteger(x.colorId) &&
        Number.isInteger(x.qty) &&
        x.qty > 0 &&
        x.qty <= 9999 &&
        typeof x.name === 'string' &&
        typeof x.color === 'string' &&
        typeof x.rgb === 'string' &&
        (x.img === undefined || typeof x.img === 'string')
      );
    }));
