// Jahresrückblick „Dein Jahr in Steinen“: was im Jahr neu in die Sammlung kam, was gebaut wurde,
// wie lange mit der Anleitung gebaut wurde, Lieblingshersteller, größtes neues Set, neue Sticker.
// Reine Rechnung ohne Speicher und Oberfläche, damit sie sich testen lässt.
import { isOwned, type BrickSet, type Instruction } from '../types';

/** Rückblick zeigen: 26. Dezember bis 6. Januar. Gibt das Jahr zurück, um das es geht, sonst null. */
export function reviewWindow(d: Date): number | null {
  const m = d.getMonth();
  const day = d.getDate();
  if (m === 11 && day >= 26) return d.getFullYear();
  if (m === 0 && day <= 6) return d.getFullYear() - 1;
  return null;
}

/** Jahr für die Rückblick-Seite: im Zeitraum das Rückblick-Jahr, sonst das laufende Jahr (bisher). */
export function reviewYear(d: Date): { year: number; sofar: boolean } {
  const y = reviewWindow(d);
  return y === null ? { year: d.getFullYear(), sofar: true } : { year: y, sofar: false };
}

const yearOfDate = (s?: string) => {
  const m = s && /^(\d{4})-\d{2}-\d{2}/.exec(s);
  return m ? Number(m[1]) : null;
};
const yearOfMs = (ms?: number) => (typeof ms === 'number' && ms > 0 ? new Date(ms).getFullYear() : null);

/** Wann kam das Set in die Sammlung? Kaufdatum, sonst der Tag, an dem es angelegt wurde. */
export function acquiredYear(s: BrickSet): number | null {
  return yearOfDate(s.purchaseDate) ?? yearOfMs(s.createdAt);
}

export interface YearReview {
  year: number;
  newSets: number;
  newPieces: number;
  /** Höhe in Metern, wenn alle neuen Teile 2x2-Steine wären (9,6 mm je Stein) */
  towerM: number;
  built: number;
  buildMs: number;
  /** Hersteller mit den meisten neuen Sets (bei Gleichstand: mehr Teile) */
  favourite: { id: string; sets: number } | null;
  biggest: { id: string; name: string; pieces: number } | null;
  stickers: number;
  empty: boolean;
}

export function computeReview(
  sets: BrickSet[],
  instructions: Instruction[],
  year: number,
  earned: Record<string, number> = {},
): YearReview {
  const owned = sets.filter(isOwned);
  const fresh = owned.filter((s) => acquiredYear(s) === year);
  const newPieces = fresh.reduce((a, s) => a + (s.pieces ?? 0), 0);
  const builtSets = owned.filter((s) => yearOfDate(s.builtAt) === year);
  const builtIds = new Set(builtSets.map((s) => s.id));
  const ownedIds = new Set(owned.map((s) => s.id));
  // Bauzeit steht nur als Summe je Anleitung: sie zählt für das Jahr, in dem mit ihr begonnen
  // oder das Set fertig gebaut wurde.
  const buildMs = instructions
    .filter((i) => ownedIds.has(i.setId) && (yearOfMs(i.startedAt) === year || builtIds.has(i.setId)))
    .reduce((a, i) => a + Math.max(0, i.buildMs ?? 0), 0);

  const brands = new Map<string, { sets: number; pieces: number }>();
  for (const s of fresh) {
    const b = brands.get(s.manufacturerId) ?? { sets: 0, pieces: 0 };
    b.sets++;
    b.pieces += s.pieces ?? 0;
    brands.set(s.manufacturerId, b);
  }
  let favourite: YearReview['favourite'] = null;
  let best = { sets: 0, pieces: -1 };
  for (const [id, b] of brands) {
    if (b.sets > best.sets || (b.sets === best.sets && b.pieces > best.pieces)) {
      best = b;
      favourite = { id, sets: b.sets };
    }
  }

  let biggest: YearReview['biggest'] = null;
  for (const s of fresh) if ((s.pieces ?? 0) > (biggest?.pieces ?? 0)) biggest = { id: s.id, name: s.name, pieces: s.pieces! };

  const stickers = Object.values(earned).filter((at) => at > 1 && yearOfMs(at) === year).length;

  return {
    year,
    newSets: fresh.length,
    newPieces,
    towerM: Math.round(newPieces * 0.0096),
    built: builtSets.length,
    buildMs,
    favourite,
    biggest,
    stickers,
    empty: fresh.length === 0 && builtSets.length === 0 && buildMs < 60_000 && stickers === 0,
  };
}
