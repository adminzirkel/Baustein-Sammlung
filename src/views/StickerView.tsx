// Stickerheft: alle Sticker nach Bereichen, gesammelte farbig, fehlende grau mit „Noch 3 Sets“, geheime als „?“.
import { useEffect, useState } from 'preact/hooks';
import { onChange } from '../lib/db';
import { LOCALE, t } from '../i18n';
import { back } from '../lib/router';
import { loadStickerFacts } from '../lib/stickerData';
import {
  GROUPS,
  STICKERS,
  missingText,
  onStickerEvent,
  progress,
  readEarned,
  stickerHow,
  stickerTitle,
  visible,
  type StickerDef,
  type StickerFacts,
  type StickerGroup,
} from '../lib/stickers';
import { StickerBadge } from '../components/Stickers';
import { Noppi } from '../components/Noppi';
import { EasterEgg } from '../components/Easter';
import { Progress, Sheet, TopBar, hideToast } from '../components/ui';

function groupName(g: StickerGroup): string {
  switch (g) {
    case 'sets':
      return t('Sets');
    case 'steine':
      return t('Steine');
    case 'hersteller':
      return t('Verschiedene Hersteller');
    case 'gross':
      return t('Große Sets');
    case 'bauen':
      return t('Bauen');
    case 'ordnung':
      return t('Ordnung');
    case 'wuensche':
      return t('Wünsche und Vitrine');
    case 'tage':
      return t('Besondere Tage');
    case 'geheim':
      return t('Geheim');
  }
}

const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

export function StickerView() {
  const [facts, setFacts] = useState<StickerFacts | null>(null);
  const [earned, setEarned] = useState<Record<string, number>>(() => readEarned() ?? {});
  const [open, setOpen] = useState<StickerDef | null>(null);

  useEffect(() => {
    hideToast('sticker');
    let alive = true;
    const load = () =>
      loadStickerFacts().then((f) => {
        if (!alive) return;
        setFacts(f);
        setEarned(readEarned() ?? {});
      });
    void load();
    const off1 = onChange(() => setTimeout(load, 1200));
    const off2 = onStickerEvent(() => setTimeout(load, 1200));
    return () => {
      alive = false;
      off1();
      off2();
    };
  }, []);

  if (!facts) return <div class="loading">{t('Lade …')}</div>;
  const has = (d: StickerDef) => !!earned[d.id] || progress(d, facts).earned;
  const shown = STICKERS.filter((d) => visible(d, facts, has(d)));
  const got = shown.filter(has).length;

  return (
    <div class="view sticker-view">
      <TopBar title={t('Stickerheft')} onBack={() => back('/statistik')} />
      <div class="sticker-head">
        <Noppi pose={got > 0 ? 'happy' : 'wave'} size={64} bob={false} />
        <div class="sticker-sum">
          <b>{t('{0} von {1} Stickern', [got, shown.length])}</b>
          <Progress value={got} max={shown.length} />
          <small class="muted">{t('Tippe auf einen Sticker, um zu sehen, wofür es ihn gibt.')}</small>
        </div>
        <EasterEgg spot="sticker" />
      </div>
      {GROUPS.map((g) => {
        const list = shown.filter((d) => d.group === g);
        if (!list.length) return null;
        return (
          <section class="sticker-group" key={g} aria-label={groupName(g)}>
            <h2 class="sticker-group-title">{groupName(g)}</h2>
            <ul class="sticker-grid">
              {list.map((d) => {
                const on = has(d);
                const secret = d.secret && !on;
                const name = secret ? t('Geheimer Sticker') : stickerTitle(d.id);
                const sub = on ? '' : secret ? '' : missingText(d, facts);
                const at = earned[d.id] ?? 0;
                const fresh = at > 1 && Date.now() - at < 3 * 86_400_000;
                return (
                  <li key={d.id}>
                    <button
                      class={'sticker-cell' + (on ? ' is-on' : '')}
                      onClick={() => setOpen(d)}
                      aria-label={on ? t('{0}, gesammelt', [name]) : t('{0}, noch nicht gesammelt', [name])}
                    >
                      <StickerBadge def={d} earned={on} />
                      {fresh && <span class="sticker-new">{t('Neu')}</span>}
                      <span class="sticker-name">{name}</span>
                      {sub && <span class="sticker-left">{sub}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <StickerSheet def={open} facts={facts} earnedAt={open ? earned[open.id] : undefined} onClose={() => setOpen(null)} />
    </div>
  );
}

function StickerSheet({
  def,
  facts,
  earnedAt,
  onClose,
}: {
  def: StickerDef | null;
  facts: StickerFacts;
  earnedAt?: number;
  onClose: () => void;
}) {
  if (!def) return null;
  const p = progress(def, facts);
  const on = !!earnedAt || p.earned;
  const secret = def.secret && !on;
  return (
    <Sheet open onClose={onClose} title={secret ? t('Geheimer Sticker') : stickerTitle(def.id)}>
      <div class="sticker-detail">
        <StickerBadge def={def} earned={on} size="l" />
        {secret ? (
          <p>{t('Wofür es diesen Sticker gibt, verrät Noppi nicht. Probier im Laden ein bisschen herum!')}</p>
        ) : (
          <p>{stickerHow(def)}</p>
        )}
        {on ? (
          <p class="sticker-when">{earnedAt && earnedAt > 1 ? t('Gesammelt am {0}', [dateFmt.format(earnedAt)]) : t('Gesammelt')}</p>
        ) : (
          !secret &&
          p.need > 1 && (
            <div class="sticker-progress">
              <Progress value={p.have} max={p.need} />
              <small class="muted">{missingText(def, facts) || t('{0} von {1}', [p.have, p.need])}</small>
            </div>
          )
        )}
        <button class="btn btn-primary btn-block" onClick={onClose}>
          {t('Schließen')}
        </button>
      </div>
    </Sheet>
  );
}
