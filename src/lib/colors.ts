// Farbtabelle von Rebrickable (öffentlicher Download, nach Häufigkeit sortiert) und
// Zuordnung von BrickLink-Farbnamen, wie sie die Bilderkennung liefert.
import data from '../data/rb-colors.json';
import { LANG } from '../i18n';

export interface RbColor {
  id: number;
  name: string;
  /** Hex ohne # */
  rgb: string;
  trans: boolean;
}

let list: RbColor[] | null = null;
let byName: Map<string, RbColor> | null = null;

const fold = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Alle Farben, die häufigsten zuerst. */
export function rbColors(): RbColor[] {
  list ??= (data as [number, string, string, number][]).map(([id, name, rgb, t]) => ({ id, name, rgb, trans: !!t }));
  return list;
}

export function colorById(id: number): RbColor | undefined {
  return rbColors().find((c) => c.id === id);
}

// BrickLink-Namen, die bei Rebrickable anders heißen
const ALIAS: Record<string, string> = {
  satinwhite: 'White',
  lemon: 'Vibrant Yellow',
  lilac: 'Lavender',
  clikitslavender: 'Lavender',
  pastelgreen: 'Light Green',
  springyellowishgreen: 'Yellowish Green',
  warmgold: 'Pearl Gold',
  neonyellow: 'Vibrant Yellow',
  lightbluishviolet: 'Light Violet',
  brightreddishlilac: 'Medium Lavender',
};

/** Rebrickable-Farbe zu einem BrickLink-Farbnamen (z. B. „Dark Tan“, „Satin Trans-Clear“). */
export function colorByName(name: string): RbColor | undefined {
  if (!byName) {
    byName = new Map();
    for (const c of rbColors()) if (!byName.has(fold(c.name))) byName.set(fold(c.name), c);
  }
  const f = fold(name);
  const hit = byName.get(f);
  if (hit) return hit;
  // „Satin Trans-…“ heißt bei Rebrickable „Opal Trans-…“
  if (f.startsWith('satintrans')) return byName.get('opal' + f.slice(5)) ?? byName.get(f.slice(5));
  const alias = ALIAS[f];
  return alias ? byName.get(fold(alias)) : undefined;
}

// --- Deutsche Namen und Suche ---------------------------------------------------

/** Deutsche Namen der häufigen Farben (sonst bleibt der englische Name). */
const COLOR_DE: Record<string, string> = {
  Black: 'Schwarz',
  White: 'Weiß',
  Red: 'Rot',
  Blue: 'Blau',
  Yellow: 'Gelb',
  Green: 'Grün',
  'Bright Green': 'Hellgrün',
  'Dark Green': 'Dunkelgrün',
  'Light Bluish Gray': 'Hellgrau',
  'Dark Bluish Gray': 'Dunkelgrau',
  'Light Gray': 'Hellgrau (alt)',
  'Dark Gray': 'Dunkelgrau (alt)',
  Tan: 'Beige',
  'Dark Tan': 'Dunkelbeige',
  'Reddish Brown': 'Rotbraun',
  Brown: 'Braun',
  'Dark Brown': 'Dunkelbraun',
  Orange: 'Orange',
  'Dark Orange': 'Dunkelorange',
  'Dark Red': 'Dunkelrot',
  'Dark Blue': 'Dunkelblau',
  'Medium Blue': 'Mittelblau',
  'Dark Azure': 'Azurblau',
  'Medium Azure': 'Hellazur',
  Lime: 'Limette',
  'Olive Green': 'Olivgrün',
  'Sand Green': 'Sandgrün',
  'Sand Blue': 'Sandblau',
  Pink: 'Rosa',
  'Bright Pink': 'Pink',
  'Dark Pink': 'Dunkelpink',
  Magenta: 'Magenta',
  'Medium Lavender': 'Lavendel',
  Lavender: 'Hell-Lavendel',
  'Dark Purple': 'Dunkellila',
  'Bright Light Orange': 'Hellorange',
  'Bright Light Yellow': 'Hellgelb',
  'Pearl Gold': 'Perlgold',
  'Flat Silver': 'Silber',
  'Metallic Silver': 'Metallsilber',
  'Medium Nougat': 'Nougat',
  Nougat: 'Hell-Nougat',
  'Light Nougat': 'Hautfarbe',
  'Trans-Clear': 'Transparent',
  'Trans-Black': 'Transparent Schwarz',
  'Trans-Red': 'Transparent Rot',
  'Trans-Light Blue': 'Transparent Hellblau',
  'Trans-Dark Blue': 'Transparent Blau',
  'Trans-Yellow': 'Transparent Gelb',
  'Trans-Orange': 'Transparent Orange',
  'Trans-Green': 'Transparent Grün',
  'Trans-Neon Green': 'Transparent Neongrün',
  'Trans-Brown': 'Transparent Braun',
  'Trans-Medium Blue': 'Transparent Mittelblau',
  'Trans-Dark Pink': 'Transparent Pink',
  'Trans-Purple': 'Transparent Lila',
  'Light Aqua': 'Hell-Aqua',
  Coral: 'Koralle',
  'Dark Turquoise': 'Dunkeltürkis',
  'Medium Green': 'Mittelgrün',
  'Light Yellow': 'Hellgelb (alt)',
  'Yellowish Green': 'Gelbgrün',
  'Dark Nougat': 'Dunkel-Nougat',
  'Pearl Dark Gray': 'Perl-Dunkelgrau',
  'Very Light Bluish Gray': 'Sehr Hellgrau',
  'Royal Blue': 'Königsblau',
  'Glow In Dark White': 'Leuchtweiß',
  Aqua: 'Aqua',
  'Bright Light Blue': 'Hellblau',
  'Glow in Dark White': 'Leuchtweiß',
  'Medium Orange': 'Mittelorange',
  'Reddish Orange': 'Rotorange',
  'Earth Orange': 'Erdorange',
  'Metallic Gold': 'Metallgold',
  'Vibrant Yellow': 'Leuchtgelb',
  Purple: 'Lila',
  'Medium Dark Pink': 'Mittelpink',
  'Sand Red': 'Sandrot',
  'Warm Tan': 'Warmbeige',
  'Blue Violet': 'Blauviolett',
  'Pastel Blue': 'Pastellblau',
  'Milky White': 'Milchweiß',
  'Very Light Gray': 'Sehr Hellgrau (alt)',
  'Pearl Light Gray': 'Perl-Hellgrau',
  'Chrome Gold': 'Chromgold',
  'Chrome Silver': 'Chromsilber',
  'Trans-Bright Green': 'Transparent Hellgrün',
  'Trans-Pink': 'Transparent Rosa',
  'Trans-Very Lt Blue': 'Transparent Eisblau',
  'Trans-Medium Purple': 'Transparent Mittellila',
  'Trans-Neon Orange': 'Transparent Neonorange',
  'Trans-Neon Yellow': 'Transparent Neongelb',
  'Medium Brown': 'Mittelbraun',
};
/** Farbname in der Sprache der App (Rebrickable liefert englische Namen) */
export const colorName = (en: string) => (LANG === 'de' ? (COLOR_DE[en] ?? en) : en);

