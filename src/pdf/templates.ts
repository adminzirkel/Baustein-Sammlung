// Vorberechnete Vergleichsmuster für die Zeichenerkennung im Seitenbild
// (erzeugt mit scripts/gen-digit-templates.py).
import templateData from './digit-templates.json';
import type { DigitTemplate } from './layout';

interface RawTemplate {
  d: number;
  ar: number;
  v: number[];
  hr?: number;
  cy?: number;
}

/** Muster eines Mal-Zeichens („x“ oder „×“) mit Höhe und Lage relativ zur Ziffernhöhe. */
export interface MarkTemplate extends DigitTemplate {
  hr: number;
  cy: number;
}

const toTemplate = (t: RawTemplate): DigitTemplate => ({ digit: t.d, ar: t.ar, v: Float32Array.from(t.v, (x) => x / 100) });

let digits: DigitTemplate[] | null = null;
let marks: MarkTemplate[] | null = null;

/** Vergleichsmuster der Ziffern 0–9 (aus mehreren fetten Schriften). */
export function digitTemplates(): DigitTemplate[] {
  digits ??= (templateData as RawTemplate[]).filter((t) => t.d < 10).map(toTemplate);
  return digits;
}

/** Vergleichsmuster der Mal-Zeichen für Mengenangaben wie „12x“ (digit 10 = x, 11 = ×). */
export function markTemplates(): MarkTemplate[] {
  marks ??= (templateData as RawTemplate[]).filter((t) => t.d >= 10).map((t) => ({ ...toTemplate(t), hr: t.hr ?? 0.72, cy: t.cy ?? 0.62 }));
  return marks;
}
