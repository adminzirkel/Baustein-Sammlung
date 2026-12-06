// Zerlegt eine komplette Anleitung in Einzelschritte.
// 1. Hat die PDF eine Textebene (z. B. LEGO), werden die Schrittnummern direkt gelesen.
// 2. Sonst (z. B. BlueBrixx) werden große fette Zahlen im Seitenbild gesucht.
// 3. Anhand der Schrittnummern wird jede Seite entlang von Leerräumen aufgeteilt.
import type { DetectMethod, PageLayout, Rect, Step } from '../types';
import templateData from './digit-templates.json';
import { closePdf, openPdf, pageNumbers, renderPageToCanvas, type PDFDocumentProxy, type TextNumber } from './pdf';
import {
  bodyBox,
  contentBox,
  dedupeAnchors,
  estimateBackground,
  findNumbers,
  inkMask,
  pad,
  segment,
  union,
  type Anchor,
  type Box,
  type DigitTemplate,
  type Img,
  type RGB,
} from './layout';

export interface AnalyzeProgress {
  phase: 'lesen' | 'text' | 'bild' | 'nacharbeit';
  done: number;
  total: number;
}

export interface AnalyzeResult {
  method: DetectMethod;
  pageCount: number;
  pages: PageLayout[];
}

const ANALYSIS_WIDTH = 720;

/** Wählt die Schriftgröße, in der die Schrittnummern gesetzt sind. */
export function chooseStepFontSize(nums: TextNumber[][]): number | null {
  const bySize = new Map<number, { page: number; v: number }[]>();
  nums.forEach((arr, page) =>
    arr.forEach((n) => {
      const list = bySize.get(n.size) ?? [];
      list.push({ page, v: n.value });
      bySize.set(n.size, list);
    }),
  );
  let best: { size: number; score: number } | null = null;
  for (const [size, items] of bySize) {
    if (items.length < 3) continue;
    // Seitenzahlen erkennen: eine Zahl pro Seite mit festem Abstand zur Seitennummer
    const offsets = new Map<number, number>();
    for (const it of items) offsets.set(it.v - it.page, (offsets.get(it.v - it.page) ?? 0) + 1);
    const modeCount = Math.max(...offsets.values());
    const pagesWith = new Set(items.map((i) => i.page)).size;
    if (modeCount / items.length > 0.6 && items.length <= pagesWith * 1.1) continue;
    const sorted = [...items].sort((a, b) => a.page - b.page || a.v - b.v);
    let seq = 0;
    for (let k = 0; k + 1 < sorted.length; k++) if (sorted[k + 1].v === sorted[k].v + 1) seq++;
    if (seq < 2 || seq / items.length < 0.4) continue;
    if (!best || seq > best.score || (seq === best.score && size > best.size)) best = { size, score: seq };
  }
  return best?.size ?? null;
}

let templateCache: DigitTemplate[] | null = null;

/** Vergleichsmuster der Ziffern 0–9 (aus mehreren fetten Schriften vorberechnet). */
export function digitTemplates(): DigitTemplate[] {
  if (!templateCache) {
    templateCache = (templateData as { d: number; ar: number; v: number[] }[]).map((t) => ({
      digit: t.d,
      ar: t.ar,
      v: Float32Array.from(t.v, (x) => x / 100),
    }));
  }
  return templateCache;
}

interface PageWork {
  W: number;
  H: number;
  bg: RGB;
  anchors: Anchor[];
  /** alle Zahlen-Kandidaten der Seite (Bildmodus) */
  cands: Anchor[];
  regions: { box: Box; anchor: Anchor | null }[];
  blank: boolean;
}

