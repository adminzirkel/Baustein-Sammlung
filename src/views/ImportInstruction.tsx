import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, TopBar } from '../components/ui';
import { notifyChange, storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { back, navigate } from '../lib/router';
import { formatBytes, uuid } from '../lib/util';
import { getShared, removeShared, takeSharedFile } from '../lib/shared';
import type { AnalyzeProgress } from '../pdf/analyze';
import { countBuildSteps, type Instruction } from '../types';

const PHASE_LABEL: Record<AnalyzeProgress['phase'], string> = {
  lesen: 'PDF wird gelesen',
  text: 'Schrittnummern werden aus dem Text gelesen',
  bild: 'Schrittnummern werden im Bild gesucht',
  nacharbeit: 'Feinabstimmung',
};

type State =
  | { kind: 'idle' }
  | { kind: 'running'; file: File; progress: AnalyzeProgress | null; started: number }
  | { kind: 'done'; ins: Instruction }
  | { kind: 'error'; message: string };

export function ImportInstruction({ setId, shared }: { setId: string; shared?: boolean }) {
  const set = useData(async () => (await storePromise).sets.get(setId), [setId]);
  const existing = useData(async () => (await storePromise).instructions.where('setId', setId), [setId]);
  const [title, setTitle] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const abortRef = useRef<AbortController | null>(null);

  const [sharedLeft, setSharedLeft] = useState(0);
  const sharedKeyRef = useRef<string | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Über „Teilen“ empfangene PDF: sofort verarbeiten
  const sharedStartedRef = useRef(false);
  const startShared = async () => {
    sharedStartedRef.current = true;
    const { files } = await getShared();
    if (!files.length) return;
    const f = await takeSharedFile(files[0].key);
    if (!f) return;
    sharedKeyRef.current = files[0].key;
    start(f);
  };
  useEffect(() => {
    if (shared && set && existing && !sharedStartedRef.current) startShared();
  }, [shared, set, existing]);

  const start = async (file: File | undefined) => {
    if (!file) return;
    if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setState({ kind: 'error', message: 'Bitte eine PDF-Datei wählen.' });
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setState({ kind: 'running', file, progress: null, started: Date.now() });
    try {
      const { analyzeInstruction } = await import('../pdf/analyze');
      const res = await analyzeInstruction(
        file,
        (p) => setState((s) => (s.kind === 'running' ? { ...s, progress: p } : s)),
        ctrl.signal,
      );
      const s = await storePromise;
      const now = Date.now();
      const fileId = uuid();
      await s.files.put({ id: fileId, name: file.name, type: 'application/pdf', size: file.size, blob: file, createdAt: now });
      const n = (existing?.length ?? 0) + 1;
      const ins: Instruction = {
        id: uuid(),
        setId,
        title: title.trim() || (n > 1 ? `Bauanleitung ${n}` : 'Bauanleitung'),
        fileId,
        fileName: file.name,
        fileSize: file.size,
        pageCount: res.pageCount,
        method: res.method,
        pages: res.pages,
        progress: { page: 0, idx: 0 },
        createdAt: now,
        updatedAt: now,
      };
      await s.instructions.put(ins);
      if (set && set.status === 'ovp') await s.sets.put({ ...set, status: 'im-bau', updatedAt: now });
      notifyChange();
      if (sharedKeyRef.current) {
        await removeShared(sharedKeyRef.current);
        sharedKeyRef.current = null;
        setSharedLeft((await getShared()).files.length);
      }
      setState({ kind: 'done', ins });
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') {
        setState({ kind: 'idle' });
        return;
      }
      console.error(e);
      const msg = String((e as Error)?.message ?? e);
      setState({
        kind: 'error',
        message: /password/i.test(msg)
          ? 'Die PDF ist mit einem Passwort geschützt und kann nicht gelesen werden.'
          : /quota|space/i.test(msg)
            ? 'Auf dem Gerät ist nicht genug Speicherplatz frei.'
            : 'Die PDF konnte nicht verarbeitet werden. Ist die Datei vollständig heruntergeladen?',
      });
    }
  };

  const p = state.kind === 'running' ? state.progress : null;
  const pct = p ? Math.round((p.done / Math.max(1, p.total)) * 100) : 0;
  let eta = '';
  if (state.kind === 'running' && p && p.phase !== 'lesen' && p.done > 5) {
    const elapsed = (Date.now() - state.started) / 1000;
    const rest = Math.max(0, (elapsed / p.done) * (p.total - p.done));
    eta = rest > 60 ? `noch ca. ${Math.ceil(rest / 60)} Min.` : `noch ca. ${Math.ceil(rest)} Sek.`;
  }

  return (
    <div class="view">
      <TopBar title="Anleitung hinzufügen" onBack={() => back(`/set/${setId}`)} />
      <div class="pad stack-gap">
        {set && <p class="muted">für {set.name}</p>}

        {(state.kind === 'idle' || state.kind === 'error') && (
          <>
            <label class="field">
              <span>Titel (optional)</span>
              <input
                value={title}
                placeholder="z. B. Heft 1 oder Bauabschnitt A"
                onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
              />
            </label>
            <label class="dropzone">
              <Icon name="upload" size={34} />
              <strong>PDF auswählen</strong>
              <span class="muted">Die Datei bleibt auf diesem Gerät.</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                class="visually-hidden"
                onChange={(e) => start((e.target as HTMLInputElement).files?.[0])}
              />
            </label>
            {state.kind === 'error' && <p class="error">{state.message}</p>}
            <div class="info-box">
              <h3>So funktioniert es</h3>
              <ol>
                <li>Die App sucht auf jeder Seite die Schrittnummern.</li>
                <li>Seiten mit mehreren Schritten werden an den Leerräumen aufgeteilt.</li>
                <li>Danach tippst du dich Schritt für Schritt durch. Fehler kannst du unter „Schritte“ korrigieren.</li>
              </ol>
              <p class="muted small">Große Anleitungen mit mehreren hundert Seiten brauchen am Handy etwa ein bis drei Minuten.</p>
            </div>
          </>
        )}

        {state.kind === 'running' && (
          <div class="analyze">
            <div class="analyze-file">
              <Icon name="page" />
              <span>
                {state.file.name}
                <small class="muted"> · {formatBytes(state.file.size)}</small>
              </span>
            </div>
            <div class="analyze-bar">
              <span style={{ width: pct + '%' }} />
            </div>
            <p>
              {p ? `${PHASE_LABEL[p.phase]} … Seite ${p.done} von ${p.total}` : 'PDF wird geöffnet …'}
              {eta && <span class="muted"> · {eta}</span>}
            </p>
            <button class="btn btn-ghost" onClick={() => abortRef.current?.abort()}>
              Abbrechen
            </button>
          </div>
        )}

        {state.kind === 'done' && (
          <div class="done">
            <div class="done-icon">
              <Icon name="check" size={30} />
            </div>
            <h2>{countBuildSteps(state.ins)} Schritte erkannt</h2>
            <p class="muted">
              {state.ins.pageCount} Seiten ·{' '}
              {state.ins.method === 'text'
                ? 'Schrittnummern aus dem PDF-Text gelesen'
                : state.ins.method === 'bild'
                  ? 'Schrittnummern im Bild erkannt'
                  : 'keine Schrittnummern gefunden, Anzeige seitenweise'}
            </p>
            <div class="btn-col">
              {sharedLeft > 0 && (
                <button
                  class="btn btn-secondary btn-wide"
                  onClick={() => {
                    setTitle('');
                    setState({ kind: 'idle' });
                    startShared();
                  }}
                >
                  <Icon name="upload" /> Nächste geteilte Datei ({sharedLeft} übrig)
                </button>
              )}
              <button class="btn btn-primary btn-wide" onClick={() => navigate(`/bauen/${state.ins.id}`, true)}>
                <Icon name="play" /> Jetzt bauen
              </button>
              <button class="btn btn-ghost btn-wide" onClick={() => navigate(`/korrigieren/${state.ins.id}`, true)}>
                <Icon name="crop" /> Erkennung prüfen
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
