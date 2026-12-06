// Laden von PDF-Dateien mit pdf.js. Große Anleitungen (100 MB und mehr) werden
// stückweise aus dem Blob gelesen, damit das Handy nicht alles im Speicher halten muss.
import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const assetBase = new URL('./pdfjs/', document.baseURI).href;

class BlobRangeTransport extends pdfjs.PDFDataRangeTransport {
  constructor(private readonly blob: Blob) {
    super(blob.size, null);
  }
  override requestDataRange(begin: number, end: number): void {
    this.blob
      .slice(begin, end)
      .arrayBuffer()
      .then((buf) => this.onDataRange(begin, new Uint8Array(buf)))
      .catch((err) => console.error('PDF-Lesefehler', err));
  }
}

export async function openPdf(blob: Blob): Promise<PDFDocumentProxy> {
  const task = pdfjs.getDocument({
    range: new BlobRangeTransport(blob),
    rangeChunkSize: 1 << 20,
    disableAutoFetch: true,
    disableStream: true,
    cMapUrl: assetBase + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: assetBase + 'standard_fonts/',
    wasmUrl: assetBase + 'wasm/',
    enableXfa: false,
  });
  return task.promise;
}

/** Gibt alle Ressourcen eines geöffneten Dokuments frei. */
export async function closePdf(doc: PDFDocumentProxy): Promise<void> {
  await doc.loadingTask.destroy();
}

export type { PDFDocumentProxy, PDFPageProxy };

export interface TextNumber {
  value: number;
  /** relative Koordinaten 0..1 */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Schriftgröße in PDF-Punkten */
  size: number;
}

/** Liest alle reinen Zahlen (1–4 Stellen) aus der Textebene einer Seite. */
export async function pageNumbers(page: PDFPageProxy): Promise<TextNumber[]> {
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const out: TextNumber[] = [];
  for (const item of content.items) {
    if (!('str' in item)) continue;
    const str = item.str.trim();
    if (!/^\d{1,4}$/.test(str)) continue;
    const tx = pdfjs.Util.transform(vp.transform, item.transform);
    const fontH = Math.hypot(tx[2], tx[3]);
    if (fontH < 1) continue;
    const width = item.width * (vp.scale || 1);
    const left = tx[4];
    const top = tx[5] - fontH;
    out.push({
      value: parseInt(str, 10),
      x: left / vp.width,
      y: top / vp.height,
      w: Math.max(width, fontH * 0.5) / vp.width,
      h: fontH / vp.height,
      size: Math.round(fontH * 2) / 2,
    });
  }
  return out;
}

/** Rendert eine Seite in ein Canvas mit vorgegebener Breite (für die Analyse). */
export async function renderPageToCanvas(
  page: PDFPageProxy,
  width: number,
  canvas: HTMLCanvasElement = document.createElement('canvas'),
): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 });
  const scale = width / base.width;
  const vp = page.getViewport({ scale });
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  await page.render({ canvas, viewport: vp }).promise;
  return canvas;
}

/**
 * Rendert einen Ausschnitt (relative Koordinaten) einer Seite in ein Canvas,
 * sodass der Ausschnitt `targetWidth` Pixel breit wird.
 */
export async function renderRegion(
  page: PDFPageProxy,
  rect: { x: number; y: number; w: number; h: number },
  targetWidth: number,
  canvas: HTMLCanvasElement = document.createElement('canvas'),
  maxPixels = 12_000_000,
): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 });
  let scale = targetWidth / (rect.w * base.width);
  const px = rect.w * base.width * scale * rect.h * base.height * scale;
  if (px > maxPixels) scale *= Math.sqrt(maxPixels / px);
  const vp = page.getViewport({
    scale,
    offsetX: -rect.x * base.width * scale,
    offsetY: -rect.y * base.height * scale,
  });
  canvas.width = Math.max(1, Math.round(rect.w * base.width * scale));
  canvas.height = Math.max(1, Math.round(rect.h * base.height * scale));
  await page.render({ canvas, viewport: vp }).promise;
  return canvas;
}
