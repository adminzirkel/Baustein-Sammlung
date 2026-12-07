// „Was kann ich daraus bauen?“: Bauideen gegen die Steine mehrerer Sets prüfen, mit Fehlliste.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NoppiSays } from '../components/Noppi';
import { Icon, Progress, toast } from '../components/ui';
import {
  buildCandidates,
  buildPool,
  cachedMocParts,
  checkBuild,
  loadMocParts,
  missingCsv,
  missingText,
  IDEA_SETS,
  type BuildCheck,
  type Candidate,
  type ExtraIdeas,
} from '../lib/builds';
import { getSettings, storePromise } from '../lib/db';
import { navigate } from '../lib/router';
import { colorName } from '../lib/parts';
import { nf } from '../lib/util';
import type { BrickSet, PartLot, PartsList } from '../types';
import { PartImg, Swatch } from './PartsBrowser';

import { t } from '../i18n';

/** Höchstens so viele Teilelisten auf einmal laden (≈ 1 Abfrage pro Sekunde) */
const BATCH = 40;
const SHOW = 12;
const MISSING_SHOW = 40;
const ideas = (n: number) => (n === 1 ? '1 Bauidee' : `${nf.format(n)} Bauideen`);

interface Result {
  c: Candidate;
  r: BuildCheck;
}

