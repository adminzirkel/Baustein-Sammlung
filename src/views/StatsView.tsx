// Statistik der Sammlung: Kennzahlen, Balken je Hersteller/Zustand/Jahr und kleine Ranglisten.
// Alles wird auf dem Gerät aus den Sets berechnet.
import { StickerLink } from '../components/Stickers';
import { ReviewLink } from '../components/Review';
import type { ComponentChildren } from 'preact';
import { NoppiTip } from '../components/Help';
import { BrandBadge, TopBar } from '../components/ui';
import type { Manufacturer } from '../data/manufacturers';
import { pick, useCatalog } from '../lib/catalog';
import { storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { back } from '../lib/router';
import { computeStats } from '../lib/stats';
import { formatDuration, formatPrice, nf } from '../lib/util';
import { STATUS_LABEL, type BrickSet, type SetStatus } from '../types';

import { EasterEgg } from '../components/Easter';
import { LOCALE, t, tx } from '../i18n';

const cents = (v: number) => `${v.toLocaleString(LOCALE, { maximumFractionDigits: v < 10 ? 1 : 0 })} ct`;
const euros = (v: number) => formatPrice(Math.round(v));

interface BarRow {
  key: string;
  name: string;
  value: number;
  note?: string;
  badge?: Manufacturer;
  href?: string;
  /** Farbe des Balkens als Steinreihe (Hersteller, Zustand); das Design „Klar“ bleibt einfarbig */
  color?: string;
}

/** Zustandsfarben wie auf den Abzeichen */
const STATUS_COLOR: Record<SetStatus, string> = {
  ovp: 'var(--brick-blue)',
  'im-bau': 'var(--brick-yellow)',
  gebaut: 'var(--brick-green)',
  zerlegt: 'var(--toy-orange)',
  ausgestellt: 'var(--brick-red)',
  wunsch: 'var(--toy-purple)',
};

/** Waagerechte Balken, Wert am Balkenende; Name und Wert stehen auch als Text da. */
function Bars({ rows, format, label }: { rows: BarRow[]; format: (v: number) => string; label: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value)) || 1;
  return (
    <ul class="bars" aria-label={label}>
      {rows.map((r, k) => (
        <li
          class="bar-row"
          title={[r.name, format(r.value), r.note].filter(Boolean).join(' · ')}
          style={{ '--k': Math.min(k, 10) } as never}
        >
          <span class="bar-name">
            {r.badge && <BrandBadge m={r.badge} />}
            <span class="bar-text">
              <span>{r.name}</span>
              {r.note && <small class="muted">{r.note}</small>}
            </span>
          </span>
          <span class="bar-val">{format(r.value)}</span>
          <span class="bar-track" aria-hidden="true">
            <span class="bar-fill" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, '--bar': r.color } as never} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div class="stat-tile">
      <span class="stat-tile-label">{label}</span>
      <span class="stat-tile-value">{value}</span>
      {note && <small class="muted">{note}</small>}
    </div>
  );
}

function Card({ title, sub, children }: { title: string; sub?: string; children: ComponentChildren }) {
  return (
    <section class="section stat-card">
      <h3 class="section-title">{title}</h3>
      {sub && <p class="muted small stat-sub">{sub}</p>}
      {children}
    </section>
  );
}

function SetRanking<T extends { set: BrickSet }>({ items, value }: { items: T[]; value: (x: T) => string }) {
  return (
    <ol class="rank-list">
      {items.map((x) => (
        <li>
          <a href={`#/set/${x.set.id}`}>
            <span class="rank-name">{x.set.name}</span>
            <span class="rank-val">{value(x)}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

export function StatsView() {
  const catalog = useCatalog();
  const data = useData(async () => {
    const s = await storePromise;
    return { sets: await s.sets.all(), ins: await s.instructions.all() };
  });
  if (!data) return <div class="loading">{t('Rechne …')}</div>;
  const st = computeStats(data.sets, data.ins);
  const setsWord = (n: number) => (n === 1 ? t('1 Set') : t('{0} Sets', [nf.format(n)]));

  return (
    <div class="view">
      <TopBar title={t('Statistik')} onBack={() => back('/')} />
      <EasterEgg spot="statistik" />
      <ReviewLink />
      <StickerLink />
      {st.owned === 0 ? (
        <p class="pad muted">{t('Sobald Sets in deiner Sammlung stehen, rechne ich hier alles zusammen.')}</p>
      ) : (
        <>
          <div class="stat-tiles">
            <Tile
              label={t('Sets')}
              value={nf.format(st.owned)}
              note={st.brands.length === 1 ? t('1 Hersteller') : t('{0} Hersteller', [st.brands.length])}
            />
            <Tile
              label={t('Teile')}
              value={nf.format(st.pieces)}
              note={st.withoutPieces ? t('{0} Sets ohne Teilezahl', [st.withoutPieces]) : undefined}
            />
            <Tile
              label={t('Ausgegeben')}
              value={st.priced ? euros(st.spent) : '–'}
              note={st.priced < st.owned ? t('{0} von {1} Sets mit Preis', [st.priced, st.owned]) : undefined}
            />
            <Tile
              label={t('Preis pro Stein')}
              value={st.perStone != null ? cents(st.perStone) : '–'}
              note={st.perStone != null ? t('aus {0}', [setsWord(st.perStoneSets)]) : t('Preis und Teilezahl fehlen')}
            />
          </div>

          {st.perStone == null && (
            <NoppiTip id="statistik-preis" pose="think">
              {tx(
                'Trag bei deinen Sets den {0} ein (Set bearbeiten), dann rechne ich aus, was dich ein Stein kostet – und welcher Hersteller am günstigsten ist.',
                <b>{t('Preis')}</b>,
              )}
            </NoppiTip>
          )}

          <Card title={t('Sets je Hersteller')}>
            <Bars
              label={t('Sets je Hersteller')}
              format={(v) => nf.format(v)}
              rows={st.brands.map((b) => {
                const m = pick(catalog, b.id);
                return {
                  key: b.id,
                  name: m.name,
                  value: b.sets,
                  badge: m,
                  color: m.color,
                  note: b.pieces ? t('{0} Teile', [nf.format(b.pieces)]) : undefined,
                };
              })}
            />
          </Card>

          {st.brandPerStone.length > 0 && (
            <Card title={t('Preis pro Stein je Hersteller')} sub={t('Nur Sets mit Preis und Teilezahl. Kürzer ist günstiger.')}>
              <Bars
                label={t('Preis pro Stein je Hersteller in Cent')}
                format={cents}
                rows={st.brandPerStone.map((b) => {
                  const m = pick(catalog, b.id);
                  return { key: b.id, name: m.name, value: b.perStone, badge: m, color: m.color, note: setsWord(b.sets) };
                })}
              />
            </Card>
          )}

          <Card title={t('Nach Zustand')}>
            <Bars
              label={t('Sets nach Zustand')}
              format={(v) => nf.format(v)}
              rows={st.statuses.map((x) => ({ key: x.status, name: STATUS_LABEL[x.status], value: x.sets, color: STATUS_COLOR[x.status] }))}
            />
          </Card>

          {st.years.length > 0 && (
            <Card title={t('Ausgaben pro Jahr')} sub={t('Nach Kaufdatum, nur Sets mit Preis.')}>
              <Bars
                label={t('Ausgaben pro Jahr in Euro')}
                format={euros}
                rows={st.years.map((y) => ({
                  key: String(y.year),
                  name: String(y.year),
                  value: y.spent,
                  note: setsWord(y.sets),
                }))}
              />
            </Card>
          )}

          {st.cheapest.length > 0 && (
            <Card title={t('Günstigste Sets pro Stein')}>
              <SetRanking items={st.cheapest} value={(x) => cents(x.perStone)} />
            </Card>
          )}
          {st.priciest.length > 0 && (
            <Card title={t('Teuerste Sets pro Stein')}>
              <SetRanking items={st.priciest} value={(x) => cents(x.perStone)} />
            </Card>
          )}
          {st.biggest.length > 0 && (
            <Card title={t('Größte Sets')}>
              <SetRanking items={st.biggest} value={(x) => t('{0} Teile', [nf.format(x.set.pieces ?? 0)])} />
            </Card>
          )}

          {(st.buildMs > 0 || st.builtTotal > 0 || st.missing > 0) && (
            <section class="section stat-card">
              <h3 class="section-title">{t('Bauen')}</h3>
              <div class="stat-tiles stat-tiles-2">
                <Tile
                  label={t('Bauzeit')}
                  value={st.buildMs > 0 ? formatDuration(st.buildMs) : '–'}
                  note={st.buildSets ? t('gemessen bei {0}', [setsWord(st.buildSets)]) : t('misst die App beim Bauen mit')}
                />
                <Tile
                  label={t('Fehlteile')}
                  value={nf.format(st.missing)}
                  note={st.missingSets ? t('in {0}', [setsWord(st.missingSets)]) : t('alles komplett')}
                />
              </div>
            </section>
          )}
          {st.built.length > 0 && (
            <Card title={t('Fertig gebaut pro Jahr')} sub={t('Aus dem Bau-Tagebuch (Datum „fertig gebaut“).')}>
              <Bars
                label={t('Fertig gebaute Sets pro Jahr')}
                format={(v) => nf.format(v)}
                rows={st.built.map((y) => ({ key: String(y.year), name: String(y.year), value: y.sets }))}
              />
            </Card>
          )}
          {st.longestBuilds.length > 0 && (
            <Card title={t('Längste Bauzeit')}>
              <SetRanking items={st.longestBuilds} value={(x) => formatDuration(x.ms)} />
            </Card>
          )}

          {st.places.length > 0 && (
            <Card title={t('Aufbewahrungsorte')}>
              <Bars
                label={t('Sets je Aufbewahrungsort')}
                format={(v) => nf.format(v)}
                rows={st.places.map((p) => ({ key: p.place, name: p.place, value: p.sets }))}
              />
            </Card>
          )}
        </>
      )}

      {st.wishes > 0 && (
        <section class="section stat-card">
          <h3 class="section-title">{t('Wunschliste')}</h3>
          <div class="stat-tiles stat-tiles-2">
            <Tile label={t('Wünsche')} value={nf.format(st.wishes)} />
            <Tile
              label={t('Summe Wunschpreise')}
              value={st.wishPriced ? euros(st.wishSum) : '–'}
              note={st.wishPriced < st.wishes ? t('{0} von {1} mit Wunschpreis', [st.wishPriced, st.wishes]) : undefined}
            />
          </div>
        </section>
      )}
    </div>
  );
}
