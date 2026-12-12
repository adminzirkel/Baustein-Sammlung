// Noppi: das Maskottchen der App – ein freundlicher 2x2-Klemmbaustein mit Gesicht, Armen und Beinen.
// Eigene Figur (keine Nachbildung einer bekannten Spielfigur).
import type { ComponentChildren } from 'preact';
import { accessoryFor, useFeasts } from '../lib/feasts';

export type NoppiPose = 'wave' | 'point' | 'happy' | 'think' | 'idle';

const BODY = '#e3263b';
const BODY_DARK = '#b51a2d';
const BODY_LIGHT = '#f4606f';
const INK = '#2b1015';
/** Arme und Beine: Kakaobraun; dazu weiße Handschuhe und rot-weiße Turnschuhe */
const LIMB = '#5a3424';
const BROW = '#4a2316';
const GLOVE_EDGE = '#c9cfd8';

function Arm({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  // Daumen seitlich an der Hand, Stulpe zum Arm hin
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const dx = (x2 - x1) / len;
  const dy = (y2 - y1) / len;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={LIMB} stroke-width="7" stroke-linecap="round" />
      <circle cx={x2 - dx * 6} cy={y2 - dy * 6} r="4.6" fill="#fff" stroke={GLOVE_EDGE} stroke-width="1.5" />
      <circle cx={x2 + dy * 6 + dx} cy={y2 - dx * 6 + dy} r="3.2" fill="#fff" stroke={GLOVE_EDGE} stroke-width="1.5" />
      <circle cx={x2} cy={y2} r="7.2" fill="#fff" stroke={GLOVE_EDGE} stroke-width="1.5" />
    </g>
  );
}