export function BuildFinder({
  lists,
  sets,
  freeOnly,
  extra = [],
}: {
  lists: PartsList[];
  sets: Map<string, BrickSet>;
  freeOnly: boolean;
  /** Bauideen zu beliebten LEGO-Sets, die du nicht hast */
  extra?: ExtraIdeas[];
}) {
  const { pool, total } = useMemo(() => buildPool(lists), [lists]);
  const cands = useMemo(() => buildCandidates(lists, total, extra), [lists, total, extra]);
  const candKey = cands.map((c) => c.setNum).join(',');
  const [cache, setCache] = useState<Map<string, PartLot[] | null> | null>(null);
  const [run, setRun] = useState<{ done: number; total: number; current?: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const reload = async () =>
    setCache(
      await cachedMocParts(
        await storePromise,
        cands.map((c) => c.setNum),
      ),
    );
  useEffect(() => {
    let off = false;
    storePromise
      .then((s) =>
        cachedMocParts(
          s,
          cands.map((c) => c.setNum),
        ),
      )
      .then((m) => {
        if (!off) setCache(m);
      });
    return () => {
      off = true;
    };
  }, [candKey]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const results = useMemo<Result[]>(() => {
    if (!cache) return [];
    const out: Result[] = [];
    for (const c of cands) {
      const lots = cache.get(c.setNum);
      if (lots?.length) out.push({ c, r: checkBuild(lots, pool) });
    }
    return out.sort((a, b) => a.r.missingQty - b.r.missingQty || b.r.need - a.r.need);
  }, [cache, cands, pool]);

  if (!lists.length || !cache) return null;
  const unchecked = cands.filter((c) => !cache.has(c.setNum));
  const unavailable = cands.filter((c) => cache.get(c.setNum) === null).length;
  const ready = results.filter((x) => x.r.missingQty === 0);
  const almost = results.filter((x) => x.r.missingQty > 0);
  const shown = showAll ? almost : almost.slice(0, Math.max(0, SHOW - ready.length));
  const names = new Map(cands.map((c) => [c.setNum, c.name]));

  const start = async () => {
    const { rebrickableKey } = await getSettings();
    if (!rebrickableKey) {
      navigate('/rebrickable');
      return;
    }
    const todo = unchecked.slice(0, BATCH).map((c) => c.setNum);
    const ac = new AbortController();
    abortRef.current = ac;
    setRun({ done: 0, total: todo.length });
    try {
      const r = await loadMocParts(
        await storePromise,
        todo,
        rebrickableKey,
        (done, t, cur) => setRun({ done, total: t, current: cur && names.get(cur) }),
        ac.signal,
      );
      if (r.failed) toast(t('{0} Bauidee(n) konnte ich gerade nicht laden – später noch mal versuchen.', [r.failed]));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      abortRef.current = null;
      setRun(null);
      await reload();
    }
  };

  const minutes = Math.max(1, Math.round((Math.min(unchecked.length, BATCH) * 1.2) / 60));
  return (
    <section class="build-finder">
      <NoppiSays pose="think" size={56}>
        <strong>{t('Was kann ich daraus bauen?')}</strong>
        <br />
        {lists.length === 1
          ? t('Ich prüfe die Bauideen gegen die Steine {0}.', [freeOnly ? t('deines zerlegten Sets') : t('deines Sets')])
          : t(
              'Ich lege die Steine {0} zusammen und prüfe die Bauideen dagegen. Fehlt einem Modell etwas, schaue ich in den anderen Sets nach.',
              [freeOnly ? t('deiner {0} zerlegten Sets', [nf.format(lists.length)]) : t('aller {0} Sets', [nf.format(lists.length)])],
            )}
      </NoppiSays>

      {cands.length === 0 && (
        <p class="muted">
          {t(
            'Keine passenden Bauideen: Entweder kennt Rebrickable für diese Sets keine, oder sie brauchen deutlich mehr Teile, als hier zusammenkommen.',
          )}
        </p>
      )}

      {run ? (
        <div class="info-box load-box">
          <p>
            <strong>{t('Prüfe Bauideen … {0} von {1}', [run.done, run.total])}</strong>
            {run.current && <span class="muted small"> · {run.current}</span>}
          </p>
          <Progress value={run.done} max={run.total || 1} />
          <button class="btn btn-ghost btn-small" onClick={() => abortRef.current?.abort()}>
            {t('Anhalten')}
          </button>
        </div>
      ) : (
        unchecked.length > 0 && (
          <div class="info-box load-box">
            <p>
              <strong>
                {results.length ? t('Noch {0} ungeprüft', [ideas(unchecked.length)]) : t('{0} zum Prüfen', [ideas(unchecked.length)])}
              </strong>
              <br />
              <span class="muted small">
                {t(
                  'Dafür lade ich ihre Teilelisten von Rebrickable (etwa eine pro Sekunde, ca. {0} Min.). Sie bleiben auf diesem Gerät gespeichert.',
                  [minutes],
                )}
              </span>
            </p>
            <button class="btn btn-primary" onClick={start}>
              <Icon name="search" size={18} />{' '}
              {unchecked.length > BATCH
                ? t('{0} prüfen', [BATCH])
                : unchecked.length === 1
                  ? t('1 prüfen')
                  : t('{0} prüfen', [nf.format(unchecked.length)])}
            </button>
          </div>
        )
      )}

      {results.length > 0 && (
        <>
          <h3 class="section-title build-title">
            {ready.length
              ? `${ready.length === 1 ? t('1 Modell') : t('{0} Modelle', [nf.format(ready.length)])} komplett baubar`
              : t('Am nächsten dran')}
          </h3>
          <ul class="build-list">
            {ready.map((x) => (
              <BuildItem key={x.c.setNum} x={x} sets={sets} />
            ))}
            {ready.length > 0 && shown.length > 0 && <li class="build-sep">{t('Fast baubar – es fehlen ein paar Teile:')}</li>}
            {shown.map((x) => (
              <BuildItem key={x.c.setNum} x={x} sets={sets} />
            ))}
          </ul>
          {!showAll && almost.length > shown.length && (
            <button class="btn btn-secondary btn-wide" onClick={() => setShowAll(true)}>
              {t('Alle {0} geprüften Modelle zeigen', [nf.format(results.length)])}
            </button>
          )}
        </>
      )}
      {unavailable > 0 && (
        <p class="muted small">
          {t('{0} gibt Rebrickable die Teileliste nicht heraus (meist Anleitungen gegen Gebühr).', [
            unavailable === 1 ? t('Bei 1 Bauidee') : t('Bei {0} Bauideen', [nf.format(unavailable)]),
          ])}
        </p>
      )}
    </section>
  );
}

function BuildItem({ x, sets }: { x: Result; sets: Map<string, BrickSet> }) {
  const [open, setOpen] = useState(false);
  const [allMissing, setAllMissing] = useState(false);
  const { c, r } = x;
  const pct = r.need ? Math.floor((r.have / r.need) * 100) : 0;
  const url = c.url ?? `https://rebrickable.com/mocs/${encodeURIComponent(c.setNum)}/`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(missingText(c.name, r.missing, colorName));
      toast(t('Fehlliste kopiert'));
    } catch {
      toast(t('Kopieren ging nicht – bitte die CSV-Datei nehmen.'));
    }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([missingCsv(r.missing)], { type: 'text/csv' }));
    a.download = `fehlteile-${c.setNum}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <li class={'build' + (open ? ' open' : '')}>
      <button type="button" class="build-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        {c.img ? <img src={c.img} alt="" loading="lazy" referrerpolicy="no-referrer" /> : <span class="alt-noimg" />}
        <span class="build-text">
          <strong>{c.name}</strong>
          <small class="muted">{t('{0} Teile{1}', [nf.format(r.need), c.designer ? ` · ${c.designer}` : ''])}</small>
          <span class={'build-badge ' + (r.missingQty ? 'some' : 'all')}>
            {r.missingQty ? t('Es fehlen {0} Teile', [nf.format(r.missingQty)]) : t('Alles da!')}
          </span>
          <span class="build-meter" aria-label={t('{0} % der Teile vorhanden', [pct])}>
            <span style={{ width: `${pct}%` }} />
          </span>
        </span>
        <Icon name="next" size={18} />
      </button>
      {open && (
        <div class="build-body">
          {c.via && (
            <p class="small muted">
              {t('Bauidee zum LEGO-Set {0}{1} – gebaut wird aus deinen Steinen.', [
                c.via.replace(/-1$/, ''),
                IDEA_SETS.find((x) => x.setNum === c.via) ? ` (${IDEA_SETS.find((x) => x.setNum === c.via)!.name})` : '',
              ])}
            </p>
          )}
          <p class="small">
            <strong>{t('Steine aus:')}</strong>{' '}
            {r.fromSets.map((f, i) => (
              <span>
                {i > 0 && ', '}
                {sets.get(f.setId)?.name ?? t('Set')} <span class="muted">({nf.format(f.qty)})</span>
              </span>
            ))}
          </p>
          {r.otherColor > 0 && (
            <p class="small muted">
              {t('{0} hast du in einer anderen Farbe – ist dir die Farbe egal, {1}.', [
                r.otherColor === r.missingQty ? t('Alle fehlenden Teile') : t('{0} der fehlenden Teile', [nf.format(r.otherColor)]),
                r.otherColor === r.missingQty
                  ? t('ist alles da')
                  : r.missingQty - r.otherColor === 1
                    ? t('fehlt nur 1 Teil')
                    : t('fehlen nur {0}', [nf.format(r.missingQty - r.otherColor)]),
              ])}
            </p>
          )}
          {r.missing.length > 0 && (
            <ul class="miss-list">
              {(allMissing ? r.missing : r.missing.slice(0, MISSING_SHOW)).map((m) => (
                <li>
                  <PartImg lot={m} size={40} />
                  <span class="miss-qty">{nf.format(m.qty)}×</span>
                  <span class="miss-text">
                    <span class="miss-name">{m.name}</span>
                    <small class="muted">
                      <Swatch rgb={m.rgb} trans={m.trans} size={11} /> {colorName(m.color)} · {m.part}
                      {m.otherColor > 0 && (
                        <span class="tag tag-swap">
                          {m.otherColor < m.qty ? t('{0} in anderer Farbe da', [nf.format(m.otherColor)]) : t('in anderer Farbe da')}
                        </span>
                      )}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!allMissing && r.missing.length > MISSING_SHOW && (
            <button class="btn btn-ghost btn-small" onClick={() => setAllMissing(true)}>
              {t('Alle {0} fehlenden Teilearten zeigen', [nf.format(r.missing.length)])}
            </button>
          )}
          <div class="btn-row">
            <a class="btn btn-secondary btn-small" href={url} target="_blank" rel="noopener noreferrer">
              <Icon name="link" size={16} /> {t('Anleitung bei Rebrickable')}
            </a>
            {r.missing.length > 0 && (
              <>
                <button class="btn btn-secondary btn-small" onClick={copy}>
                  <Icon name="copy" size={16} /> {t('Fehlliste kopieren')}
                </button>
                <button class="btn btn-secondary btn-small" onClick={download}>
                  <Icon name="download" size={16} /> {t('CSV für Rebrickable')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
