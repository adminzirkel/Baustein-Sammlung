// Feste und Jahreszeiten: wann sich der Laden schmückt. Alles wird auf dem Gerät aus dem Datum berechnet,
// nichts wird nachgeladen. Welche Feste gefeiert werden, entscheidet die Familie (pro Gerät gespeichert).
import { useEffect, useState } from 'preact/hooks';
import { birthdaysOn, collectionAge } from './birthdays';

export type Season = 'fruehling' | 'sommer' | 'herbst' | 'winter';
export type FeastId =
  | 'jahreszeiten'
  | 'advent'
  | 'nikolaus'
  | 'silvester'
  | 'karneval'
  | 'ostern'
  | 'halloween'
  | 'martin'
  | 'geburtstag'
  | 'chanukka'
  | 'ramadan'
  | 'zuckerfest'
  | 'opferfest';

/** Reihenfolge in der Auswahl; `standard`: ohne eigene Wahl eingeschaltet */
export const FEASTS: { id: FeastId; standard: boolean }[] = [
  { id: 'jahreszeiten', standard: true },
  { id: 'advent', standard: true },
  { id: 'nikolaus', standard: true },
  { id: 'silvester', standard: true },
  { id: 'karneval', standard: true },
  { id: 'ostern', standard: true },
  { id: 'halloween', standard: true },
  { id: 'martin', standard: true },
  { id: 'geburtstag', standard: true },
  { id: 'chanukka', standard: false },
  { id: 'ramadan', standard: false },
  { id: 'zuckerfest', standard: false },
  { id: 'opferfest', standard: false },
];

export type FeastPrefs = { on: boolean; chosen: FeastId[] };

const KEY = 'bs-feste';
const ASKED_KEY = 'bs-feste-gefragt';
/** nur für Tests und Vorschaubilder: anderes Datum vortäuschen, z. B. „2026-12-24“ oder „2026-11-11T11:15“ */
const TEST_DATE_KEY = 'bs-test-datum';

const ids = new Set(FEASTS.map((f) => f.id));
const standardChoice = (): FeastId[] => FEASTS.filter((f) => f.standard).map((f) => f.id);

export function readFeastPrefs(): FeastPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<FeastPrefs>;
      const chosen = Array.isArray(v.chosen) ? v.chosen.filter((x): x is FeastId => ids.has(x as FeastId)) : standardChoice();
      return { on: v.on !== false, chosen };
    }
  } catch {
    /* kaputter Eintrag: Standard */
  }
  return { on: true, chosen: standardChoice() };
}

/** Hat die Familie schon gesagt, welche Feste sie feiert? (Noppi fragt einmal) */
export function feastsAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === '1' || localStorage.getItem(KEY) != null;
  } catch {
    return true;
  }
}

export function markFeastsAsked() {
  try {
    localStorage.setItem(ASKED_KEY, '1');
  } catch {
    /* egal */
  }
  notify();
}

export function setFeastPrefs(p: FeastPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    localStorage.setItem(ASKED_KEY, '1');
  } catch {
    /* gilt bis zum Neuladen */
  }
  notify();
}

/** heute (oder das Testdatum) */
export function now(): Date {
  try {
    const v = localStorage.getItem(TEST_DATE_KEY);
    if (v) {
      const d = new Date(v.length <= 10 ? v + 'T12:00:00' : v);
      if (!isNaN(d.getTime())) return d;
    }
  } catch {
    /* ohne Speicher: echtes Datum */
  }
  return new Date();
}

// --- Rechnen mit Kalendertagen (Ortszeit) ---

/** Tag als Zahl JJJJMMTT, damit sich Zeiträume leicht vergleichen lassen */
const ymd = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const within = (d: Date, from: Date, to: Date) => ymd(d) >= ymd(from) && ymd(d) <= ymd(to);

/** Ostersonntag (gregorianisch, Verfahren nach Gauß/Spencer) */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12);
}

/** Karneval und Fasching: Weiberfastnacht (Donnerstag) bis Faschingsdienstag */
export function carnival(year: number): { from: Date; to: Date } {
  const e = easterSunday(year);
  return { from: addDays(e, -52), to: addDays(e, -47) };
}

