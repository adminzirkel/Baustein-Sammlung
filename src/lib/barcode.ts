// Strichcodes (EAN/UPC) auf Set-Kartons: lesen, prüfen und dem Hersteller zuordnen.
import type { Manufacturer } from '../data/manufacturers';

/** Formate auf Spielzeugkartons */
export const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'] as const;

/** Kann dieser Browser Strichcodes mit der Kamera lesen? (Android-Chrome ja, Windows-Chrome und Firefox nein) */
export function scannerSupported(): boolean {
  return typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
}

/** UPC-E (8 Stellen, kurze US-Form) zu UPC-A (12 Stellen) ausschreiben. */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [ns, d1, d2, d3, d4, d5, d6, check] = code;
  let body: string;
  if ('012'.includes(d6)) body = `${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  else if (d6 === '3') body = `${d1}${d2}${d3}00000${d4}${d5}`;
  else if (d6 === '4') body = `${d1}${d2}${d3}${d4}00000${d5}`;
  else body = `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return `${ns}${body}${check}`;
}

/** Prüfziffer prüfen (EAN-8, UPC-A, EAN-13, GTIN-14); UPC-A und GTIN-14 mit führender 0 werden zu EAN-13. */
export function normalizeGtin(raw: string, format?: string): string | null {
  let d = raw.replace(/[\s-]/g, '');
  if (format === 'upc_e') d = expandUpcE(d) ?? '';
  if (!/^(\d{8}|\d{12,14})$/.test(d) || /^0+$/.test(d)) return null;
  let sum = 0;
  for (let i = d.length - 2, w = 3; i >= 0; i--, w = 4 - w) sum += Number(d[i]) * w;
  if ((10 - (sum % 10)) % 10 !== Number(d[d.length - 1])) return null;
  if (d.length === 12) d = '0' + d;
  if (d.length === 14 && d[0] === '0') d = d.slice(1);
  return d;
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

const names = (m: Manufacturer) => [m.name, ...(m.aliases ?? []), ...m.name.split(/\s*[/(]\s*/)].map(fold).filter((n) => n.length >= 3);

/** Hersteller, dessen Name (oder andere Schreibweise) genau so lautet; Groß-/Kleinschreibung und Zeichen egal. */
export function exactManufacturer(catalog: Manufacturer[], brand: string): Manufacturer | undefined {
  const b = fold(brand);
  return b ? catalog.find((m) => names(m).includes(b)) : undefined;
}

/** Hersteller zur Marke aus dem Suchergebnis („LEGO Duplo“, „Kiddy Craft“ …); genaue Namen vor Teilnamen. */
export function matchManufacturer(catalog: Manufacturer[], brand: string): Manufacturer | undefined {
  const b = fold(brand);
  if (!b) return undefined;
  return (
    exactManufacturer(catalog, brand) ??
    catalog.find((m) => m.id !== 'sonstige' && names(m).some((n) => b.startsWith(n) || n.startsWith(b)))
  );
}
