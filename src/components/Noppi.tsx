// Noppi: das Maskottchen der App – ein freundlicher 2x2-Klemmbaustein mit Gesicht, Armen und Beinen.
// Eigene Figur (keine Nachbildung einer bekannten Spielfigur).
import type { ComponentChildren } from 'preact';
import { accessoryFor, useFeasts } from '../lib/feasts';

export type NoppiPose = 'wave' | 'point' | 'happy' | 'think' | 'idle';

const BODY = '#e3263b';
const BODY_DARK = '#b51a2d';
const BODY_LIGHT = '#f4606f';
const INK = '#2b1015';
const SHOE = '#1f3c6e';

function Arm({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={BODY_DARK} stroke-width="11" stroke-linecap="round" />
      <circle cx={x2} cy={y2} r="7.5" fill={BODY_LIGHT} stroke={BODY_DARK} stroke-width="2" />
    </g>
  );
}

/** Zipfelmütze für die Adventszeit; beim Nachdenken hängt der Zipfel nach links, damit das Fragezeichen Platz hat */
function Hat({ flip }: { flip: boolean }) {
  return (
    <g class="noppi-hat" transform={flip ? 'translate(124 0) scale(-1 1)' : undefined}>
      <path
        d="M30 30 C36 10 54 1 72 1 C90 1 102 8 108 16 L101 21 C96 16 90 14 88 17 C92 21 95 26 96 30 Z"
        fill="#d81e34"
        stroke="#9e1324"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <path d="M44 22 C50 10 60 6 70 6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".28" />
      <rect x="21" y="26" width="82" height="14" rx="7" fill="#fff" stroke="#d9dee6" stroke-width="1.5" />
      <circle cx="106" cy="20" r="7.5" fill="#fff" stroke="#d9dee6" stroke-width="1.5" />
    </g>
  );
}

/** Zylinder für Silvester, leicht schräg aufgesetzt, mit goldenem Band und Funkelstern */
function TopHat({ flip }: { flip: boolean }) {
  return (
    <g class="noppi-hat" transform={flip ? 'translate(124 0) scale(-1 1)' : undefined}>
      <g transform="rotate(-9 62 32)">
        <path d="M40 4 Q62 0 84 4 L82 31 L42 31 Z" fill="#22243a" stroke="#0e0f1a" stroke-width="2" stroke-linejoin="round" />
        <rect x="41.5" y="21" width="41" height="7" fill="#f5c000" />
        <path d="M47 8 L46 20" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".22" />
        <rect x="24" y="29" width="76" height="9" rx="4.5" fill="#22243a" stroke="#0e0f1a" stroke-width="2" />
      </g>
      <path d="M100 6 L102 11 L107 13 L102 15 L100 20 L98 15 L93 13 L98 11 Z" fill="#f5c000" stroke="#c99a00" stroke-width="1" />
    </g>
  );
}

/** Partyhut für Geburtstage: bunt gestreifter Kegel mit Bommel */
function PartyHat({ flip }: { flip: boolean }) {
  return (
    <g class="noppi-hat" transform={flip ? 'translate(124 0) scale(-1 1)' : undefined}>
      <g transform="rotate(12 62 34)">
        <path d="M44 34 L64 0 L84 34 Z" fill="#1a62c2" />
        <path d="M51.1 22 L76.9 22 L80.5 28 L47.5 28 Z" fill="#f5c000" />
        <path d="M58.1 10 L69.9 10 L72.8 15 L55.2 15 Z" fill="#23883f" />
        <path d="M44 34 L64 0 L84 34 Z" fill="none" stroke="#0f3f80" stroke-width="2" stroke-linejoin="round" />
        <circle cx="64" cy="1" r="6" fill="#f4606f" stroke="#b51a2d" stroke-width="1.5" />
      </g>
    </g>
  );
}

function Stud({ x }: { x: number }) {
  return (
    <g>
      <rect x={x} y="25" width="22" height="15" fill={BODY_DARK} />
      <ellipse cx={x + 11} cy="40" rx="11" ry="4" fill={BODY_DARK} />
      <ellipse cx={x + 11} cy="25" rx="11" ry="4.5" fill={BODY_LIGHT} />
    </g>
  );
}