/** Turnschuh, Spitze nach rechts; Ursprung am Knöchel */
function Shoe({ x, flip }: { x: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} 131)` + (flip ? ' scale(-1 1)' : '')}>
      <rect x="-10" y="7" width="26" height="4.8" rx="2.4" fill="#fff" stroke={GLOVE_EDGE} stroke-width="1.2" />
      <path d="M-10 8 C-10 1 -6 -1.5 -1 -1.5 L3 -0.5 C10 0.5 16 3 16 8 Z" fill={BODY} stroke={BODY_DARK} stroke-width="1.2" />
      <path d="M8.5 1.6 C12.5 2.6 16 4.6 16 8 L8.5 8 Z" fill="#fff" />
      <path d="M-3 1.2 L2.5 2.4 M-2.5 4 L3 5" stroke="#fff" stroke-width="1.4" stroke-linecap="round" />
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

/** Narrenkappe für Karneval und Fasching: drei bunte Zipfel mit goldenen Glöckchen */
function JesterCap({ flip }: { flip: boolean }) {
  return (
    <g class="noppi-hat" transform={flip ? 'translate(124 0) scale(-1 1)' : undefined}>
      <g stroke-width="2" stroke-linejoin="round">
        <path d="M24 31 C20 23 13 17 6 16 C19 3 44 6 57 31 Z" fill="#1a62c2" stroke="#0f3f80" />
        <path d="M100 31 C104 23 111 17 118 16 C105 3 80 6 67 31 Z" fill="#23883f" stroke="#17652d" />
        <path d="M45 31 C47 18 54 9 62 6 C70 9 77 18 79 31 Z" fill="#f5c000" stroke="#c99a00" />
        <path d="M52 23 C55 16 58 12 61 10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".35" />
      </g>
      <rect x="22" y="27" width="80" height="13" rx="6.5" fill="#fff" stroke="#d9dee6" stroke-width="1.5" />
      <path
        d="M30 27 L36 33.5 L30 40 L24 33.5 Z M50 27 L56 33.5 L50 40 L44 33.5 Z M70 27 L76 33.5 L70 40 L64 33.5 Z M90 27 L96 33.5 L90 40 L84 33.5 Z"
        fill="#e3263b"
        opacity=".85"
      />
      <g fill="#ffd23c" stroke="#b8860b" stroke-width="1.5">
        <circle cx="6" cy="17" r="5" />
        <circle cx="62" cy="6" r="5" />
        <circle cx="118" cy="17" r="5" />
      </g>
    </g>
  );
}

/** Hasenohren für die Osterzeit: Haarreif mit zwei Ohren, das rechte knickt an der Spitze um */
function BunnyEars({ flip }: { flip: boolean }) {
  return (
    <g class="noppi-hat" transform={flip ? 'translate(124 0) scale(-1 1)' : undefined}>
      <g stroke="#d9dee6" stroke-width="1.5">
        <ellipse cx="41" cy="16" rx="8.5" ry="15" transform="rotate(-12 41 16)" fill="#fff" />
        <path d="M76 31 C73 19 77 7 86 4.5 C94 2.5 105 8 106 15 C101 12.5 95 12.5 92.5 15 C93.5 21 93 27 91.5 31 Z" fill="#fff" />
      </g>
      <ellipse cx="41" cy="17.5" rx="4" ry="10" transform="rotate(-12 41 17.5)" fill="#f6a5c0" />
      <path d="M80.5 29 C79 20 81 12 86.5 9 C90 8 91 12 90 16 C89.5 21 88.5 26 87.5 29 Z" fill="#f6a5c0" />
      <rect x="22" y="27" width="80" height="11" rx="5.5" fill="#f6a5c0" stroke="#d27a99" stroke-width="1.5" />
      <g fill="#fff" opacity=".85">
        <circle cx="32" cy="32.5" r="1.8" />
        <circle cx="52" cy="32.5" r="1.8" />
        <circle cx="72" cy="32.5" r="1.8" />
        <circle cx="92" cy="32.5" r="1.8" />
      </g>
    </g>
  );
}

/** Hexenhut für Halloween: lila, mit orangem Band, einem Sternchen und umgeknickter Spitze */
function WitchHat({ flip }: { flip: boolean }) {
  return (
    <g class="noppi-hat" transform={flip ? 'translate(124 0) scale(-1 1)' : undefined}>
      <ellipse cx="62" cy="35" rx="45" ry="7.5" fill="#6b3fa0" stroke="#45246e" stroke-width="2" />
      <path
        d="M38 35 C42 24 48 14 58 7 C67 2 80 1 92 6 C84 7 79 10 77 16 C75 23 77 30 84 35 Z"
        fill="#6b3fa0"
        stroke="#45246e"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <path d="M40.5 29 Q61 23 80.5 29 L82.6 34 Q61 28 38.6 34 Z" fill="#f08a24" />
      <path d="M50 21 C53 15 57 11 62 8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".25" />
      <path d="M68 13 l1.6 3.4 3.7 .4 -2.8 2.5 .8 3.7 -3.3 -1.9 -3.3 1.9 .8 -3.7 -2.8 -2.5 3.7 -.4 z" fill="#ffd23c" />
    </g>
  );
}

/** Sonnenbrille für den Sommer, hochgeschoben auf den Kopf, damit man Noppis Augen sieht */
function Sunglasses() {
  return (
    <g class="noppi-hat">
      <path d="M33 41 L21 44 M91 41 L103 44" stroke="#c99a00" stroke-width="3" stroke-linecap="round" />
      <path d="M55 40 Q62 36 69 40" fill="none" stroke="#c99a00" stroke-width="3" />
      <g stroke="#c99a00" stroke-width="3">
        <rect x="32" y="32" width="24" height="16" rx="7" fill="#1f3550" />
        <rect x="68" y="32" width="24" height="16" rx="7" fill="#1f3550" />
      </g>
      <path d="M37 42 L43 35 M73 42 L79 35" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".55" />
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
      {/* Beine und Turnschuhe */}
      <path d="M48 112 V131 M76 112 V131" stroke={LIMB} stroke-width="7" stroke-linecap="round" />
      <Shoe x={48} flip />
      <Shoe x={76} />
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
      {hat === 'narrenkappe' && <JesterCap flip={pose === 'think'} />}
      {hat === 'hasenohren' && <BunnyEars flip={pose === 'think'} />}
      {hat === 'hexenhut' && <WitchHat flip={pose === 'think'} />}
      {hat === 'sonnenbrille' && <Sunglasses />}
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
          <circle cx={45 + look.dx} cy={71 + look.dy} r="6.4" fill={BROW} />
          <circle cx={79 + look.dx} cy={71 + look.dy} r="6.4" fill={BROW} />
          <circle cx={45 + look.dx} cy={71.5 + look.dy} r="3.6" fill={INK} />
          <circle cx={79 + look.dx} cy={71.5 + look.dy} r="3.6" fill={INK} />
          <circle cx={47 + look.dx} cy={68 + look.dy} r="2" fill="#fff" />
          <circle cx={81 + look.dx} cy={68 + look.dy} r="2" fill="#fff" />
        </g>
      )}
      {/* Augenbrauen: beim Freuen hochgezogen, beim Nachdenken eine schief */}
      <g fill="none" stroke={BROW} stroke-width="3.4" stroke-linecap="round">
        {pose === 'think' ? (
          <>
            <path d="M37 56 Q45 54 53 56" />
            <path d="M71 52 Q79 46 87 51" />
          </>
        ) : happy ? (
          <>
            <path d="M37 56 Q45 50 53 54" />
            <path d="M71 54 Q79 50 87 56" />
          </>
        ) : (
          <>
            <path d="M37 55 Q45 50 53 53.5" />
            <path d="M71 53.5 Q79 50 87 55" />
          </>
        )}
      </g>
      {pose === 'think' && (
        <g>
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
