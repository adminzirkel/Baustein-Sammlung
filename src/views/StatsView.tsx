// Statistik der Sammlung: Kennzahlen, Balken je Hersteller/Zustand/Jahr und kleine Ranglisten.
// Alles wird auf dem Gerät aus den Sets berechnet.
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
import { STATUS_LABEL, type BrickSet } from '../types';

const cents = (v: number) => `${v.toLocaleString('de-DE', { maximumFractionDigits: v < 10 ? 1 : 0 })} ct`;
const euros = (v: number) => formatPrice(Math.round(v));

interface BarRow {
  key: string;
  name: string;
  value: number;
  note?: string;
  badge?: Manufacturer;
  href?: string;
}

/** Waagerechte Balken, eine Farbe, Wert am Balkenende; Name und Wert stehen auch als Text da. */
function Bars({ rows, format, label }: { rows: BarRow[]; format: (v: number) => string; label: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value)) || 1;
  return (
    <ul class="bars" aria-label={label}>
      {rows.map((r) => (
        <li class="bar-row" title={[r.name, format(r.value), r.note].filter(Boolean).join(' · ')}>
          <span class="bar-name">
            {r.badge && <BrandBadge m={r.badge} />}
            <span class="bar-text">
              <span>{r.name}</span>
              {r.note && <small class="muted">{r.note}</small>}
            </span>
          </span>
          <span class="bar-val">{format(r.value)}</span>
          <span class="bar-track" aria-hidden="true">
            <span class="bar-fill" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%` }} />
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
  if (!data) return <div class="loading">Rechne …</div>;
  const st = computeStats(data.sets, data.ins);
  const setsWord = (n: number) => `${nf.format(n)} ${n === 1 ? 'Set' : 'Sets'}`;

  return (
    <div class="view">
      <TopBar title="Statistik" onBack={() => back('/')} />
      {st.owned === 0 ? (
        <p class="pad muted">Sobald Sets in deiner Sammlung stehen, rechne ich hier alles zusammen.</p>
      ) : (
        <>
          <div class="stat-tiles">
            <Tile label="Sets" value={nf.format(st.owned)} note={`${st.brands.length} Hersteller`} />
            <Tile
              label="Teile"
              value={nf.format(st.pieces)}
              note={st.withoutPieces ? `${st.withoutPieces} Sets ohne Teilezahl` : undefined}
            />
            <Tile
              label="Ausgegeben"
              value={st.priced ? euros(st.spent) : '–'}
              note={st.priced < st.owned ? `${st.priced} von ${st.owned} Sets mit Preis` : undefined}
            />
            <Tile
              label="Preis pro Stein"
              value={st.perStone != null ? cents(st.perStone) : '–'}
              note={st.perStone != null ? `aus ${st.perStoneSets} ${st.perStoneSets === 1 ? 'Set' : 'Sets'}` : 'Preis und Teilezahl fehlen'}
            />
          </div>

          {st.perStone == null && (
            <NoppiTip id="statistik-preis" pose="think">
              Trag bei deinen Sets den <b>Preis</b> ein (Set bearbeiten), dann rechne ich aus, was dich ein Stein kostet – und welcher
              Hersteller am günstigsten ist.
            </NoppiTip>
          )}

          <Card title="Sets je Hersteller">
            <Bars
              label="Sets je Hersteller"
              format={(v) => nf.format(v)}
              rows={st.brands.map((b) => {
                const m = pick(catalog, b.id);
                return { key: b.id, name: m.name, value: b.sets, badge: m, note: b.pieces ? `${nf.format(b.pieces)} Teile` : undefined };
              })}
            />
          </Card>

          {st.brandPerStone.length > 0 && (
            <Card title="Preis pro Stein je Hersteller" sub="Nur Sets mit Preis und Teilezahl. Kürzer ist günstiger.">
              <Bars
                label="Preis pro Stein je Hersteller in Cent"
                format={cents}
                rows={st.brandPerStone.map((b) => {
                  const m = pick(catalog, b.id);
                  return { key: b.id, name: m.name, value: b.perStone, badge: m, note: `${b.sets} ${b.sets === 1 ? 'Set' : 'Sets'}` };
                })}
              />
            </Card>
          )}

          <Card title="Nach Zustand">
            <Bars
              label="Sets nach Zustand"
              format={(v) => nf.format(v)}
              rows={st.statuses.map((x) => ({ key: x.status, name: STATUS_LABEL[x.status], value: x.sets }))}
            />
          </Card>

          {st.years.length > 0 && (
            <Card title="Ausgaben pro Jahr" sub="Nach Kaufdatum, nur Sets mit Preis.">
              <Bars
                label="Ausgaben pro Jahr in Euro"
                format={euros}
                rows={st.years.map((y) => ({
                  key: String(y.year),
                  name: String(y.year),
                  value: y.spent,
                  note: `${y.sets} ${y.sets === 1 ? 'Set' : 'Sets'}`,
                }))}
              />
            </Card>
          )}

          {st.cheapest.length > 0 && (
            <Card title="Günstigste Sets pro Stein">
              <SetRanking items={st.cheapest} value={(x) => cents(x.perStone)} />
            </Card>
          )}
          {st.priciest.length > 0 && (
            <Card title="Teuerste Sets pro Stein">
              <SetRanking items={st.priciest} value={(x) => cents(x.perStone)} />
            </Card>
          )}
          {st.biggest.length > 0 && (
            <Card title="Größte Sets">
              <SetRanking items={st.biggest} value={(x) => `${nf.format(x.set.pieces ?? 0)} Teile`} />
            </Card>
          )}

          {(st.buildMs > 0 || st.builtTotal > 0 || st.missing > 0) && (
            <section class="section stat-card">
              <h3 class="section-title">Bauen</h3>
              <div class="stat-tiles stat-tiles-2">
                <Tile
                  label="Bauzeit"
                  value={st.buildMs > 0 ? formatDuration(st.buildMs) : '–'}
                  note={st.buildSets ? `gemessen bei ${setsWord(st.buildSets)}` : 'misst die App beim Bauen mit'}
                />
                <Tile
                  label="Fehlteile"
                  value={nf.format(st.missing)}
                  note={st.missingSets ? `in ${setsWord(st.missingSets)}` : 'alles komplett'}
                />
              </div>
            </section>
          )}
          {st.built.length > 0 && (
            <Card title="Fertig gebaut pro Jahr" sub="Aus dem Bau-Tagebuch (Datum „fertig gebaut“).">
              <Bars
                label="Fertig gebaute Sets pro Jahr"
                format={(v) => nf.format(v)}
                rows={st.built.map((y) => ({ key: String(y.year), name: String(y.year), value: y.sets }))}
              />
            </Card>
          )}
          {st.longestBuilds.length > 0 && (
            <Card title="Längste Bauzeit">
              <SetRanking items={st.longestBuilds} value={(x) => formatDuration(x.ms)} />
            </Card>
          )}

          {st.places.length > 0 && (
            <Card title="Aufbewahrungsorte">
              <Bars
                label="Sets je Aufbewahrungsort"
                format={(v) => nf.format(v)}
                rows={st.places.map((p) => ({ key: p.place, name: p.place, value: p.sets }))}
              />
            </Card>
          )}
        </>
      )}

      {st.wishes > 0 && (
        <section class="section stat-card">
          <h3 class="section-title">Wunschliste</h3>
          <div class="stat-tiles stat-tiles-2">
            <Tile label="Wünsche" value={nf.format(st.wishes)} />
            <Tile
              label="Summe Wunschpreise"
              value={st.wishPriced ? euros(st.wishSum) : '–'}
              note={st.wishPriced < st.wishes ? `${st.wishPriced} von ${st.wishes} mit Wunschpreis` : undefined}
            />
          </div>
        </section>
      )}
    </div>
  );
}
