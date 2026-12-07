// Teilenummern vergleichbar machen (ohne Abhängigkeiten, auch in Tests nutzbar).

/**
 * Teilenummer ohne Formvariante („3070b“ → „3070“), damit Listen von Rebrickable und
 * aus der Bilderkennung (BrickLink-Nummern) zusammenpassen. Drucke („pr…“) bleiben eigene Teile.
 */
export function basePart(part: string): string {
  const m = /^(\d+)[a-d]$/.exec(part);
  return m ? m[1] : part;
}
