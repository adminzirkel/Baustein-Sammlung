// Ladenfront für den Eingang: Holzschild „Noppis Spielzeugladen“, Markise, Bogenfenster voller Schachteln,
// Wandlaternen, Kreidetafel, Blumen, Fußmatte und Pflaster; hinter der Doppeltür der warm beleuchtete Laden.
// Gezeichnet in einem 420 x 720 großen Bild; Wand, Dach und Pflaster reichen über den Rand hinaus,
// damit auf breiten Bildschirmen keine Lücken entstehen. Jahreszeit und Feste schalten Schmuck über Klassen ein.
import type { ComponentChildren } from 'preact';
import { t } from '../i18n';
import { BootArt } from './SignToy';

type Motif = 'castle' | 'train' | 'rocket' | 'house' | 'car' | 'tree';

/** Motiv auf der Schachtel, gezeichnet in 24 x 18 */
function MotifArt({ m }: { m: Motif }) {
  switch (m) {
    case 'castle':
      return (
        <g>
          <rect x="6" y="7" width="12" height="9" fill="#d9dde3" />
          <rect x="3" y="4" width="5" height="12" fill="#c4c9d1" />
          <rect x="16" y="4" width="5" height="12" fill="#c4c9d1" />
          <path d="M2.5 4.5 L5.5 0.5 L8.5 4.5 Z M15.5 4.5 L18.5 0.5 L21.5 4.5 Z" fill="#e3263b" />
          <rect x="10.5" y="11" width="3" height="5" rx="1.5" fill="#8a5a2b" />
        </g>
      );
    case 'train':
      return (
        <g>
          <rect x="2" y="7" width="15" height="7" rx="1" fill="#e3263b" />
          <rect x="12" y="3" width="6" height="5" fill="#e3263b" />
          <rect x="17" y="9" width="5" height="5" fill="#1a62c2" />
          <circle cx="6" cy="15" r="2.2" fill="#222" />
          <circle cx="14" cy="15" r="2.2" fill="#222" />
          <circle cx="20" cy="15" r="1.6" fill="#222" />
        </g>
      );
    case 'rocket':
      return (
        <g>
          <rect x="9.5" y="4" width="5" height="11" rx="2.5" fill="#fff" />
          <path d="M9.5 5 L12 0.5 L14.5 5 Z M7.5 16 L9.5 10 L9.5 16 Z M16.5 16 L14.5 10 L14.5 16 Z" fill="#e3263b" />
          <circle cx="12" cy="8" r="1.4" fill="#1a62c2" />
        </g>
      );
    case 'house':
      return (
        <g>
          <rect x="5" y="8" width="14" height="8" fill="#f5c000" />
          <path d="M3 8.5 L12 2 L21 8.5 Z" fill="#e3263b" />
          <rect x="10.5" y="11" width="3" height="5" fill="#8a5a2b" />
          <rect x="6.5" y="10" width="2.5" height="2.5" fill="#bfe3ff" />
          <rect x="15" y="10" width="2.5" height="2.5" fill="#bfe3ff" />
        </g>
      );
    case 'car':
      return (
        <g>
          <path d="M3 13 V9 L7 5 H15 L19 9 H22 V13 Z" fill="#1a62c2" />
          <path d="M8 6 H11 V9 H5.5 Z M12.5 6 H14.5 L17 9 H12.5 Z" fill="#bfe3ff" />
          <circle cx="7" cy="14" r="2.4" fill="#222" />
          <circle cx="18" cy="14" r="2.4" fill="#222" />
        </g>
      );
    case 'tree':
      return (
        <g>
          <rect x="10.5" y="12" width="3" height="5" fill="#8a5a2b" />
          <circle cx="12" cy="7" r="6" fill="#23883f" />
          <circle cx="8" cy="10" r="3.5" fill="#2f9a4a" />
          <circle cx="16" cy="10" r="3.5" fill="#2f9a4a" />
          <circle cx="10" cy="5" r="1" fill="#e3263b" />
          <circle cx="15" cy="8" r="1" fill="#e3263b" />
        </g>
      );
  }
}

/** Schachtel im Schaufenster: Boden bei y, Bild in der Mitte unverzerrt */
function Box({ x, y, w, h, c, m }: { x: number; y: number; w: number; h: number; c: string; m: Motif }) {
  const top = y - h;
  const px = x + 2.5;
  const pw = w - 5;
  const py = top + h * 0.2;
  const ph = h * 0.66;
  const sc = Math.min(pw / 24, ph / 18) * 0.9;
  return (
    <g>
      <rect x={x} y={top} width={w} height={h} rx="1.5" fill={c} />
      <rect x={px} y={py} width={pw} height={ph} fill="#bfe3ff" />
      <rect x={px} y={py + ph * 0.72} width={pw} height={ph * 0.28} fill="#8fd07c" />
      <g transform={`translate(${px + (pw - 24 * sc) / 2} ${py + ph - 18 * sc - 1}) scale(${sc})`}>
        <MotifArt m={m} />
      </g>
      <rect x={px} y={top + 2} width={Math.min(14, w * 0.45)} height={h * 0.12} rx="1" fill="#fff" />
      <circle cx={px + 3} cy={top + 2 + h * 0.06} r={h * 0.035} fill={c} />
      <rect x={x + w - 3.5} y={top} width="3.5" height={h} fill="#000" opacity=".14" />
      <rect x={x} y={top} width={w} height="2" fill="#fff" opacity=".22" />
    </g>
  );
}

/** Kleines Modell aus Steinen ganz oben im Fenster */
function Model({ x, y, kind }: { x: number; y: number; kind: 'castle' | 'tower' }) {
  if (kind === 'castle')
    return (
      <g transform={`translate(${x} ${y})`}>
        <rect x="-26" y="-26" width="52" height="26" fill="#c9ced6" />
        <rect x="-34" y="-40" width="14" height="40" fill="#b5bbc5" />
        <rect x="20" y="-40" width="14" height="40" fill="#b5bbc5" />
        <path d="M-36 -40 L-27 -54 L-18 -40 Z M18 -40 L27 -54 L36 -40 Z" fill="#e3263b" />
        <path d="M-26 -26 v-5 h6 v5 m4 0 v-5 h6 v5 m4 0 v-5 h6 v5 m4 0 v-5 h6 v5 m4 0 v-5 h6 v5" fill="#c9ced6" />
        <rect x="-7" y="-16" width="14" height="16" rx="7" fill="#8a5a2b" />
        <path d="M-26 -18 H26 M-26 -9 H26 M-34 -30 H-20 M20 -30 H34" stroke="#000" stroke-opacity=".08" />
        <path d="M27 -54 V-64 L36 -61 L27 -58" stroke="#555" stroke-width="1" fill="#f5c000" />
      </g>
    );
  return (
    <g transform={`translate(${x} ${y})`}>
      {['#e3263b', '#f5c000', '#1a62c2', '#23883f', '#e3263b'].map((c, i) => (
        <g key={i}>
          <rect x={-18 + (i % 2) * 4} y={-12 * (i + 1)} width="32" height="12" rx="1.5" fill={c} />
          <rect x={-18 + (i % 2) * 4} y={-12 * (i + 1)} width="32" height="2.5" fill="#fff" opacity=".25" />
        </g>
      ))}
      <rect x="-13" y="-65" width="7" height="5" rx="1" fill="#e3263b" />
      <rect x="1" y="-65" width="7" height="5" rx="1" fill="#e3263b" />
    </g>
  );
}

