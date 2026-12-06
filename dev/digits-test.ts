// Entwicklungswerkzeug: zeigt die Ziffern-Kandidaten einzelner Seiten.
import { digitTemplates } from '../src/pdf/analyze';
import { estimateBackground, findNumbers, inkMask } from '../src/pdf/layout';
import { openPdf, renderPageToCanvas } from '../src/pdf/pdf';

const params = new URLSearchParams(location.search);
(async () => {
  const blob = await (await fetch('/test-pdfs/' + params.get('file'))).blob();
  const doc = await openPdf(blob);
  const out: unknown[] = [];
  const t = digitTemplates();
  out.push({ templates: t.length, ar1: t.filter((x) => x.digit === 1).map((x) => x.ar.toFixed(2)) });
  for (const pi of (params.get('pages') ?? '').split(',').map(Number)) {
    const page = await doc.getPage(pi + 1);
    const c = await renderPageToCanvas(page, 720);
    const id = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    const img = { width: id.width, height: id.height, data: id.data };
    const ink = inkMask(img, estimateBackground(img));
    const infos: unknown[] = [];
    const found = findNumbers(img, ink, t, (i) => infos.push(i));
    out.push({ page: pi, H: c.height, candidates: infos, found });
  }
  (window as any).__result = out;
})().catch((e) => ((window as any).__error = String(e?.stack ?? e)));
