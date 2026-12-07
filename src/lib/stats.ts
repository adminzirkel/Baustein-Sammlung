// Kennzahlen der Sammlung (reine Rechnung, ohne Oberfläche – damit testbar).
import { STATUS_LABEL, isOwned, type BrickSet, type SetStatus } from '../types';

/** Sehr kleine Sets verzerren die Rangliste „Preis pro Stein“ (Schlüsselanhänger, Polybags). */
const MIN_PIECES_RANK = 50;

export interface Stats {
  owned: number;
  pieces: number;
  withoutPieces: number;
  /** Sets mit Preis und Summe der Preise */
  priced: number;
  spent: number;
  /** Durchschnittlicher Preis pro Stein in Cent (Summe Preise / Summe Teile der Sets mit beidem) */
  perStone?: number;
  perStoneSets: number;
  brands: { id: string; sets: number; pieces: number }[];
  brandPerStone: { id: string; perStone: number; sets: number }[];
  statuses: { status: SetStatus; sets: number }[];
  years: { year: number; spent: number; sets: number }[];
  cheapest: { set: BrickSet; perStone: number }[];
  priciest: { set: BrickSet; perStone: number }[];
  biggest: { set: BrickSet }[];
  places: { place: string; sets: number }[];
  wishes: number;
  wishPriced: number;
  wishSum: number;
}

export function computeStats(all: BrickSet[]): Stats {
  const owned = all.filter(isOwned);
  const wishes = all.filter((s) => !isOwned(s));
  const hasPrice = (s: BrickSet) => s.price != null && Number.isFinite(s.price) && s.price > 0;
  const hasPieces = (s: BrickSet) => !!s.pieces && s.pieces > 0;

  const priced = owned.filter(hasPrice);
  const both = priced.filter(hasPieces);
  const sum = (xs: BrickSet[], f: (s: BrickSet) => number) => xs.reduce((n, s) => n + f(s), 0);
  const bothPrice = sum(both, (s) => s.price!);
  const bothPieces = sum(both, (s) => s.pieces!);

  const brandMap = new Map<string, { id: string; sets: number; pieces: number; price: number; pricedPieces: number; pricedSets: number }>();
  for (const s of owned) {
    const b = brandMap.get(s.manufacturerId) ?? { id: s.manufacturerId, sets: 0, pieces: 0, price: 0, pricedPieces: 0, pricedSets: 0 };
    b.sets++;
    b.pieces += s.pieces ?? 0;
    if (hasPrice(s) && hasPieces(s)) {
      b.price += s.price!;
      b.pricedPieces += s.pieces!;
      b.pricedSets++;
    }
    brandMap.set(s.manufacturerId, b);
  }
  const brandList = [...brandMap.values()];

  const statuses = (Object.keys(STATUS_LABEL) as SetStatus[])
    .filter((st) => st !== 'wunsch')
    .map((status) => ({ status, sets: owned.filter((s) => s.status === status).length }))
    .filter((x) => x.sets > 0);

  const yearMap = new Map<number, { year: number; spent: number; sets: number }>();
  for (const s of priced) {
    const y = Number(s.purchaseDate?.slice(0, 4));
    if (!y || y < 1950) continue;
    const e = yearMap.get(y) ?? { year: y, spent: 0, sets: 0 };
    e.spent += s.price!;
    e.sets++;
    yearMap.set(y, e);
  }

  const ranked = both
    .filter((s) => s.pieces! >= MIN_PIECES_RANK)
    .map((set) => ({ set, perStone: (set.price! / set.pieces!) * 100 }))
    .sort((a, b) => a.perStone - b.perStone);
  const rankN = Math.min(3, Math.floor(ranked.length / 2));

  const placeMap = new Map<string, { place: string; sets: number }>();
  for (const s of owned) {
    const p = s.location?.trim();
    if (!p) continue;
    const key = p.toLowerCase();
    const e = placeMap.get(key) ?? { place: p, sets: 0 };
    e.sets++;
    placeMap.set(key, e);
  }

  const wishPriced = wishes.filter((s) => s.wishPrice != null && s.wishPrice > 0);

  return {
    owned: owned.length,
    pieces: sum(owned, (s) => s.pieces ?? 0),
    withoutPieces: owned.filter((s) => !hasPieces(s)).length,
    priced: priced.length,
    spent: sum(priced, (s) => s.price!),
    perStone: bothPieces ? (bothPrice / bothPieces) * 100 : undefined,
    perStoneSets: both.length,
    brands: brandList.map(({ id, sets, pieces }) => ({ id, sets, pieces })).sort((a, b) => b.sets - a.sets || b.pieces - a.pieces),
    brandPerStone: brandList
      .filter((b) => b.pricedPieces > 0)
      .map((b) => ({ id: b.id, perStone: (b.price / b.pricedPieces) * 100, sets: b.pricedSets }))
      .sort((a, b) => a.perStone - b.perStone),
    statuses,
    years: [...yearMap.values()].sort((a, b) => a.year - b.year),
    // Bei wenigen Sets keine doppelten Einträge in „günstigste“ und „teuerste“
    cheapest: ranked.slice(0, rankN),
    priciest: ranked
      .slice(-rankN || ranked.length)
      .reverse()
      .slice(0, rankN),
    biggest: owned
      .filter(hasPieces)
      .sort((a, b) => b.pieces! - a.pieces!)
      .slice(0, 3)
      .map((set) => ({ set })),
    places: [...placeMap.values()].sort((a, b) => b.sets - a.sets || a.place.localeCompare(b.place, 'de', { numeric: true })),
    wishes: wishes.length,
    wishPriced: wishPriced.length,
    wishSum: sum(wishPriced, (s) => s.wishPrice!),
  };
}
