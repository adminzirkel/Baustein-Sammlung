// Adventskalender: 24 Türchen mit kleinen Bauaufgaben. Ein Türchen geht an seinem Tag im Dezember auf,
// verpasste kann man nachholen. Was offen und geschafft ist, bleibt nur auf diesem Gerät (localStorage).

export const DOORS = 24;

/** Reihenfolge im 4x6-Raster, fest gemischt wie bei einem echten Kalender */
export const DOOR_ORDER = [7, 15, 2, 21, 11, 4, 18, 9, 24, 13, 1, 16, 6, 20, 10, 3, 14, 22, 8, 17, 19, 5, 12, 23];

export type AdventStore = { opened: number[]; done: number[]; hidden?: boolean };

/** Welches Türchen ist heute dran? 0 außerhalb des Dezembers (bis zum 26.), ab dem 24. alle */
export function adventToday(d: Date): number {
  if (d.getMonth() !== 11 || d.getDate() > 26) return 0;
  return Math.min(d.getDate(), DOORS);
}

/** Türchen n darf heute (noch) nicht auf */
export function doorLocked(n: number, d: Date): boolean {
  return n > adventToday(d);
}

const key = (year: number) => `bs-advent-${year}`;

export function readAdvent(year: number): AdventStore {
  try {
    const v = JSON.parse(localStorage.getItem(key(year)) ?? 'null');
    if (v && Array.isArray(v.opened) && Array.isArray(v.done)) return v;
  } catch {
    /* kaputt oder leer: neu anfangen */
  }
  return { opened: [], done: [] };
}

export function writeAdvent(year: number, s: AdventStore) {
  try {
    localStorage.setItem(key(year), JSON.stringify(s));
  } catch {
    /* Speicher voll oder gesperrt: dann eben nur für diese Sitzung */
  }
}

/** Türchen öffnen bzw. als geschafft markieren (oder zurücknehmen); gibt den neuen Stand zurück */
export function openDoor(s: AdventStore, n: number): AdventStore {
  return s.opened.includes(n) ? s : { ...s, opened: [...s.opened, n] };
}
export function setDone(s: AdventStore, n: number, done: boolean): AdventStore {
  const rest = s.done.filter((x) => x !== n);
  return { ...openDoor(s, n), done: done ? [...rest, n] : rest };
}

/** Was die Karte auf der Startseite sagt */
export type AdventStatus =
  | { kind: 'wartet'; door: number }
  | { kind: 'offen'; door: number }
  | { kind: 'geschafft'; next: number }
  | { kind: 'weihnachten'; done: number };

export function adventStatus(s: AdventStore, d: Date): AdventStatus {
  const today = adventToday(d);
  if (d.getDate() > DOORS) return { kind: 'weihnachten', done: s.done.length };
  if (!s.opened.includes(today)) return { kind: 'wartet', door: today };
  if (!s.done.includes(today)) return { kind: 'offen', door: today };
  if (today >= DOORS) return { kind: 'weihnachten', done: s.done.length };
  return { kind: 'geschafft', next: today + 1 };
}
