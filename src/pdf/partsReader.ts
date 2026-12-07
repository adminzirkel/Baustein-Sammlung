// Teileliste am Ende einer Anleitung finden und die einzelnen Teile ausschneiden
// (im Browser, mit pdf.js). Die Bildanalyse steckt in partsPage.ts.
import type { DraftPart } from '../lib/partsDraft';
import type { Instruction } from '../types';
import type { Box, Img } from './layout';
import {
  cropSpot,
  findQtyLabels,
  locateParts,
  pickPartsRun,
  spotColor,
  typicalLabelHeight,
  type PageCandidate,
  type QtyLabel,
} from './partsPage';
import { renderPageToCanvas, type PDFDocumentProxy, type PDFPageProxy } from './pdf';
import * as pdfjs from 'pdfjs-dist';
import { digitTemplates, markTemplates } from './templates';

import { t } from '../i18n';

/** Breite beim Suchen der Seiten (schnell) und beim Ausschneiden (genug Details für die Erkennung). */
const SCAN_WIDTH = 1600;
const CROP_WIDTH = 2400;
const MAX_SCAN = 60;

export interface FoundPage {
  page: number;
  /** Anzahl der Mengenangaben */
  count: number;
  /** kleines Vorschaubild (JPEG-Daten-URL) */
  thumb: string;
}

const check = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
};

const QTY_TEXT = /^\s*(?:(\d{1,4})\s*[x×X]|[x×X]\s*(\d{1,4}))\s*$/;

/** Mengenangaben und alle übrigen Texte (z. B. Elementnummern) aus der Textebene, in Pixeln. */
async function textLayer(page: PDFPageProxy, W: number): Promise<{ labels: QtyLabel[]; other: Box[] }> {
  const vp = page.getViewport({ scale: W / page.getViewport({ scale: 1 }).width });
  const content = await page.getTextContent();
  const labels: QtyLabel[] = [];
  const other: Box[] = [];
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const tx = pdfjs.Util.transform(vp.transform, item.transform);
    const h = Math.hypot(tx[2], tx[3]);
    const w = item.width * vp.scale;
    const box = { x0: Math.floor(tx[4]), y0: Math.floor(tx[5] - h * 0.8), x1: Math.ceil(tx[4] + w), y1: Math.ceil(tx[5] + h * 0.1) };
    const m = QTY_TEXT.exec(item.str);
    const qty = m ? parseInt(m[1] ?? m[2], 10) : 0;
    if (qty) labels.push({ ...box, qty, conf: 1 });
    else other.push(box);
  }
  return { labels, other };
}

function imageOf(canvas: HTMLCanvasElement): Img {
  const id = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
  return { width: id.width, height: id.height, data: id.data };
}

async function pageLabels(doc: PDFDocumentProxy, index: number, width: number, canvas: HTMLCanvasElement) {
  const page = await doc.getPage(index + 1);
  try {
    await renderPageToCanvas(page, width, canvas);
    const img = imageOf(canvas);
    const text = await textLayer(page, canvas.width);
    // Mit Mengen in der Textebene werden auch die übrigen Texte (Elementnummern) aus den Ausschnitten entfernt
    if (text.labels.length) return { img, labels: text.labels, erase: text.other };
    return { img, labels: findQtyLabels(img, digitTemplates(), markTemplates()), erase: [] as Box[] };
  } finally {
    page.cleanup();
  }
}

function thumbOf(canvas: HTMLCanvasElement, w = 220): string {
  const t = document.createElement('canvas');
  t.width = w;
  t.height = Math.round((canvas.height / canvas.width) * w);
  t.getContext('2d')!.drawImage(canvas, 0, 0, t.width, t.height);
  return t.toDataURL('image/jpeg', 0.7);
}

const median = (xs: number[]) => {
  const a = [...xs].sort((p, q) => p - q);
  return a.length ? a[a.length >> 1] : 0;
};

/**
 * Sucht die Teileliste von hinten: Seiten mit Mengenangaben, bis eine Seite ohne Angaben
 * (oder mit Bauschritten) kommt. Leere Seiten ganz am Ende (Werbung, Rückseite) werden
 * übersprungen. Aus den Kandidaten wird der Block mit einheitlicher Schrifthöhe gewählt.
 */
