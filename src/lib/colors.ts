// Farbtabelle von Rebrickable (öffentlicher Download, nach Häufigkeit sortiert) und
// Zuordnung von BrickLink-Farbnamen, wie sie die Bilderkennung liefert.
import data from '../data/rb-colors.json';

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