const SHELF_BOXES: [number, number, number, string, Motif][][] = [
  [
    [0, 30, 44, '#1a62c2', 'castle'],
    [32, 28, 52, '#e3263b', 'rocket'],
    [62, 28, 40, '#23883f', 'tree'],
  ],
  [
    [0, 28, 40, '#f5c000', 'house'],
    [30, 32, 48, '#23883f', 'train'],
    [64, 26, 54, '#1a62c2', 'rocket'],
  ],
  [
    [0, 30, 50, '#e3263b', 'car'],
    [32, 28, 40, '#1a62c2', 'house'],
    [62, 28, 46, '#f5c000', 'castle'],
  ],
];

/** Bogenfenster mit einem Modell oben und Schachteln auf drei Brettern */
function ShopWindow({ x, flip }: { x: number; flip?: boolean }) {
  const shelves = [354, 436, 516];
  return (
    <g>
      <path class="e-window-glass" d={`M${x} 520 V216 A52 52 0 0 1 ${x + 104} 216 V520 Z`} />
      <Model x={x + 52} y={268} kind={flip ? 'tower' : 'castle'} />
      <rect x={x} y="268" width="104" height="5" class="e-shelf" />
      {shelves.map((sy, i) => (
        <g key={sy}>
          {SHELF_BOXES[(i + (flip ? 1 : 0)) % 3].map(([bx, w, h, c, m]) => (
            <Box key={bx} x={x + 6 + (flip ? 92 - bx - w : bx)} y={sy} w={w} h={h} c={c} m={m} />
          ))}
          {sy < 516 && <rect x={x} y={sy} width="104" height="5" class="e-shelf" />}
        </g>
      ))}
      {/* Spiegelung in der Scheibe */}
      <path
        class="e-reflect"
        d={`M${x + 8} 470 L${x + 70} 200 L${x + 86} 200 L${x + 24} 470 Z M${x + 34} 520 L${x + 98} 250 L${x + 104} 250 L${x + 104} 300 L${x + 52} 520 Z`}
      />
      <g class="e-frame-stroke" fill="none">
        <path d={`M${x} 520 V216 A52 52 0 0 1 ${x + 104} 216 V520 Z`} stroke-width="7" />
        <path d={`M${x + 52} 164 V520 M${x} 273 H${x + 104} M${x + 15} 179 L${x + 52} 216 L${x + 89} 179`} stroke-width="3.5" />
      </g>
      <rect x={x - 8} y="518" width="120" height="10" rx="2" class="e-sill" />
      {/* Adventskranz am Fenster */}
      <g class="e-advent-only">
        <circle cx={x + 52} cy="214" r="19" fill="none" stroke="#2f6b3a" stroke-width="9" />
        <circle cx={x + 52} cy="214" r="19" fill="none" stroke="#3f8a4a" stroke-width="3" stroke-dasharray="3 6" />
        <circle cx={x + 40} cy="202" r="2.6" fill="#e3263b" />
        <circle cx={x + 66} cy="210" r="2.6" fill="#f5c000" />
        <circle cx={x + 46} cy="232" r="2.6" fill="#e3263b" />
        <path d={`M${x + 52} 233 l-10 -6 v12 z M${x + 52} 233 l10 -6 v12 z`} fill="#d0182f" />
      </g>
      {/* Schnee auf dem Bogen und dem Sims */}
      <g class="e-snowy-only" fill="#fff">
        <path
          d={`M${x - 3} 214 A55 55 0 0 1 ${x + 107} 214 Q${x + 104} 206 ${x + 96} 196 A52 52 0 0 0 ${x + 8} 196 Q${x} 206 ${x - 3} 214 Z`}
        />
        <rect x={x - 8} y="513" width="120" height="7" rx="3.5" />
      </g>
    </g>
  );
}

/** Blätter am Efeu, links und gespiegelt rechts */
const LEAF_PILE: [number, number, number, string][] = [
  [104, 637, -20, '#e8a23a'],
  [116, 628, 30, '#d9622b'],
  [128, 621, -40, '#b8402a'],
  [141, 626, 10, '#f0b43c'],
  [153, 633, -30, '#d9622b'],
  [122, 640, 50, '#b8402a'],
  [138, 639, -10, '#e8a23a'],
  [110, 645, 20, '#d9622b'],
  [152, 643, 40, '#f0b43c'],
];
const LEAF_STREET: [number, number, number, string][] = [
  [196, 650, 20, '#d9622b'],
  [252, 662, -30, '#e8a23a'],
  [60, 676, 40, '#b8402a'],
  [334, 694, -10, '#e8a23a'],
  [150, 702, 60, '#d9622b'],
];
const IVY_LEFT: [number, number, number][] = [
  [8, 8, -20],
  [22, 12, 15],
  [36, 20, -40],
  [50, 28, 30],
  [5, 26, 60],
  [10, 46, -30],
  [4, 66, 50],
  [8, 88, -20],
  [3, 110, 40],
  [6, 132, -30],
  [18, 50, 20],
  [26, 66, -50],
  [30, 78, 10],
];
const IVY: [number, number, number][] = [
  ...IVY_LEFT,
  ...IVY_LEFT.filter((_, i) => i !== 8 && i !== 9).map(([lx, ly, r]): [number, number, number] => [420 - lx, ly * 0.9, -r]),
];

/** Wandlaterne an einem Arm neben dem Schild; nachts leuchtet sie */
function WallLantern({ x, flip }: { x: number; flip?: boolean }) {
  const y = 64;
  return (
    <g transform={flip ? `translate(${2 * x} 0) scale(-1 1)` : undefined}>
      <circle cx={x} cy={y + 30} r="46" fill="url(#e-glow)" class="e-lamp-glow" />
      <path
        d={`M${x - 16} ${y - 6} V${y + 4} M${x - 16} ${y} H${x} V${y + 8}`}
        fill="none"
        stroke="#2b2b33"
        stroke-width="3.5"
        stroke-linecap="round"
      />
      <path d={`M${x - 10} ${y + 16} L${x} ${y + 7} L${x + 10} ${y + 16} Z`} fill="#2b2b33" />
      <rect x={x - 8} y={y + 16} width="16" height="26" rx="2" class="e-lamp-glass" />
      <path d={`M${x} ${y + 16} V${y + 42} M${x - 8} ${y + 29} H${x + 8}`} stroke="#2b2b33" stroke-width="1.6" />
      <rect x={x - 8} y={y + 16} width="16" height="26" rx="2" fill="none" stroke="#2b2b33" stroke-width="2.5" />
      <path d={`M${x - 6} ${y + 42} H${x + 6} L${x} ${y + 49} Z`} fill="#2b2b33" />
      <path
        class="e-snowy-only"
        d={`M${x - 11} ${y + 16} Q${x} ${y + 3} ${x + 11} ${y + 16} Q${x} ${y + 12} ${x - 11} ${y + 16} Z`}
        fill="#fff"
      />
    </g>
  );
}

/** Blumen im Kübel; Farben je Jahreszeit über CSS */
function Flowers({ cx, top, w }: { cx: number; top: number; w: number }) {
  const n = Math.round(w / 9);
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const fx = cx - w / 2 + 5 + (i * (w - 10)) / Math.max(1, n - 1);
        const fy = top + ((i * 7) % 3) * 6 + (i % 2) * 4;
        return (
          <g key={i}>
            <path d={`M${fx} ${fy + 4} Q${fx + (i % 2 ? 3 : -3)} ${fy + 18} ${cx} ${top + 34}`} class="e-stem" />
            <ellipse cx={fx - 4} cy={fy + 10} rx="4" ry="2" class="e-foliage" transform={`rotate(-30 ${fx - 4} ${fy + 10})`} />
            <circle cx={fx} cy={fy} r="5" class={i % 3 === 1 ? 'e-bloom-b' : 'e-bloom-a'} />
            <circle cx={fx} cy={fy} r="1.8" class="e-bloom-c" />
          </g>
        );
      })}
    </g>
  );
}