const calendarParts = new Map<string, Intl.DateTimeFormat>();
/** Monat und Tag in einem anderen Kalender (jüdisch, islamisch); null, wenn der Browser ihn nicht kennt */
function otherCalendar(cal: 'hebrew' | 'islamic-umalqura', d: Date): { month: string; day: number } | null {
  try {
    let f = calendarParts.get(cal);
    if (!f) {
      f = new Intl.DateTimeFormat('en-u-ca-' + cal, { month: cal === 'hebrew' ? 'long' : 'numeric', day: 'numeric' });
      calendarParts.set(cal, f);
    }
    const parts = f.formatToParts(d);
    const month = parts.find((p) => p.type === 'month')?.value ?? '';
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    return month && day ? { month, day } : null;
  } catch {
    return null;
  }
}

/** Chanukka: welcher Abend (1 bis 8) an diesem Tag, sonst null. Die erste Kerze brennt am Vorabend des 25. Kislew,
 *  jeden Abend kommt eine dazu; am achten Tag bleibt es bei acht. */
export function chanukkaNight(d: Date): number | null {
  // 25. Kislew in den letzten sieben Tagen oder morgen (dann ist heute der Vorabend mit der ersten Kerze)
  for (let off = -7; off <= 1; off++) {
    const h = otherCalendar('hebrew', addDays(d, off));
    if (h && h.month === 'Kislev' && h.day === 25) return Math.min(8, 2 - off);
  }
  return null;
}

/** Wie viele Kerzen (ohne Helferkerze) heute brennen und welche schon an sind.
 *  Kerze k (1 = ganz rechts) steht, wenn k ≤ Abend; angezündet wird die Helferkerze, dann k = Abend … 1. */
export function candleState(night: number, lit: number): { shamash: boolean; candles: { k: number; on: boolean }[] } {
  const candles = [];
  for (let k = 1; k <= night; k++) candles.push({ k, on: lit >= 2 + night - k });
  return { shamash: lit >= 1, candles };
}

let islamicFormat: Intl.DateTimeFormat | null | undefined;
/** islamisches Jahr, Monat (1–12) und Tag nach dem Umm-al-Qura-Kalender; kann je nach Mondsichtung einen Tag abweichen */
function islamic(d: Date): { year: number; month: number; day: number } | null {
  try {
    if (islamicFormat === undefined)
      islamicFormat = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: 'numeric', day: 'numeric' });
    if (!islamicFormat) return null;
    const parts = islamicFormat.formatToParts(d);
    const num = (type: string) => parseInt(parts.find((p) => p.type === type)?.value ?? '', 10);
    const x = { year: num('year'), month: num('month'), day: num('day') };
    return x.year && x.month && x.day ? x : null;
  } catch {
    islamicFormat = null;
    return null;
  }
}

/** Tag im Ramadan-Kalender: 1 bis 30 im Fastenmonat; an den drei Tagen des Zuckerfests sind alle 30 Türchen offen
 *  (auch wenn der Monat nur 29 Tage hatte). `year` ist das islamische Jahr, damit jeder Ramadan seinen eigenen Kalender hat. */
export function ramadanDay(d: Date): { year: number; day: number; fest: boolean } | null {
  const i = islamic(d);
  if (!i) return null;
  if (i.month === 9) return { year: i.year, day: Math.min(i.day, 30), fest: false };
  if (i.month === 10 && i.day <= 3) return { year: i.year, day: 30, fest: true };
  return null;
}

/** Tag des Zuckerfests: 1 bis 3 (Schawwal 1–3), sonst null */
export function eidDay(d: Date): number | null {
  const i = islamic(d);
  return i && i.month === 10 && i.day <= 3 ? i.day : null;
}

/** Tag des Opferfests: 1 bis 4 (Dhu l-Hiddscha 10–13), sonst null */
export function opferfestDay(d: Date): number | null {
  const i = islamic(d);
  return i && i.month === 12 && i.day >= 10 && i.day <= 13 ? i.day - 9 : null;
}

/** Halloween-Woche: 0 (24. Oktober) bis 7 (31. Oktober), sonst null */
export function halloweenDay(d: Date): number | null {
  return d.getMonth() === 9 && d.getDate() >= 24 ? d.getDate() - 24 : null;
}

/** Welcher Karnevalstag: 0 (Weiberfastnacht) bis 5 (Faschingsdienstag), -1 am 11.11., sonst null */
export function carnivalDay(d: Date): number | null {
  if (d.getMonth() === 10 && d.getDate() === 11) return -1;
  const c = carnival(d.getFullYear());
  if (!within(d, c.from, c.to)) return null;
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() - c.from.getTime()) / 86_400_000);
}

export function seasonOf(d: Date): Season {
  const m = d.getMonth() + 1;
  return m >= 3 && m <= 5 ? 'fruehling' : m >= 6 && m <= 8 ? 'sommer' : m >= 9 && m <= 11 ? 'herbst' : 'winter';
}

