// Sticker: Bild, Aufkleber, Hinweis auf neue Sticker und die Aufsicht, die im Hintergrund mitzählt.
import { birthdaysOn, collectionAge } from '../lib/birthdays';
import { useEffect, useState } from 'preact/hooks';
import { onChange } from '../lib/db';
import { afterEntrance } from '../lib/entrance';
import { celebrate } from '../lib/celebrate';
import { currentFeasts, now, useFeasts } from '../lib/feasts';
import { readLook } from '../lib/look';
import { navigate } from '../lib/router';
import { loadStickerFacts } from '../lib/stickerData';
import { markEvent, onStickerEvent, readEarned, settle, stickerTitle, type Glyph, type StickerDef } from '../lib/stickers';
import { Icon, toast } from './ui';
import { t } from '../i18n';
import { TipBubble } from './Tip';

const PATHS: Record<Glyph, string> = {
  brick: 'M4 10h16v9H4z M7 10V7h4v3 M13 10V7h4v3',
  shelf: 'M3 20h18 M3 12h18 M5 12V7h4v5 M11 12V5h3v7 M16 12V8h3v4 M5 20v-5h5v5 M13 20v-6h5v6',
  stack: 'M6 15h12v5H6z M8 10h8v5H8z M10 5h4v5h-4z',
  bucket: 'M5 9h14l-1.6 11H6.6z M8 9a4 4 0 0 1 8 0 M8 13h2 M14 13h2',
  mountain: 'M3 19l6-10 4 6 3-4 5 8z M9 9l1.5 2.5',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M15.5 8.5l-2 5-5 2 2-5z',
  tower: 'M9 3h6v5H9z M7 8h10v6H7z M5 14h14v6H5z',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8V20h3.2l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',
  calendar: 'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5 M8 14h3v3H8z',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4z M4 8l8 4 8-4 M12 12v9',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4z M12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  magnifier: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M20 20l-4.6-4.6',
  pages: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 11h7 M9 15h7 M9 19h4',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z M9 12l2 2 4-4',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  gift: 'M4 11h16v9H4z M3 7h18v4H3z M12 7v13 M12 7c-1.5-4-6-4-5-.5 M12 7c1.5-4 6-4 5-.5',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  tree: 'M12 3l5 7h-3l4 6H6l4-6H7z M12 16v4',
  boot: 'M8 3h6v9l5 3v5H6z M6 16h13',
  firework: 'M12 3v4 M12 17v4 M3 12h4 M17 12h4 M5.6 5.6l2.8 2.8 M15.6 15.6l2.8 2.8 M18.4 5.6l-2.8 2.8 M8.4 15.6l-2.8 2.8',
  mask: 'M3 8c3-1.5 6-1 9 1 3-2 6-2.5 9-1 0 5-2 8-5 8-2 0-3-2-4-2s-2 2-4 2c-3 0-5-3-5-8z M7.5 11h2 M14.5 11h2',
  egg: 'M12 3c3.5 0 6 6 6 10a6 6 0 0 1-12 0c0-4 2.5-10 6-10z M6.5 13l2.75-2 2.75 2 2.75-2 2.75 2',
  pumpkin: 'M12 7c-5 0-8 3-8 7s3 6 8 6 8-2 8-6-3-7-8-7z M12 7c-2 3-2 10 0 13 M12 7c2 3 2 10 0 13 M12 7V4l2-1',
  lantern: 'M9 6h6l1.5 3v8L15 20H9l-1.5-3V9z M12 3v3 M7.5 9h9 M7.5 17h9 M12 11.5v3',
  candles:
    'M6 21v-8 M12 21V10 M18 21v-8 M4 21h16 M6 10c-1-1 0-2.5 0-2.5s1 1.5 0 2.5z M12 7c-1-1 0-2.5 0-2.5s1 1.5 0 2.5z M18 10c-1-1 0-2.5 0-2.5s1 1.5 0 2.5z',
  moon: 'M16 4a8 8 0 1 0 4 12 6.5 6.5 0 0 1-4-12z M19 4.5v3 M17.5 6h3',
  sweets: 'M8 12a4 3 0 1 0 8 0 4 3 0 1 0-8 0z M8 12L4 9v6z M16 12l4-3v6z',
  lights: 'M2 6c6 4 14 4 20 0 M6 8.5v2 M12 9.5v2 M18 8.5v2 M6 12a1.6 2 0 1 0 .01 0 M12 13a1.6 2 0 1 0 .01 0 M18 12a1.6 2 0 1 0 .01 0',
  cake: 'M4 21h16 M5 21v-7h14v7 M5 17c2 1.5 4 1.5 7 0s5-1.5 7 0 M9 14v-3 M15 14v-3 M9 8.5c-.8-.8 0-2 0-2s.8 1.2 0 2z M15 8.5c-.8-.8 0-2 0-2s.8 1.2 0 2z',
  sign: 'M4 10h16v9H4z M8 10l4-6 4 6 M8 14.5h8',
  night: 'M15 4a7 7 0 1 0 5 11 6 6 0 0 1-5-11z M6 4v3 M4.5 5.5h3 M7 15v2 M6 16h2',
  confetti: 'M4 20l4-12 8 8z M7.5 11l5.5 5.5 M10 4.5l1.5 1 M15 3.5v2 M18 7.5l2-1 M14.5 9.5l2-2 M19 12.5h2 M17.5 16.5l1.5 1.5',
  icecream: 'M7.5 11.5a4.5 4.5 0 0 1 9 0z M8 11.5l4 9 4-9 M10.3 7.3V5.6h3.4v1.7 M10 14.5l3.6-1.6 M10.9 17.2l2.4-1.1',
  leaf: 'M5 19C5 10.5 10.5 5 19 5c0 8.5-5.5 14-14 14z M5 19l8.5-8.5 M9.5 14.5h3.5 M11.5 12.5V9',
  ghost: 'M6 20.5V11a6 6 0 0 1 12 0v9.5l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6z M10 10.5v1 M14 10.5v1 M10.5 14.5q1.5 1.2 3 0',
};

