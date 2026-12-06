// Rendert einzelne Schritte (Ausschnitte einer PDF-Seite) und hält die letzten im Speicher.
import type { Rect } from '../types';
import { renderRegion, type PDFDocumentProxy } from './pdf';

export interface RenderJob {
  page: number;
  rect: Rect;
  /** gewünschte Breite in Gerätepixeln */
  width: number;
  /** Hintergrundfarbe der Seite, die durch Weiß ersetzt werden soll */
  unifyBg?: [number, number, number];
}

const MAX_CACHE = 6;

export class StepRenderer {
  private cache = new Map<string, Promise<HTMLCanvasElement>>();
  private sizes = new Map<number, { w: number; h: number }>();
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly doc: PDFDocumentProxy) {}

  /** Seitengröße in PDF-Punkten */
  async pageSize(page: number): Promise<{ w: number; h: number }> {
    const known = this.sizes.get(page);
    if (known) return known;
    const p = await this.doc.getPage(page + 1);
    const vp = p.getViewport({ scale: 1 });
    const size = { w: vp.width, h: vp.height };
    this.sizes.set(page, size);
    return size;
  }

  private key(j: RenderJob) {
    const r = j.rect;
    return `${j.page}|${r.x.toFixed(4)},${r.y.toFixed(4)},${r.w.toFixed(4)},${r.h.toFixed(4)}|${Math.round(j.width / 64)}|${j.unifyBg?.join(',') ?? ''}`;
  }

  render(job: RenderJob): Promise<HTMLCanvasElement> {
    const k = this.key(job);
    const hit = this.cache.get(k);
    if (hit) {
      // als zuletzt benutzt markieren
      this.cache.delete(k);
      this.cache.set(k, hit);
      return hit;
    }
    const task = this.chain.then(() => this.doRender(job));
    this.chain = task.catch(() => undefined);
    this.cache.set(k, task);
    task.catch(() => this.cache.delete(k));
    while (this.cache.size > MAX_CACHE) {
      const oldest = this.cache.keys().next().value as string;
      this.cache.delete(oldest);
    }
    return task;
  }

  private async doRender(job: RenderJob): Promise<HTMLCanvasElement> {
    const page = await this.doc.getPage(job.page + 1);
    const canvas = await renderRegion(page, job.rect, job.width);
    if (job.unifyBg) unifyBackground(canvas, job.unifyBg);
    return canvas;
  }
}

/** Ersetzt die Hintergrundfarbe der Seite durch Weiß (weiche Kanten bleiben erhalten). */
export function unifyBackground(canvas: HTMLCanvasElement, bg: [number, number, number]) {
  const [br, bgc, bb] = bg;
  if (br > 240 && bgc > 240 && bb > 240) return; // schon (fast) weiß
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.abs(d[i] - br) + Math.abs(d[i + 1] - bgc) + Math.abs(d[i + 2] - bb);
    if (dist < 30) {
      d[i] = d[i + 1] = d[i + 2] = 255;
    } else if (dist < 60) {
      const t = (60 - dist) / 30; // 0..1 Richtung Weiß
      d[i] += (255 - d[i]) * t;
      d[i + 1] += (255 - d[i + 1]) * t;
      d[i + 2] += (255 - d[i + 2]) * t;
    }
  }
  ctx.putImageData(img, 0, 0);
}