function layoutPage(ink: Uint8Array, W: number, H: number, rawAnchors: Anchor[]): PageWork['regions'] | null {
  const anchors = dedupeAnchors(rawAnchors);
  const body = bodyBox(ink, W, H, anchors);
  const padPx = Math.round(Math.max(W, H) * 0.012);
  const page: Box = { x0: 0, y0: 0, x1: W, y1: H };
  if (anchors.length === 0) {
    const cb = contentBox(ink, W, body);
    if (!cb) return null;
    return [{ box: pad(cb, padPx, page), anchor: null }];
  }
  const regions = segment(ink, W, body, anchors);
  const out = regions.map((r) => {
    const a = r.anchors[0];
    const cb = contentBox(ink, W, r.box);
    const box = cb ? union(cb, a) : r.box;
    return { box: pad(box, padPx, r.box), anchor: a };
  });
  const values = out.map((r) => r.anchor?.value);
  const allKnown = values.every((v) => v != null) && new Set(values).size === values.length;
  const confident = out.every((r) => (r.anchor?.conf ?? 0) >= 0.6);
  if (allKnown && confident) out.sort((a, b) => (a.anchor!.value ?? 0) - (b.anchor!.value ?? 0));
  return out;
}

function toRect(b: Box, W: number, H: number): Rect {
  return { x: b.x0 / W, y: b.y0 / H, w: (b.x1 - b.x0) / W, h: (b.y1 - b.y0) / H };
}

async function renderForAnalysis(doc: PDFDocumentProxy, index: number, canvas: HTMLCanvasElement) {
  const page = await doc.getPage(index + 1);
  await renderPageToCanvas(page, ANALYSIS_WIDTH, canvas);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
  page.cleanup();
  const img: Img = { width: id.width, height: id.height, data: id.data };
  const bg = estimateBackground(img);
  const ink = inkMask(img, bg);
  return { img, bg, ink };
}

/** Schrittnummern ohne Textebene: Ausreißer bei Größe und Erkennung verwerfen. */
function filterImageAnchors(all: Anchor[][], heights: number[]): (a: Anchor, H: number) => boolean {
  const rel: number[] = [];
  all.forEach((arr, i) => arr.forEach((a) => a.conf >= 0.5 && rel.push((a.y1 - a.y0) / heights[i])));
  if (rel.length === 0) return () => false;
  rel.sort((a, b) => a - b);
  // dichteste Häufung der relativen Höhen finden
  let bestCenter = rel[Math.floor(rel.length / 2)], bestCount = 0;
  for (const c of rel) {
    const n = rel.filter((r) => Math.abs(r - c) <= c * 0.12).length;
    if (n > bestCount) {
      bestCount = n;
      bestCenter = c;
    }
  }
  return (a, H) => {
    const r = (a.y1 - a.y0) / H;
    return Math.abs(r - bestCenter) <= bestCenter * 0.22 && a.conf >= 0.45;
  };
}

/** Glättet erkannte Nummern zu einer fortlaufenden Folge. */
function smoothSequence(pages: PageWork[]) {
  const entries = pages.flatMap((p) => p.regions.filter((r) => r.anchor).map((r) => r.anchor!));
  let prev: number | null = null;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const exp: number | null = prev == null ? null : prev + 1;
    if (exp != null && e.value != null && prev != null && e.value <= prev && e.value > prev - 3) {
      e.value = exp; // doppelt erkannte Nummer
    } else if (exp != null && e.value !== exp) {
      const next = entries[i + 1]?.value;
      if (e.value == null || e.conf < 0.6 || next === exp + 1) e.value = exp;
    }
    if (e.value == null && prev == null) e.value = 1;
    prev = e.value;
  }
}

export async function analyzeInstruction(
  file: Blob,
  onProgress: (p: AnalyzeProgress) => void,
  signal?: AbortSignal,
): Promise<AnalyzeResult> {
  const doc = await openPdf(file);
  try {
    return await analyzeDocument(doc, onProgress, signal);
  } finally {
    await closePdf(doc);
  }
}

