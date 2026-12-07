// CSV-Export und -Import der Sammlung (ohne Abhängigkeiten, auch in Tests nutzbar).
// Eigenes Format: Semikolon und Dezimalkomma, damit es in Excel/LibreOffice (deutsch) direkt passt.
// Dazu Exporte für Rebrickable (Setliste, Teileliste) und Import einer Rebrickable-Setliste.
import type { Manufacturer } from '../data/manufacturers';
import { STATUS_LABEL, type BrickSet, type PartLot, type SetStatus } from '../types';

import { LANG, LOCALE, t } from '../i18n';

export const BOM = '﻿';

const cell = (v: string, sep: string) => (v.includes(sep) || /["\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCsv(rows: (string | number | undefined)[][], sep = ';'): string {
  return rows.map((r) => r.map((v) => cell(v == null ? '' : String(v), sep)).join(sep)).join('\r\n') + '\r\n';
}

/** CSV lesen: Trennzeichen (; , Tab) wird aus der Kopfzeile erkannt, Anführungszeichen und Zeilenumbrüche in Feldern gehen. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const count = (ch: string) => firstLine.split(ch).length - 1;
  const sep = [';', ',', '\t'].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

/** Text, den Excel als Formel lesen würde (=, +, -, @), mit Apostroph entschärfen (CSV-Injection) */
const safe = (v?: string) => (v && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const unsafe = (v?: string) => (v && /^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v);

/** Deutsch: Semikolon und Dezimalkomma (wie Excel in Deutschland erwartet), Englisch: Komma und Dezimalpunkt. */
const money = (v?: number) => (v == null ? '' : LANG === 'de' ? v.toFixed(2).replace('.', ',') : v.toFixed(2));

/** Spaltenköpfe in der Sprache der App (das Einlesen versteht Deutsch und Englisch). */
const columns = () => [
  t('Hersteller'),
  t('Setnummer'),
  t('Name'),
  t('Serie'),
  t('Jahr'),
  t('Teile'),
  t('Zustand'),
  t('Preis'),
  t('Kaufdatum'),
  t('Wunschpreis'),
  t('Aufbewahrungsort'),
  t('Fertig gebaut'),
  t('Fehlteile'),
  t('Notizen'),
];

/** Ganze Sammlung als Tabelle (eigenes Format, lässt sich wieder einlesen). */
export function collectionCsv(sets: BrickSet[], brandName: (id: string) => string): string {
  const rows = [...sets]
    .sort(
      (a, b) =>
        brandName(a.manufacturerId).localeCompare(brandName(b.manufacturerId), LOCALE) ||
        a.setNumber.localeCompare(b.setNumber, LOCALE, { numeric: true }),
    )
    .map((s) => [
      safe(brandName(s.manufacturerId)),
      safe(s.setNumber),
      safe(s.name),
      safe(s.theme),
      s.year,
      s.pieces,
      STATUS_LABEL[s.status],
      money(s.price),
      s.purchaseDate,
      money(s.wishPrice),
      safe(s.location),
      s.builtAt,
      (s.missing ?? []).reduce((n, m) => n + m.qty, 0) || undefined,
      safe(s.notes),
    ]);
  return BOM + toCsv([columns(), ...rows], LANG === 'de' ? ';' : ',');
}

/** LEGO-/Duplo-Sets für den Setlisten-Import bei Rebrickable (gleiche Sets zusammengezählt). */
export function rebrickableSetsCsv(sets: BrickSet[]): { csv: string; count: number } {
  const n = new Map<string, number>();
  for (const s of sets) {
    const num = s.setNumber.trim();
    if (!num) continue;
    const key = /-\d+$/.test(num) ? num : `${num}-1`;
    n.set(key, (n.get(key) ?? 0) + 1);
  }
  const rows = [...n.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
  return { csv: toCsv([['Set Number', 'Quantity'], ...rows], ','), count: rows.length };
}

/** Steine als Teileliste für Rebrickable (Teil, Farbe, Anzahl). */
export function partsListCsv(lots: Pick<PartLot, 'part' | 'colorId' | 'qty'>[]): string {
  const rows = lots.filter((l) => l.qty > 0 && l.colorId >= 0).map((l) => [l.part, l.colorId, l.qty]);
  return toCsv([['Part', 'Color', 'Quantity'], ...rows], ',');
}

// --- Import ---

export interface ImportRow {
  line: number;
  manufacturerId: string;
  setNumber: string;
  /** leer, wenn die Datei keinen Namen hat (z. B. Rebrickable-Setliste) */
  name: string;
  theme?: string;
  year?: number;
  pieces?: number;
  status: SetStatus;
  price?: number;
  purchaseDate?: string;
  wishPrice?: number;
  location?: string;
  builtAt?: string;
  notes?: string;
}

export interface ImportPlan {
  format: 'eigene' | 'rebrickable';
  /** neue Sets (Anzahl berücksichtigt) */
  rows: ImportRow[];
  /** schon in der Sammlung */
  duplicates: number;
  /** ohne Setnummer und Name oder unlesbar */
  invalid: number;
  /** Hersteller, die die App nicht kennt (Zeilen übersprungen) */
  unknownBrands: string[];
}

const HEADER: Record<string, keyof ImportRow | 'manufacturer' | 'quantity' | 'missing'> = {
  hersteller: 'manufacturer',
  manufacturer: 'manufacturer',
  marke: 'manufacturer',
  brand: 'manufacturer',
  setnummer: 'setNumber',
  'set number': 'setNumber',
  'set num': 'setNumber',
  setnum: 'setNumber',
  'set nr': 'setNumber',
  nummer: 'setNumber',
  set: 'setNumber',
  name: 'name',
  bezeichnung: 'name',
  'set name': 'name',
  serie: 'theme',
  thema: 'theme',
  theme: 'theme',
  jahr: 'year',
  year: 'year',
  teile: 'pieces',
  teilezahl: 'pieces',
  pieces: 'pieces',
  'num parts': 'pieces',
  parts: 'pieces',
  zustand: 'status',
  status: 'status',
  preis: 'price',
  price: 'price',
  kaufdatum: 'purchaseDate',
  'purchase date': 'purchaseDate',
  gekauft: 'purchaseDate',
  wunschpreis: 'wishPrice',
  aufbewahrungsort: 'location',
  ort: 'location',
  location: 'location',
  'fertig gebaut': 'builtAt',
  'built on': 'builtAt',
  'wish price': 'wishPrice',
  'storage location': 'location',
  condition: 'status',
  'missing parts': 'missing',
  notizen: 'notes',
  notes: 'notes',
  quantity: 'quantity',
  anzahl: 'quantity',
  menge: 'quantity',
  fehlteile: 'missing',
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/g, ' ')
    .trim();

/** Zahl aus „1.234,56 €“, „119,99“, „119.99“ oder „1,234.56“ (das letzte Trennzeichen ist das Dezimalzeichen) */
export function parseNumber(v: string | undefined): number | undefined {
  if (!v) return undefined;
  let t = v.replace(/[€$£\s]/g, '');
  if (!t) return undefined;
  if (t.includes(',') && t.includes('.'))
    t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (t.includes(',')) t = t.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Datum aus „2025-03-02“ oder „2.3.2025“ */
export function parseDate(v: string | undefined): string | undefined {
  const t = v?.trim();
  if (!t) return undefined;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return undefined;
}

function parseStatus(v: string | undefined): SetStatus | undefined {
  const t = norm(v ?? '');
  if (!t) return undefined;
  for (const [k, label] of Object.entries(STATUS_LABEL) as [SetStatus, string][]) if (t === norm(k) || t === norm(label)) return k;
  if (/^(neu|ovp|originalverpackt|sealed|new|misb)/.test(t)) return 'ovp';
  if (/^(im bau|in progress|building)/.test(t)) return 'im-bau';
  if (/^(zerlegt|taken apart|disassembled)/.test(t)) return 'zerlegt';
  if (/^(ausgestellt|on display|displayed)/.test(t)) return 'ausgestellt';
  if (/(gebaut|built)/.test(t)) return 'gebaut';
  if (/wunsch|wish/.test(t)) return 'wunsch';
  return undefined;
}

/** Gleiche Setnummer erkennen: Groß/Klein egal, „-1“ am Ende egal */
export const setKey = (manufacturerId: string, setNumber: string) =>
  `${manufacturerId}|${setNumber.trim().toLowerCase().replace(/-1$/, '')}`;

const MAX_ROWS = 5000;
const MAX_QTY = 20;

export function planImport(text: string, catalog: Manufacturer[], existing: Pick<BrickSet, 'manufacturerId' | 'setNumber'>[]): ImportPlan {
  const table = parseCsv(text);
  const head = (table[0] ?? []).map((h) => HEADER[norm(h)]);
  if (!head.includes('setNumber') && !head.includes('name')) {
    throw new Error(t('In der Datei fehlt eine Spalte „Setnummer“ (oder „Set Number“ bei Rebrickable).'));
  }
  const format: ImportPlan['format'] = head.includes('manufacturer') ? 'eigene' : head.includes('quantity') ? 'rebrickable' : 'eigene';
  const brandKey = new Map<string, string>();
  for (const m of catalog) for (const n of [m.id, m.name, m.short, ...(m.aliases ?? [])]) brandKey.set(norm(n), m.id);

  const have = new Set(existing.map((s) => setKey(s.manufacturerId, s.setNumber)));
  const unknown = new Set<string>();
  const rows: ImportRow[] = [];
  let duplicates = 0;
  let invalid = 0;

  table.slice(1, MAX_ROWS + 1).forEach((cells, i) => {
    const get = (k: string) => {
      const at = head.indexOf(k as never);
      return at >= 0 ? unsafe(cells[at]?.trim()) || undefined : undefined;
    };
    const brand = get('manufacturer');
    const manufacturerId = brand ? brandKey.get(norm(brand)) : 'lego';
    if (!manufacturerId) {
      unknown.add(brand!);
      return;
    }
    let setNumber = (get('setNumber') ?? '').slice(0, 40);
    const name = (get('name') ?? '').slice(0, 200);
    if (!setNumber && !name) {
      invalid++;
      return;
    }
    if (format === 'rebrickable') setNumber = setNumber.replace(/-1$/, '');
    // Schon in der Sammlung? Dann überspringen (gleiche Nummer zweimal in der Datei = zwei Sets)
    if (have.has(setKey(manufacturerId, setNumber || name))) {
      duplicates++;
      return;
    }
    const year = Number(get('year'));
    const pieces = parseNumber(get('pieces'));
    const row: ImportRow = {
      line: i + 2,
      manufacturerId,
      setNumber,
      name,
      theme: get('theme')?.slice(0, 100),
      year: Number.isInteger(year) && year > 1900 && year < 2100 ? year : undefined,
      pieces: pieces != null ? Math.round(pieces) : undefined,
      status: parseStatus(get('status')) ?? 'ovp',
      price: parseNumber(get('price')),
      purchaseDate: parseDate(get('purchaseDate')),
      wishPrice: parseNumber(get('wishPrice')),
      location: get('location')?.slice(0, 100),
      builtAt: parseDate(get('builtAt')),
      notes: get('notes')?.slice(0, 2000),
    };
    const qty = Math.min(MAX_QTY, Math.max(1, Math.floor(parseNumber(get('quantity')) ?? 1)));
    for (let k = 0; k < qty; k++) rows.push({ ...row });
  });
  return { format, rows, duplicates, invalid, unknownBrands: [...unknown].slice(0, 10) };
}