/** Kette mit Wimpeln (Frühling, Ostern, Karneval) */
function Bunting() {
  const flags = 9;
  return (
    <g class="e-bunting">
      <path d="M128 204 Q210 230 292 204" fill="none" stroke="#6b4a2e" stroke-width="1.6" />
      {Array.from({ length: flags }, (_, i) => {
        const tt = (i + 0.5) / flags;
        const fx = 128 + tt * 164;
        const fy = 204 + 2 * tt * (1 - tt) * 26;
        return <path key={i} class={`e-flag e-flag-${(i % 4) + 1}`} d={`M${fx - 7} ${fy} L${fx + 7} ${fy} L${fx} ${fy + 15} Z`} />;
      })}
    </g>
  );
}

/** Ramadan und Opferfest: Kette mit Laternen und Mondsicheln über der Tür */
function RamadanString() {
  return (
    <g class="e-ramadan-only e-opferfest-only">
      <path d="M128 204 Q210 232 292 204" fill="none" stroke="#8a6a2a" stroke-width="1.6" />
      {[0.15, 0.38, 0.62, 0.85].map((tt, i) => {
        const fx = 128 + tt * 164;
        const fy = 204 + 2 * tt * (1 - tt) * 28;
        return i % 2 === 0 ? (
          <g key={i}>
            <path
              d={`M${fx} ${fy} V${fy + 4} M${fx - 5} ${fy + 9} L${fx} ${fy + 4} L${fx + 5} ${fy + 9} Z`}
              stroke="#8a6a2a"
              fill="#e0a800"
            />
            <rect x={fx - 5} y={fy + 9} width="10" height="13" rx="2" class="e-lamp-glass" stroke="#b8860b" stroke-width="1.2" />
            <path d={`M${fx - 4} ${fy + 22} H${fx + 4} L${fx} ${fy + 26} Z`} fill="#e0a800" />
          </g>
        ) : (
          <g key={i}>
            <path d={`M${fx} ${fy} V${fy + 5}`} stroke="#8a6a2a" />
            <path d={`M${fx - 1} ${fy + 6} a7 7 0 1 0 7 9.5 a5.5 5.5 0 0 1 -7 -9.5 z`} fill="#f5c000" />
          </g>
        );
      })}
    </g>
  );
}

/** Zuckerfest: Kette mit goldenen Sternen, Mondsicheln und bunten Lämpchen über der Tür */
function EidString() {
  const at = (tt: number) => ({ x: 128 + tt * 164, y: 204 + 2 * tt * (1 - tt) * 28 });
  return (
    <g class="e-zuckerfest-only">
      <path d="M128 204 Q210 232 292 204" fill="none" stroke="#b8860b" stroke-width="1.6" />
      {[0.12, 0.31, 0.5, 0.69, 0.88].map((tt, i) => {
        const { x, y } = at(tt);
        const drop = i % 2 ? 12 : 6;
        return (
          <g key={tt}>
            <path d={`M${x} ${y} V${y + drop}`} stroke="#b8860b" stroke-width="1.1" />
            {i % 2 ? (
              <path
                d={`M${x - 1} ${y + drop} a7.5 7.5 0 1 0 7.5 10 a5.8 5.8 0 1 1 -7.5 -10 z`}
                fill="#f5c000"
                stroke="#b8860b"
                stroke-width=".9"
              />
            ) : (
              <path
                d={`M${x} ${y + drop} l2.3 5 5.4 .6 -4 3.7 1.1 5.4 -4.8 -2.7 -4.8 2.7 1.1 -5.4 -4 -3.7 5.4 -.6 z`}
                fill="#f5c000"
                stroke="#b8860b"
                stroke-width=".9"
              />
            )}
          </g>
        );
      })}
      {[0.21, 0.405, 0.595, 0.79].map((tt, i) => {
        const { x, y } = at(tt);
        return <circle key={tt} cx={x} cy={y + 3} r="2.6" class="e-light" fill={['#e3263b', '#23883f', '#1a62c2', '#c84bd6'][i]} />;
      })}
    </g>
  );
}

/** Punkt auf der Kette über der Tür (0 = links, 1 = rechts) */
function onString(tt: number, sag = 28) {
  return { x: 128 + tt * 164, y: 204 + 2 * tt * (1 - tt) * sag };
}

/** Freundlicher Kürbis, der auf y steht */
function Pumpkin({ cx, y, r }: { cx: number; y: number; r: number }) {
  const cy = y - r * 0.85;
  return (
    <g>
      <path
        d={`M${cx} ${cy - r * 0.75} q${r * 0.1} ${-r * 0.4} ${r * 0.35} ${-r * 0.5}`}
        stroke="#4f7a2a"
        stroke-width={r * 0.22}
        stroke-linecap="round"
        fill="none"
      />
      <ellipse cx={cx - r * 0.42} cy={cy} rx={r * 0.62} ry={r * 0.85} fill="#e8741c" />
      <ellipse cx={cx + r * 0.42} cy={cy} rx={r * 0.62} ry={r * 0.85} fill="#e8741c" />
      <ellipse cx={cx} cy={cy} rx={r * 0.6} ry={r * 0.88} fill="#f28c28" stroke="#c45f12" stroke-width=".8" />
      <circle cx={cx - r * 0.3} cy={cy - r * 0.12} r={r * 0.11} fill="#5a2a0a" />
      <circle cx={cx + r * 0.3} cy={cy - r * 0.12} r={r * 0.11} fill="#5a2a0a" />
      <path
        d={`M${cx - r * 0.32} ${cy + r * 0.22} q${r * 0.32} ${r * 0.3} ${r * 0.64} 0`}
        stroke="#5a2a0a"
        stroke-width={Math.max(1, r * 0.1)}
        fill="none"
        stroke-linecap="round"
      />
    </g>
  );
}

/** Kleine Fledermaus mit Kulleraugen */
function Bat({ cx, cy, s = 1 }: { cx: number; cy: number; s?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      <path
        d="M0 -3 C-4 -8 -12 -9 -17 -4 C-14 -3 -13 0 -13 2 C-10 0 -8 1 -6 3 C-4 1 -2 2 0 4 C2 2 4 1 6 3 C8 1 10 0 13 2 C13 0 14 -3 17 -4 C12 -9 4 -8 0 -3 Z"
        fill="#4a3566"
      />
      <circle cx="0" cy="-1" r="4.6" fill="#4a3566" />
      <path d="M-3.4 -4.4 L-2.4 -7.6 L-1 -4.8 M3.4 -4.4 L2.4 -7.6 L1 -4.8" fill="#4a3566" />
      <circle cx="-1.6" cy="-1.6" r="1.3" fill="#fff" />
      <circle cx="1.6" cy="-1.6" r="1.3" fill="#fff" />
      <circle cx="-1.5" cy="-1.4" r=".6" fill="#222" />
      <circle cx="1.7" cy="-1.4" r=".6" fill="#222" />
    </g>
  );
}

/** Kleines Gespenst (Mitte oben bei cx, cy) */
function GhostArt({ cx, cy, s = 1 }: { cx: number; cy: number; s?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      <path
        d="M-8 18 V8 A8 8 0 0 1 8 8 V18 L5 15.5 L2.5 18 L0 15.5 L-2.5 18 L-5 15.5 Z"
        fill="#fff"
        stroke="#c9ccd6"
        stroke-width=".8"
        stroke-linejoin="round"
      />
      <circle cx="-2.8" cy="8" r="1.3" fill="#2b2f3a" />
      <circle cx="2.8" cy="8" r="1.3" fill="#2b2f3a" />
      <path d="M-1.4 11.2 q1.4 1.2 2.8 0" stroke="#2b2f3a" stroke-width=".9" fill="none" stroke-linecap="round" />
    </g>
  );
}