/** Für die Suche: klein, ohne Akzente („grün“ = „grun“), ß = ss. */
export const foldSearch = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Farben, auf die alle Suchwörter passen (deutscher oder englischer Name); Treffer am Wortanfang zuerst. */
export function searchColors(query: string, colors: RbColor[] = rbColors()): RbColor[] {
  const words = foldSearch(query).split(' ').filter(Boolean);
  if (!words.length) return colors;
  const flat = (c: RbColor) => foldSearch(colorName(c.name)).replace(/ /g, '');
  const hits = colors.filter((c) => {
    const hay = flat(c) + foldSearch(c.name).replace(/ /g, '');
    return words.every((w) => hay.includes(w));
  });
  const q = words.join('');
  return [...hits.filter((c) => flat(c).startsWith(q)), ...hits.filter((c) => !flat(c).startsWith(q))];
}

// --- Farbabstand ---------------------------------------------------------------

export type Lab = [number, number, number];

const labCache = new Map<string, Lab>();

/** Hex (ohne #) → CIELAB (D65). */
export function hexToLab(hex: string): Lab {
  const hit = labCache.get(hex);
  if (hit) return hit;
  const lin = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const r = lin(0),
    g = lin(2),
    b = lin(4);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 / 116) * t + 16 / 116);
  const fx = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const fy = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const fz = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  const lab: Lab = [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  labCache.set(hex, lab);
  return lab;
}

/** Farbabstand nach CIEDE2000; kL > 1 gewichtet Helligkeitsunterschiede schwächer. */
export function deltaE(a: Lab, b: Lab, kL = 1): number {
  const [L1, a1, b1] = a,
    [L2, a2, b2] = b;
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1),
    C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G),
    a2p = a2 * (1 + G);
  const C1p = Math.hypot(a1p, b1),
    C2p = Math.hypot(a2p, b2);
  const hue = (x: number, y: number) => (x === 0 && y === 0 ? 0 : (Math.atan2(y, x) / rad + 360) % 360);
  const h1 = hue(a1p, b1),
    h2 = hue(a2p, b2);
  const dL = L2 - L1,
    dC = C2p - C1p;
  let dh = 0;
  if (C1p * C2p !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh / 2) * rad);
  const Lm = (L1 + L2) / 2,
    Cmp = (C1p + C2p) / 2;
  let hm = h1 + h2;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1 - h2) > 180) hm += h1 + h2 < 360 ? 360 : -360;
    hm /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hm - 30) * rad) +
    0.24 * Math.cos(2 * hm * rad) +
    0.32 * Math.cos((3 * hm + 6) * rad) -
    0.2 * Math.cos((4 * hm - 63) * rad);
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const SC = 1 + 0.045 * Cmp,
    SH = 1 + 0.015 * Cmp * T;
  const RT = -2 * Math.sqrt(Cmp ** 7 / (Cmp ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / (kL * SL)) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

const GLASS = hexToLab('C8C8C8');

/**
 * Wie weit liegt eine Farbe von der gemessenen Farbe einer Zeichnung entfernt? Helligkeit zählt
 * nur halb (Schattierung, ausgeblendeter Hintergrund – weiße Teile wirken grau); durchsichtige
 * Farben erscheinen in der Zeichnung blasser und werden auch mit einer aufgehellten Variante verglichen.
 */
export function drawingDistance(measured: string, c: RbColor): number {
  const m = hexToLab(measured);
  const lab = hexToLab(c.rgb);
  // helles Grau gemessen: Weiß, Hellgrau und Durchsichtig sehen in der Zeichnung gleich aus – Helligkeit zählt dann kaum
  const kL = m[0] > 60 && Math.hypot(m[1], m[2]) < 6 && Math.hypot(lab[1], lab[2]) < 10 ? 4 : 2;
  let d = deltaE(m, lab, kL);
  if (c.trans) {
    const mix: Lab = [(lab[0] + GLASS[0]) / 2, (lab[1] + GLASS[1]) / 2, (lab[2] + GLASS[2]) / 2];
    d = Math.min(d, deltaE(m, mix, kL));
  }
  return d;
}
