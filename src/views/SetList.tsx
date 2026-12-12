import { useMemo, useState } from 'preact/hooks';
import { MovedBanner } from '../components/MovedBanner';
import { NoppiTip, openHelp } from '../components/Help';
import { FeastAsk } from '../components/Feasts';
import { AdventCard } from '../components/Advent';
import { countEvent } from '../lib/stickers';
import { StickerTip } from '../components/Stickers';
import { ReviewCard } from '../components/Review';
import { SilvesterCard, blastConfetti, launchRocket } from '../components/Fireworks';
import { CarnivalCard } from '../components/Carnival';
import { EasterCard, EasterEgg } from '../components/Easter';
import { SignToy } from '../components/SignToy';
import { HalloweenCard } from '../components/Halloween';
import { MartinCard } from '../components/Martin';
import { ChanukkaCard } from '../components/Chanukka';
import { OpferfestCard } from '../components/Opferfest';
import { EidCard } from '../components/Eid';
import { RamadanCard } from '../components/Ramadan';
import { BirthdayCard } from '../components/Birthdays';
import { BackupReminder } from './BackupSection';
import { Noppi } from '../components/Noppi';
import { CountUp, replay, useIntro } from '../components/Motion';
import { BrickArt, Icon, Progress, ToyTitle, toast } from '../components/ui';
import type { Manufacturer } from '../data/manufacturers';
import { pick, useCatalog } from '../lib/catalog';
import { storePromise } from '../lib/db';
import { useData, useFileUrl } from '../lib/hooks';
import { markHero, navigate } from '../lib/router';
import { renderShelfImage, sharePng } from '../lib/shareImage';
import { formatPrice, nf } from '../lib/util';
import { STATUS_LABEL, flattenSteps, indexOfRef, isOwned, type BrickSet, type Instruction, type SetStatus } from '../types';

import { LOCALE, t } from '../i18n';
import { NoppiNearby } from '../components/Tip';

/** Kurze Texte für das Preisschild an der Schachtel. */
const TAG_LABEL: Record<SetStatus, string> = { ...STATUS_LABEL, ovp: t('OVP'), wunsch: t('Wunsch') };
/** Leichte, abwechselnde Schräglage der Schachteln (in Grad). */
const TILTS = [-1.6, 1.1, -0.6, 1.5, -1.1, 0.7];

function SetImage({ set, color }: { set: BrickSet; color: string }) {
  const own = useFileUrl(set.imageFileId);
  const src = own ?? set.imageUrl;
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div class="card-img card-img-empty" aria-hidden="true">
        <BrickArt color={color} />
      </div>
    );
  }
  return <img class="card-img" src={src} alt="" loading="lazy" referrerpolicy="no-referrer" onError={() => setFailed(true)} />;
}

