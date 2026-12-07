// „In der App suchen“: Websuche nach der Anleitung, Treffer übernehmen.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, toast } from '../components/ui';
import type { Manufacturer } from '../data/manufacturers';
import { useCloud } from '../lib/cloud';
import { FinderError, cachedResults, downloadPdf, findInstructions, saveResults, type Found } from '../lib/finder';
import { navigate } from '../lib/router';
import { putSharedFile } from '../lib/shared';
import { formatBytes } from '../lib/util';
import type { BrickSet } from '../types';

import { t } from '../i18n';

type Busy = { url: string; loaded: number; total: number } | null;

const INLINE_TOP = 3;

export function FinderPanel(props: {
  m: Manufacturer;
  set: BrickSet;
  onDone: () => void;
  /** In der Set-Ansicht statt im Suchfenster: kompakter, die besten Treffer zuerst */
  inline?: boolean;
  /** Sofort suchen (gerade angelegtes Set) */
  auto?: boolean;
}) {
  const { m, set, onDone, inline } = props;
  const cloud = useCloud();
  const [results, setResults] = useState<Found[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const autoPending = useRef(!!props.auto);
  const ready = cloud.phase === 'bereit';

  useEffect(() => () => abortRef.current?.abort(), []);

  // Frühere Treffer dieses Sets zeigen (spart das Suchkontingent); neu angelegt: sofort suchen
  const subject = `${m.id}|${set.setNumber}|${set.name}`;
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    cachedResults(m, set).then((cached) => {
      if (!alive) return;
      if (cached) setResults(cached);
      else if (autoPending.current) void search();
      autoPending.current = false;
    });
    return () => {
      alive = false;
    };
  }, [ready, subject]);

  if (!ready) {
    return (
      <div class="finder finder-off">
        <p class="muted small">
          <Icon name="cloud" size={18} />{' '}{t('Mit Online-Konto (Einstellungen) sucht die App selbst im Netz und lädt gefundene PDFs direkt herunter.')}</p>
      </div>
    );
  }

  const search = async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setSearching(true);
    setError('');
    setFailed({});
    try {
      const found = await findInstructions(m, set, ac.signal);
      setResults(found);
      setShowAll(false);
      void saveResults(m, set, found);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    } finally {
      if (abortRef.current === ac) setSearching(false);
    }
  };

  const take = async (r: Found) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy({ url: r.url, loaded: 0, total: 0 });
    try {
      const file = await downloadPdf(r.url, (loaded, total) => setBusy({ url: r.url, loaded, total }), ac.signal);
      if (!(await putSharedFile(file))) throw new FinderError(t('Zwischenspeicher nicht verfügbar.'), 'other');
      onDone();
      navigate(`/set/${set.id}/anleitung/geteilt`);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      const msg = (e as Error).message;
      setFailed((f) => ({ ...f, [r.url]: msg }));
      if (!(e instanceof FinderError && (e.kind === 'blocked' || e.kind === 'notPdf'))) toast(msg);
    } finally {
      if (abortRef.current === ac) setBusy(null);
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setBusy(null);
    setSearching(false);
  };

  const shown = results && inline && !showAll ? results.slice(0, INLINE_TOP) : results;

  return (
    <div class={'finder' + (inline ? ' finder-inline' : '')}>
      {results === null && !searching && (
        <>
          {inline && <p class="muted small">{t('Noch keine Anleitung. Die App kann im Netz nach der PDF suchen.')}</p>}
          <button class="btn btn-primary btn-wide" onClick={search}>
            <Icon name="search" /> {inline ? t('Anleitung im Netz suchen') : t('In der App suchen')}
          </button>
        </>
      )}
      {searching && (
        <div class="finder-status">
          <span class="mini-spin" aria-hidden="true" />{' '}{t('Suche im Netz …')}<button class="btn btn-ghost btn-small" onClick={cancel}>{t('Abbrechen')}</button>
        </div>
      )}
      {error && <p class="form-error">{error}</p>}
      {results && !searching && (
        <>
          <div class="finder-head">
            <h3>{results.length ? (inline ? (results.every((r) => r.direct) ? t('Vom Hersteller') : t('Gefunden im Netz')) : t('{0} Treffer', [results.length])) : t('Nichts gefunden')}</h3>
            <button class="btn btn-ghost btn-small" onClick={search} disabled={!!busy}>
              <Icon name="refresh" size={18} />{' '}{t('Neu suchen')}</button>
          </div>
          {!results.length && (
            <p class="muted small">{t('Keine Anleitung gefunden, in der Setnummer oder Name vorkommen – vielleicht ist sie noch nicht online. {0} oder prüfe Setnummer und Namen.', [inline ? t('Probier „Anleitung suchen“ mit den Links') : t('Probier die Links unten')])}</p>
          )}
          <ul class="finder-list">
            {shown!.map((r) => {
              const loading = busy?.url === r.url;
              const fail = failed[r.url];
              return (
                <li class={'found' + (r.pdf ? ' found-pdf' : '')}>
                  <div class="found-title">
                    <strong>{r.title || r.domain}</strong>
                    <span class="found-badges">
                      {r.pdf && <span class="tag tag-pdf">{t('PDF')}</span>}
                      {r.official && <span class="tag tag-official">{t('Hersteller||Quelle')}</span>}
                      {!r.direct && r.match === 'nummer' && <span class="tag tag-match">{t('Nr. passt')}</span>}
                      {r.match === 'name' && <span class="tag tag-maybe">{t('nur Name')}</span>}
                    </span>
                  </div>
                  <small class="muted found-domain">{r.domain}</small>
                  {r.snippet && <p class="found-snippet">{r.snippet}</p>}
                  {r.hint && (
                    <p class="found-hint">
                      <Icon name="bulb" size={16} /> {r.hint}
                    </p>
                  )}
                  {fail && <p class="found-fail">{fail}</p>}
                  {loading ? (
                    <div class="finder-status">
                      <span class="mini-spin" aria-hidden="true" />
                      {busy!.loaded ? (busy!.total ? t('{0} von {1}', [formatBytes(busy!.loaded), formatBytes(busy!.total)]) : formatBytes(busy!.loaded)) : t('Lade PDF …')}
                      <button class="btn btn-ghost btn-small" onClick={cancel}>{t('Abbrechen')}</button>
                    </div>
                  ) : (
                    <div class="found-actions">
                      {r.pdf && !fail && (
                        <button class="btn btn-primary btn-small" onClick={() => take(r)} disabled={!!busy}>
                          <Icon name="download" size={18} />{' '}{t('Übernehmen')}</button>
                      )}
                      <a class="btn btn-secondary btn-small" href={r.url} target="_blank" rel="noopener noreferrer">
                        <Icon name="link" size={18} /> {r.domain === 'drive.google.com' ? t('In Google Drive öffnen') : t('Öffnen')}
                      </a>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {inline && results.length > INLINE_TOP && !showAll && (
            <button class="btn btn-ghost btn-small" onClick={() => setShowAll(true)}>{t('Alle {0} Treffer zeigen', [results.length])}</button>
          )}
          {results.length > 0 && (
            <p class="muted small">
              {results.every((r) => r.direct)
                ? t('Direkt vom Hersteller (Produktseite oder offizielle Anleitungsliste).')
                : t('Gezeigt werden nur Treffer, in denen Setnummer oder Name vorkommen – bitte trotzdem kurz prüfen.')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