/** Ist dieses Fest an diesem Tag (ohne Rücksicht auf die Auswahl)? */
export function feastOn(id: FeastId, d: Date): boolean {
  const y = d.getFullYear();
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  switch (id) {
    case 'jahreszeiten':
      return true;
    case 'advent':
      return md >= 1201 && md <= 1226;
    case 'nikolaus':
      return md === 1206;
    case 'silvester':
      return md === 1231 || md === 101;
    case 'karneval': {
      const c = carnival(y);
      // Auftakt der neuen Saison: am 11.11. ab 11:11 Uhr
      return within(d, c.from, c.to) || (md === 1111 && d.getHours() * 60 + d.getMinutes() >= 11 * 60 + 11);
    }
    case 'ostern': {
      const e = easterSunday(y);
      return within(d, addDays(e, -7), addDays(e, 1));
    }
    case 'halloween':
      return halloweenDay(d) !== null;
    case 'martin':
      return md === 1111;
    case 'geburtstag':
      return birthdaysOn(d).length > 0 || collectionAge(d) !== null;
    case 'chanukka':
      return chanukkaNight(d) !== null;
    case 'ramadan':
      return islamic(d)?.month === 9;
    case 'zuckerfest':
      return eidDay(d) !== null;
    case 'opferfest':
      return opferfestDay(d) !== null;
  }
}

export type FeastState = { feasts: FeastId[]; season: Season | null };

/** Was heute geschmückt wird: gewählte Feste, die gerade sind, und die Jahreszeit */
export function feastState(d: Date = now(), prefs: FeastPrefs = readFeastPrefs()): FeastState {
  if (!prefs.on) return { feasts: [], season: null };
  const chosen = new Set(prefs.chosen);
  const feasts = FEASTS.map((f) => f.id).filter((id) => id !== 'jahreszeiten' && chosen.has(id) && feastOn(id, d));
  return { feasts, season: chosen.has('jahreszeiten') ? seasonOf(d) : null };
}

/** Noppis Verkleidung zum Fest: Partyhut am Geburtstag, Zylinder an Silvester, Narrenkappe im Karneval,
 *  Hasenohren zu Ostern, Hexenhut zu Halloween, Zipfelmütze im Advent, im Sommer eine hochgeschobene Sonnenbrille */
export type Accessory = 'muetze' | 'zylinder' | 'partyhut' | 'narrenkappe' | 'hasenohren' | 'hexenhut' | 'sonnenbrille' | null;
export function accessoryFor(s: FeastState): Accessory {
  if (s.feasts.includes('geburtstag')) return 'partyhut';
  if (s.feasts.includes('silvester')) return 'zylinder';
  if (s.feasts.includes('karneval')) return 'narrenkappe';
  if (s.feasts.includes('ostern')) return 'hasenohren';
  if (s.feasts.includes('halloween')) return 'hexenhut';
  if (s.feasts.includes('advent')) return 'muetze';
  if (s.season === 'sommer') return 'sonnenbrille';
  return null;
}

// --- am <html>-Element setzen und Änderungen melden ---

let state: FeastState = { feasts: [], season: null };
const listeners = new Set<(s: FeastState) => void>();

export function applyFeasts(force = false) {
  const next = feastState();
  if (!force && next.feasts.join() === state.feasts.join() && next.season === state.season && document.documentElement.dataset.feastReady)
    return;
  state = next;
  const root = document.documentElement;
  root.dataset.feastReady = '1';
  if (state.feasts.length) root.dataset.feast = state.feasts.join(' ');
  else delete root.dataset.feast;
  if (state.season) root.dataset.season = state.season;
  else delete root.dataset.season;
  listeners.forEach((f) => f(state));
}

function notify() {
  applyFeasts(true);
}

export function currentFeasts(): FeastState {
  return state;
}

/** Neu prüfen, wenn die App wieder sichtbar wird (über Mitternacht offen gelassen) */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') applyFeasts();
  });
  // alle fünf Minuten nachsehen (Mitternacht, 11:11 Uhr); geändert wird nur, wenn sich etwas tut
  setInterval(() => applyFeasts(), 5 * 60_000);
}

export function useFeasts(): FeastState {
  const [s, set] = useState(currentFeasts);
  useEffect(() => {
    listeners.add(set);
    set(currentFeasts());
    return () => {
      listeners.delete(set);
    };
  }, []);
  return s;
}

export function useFeastPrefs(): FeastPrefs {
  const [p, set] = useState(readFeastPrefs);
  useEffect(() => {
    const f = () => set(readFeastPrefs());
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return p;
}