/** Ein Set als Spielzeugschachtel mit Preisschild. */
function SetBox({ s, m, ins, i }: { s: BrickSet; m: Manufacturer; ins: Instruction[]; i: number }) {
  const main = ins[0];
  const steps = main ? flattenSteps(main) : [];
  const pos = main ? indexOfRef(steps, main.progress) : 0;
  return (
    <li class="toybox-item" data-set={s.id} style={{ '--tilt': `${TILTS[i % TILTS.length]}deg`, '--i': Math.min(i, 12) } as never}>
      <a
        class="toybox"
        href={`#/set/${s.id}`}
        style={{ '--brand': m.color } as never}
        onClick={(e) => markHero((e.currentTarget as HTMLElement).querySelector('.toybox-window'), s.id)}
      >
        <span class="toybox-lid">
          <span class="toybox-brand">{m.name}</span>
          {s.setNumber && <span class="toybox-nr">{s.setNumber}</span>}
        </span>
        <span class="toybox-window">
          <SetImage set={s} color={m.color} />
        </span>
        <span class="toybox-label">
          <h3 class="card-title">{s.name}</h3>
          <span class="toybox-facts">
            {[
              s.pieces ? t('{0} Teile', [nf.format(s.pieces)]) : '',
              main ? (ins.length > 1 ? t('{0} Anleitungen', [ins.length]) : t('Anleitung')) : '',
              s.status === 'wunsch' && s.wishPrice != null ? t('bis {0}', [formatPrice(s.wishPrice)]) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {main && pos > 0 && <Progress value={pos + 1} max={steps.length} />}
        </span>
        <span class={'price-tag status-' + s.status}>{TAG_LABEL[s.status]}</span>
      </a>
    </li>
  );
}

const SORT_KEY = 'bs-sort';
type SortKey = 'zuletzt' | 'name' | 'nummer' | 'kauf' | 'teile' | 'jahr';
const collator = new Intl.Collator(LOCALE, { numeric: true, sensitivity: 'base' });
/** Fehlende Werte immer ans Ende */
const desc = (a: number | undefined, b: number | undefined) => (b ?? -Infinity) - (a ?? -Infinity);
const SORTS: Record<SortKey, { label: string; short: string; compare: (a: BrickSet, b: BrickSet) => number }> = {
  zuletzt: { label: t('Zuletzt bearbeitet'), short: t('Zuletzt'), compare: (a, b) => b.updatedAt - a.updatedAt },
  name: { label: t('Name (A–Z)'), short: t('Name'), compare: (a, b) => collator.compare(a.name, b.name) },
  nummer: { label: t('Setnummer'), short: t('Nummer'), compare: (a, b) => collator.compare(a.setNumber, b.setNumber) },
  kauf: {
    label: t('Kaufdatum (neueste zuerst)'),
    short: t('Gekauft'),
    compare: (a, b) => (b.purchaseDate ?? '').localeCompare(a.purchaseDate ?? '') || b.createdAt - a.createdAt,
  },
  teile: { label: t('Teilezahl (meiste zuerst)'), short: t('Teile'), compare: (a, b) => desc(a.pieces, b.pieces) },
  jahr: { label: t('Erscheinungsjahr (neueste zuerst)'), short: t('Jahr'), compare: (a, b) => desc(a.year, b.year) },
};
function readSort(): SortKey {
  try {
    const v = localStorage.getItem(SORT_KEY) as SortKey | null;
    return v && v in SORTS ? v : 'zuletzt';
  } catch {
    return 'zuletzt';
  }
}

export function SetList() {
  const catalog = useCatalog();
  const data = useData(async () => {
    const s = await storePromise;
    return { sets: await s.sets.all(), instructions: await s.instructions.all() };
  });
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState<string | null>(null);
  const [status, setStatus] = useState<SetStatus | null>(null);
  const [sharing, setSharing] = useState(false);
  const [sort, setSortState] = useState<SortKey>(readSort);
  const setSort = (k: SortKey) => {
    setSortState(k);
    try {
      localStorage.setItem(SORT_KEY, k);
    } catch {
      /* egal */
    }
  };

  const sets = data?.sets ?? [];
  const owned = sets.filter(isOwned);
  const insBySet = useMemo(() => {
    const m = new Map<string, Instruction[]>();
    for (const i of data?.instructions ?? []) m.set(i.setId, [...(m.get(i.setId) ?? []), i]);
    return m;
  }, [data]);

  const usedBrands = [...new Set(sets.map((s) => s.manufacturerId))];
  const needle = q.trim().toLowerCase();
  const filtering = !!(needle || brand || status);
  const shown = sets
    .filter((s) => !brand || s.manufacturerId === brand)
    .filter((s) => !status || s.status === status)
    .filter((s) => {
      if (!needle) return true;
      const m = pick(catalog, s.manufacturerId);
      return [s.name, s.setNumber, s.theme ?? '', s.location ?? '', m.name].some((t) => t.toLowerCase().includes(needle));
    })
    .sort(SORTS[sort].compare);

  // ein Regal pro Hersteller, das größte zuerst; die Wunschliste bekommt ein eigenes Regal
  const shelves = useMemo(() => {
    const by = new Map<string, BrickSet[]>();
    for (const s of shown) if (isOwned(s)) by.set(s.manufacturerId, [...(by.get(s.manufacturerId) ?? []), s]);
    return [...by.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [shown]);
  const wishes = shown.filter((s) => !isOwned(s));
  const shareSets = filtering ? shown.filter(isOwned) : shelves.flatMap(([, list]) => list);

  const shareShelf = async () => {
    setSharing(true);
    try {
      const s = await storePromise;
      const blob = await renderShelfImage({
        sets: shareSets,
        brand: (id) => pick(catalog, id),
        getFile: async (id) => (await s.files.get(id))?.blob,
        title: brand && !needle && !status ? t('Meine {0}-Sets', [pick(catalog, brand).name]) : t('Meine Sammlung'),
      });
      if ((await sharePng(blob, t('meine-sammlung'), t('Meine Sammlung'))) === 'gespeichert')
        toast(t('Bild gespeichert (Ordner „Downloads“).'));
    } catch {
      toast(t('Das Bild konnte nicht erstellt werden.'));
    } finally {
      setSharing(false);
    }
  };

  const totalPieces = owned.reduce((n, s) => n + (s.pieces ?? 0), 0);
  const building = owned.filter((s) => s.status === 'im-bau').length;

  // zuletzt benutzte, angefangene Anleitung
  const resume = useMemo(() => {
    const started = (data?.instructions ?? []).filter((i) => i.progress && (i.progress.page > 0 || i.progress.idx > 0));
    started.sort((a, b) => b.updatedAt - a.updatedAt);
    const ins = started[0];
    if (!ins) return null;
    const set = sets.find((s) => s.id === ins.setId);
    if (!set || set.status === 'gebaut' || set.status === 'ausgestellt') return null;
    const steps = flattenSteps(ins);
    const pos = indexOfRef(steps, ins.progress);
    return { ins, set, pos, total: steps.length, label: steps[pos]?.label };
  }, [data]);
  const intro = useIntro(!!data);

  if (!data) return <div class="loading">{t('Lade Sammlung …')}</div>;

  let boxIndex = 0;
  return (
    <div class={'view shop-view' + (sets.length > 0 ? ' has-fab' : '') + (intro ? ' shop-intro' : '')}>
      <header class="shop">
        <div
          class="awning"
          aria-hidden="true"
          onClick={(e) => {
            // an Silvester startet ein Tipp auf die Markise eine Rakete, im Karneval regnet es Konfetti (sonst passiert nichts)
            const feasts = (document.documentElement.dataset.feast ?? '').split(' ');
            if (feasts.includes('silvester')) launchRocket({ x: e.clientX, y: e.clientY }, true);
            else if (feasts.includes('karneval')) blastConfetti({ x: e.clientX, y: e.clientY }, true, 90, 150, 0.4);
          }}
        />
        <span class="garland" aria-hidden="true" />
        <div
          class="shop-sign"
          onClick={(e) => {
            // Antippen neben Zahlen und Noppi: das Schild schaukelt an seinen Schnüren
            if (!(e.target as Element).closest('a, button')) {
              replay(e.currentTarget, 'sign-swing');
              if (document.documentElement.dataset.look === 'laden') countEvent('schild');
            }
          }}
        >
          <span class="sign-bulbs" aria-hidden="true" />
          <span class="sign-snow" aria-hidden="true" />
          <span class="sign-peek" aria-hidden="true">
            <i />
          </span>
          <SignToy />
          <div class="shop-sign-text">
            <ToyTitle text={t('Meine Sammlung')} />
            {owned.length > 0 && (
              <a class="stats stats-link" href="#/statistik" aria-label={t('Statistik öffnen')}>
                <span class="stat" style={{ '--c': 'var(--brick-red)' } as never}>
                  <b>
                    <CountUp value={owned.length} />
                  </b>{' '}
                  {owned.length === 1 ? t('Set||Anzahl') : t('Sets||Anzahl')}
                </span>
                {totalPieces > 0 && (
                  <span class="stat" style={{ '--c': 'var(--brick-blue)' } as never}>
                    <b>
                      <CountUp value={totalPieces} />
                    </b>{' '}
                    {t('Teile')}
                  </span>
                )}
                {building > 0 && (
                  <span class="stat stat-light" style={{ '--c': 'var(--brick-yellow)' } as never}>
                    <b>{building}</b> {t('im Bau')}
                  </span>
                )}
                <span class="stat stat-more">
                  <Icon name="chart" size={16} /> {t('Statistik')}
                </span>
              </a>
            )}
          </div>
          <button class="noppi-btn" onClick={() => openHelp()} aria-label={t('Hilfe von Noppi')}>
            <span class="noppi-btn-bubble" aria-hidden="true">
              {t('Hilfe?')}
            </span>
            <Noppi pose="wave" size={70} />
          </button>
        </div>
        <EasterEgg spot="laden" />
      </header>
      {/* Noppi spricht vom Schild aus: Hinweise ohne zweite Figur, immer nur einer */}
      <NoppiNearby.Provider value={true}>
        {sets.length > 0 && <BackupReminder />}
        <FeastAsk />
        {sets.length > 0 && <StickerTip />}
        {sets.length > 0 && shelves.length > 1 && !filtering && (
          <NoppiTip id="regale">
            {matchMedia('(min-width: 700px)').matches
              ? t('Jeder Hersteller hat sein eigenes Regal. Mit „Alle“ siehst du nur diesen Hersteller.')
              : t('Jeder Hersteller hat sein eigenes Regal. Wische zur Seite für mehr Sets – mit „Alle“ siehst du nur diesen Hersteller.')}
          </NoppiTip>
        )}
      </NoppiNearby.Provider>
      <MovedBanner />

      {resume && (
        <button class="resume" onClick={() => navigate(`/bauen/${resume.ins.id}`)}>
          <span class="resume-play">
            <Icon name="play" />
          </span>
          <span class="resume-num" aria-hidden="true">
            {resume.label ?? resume.pos + 1}
          </span>
          <span class="resume-text">
            <strong>{t('Weiterbauen')}</strong>
            <span>
              {resume.set.name} · {resume.label ? t('Schritt {0}', [resume.label]) : t('Position {0}', [resume.pos + 1])}
            </span>
          </span>
          <span class="resume-bar">
            <Progress value={resume.pos + 1} max={resume.total} />
          </span>
        </button>
      )}

      <AdventCard />
      <RamadanCard />
      <BirthdayCard />
      <SilvesterCard />
      <CarnivalCard />
      <EasterCard />
      <EidCard />
      <HalloweenCard />
      <MartinCard />
      <ChanukkaCard />
      <OpferfestCard />
      {sets.length > 0 && <ReviewCard />}

      {sets.length === 0 ? (
        <div class="empty shop-empty">
          <svg class="empty-shelf" viewBox="0 0 160 92" width="160" height="92" aria-hidden="true">
            <rect
              x="46"
              y="22"
              width="68"
              height="52"
              rx="8"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
              stroke-dasharray="7 6"
              opacity=".45"
            />
            <path d="M80 36 V60 M68 48 H92" stroke="var(--brick-green)" stroke-width="5" stroke-linecap="round" />
            <rect x="6" y="76" width="148" height="9" rx="2" fill="var(--wood, #b07a45)" />
            <rect x="6" y="85" width="148" height="4" rx="1" fill="var(--wood-dark, #7a5230)" />
          </svg>
          <h2>{t('Die Regale sind noch leer')}</h2>
          <p>
            {t(
              'Lege dein erstes Set an: Hersteller wählen, Setnummer eintippen – Name, Bild und Teilezahl suche ich dir automatisch. Danach suche ich auch gleich nach der Bauanleitung.',
            )}
          </p>
          <button class="btn btn-primary" onClick={() => navigate('/neu')}>
            <Icon name="plus" /> {t('Erstes Set anlegen')}
          </button>
          <button class="btn btn-ghost" onClick={() => openHelp()}>
            {t('Noppi, zeig mir die App')}
          </button>
        </div>
      ) : (
        <>
          <div class="search-row">
            <div class="searchbar">
              <Icon name="search" />
              <input
                type="search"
                placeholder={t('Name oder Nummer …')}
                value={q}
                onInput={(e) => setQ((e.target as HTMLInputElement).value)}
                aria-label={t('Sammlung durchsuchen')}
              />
            </div>
            <label class={'sort-pick' + (sort !== 'zuletzt' ? ' sort-on' : '')}>
              <Icon name="sort" size={20} />
              <span class="sort-label">{SORTS[sort].short}</span>
              <select value={sort} onChange={(e) => setSort((e.target as HTMLSelectElement).value as SortKey)} aria-label={t('Sortieren')}>
                {(Object.keys(SORTS) as SortKey[]).map((k) => (
                  <option value={k}>{SORTS[k].label}</option>
                ))}
              </select>
            </label>
          </div>
          <div class="chips" role="group" aria-label={t('Filter')}>
            {usedBrands.length > 1 &&
              usedBrands.map((id) => {
                const m = pick(catalog, id);
                return (
                  <button
                    class={'chip chip-brand' + (brand === id ? ' chip-on' : '')}
                    style={{ '--brand': m.color } as never}
                    aria-pressed={brand === id}
                    onClick={() => setBrand(brand === id ? null : id)}
                  >
                    {m.name}
                  </button>
                );
              })}
            {(Object.keys(STATUS_LABEL) as SetStatus[]).map((st) =>
              sets.some((s) => s.status === st) ? (
                <button
                  class={'chip' + (status === st ? ' chip-on' : '')}
                  aria-pressed={status === st}
                  onClick={() => setStatus(status === st ? null : st)}
                >
                  {STATUS_LABEL[st]}
                </button>
              ) : null,
            )}
          </div>

          {shown.length === 0 && (
            <div class="no-hits">
              <span class="no-hits-icon" aria-hidden="true">
                <Icon name="search" size={30} />
              </span>
              <div class="no-hits-text">
                <p>{t('Dazu habe ich nichts im Regal gefunden.')}</p>
                <div class="no-hits-actions">
                  <button
                    class="btn btn-secondary btn-small"
                    onClick={() => {
                      setQ('');
                      setBrand(null);
                      setStatus(null);
                    }}
                  >
                    {t('Filter zurücksetzen')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {filtering ? (
            <ul class="toybox-grid">
              {shown.map((s, i) => (
                <SetBox s={s} m={pick(catalog, s.manufacturerId)} ins={insBySet.get(s.id) ?? []} i={i} />
              ))}
            </ul>
          ) : (
            shelves.map(([id, list], n) => {
              const m = pick(catalog, id);
              return (
                <section class="shelf" style={{ '--brand': m.color, '--n': n } as never} aria-label={t('Regal {0}', [m.name])}>
                  <div class="shelf-head">
                    <h2 class="shelf-sign">{m.name}</h2>
                    <span class="shelf-count">{list.length === 1 ? t('1 Set') : t('{0} Sets', [list.length])}</span>
                    {list.length > 2 && usedBrands.length > 1 && (
                      <button class="shelf-all" onClick={() => setBrand(id)}>
                        {t('Alle')} <Icon name="next" size={16} />
                      </button>
                    )}
                  </div>
                  <ul class="shelf-row">
                    {list.map((s) => (
                      <SetBox s={s} m={m} ins={insBySet.get(s.id) ?? []} i={boxIndex++} />
                    ))}
                  </ul>
                </section>
              );
            })
          )}
          {shareSets.length > 0 && (
            <button class="btn btn-ghost share-shelf" onClick={shareShelf} disabled={sharing}>
              {sharing ? <span class="mini-spin" aria-hidden="true" /> : <Icon name="share" size={20} />}
              {filtering ? t('Auswahl als Bild teilen') : t('Regal als Bild teilen')}
            </button>
          )}
          {!filtering && wishes.length > 0 && (
            <section class="shelf shelf-wish" aria-label={t('Wunschzettel')}>
              <div class="shelf-head">
                <h2 class="shelf-sign">
                  <Icon name="heart" size={18} /> {t('Wunschzettel')}
                </h2>
                <span class="shelf-count">{wishes.length === 1 ? t('1 Wunsch') : t('{0} Wünsche', [wishes.length])}</span>
                <button class="shelf-all" onClick={() => navigate('/neu/wunsch')}>
                  <Icon name="plus" size={16} /> {t('Wunsch')}
                </button>
              </div>
              <ul class="shelf-row">
                {wishes.map((s) => (
                  <SetBox s={s} m={pick(catalog, s.manufacturerId)} ins={insBySet.get(s.id) ?? []} i={boxIndex++} />
                ))}
              </ul>
            </section>
          )}
          {!filtering && wishes.length === 0 && (
            <button class="wish-add" onClick={() => navigate('/neu/wunsch')}>
              <Icon name="heart" size={18} /> {t('Set auf die Wunschliste setzen')}
            </button>
          )}
        </>
      )}
      {sets.length > 0 && (
        <button class="fab fab-wide" onClick={() => navigate('/neu')}>
          <Icon name="plus" size={24} />
          <span>{t('Neues Set')}</span>
        </button>
      )}
    </div>
  );
}
