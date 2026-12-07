// Teileliste aus der Anleitung lesen: Teilelisten-Seiten finden, Teile ausschneiden,
// per Bilderkennung bestimmen lassen, prüfen und als Teileliste des Sets speichern.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NoppiSays } from '../components/Noppi';
import { confirmDialog, Icon, Progress, toast, TopBar } from '../components/ui';
import { BrickognizeError, recognizePart, toLot } from '../lib/brickognize';
import { notifyChange, storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { colorName } from '../lib/parts';
import {
  colorOptions,
  deleteDraft,
  draftDoubts,
  draftLots,
  draftState,
  draftToList,
  loadDraft,
  saveDraft,
  refreshColors,
  withResult,
  type DraftPart,
  type Doubt,
  type PartsDraft,
} from '../lib/partsDraft';
import { toSetNum } from '../lib/rebrickable';
import { back, navigate } from '../lib/router';
import { nf } from '../lib/util';
import type { FoundPage } from '../pdf/partsReader';
import { closePdf, openPdf, type PDFDocumentProxy } from '../pdf/pdf';
import type { Instruction } from '../types';
import { ColorPicker } from './ColorPicker';
import { BRICKOGNIZE_CONSENT_KEY } from './PhotoPartSearch';
import { PartImg, Swatch } from './PartsBrowser';

const CONSENT_KEY = BRICKOGNIZE_CONSENT_KEY;
const PAGE = 60;
const GAP_MS = 250;

/** Gefundene Seite mit der Anleitung (PDF), in der sie steht. */
type Found = FoundPage & { ins: string };
type PagesPhase = { k: 'pages'; found: Found[]; off: Set<string>; missing: string[] };
type Phase =
  | { k: 'start' }
  | { k: 'scan'; part: number; page: number }
  | PagesPhase
  | { k: 'cut'; done: number; total: number }
  | { k: 'work' };
type Manual = { from: string; to: string; ins: string };

const pageKey = (f: Found) => `${f.ins}|${f.page}`;

type Filter = 'alle' | 'pruefen' | 'fehlt';

const DOUBT_LABEL: Record<Doubt, string> = { teil: 'Teil prüfen', farbe: 'Farbe prüfen', menge: 'Menge prüfen' };

const parts = (n: number) => (n === 1 ? '1 Teil' : `${nf.format(n)} Teile`);
const kinds = (n: number) => (n === 1 ? '1 Teileart' : `${nf.format(n)} Teilearten`);
const isAbort = (e: unknown) => (e as Error)?.name === 'AbortError';

export function PartsReader({ id }: { id: string }) {
  const data = useData(async () => {
    const s = await storePromise;
    const ins = (await s.instructions.where('setId', id)).sort((a, b) => a.createdAt - b.createdAt);
    return {
      set: await s.sets.get(id),
      ins,
      list: await s.parts.get(id),
      draft: await loadDraft(s, id),
      consent: !!(await s.kv.get(CONSENT_KEY))?.value,
    };
  }, [id]);
  const [phase, setPhase] = useState<Phase>({ k: 'start' });
  const [draft, setDraftState] = useState<PartsDraft | null>(null);
  const draftRef = useRef<PartsDraft | null>(null);
  const [run, setRun] = useState<{ done: number; total: number } | null>(null);
  const [consent, setConsent] = useState(false);
  const [manual, setManual] = useState<Manual>({ from: '', to: '', ins: '' });
  const docsRef = useRef(new Map<string, PDFDocumentProxy>());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (data?.consent) setConsent(true);
  }, [data?.consent]);
  useEffect(
    () => () => {
      abortRef.current?.abort();
      for (const doc of docsRef.current.values()) closePdf(doc);
    },
    [],
  );

  const setDraft = (d: PartsDraft | null) => {
    draftRef.current = d;
    setDraftState(d);
  };

  if (!data) return <div class="loading">Lade …</div>;
  const { set, ins } = data;
  const title = set ? `Teileliste lesen: ${set.name}` : 'Teileliste lesen';
  const topBar = <TopBar title={title} onBack={() => back(`/set/${id}`)} />;
  if (!set) {
    return (
      <div class="view">
        {topBar}
        <p class="pad">Set nicht gefunden.</p>
      </div>
    );
  }
  if (!ins.length) {
    return (
      <div class="view">
        {topBar}
        <section class="section">
          <NoppiSays pose="think">
            Dafür brauche ich die PDF-Anleitung des Sets. Füge sie zuerst in der Set-Ansicht hinzu – dann lese ich die Teileliste am Ende
            der Anleitung aus.
          </NoppiSays>
          <a class="btn btn-secondary" href={`#/set/${id}`}>
            Zum Set
          </a>
        </section>
      </div>
    );
  }
  const multi = ins.length > 1;
  const insOrder = new Map(ins.map((i, k) => [i.id, k]));
  const byOrder = (a: Found, b: Found) => (insOrder.get(a.ins) ?? 0) - (insOrder.get(b.ins) ?? 0) || a.page - b.page;

  const getDoc = async (i: Instruction): Promise<PDFDocumentProxy> => {
    const have = docsRef.current.get(i.id);
    if (have) return have;
    const s = await storePromise;
    const f = await s.files.get(i.fileId);
    if (!f)
      throw new Error(
        multi ? `Die PDF von „${i.title}“ fehlt auf diesem Gerät.` : 'Die PDF-Datei dieser Anleitung fehlt auf diesem Gerät.',
      );
    const doc = await openPdf(f.blob);
    docsRef.current.set(i.id, doc);
    return doc;
  };

  const newAbort = () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    return ac;
  };

  // Bei mehrteiligen Anleitungen wird in jeder PDF gesucht (die Teileliste kann in jedem Teil stehen)
  const scan = async () => {
    const ac = newAbort();
    setPhase({ k: 'scan', part: 0, page: 0 });
    try {
      const { findPartsPages } = await import('../pdf/partsReader');
      const found: Found[] = [];
      const missing: string[] = [];
      for (let k = 0; k < ins.length; k++) {
        const i = ins[k];
        let doc: PDFDocumentProxy;
        try {
          doc = await getDoc(i);
        } catch (e) {
          if (!multi) throw e;
          missing.push(i.title);
          continue;
        }
        const res = await findPartsPages(doc, i, (_checked, page) => setPhase({ k: 'scan', part: k, page }), ac.signal);
        found.push(...res.map((f) => ({ ...f, ins: i.id })));
      }
      if (missing.length === ins.length) throw new Error('Die PDF-Dateien dieser Anleitung fehlen auf diesem Gerät.');
      setManual((m) => ({ ...m, ins: m.ins || ins.find((i) => !missing.includes(i.title))!.id }));
      setPhase({ k: 'pages', found, off: new Set(), missing });
    } catch (e) {
      if (!isAbort(e)) toast((e as Error).message);
      setPhase({ k: 'start' });
    }
  };

  const addPages = async (insId: string, indices: number[], cur: PagesPhase) => {
    const ac = newAbort();
    try {
      const i = ins.find((x) => x.id === insId);
      if (!i) return;
      const doc = await getDoc(i);
      const { pageThumb } = await import('../pdf/partsReader');
      const have = new Set(cur.found.filter((f) => f.ins === insId).map((f) => f.page));
      const extra: Found[] = [];
      for (const n of indices) {
        if (ac.signal.aborted) return;
        if (n < 0 || n >= doc.numPages || have.has(n)) continue;
        extra.push({ ...(await pageThumb(doc, n)), ins: insId });
      }
      setPhase({ ...cur, found: [...cur.found, ...extra].sort(byOrder) });
    } catch (e) {
      if (!isAbort(e)) toast((e as Error).message);
    }
  };

  const cut = async (sel: Found[]) => {
    const ac = newAbort();
    setPhase({ k: 'cut', done: 0, total: sel.length });
    try {
      const { extractParts } = await import('../pdf/partsReader');
      const groups = ins
        .map((i, k) => ({ i, k, pages: sel.filter((f) => f.ins === i.id).map((f) => f.page) }))
        .filter((g) => g.pages.length);
      const list: DraftPart[] = [];
      let done = 0;
      for (const g of groups) {
        const doc = await getDoc(g.i);
        // Teile aus weiteren PDFs bekommen eigene IDs
        const prefix = g.k ? `${g.k}:` : '';
        const parts = await extractParts(doc, g.pages, (d) => setPhase({ k: 'cut', done: done + d, total: sel.length }), ac.signal, prefix);
        list.push(...parts);
        done += g.pages.length;
      }
      const now = Date.now();
      const d: PartsDraft = {
        setId: id,
        insId: groups[0].i.id,
        pages: sel.map((f) => f.page),
        sources: groups.map((g) => ({ insId: g.i.id, pages: g.pages })),
        parts: list,
        createdAt: now,
        updatedAt: now,
      };
      await saveDraft(await storePromise, d);
      setDraft(d);
      setPhase({ k: 'work' });
    } catch (e) {
      if (!isAbort(e)) toast((e as Error).message);
      setPhase({ k: 'start' });
    }
  };

  const update = (partId: string, fn: (p: DraftPart) => DraftPart, persist = true) => {
    const d = draftRef.current;
    if (!d) return;
    const next = { ...d, parts: d.parts.map((p) => (p.id === partId ? fn(p) : p)) };
    setDraft(next);
    if (persist) storePromise.then((s) => saveDraft(s, next));
  };

  const recognize = async () => {
    const s = await storePromise;
    if (!consent) {
      await s.kv.put({ id: CONSENT_KEY, value: true });
      setConsent(true);
    }
    const ac = newAbort();
    const todo = (draftRef.current?.parts ?? []).filter((p) => !p.result && p.crop && !p.removed);
    setRun({ done: 0, total: todo.length });
    try {
      for (let k = 0; k < todo.length; k++) {
        if (ac.signal.aborted) break;
        setRun({ done: k, total: todo.length });
        const p = todo[k];
        try {
          const r = await recognizePart(p.crop!, ac.signal);
          update(p.id, (x) => withResult(x, r), k % 5 === 4);
        } catch (e) {
          if (isAbort(e)) break;
          if (e instanceof BrickognizeError) {
            toast(e.message);
            break;
          }
          update(p.id, (x) => ({ ...x, error: (e as Error).message }), false);
        }
        await new Promise((r) => setTimeout(r, GAP_MS));
      }
    } finally {
      if (draftRef.current) await saveDraft(s, draftRef.current);
      setRun(null);
    }
  };

  const save = async () => {
    const d = draftRef.current;
    if (!d) return;
    const list = draftToList(d, toSetNum(set.setNumber));
    if (!list.lots.length) {
      toast('Noch kein Teil erkannt – starte zuerst die Erkennung.');
      return;
    }
    const s = await storePromise;
    const old = await s.parts.get(id);
    if (old?.source === 'rebrickable' && old.setNum === list.setNum) {
      const ok = await confirmDialog({
        title: 'Teileliste ersetzen?',
        text: 'Für dieses Set gibt es schon eine Teileliste von Rebrickable. Sie wird durch die gelesene Liste ersetzt.',
        confirm: 'Ersetzen',
      });
      if (!ok) return;
    }
    await s.parts.put(list);
    // Zwischenstand bleibt auf dem Gerät, damit sich die Liste später noch korrigieren lässt
    await saveDraft(s, d);
    notifyChange();
    toast(`Teileliste gespeichert: ${kinds(list.lots.length)}`);
    navigate(`/set/${id}/teile`, true);
  };

  const discard = async () => {
    const ok = await confirmDialog({
      title: 'Zwischenstand verwerfen?',
      text: 'Ausgeschnittene und erkannte Teile gehen verloren.',
      confirm: 'Verwerfen',
      danger: true,
    });
    if (!ok) return;
    abortRef.current?.abort();
    await deleteDraft(await storePromise, id);
    setDraft(null);
    setPhase({ k: 'start' });
  };

  const resume = () => {
    if (!data.draft) return;
    // ältere Zwischenstände bekommen die verbesserte Farbwahl (selbst gewählte Farben bleiben)
    setDraft(refreshColors(data.draft));
    setPhase({ k: 'work' });
  };

  return (
    <div class="view">
      {topBar}
      {phase.k === 'start' && (
        <section class="section reader">
          <NoppiSays pose="point">
            Viele Anleitungen zeigen am Ende alle Teile mit einer Menge wie <b>„12x“</b>. Ich suche diese Seiten, schneide jedes Teil aus
            und lasse es erkennen. Danach schaust du die Liste kurz durch – fertig ist die Teileliste.
            {multi && <> Deine Anleitung hat {ins.length} Teile – ich schaue in allen nach.</>}
          </NoppiSays>
          {data.draft && !draft && (
            <div class="info-box">
              <h3>
                {data.list?.source === 'anleitung' ? 'Gespeicherte Erkennung' : 'Zwischenstand'} vom{' '}
                {new Date(data.draft.updatedAt).toLocaleDateString('de-DE')}
              </h3>
              <p>
                {kinds(data.draft.parts.length)} ausgeschnitten, davon {nf.format(data.draft.parts.filter((p) => p.result).length)} erkannt.
              </p>
              <button class="btn btn-primary" onClick={resume}>
                {data.list?.source === 'anleitung' ? 'Ansehen und korrigieren' : 'Weitermachen'}
              </button>
            </div>
          )}
          {data.list?.source === 'rebrickable' && (
            <p class="muted small">Dieses Set hat schon eine Teileliste von Rebrickable. Eine gelesene Liste würde sie ersetzen.</p>
          )}
          <button class={'btn ' + (data.draft ? 'btn-secondary' : 'btn-primary')} onClick={scan}>
            <Icon name="search" size={18} /> {data.draft ? 'Neu beginnen' : 'Teileliste suchen'}
          </button>
          <p class="muted small">Die Seiten werden auf diesem Gerät untersucht – die PDF verlässt das Gerät nicht.</p>
        </section>
      )}

      {phase.k === 'scan' && (
        <section class="section reader">
          <p>
            <strong>Suche die Teileliste …</strong>{' '}
            <span class="muted small">
              {multi && `${ins[phase.part]?.title} · `}Seite {phase.page + 1}
            </span>
          </p>
          <div class="mini-spin" aria-hidden="true" />
          <button class="btn btn-ghost btn-small" onClick={() => abortRef.current?.abort()}>
            Abbrechen
          </button>
        </section>
      )}

      {phase.k === 'pages' && (
        <PagePicker phase={phase} ins={ins} onChange={setPhase} onAdd={addPages} onCut={cut} manual={manual} setManual={setManual} />
      )}

      {phase.k === 'cut' && (
        <section class="section reader">
          <p>
            <strong>Schneide die Teile aus …</strong>{' '}
            <span class="muted small">
              Seite {Math.min(phase.done + 1, phase.total)} von {phase.total}
            </span>
          </p>
          <Progress value={phase.done} max={phase.total || 1} />
          <button class="btn btn-ghost btn-small" onClick={() => abortRef.current?.abort()}>
            Abbrechen
          </button>
        </section>
      )}

      {phase.k === 'work' && draft && (
        <Work
          draft={draft}
          run={run}
          consent={consent}
          onRecognize={recognize}
          onStop={() => abortRef.current?.abort()}
          onUpdate={update}
          onSave={save}
          onDiscard={discard}
        />
      )}
    </div>
  );
}

