// Teile durchsuchen: Suchfeld, Farb- und Kategoriefilter, Kachelraster, Detailblatt.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Icon, Sheet } from '../components/ui';
import { missingQty, missingTotal } from '../lib/missing';
import { basePart } from '../lib/partnum';
import { categoryName, colorName, getCategories, topColors, type MergedLot } from '../lib/parts';
import { nf } from '../lib/util';
import type { BrickSet, MissingPart, PartLot } from '../types';

import { LOCALE, t } from '../i18n';

const PAGE = 120;

export function Swatch({ rgb, trans, size = 14 }: { rgb: string; trans?: boolean; size?: number }) {
  return (
    <span
      class={'swatch' + (trans ? ' swatch-trans' : '')}
      style={
        {
          '--sw': `#${/^[0-9a-f]{6}$/i.test(rgb) ? rgb : '999999'}`,
          width: size,
          height: size,
        } as never
      }
      aria-hidden="true"
    />
  );
}

export function PartImg({ lot, size }: { lot: PartLot; size: number }) {
  const [failed, setFailed] = useState(false);
  if (!lot.img || failed) {
    return (
      <span class="part-img part-img-empty" style={{ width: size, height: size }}>
        <Swatch rgb={lot.rgb} trans={lot.trans} size={size * 0.5} />
      </span>
    );
  }
  return (
    <img
      class="part-img"
      src={lot.img}
      alt=""
      loading="lazy"
      decoding="async"
      width={size}
      height={size}
      referrerpolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

type Lot = PartLot & Partial<Pick<MergedLot, 'sets'>>;

/** Anzahl fehlender Steine mit − und + ändern. */
export function QtyStepper({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <span class="qty-stepper" role="group" aria-label={label}>
      <button type="button" class="icon-btn" onClick={() => onChange(value - 1)} disabled={value <= 0} aria-label={t('Eins weniger')}>
        <Icon name="minus" size={18} />
      </button>
      <output aria-live="polite">{nf.format(value)}</output>
      <button type="button" class="icon-btn" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={t('Eins mehr')}>
        <Icon name="plus" size={18} />
      </button>
    </span>
  );
}

export function PartsBrowser({
  lots,
  sets,
  showSpare,
  missing,
  onMissing,
  search,
}: {
  lots: Lot[];
  sets?: Map<string, BrickSet>;
  showSpare?: boolean;
  /** Fehlteile des Sets; mit onMissing lassen sie sich im Detailblatt ändern */
  missing?: MissingPart[];
  onMissing?: (lot: PartLot, qty: number) => void;
  /** Suche von außen setzen (z. B. nach „Teil per Foto suchen“); n ändert sich bei jeder Anfrage */
  search?: { q: string; n: number };
}) {
  const [q, setQ] = useState('');
  useEffect(() => {
    if (search) setQ(search.q);
  }, [search?.n]);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [color, setColor] = useState<number | null>(null);
  const [cat, setCat] = useState<number | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<Lot | null>(null);
  const [cats, setCats] = useState<Record<number, string>>({});

  useEffect(() => {
    let alive = true;
    getCategories().then((c) => alive && setCats(c));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => setLimit(PAGE), [q, color, cat, lots, onlyMissing]);
  const missCount = missingTotal(missing);
  useEffect(() => {
    if (!missCount) setOnlyMissing(false);
  }, [missCount]);

  const colors = useMemo(() => topColors(lots), [lots]);
  const catOptions = useMemo(() => {
    const m = new Map<number, number>();
    for (const l of lots) if (l.cat) m.set(l.cat, (m.get(l.cat) ?? 0) + l.qty);
    return [...m.entries()]
      .map(([id, qty]) => ({ id, qty, name: categoryName(cats, id) }))
      .sort((a, b) => a.name.localeCompare(b.name, LOCALE));
  }, [lots, cats]);

  const needle = q.trim().toLowerCase();
  const shown = lots.filter(
    (l) =>
      (!onlyMissing || missingQty(missing, l.part, l.colorId) > 0) &&
      (color === null || l.colorId === color) &&
      (cat === null || l.cat === cat) &&
      (!needle ||
        l.name.toLowerCase().includes(needle) ||
        l.part.toLowerCase() === needle ||
        basePart(l.part).toLowerCase() === needle ||
        colorName(l.color).toLowerCase().includes(needle)),
  );
  const shownQty = shown.reduce((n, l) => n + l.qty, 0);

  return (
    <div class="parts">
      <div class="searchbar">
        <Icon name="search" />
        <input
          type="search"
          placeholder={t('Teil, Nummer oder Farbe …')}
          value={q}
          onInput={(e) => setQ((e.target as HTMLInputElement).value)}
          aria-label={t('Teile durchsuchen')}
        />
      </div>
      <div class="color-row" role="group" aria-label={t('Farbe')}>
        {colors.map((c) => (
          <button
            class={'color-chip' + (color === c.colorId ? ' on' : '')}
            onClick={() => setColor(color === c.colorId ? null : c.colorId)}
            aria-pressed={color === c.colorId}
            title={colorName(c.color)}
            aria-label={colorName(c.color)}
          >
            <Swatch rgb={c.rgb} trans={c.trans} size={22} />
          </button>
        ))}
      </div>
      {catOptions.length > 1 && (
        <label class="field cat-select">
          <span class="sr-only">{t('Kategorie')}</span>
          <select
            value={cat ?? ''}
            onChange={(e) => setCat((e.target as HTMLSelectElement).value ? Number((e.target as HTMLSelectElement).value) : null)}
          >
            <option value="">{t('Alle Kategorien')}</option>
            {catOptions.map((c) => (
              <option value={c.id}>
                {c.name} ({nf.format(c.qty)})
              </option>
            ))}
          </select>
        </label>
      )}
      {onMissing && missCount > 0 && (
        <div class="parts-filter">
          <button
            type="button"
            class={'chip' + (onlyMissing ? ' chip-on' : '')}
            aria-pressed={onlyMissing}
            onClick={() => setOnlyMissing(!onlyMissing)}
          >
            {t('Nur fehlende ({0})', [nf.format(missCount)])}
          </button>
        </div>
      )}
      <p class="muted small parts-count">
        {t('{0} {1} · {2} Teile', [nf.format(shown.length), shown.length === 1 ? t('Teileart') : t('Teilearten'), nf.format(shownQty)])}
        {color !== null && ` · ${colorName(colors.find((c) => c.colorId === color)?.color ?? '')}`}
      </p>
      <ul class="part-grid">
        {shown.slice(0, limit).map((l) => {
          const miss = missingQty(missing, l.part, l.colorId);
          return (
            <li>
              <button class={'part' + (miss ? ' part-missing' : '')} onClick={() => setOpen(l)}>
                <span class="part-qty">{nf.format(l.qty)}×</span>
                {miss > 0 && <span class="part-miss">{t('fehlt {0}', [nf.format(miss)])}</span>}
                <PartImg lot={l} size={72} />
                <span class="part-name">{l.name}</span>
                <span class="part-color">
                  <Swatch rgb={l.rgb} trans={l.trans} />
                  {colorName(l.color)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length > limit && (
        <button class="btn btn-secondary btn-wide" onClick={() => setLimit(limit + PAGE * 2)}>
          {t('Mehr anzeigen ({0} weitere)', [nf.format(shown.length - limit)])}
        </button>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''}>
        {open && (
          <div class="sheet-body part-detail">
            <div class="part-detail-head">
              <PartImg lot={open} size={120} />
              <div>
                <p class="part-detail-qty">{nf.format(open.qty)}×</p>
                <p class="part-color">
                  <Swatch rgb={open.rgb} trans={open.trans} size={18} />
                  {colorName(open.color)}
                </p>
                <p class="muted small">{t('Teil {0}{1}', [open.part, open.cat ? ` · ${categoryName(cats, open.cat)}` : ''])}</p>
                {showSpare && open.spare ? <p class="muted small">{t('+ {0} Ersatzteil(e) im Set', [open.spare])}</p> : null}
              </div>
            </div>
            {onMissing && (
              <div class="miss-row">
                <span class="miss-row-text">
                  <strong>{t('Fehlt mir')}</strong>
                  <small class="muted">{t('zählt dann nicht bei den Steinen')}</small>
                </span>
                <QtyStepper
                  label={t('Fehlende Anzahl')}
                  value={missingQty(missing, open.part, open.colorId)}
                  max={open.qty + (open.spare ?? 0)}
                  onChange={(n) => onMissing(open, n)}
                />
              </div>
            )}
            {open.sets && sets && (
              <>
                <h3 class="sheet-sub">{t('In deinen Sets')}</h3>
                <ul class="part-sets">
                  {open.sets
                    .slice()
                    .sort((a, b) => b.qty - a.qty)
                    .map((x) => {
                      const s = sets.get(x.setId);
                      return (
                        <li>
                          <a href={`#/set/${x.setId}`}>
                            <span>
                              <strong>{s?.name ?? t('Unbekanntes Set')}</strong>
                              {s?.setNumber && <small class="muted"> {s.setNumber}</small>}
                            </span>
                            <span class="pill">{x.qty}×</span>
                          </a>
                        </li>
                      );
                    })}
                </ul>
              </>
            )}
            <a
              class="btn btn-secondary btn-wide"
              href={`https://rebrickable.com/parts/${encodeURIComponent(open.part)}/`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="link" size={18} /> {t('Teil bei Rebrickable')}
            </a>
          </div>
        )}
      </Sheet>
    </div>
  );
}
