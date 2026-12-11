// Ramadan-Kalender: 30 Laternen-Türchen mit kleinen Bauaufgaben, eines für jeden Tag des Fastenmonats.
// Verpasste Türchen kann man nachholen; an den drei Tagen des Zuckerfests sind alle offen (auch Türchen 30,
// wenn der Monat nur 29 Tage hatte). Was offen und geschafft ist, bleibt nur auf diesem Gerät (localStorage),
// gespeichert unter dem islamischen Jahr, damit jeder Ramadan einen neuen Kalender bekommt.
import type { AdventStore as DoorStore } from './advent';

export const RAMADAN_DOORS = 30;

/** Reihenfolge im 5x6-Raster, fest gemischt (keine Nachbarn mit aufeinanderfolgenden Zahlen) */
export const RAMADAN_ORDER = [
  12, 24, 20, 13, 7, 15, 11, 14, 10, 21, 4, 29, 26, 6, 9, 1, 23, 18, 27, 3, 16, 30, 28, 22, 8, 2, 17, 19, 5, 25,
];

const key = (year: number) => `bs-ramadan-${year}`;

export function readRamadan(year: number): DoorStore {
  try {
    const v = JSON.parse(localStorage.getItem(key(year)) ?? 'null');
    if (v && Array.isArray(v.opened) && Array.isArray(v.done)) {
      const ok = (x: unknown) => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= RAMADAN_DOORS;
      return { opened: v.opened.filter(ok), done: v.done.filter(ok), hidden: v.hidden === true };
    }
  } catch {
    /* kaputt oder leer: neu anfangen */
  }
  return { opened: [], done: [] };
}

export function writeRamadan(year: number, s: DoorStore) {
  try {
    localStorage.setItem(key(year), JSON.stringify(s));
  } catch {
    /* Speicher voll oder gesperrt: dann eben nur für diese Sitzung */
  }
}

/** Was die Karte auf der Startseite sagt */
export type RamadanStatus =
  | { kind: 'wartet'; door: number }
  | { kind: 'offen'; door: number }
  | { kind: 'geschafft'; next: number }
  | { kind: 'fertig'; done: number }
  | { kind: 'fest'; done: number };

/** `day`: heutiges Türchen (1–30), `fest`: Zuckerfest (alle offen) */
export function ramadanStatus(s: DoorStore, day: number, fest: boolean): RamadanStatus {
  if (fest) return { kind: 'fest', done: s.done.length };
  if (!s.opened.includes(day)) return { kind: 'wartet', door: day };
  if (!s.done.includes(day)) return { kind: 'offen', door: day };
  if (day >= RAMADAN_DOORS) return { kind: 'fertig', done: s.done.length };
  return { kind: 'geschafft', next: day + 1 };
}
