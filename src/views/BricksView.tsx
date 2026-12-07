// Tab „Steine“: alle Teile aus den Teilelisten der Sets, dazu Bauideen (alternative Modelle).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NoppiTip } from '../components/Help';
import { BrickStack, Icon, Progress, toast, ToyTitle } from '../components/ui';
import { pick, useCatalog } from '../lib/catalog';
import { getSettings, storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { applyMissing } from '../lib/missing';
import { FREE_STATUS, loadMissingParts, mergeInventory, partsAvailable } from '../lib/parts';
import { toSetNum } from '../lib/rebrickable';
import { navigate } from '../lib/router';
import { nf } from '../lib/util';
import { isOwned, type AltModel, type BrickSet, type PartsList } from '../types';
import { BuildFinder } from './BuildFinder';
import { IDEA_SETS, cachedExtraIdeas, loadExtraIdeas, type ExtraIdeas } from '../lib/builds';
import { PartsBrowser } from './PartsBrowser';
import { PhotoPartSearch } from './PhotoPartSearch';

type Mode = 'steine' | 'ideen';

export function BricksView() {
  const catalog = useCatalog();
  const data = useData(async () => {
    const s = await storePromise;
    const [sets, lists, settings] = await Promise.all([s.sets.all(), s.parts.all(), getSettings()]);
    return { sets, lists, hasKey: !!settings.rebrickableKey };
  });
  const [mode, setMode] = useState<Mode>('steine');
  const [freeOnly, setFreeOnly] = useState(false);
  const [search, setSearch] = useState<{ q: string; n: number } | undefined>(undefined);
  const [loading, setLoading] = useState<{
    done: number;
    total: number;
    current?: string;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const setMap = useMemo(() => new Map((data?.sets ?? []).map((s) => [s.id, s])), [data]);
  const current = useMemo(() => {
    if (!data) return [];
    // nur Listen, die noch zur Setnummer passen; Wunschliste zählt nicht mit; Fehlteile sind abgezogen
    return data.lists
      .filter((l) => {
        const s = setMap.get(l.setId);
        return s && isOwned(s) && l.setNum === toSetNum(s.setNumber);
      })
      .map((l) => applyMissing(l, setMap.get(l.setId)?.missing));
  }, [data, setMap]);
  const chosenIds = useMemo(() => {
    if (!freeOnly) return undefined;
    return new Set(current.filter((l) => FREE_STATUS.includes(setMap.get(l.setId)!.status)).map((l) => l.setId));
  }, [current, freeOnly, setMap]);
  const inv = useMemo(() => mergeInventory(current, chosenIds), [current, chosenIds]);
  const fullInv = useMemo(() => (chosenIds ? mergeInventory(current) : inv), [current, chosenIds, inv]);

  if (!data) return <div class="loading">Lade Steine …</div>;

  const withList = new Set(current.map((l) => l.setId));
  const owned = data.sets.filter(isOwned);
  const eligible = owned.filter((s) => partsAvailable(s, pick(catalog, s.manufacturerId)));
  const missing = eligible.filter((s) => !withList.has(s.id));
  const others = owned.filter((s) => !withList.has(s.id) && !partsAvailable(s, pick(catalog, s.manufacturerId))).length;

  const loadAll = async () => {
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading({ done: 0, total: missing.length });
    try {
      const r = await loadMissingParts(
        missing.map((set) => ({ set, m: pick(catalog, set.manufacturerId) })),
        (done, total, cur) => setLoading({ done, total, current: cur }),
        ac.signal,
      );
      if (r.failed.length)
        toast(`${r.loaded} geladen, ${r.failed.length} nicht gefunden (${r.failed.map((f) => f.set.setNumber).join(', ')})`);
      else if (r.loaded) toast(r.loaded === 1 ? 'Teileliste geladen' : `${r.loaded} Teilelisten geladen`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(null);
      abortRef.current = null;
    }
  };

  return (
    <div class="view">
      <header class="hero hero-toy">
        <div>
          <ToyTitle text="Meine Steine" />
          <p class="hero-sub">
            {inv.setCount
              ? `${nf.format(inv.totalQty)} Teile · ${nf.format(inv.lots.length)} Teilearten · aus ${inv.setCount === 1 ? '1 Set' : `${nf.format(inv.setCount)} Sets`}`
              : 'Alle Teile deiner Sets auf einen Blick'}
          </p>
        </div>
      </header>

      <div class="bricks-body">
        <PhotoPartSearch
          lots={fullInv.lots}
          sets={setMap}
          onShow={(part) => {
            setMode('steine');
            setFreeOnly(false);
            setSearch({ q: part, n: Date.now() });
          }}
        />
        {!data.hasKey && eligible.length > 0 && (
          <div class="info-box">
            <h3>Rebrickable-Schlüssel fehlt</h3>
            <p>
              Teilelisten und Bauideen für LEGO- und Duplo-Sets kommen von Rebrickable. Den kostenlosen Schlüssel trägst du in den
              Einstellungen ein.
            </p>
            <button class="btn btn-secondary" onClick={() => navigate('/einstellungen')}>
              <Icon name="key" size={18} /> Zu den Einstellungen
            </button>
          </div>
        )}

        {data.hasKey && missing.length > 0 && (
          <div class="info-box load-box">
            {loading ? (
              <>
                <p>
                  <strong>
                    Lade Teilelisten … {loading.done} von {loading.total}
                  </strong>
                  {loading.current && <span class="muted small"> · {loading.current}</span>}
                </p>
                <Progress value={loading.done} max={loading.total || 1} />
                <button class="btn btn-ghost btn-small" onClick={() => abortRef.current?.abort()}>
                  Anhalten
                </button>
              </>
            ) : (
              <>
                <p>
                  <strong>{missing.length === 1 ? '1 Set' : `${missing.length} Sets`} ohne Teileliste</strong>
                  <br />
                  <span class="muted small">Rebrickable erlaubt etwa eine Abfrage pro Sekunde – das dauert kurz.</span>
                </p>
                <button class="btn btn-primary" onClick={loadAll}>
                  <Icon name="download" size={18} /> Jetzt laden
                </button>
              </>
            )}
          </div>
        )}

        {current.length === 0 ? (
          <div class="empty">
            <BrickStack />
            <h2>Noch keine Teilelisten</h2>
            <p>
              {eligible.length
                ? 'Lade die Teilelisten deiner LEGO- und Duplo-Sets, dann siehst du hier alle Steine – sortiert, durchsuchbar und nach Farben gefiltert.'
                : 'Teilelisten gibt es automatisch für LEGO- und Duplo-Sets (über Rebrickable). Bei anderen Herstellern lese ich die Teileliste aus der PDF-Anleitung – in der Set-Ansicht unter „Teile & Bauideen“.'}
            </p>
          </div>
        ) : (
          <>
            <NoppiTip id="steine" pose="think">
              Hier liegen alle Teile deiner Sets. Tippe auf ein Teil für Details. Unter <b>„Bauideen“</b> prüfe ich, welche anderen Modelle
              du aus deinen Steinen bauen kannst – auch aus mehreren Sets zusammen – und was dafür noch fehlt.
            </NoppiTip>
            <div class="segmented seg-main" role="tablist" aria-label="Ansicht">
              <button role="tab" class={mode === 'steine' ? 'on' : ''} aria-selected={mode === 'steine'} onClick={() => setMode('steine')}>
                <Icon name="grid" size={18} /> Steine
              </button>
              <button role="tab" class={mode === 'ideen' ? 'on' : ''} aria-selected={mode === 'ideen'} onClick={() => setMode('ideen')}>
                <Icon name="bulb" size={18} /> Bauideen
              </button>
            </div>
            <label class="check-row">
              <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly((e.target as HTMLInputElement).checked)} />
              <span>
                Nur Steine aus <strong>zerlegten</strong> Sets
                <small class="muted"> – was gerade frei zum Bauen ist</small>
              </span>
            </label>
            {freeOnly && !chosenIds?.size && <p class="muted">Kein Set mit Teileliste hat gerade den Status „Zerlegt“.</p>}
            {mode === 'steine' ? (
              inv.lots.length > 0 && <PartsBrowser lots={inv.lots} sets={setMap} search={search} />
            ) : (
              <Ideas lists={current.filter((l) => !chosenIds || chosenIds.has(l.setId))} sets={setMap} freeOnly={freeOnly} />
            )}
          </>
        )}
        {others > 0 && current.length > 0 && (
          <p class="muted small others-note">
            {others === 1 ? '1 Set' : `${others} Sets`} anderer Hersteller {others === 1 ? 'hat' : 'haben'} noch keine Teileliste. Die kann
            ich in der Set-Ansicht aus der PDF-Anleitung lesen.
          </p>
        )}
      </div>
    </div>
  );
}

const NO_EXTRA: ExtraIdeas[] = [];

/** Bauideen zu beliebten LEGO-Sets dazunehmen – damit auch Steine anderer Hersteller Ideen bekommen */
function ExtraIdeasBox({
  extra,
  on,
  setOn,
  onLoaded,
}: {
  extra: ExtraIdeas[] | null;
  on: boolean;
  setOn: (v: boolean) => void;
  onLoaded: (g: ExtraIdeas[]) => void;
}) {
  const [run, setRun] = useState<{ done: number; total: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  const load = async () => {
    const { rebrickableKey } = await getSettings();
    if (!rebrickableKey) return toast('Dafür wird der Rebrickable-Schlüssel benötigt (Einstellungen).');
    const ac = new AbortController();
    abortRef.current = ac;
    setRun({ done: 0, total: IDEA_SETS.length });
    try {
      const g = await loadExtraIdeas(await storePromise, rebrickableKey, (done, total) => setRun({ done, total }), ac.signal);
      if (g.length) {
        onLoaded(g);
        setOn(true);
      } else if (!ac.signal.aborted) toast('Rebrickable hat gerade keine Bauideen geliefert – später noch mal versuchen.');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      abortRef.current = null;
      setRun(null);
    }
  };
  const count = extra?.reduce((n, g) => n + g.alts.length, 0) ?? 0;
  if (extra?.length) {
    return (
      <label class="check-row extra-row">
        <input type="checkbox" checked={on} onChange={(e) => setOn((e.target as HTMLInputElement).checked)} />
        <span>
          Auch Bauideen zu <strong>beliebten LEGO-Sets</strong> prüfen
          <small class="muted"> – {nf.format(count)} Ideen zu Classic-Kisten und Creator 3-in-1, gebaut aus deinen Steinen</small>
        </span>
      </label>
    );
  }
  return (
    <div class="info-box load-box">
      {run ? (
        <>
          <p>
            <strong>
              Hole Bauideen … {run.done} von {run.total}
            </strong>
          </p>
          <Progress value={run.done} max={run.total || 1} />
          <button class="btn btn-ghost btn-small" onClick={() => abortRef.current?.abort()}>
            Anhalten
          </button>
        </>
      ) : (
        <>
          <p>
            <strong>Mehr Bauideen</strong>
            <br />
            <span class="muted small">
              Für LEGO-Classic-Kisten und Creator-3-in-1-Sets gibt es viele Modelle aus Grundsteinen. Ich prüfe sie gegen deine Steine –
              auch gegen Steine von BlueBrixx &amp; Co. Dauert etwa 15 Sekunden.
            </span>
          </p>
          <button class="btn btn-secondary" onClick={load}>
            <Icon name="bulb" size={18} /> Ideen holen
          </button>
        </>
      )}
    </div>
  );
}

function Ideas({ lists, sets, freeOnly }: { lists: PartsList[]; sets: Map<string, BrickSet>; freeOnly: boolean }) {
  const [extra, setExtra] = useState<ExtraIdeas[] | null>(null);
  const [extraOn, setExtraOn] = useState(true);
  useEffect(() => {
    let alive = true;
    storePromise.then(cachedExtraIdeas).then((v) => alive && setExtra(v?.groups ?? []));
    return () => {
      alive = false;
    };
  }, []);
  const groups = lists
    .map((l) => ({ set: sets.get(l.setId)!, alts: l.alternates ?? [] }))
    .filter((g) => g.set && g.alts.length)
    .sort((a, b) => b.alts.length - a.alts.length);
  if (!lists.length || extra === null) return null;
  const useExtra = extraOn && extra.length > 0;
  return (
    <div class="ideas">
      <ExtraIdeasBox extra={extra} on={extraOn} setOn={setExtraOn} onLoaded={setExtra} />
      {(groups.length > 0 || useExtra) && <BuildFinder lists={lists} sets={sets} freeOnly={freeOnly} extra={useExtra ? extra : NO_EXTRA} />}
      {!groups.length && !useExtra && (
        <p class="muted">Für diese Sets kennt Rebrickable keine alternativen Modelle – hol dir oben Ideen zu beliebten LEGO-Sets.</p>
      )}
      {groups.length > 0 && <h3 class="section-title">Alle Bauideen je Set</h3>}
      {groups.length > 0 && (
        <p class="muted small">
          Alternative Modelle, die sich (fast) nur aus den Teilen eines Sets bauen lassen. Die Anleitungen gibt es bei Rebrickable – manche
          kostenlos, manche gegen Gebühr der Designer.
        </p>
      )}
      {groups.map((g) => (
        <section class="idea-group">
          <h3 class="section-title">
            Aus „{g.set.name}“ <span class="muted small">({g.alts.length})</span>
          </h3>
          <AltList alts={g.alts} />
        </section>
      ))}
    </div>
  );
}

export function AltList({ alts }: { alts: AltModel[] }) {
  return (
    <ul class="alt-list">
      {alts.map((a) => (
        <li>
          <a
            class="alt"
            href={a.url ?? `https://rebrickable.com/mocs/${encodeURIComponent(a.setNum)}/`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {a.img ? <img src={a.img} alt="" loading="lazy" referrerpolicy="no-referrer" /> : <span class="alt-noimg" />}
            <span class="alt-text">
              <strong>{a.name}</strong>
              <small class="muted">
                {nf.format(a.pieces)} Teile
                {a.designer ? ` · ${a.designer}` : ''}
                {a.year ? ` · ${a.year}` : ''}
              </small>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