export function Noppi({ pose = 'idle', size = 96, bob = true, title }: { pose?: NoppiPose; size?: number; bob?: boolean; title?: string }) {
  const look = pose === 'think' ? { dx: -2, dy: -3 } : pose === 'point' ? { dx: 3, dy: 0 } : { dx: 0, dy: 1 };
  const happy = pose === 'happy';
  const hat = accessoryFor(useFeasts());
  return (
    <svg
      class={'noppi' + (bob ? ' noppi-bob' : '')}
      viewBox="0 0 124 150"
      width={size}
      height={(size * 150) / 124}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : 'true'}
    >
      <ellipse cx="62" cy="145" rx="32" ry="4" fill="#000" opacity=".12" />
      {/* Beine und Schuhe */}
      <rect x="42" y="114" width="14" height="18" rx="5" fill={BODY_DARK} />
      <rect x="68" y="114" width="14" height="18" rx="5" fill={BODY_DARK} />
      <rect x="35" y="128" width="25" height="12" rx="6" fill={SHOE} />
      <rect x="64" y="128" width="25" height="12" rx="6" fill={SHOE} />
      {/* Arme hinter dem Körper */}
      {happy ? (
        <Arm x1={24} y1={68} x2={8} y2={40} />
      ) : pose === 'think' ? (
        <Arm x1={24} y1={72} x2={12} y2={98} />
      ) : (
        <Arm x1={24} y1={70} x2={10} y2={98} />
      )}
      {pose === 'wave' && (
        <g class="noppi-wave">
          <Arm x1={100} y1={68} x2={116} y2={40} />
        </g>
      )}
      {pose === 'point' && <Arm x1={100} y1={74} x2={115} y2={64} />}
      {happy && <Arm x1={100} y1={68} x2={116} y2={40} />}
      {pose === 'idle' && <Arm x1={100} y1={70} x2={114} y2={98} />}
      {/* Noppen */}
      <Stud x={33} />
      <Stud x={69} />
      {/* Körper: 2x2-Stein */}
      <rect x="20" y="46" width="84" height="74" rx="12" fill={BODY_DARK} />
      <rect x="20" y="37" width="84" height="76" rx="12" fill={BODY} />
      <rect x="28" y="45" width="9" height="34" rx="4.5" fill="#fff" opacity=".22" />
      {hat === 'muetze' && <Hat flip={pose === 'think'} />}
      {hat === 'zylinder' && <TopHat flip={pose === 'think'} />}
      {hat === 'partyhut' && <PartyHat flip={pose === 'think'} />}
      {/* Gesicht */}
      {happy ? (
        <g fill="none" stroke={INK} stroke-width="4.5" stroke-linecap="round">
          <path d="M37 72 Q45 62 53 72" />
          <path d="M71 72 Q79 62 87 72" />
        </g>
      ) : (
        <g class="noppi-eyes">
          <ellipse cx="45" cy="70" rx="10" ry="11.5" fill="#fff" />
          <ellipse cx="79" cy="70" rx="10" ry="11.5" fill="#fff" />
          <circle cx={45 + look.dx} cy={71 + look.dy} r="5.8" fill={INK} />
          <circle cx={79 + look.dx} cy={71 + look.dy} r="5.8" fill={INK} />
          <circle cx={47 + look.dx} cy={68 + look.dy} r="2" fill="#fff" />
          <circle cx={81 + look.dx} cy={68 + look.dy} r="2" fill="#fff" />
        </g>
      )}
      {pose === 'think' && (
        <g>
          <path d="M70 54 Q79 49 88 54" fill="none" stroke={INK} stroke-width="3.5" stroke-linecap="round" />
          <text x="104" y="28" font-family="var(--font-fun, sans-serif)" font-weight="700" font-size="26" fill="#1a62c2">
            ?
          </text>
        </g>
      )}
      <ellipse cx="32" cy="89" rx="6.5" ry="4" fill="#ff9aac" opacity=".75" />
      <ellipse cx="92" cy="89" rx="6.5" ry="4" fill="#ff9aac" opacity=".75" />
      {happy ? (
        <g>
          <path d="M47 87 Q62 108 77 87 Z" fill="#6d1322" />
          <path d="M54 96 Q62 103 70 96 Q62 99 54 96 Z" fill="#ff8095" />
        </g>
      ) : pose === 'think' ? (
        <ellipse cx="60" cy="94" rx="4.5" ry="4" fill={INK} />
      ) : (
        <path d="M49 88 Q62 101 75 88" fill="none" stroke={INK} stroke-width="4.5" stroke-linecap="round" />
      )}
      {/* Nachdenken: Hand am Kinn, vor dem Körper */}
      {pose === 'think' && <Arm x1={100} y1={80} x2={80} y2={102} />}
    </svg>
  );
}

/** Sprechblase von Noppi. */
export function NoppiSays({ pose = 'point', size = 64, children }: { pose?: NoppiPose; size?: number; children: ComponentChildren }) {
  return (
    <div class="noppi-says">
      <Noppi pose={pose} size={size} />
      <div class="bubble">{children}</div>
    </div>
  );
}
