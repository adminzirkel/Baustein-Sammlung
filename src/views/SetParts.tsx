// Teileliste eines einzelnen Sets.
import { useState } from 'preact/hooks';
import { BrickStack, Icon, TopBar, toast } from '../components/ui';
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

import { LOCALE, t } from '../i18n';

export function SetParts({ id }: { id: string }) {
  const data = useData(async () => {
    const s = await storePromise;
    return { set: await s.sets.get(id), list: await s.parts.get(id) };
  }, [id]);
  const [busy, setBusy] = useState(false);
  const [localMiss, setLocalMiss] = useState<MissingPart[] | null>(null);

  if (!data) return <div class="loading">{t('Lade …')}</div>;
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
      toast(t('Teileliste aktualisiert'));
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
        title={set ? t('Teile: {0}', [set.name]) : t('Teile')}
        onBack={() => back(`/set/${id}`)}
        actions={
          set && (
            <button
              class="icon-btn"
              onClick={reload}
              disabled={busy}
              aria-label={fromPdf ? t('Teileliste neu lesen') : t('Teileliste neu laden')}
            >
              <Icon name="refresh" />
            </button>
          )
        }
      />
      {!list ? (
        <div class="empty">
          <BrickStack />
          <h2>{t('Noch keine Teileliste')}</h2>
          <p>{t('Ich kann sie aus der PDF-Anleitung lesen: Du prüfst meine Vorschläge, danach stehen hier alle Steine des Sets.')}</p>
          <a class="btn btn-primary" href={`#/set/${id}/teile-lesen`}>
            <Icon name="page" size={18} /> {t('Aus der Anleitung lesen')}
          </a>
        </div>
      ) : (
        <section class="section">
          <p class="muted small">
            {t('{0} Teilearten · {1} Teile{2} · Stand {3} · {4}', [
              nf.format(list.lots.length),
              nf.format(total),
              spare ? t(' · dazu {0} Ersatzteile', [nf.format(spare)]) : '',
              new Date(list.fetchedAt).toLocaleDateString(LOCALE),
              fromPdf ? t('aus der Anleitung gelesen (Erkennung: Brickognize)') : t('Daten: Rebrickable'),
            ])}
          </p>
          {canMark && (
            <p class="muted small">
              {missingTotal(missing)
                ? t('Es fehlen {0} Teile – sie stehen auch in der Set-Ansicht unter „Fehlteile“.', [nf.format(missingTotal(missing))])
                : t('Fehlt dir ein Teil? Tippe es an und zähle es unter „Fehlt mir“ hoch.')}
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
      <Icon name="page" size={18} /> {data.draft ? t('Teileliste weiter lesen') : t('Teileliste aus der Anleitung lesen')}
    </a>
  );

  if (!list) {
    return (
      <section class="section">
        <h3 class="section-title">{t('Teile & Bauideen')}</h3>
        {rebrickable &&
          (data.hasKey ? (
            <button class="btn btn-secondary" onClick={load} disabled={busy}>
              {busy ? <span class="mini-spin" aria-hidden="true" /> : <Icon name="download" size={18} />} {t('Teileliste laden')}
            </button>
          ) : (
            <p class="muted small">
              {t('Mit einem kostenlosen Rebrickable-Schlüssel lädt die App die Teileliste und alternative Modelle.')}{' '}
              <a href="#/rebrickable">{t('So bekommst du ihn')}</a>
            </p>
          ))}
        {readLink}
        {!rebrickable && (
          <p class="muted small">
            {t(
              'Ich suche die Teileübersicht am Ende der Anleitung und lasse die Teile erkennen. Dann zählen sie im Tab „Steine“ und bei den Bauvorschlägen mit.',
            )}
          </p>
        )}
      </section>
    );
  }
  const total = list.lots.reduce((n, l) => n + l.qty, 0);
  const alts = list.alternates ?? [];
  return (
    <section class="section">
      <h3 class="section-title">{t('Teile & Bauideen')}</h3>
      <a class="source" href={`#/set/${set.id}/teile`}>
        <Icon name="grid" />
        <span>
          <strong>{t('Teileliste')}</strong>
          <small class="muted">
            {t('{0} Teilearten · {1} Teile{2}', [
              nf.format(list.lots.length),
              nf.format(total),
              list.source === 'anleitung' ? t(' · aus der Anleitung') : '',
            ])}
          </small>
        </span>
        <Icon name="next" />
      </a>
      {alts.length > 0 && (
        <>
          <p class="muted small alt-intro">
            {t('{0} aus diesen Teilen:', [alts.length === 1 ? t('1 alternatives Modell') : t('{0} alternative Modelle', [alts.length])])}
          </p>
          <AltList alts={alts.slice(0, 6)} />
          {alts.length > 6 && (
            <a class="btn btn-ghost btn-small" href="#/steine">
              {t('Alle im Tab „Steine“ → Bauideen')}
            </a>
          )}
        </>
      )}
    </section>
  );
}
