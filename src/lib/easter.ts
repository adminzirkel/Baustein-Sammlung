// Ostereier-Suche: In der Osterzeit (Palmsonntag bis Ostermontag) verstecken sich fünf Eier in Steinform auf fünf
// Seiten der App. Wer alle findet, bekommt einen geheimen Sticker. Gefunden wird je Jahr auf diesem Gerät gespeichert
// (localStorage), nichts wird hochgeladen.
import { easterSunday } from './feasts';

/** Verstecke in der Reihenfolge, in der die Karte Tipps gibt */
export const EGG_SPOTS = ['laden', 'steine', 'statistik', 'sticker', 'einstellungen'] as const;
export type EggSpot = (typeof EGG_SPOTS)[number];
export const EGGS = EGG_SPOTS.length;

const key = (year: number) => `bs-eier-${year}`;

/** Gefundene Eier dieses Jahres (Unbekanntes und Doppeltes wird verworfen) */
export function readEggs(year: number): EggSpot[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key(year)) ?? '[]');
    if (Array.isArray(v)) return EGG_SPOTS.filter((s) => v.includes(s));
  } catch {
    /* kaputt oder leer: neu suchen */
  }
  return [];
}

export function writeEggs(year: number, found: EggSpot[]) {
  try {
    localStorage.setItem(key(year), JSON.stringify(found));
  } catch {
    /* Speicher gesperrt: gilt bis zum Neuladen */
  }
}

/** Ei an dieser Stelle dazunehmen (feste Reihenfolge, jedes nur einmal) */
export function addEgg(found: EggSpot[], spot: EggSpot): EggSpot[] {
  return EGG_SPOTS.filter((s) => s === spot || found.includes(s));
}

/** Für den Tipp auf der Karte: das erste Versteck, das noch nicht gefunden ist */
export function nextEgg(found: EggSpot[]): EggSpot | null {
  return EGG_SPOTS.find((s) => !found.includes(s)) ?? null;
}

/** Tag der Osterzeit: 0 (Palmsonntag) bis 7 (Ostersonntag) und 8 (Ostermontag), sonst null */
export function easterDay(d: Date): number | null {
  const e = easterSunday(d.getFullYear());
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() - e.getTime()) / 86_400_000);
  return diff >= -7 && diff <= 1 ? diff + 7 : null;
}
