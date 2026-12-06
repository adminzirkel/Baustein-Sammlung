// Entwicklungswerkzeug: analysiert eine PDF aus /test-pdfs und zeichnet die erkannten Schritte ein.
import { analyzeInstruction } from '../src/pdf/analyze';
import { openPdf, renderPageToCanvas } from '../src/pdf/pdf';

const params = new URLSearchParams(location.search);
const file = params.get('file')!;
const show = (params.get('pages') ?? '').split(',').filter(Boolean).map(Number);
const log = document.getElementById('log')!;

(async () => {
  const t0 = performance.now();
  const blob = await (await fetch('/test-pdfs/' + file)).blob();
  const res = await analyzeInstruction(blob, (p) => { log.textContent = `${p.phase} ${p.done}/${p.total}`; });
  const ms = performance.now() - t0;
  const doc = await openPdf(blob);
  const out = document.getElementById('out')!;
  for (const pi of show) {
    const page = await doc.getPage(pi + 1);
    const c = await renderPageToCanvas(page, 600);
    const ctx = c.getContext('2d')!;
    const layout = res.pages[pi];
    ctx.lineWidth = 3;
    layout.steps.forEach((s, k) => {
      ctx.strokeStyle = s.kind === 'step' ? ['#e00', '#0a0', '#00e', '#e0e'][k % 4] : '#f90';
      ctx.strokeRect(s.rect.x * c.width, s.rect.y * c.height, s.rect.w * c.width, s.rect.h * c.height);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(`#${k} L${s.label ?? '-'}`, s.rect.x * c.width + 4, (s.rect.y + s.rect.h) * c.height - 6);
    });
    c.style.cssText = 'border:1px solid #999;margin:4px';
    c.title = 'Seite ' + pi;
    out.appendChild(c);
  }
  const summary = {
    method: res.method, pages: res.pageCount, ms: Math.round(ms),
    steps: res.pages.reduce((n, p) => n + p.steps.filter((s) => s.kind === 'step').length, 0),
    infoPages: res.pages.reduce((n, p) => n + p.steps.filter((s) => s.kind === 'page').length, 0),
    hidden: res.pages.filter((p) => p.hidden).length,
    labels: res.pages.flatMap((p) => p.steps.filter((s) => s.kind === 'step').map((s) => s.label)),
    perPage: res.pages.map((p) => p.steps.length),
  };
  (window as any).__result = summary;
  log.textContent = JSON.stringify({ ...summary, labels: undefined, perPage: undefined });
})().catch((e) => { (window as any).__error = String(e?.stack ?? e); log.textContent = 'FEHLER ' + e; });