/** Halloween: Kette mit Kürbislaternen, Fledermäusen und einem Gespenst über der Tür */
function HalloweenString() {
  return (
    <g class="e-halloween-only">
      <path d="M128 204 Q210 232 292 204" fill="none" stroke="#5a3a6a" stroke-width="1.6" />
      {[0.1, 0.3, 0.5, 0.7, 0.9].map((tt, i) => {
        const { x, y } = onString(tt);
        if (i === 2) return <GhostArt key={tt} cx={x} cy={y} s={1.1} />;
        if (i % 2) return <Bat key={tt} cx={x} cy={y + 7} s={0.8} />;
        return (
          <g key={tt}>
            <path d={`M${x} ${y} V${y + 4}`} stroke="#5a3a6a" stroke-width="1.1" />
            <Pumpkin cx={x} y={y + 19} r={8} />
          </g>
        );
      })}
      {[0.2, 0.4, 0.6, 0.8].map((tt, i) => {
        const { x, y } = onString(tt);
        return <circle key={tt} cx={x} cy={y + 3} r="2.6" class="e-light" style={{ fill: i % 2 ? '#a35bd6' : '#ff9a1f' }} />;
      })}
    </g>
  );
}

/** St. Martin: Kette mit Papierlaternen über der Tür */
function MartinString() {
  const colors = ['#f28c28', '#e3263b', '#f5c000', '#1a62c2', '#23883f'];
  return (
    <g class="e-martin-only">
      <path d="M128 204 Q210 232 292 204" fill="none" stroke="#7a5532" stroke-width="1.6" />
      {[0.1, 0.3, 0.5, 0.7, 0.9].map((tt, i) => {
        const { x, y } = onString(tt);
        const top = y + 5;
        return (
          <g key={tt}>
            <path d={`M${x} ${y} V${top}`} stroke="#7a5532" stroke-width="1.1" />
            <rect x={x - 5} y={top} width="10" height="3" rx="1" fill="#3b3f4a" />
            <ellipse cx={x} cy={top + 11} rx="8" ry="9" class="e-lamp-glass" fill={colors[i]} />
            <ellipse cx={x} cy={top + 11} rx="8" ry="9" fill={colors[i]} opacity=".55" />
            <path
              d={`M${x - 4} ${top + 3.5} Q${x - 7} ${top + 11} ${x - 4} ${top + 18.5} M${x + 4} ${top + 3.5} Q${x + 7} ${top + 11} ${x + 4} ${top + 18.5} M${x} ${top + 2} V${top + 20}`}
              stroke="#fff"
              stroke-width=".9"
              opacity=".55"
              fill="none"
            />
            <circle cx={x} cy={top + 11} r="3" fill="#fff6c8" opacity=".9" />
            <rect x={x - 5} y={top + 19} width="10" height="3" rx="1" fill="#3b3f4a" />
          </g>
        );
      })}
    </g>
  );
}

/** Chanukka: Wimpel in Blau, Weiß und Silber über der Tür (im Advent hängt dort schon die Girlande) */
function ChanukkaString() {
  const flags = 9;
  return (
    <g class="e-chanukka-only e-ch-string">
      <path d="M128 204 Q210 230 292 204" fill="none" stroke="#8a93a6" stroke-width="1.6" />
      {Array.from({ length: flags }, (_, i) => {
        const { x, y } = onString((i + 0.5) / flags, 26);
        return (
          <path
            key={i}
            d={`M${x - 7} ${y} L${x + 7} ${y} L${x} ${y + 15} Z`}
            fill={['#1a62c2', '#fff', '#c9d1dc'][i % 3]}
            stroke="#7d8798"
            stroke-width=".6"
          />
        );
      })}
    </g>
  );
}

/** Chanukka: Leuchter aus Steinen im linken Schaufenster; heute Abend brennen `night` Kerzen und die Helferkerze */
function WindowMenorah({ night }: { night: number }) {
  const cx = 62;
  const xs = [26, 35, 44, 53, 71, 80, 89, 98];
  const flame = (fx: number, top: number) => (
    <g key={`f${fx}`}>
      <ellipse cx={fx} cy={top - 3.4} rx="2" ry="3.4" fill="#ffb400" />
      <ellipse cx={fx} cy={top - 2.6} rx="1" ry="2" fill="#fff3b0" />
    </g>
  );
  return (
    <g class="e-chanukka-only">
      <rect x={cx - 15} y="510" width="30" height="8" rx="1.5" fill="#1a62c2" />
      <rect x={cx - 3} y="470" width="6" height="40" fill="#c9d1dc" stroke="#8a93a6" stroke-width=".6" />
      <rect x={cx - 40} y="478" width="80" height="5" rx="1" fill="#e9edf3" stroke="#8a93a6" stroke-width=".6" />
      {xs.map((x) => (
        <g key={x}>
          <rect x={x - 3.5} y="474" width="7" height="4" fill="#1a62c2" />
          <rect x={x - 1.6} y="464" width="3.2" height="10" fill={x < cx ? '#fff' : '#8fc1f2'} stroke="#8a93a6" stroke-width=".4" />
        </g>
      ))}
      <rect x={cx - 3.5} y="466" width="7" height="4" fill="#1a62c2" />
      <rect x={cx - 1.6} y="455" width="3.2" height="11" fill="#fff" stroke="#8a93a6" stroke-width=".4" />
      {night > 0 && flame(cx, 455)}
      {xs.map((x, i) => (8 - i <= night ? flame(x, 464) : null))}
    </g>
  );
}

/** Osterhase im Laden: sitzt auf dem Teppich neben einem Korb voller Eier */
function InsideBunny() {
  return (
    <g class="e-ostern-only">
      <g stroke="#8a6240" stroke-width="1.4">
        <ellipse cx="196" cy="506" rx="5.5" ry="15" fill="#c89a6c" transform="rotate(-10 196 506)" />
        <ellipse cx="210" cy="506" rx="5.5" ry="15" fill="#c89a6c" transform="rotate(12 210 506)" />
        <ellipse cx="204" cy="566" rx="18" ry="22" fill="#c89a6c" />
        <circle cx="203" cy="532" r="14" fill="#c89a6c" />
        <ellipse cx="194" cy="588" rx="8" ry="4" fill="#d8ad80" />
        <ellipse cx="214" cy="588" rx="8" ry="4" fill="#d8ad80" />
      </g>
      <ellipse cx="196" cy="507" rx="2.4" ry="10" fill="#f6a5c0" transform="rotate(-10 196 507)" />
      <ellipse cx="210" cy="507" rx="2.4" ry="10" fill="#f6a5c0" transform="rotate(12 210 507)" />
      <ellipse cx="204" cy="570" rx="10" ry="13" fill="#f3dcc6" />
      <ellipse cx="203" cy="537" rx="7" ry="5" fill="#f3dcc6" />
      <circle cx="198" cy="530" r="2" fill="#2b1015" />
      <circle cx="208" cy="530" r="2" fill="#2b1015" />
      <path d="M201 534.5 h4 l-2 2.3 z" fill="#e0708f" />
      {/* Korb mit Eiern */}
      <path d="M226 574 Q240 552 254 574" fill="none" stroke="#8a5a2b" stroke-width="2.4" />
      <ellipse cx="233" cy="573" rx="5" ry="6.5" fill="#f6a5c0" />
      <ellipse cx="241" cy="571" rx="5" ry="6.5" fill="#ffe066" />
      <ellipse cx="249" cy="573" rx="5" ry="6.5" fill="#8fd3f4" />
      <path d="M224 574 H256 L252 592 H228 Z" fill="#b88350" stroke="#8a5a2b" stroke-width="1.2" />
      <path d="M226 580 H254 M227 586 H253" stroke="#8a5a2b" stroke-width="1" />
    </g>
  );
}

