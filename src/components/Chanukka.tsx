// Chanukka (acht Abende im Kislew/Tevet, zum Dazunehmen): Karte mit einem Leuchter aus Steinen in Blau und Silber.
// Jeden Abend brennt eine Kerze mehr; man zündet erst die Helferkerze in der Mitte an, dann die Kerzen, die neueste
// zuerst. Dazu ein Dreidel zum Drehen. Nur festliche Zeichen, keine Gebete.
import { useState } from 'preact/hooks';
import { candleState, chanukkaNight, now, useFeasts } from '../lib/feasts';
import { markEvent } from '../lib/stickers';
import { motionOn } from '../lib/look';
import { toast } from './ui';
import { t } from '../i18n';

const KEY = 'bs-chanukka-licht';
/** Kerzenplätze von links nach rechts; die Helferkerze steht in der Mitte höher */
const XS = [18, 38, 58, 78, 122, 142, 162, 182];
const SHAMASH_X = 100;

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function readLit(day: string): number {
  try {
    const [k, n] = (localStorage.getItem(KEY) ?? '').split(':');
    return k === day ? Math.max(0, Number(n) || 0) : 0;
  } catch {
    return 0;
  }
}
function writeLit(day: string, n: number) {
  try {
    localStorage.setItem(KEY, `${day}:${n}`);
  } catch {
    /* gilt bis zum Neuladen */
  }
}

function Flame({ x, y }: { x: number; y: number }) {
  return (
    <g class="ch-flame" style={{ transformOrigin: `${x}px ${y + 8}px` } as never}>
      <circle cx={x} cy={y} r="11" fill="url(#ch-glow)" />
      <path
        d={`M${x} ${y - 9} C${x + 5} ${y - 2} ${x + 4.5} ${y + 5} ${x} ${y + 6} C${x - 4.5} ${y + 5} ${x - 5} ${y - 2} ${x} ${y - 9} Z`}
        fill="#ffb52e"
      />
      <path
        d={`M${x} ${y - 3} C${x + 2.4} ${y + 1} ${x + 2} ${y + 4} ${x} ${y + 4.5} C${x - 2} ${y + 4} ${x - 2.4} ${y + 1} ${x} ${y - 3} Z`}
        fill="#fff3c4"
      />
    </g>
  );
}

function Menorah({ night, lit }: { night: number; lit: number }) {
  const s = candleState(night, lit);
  const xOf = (k: number) => XS[8 - k];
  return (
    <svg class="ch-menorah" viewBox="0 -14 200 138" aria-hidden="true">
      <defs>
        <radialGradient id="ch-glow">
          <stop offset="0" stop-color="#ffe7a0" stop-opacity=".9" />
          <stop offset="1" stop-color="#ffb84a" stop-opacity="0" />
        </radialGradient>
      </defs>
      {/* Fuß und Stamm aus Steinen */}
      <rect x="68" y="108" width="64" height="12" rx="2" fill="#1a62c2" />
      {[74, 90, 106, 122].map((x) => (
        <rect key={x} x={x - 4} y="104" width="8" height="4" rx="1" fill="#3f86e0" />
      ))}
      <rect x="92" y="60" width="16" height="48" fill="#c9d2de" />
      <path d="M92 72 H108 M92 84 H108 M92 96 H108" stroke="#9aa6b6" stroke-width="1.2" />
      {/* Querbalken und Halter */}
      <rect x="8" y="60" width="184" height="10" rx="2" fill="#c9d2de" />
      <path d="M8 66 H192" stroke="#9aa6b6" stroke-width="1.2" />
      {XS.map((x, i) => (
        <rect
          key={x}
          x={x - 7}
          y="50"
          width="14"
          height="10"
          rx="2"
          fill={i % 2 ? '#1a62c2' : '#e9eef5'}
          stroke="#7b8aa0"
          stroke-width="1"
        />
      ))}
      <rect x={SHAMASH_X - 6} y="30" width="12" height="30" fill="#c9d2de" />
      <rect x={SHAMASH_X - 7} y="26" width="14" height="10" rx="2" fill="#1a62c2" stroke="#7b8aa0" stroke-width="1" />
      {/* Kerzen */}
      <rect x={SHAMASH_X - 4} y="6" width="8" height="20" rx="1.5" fill="#fff" stroke="#9aa6b6" stroke-width="1" />
      {s.candles.map((c) => (
        <rect
          key={c.k}
          x={xOf(c.k) - 4}
          y="28"
          width="8"
          height="22"
          rx="1.5"
          fill={c.k % 2 ? '#8fbaf0' : '#fff'}
          stroke="#7b8aa0"
          stroke-width="1"
        />
      ))}
      {s.shamash && <Flame x={SHAMASH_X} y={-1} />}
      {s.candles
        .filter((c) => c.on)
        .map((c) => (
          <Flame key={c.k} x={xOf(c.k)} y={21} />
        ))}
    </svg>
  );
}