/** Seitenbereich, z. B. „S. 60–62“. */
const range = (pages: Found[]) =>
  pages.length === 1 ? `Seite ${pages[0].page + 1}` : `Seite ${pages[0].page + 1} bis ${pages[pages.length - 1].page + 1}`;

function PagePicker(props: {
  phase: PagesPhase;
  ins: Instruction[];
  onChange: (p: Phase) => void;
  onAdd: (insId: string, indices: number[], cur: PagesPhase) => void;
  onCut: (pages: Found[]) => void;
  manual: Manual;
  setManual: (m: Manual) => void;
}) {
  const { phase, ins } = props;
  const { found, off, missing } = phase;
  const multi = ins.length > 1;
  const on = found.filter((f) => !off.has(pageKey(f)));
  const total = on.reduce((n, f) => n + f.count, 0);
  const groups = ins.map((i) => ({ i, pages: found.filter((f) => f.ins === i.id) }));
  const withPages = groups.filter((g) => g.pages.length);
  const without = groups.filter((g) => !g.pages.length && !missing.includes(g.i.title));
  const toggle = (f: Found) => {
    const next = new Set(off);
    const k = pageKey(f);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    props.onChange({ ...phase, off: next });
  };
  const addRange = () => {
    const a = parseInt(props.manual.from, 10),
      b = parseInt(props.manual.to || props.manual.from, 10);
    if (!a || !b || b < a) {
      toast('Bitte Seitenzahlen von–bis eingeben.');
      return;
    }
    if (b - a > 59) {
      toast('Höchstens 60 Seiten auf einmal.');
      return;
    }
    props.onAdd(
      props.manual.ins || ins[0].id,
      Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i),
      phase,
    );
  };
  return (
    <section class="section reader">
      {withPages.length ? (
        <NoppiSays pose="happy">
          Gefunden!{' '}
          {withPages.length === 1 ? (
            <>
              Die Teileliste steht {multi && `in „${withPages[0].i.title}“ `}auf {range(withPages[0].pages)}.
            </>
          ) : (
            <>Teilelisten stehen in {withPages.map((g) => `„${g.i.title}“ (${range(g.pages)})`).join(' und ')}.</>
          )}{' '}
          Tippe eine Seite an, um sie auszulassen.
        </NoppiSays>
      ) : (
        <NoppiSays pose="think">
          Ich habe keine Teileliste gefunden. Wenn du weißt, auf welchen Seiten sie steht, gib sie unten ein.
        </NoppiSays>
      )}
      {withPages.map((g) => (
        <div class="page-group">
          {multi && <h4 class="page-group-title">{g.i.title}</h4>}
          <ul class="page-picks">
            {g.pages.map((f) => (
              <li>
                <button
                  class={'page-pick' + (off.has(pageKey(f)) ? ' off' : '')}
                  onClick={() => toggle(f)}
                  aria-pressed={!off.has(pageKey(f))}
                >
                  <img src={f.thumb} alt={`Seite ${f.page + 1}`} />
                  <span>
                    S. {f.page + 1} · {f.count ? kinds(f.count) : 'keine Mengen'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {g.pages[0].page > 0 && (
            <button class="btn btn-ghost btn-small" onClick={() => props.onAdd(g.i.id, [g.pages[0].page - 1], phase)}>
              <Icon name="plus" size={16} /> Seite {g.pages[0].page} davor dazunehmen
            </button>
          )}
        </div>
      ))}
      {multi && withPages.length > 0 && without.length > 0 && (
        <p class="muted small">In {without.map((g) => `„${g.i.title}“`).join(' und ')} habe ich keine Teileliste gefunden.</p>
      )}
      {missing.length > 0 && (
        <p class="muted small">Die PDF von {missing.map((t) => `„${t}“`).join(' und ')} fehlt auf diesem Gerät und wurde übersprungen.</p>
      )}
      <div class="field-row page-range">
        {multi && (
          <label class="field">
            <span>in</span>
            <select
              value={props.manual.ins}
              onChange={(e) => props.setManual({ ...props.manual, ins: (e.target as HTMLSelectElement).value })}
            >
              {ins
                .filter((i) => !missing.includes(i.title))
                .map((i) => (
                  <option value={i.id}>{i.title}</option>
                ))}
            </select>
          </label>
        )}
        <label class="field">
          <span>Seite von</span>
          <input
            inputMode="numeric"
            value={props.manual.from}
            onInput={(e) => props.setManual({ ...props.manual, from: (e.target as HTMLInputElement).value })}
          />
        </label>
        <label class="field">
          <span>bis</span>
          <input
            inputMode="numeric"
            value={props.manual.to}
            onInput={(e) => props.setManual({ ...props.manual, to: (e.target as HTMLInputElement).value })}
          />
        </label>
        <button class="btn btn-secondary btn-small" onClick={addRange}>
          Hinzufügen
        </button>
      </div>
      <div class="reader-actions">
        <button class="btn btn-primary" disabled={!on.length} onClick={() => props.onCut(on)}>
          <Icon name="grid" size={18} /> {on.length ? `${kinds(total)} ausschneiden` : 'Erst Seiten wählen'}
        </button>
        <button class="btn btn-ghost" onClick={() => props.onChange({ k: 'start' })}>
          Zurück
        </button>
      </div>
    </section>
  );
}

function Work(props: {
  draft: PartsDraft;
  run: { done: number; total: number } | null;
  consent: boolean;
  onRecognize: () => void;
  onStop: () => void;
  onUpdate: (id: string, fn: (p: DraftPart) => DraftPart, persist?: boolean) => void;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const { draft, run } = props;
  const [filter, setFilter] = useState<Filter>('alle');
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const urls = useRef(new Map<string, string>());
  useEffect(
    () => () => {
      for (const u of urls.current.values()) URL.revokeObjectURL(u);
    },
    [],
  );
  const cropUrl = (p: DraftPart) => {
    if (!p.crop) return undefined;
    let u = urls.current.get(p.id);
    if (!u) {
      u = URL.createObjectURL(p.crop);
      urls.current.set(p.id, u);
    }
    return u;
  };

  const states = useMemo(() => new Map(draft.parts.map((p) => [p.id, draftState(p)])), [draft]);
  const active = draft.parts.filter((p) => !p.removed);
  const open_ = active.filter((p) => states.get(p.id) === 'offen').length;
  const check = active.filter((p) => states.get(p.id) === 'unsicher').length;
  const failed = active.filter((p) => states.get(p.id) === 'fehlt').length;
  const lots = useMemo(() => draftLots(draft.parts), [draft]);
  const pieces = lots.reduce((n, l) => n + l.qty, 0);
  const shown = draft.parts.filter((p) => {
    const st = states.get(p.id);
    if (filter === 'pruefen') return st === 'unsicher';
    if (filter === 'fehlt') return st === 'fehlt' || (p.removed ?? false);
    return true;
  });
  useEffect(() => setLimit(PAGE), [filter]);
  const minutes = Math.max(1, Math.round((open_ * 0.6) / 60));

  return (
    <>
      <section class="section reader">
        <p class="muted small">
          {kinds(draft.parts.length)} von {draft.pages.length === 1 ? '1 Seite' : `${draft.pages.length} Seiten`} ausgeschnitten
          {lots.length ? ` · erkannt: ${kinds(lots.length)}, ${parts(pieces)}` : ''}
        </p>
        {run ? (
          <div class="info-box">
            <p>
              <strong>
                Erkenne Teile … {nf.format(run.done)} von {nf.format(run.total)}
              </strong>
            </p>
            <Progress value={run.done} max={run.total || 1} />
            <button class="btn btn-ghost btn-small" onClick={props.onStop}>
              Anhalten
            </button>
          </div>
        ) : (
          open_ > 0 && (
            <div class="info-box">
              <h3>{open_ === draft.parts.length ? 'Teile erkennen' : `Noch ${kinds(open_)} zu erkennen`}</h3>
              {!props.consent && (
                <p class="small">
                  Zum Erkennen schickt die App die kleinen Teilebilder – keine Seiten, keine PDF – an den kostenlosen Dienst{' '}
                  <a href="https://brickognize.com/" target="_blank" rel="noopener noreferrer">
                    Brickognize
                  </a>
                  . Andere Daten werden nicht übertragen.
                </p>
              )}
              <p class="muted small">
                Dauert etwa {minutes === 1 ? '1 Minute' : `${minutes} Minuten`}. Du kannst jederzeit anhalten und später weitermachen.
              </p>
              <button class="btn btn-primary" onClick={props.onRecognize}>
                <Icon name="search" size={18} /> {props.consent ? 'Erkennung starten' : 'Einverstanden, Teile erkennen'}
              </button>
            </div>
          )
        )}
      </section>

      <section class="section">
        <div class="segmented segmented-scroll" role="tablist" aria-label="Filter">
          <button role="tab" class={filter === 'alle' ? 'on' : ''} aria-selected={filter === 'alle'} onClick={() => setFilter('alle')}>
            Alle ({nf.format(draft.parts.length)})
          </button>
          <button
            role="tab"
            class={filter === 'pruefen' ? 'on' : ''}
            aria-selected={filter === 'pruefen'}
            onClick={() => setFilter('pruefen')}
          >
            Bitte prüfen ({nf.format(check)})
          </button>
          <button role="tab" class={filter === 'fehlt' ? 'on' : ''} aria-selected={filter === 'fehlt'} onClick={() => setFilter('fehlt')}>
            Ohne Treffer ({nf.format(failed + draft.parts.filter((p) => p.removed).length)})
          </button>
        </div>
        {filter === 'pruefen' && check > 0 && (
          <p class="muted small">
            Hier ist die Erkennung unsicher. Tippe auf ein Teil, um einen anderen Vorschlag oder eine andere Farbe zu wählen.
          </p>
        )}
        <ul class="reader-list">
          {shown.slice(0, limit).map((p) => (
            <ReaderRow
              key={p.id}
              p={p}
              state={states.get(p.id)!}
              crop={cropUrl(p)}
              open={open === p.id}
              onToggle={() => setOpen(open === p.id ? null : p.id)}
              onUpdate={props.onUpdate}
            />
          ))}
        </ul>
        {shown.length > limit && (
          <button class="btn btn-ghost" onClick={() => setLimit(limit + PAGE)}>
            Weitere {nf.format(Math.min(PAGE, shown.length - limit))} zeigen
          </button>
        )}
        {!shown.length && <p class="muted">Nichts in dieser Ansicht.</p>}
      </section>

      <section class="section reader-save">
        {(open_ > 0 || failed > 0) && lots.length > 0 && (
          <p class="muted small">
            {kinds(open_ + failed)} ohne Erkennung {open_ + failed === 1 ? 'wird' : 'werden'} nicht übernommen.
          </p>
        )}
        <button class="btn btn-primary" disabled={!lots.length || !!run} onClick={props.onSave}>
          <Icon name="check" size={18} /> Teileliste speichern{lots.length ? ` (${kinds(lots.length)})` : ''}
        </button>
        <button class="btn btn-ghost btn-small" onClick={props.onDiscard}>
          Zwischenstand verwerfen
        </button>
      </section>
    </>
  );
}

function ReaderRow(props: {
  p: DraftPart;
  state: ReturnType<typeof draftState>;
  crop?: string;
  open: boolean;
  onToggle: () => void;
  onUpdate: (id: string, fn: (p: DraftPart) => DraftPart, persist?: boolean) => void;
}) {
  const { p, state } = props;
  const items = p.result?.items ?? [];
  const item = items[p.item] ?? items[0];
  const lot = item ? toLot(item, p.colorId ?? p.result?.colors[0], p.qty) : undefined;
  const suggested = useMemo(() => colorOptions(p.result, p.rgb).map((o) => o.id), [p.result, p.rgb]);
  const doubts = state === 'unsicher' ? draftDoubts(p) : [];
  const setQty = (v: string) => {
    const n = parseInt(v, 10);
    // selbst eingetragene Menge gilt als geprüft
    props.onUpdate(p.id, (x) => (Number.isFinite(n) && n >= 0 ? { ...x, qty: Math.min(n, 9999), conf: 1 } : x));
  };
  return (
    <li class={`reader-row st-${state}${p.removed ? ' removed' : ''}${props.open ? ' open' : ''}`}>
      <div class="reader-head">
        {props.crop ? (
          <img class="reader-crop" src={props.crop} alt="Ausschnitt aus der Anleitung" />
        ) : (
          <span class="reader-crop empty">?</span>
        )}
        <label class="reader-qty">
          <input
            type="number"
            min={0}
            max={9999}
            value={p.qty}
            onChange={(e) => setQty((e.target as HTMLInputElement).value)}
            aria-label="Menge"
          />
          <span>×</span>
        </label>
        <button class="reader-text" onClick={props.onToggle} disabled={!item} aria-expanded={props.open}>
          {lot ? (
            <>
              <strong>{lot.name}</strong>
              <small class="muted">
                <Swatch rgb={lot.rgb} trans={lot.trans} size={12} /> {colorName(lot.color)} · {lot.part}
              </small>
            </>
          ) : (
            <strong class="muted">
              {state === 'offen' ? 'Noch nicht erkannt' : p.error ? 'Fehler bei der Erkennung' : 'Kein Teil erkannt'}
            </strong>
          )}
          {state === 'unsicher' && !p.removed && (
            <span class="tag tag-check">{doubts.length === 1 ? DOUBT_LABEL[doubts[0]] : 'Bitte prüfen'}</span>
          )}
        </button>
        {lot && <PartImg lot={lot} size={48} />}
        <button
          class="icon-btn"
          onClick={() => props.onUpdate(p.id, (x) => ({ ...x, removed: !x.removed }))}
          aria-label={p.removed ? 'Wieder aufnehmen' : 'Entfernen'}
          title={p.removed ? 'Wieder aufnehmen' : 'Entfernen'}
        >
          <Icon name={p.removed ? 'refresh' : 'trash'} size={18} />
        </button>
      </div>
      {props.open && item && (
        <div class="reader-body">
          <p class="small muted">Welches Teil ist es?</p>
          <div class="reader-alts">
            {items.map((it, i) => (
              <button
                class={'reader-alt' + (i === p.item ? ' on' : '')}
                onClick={() => props.onUpdate(p.id, (x) => ({ ...x, item: i, picked: true }))}
                aria-pressed={i === p.item}
              >
                {it.img ? <img src={it.img} alt="" loading="lazy" referrerpolicy="no-referrer" /> : <span class="alt-noimg" />}
                <span>
                  {it.name}
                  <small class="muted"> · {it.id}</small>
                </span>
              </button>
            ))}
          </div>
          <ColorPicker
            value={lot && lot.colorId >= 0 ? lot.colorId : undefined}
            suggested={suggested}
            measured={p.rgb}
            unknown={lot && lot.colorId < 0 ? lot.color : undefined}
            onPick={(id) => props.onUpdate(p.id, (x) => ({ ...x, colorId: id, colorPicked: true }))}
          />
        </div>
      )}
    </li>
  );
}
