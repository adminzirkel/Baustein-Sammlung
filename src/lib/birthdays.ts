// Geburtstage: eure eigenen (Name oder Spitzname, Tag und Monat – ohne Jahr) und der Geburtstag der
// Sammlung (Jahrestag des ersten Sets). Alles bleibt auf dem Gerät; die eigenen Geburtstage kommen nur
// in die Sicherungsdatei, nie in den Online-Speicher.

export interface Birthday {
  id: string;
  name: string;
  day: number;
  month: number;
}

const KEY = 'bs-geburtstage';
const START_KEY = 'bs-sammlung-start';
const MAX = 20;
export const NAME_MAX = 30;

/** Tage im Monat; der 29. Februar ist erlaubt */
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const daysIn = (month: number) => DAYS[month - 1] ?? 31;

export function cleanName(v: unknown): string {
  return typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, NAME_MAX)
    : '';
}

function valid(v: unknown): Birthday | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as Partial<Birthday>;
  const name = cleanName(b.name);
  const month = Number(b.month);
  const day = Number(b.day);
  if (!name || !Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > daysIn(month)) return null;
  const id = typeof b.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(b.id) ? b.id : Math.random().toString(36).slice(2, 10);
  return { id, name, day, month };
}

export function readBirthdays(): Birthday[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v)
      ? v
          .map(valid)
          .filter((b): b is Birthday => !!b)
          .slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

export function writeBirthdays(list: Birthday[]) {
  const clean = list
    .map(valid)
    .filter((b): b is Birthday => !!b)
    .slice(0, MAX);
  try {
    if (clean.length) localStorage.setItem(KEY, JSON.stringify(clean));
    else localStorage.removeItem(KEY);
  } catch {
    /* Speicher voll oder gesperrt */
  }
}

export function addBirthday(name: string, day: number, month: number): Birthday | null {
  const list = readBirthdays();
  if (list.length >= MAX) return null;
  const b = valid({ name, day, month });
  if (!b) return null;
  writeBirthdays([...list, b]);
  return b;
}

export function removeBirthday(id: string) {
  writeBirthdays(readBirthdays().filter((b) => b.id !== id));
}

/** Wer hat an diesem Tag Geburtstag? Der 29. Februar wird in anderen Jahren am 28. gefeiert. */
export function birthdaysOn(d: Date, list: Birthday[] = readBirthdays()): Birthday[] {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const leap = new Date(d.getFullYear(), 1, 29).getDate() === 29;
  return list.filter((b) => b.month === m && (b.day === day || (!leap && b.month === 2 && b.day === 29 && day === 28)));
}

/** Seit wann gibt es die Sammlung (frühestes Kaufdatum oder Anlegedatum)? Wird beim Laden der Sets gemerkt. */
export function rememberCollectionStart(date: string | null) {
  try {
    if (date) localStorage.setItem(START_KEY, date);
    else localStorage.removeItem(START_KEY);
  } catch {
    /* egal */
  }
}

export function readCollectionStart(): string | null {
  try {
    const v = localStorage.getItem(START_KEY);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

/** Wie alt wird die Sammlung heute? null, wenn sie heute keinen Geburtstag hat (frühestens nach einem Jahr). */
export function collectionAge(d: Date, start: string | null = readCollectionStart()): number | null {
  if (!start) return null;
  const [y, m, day] = start.split('-').map(Number);
  const leap = new Date(d.getFullYear(), 1, 29).getDate() === 29;
  const sameDay = d.getMonth() + 1 === m && (d.getDate() === day || (!leap && m === 2 && day === 29 && d.getDate() === 28));
  const age = d.getFullYear() - y;
  return sameDay && age >= 1 ? age : null;
}

/** für die Sicherungsdatei */
export function birthdayBackup(): Birthday[] {
  return readBirthdays();
}

/** Wie viele Geburtstage aus einer Sicherung fehlen hier noch? */
export function newBirthdaysIn(v: unknown): number {
  if (!Array.isArray(v)) return 0;
  const key = (b: Birthday) => `${b.name.toLowerCase()}|${b.day}|${b.month}`;
  const have = new Set(readBirthdays().map(key));
  const fresh = new Set(
    v
      .slice(0, MAX)
      .map(valid)
      .filter((b): b is Birthday => !!b)
      .map(key),
  );
  return [...fresh].filter((k) => !have.has(k)).length;
}

/** aus einer Sicherung: fehlende Einträge ergänzen (gleicher Name und Tag zählt als vorhanden) */
export function mergeBirthdayBackup(v: unknown): number {
  if (!Array.isArray(v)) return 0;
  const list = readBirthdays();
  const key = (b: Birthday) => `${b.name.toLowerCase()}|${b.day}|${b.month}`;
  const have = new Set(list.map(key));
  let added = 0;
  for (const raw of v.slice(0, MAX)) {
    const b = valid(raw);
    if (!b || have.has(key(b)) || list.length >= MAX) continue;
    if (list.some((x) => x.id === b.id)) b.id = Math.random().toString(36).slice(2, 10);
    list.push(b);
    have.add(key(b));
    added++;
  }
  if (added) writeBirthdays(list);
  return added;
}