export async function findPartsPages(
  doc: PDFDocumentProxy,
  ins: Instruction | undefined,
  onProgress: (checked: number, page: number) => void,
  signal?: AbortSignal,
): Promise<FoundPage[]> {
  const N = doc.numPages;
  const stepPages = new Set((ins?.pages ?? []).filter((p) => p.steps.some((s) => s.kind === 'step')).map((p) => p.page));
  // Ohne erkannte Bauschritte hilft die Aufteilung nicht weiter
  if (stepPages.size < 3) stepPages.clear();
  const canvas = document.createElement('canvas');
  const cands: (FoundPage & PageCandidate)[] = [];
  let skipped = 0;
  for (let i = N - 1, n = 0; i >= 0 && n < MAX_SCAN; i--, n++) {
    check(signal);
    onProgress(n + 1, i);
    const { labels } = await pageLabels(doc, i, SCAN_WIDTH, canvas);
    // Seiten mit Bauschritten gehören nicht dazu – außer sie sind voller Mengenangaben
    // (die Schritterkennung hält dunkle Teile manchmal für Schrittnummern)
    if (!labels.length || (stepPages.has(i) && labels.length < 10)) {
      if (cands.length || ++skipped > 4) break;
      continue;
    }
    cands.push({ page: i, count: labels.length, lh: median(labels.map((l) => l.y1 - l.y0)), thumb: thumbOf(canvas) });
    // früh aufhören, wenn die letzten drei Seiten nicht mehr zur bisherigen Liste passen
    if (cands.length > 3) {
      const before = cands.slice(0, -3);
      const ref = typicalLabelHeight(before);
      const total = before.reduce((t, c) => t + c.count, 0);
      if (total >= 20 && cands.slice(-3).every((c) => Math.abs(c.lh / ref - 1) > 0.2)) break;
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  return pickPartsRun(cands).map(({ page, count, thumb }) => ({ page, count, thumb }));
}

/** Vorschaubild einer beliebigen Seite (für die manuelle Auswahl). */
export async function pageThumb(doc: PDFDocumentProxy, index: number): Promise<FoundPage> {
  const canvas = document.createElement('canvas');
  const { labels } = await pageLabels(doc, index, SCAN_WIDTH, canvas);
  return { page: index, count: labels.length, thumb: thumbOf(canvas) };
}

function toBlob(img: Img): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d')!.putImageData(new ImageData(img.data as Uint8ClampedArray<ArrayBuffer>, img.width, img.height), 0, 0);
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error(t('Bild konnte nicht erzeugt werden')))), 'image/jpeg', 0.9),
  );
}

/** Schneidet alle Teile der gewählten Seiten aus, in Lesereihenfolge (Spalten von links nach rechts). */
export async function extractParts(
  doc: PDFDocumentProxy,
  pages: number[],
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
  /** vor die Teile-IDs (mehrere PDFs in einem Zwischenstand) */
  idPrefix = '',
): Promise<DraftPart[]> {
  const canvas = document.createElement('canvas');
  const out: DraftPart[] = [];
  for (let k = 0; k < pages.length; k++) {
    check(signal);
    onProgress(k, pages.length);
    const index = pages[k];
    const { img, labels, erase } = await pageLabels(doc, index, CROP_WIDTH, canvas);
    const parsed = locateParts(img, labels, undefined, erase);
    const col = img.width * 0.04;
    const spots = [...parsed.spots].sort((a, b) => Math.round(a.label.x0 / col) - Math.round(b.label.x0 / col) || a.label.y0 - b.label.y0);
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const crop = cropSpot(img, parsed, sp);
      const rgb = spotColor(img, parsed, sp);
      out.push({
        id: `${idPrefix}${index}-${i}`,
        page: index,
        qty: sp.label.qty,
        conf: sp.label.conf,
        crop: crop ? await toBlob(crop) : undefined,
        rgb: rgb?.map((v) => v.toString(16).padStart(2, '0')).join(''),
        item: 0,
      });
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  onProgress(pages.length, pages.length);
  return out;
}
