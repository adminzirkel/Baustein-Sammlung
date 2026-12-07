// Teileliste eines einzelnen Sets.
import { useState } from 'preact/hooks';
import { Icon, TopBar, toast } from '../components/ui';
import type { Manufacturer } from '../data/manufacturers';
import { getSettings, notifyChange, storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { missingTotal, setMissing } from '../lib/missing';
import { loadParts, partsAvailable } from '../lib/parts';
import { loadDraft } from '../lib/partsDraft';
import { toSetNum } from '../lib/rebrickable';
import { back, navigate } from '../lib/router';
import { nf } from '../lib/util';
import { isOwned, type BrickSet, type MissingPart, type PartLot } from '../types';
import { AltList } from './BricksView';
import { PartsBrowser } from './PartsBrowser';

export function SetParts({ id }: { id: string }) {
  const data = useData(async () => {
    const s = await storePromise;
    return { set: await s.sets.get(id), list: await s.parts.get(id) };
  }, [id]);
  const [busy, setBusy] = useState(false);
  const [localMiss, setLocalMiss] = useState<MissingPart[] | null>(null);

  if (!data) return <div class="loading">Lade …</div>;
  const { set, list } = data;
  const missing = localMiss ?? set?.missing;
  const canMark = !!set && isOwned(set);
  const onMissing = async (lot: PartLot, n: number) => {
    const next = setMissing(missing, lot, n);
    setLocalMiss(next);
    const s = await storePromise;
    const cur = await s.sets.get(id);
    if (cur) {
      await s.sets.put({ ...cur, missing: next.length ? next : undefined, updatedAt: Date.now() });
      notifyChange();
    }
  };

  const fromPdf = list?.source === 'anleitung';
  const reload = async () => {
    if (!set) return;
    if (fromPdf) {
      navigate(`/set/${id}/teile-lesen`);
      return;
    }
    setBusy(true);
    try {
      await loadParts(set);
      toast('Teileliste aktualisiert');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const total = list?.lots.reduce((n, l) => n + l.qty, 0) ?? 0;
  const spare = list?.lots.reduce((n, l) => n + (l.spare ?? 0), 0) ?? 0;

  return (
    <div class="view">
      <TopBar
        title={set ? `Teile: ${set.name}` : 'Teile'}
        onBack={() => back(`/set/${id}`)}
        actions={
          set && (
            <button
              class="icon-btn"
              onClick={reload}
              disabled={busy}
              aria-label={fromPdf ? 'Teileliste neu lesen' : 'Teileliste neu laden'}
            >
              <Icon name="refresh" />
            </button>
          )
        }
      />
      {!list ? (
        <section class="section">
          <p>Für dieses Set gibt es noch keine Teileliste.</p>
          <a class="btn btn-secondary" href={`#/set/${id}/teile-lesen`}>
            <Icon name="page" size={18} /> Aus der Anleitung lesen
          </a>
        </section>
      ) : (
        <section class="section">
          <p class="muted small">
            {nf.format(list.lots.length)} Teilearten · {nf.format(total)} Teile
            {spare ? ` · dazu ${nf.format(spare)} Ersatzteile` : ''} · Stand {new Date(list.fetchedAt).toLocaleDateString('de-DE')} ·{' '}
            {fromPdf ? 'aus der Anleitung gelesen (Erkennung: Brickognize)' : 'Daten: Rebrickable'}
          </p>
          {canMark && (
            <p class="muted small">
              {missingTotal(missing)
                ? `Es fehlen ${nf.format(missingTotal(missing))} Teile – sie stehen auch in der Set-Ansicht unter „Fehlteile“.`
                : 'Fehlt dir ein Teil? Tippe es an und zähle es unter „Fehlt mir“ hoch.'}
            </p>
          )}
          <PartsBrowser lots={list.lots} showSpare missing={missing} onMissing={canMark ? onMissing : undefined} />
        </section>
      )}
    </div>
  );
}

/** Abschnitt „Teile & Bauideen“ in der Set-Ansicht. */
export function SetPartsSection({ set, m }: { set: BrickSet; m: Manufacturer }) {
  const data = useData(async () => {
    const s = await storePromise;
    return {
      list: await s.parts.get(set.id),
      hasKey: !!(await getSettings()).rebrickableKey,
      hasPdf: (await s.instructions.where('setId', set.id)).length > 0,
      draft: !!(await loadDraft(s, set.id)),
    };
  }, [set.id]);
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  const rebrickable = partsAvailable(set, m);
  const list = data.list && data.list.setNum === toSetNum(set.setNumber) ? data.list : undefined;
  if (!rebrickable && !list && !data.hasPdf) return null;

  const load = async () => {
    setBusy(true);
    try {
      await loadParts(set);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const readLink = data.hasPdf && (
    <a class={'btn ' + (rebrickable && data.hasKey ? 'btn-ghost' : 'btn-secondary')} href={`#/set/${set.id}/teile-lesen`}>
      <Icon name="page" size={18} /> {data.draft ? 'Teileliste weiter lesen' : 'Teileliste aus der Anleitung lesen'}
    </a>
  );

  if (!list) {
    return (
      <section class="section">
        <h3 class="section-title">Teile &amp; Bauideen</h3>
        {rebrickable &&
          (data.hasKey ? (
            <button class="btn btn-secondary" onClick={load} disabled={busy}>
              {busy ? <span class="mini-spin" aria-hidden="true" /> : <Icon name="download" size={18} />} Teileliste laden
            </button>
          ) : (
            <p class="muted small">
              Mit einem kostenlosen Rebrickable-Schlüssel lädt die App die Teileliste und alternative Modelle.{' '}
              <a href="#/rebrickable">So bekommst du ihn</a>
            </p>
          ))}
        {readLink}
        {!rebrickable && (
          <p class="muted small">
            Ich suche die Teileübersicht am Ende der Anleitung und lasse die Teile erkennen. Dann zählen sie im Tab „Steine“ und bei den
            Bauvorschlägen mit.
          </p>
        )}
      </section>
    );
  }
  const total = list.lots.reduce((n, l) => n + l.qty, 0);
  const alts = list.alternates ?? [];
  return (
    <section class="section">
      <h3 class="section-title">Teile &amp; Bauideen</h3>
      <a class="source" href={`#/set/${set.id}/teile`}>
        <Icon name="grid" />
        <span>
          <strong>Teileliste</strong>
          <small class="muted">
            {nf.format(list.lots.length)} Teilearten · {nf.format(total)} Teile
            {list.source === 'anleitung' ? ' · aus der Anleitung' : ''}
          </small>
        </span>
        <Icon name="next" />
      </a>
      {alts.length > 0 && (
        <>
          <p class="muted small alt-intro">
            {alts.length === 1 ? '1 alternatives Modell' : `${alts.length} alternative Modelle`} aus diesen Teilen:
          </p>
          <AltList alts={alts.slice(0, 6)} />
          {alts.length > 6 && (
            <a class="btn btn-ghost btn-small" href="#/steine">
              Alle im Tab „Steine“ → Bauideen
            </a>
          )}
        </>
      )}
    </section>
  );
}