export async function analyzeDocument(
  doc: PDFDocumentProxy,
  onProgress: (p: AnalyzeProgress) => void,
  signal?: AbortSignal,
): Promise<AnalyzeResult> {
  const N = doc.numPages;
  const check = () => {
    if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
  };

  // Phase 1: Textebene lesen
  const textNums: TextNumber[][] = [];
  for (let i = 0; i < N; i++) {
    check();
    const page = await doc.getPage(i + 1);
    textNums.push(await pageNumbers(page));
    page.cleanup();
    if (i % 5 === 0) onProgress({ phase: 'lesen', done: i + 1, total: N });
  }
  const stepSize = chooseStepFontSize(textNums);
  const method: DetectMethod = stepSize != null ? 'text' : 'bild';
  const templates = method === 'bild' ? digitTemplates() : [];

  // Phase 2: Seiten rendern und aufteilen
  const canvas = document.createElement('canvas');
  const work: PageWork[] = [];
  for (let i = 0; i < N; i++) {
    check();
    const { img, bg, ink } = await renderForAnalysis(doc, i, canvas);
    const W = img.width, H = img.height;
    let anchors: Anchor[];
    let cands: Anchor[] = [];
    if (stepSize != null) {
      anchors = textNums[i]
        .filter((n) => Math.abs(n.size - stepSize) <= 0.5)
        .map((n) => ({
          x0: Math.max(0, Math.floor(n.x * W)),
          y0: Math.max(0, Math.floor((n.y + n.h * 0.2) * H)),
          x1: Math.min(W, Math.ceil((n.x + n.w) * W)),
          y1: Math.min(H, Math.ceil((n.y + n.h) * H)),
          value: n.value,
          conf: 1,
        }));
    } else {
      cands = findNumbers(img, ink, templates);
      anchors = cands.filter((a) => a.isolated);
    }
    const regions = layoutPage(ink, W, H, anchors);
    work.push({ W, H, bg, anchors, cands, regions: regions ?? [], blank: regions == null });
    onProgress({ phase: method, done: i + 1, total: N });
    // dem Browser Luft lassen
    if (i % 3 === 0) await new Promise((r) => setTimeout(r, 0));
  }

  // Phase 3 (nur Bildmodus): unplausible Nummern verwerfen und betroffene Seiten neu aufteilen
  if (method === 'bild') {
    const keep = filterImageAnchors(work.map((w) => w.anchors), work.map((w) => w.H));
    const redo: number[] = [];
    let prev = 0;
    work.forEach((w, i) => {
      const accepted = w.anchors.filter((a) => keep(a, w.H));
      // Nummern auf der Zeichnung nur übernehmen, wenn sie in die Nummernfolge passen
      const known = new Set(accepted.map((a) => a.value));
      const extra = w.cands
        .filter((a) => !a.isolated && a.conf >= 0.55 && keep(a, w.H) && a.value != null && !known.has(a.value))
        .sort((a, b) => (a.value ?? 0) - (b.value ?? 0));
      for (const a of extra) {
        const v = a.value!;
        if (v > prev && v <= prev + accepted.length + 3) {
          accepted.push(a);
          known.add(v);
        }
      }
      const vals = accepted.map((a) => a.value ?? 0);
      if (vals.length) prev = Math.max(prev, ...vals.filter((v) => v < prev + 50));
      const same =
        accepted.length === w.anchors.length && accepted.every((a) => w.anchors.includes(a));
      if (!same) {
        w.anchors = accepted;
        redo.push(i);
      }
    });
    for (let k = 0; k < redo.length; k++) {
      check();
      const i = redo[k];
      const { img, ink } = await renderForAnalysis(doc, i, canvas);
      const regions = layoutPage(ink, img.width, img.height, work[i].anchors);
      work[i].regions = regions ?? [];
      work[i].blank = regions == null;
      onProgress({ phase: 'nacharbeit', done: k + 1, total: redo.length });
    }
    smoothSequence(work);
  }

  const pages: PageLayout[] = work.map((w, i) => {
    const steps: Step[] = w.regions.map((r) => ({
      page: i,
      rect: toRect(r.box, w.W, w.H),
      kind: r.anchor ? 'step' : 'page',
      label: r.anchor?.value ?? undefined,
    }));
    return { page: i, steps, hidden: w.blank || undefined, bg: w.bg };
  });
  const anySteps = pages.some((p) => p.steps.some((s) => s.kind === 'step'));
  return { method: anySteps ? method : 'seiten', pageCount: N, pages };
}