/** Zuckerfest im Laden: Geschenke mit Schleifen auf dem Teppich */
function InsideGifts() {
  return (
    <g class="e-zuckerfest-only e-opferfest-only">
      {[
        [188, 566, 26, 22, '#1a62c2', '#ffd35a'],
        [218, 572, 22, 16, '#e3263b', '#fff'],
        [204, 550, 18, 16, '#23883f', '#ffd35a'],
      ].map(([gx, gy, w, h, c, r]) => (
        <g key={`${gx}-${gy}`}>
          <rect x={gx as number} y={gy as number} width={w as number} height={h as number} rx="2" fill={c as string} />
          <path
            d={`M${(gx as number) + (w as number) / 2} ${gy} v${h} M${gx} ${(gy as number) + (h as number) / 2} h${w}`}
            stroke={r as string}
            stroke-width="2.4"
          />
          <path
            d={`M${(gx as number) + (w as number) / 2} ${gy} l-6 -5 v6 z M${(gx as number) + (w as number) / 2} ${gy} l6 -5 v6 z`}
            fill={r as string}
          />
        </g>
      ))}
    </g>
  );
}

/** Blick in den Laden hinter der Tür */
function Inside() {
  return (
    <g clip-path="url(#e-door-clip)">
      <rect x="130" y="202" width="160" height="398" class="e-in-wall" />
      {/* Fenster an der Rückwand */}
      {[150, 232].map((wx) => (
        <g key={wx}>
          <path d={`M${wx} 330 V268 A19 19 0 0 1 ${wx + 38} 268 V330 Z`} class="e-in-window" />
          <path d={`M${wx + 19} 249 V330 M${wx} 292 H${wx + 38}`} stroke="#7a5532" stroke-width="2" fill="none" />
        </g>
      ))}
      {/* Regale an den Seiten */}
      {[130, 266].map((rx) => (
        <g key={rx}>
          <rect x={rx} y="240" width="24" height="300" fill="#a0703f" />
          {[300, 360, 420, 480].map((sy, i) => (
            <g key={sy}>
              <rect x={rx + 2} y={sy - 22} width="9" height="20" fill={['#e3263b', '#1a62c2', '#f5c000', '#23883f'][i]} />
              <rect x={rx + 12} y={sy - 18} width="10" height="16" fill={['#1a62c2', '#23883f', '#e3263b', '#f5c000'][i]} />
              <rect x={rx} y={sy} width="24" height="4" fill="#7a5532" />
            </g>
          ))}
        </g>
      ))}
      {/* Boden und Teppich */}
      <path d="M130 470 H290 V600 H130 Z" fill="#c98f55" />
      <path d="M150 470 L120 600 M180 470 L170 600 M210 470 V600 M240 470 L250 600 M270 470 L300 600" stroke="#a87443" stroke-width="1.5" />
      <path d="M178 540 H242 L262 600 H158 Z" fill="#b8323a" />
      <path d="M184 546 H236 L252 594 H168 Z" fill="none" stroke="#f5c000" stroke-width="1.5" opacity=".7" />
      {/* Weihnachtsbaum im Laden (Advent) */}
      <g class="e-advent-only">
        <rect x="252" y="452" width="8" height="18" fill="#7a5532" />
        <path d="M256 352 L238 400 H274 Z M256 380 L232 432 H280 Z M256 412 L228 462 H284 Z" fill="#2f7a3f" />
        <path d="M256 344 l3 6 6 1 -4.5 4 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4 6 -1 z" fill="#f5c000" />
        {[
          [248, 395, '#e3263b'],
          [265, 420, '#f5c000'],
          [244, 446, '#1a62c2'],
          [268, 452, '#e3263b'],
          [255, 428, '#fff'],
        ].map(([bx, by, c]) => (
          <circle key={`${bx}-${by}`} cx={bx} cy={by} r="3.2" fill={c as string} />
        ))}
      </g>
      {/* Tisch mit Gläsern voller Steine und einer Burg obendrauf */}
      <g>
        <rect x="172" y="396" width="14" height="26" fill="#d9dde3" />
        <rect x="200" y="380" width="20" height="42" fill="#e6e9ee" />
        <rect x="234" y="396" width="14" height="26" fill="#d9dde3" />
        <path d="M170 396 L179 382 L188 396 Z M198 380 L210 362 L222 380 Z M232 396 L241 382 L250 396 Z" fill="#e3263b" />
        <path d="M210 362 V352 L218 355 L210 358" stroke="#555" fill="#f5c000" stroke-width="1" />
        <rect x="206" y="404" width="8" height="18" rx="4" fill="#8a5a2b" />
        <rect x="160" y="422" width="100" height="10" rx="2" fill="#b88350" />
        <rect x="166" y="432" width="88" height="50" fill="#a0703f" />
        {['#e3263b', '#f5c000', '#1a62c2', '#23883f'].map((c, i) => (
          <g key={c}>
            <rect x={170 + i * 21} y="440" width="17" height="22" rx="3" fill="#eaf6ff" opacity=".85" />
            <rect x={172 + i * 21} y="448" width="13" height="12" rx="1.5" fill={c} />
            <rect x={169 + i * 21} y="436" width="19" height="5" rx="1.5" fill="#d4a017" />
          </g>
        ))}
      </g>
      <InsideBunny />
      <InsideGifts />
      {/* Hängelampen */}
      {[160, 210, 260].map((lx) => (
        <g key={lx}>
          <path d={`M${lx} 202 V222`} stroke="#333" stroke-width="1.5" />
          <path d={`M${lx - 12} 232 Q${lx} 214 ${lx + 12} 232 Z`} fill="#2f6b5a" />
          <circle cx={lx} cy="234" r="4" fill="#fff3c4" />
          <circle cx={lx} cy="240" r="22" fill="url(#e-glow)" opacity=".7" />
        </g>
      ))}
      <rect x="130" y="202" width="160" height="398" fill="url(#e-inside-light)" class="e-inside-light" />
    </g>
  );
}

/** Ein Türflügel mit Sprossenfenster und Füllung unten */
function DoorLeaf({ x, side, children }: { x: number; side: 'l' | 'r'; children?: ComponentChildren }) {
  const handle = side === 'l' ? x + 72 : x + 8;
  return (
    <g>
      <rect x={x} y="202" width="80" height="398" class="e-frame-fill" />
      <rect x={x + 9} y="214" width="62" height="204" class="e-door-glass" />
      <path d={`M${x + 40} 214 V418 M${x + 9} 282 H${x + 71} M${x + 9} 350 H${x + 71}`} class="e-frame-stroke" stroke-width="3" />
      <path class="e-reflect" d={`M${x + 14} 330 L${x + 50} 216 L${x + 60} 216 L${x + 24} 330 Z`} />
      <rect x={x + 9} y="430" width="62" height="156" rx="3" fill="none" stroke="rgb(0 0 0 / .2)" stroke-width="3" />
      <rect x={x + 15} y="436" width="50" height="144" rx="2" fill="rgb(255 255 255 / .06)" />
      <rect x={handle - 2} y="400" width="4" height="26" rx="2" fill="#e0b13a" stroke="#9a7414" stroke-width="1" />
      {children}
    </g>
  );
}