const DREIDEL: { letter: string; text: () => string }[] = [
  { letter: 'נ', text: () => t('Nun: Diesmal passiert nichts.') },
  { letter: 'ג', text: () => t('Gimel: Du gewinnst alles!') },
  { letter: 'ה', text: () => t('He: Du bekommst die Hälfte.') },
  { letter: 'ש', text: () => t('Schin: Leg einen Stein dazu.') },
];

function Dreidel() {
  const [side, setSide] = useState(1);
  const [spin, setSpin] = useState(false);
  return (
    <button
      class={'ch-dreidel' + (spin ? ' spinning' : '')}
      aria-label={t('Dreidel drehen')}
      onClick={() => {
        if (spin) return;
        const next = Math.floor(Math.random() * DREIDEL.length);
        const done = () => {
          setSpin(false);
          setSide(next);
          toast(DREIDEL[next].text());
        };
        if (!motionOn()) return done();
        setSpin(true);
        setTimeout(done, 1100);
      }}
    >
      <svg viewBox="0 0 40 52" width="40" height="52" aria-hidden="true">
        <rect x="17" y="1" width="6" height="10" rx="2" fill="#9aa6b6" />
        <path d="M6 12 H34 V32 L20 50 L6 32 Z" fill="#1a62c2" stroke="#0f3f80" stroke-width="2" stroke-linejoin="round" />
        <path d="M6 12 H34 V16 H6 Z" fill="#3f86e0" />
        <text x="20" y="31" text-anchor="middle" font-size="15" font-weight="700" fill="#fff">
          {DREIDEL[side].letter}
        </text>
      </svg>
    </button>
  );
}

/** Karte auf der Startseite */
export function ChanukkaCard() {
  const on = useFeasts().feasts.includes('chanukka');
  const d = now();
  const day = dayKey(d);
  const [lit, setLitState] = useState(() => readLit(day));
  if (!on) return null;
  const night = chanukkaNight(d) ?? 1;
  const all = night + 1;
  const done = lit >= all;
  return (
    <div class="fest-card fc-chanukka">
      <div class="ch-top">
        <span class="fest-text">
          <b>{t('Frohes Chanukka!')}</b>
          <span>{night === 1 ? t('Heute Abend brennt die erste Kerze.') : t('Heute Abend brennen {0} Kerzen.', [String(night)])}</span>
        </span>
        <Dreidel />
      </div>
      <Menorah night={night} lit={Math.min(lit, all)} />
      <button
        class="btn fest-btn"
        disabled={done}
        onClick={() => {
          const n = Math.min(all, lit + 1);
          setLitState(n);
          writeLit(day, n);
          if (n === all) {
            markEvent('leuchter', night);
            toast(t('Alle Kerzen brennen. Frohes Chanukka!'));
          }
        }}
      >
        {done ? t('Alle Kerzen brennen') : lit === 0 ? t('Helferkerze anzünden') : t('Nächste Kerze anzünden')}
      </button>
    </div>
  );
}