export function StickerGlyph({ glyph, size = 30 }: { glyph: Glyph | 'secret'; size?: number }) {
  if (glyph === 'secret')
    return (
      <svg class="sticker-glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <text
          x="12"
          y="18"
          text-anchor="middle"
          font-size="18"
          font-weight="700"
          fill="currentColor"
          font-family="var(--font-fun, sans-serif)"
        >
          ?
        </text>
      </svg>
    );
  return (
    <svg
      class="sticker-glyph"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[glyph]} />
    </svg>
  );
}

/** Der Aufkleber selbst: farbiger Grund je Bereich, Rand in Bronze, Silber oder Gold */
export function StickerBadge({ def, earned, size = 'm' }: { def: StickerDef; earned: boolean; size?: 'm' | 'l' }) {
  const hidden = def.secret && !earned;
  return (
    <span class={`sticker sticker-${size} sg-${def.group}` + (earned ? ' sticker-on' : ' sticker-off')} aria-hidden="true">
      <StickerGlyph glyph={hidden ? 'secret' : def.glyph} size={size === 'l' ? 50 : 30} />
      {def.tier > 0 && !hidden && <i class={`sticker-tier tier-${def.tier}`} />}
    </span>
  );
}

// --- Aufsicht im Hintergrund ---

/** Heute im Laden: Festbesuche und der Laden bei Nacht */
function markVisits() {
  const fs = currentFeasts();
  for (const id of fs.feasts) if (id !== 'geburtstag') markEvent('fest:' + id);
  const d = now();
  if (fs.feasts.includes('advent') && d.getMonth() === 11 && d.getDate() === 24) markEvent('fest:heiligabend');
  if (fs.feasts.includes('geburtstag')) {
    if (collectionAge(d) !== null) markEvent('fest:sammlung');
    if (birthdaysOn(d).length) markEvent('fest:geburtstag');
  }
  if (readLook() === 'laden' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches) markEvent('nacht');
}

function announce(fresh: string[]) {
  const look = () => navigate('/sticker');
  const label = t('Ansehen');
  if (fresh.length === 1) toast(t('Neuer Sticker: {0}!', [stickerTitle(fresh[0])]), { label, run: look }, 'sticker');
  else toast(t('{0} neue Sticker!', [fresh.length]), { label, run: look }, 'sticker');
  celebrate();
}

/** Zählt im Hintergrund mit und meldet neue Sticker (einmal in der App eingebunden) */
export function StickerWatcher() {
  const fs = useFeasts();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    let again = false;
    const run = async () => {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        markVisits();
        const r = settle(await loadStickerFacts());
        if (r.fresh.length) {
          await afterEntrance();
          announce(r.fresh);
        }
      } catch {
        /* Sticker sind Beiwerk: Fehler hier dürfen nichts stören */
      } finally {
        busy = false;
        if (again) {
          again = false;
          schedule();
        }
      }
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(run, 900);
    };
    schedule();
    const offDb = onChange(schedule);
    const offEv = onStickerEvent(schedule);
    return () => {
      clearTimeout(timer);
      offDb();
      offEv();
    };
  }, [fs]);
  return null;
}

// --- Einmaliger Hinweis auf der Startseite ---

const TIP = 'bs-sticker-tipp';

export function StickerTip() {
  const [show, setShow] = useState(() => {
    try {
      return !localStorage.getItem(TIP);
    } catch {
      return false;
    }
  });
  const [count, setCount] = useState(() => Object.keys(readEarned() ?? {}).length);
  useEffect(() => onStickerEvent(() => setCount(Object.keys(readEarned() ?? {}).length)), []);
  useEffect(() => onChange(() => setTimeout(() => setCount(Object.keys(readEarned() ?? {}).length), 1500)), []);
  if (!show) return null;
  const done = () => {
    try {
      localStorage.setItem(TIP, '1');
    } catch {
      /* egal */
    }
    setShow(false);
  };
  return (
    <TipBubble id="stickerheft" rank={3} pose="happy" extra="sticker-tip">
      <p>
        {count === 0
          ? t('Neu: dein Stickerheft! Sticker gibt es für Sets, Steine, fertige Bauten und besondere Tage.')
          : count === 1
            ? t('Neu: dein Stickerheft! Einen Sticker hast du schon gesammelt.')
            : t('Neu: dein Stickerheft! {0} Sticker hast du schon gesammelt.', [count])}
      </p>
      <div class="btn-row">
        <button class="btn btn-ghost btn-small" onClick={done}>
          {t('Später')}
        </button>
        <button
          class="btn btn-primary btn-small"
          onClick={() => {
            done();
            navigate('/sticker');
          }}
        >
          {t('Stickerheft öffnen')}
        </button>
      </div>
    </TipBubble>
  );
}

/** Eingang zum Stickerheft (oben in der Statistik) */
export function StickerLink() {
  const n = Object.keys(readEarned() ?? {}).length;
  return (
    <a class="sticker-link" href="#/sticker">
      <span class="sticker sticker-s sg-tage sticker-on" aria-hidden="true">
        <StickerGlyph glyph="star" size={22} />
      </span>
      <span class="sticker-link-text">
        <b>{t('Stickerheft')}</b>
        <small>{n === 1 ? t('1 Sticker gesammelt') : t('{0} Sticker gesammelt', [n])}</small>
      </span>
      <Icon name="next" />
    </a>
  );
}