/** Nachbarhaus links oder rechts, nur auf breiten Bildschirmen zu sehen */
function Neighbor({
  x0,
  x1,
  cls,
  upper,
  lower,
  door,
}: {
  x0: number;
  x1: number;
  cls: string;
  upper: number[];
  lower: number[];
  door: number;
}) {
  return (
    <g class={cls}>
      <rect x={x0} y="0" width={x1 - x0} height="600" class="e-nb-wall" />
      <rect x={x0} y="-26" width={x1 - x0} height="26" class="e-nb-roof" />
      <rect x={x0} y="-26" width={x1 - x0} height="26" fill="url(#e-tiles)" />
      {upper.map((wx, i) => (
        <g key={'u' + wx}>
          <rect x={wx - 14} y="70" width="14" height="96" class="e-shutter" />
          <rect x={wx + 56} y="70" width="14" height="96" class="e-shutter" />
          <rect x={wx} y="70" width="56" height="96" class={i % 2 ? 'e-nb-glass e-nb-dark' : 'e-nb-glass'} />
          <path d={`M${wx + 28} 70 V166 M${wx} 118 H${wx + 56}`} class="e-nb-frame" />
          <rect x={wx - 4} y="164" width="64" height="7" rx="2" class="e-sill" />
          <Flowers cx={wx + 28} top={146} w={44} />
          <rect x={wx + 2} y="160" width="52" height="10" rx="2" class="e-nb-box" />
        </g>
      ))}
      {lower.map((wx) => (
        <g key={'l' + wx}>
          <rect x={wx} y="330" width="64" height="150" class="e-nb-glass" />
          <path d={`M${wx + 32} 330 V480 M${wx} 400 H${wx + 64}`} class="e-nb-frame" />
          <rect x={wx - 4} y="478" width="72" height="8" rx="2" class="e-sill" />
        </g>
      ))}
      <rect x={door} y="430" width="66" height="170" rx="4" class="e-nb-door" />
      <rect x={door + 9} y="444" width="48" height="56" rx="3" class="e-nb-glass" />
      <circle cx={door + 54} cy="530" r="3" fill="#e0b13a" />
      <rect x={door - 10} y="420" width="86" height="10" rx="2" class="e-nb-roof" />
      <g class="e-snowy-only" fill="#fff">
        <rect x={door - 12} y="415" width="90" height="7" rx="3.5" />
        {upper.map((wx) => (
          <rect key={wx} x={wx - 6} y="160" width="68" height="6" rx="3" />
        ))}
      </g>
    </g>
  );
}

/** Stapel großer Steine vor dem Laden */
function BigBricks({ x, y }: { x: number; y: number }) {
  const bricks: [number, number, number, string][] = [
    [0, 0, 64, '#1a62c2'],
    [64, 0, 34, '#f5c000'],
    [10, -26, 64, '#e3263b'],
    [24, -52, 34, '#23883f'],
  ];
  return (
    <g transform={`translate(${x} ${y})`}>
      {bricks.map(([bx, by, w, c], i) => (
        <g key={i}>
          {Array.from({ length: Math.round(w / 17) }, (_, k) => (
            <rect key={k} x={bx + 5 + k * 17} y={by - 32} width="10" height="7" rx="1.5" fill={c} />
          ))}
          <rect x={bx} y={by - 26} width={w} height="26" rx="2" fill={c} />
          <rect x={bx} y={by - 26} width={w} height="5" rx="2" fill="#fff" opacity=".22" />
          <rect x={bx + w - 6} y={by - 26} width="6" height="26" fill="#000" opacity=".12" />
        </g>
      ))}
    </g>
  );
}

/** Lage eines Elements über dem Bild (in Prozent des Rahmens, der genau die viewBox abdeckt) */
export const VIEW = { x: 0, y: -96, w: 420, h: 816 };
export function place(x: number, y: number, w: number, h: number) {
  return {
    left: `${((x - VIEW.x) / VIEW.w) * 100}%`,
    top: `${((y - VIEW.y) / VIEW.h) * 100}%`,
    width: `${(w / VIEW.w) * 100}%`,
    height: `${(h / VIEW.h) * 100}%`,
  };
}
const VIEWBOX = `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`;

/** Ein Türflügel als eigenes Bild, damit er sich flüssig (vom Grafikchip) drehen lässt */
export function DoorLeafSvg({ side }: { side: 'l' | 'r' }) {
  const x = side === 'l' ? 130 : 210;
  return (
    <svg class="ent-leaf-svg" viewBox={`${x} 202 80 398`} preserveAspectRatio="none" aria-hidden="true">
      <DoorLeaf x={x} side={side}>
        {side === 'r' && (
          <g>
            <path d="M234 256 L250 242 L266 256" fill="none" stroke="#5b4636" stroke-width="1.5" />
            <circle cx="250" cy="242" r="1.8" fill="#9a7414" />
          </g>
        )}
      </DoorLeaf>
    </svg>
  );
}

/** Lage des Türschilds im rechten Flügel (in Prozent des Flügels) */
export const DOOR_SIGN = {
  left: `${((217 - 210) / 80) * 100}%`,
  top: `${((256 - 202) / 398) * 100}%`,
  width: `${(66 / 80) * 100}%`,
  height: `${(22 / 398) * 100}%`,
};

/** Eine Seite des Türschilds: „Geschlossen“ oder „Geöffnet“ */
export function DoorSignSvg({ open }: { open?: boolean }) {
  return (
    <svg class={'ent-dsign-face' + (open ? ' ent-dsign-back' : '')} viewBox="217 256 66 22" aria-hidden="true">
      <rect x="217" y="256" width="66" height="22" rx="4" fill={open ? '#23883f' : '#d0182f'} />
      <text x="250" y="271" class="e-door-sign-text">
        {open ? t('Geöffnet') : t('Geschlossen')}
      </text>
    </svg>
  );
}

/** Was über der Tür hängt (Girlande, Luftschlangen, Wimpel, Laternen) liegt vor den Türflügeln */
export function ShopFrontTop({ variant }: { variant: string }) {
  return (
    <svg class={'ent-front ent-front-top ' + variant} viewBox={VIEWBOX} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {/* Advent: Girlande mit Lichtern und Schleife */}
      <g class="e-advent-only">
        <path d="M80 190 Q145 214 210 192 Q275 214 340 190" fill="none" stroke="#2f6b3a" stroke-width="8" stroke-linecap="round" />
        <path d="M80 190 Q145 214 210 192 Q275 214 340 190" fill="none" stroke="#3f8a4a" stroke-width="3" stroke-dasharray="2 5" />
        {[100, 125, 150, 175, 245, 270, 295, 320].map((gx, i) => (
          <circle
            key={gx}
            cx={gx}
            cy={i < 4 ? 198 + Math.sin(((gx - 80) / 130) * Math.PI) * 8 : 198 + Math.sin(((gx - 210) / 130) * Math.PI) * 8}
            r="2.6"
            class="e-light"
          />
        ))}
        <path d="M210 194 l-16 -10 v20 z M210 194 l16 -10 v20 z M206 194 l-8 22 h6 z M214 194 l8 22 h-6 z" fill="#d0182f" />
        <circle cx="210" cy="194" r="4" fill="#b01226" />
      </g>
      {/* Karneval: Luftschlangen an der Markise */}
      <g class="e-karneval-only" fill="none" stroke-width="2.6" stroke-linecap="round">
        {[96, 150, 206, 262, 318].map((sx, i) => (
          <path
            key={sx}
            d={`M${sx} 190 c5 1.5 5 6 0 7 c-5 1 -5 6 0 7 c5 1 5 6 0 7 c-5 1 -5 5 0 6`}
            stroke={['#e3263b', '#1a62c2', '#e0a800', '#23883f', '#c84bd6'][i]}
          />
        ))}
      </g>
      <Bunting />
      <RamadanString />
      <EidString />
      <HalloweenString />
      <MartinString />
      <ChanukkaString />
      {/* Nikolaus: Stiefel auf der Fußmatte */}
      <g class="e-nikolaus-only" transform="translate(226 583) scale(.82)">
        <BootArt />
      </g>
    </svg>
  );
}

