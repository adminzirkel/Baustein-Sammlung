// Teilenummern vergleichbar machen (ohne Abhängigkeiten, auch in Tests nutzbar).

/**
 * Teilenummer ohne Formvariante („3070b“ → „3070“), damit Listen von Rebrickable und
 * aus der Bilderkennung (BrickLink-Nummern) zusammenpassen. Drucke („pr…“) bleiben eigene Teile.
 */
export function basePart(part: string): string {
  const m = /^(\d+)[a-d]$/.exec(part);
  return m ? m[1] : part;
}

export interface PartMatch<L> {
  lot: L;
  /** passt zur erkannten Farbe */
  sameColor: boolean;
}

/** Posten der eigenen Steine zu einer erkannten Teilenummer; erkannte Farbe zuerst, dann die größte Menge. */
export function matchLots<L extends { part: string; colorId: number; qty: number }>(
  lots: L[],
  part: string,
  colorId?: number,
): PartMatch<L>[] {
  const k = basePart(part);
  return lots
    .filter((l) => basePart(l.part) === k)
    .map((lot) => ({ lot, sameColor: colorId != null && lot.colorId === colorId }))
    .sort((a, b) => Number(b.sameColor) - Number(a.sameColor) || b.lot.qty - a.lot.qty);
}
