// Korrektur der automatischen Schritterkennung, Seite für Seite.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, TopBar, toast } from '../components/ui';
import { notifyChange, storePromise } from '../lib/db';
import { back } from '../lib/router';
import { closePdf, openPdf, renderPageToCanvas, type PDFDocumentProxy } from '../pdf/pdf';
import type { Instruction, PageLayout, Rect, Step } from '../types';

import { t } from '../i18n';

function sortSteps(steps: Step[]): Step[] {
  const labeled = steps.every((s) => s.label != null);
  return [...steps].sort((a, b) =>
    labeled ? (a.label ?? 0) - (b.label ?? 0) : Math.abs(a.rect.y - b.rect.y) > 0.05 ? a.rect.y - b.rect.y : a.rect.x - b.rect.x,
  );
}

export function StepEditor({ id }: { id: string }) {
  const [ins, setIns] = useState<Instruction | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [draw, setDraw] = useState<Rect | null>(null);
  const [pageInput, setPageInput] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasHolder = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let d: PDFDocumentProxy | null = null;
    (async () => {
      const s = await storePromise;
      const i = await s.instructions.get(id);
      if (!i) return;
      const f = await s.files.get(i.fileId);
      if (!f) return;
      d = await openPdf(f.blob);
      setIns(i);
      setDoc(d);
      setPage(i.progress?.page ?? 0);
    })();
    return () => {
      if (d) closePdf(d);
    };
  }, [id]);

  useEffect(() => {
    if (!doc || !canvasHolder.current) return;
    let alive = true;
    (async () => {
      const p = await doc.getPage(page + 1);
      const w = Math.min(2400, Math.round((wrapRef.current?.clientWidth ?? 360) * Math.min(2, devicePixelRatio || 1)));
      const c = await renderPageToCanvas(p, w);
      if (!alive || !canvasHolder.current) return;
      c.className = 'editor-canvas';
      canvasHolder.current.replaceChildren(c);
    })();
    setSelected(null);
    return () => {
      alive = false;
    };
  }, [doc, page]);

  if (!ins) return <div class="loading">{t('Lade …')}</div>;
  const layout: PageLayout = ins.pages[page] ?? { page, steps: [] };

  const save = async (nextLayout: PageLayout) => {
    const pages = ins.pages.map((p) => (p.page === page ? nextLayout : p));
    const next = { ...ins, pages, updatedAt: Date.now() };
    setIns(next);
    const s = await storePromise;
    await s.instructions.put(next);
    notifyChange();
  };

  const update = (steps: Step[], extra: Partial<PageLayout> = {}) =>
    save({ ...layout, ...extra, steps: sortSteps(steps), manual: true });

  const pos = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) };
  };
  const onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('.box')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    start.current = pos(e);
    setSelected(null);
  };
  const onMove = (e: PointerEvent) => {
    if (!start.current) return;
    const p = pos(e);
    const a = start.current;
    setDraw({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) });
  };
  const onUp = () => {
    start.current = null;
    if (draw && draw.w > 0.04 && draw.h > 0.04) {
      const nextNum = Math.max(0, ...ins.pages.slice(0, page + 1).flatMap((p) => p.steps.map((s) => s.label ?? 0))) + 1;
      const label = layout.steps.some((s) => s.label != null) ? nextNum : undefined;
      update([...layout.steps, { page, rect: draw, kind: 'step', label }]);
      toast(t('Schritt hinzugefügt'));
    }
    setDraw(null);
  };

  const goPage = (p: number) => setPage(Math.max(0, Math.min(ins.pageCount - 1, p)));
  const stepsHere = layout.steps;

  return (
    <div class="view editor">
      <TopBar title={t('Schritte korrigieren')} onBack={() => back(`/set/${ins.setId}`)} />
      <div class="editor-nav">
        <button class="icon-btn" onClick={() => goPage(page - 1)} disabled={page <= 0} aria-label={t('Vorherige Seite')}>
          <Icon name="prev" />
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = parseInt(pageInput, 10);
            if (Number.isFinite(n)) goPage(n - 1);
            setPageInput('');
          }}
        >
          <input
            inputMode="numeric"
            aria-label={t('Seite')}
            placeholder={t('Seite {0} / {1}', [page + 1, ins.pageCount])}
            value={pageInput}
            onInput={(e) => setPageInput((e.target as HTMLInputElement).value)}
          />
        </form>
        <button class="icon-btn" onClick={() => goPage(page + 1)} disabled={page >= ins.pageCount - 1} aria-label={t('Nächste Seite')}>
          <Icon name="next" />
        </button>
      </div>

      <p class="hint pad-x">
        {layout.hidden
          ? t('Diese Seite ist ausgeblendet.')
          : t('{0} {1} auf dieser Seite. Rahmen antippen zum Auswählen, auf freier Fläche ziehen für einen neuen Schritt.', [stepsHere.length, stepsHere.length === 1 ? t('Bereich') : t('Bereiche')])}
      </p>

      <div class="editor-wrap" ref={wrapRef}>
        <div class="editor-page" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div ref={canvasHolder} />
          {!layout.hidden &&
            stepsHere.map((s, k) => (
              <button
                class={'box' + (s.kind === 'page' ? ' box-page' : '') + (selected === k ? ' box-on' : '')}
                style={{ left: s.rect.x * 100 + '%', top: s.rect.y * 100 + '%', width: s.rect.w * 100 + '%', height: s.rect.h * 100 + '%' }}
                onClick={() => setSelected(selected === k ? null : k)}
                aria-label={t('Bereich {0}', [k + 1])}
              >
                <span>{s.kind === 'page' ? t('Info') : s.label ?? k + 1}</span>
              </button>
            ))}
          {draw && (
            <div class="box box-draw" style={{ left: draw.x * 100 + '%', top: draw.y * 100 + '%', width: draw.w * 100 + '%', height: draw.h * 100 + '%' }} />
          )}
          {layout.hidden && <div class="hidden-veil">{t('Ausgeblendet')}</div>}
        </div>
      </div>

      <div class="editor-tools">
        {selected != null && stepsHere[selected] && (
          <button class="btn btn-danger-ghost" onClick={() => { update(stepsHere.filter((_, k) => k !== selected)); setSelected(null); }}>
            <Icon name="trash" />{' '}{t('Bereich löschen')}</button>
        )}
        <button class="btn btn-secondary" onClick={() => update([{ page, rect: { x: 0, y: 0, w: 1, h: 1 }, kind: 'step', label: stepsHere.find((s) => s.label != null)?.label }])}>
          <Icon name="page" />{' '}{t('Ganze Seite = 1 Schritt')}</button>
        <button class="btn btn-ghost" onClick={() => save({ ...layout, hidden: !layout.hidden, manual: true })}>
          <Icon name={layout.hidden ? 'eye' : 'eyeOff'} /> {layout.hidden ? t('Einblenden') : t('Seite ausblenden')}
        </button>
      </div>
    </div>
  );
}
