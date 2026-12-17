import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, TopBar } from '../components/ui';
import { notifyChange, storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { back, navigate } from '../lib/router';
import { formatBytes, uuid } from '../lib/util';
import { getShared, removeShared, takeSharedFile } from '../lib/shared';
import type { AnalyzeProgress } from '../pdf/analyze';
import { countBuildSteps, type Instruction } from '../types';

import { LOCALE, t } from '../i18n';

const PHASE_LABEL: Record<AnalyzeProgress['phase'], string> = {
  lesen: t('PDF wird gelesen'),
  text: t('Schrittnummern werden aus dem Text gelesen'),
  bild: t('Schrittnummern werden im Bild gesucht'),
  nacharbeit: t('Feinabstimmung'),
};

type State =
  | { kind: 'idle' }
  | { kind: 'running'; file: File; progress: AnalyzeProgress | null; started: number; nr: number; of: number }
  | { kind: 'done'; list: Instruction[] }
  | { kind: 'error'; message: string };

const DEFAULT_TITLE = t('Bauanleitung');
/** Dateien in natürlicher Reihenfolge („teil2“ vor „teil10“). */
const byName = (a: File, b: File) => a.name.localeCompare(b.name, LOCALE, { numeric: true, sensitivity: 'base' });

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
    const first = files.find((x) => !x.type.startsWith('image/'));
    if (!first) return;
    const f = await takeSharedFile(first.key);
    if (!f) return;
    sharedKeyRef.current = first.key;
    start([f]);
  };
  useEffect(() => {
    if (shared && set && existing && !sharedStartedRef.current) startShared();
  }, [shared, set, existing]);

  /** Eine oder mehrere PDFs nacheinander einlesen (z. B. Teil 1 und Teil 2 einer Anleitung). */
  const start = async (picked: File[]) => {
    if (!picked.length) return;
    const pdfs = picked.filter((f) => !f.type || f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    if (pdfs.length < picked.length) {
      setState({ kind: 'error', message: picked.length === 1 ? t('Bitte eine PDF-Datei wählen.') : t('Bitte nur PDF-Dateien wählen.') });
      return;
    }
    const files = [...pdfs].sort(byName);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const done: Instruction[] = [];
    for (let k = 0; k < files.length; k++) {
      const file = files[k];
      setState({ kind: 'running', file, progress: null, started: Date.now(), nr: k + 1, of: files.length });
      try {
        done.push(await importOne(file, files.length, ctrl.signal));
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') {
          setState(done.length ? { kind: 'done', list: done } : { kind: 'idle' });
          return;
        }
        console.error(e);
        const msg = String((e as Error)?.message ?? e);
        const why = /password/i.test(msg)
          ? t('Die PDF ist mit einem Passwort geschützt und kann nicht gelesen werden.')
          : /quota|space/i.test(msg)
            ? t('Auf dem Gerät ist nicht genug Speicherplatz frei.')
            : t('Die PDF konnte nicht verarbeitet werden. Ist die Datei vollständig heruntergeladen?');
        setState({
          kind: 'error',
          message: files.length > 1 ? `${file.name}: ${why}${done.length ? t(' Die Dateien davor sind gespeichert.') : ''}` : why,
        });
        return;
      }
    }
    setState({ kind: 'done', list: done });
  };

  const importOne = async (file: File, batch: number, signal: AbortSignal): Promise<Instruction> => {
    const { analyzeInstruction } = await import('../pdf/analyze');
    const res = await analyzeInstruction(file, (p) => setState((s) => (s.kind === 'running' ? { ...s, progress: p } : s)), signal);
    const s = await storePromise;
    const now = Date.now();
    const fileId = uuid();
    await s.files.put({ id: fileId, name: file.name, type: 'application/pdf', size: file.size, blob: file, createdAt: now });
    // Mehrteilige Anleitung: „Teil 1“, „Teil 2“ …; eine einzelne frühere „Bauanleitung“ wird zu „Teil 1“
    const before = (await s.instructions.where('setId', setId)).sort((a, b) => a.createdAt - b.createdAt);
    const nr = before.length + 1;
    const typed = title.trim();
    const name = typed ? (batch > 1 ? t('{0} (Teil {1})', [typed, nr]) : typed) : nr > 1 || batch > 1 ? t('Teil {0}', [nr]) : DEFAULT_TITLE;
    if (before.length === 1 && before[0].title === DEFAULT_TITLE) {
      await s.instructions.put({ ...before[0], title: t('Teil 1'), updatedAt: now });
    }
    const ins: Instruction = {
      id: uuid(),
      setId,
      title: name,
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
    const cur = await s.sets.get(setId);
    if (cur && cur.status === 'ovp') await s.sets.put({ ...cur, status: 'im-bau', updatedAt: now });
    notifyChange();
    if (sharedKeyRef.current) {
      await removeShared(sharedKeyRef.current);
      sharedKeyRef.current = null;
      setSharedLeft((await getShared()).files.length);
    }
    return ins;
  };

  const p = state.kind === 'running' ? state.progress : null;
  const pct = p ? Math.round((p.done / Math.max(1, p.total)) * 100) : 0;
  let eta = '';
  if (state.kind === 'running' && p && p.phase !== 'lesen' && p.done > 5) {
    const elapsed = (Date.now() - state.started) / 1000;
    const rest = Math.max(0, (elapsed / p.done) * (p.total - p.done));
    eta = rest > 60 ? t('noch ca. {0} Min.', [Math.ceil(rest / 60)]) : t('noch ca. {0} Sek.', [Math.ceil(rest)]);
  }

  return (
    <div class="view">
      <TopBar title={t('Anleitung hinzufügen')} onBack={() => back(`/set/${setId}`)} />
      <div class="pad stack-gap">
        {set && <p class="muted">{t('für {0}', [set.name])}</p>}

        {(state.kind === 'idle' || state.kind === 'error') && (
          <>
            <label class="field">
              <span>{t('Titel (optional)')}</span>
              <input
                value={title}
                placeholder={t('z. B. Heft 1 oder Bauabschnitt A')}
                onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
              />
            </label>
            <label class="dropzone">
              <Icon name="upload" size={34} />
              <strong>{t('PDF auswählen')}</strong>
              <span class="muted">{t('Die Datei bleibt auf diesem Gerät.')}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                multiple
                class="visually-hidden"
                onChange={(e) => {
                  const input = e.target as HTMLInputElement;
                  const files = Array.from(input.files ?? []);
                  input.value = '';
                  start(files);
                }}
              />
            </label>
            <p class="muted small">
              {t(
                'Besteht die Anleitung aus mehreren PDFs (Teil 1, Teil 2 …)? Wähle alle auf einmal aus (lange auf die erste Datei tippen, dann die weiteren antippen) – oder füge sie nacheinander hinzu.',
              )}
            </p>
            {state.kind === 'error' && <p class="error">{state.message}</p>}
            <div class="info-box">
              <h3>{t('So funktioniert es')}</h3>
              <ol>
                <li>{t('Die App sucht auf jeder Seite die Schrittnummern.')}</li>
                <li>{t('Seiten mit mehreren Schritten werden an den Leerräumen aufgeteilt.')}</li>
                <li>{t('Danach tippst du dich Schritt für Schritt durch. Fehler kannst du unter „Schritte“ korrigieren.')}</li>
              </ol>
              <p class="muted small">{t('Große Anleitungen mit mehreren hundert Seiten brauchen am Handy etwa ein bis drei Minuten.')}</p>
            </div>
          </>
        )}

        {state.kind === 'running' && (
          <div class="analyze">
            <div class="analyze-file">
              <Icon name="page" />
              <span>
                {state.file.name}
                <small class="muted">
                  {' '}
                  · {formatBytes(state.file.size)}
                  {state.of > 1 && t(' · Datei {0} von {1}', [state.nr, state.of])}
                </small>
              </span>
            </div>
            <div class="analyze-bar">
              <span style={{ width: pct + '%' }} />
            </div>
            <p>
              {p ? t('{0} … Seite {1} von {2}', [PHASE_LABEL[p.phase], p.done, p.total]) : t('PDF wird geöffnet …')}
              {eta && <span class="muted"> · {eta}</span>}
            </p>
            <button class="btn btn-ghost" onClick={() => abortRef.current?.abort()}>
              {t('Abbrechen')}
            </button>
          </div>
        )}

        {state.kind === 'done' && state.list.length > 0 && (
          <div class="done">
            <div class="done-icon">
              <Icon name="check" size={30} />
            </div>
            {state.list.length === 1 ? (
              <>
                <h2>{t('{0} Schritte erkannt', [countBuildSteps(state.list[0])])}</h2>
                <p class="muted">
                  {t('{0} Seiten · {1}', [
                    state.list[0].pageCount,
                    state.list[0].method === 'text'
                      ? t('Schrittnummern aus dem PDF-Text gelesen')
                      : state.list[0].method === 'bild'
                        ? t('Schrittnummern im Bild erkannt')
                        : t('keine Schrittnummern gefunden, Anzeige seitenweise'),
                  ])}
                </p>
              </>
            ) : (
              <>
                <h2>{t('{0} Teile hinzugefügt', [state.list.length])}</h2>
                <ul class="done-list">
                  {state.list.map((i) => (
                    <li>
                      <strong>{i.title}</strong>{' '}
                      <span class="muted">{t('· {0} Schritte · {1} Seiten', [countBuildSteps(i), i.pageCount])}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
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
                  <Icon name="upload" /> {t('Nächste geteilte Datei ({0} übrig)', [sharedLeft])}
                </button>
              )}
              <button class="btn btn-primary btn-wide" onClick={() => navigate(`/bauen/${state.list[0].id}`, true)}>
                <Icon name="play" /> {t('Jetzt bauen')}
              </button>
              {sharedLeft === 0 && (
                <button
                  class="btn btn-secondary btn-wide"
                  onClick={() => {
                    setTitle('');
                    setState({ kind: 'idle' });
                  }}
                >
                  <Icon name="upload" /> {t('Weiteren Teil hinzufügen')}
                </button>
              )}
              {state.list.length === 1 ? (
                <button class="btn btn-ghost btn-wide" onClick={() => navigate(`/korrigieren/${state.list[0].id}`, true)}>
                  <Icon name="crop" /> {t('Erkennung prüfen')}
                </button>
              ) : (
                <button class="btn btn-ghost btn-wide" onClick={() => navigate(`/set/${setId}`, true)}>
                  {t('Zum Set')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