export function ShopFront({ variant, night = 0 }: { variant: string; night?: number }) {
  const awningStripes = 10;
  return (
    <svg class={'ent-front ' + variant} viewBox={VIEWBOX} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <defs>
        <radialGradient id="e-glow">
          <stop offset="0" stop-color="#ffe7a0" stop-opacity=".95" />
          <stop offset=".45" stop-color="#ffcf6a" stop-opacity=".45" />
          <stop offset="1" stop-color="#ffb84a" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="e-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f3d6a3" />
          <stop offset="1" stop-color="#ddb07a" />
        </linearGradient>
        <radialGradient id="e-inside-light" cx=".5" cy=".55" r=".7">
          <stop offset="0" stop-color="#fff6d8" stop-opacity=".55" />
          <stop offset="1" stop-color="#ffb84a" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="e-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff" stop-opacity=".22" />
          <stop offset=".5" stop-color="#fff" stop-opacity="0" />
          <stop offset="1" stop-color="#000" stop-opacity=".14" />
        </linearGradient>
        <pattern id="e-stones" width="56" height="28" patternUnits="userSpaceOnUse">
          <path d="M0 0.5 H56 M0 14.5 H56 M28 0 V14 M0 14 V28 M56 14 V28" class="e-stone-line" fill="none" />
        </pattern>
        <pattern id="e-cobble" width="30" height="16" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="13" height="6" rx="3" class="e-cobble" />
          <rect x="16" y="1" width="13" height="6" rx="3" class="e-cobble" />
          <rect x="-7" y="9" width="13" height="6" rx="3" class="e-cobble" />
          <rect x="8" y="9" width="13" height="6" rx="3" class="e-cobble" />
          <rect x="23" y="9" width="13" height="6" rx="3" class="e-cobble" />
        </pattern>
        <pattern id="e-tiles" width="18" height="13" x="-700" y="-26" patternUnits="userSpaceOnUse">
          <path d="M0 13 A9 9 0 0 1 18 13 M-9 6.5 A9 9 0 0 1 9 6.5 M9 6.5 A9 9 0 0 1 27 6.5" class="e-tile" />
        </pattern>
        <clipPath id="e-door-clip">
          <rect x="130" y="202" width="160" height="398" />
        </clipPath>
      </defs>

      {/* Dach, Wand und Pflaster reichen über den Bildrand */}
      <path d="M-700 0 L-690 -26 H1110 L1120 0 Z" class="e-roof" />
      <rect x="-700" y="-26" width="1820" height="26" fill="url(#e-tiles)" />
      <path d="M-700 -2 H1120" class="e-roof-line" />
      <rect x="332" y="-74" width="28" height="56" class="e-chimney" />
      <rect x="328" y="-80" width="36" height="9" class="e-chimney" />
      <rect x="-700" y="0" width="1820" height="600" class="e-wall" />
      <rect x="-700" y="0" width="1820" height="600" fill="url(#e-stones)" />
      <rect x="-700" y="0" width="1820" height="12" class="e-wall-shade" />
      <rect x="-700" y="572" width="1820" height="28" class="e-wall-shade" />
      <rect x="-700" y="600" width="1820" height="400" class="e-street" />
      <rect x="-700" y="600" width="1820" height="400" fill="url(#e-cobble)" />
      <rect x="-700" y="600" width="1820" height="5" fill="#000" opacity=".1" />
      <path class="e-snowy-only" d="M-700 604 H1120 V612 Q900 606 700 611 T300 609 T-100 611 T-700 608 Z" fill="#fff" opacity=".9" />

      <Neighbor x0={-700} x1={-170} cls="e-nb-a" upper={[-264, -404, -544]} lower={[-268, -548]} door={-416} />
      <Neighbor x0={590} x1={1120} cls="e-nb-b" upper={[628, 768, 908]} lower={[624, 904]} door={764} />
      <rect x="-178" y="0" width="16" height="600" class="e-pillar" />
      <rect x="582" y="0" width="16" height="600" class="e-pillar" />
      <rect x="-8" y="0" width="16" height="600" class="e-pillar" />
      <rect x="412" y="0" width="16" height="600" class="e-pillar" />
      <ShopWindow x={-132} flip />
      <ShopWindow x={448} />

      {/* Efeu in den oberen Ecken */}
      <g class="e-ivy">
        <path d="M-6 4 Q30 10 54 30 M2 6 Q14 60 4 150 M8 40 Q24 52 30 76" class="e-vine" />
        <path d="M426 4 Q392 12 366 28 M418 6 Q404 50 414 120 M412 40 Q396 52 392 70" class="e-vine" />
        {IVY.map(([lx, ly, r], i) => (
          <ellipse key={i} cx={lx} cy={ly} rx="8.5" ry="5" transform={`rotate(${r} ${lx} ${ly})`} class={i % 3 ? 'e-ivy-a' : 'e-ivy-b'} />
        ))}
      </g>

      {/* Holzschild */}
      <g class="e-sign-board">
        <path
          d="M60 54 Q60 40 75 40 H148 Q210 12 272 40 H345 Q360 40 360 54 V106 Q360 120 345 120 H75 Q60 120 60 106 Z"
          fill="url(#e-wood)"
          stroke="#8a5a2b"
          stroke-width="4"
        />
        <path
          d="M69 58 Q69 48 80 48 H150 Q210 22 270 48 H340 Q351 48 351 58 V103 Q351 112 341 112 H79 Q69 112 69 103 Z"
          fill="none"
          stroke="#8a5a2b"
          stroke-opacity=".35"
          stroke-width="1.5"
        />
        <path d="M78 66 H140 M282 62 H342 M84 98 H130 M300 96 H340" stroke="#8a5a2b" stroke-opacity=".14" stroke-width="1.5" />
        {/* gezeichnete Steine links und rechts */}
        {[86, 300].map((bx) => (
          <g key={bx} fill="none" stroke="#c81e2e" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
            <path d={`M${bx} 80 H${bx + 30} V96 H${bx} Z M${bx + 4} 80 V75 H${bx + 11} V80 M${bx + 18} 80 V75 H${bx + 25} V80`} />
            <path d={`M${bx + 2} 70 L${bx - 2} 65 M${bx + 15} 68 V62 M${bx + 28} 70 L${bx + 32} 65`} stroke-width="2" />
          </g>
        ))}
        <text x="211" y="81" class="e-sign-title e-sign-shadow">
          {t('Noppis')}
        </text>
        <text x="210" y="79" class="e-sign-title">
          {t('Noppis')}
        </text>
        <path d="M168 86 Q210 92 252 86" fill="none" stroke="#c81e2e" stroke-width="2.4" stroke-linecap="round" />
        <text x="210" y="107" class="e-sign-sub">
          {t('Spielzeugladen')}
        </text>
        <path
          class="e-snowy-only"
          fill="#fff"
          d="M62 46 Q62 36 76 37 H147 Q210 9 273 37 H344 Q358 36 358 46 Q350 43 344 46 Q336 41 326 45 H272 Q210 22 150 45 H95 Q86 41 78 46 Q70 42 62 46 Z"
        />
      </g>

      <WallLantern x={34} />
      <WallLantern x={386} flip />
      <ShopWindow x={10} />
      <ShopWindow x={306} flip />
      <WindowMenorah night={night} />
      {/* Chanukka: Dreidel auf der rechten Fensterbank */}
      <g class="e-chanukka-only">
        <rect x="324.5" y="493" width="3" height="6" rx="1" fill="#8a93a6" />
        <path d="M317 499 H335 V509 L326 518 L317 509 Z" fill="#1a62c2" stroke="#123f7f" stroke-width="1" stroke-linejoin="round" />
        <path d="M317 504 H335" stroke="#fff" stroke-width="1.4" opacity=".6" />
      </g>
      {/* Halloween: Kürbisse auf der rechten Fensterbank, Fledermäuse am Schild */}
      <g class="e-halloween-only">
        <Pumpkin cx={324} y={519} r={13} />
        <Pumpkin cx={347} y={519} r={8} />
        <Bat cx={30} cy={150} s={0.9} />
        <Bat cx={392} cy={176} s={0.75} />
      </g>

      {/* Tür: Rahmen und Blick in den Laden; die Flügel liegen als eigene Ebene darüber (DoorLeafSvg) */}
      <rect x="122" y="194" width="176" height="410" class="e-frame-fill" />
      <Inside />

      {/* Markise über der Tür */}
      <g class="e-awning">
        <rect x="86" y="120" width="248" height="7" rx="2" fill="#6b4a2e" />
        {Array.from({ length: awningStripes }, (_, i) => {
          const tx = 94 + (i * 232) / awningStripes;
          const tw = 232 / awningStripes;
          const bx = 80 + (i * 260) / awningStripes;
          const bw = 260 / awningStripes;
          return (
            <path
              key={i}
              class={i % 2 ? 'e-awning-b' : 'e-awning-a'}
              d={`M${tx} 126 H${tx + tw} L${bx + bw} 186 A${bw / 2} ${bw / 2} 0 0 1 ${bx} 186 Z`}
            />
          );
        })}
        <path d="M94 126 H326 L340 186 H80 Z" fill="url(#e-shade)" />
        <path
          class="e-snowy-only"
          fill="#fff"
          d="M90 127 Q100 120 112 125 Q130 118 150 124 Q175 117 200 124 Q228 117 254 124 Q280 118 300 124 Q318 119 330 127 L332 132 H88 Z"
        />
      </g>

      <BigBricks x={-120} y={640} />
      <BigBricks x={462} y={644} />

      {/* Halloween: ein Gespenst schaut über die Kreidetafel */}
      <g class="e-halloween-only">
        <GhostArt cx={53} cy={498} s={1.7} />
      </g>

      {/* Kreidetafel auf dem Pflaster */}
      <g class="e-chalk">
        <path d="M20 640 L40 516 M86 640 L66 516" stroke="#a8743f" stroke-width="5" stroke-linecap="round" />
        <rect x="16" y="522" width="74" height="96" rx="3" fill="#2f3a36" stroke="#a8743f" stroke-width="5" />
        <text x="53" y="546" class="e-chalk-text">
          {t('Willkommen')}
        </text>
        <text x="53" y="561" class="e-chalk-text">
          {t('bei Noppi!')}
        </text>
        <g class="e-chalk-brick" fill="none" stroke="#f1efe6" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M39 588 H67 V603 H39 Z M43 588 V583 H49 V588 M57 588 V583 H63 V588" />
          <path d="M34 580 L30 576 M53 578 V572 M72 580 L76 576" />
        </g>
        {/* Sommer: Eis mit Noppe statt Stein */}
        <g class="e-sommer-only" fill="none" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M45.5 594 L53 613 L60.5 594" stroke="#f1d9a8" />
          <path d="M48 599 L57.5 597.5 M50 605 L56 604" stroke="#f1d9a8" stroke-width="1.1" />
          <circle cx="53" cy="588" r="7" stroke="#f6b8cc" />
          <circle cx="53" cy="577" r="5.5" stroke="#bfe8d4" />
          <path d="M50.5 571.8 V569 H55.5 V571.8" stroke="#bfe8d4" />
        </g>
        <path class="e-snowy-only" fill="#fff" d="M14 524 Q24 516 34 521 Q46 514 58 520 Q72 514 92 524 Z" />
        {/* Halloween: Gespensterhände auf der Tafel */}
        <g class="e-halloween-only" fill="#fff" stroke="#c9ccd6" stroke-width=".8">
          <ellipse cx="41" cy="520" rx="4.2" ry="3" />
          <ellipse cx="65" cy="520" rx="4.2" ry="3" />
        </g>
      </g>

      {/* Blumenkübel links an der Tür und rechts außen */}
      <g>
        <Flowers cx={108} top={530} w={30} />
        <path d="M94 568 H122 L119 614 H97 Z" class="e-pot" />
        <rect x="92" y="565" width="32" height="6" rx="2" class="e-pot-rim" />
        <Flowers cx={384} top={508} w={48} />
        <path d="M360 556 H408 L402 616 H366 Z" class="e-pot" />
        <rect x="356" y="552" width="56" height="9" rx="3" class="e-pot-rim" />
        <path
          class="e-snowy-only"
          fill="#fff"
          d="M356 554 Q366 544 384 548 Q400 543 412 554 Z M92 567 Q100 559 108 563 Q116 558 124 567 Z"
        />
      </g>

      {/* Fußmatte mit Stein */}
      <path d="M156 606 H264 L276 632 H144 Z" fill="#c9a46a" />
      <path d="M156 606 H264 L276 632 H144 Z" fill="none" stroke="#a8834a" stroke-width="2" />
      <g fill="none" stroke="#b5303a" stroke-width="1.8" stroke-linejoin="round">
        <path d="M195 613 H225 L227 625 H193 Z M199 613 V609 H206 V613 M214 613 V609 H221 V613" />
      </g>

      {/* Ostern: Korb mit Eiern vor dem linken Kübel */}
      <g class="e-ostern-only">
        <path d="M108 630 Q124 608 140 630" fill="none" stroke="#a0703f" stroke-width="2.5" />
        <ellipse cx="116" cy="630" rx="5" ry="7" fill="#f6a5c0" />
        <ellipse cx="125" cy="628" rx="5" ry="7" fill="#ffe066" />
        <ellipse cx="133" cy="630" rx="5" ry="7" fill="#8fd3f4" />
        <path d="M106 630 H142 L138 646 H110 Z" fill="#b88350" />
        <path d="M108 636 H140 M109 641 H139" stroke="#8a5a2b" stroke-width="1" />
      </g>

      {/* Herbst: Laubhaufen mit Rechen vor dem linken Kübel, ein paar Blätter auf dem Pflaster */}
      <g class="e-herbst-only">
        <path d="M134 636 L106 574" stroke="#a8743f" stroke-width="3.5" stroke-linecap="round" />
        <path d="M100 578 L112 572" stroke="#7a5532" stroke-width="2.5" stroke-linecap="round" />
        <path d="M94 647 Q98 628 114 623 Q126 613 141 619 Q156 617 162 632 Q166 640 166 647 Z" fill="#b8582a" />
        {LEAF_PILE.map(([lx, ly, r, c], i) => (
          <ellipse key={i} cx={lx} cy={ly} rx="6.5" ry="3.6" transform={`rotate(${r} ${lx} ${ly})`} fill={c as string} />
        ))}
        {LEAF_STREET.map(([lx, ly, r, c], i) => (
          <ellipse key={i} cx={lx} cy={ly} rx="6" ry="3.3" transform={`rotate(${r} ${lx} ${ly})`} fill={c as string} opacity=".9" />
        ))}
      </g>
      <g class="e-halloween-only">
        <Pumpkin cx={176} y={650} r={11} />
      </g>
    </svg>
  );
}
