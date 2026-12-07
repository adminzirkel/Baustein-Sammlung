import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon, Sheet, Toggle, toast } from '../components/ui';
import { getSettings, notifyChange, saveSettings, storePromise } from '../lib/db';
import { back, navigate } from '../lib/router';
import { closePdf, openPdf, type PDFDocumentProxy } from '../pdf/pdf';
import { StepRenderer } from '../pdf/stepRenderer';
import { formatDuration, today } from '../lib/util';
import { flattenSteps, indexOfRef, type BrickSet, type FlatStep, type Instruction, type Settings, type StepRef } from '../types';
import { requestMissingAdd } from './SetMissing';

interface Zoom {
  s: number;
  tx: number;
  ty: number;
}
const NO_ZOOM: Zoom = { s: 1, tx: 0, ty: 0 };
/** Längere Pausen zählen höchstens so lange als Bauzeit (an einem großen Schritt baut man auch mal länger) */
const IDLE_CAP = 8 * 60_000;

export function StepViewer({ id }: { id: string }) {
  const [ins, setIns] = useState<Instruction | null>(null);
  const [setName, setSetName] = useState('');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [renderer, setRenderer] = useState<StepRenderer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [chrome, setChrome] = useState(true);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [jump, setJump] = useState('');
  /** nächster Teil einer mehrteiligen Anleitung */
  const [nextIns, setNextIns] = useState<Instruction | null>(null);
  const [set, setSet] = useState<BrickSet | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<Zoom>(NO_ZOOM);
  const fitRef = useRef({ w: 0, h: 0 });
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });

  // --- Laden ---
  useEffect(() => {
    let doc: PDFDocumentProxy | null = null;
    let alive = true;
    (async () => {
      try {
        const s = await storePromise;
        const i = await s.instructions.get(id);
        if (!i) throw new Error('Anleitung nicht gefunden.');
        const f = await s.files.get(i.fileId);
        if (!f) throw new Error('Die PDF-Datei dieser Anleitung fehlt auf diesem Gerät. Ordne sie in der Set-Ansicht über „PDF zuordnen“ zu.');
        const set = await s.sets.get(i.setId);
        const sib = (await s.instructions.where('setId', i.setId)).sort((a, b) => a.createdAt - b.createdAt);
        const st = await getSettings();
        doc = await openPdf(f.blob);
        if (!alive) return;
        setIns(i);
        setNextIns(sib[sib.findIndex((x) => x.id === i.id) + 1] ?? null);
        setSetName(set?.name ?? '');
        setSet(set ?? null);
        setSettings(st);
        setRenderer(new StepRenderer(doc));
        setIndex(indexOfRef(flattenSteps(i, st), i.progress));
      } catch (e) {
        setError(String((e as Error)?.message ?? e));
      }
    })();
    return () => {
      alive = false;
      if (doc) closePdf(doc);
    };
  }, [id]);

  const steps: FlatStep[] = useMemo(
    () => (ins && settings ? flattenSteps(ins, { skipInfoPages: settings.skipInfoPages }) : []),
    [ins, settings?.skipInfoPages],
  );
  const step = steps[Math.min(index, steps.length - 1)];

  // --- Bildschirm anlassen ---
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const req = async () => {
      try {
        lock = await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<typeof lock> } }).wakeLock?.request('screen') ?? null;
      } catch {
        /* nicht unterstützt oder nicht erlaubt */
      }
    };
    req();
    const vis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', vis);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      lock?.release().catch(() => undefined);
    };
  }, []);

  // --- Bühnengröße beobachten ---
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStageSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [renderer]);

  const applyZoom = useCallback((z: Zoom) => {
    const { w, h } = fitRef.current;
    const stage = stageRef.current;
    if (stage) {
      const maxX = Math.max(0, (w * z.s - stage.clientWidth) / 2);
      const maxY = Math.max(0, (h * z.s - stage.clientHeight) / 2);
      z = { s: z.s, tx: Math.max(-maxX, Math.min(maxX, z.tx)), ty: Math.max(-maxY, Math.min(maxY, z.ty)) };
    }
    zoomRef.current = z;
    if (holderRef.current) holderRef.current.style.transform = `translate(${z.tx}px, ${z.ty}px) scale(${z.s})`;
  }, []);

  // --- Schritt rendern ---
  useEffect(() => {
    if (!renderer || !step || !ins || !settings || stageSize.w === 0) return;
    let alive = true;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const pageBg = (p: number) => (settings.unifyBackground ? ins.pages[p]?.bg : undefined);
    const jobFor = async (st: FlatStep) => {
      const size = await renderer.pageSize(st.page);
      const aspect = (st.rect.w * size.w) / (st.rect.h * size.h);
      const m = 8; // Rand rund um den Schritt
      const fitW = Math.max(50, Math.min(stageSize.w - 2 * m, (stageSize.h - 2 * m) * aspect));
      return {
        job: { page: st.page, rect: st.rect, width: Math.min(3600, Math.round(fitW * dpr * 1.6)), unifyBg: pageBg(st.page) },
        fitW,
        fitH: fitW / aspect,
      };
    };
    (async () => {
      setBusy(true);
      try {
        const { job, fitW, fitH } = await jobFor(step);
        const canvas = await renderer.render(job);
        if (!alive || !holderRef.current) return;
        fitRef.current = { w: fitW, h: fitH };
        canvas.style.width = fitW + 'px';
        canvas.style.height = fitH + 'px';
        canvas.className = 'step-canvas';
        holderRef.current.replaceChildren(canvas);
        applyZoom(NO_ZOOM);
        setBusy(false);
        // Nachbarschritte vorbereiten
        for (const n of [index + 1, index + 2, index - 1]) {
          const s = steps[n];
          if (s) jobFor(s).then(({ job: j }) => renderer.render(j)).catch(() => undefined);
        }
      } catch (e) {
        if (alive) {
          console.error(e);
          setBusy(false);
          toast('Dieser Schritt konnte nicht angezeigt werden.');
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [renderer, step, stageSize, settings?.unifyBackground]);

  // --- Bauzeit: zählt, solange die Anleitung sichtbar ist; lange Pausen nur bis IDLE_CAP ---
  const timeRef = useRef({ last: 0, pending: 0 });
  /** zuletzt angezeigter Schritt – wird beim Verlassen sofort gespeichert */
  const progRef = useRef<StepRef | undefined>(undefined);
  const tick = () => {
    const t = timeRef.current;
    if (!t.last) return;
    const now = Date.now();
    t.pending += Math.min(now - t.last, IDLE_CAP);
    t.last = now;
  };

  /** Fortschritt und gesammelte Bauzeit speichern */
  const persist = async (insId: string, progress?: StepRef) => {
    tick();
    const t = timeRef.current;
    const add = t.pending >= 1000 ? Math.round(t.pending) : 0;
    if (!progress && !add) return;
    t.pending -= add;
    const s = await storePromise;
    const cur = await s.instructions.get(insId);
    if (!cur) return;
    const moved = !!progress && (progress.page !== cur.progress?.page || progress.idx !== cur.progress?.idx);
    if (!moved && !add) return;
    if (moved) cur.progress = progress!;
    if (add) {
      cur.buildMs = (cur.buildMs ?? 0) + add;
      cur.startedAt ??= Date.now() - add;
    }
    cur.updatedAt = Date.now();
    await s.instructions.put(cur);
    notifyChange();
  };

  useEffect(() => {
    if (!ins?.id) return;
    const insId = ins.id;
    timeRef.current.last = document.visibilityState === 'visible' ? Date.now() : 0;
    const onVis = () => {
      if (document.visibilityState === 'visible') timeRef.current.last = Date.now();
      else {
        tick();
        timeRef.current.last = 0;
        void persist(insId, progRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      tick();
      timeRef.current.last = 0;
      void persist(insId, progRef.current);
    };
  }, [ins?.id]);

  // --- Fortschritt speichern ---
  useEffect(() => {
    if (!ins || !step) return;
    progRef.current = { page: step.page, idx: step.idx };
    const t = setTimeout(() => void persist(ins.id, { page: step.page, idx: step.idx }), 400);
    return () => clearTimeout(t);
  }, [step]);

  const go = useCallback(
    (delta: number) => setIndex((i) => Math.max(0, Math.min(steps.length - 1, i + delta))),
    [steps.length],
  );

  // --- Tastatur ---
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menu) return;
      tick();
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') go(1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, menu]);

  // --- Gesten: Tippen, Wischen, Zoomen ---
  const gesture = useRef({
    pointers: new Map<number, { x: number; y: number }>(),
    start: { x: 0, y: 0, t: 0 },
    moved: false,
    pinch: null as null | { d: number; mid: { x: number; y: number }; z: Zoom },
    pan: null as null | { x: number; y: number; z: Zoom },
    lastTap: 0,
  });

  const rel = (e: PointerEvent) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2, w: r.width, h: r.height };
  };

  const onPointerDown = (e: PointerEvent) => {
    tick();
    const g = gesture.current;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.pointers.size === 1) {
      g.start = { x: e.clientX, y: e.clientY, t: performance.now() };
      g.moved = false;
      g.pan = { x: e.clientX, y: e.clientY, z: zoomRef.current };
    } else if (g.pointers.size === 2) {
      const [a, b] = [...g.pointers.values()];
      const r = stageRef.current!.getBoundingClientRect();
      g.pinch = {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        mid: { x: (a.x + b.x) / 2 - r.left - r.width / 2, y: (a.y + b.y) / 2 - r.top - r.height / 2 },
        z: zoomRef.current,
      };
      g.moved = true;
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g.pointers.has(e.pointerId)) return;
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) > 10) g.moved = true;
    if (g.pinch && g.pointers.size >= 2) {
      const [a, b] = [...g.pointers.values()];
      const r = stageRef.current!.getBoundingClientRect();
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2 - r.left - r.width / 2, y: (a.y + b.y) / 2 - r.top - r.height / 2 };
      const z0 = g.pinch.z;
      const s = Math.max(1, Math.min(6, (z0.s * d) / g.pinch.d));
      const px = (g.pinch.mid.x - z0.tx) / z0.s;
      const py = (g.pinch.mid.y - z0.ty) / z0.s;
      applyZoom({ s, tx: mid.x - s * px, ty: mid.y - s * py });
    } else if (g.pan && zoomRef.current.s > 1.01) {
      const z0 = g.pan.z;
      applyZoom({ s: zoomRef.current.s, tx: z0.tx + (e.clientX - g.pan.x), ty: z0.ty + (e.clientY - g.pan.y) });
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g.pointers.has(e.pointerId)) return;
    g.pointers.delete(e.pointerId);
    if (g.pointers.size === 1) {
      // nach dem Zoomen mit dem verbleibenden Finger weiter verschieben
      const [p] = [...g.pointers.values()];
      g.pinch = null;
      g.pan = { x: p.x, y: p.y, z: zoomRef.current };
      return;
    }
    if (g.pointers.size > 0) return;
    g.pinch = null;
    g.pan = null;
    if (e.type === 'pointercancel') return;
    const dx = e.clientX - g.start.x;
    const dy = e.clientY - g.start.y;
    const dt = performance.now() - g.start.t;
    const zoomed = zoomRef.current.s > 1.01;
    if (!zoomed && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 800) {
      go(dx < 0 ? 1 : -1);
      return;
    }
    if (g.moved || dt > 500) return;
    const p = rel(e);
    const now = performance.now();
    const isDouble = now - g.lastTap < 300;
    g.lastTap = isDouble ? 0 : now;
    if (zoomed) {
      if (isDouble) applyZoom(NO_ZOOM);
      return;
    }
    const fx = (p.x + p.w / 2) / p.w;
    if (fx < 0.3) go(-1);
    else if (fx > 0.7) forward();
    else if (isDouble) {
      const s = 2.5;
      applyZoom({ s, tx: p.x - s * p.x, ty: p.y - s * p.y });
    } else setChrome((c) => !c);
  };

  // Am Ende eines Teils: Hinweis auf den nächsten Teil, am Ende der ganzen Anleitung: „Fertig!“
  const atEnd = steps.length > 0 && index >= steps.length - 1;
  const forward = () => {
    if (atEnd && nextIns) toast(`Das war der letzte Schritt von „${ins?.title}“. Unten geht es weiter mit „${nextIns.title}“.`);
    else if (atEnd) toast('Das war der letzte Schritt. Unten rechts auf „Fertig!“ tippen.');
    else go(1);
  };

  const finish = async () => {
    if (!ins) return;
    await persist(ins.id, step ? { page: step.page, idx: step.idx } : undefined);
    const s = await storePromise;
    const cur = await s.sets.get(ins.setId);
    const total = (await s.instructions.where('setId', ins.setId)).reduce((n, i) => n + (i.buildMs ?? 0), 0);
    if (cur && (cur.status === 'ovp' || cur.status === 'im-bau' || cur.status === 'zerlegt')) {
      await s.sets.put({ ...cur, status: 'gebaut', builtAt: cur.builtAt ?? today(), updatedAt: Date.now() });
      notifyChange();
    }
    toast(total >= 60_000 ? `Geschafft! Bauzeit: ${formatDuration(total)}` : 'Geschafft! Das Set ist jetzt gebaut.');
    navigate(`/set/${ins.setId}`, true);
  };

  const noteMissing = async () => {
    if (!ins) return;
    setMenu(false);
    const s = await storePromise;
    if (await s.parts.get(ins.setId)) navigate(`/set/${ins.setId}/teile`);
    else {
      requestMissingAdd(ins.setId);
      navigate(`/set/${ins.setId}`);
    }
  };

  // --- Einstellungen im Menü (Position bleibt erhalten) ---
  const currentRef = () => (step ? { page: step.page, idx: step.idx } : undefined);
  const updateSettings = async (patch: Partial<Settings>) => {
    const ref = currentRef();
    const next = await saveSettings(patch);
    setSettings(next);
    if (ins && 'skipInfoPages' in patch) setIndex(indexOfRef(flattenSteps(ins, next), ref));
  };
  const setPageMode = async (pageMode: boolean) => {
    if (!ins || !settings) return;
    const ref = step ? { page: step.page, idx: 0 } : undefined;
    const next = { ...ins, pageMode, updatedAt: Date.now() };
    setIns(next);
    setIndex(indexOfRef(flattenSteps(next, settings), ref));
    const s = await storePromise;
    // aktuellen Stand nehmen, damit Bauzeit und Fortschritt nicht zurückgesetzt werden
    const cur = await s.instructions.get(ins.id);
    await s.instructions.put({ ...(cur ?? next), pageMode, updatedAt: Date.now() });
    notifyChange();
  };
  const doJump = () => {
    const n = parseInt(jump, 10);
    if (!Number.isFinite(n)) return;
    let target = steps.findIndex((s) => s.kind === 'step' && s.label === n);
    if (target < 0) target = Math.max(0, Math.min(steps.length - 1, n - 1));
    setIndex(target);
    setMenu(false);
    setJump('');
  };
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast('Vollbild wird hier nicht unterstützt.');
    }
    setMenu(false);
  };

  if (error) {
    return (
      <div class="viewer viewer-msg">
        <p>{error}</p>
        <button class="btn btn-primary" onClick={() => back('/')}>
          Zurück
        </button>
      </div>
    );
  }

  const label = !step
    ? ''
    : ins?.pageMode || step.kind === 'page'
      ? `Seite ${step.page + 1}`
      : step.label != null
        ? `Schritt ${step.label}`
        : `Schritt`;

  return (
    <div class={'viewer' + (chrome ? '' : ' viewer-bare')}>
      <header class="viewer-top">
        <button class="icon-btn" onClick={() => back(ins ? `/set/${ins.setId}` : '/')} aria-label="Zurück">
          <Icon name="back" />
        </button>
        <div class="viewer-title">
          <span class="step-badge">{label}</span>
          <small>
            {setName}
            {ins && ` · ${ins.title}`}
          </small>
        </div>
        <button class="icon-btn" onClick={() => setMenu(true)} aria-label="Optionen">
          <Icon name="more" />
        </button>
      </header>

      <div
        class="stage"
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div class="holder" ref={holderRef} />
        {(!renderer || busy) && <div class="spinner" aria-label="Lädt" />}
      </div>

      <footer class="viewer-bottom">
        <button class="nav-btn" onClick={() => go(-1)} disabled={index <= 0} aria-label="Vorheriger Schritt">
          <Icon name="prev" size={28} />
        </button>
        <div class="scrub">
          <input
            type="range"
            min={0}
            max={Math.max(0, steps.length - 1)}
            value={index}
            onInput={(e) => setIndex(Number((e.target as HTMLInputElement).value))}
            aria-label="Position in der Anleitung"
          />
          <small>
            {steps.length ? index + 1 : 0} / {steps.length}
          </small>
        </div>
        {atEnd && nextIns ? (
          <button class="nav-btn nav-next nav-part" onClick={() => navigate(`/bauen/${nextIns.id}`, true)}>
            <span>Weiter: {nextIns.title}</span>
            <Icon name="next" size={20} />
          </button>
        ) : atEnd && set ? (
          <button class="nav-btn nav-next nav-part nav-finish" onClick={finish}>
            <Icon name="check" size={20} />
            <span>Fertig!</span>
          </button>
        ) : (
          <button class="nav-btn nav-next" onClick={() => go(1)} disabled={index >= steps.length - 1} aria-label="Nächster Schritt">
            <Icon name="next" size={28} />
          </button>
        )}
      </footer>

      <Sheet open={menu} onClose={() => setMenu(false)} title="Anzeige">
        <div class="sheet-body">
          <div class="segmented">
            <button class={!ins?.pageMode ? 'on' : ''} onClick={() => setPageMode(false)}>
              <Icon name="steps" /> Einzelschritte
            </button>
            <button class={ins?.pageMode ? 'on' : ''} onClick={() => setPageMode(true)}>
              <Icon name="page" /> Ganze Seiten
            </button>
          </div>
          {settings && (
            <>
              <Toggle
                label="Einheitlicher Hintergrund"
                hint="Farbige Seitenhintergründe werden weiß dargestellt"
                checked={settings.unifyBackground}
                onChange={(v) => updateSettings({ unifyBackground: v })}
              />
              <Toggle
                label="Infoseiten überspringen"
                hint="Deckblatt, Teilelisten und Werbung ausblenden"
                checked={settings.skipInfoPages}
                onChange={(v) => updateSettings({ skipInfoPages: v })}
              />
            </>
          )}
          <form
            class="jump"
            onSubmit={(e) => {
              e.preventDefault();
              doJump();
            }}
          >
            <input inputMode="numeric" placeholder="Schrittnummer" value={jump} onInput={(e) => setJump((e.target as HTMLInputElement).value)} />
            <button class="btn btn-secondary" type="submit">
              Springen
            </button>
          </form>
          <button
            class="btn btn-ghost btn-wide"
            onClick={() => {
              setIndex(0);
              setMenu(false);
              toast('Zurück zum Anfang');
            }}
            disabled={index === 0}
          >
            <Icon name="restart" /> Von vorn beginnen
          </button>
          {set && set.status !== 'wunsch' && (
            <button class="btn btn-ghost btn-wide" onClick={noteMissing}>
              <Icon name="brick" /> Fehlendes Teil notieren
            </button>
          )}
          <button class="btn btn-ghost btn-wide" onClick={() => navigate(`/korrigieren/${id}`)}>
            <Icon name="crop" /> Schritte korrigieren
          </button>
          <button class="btn btn-ghost btn-wide" onClick={fullscreen}>
            <Icon name="fullscreen" /> Vollbild
          </button>
          <p class="hint">Tippen rechts: weiter · links: zurück · Mitte: Leisten ein/aus · doppelt tippen oder mit zwei Fingern: zoomen</p>
        </div>
      </Sheet>
    </div>
  );
}
