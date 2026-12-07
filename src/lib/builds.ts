// Bauvorschläge: Welche Bauideen (Fan-Modelle von Rebrickable) lassen sich aus den Steinen
// mehrerer Sets zusammen bauen – und welche Teile fehlen dafür?
import type { AltModel, PartLot, PartsList } from '../types';
import type { Store } from './db';
import { basePart } from './partnum';
import { RebrickableError, fetchAlternates, fetchMocParts } from './rebrickable';

import { t } from '../i18n';

/** Steine eines Teils in einer Farbe, die zum Bauen bereitliegen (inklusive Ersatzteile), mit Herkunft */
export interface PoolLot {
  lot: PartLot;
  qty: number;
  sets: { setId: string; qty: number }[];
}
export type Pool = Map<string, PoolLot>;

const lotKey = (part: string, colorId: number) => `${basePart(part)}|${colorId}`;

/** Alle Steine der gewählten Sets zusammenlegen. */
export function buildPool(lists: PartsList[]): { pool: Pool; total: number } {
  const pool: Pool = new Map();
  let total = 0;
  for (const list of lists) {
    for (const lot of list.lots) {
      const n = lot.qty + (lot.spare ?? 0);
      if (n <= 0) continue;
      const k = lotKey(lot.part, lot.colorId);
      let p = pool.get(k);
      if (!p) pool.set(k, (p = { lot, qty: 0, sets: [] }));
      p.qty += n;
      p.sets.push({ setId: list.setId, qty: n });
      total += n;
    }
  }
  return { pool, total };
}

export interface MissingLot extends PartLot {
  /** Fehlende Stückzahl */
  qty: number;
  /** Davon in einer anderen Farbe vorhanden */
  otherColor: number;
}

export interface BuildCheck {
  /** Teile des Modells (ohne Ersatzteile) */
  need: number;
  /** Davon passend vorhanden (Teil und Farbe) */
  have: number;
  /** Fehlende Teile (Stückzahl) */
  missingQty: number;
  /** Davon in einer anderen Farbe vorhanden */
  otherColor: number;
  /** Fehlende Posten, die größten zuerst */
  missing: MissingLot[];
  /** Woher die passenden Steine kommen, das größte Set zuerst */
  fromSets: { setId: string; qty: number }[];
}

/** Modell gegen die bereitliegenden Steine prüfen: erst Teil und Farbe genau, dann dasselbe Teil in anderer Farbe. */
export function checkBuild(moc: PartLot[], pool: Pool): BuildCheck {
  const left = new Map<string, { qty: number; sets: { setId: string; qty: number }[] }>();
  const stock = (k: string) => {
    let s = left.get(k);
    if (!s) {
      const p = pool.get(k);
      s = { qty: p?.qty ?? 0, sets: p ? p.sets.map((x) => ({ ...x })).sort((a, b) => b.qty - a.qty) : [] };
      left.set(k, s);
    }
    return s;
  };
  const used = new Map<string, number>();
  const missing: MissingLot[] = [];
  let need = 0;
  let have = 0;
  for (const lot of moc) {
    if (lot.qty <= 0) continue;
    need += lot.qty;
    const s = stock(lotKey(lot.part, lot.colorId));
    const take = Math.min(lot.qty, s.qty);
    s.qty -= take;
    have += take;
    // Herkunft: zuerst aus dem Set, das am meisten davon hat
    let rest = take;
    for (const src of s.sets) {
      if (!rest) break;
      const n = Math.min(rest, src.qty);
      if (!n) continue;
      src.qty -= n;
      rest -= n;
      used.set(src.setId, (used.get(src.setId) ?? 0) + n);
    }
    if (take < lot.qty) missing.push({ ...lot, qty: lot.qty - take, otherColor: 0 });
  }
  // Was übrig ist, je Teil über alle Farben – für „gibt es in anderer Farbe“
  const byPart = new Map<string, number>();
  for (const [k, p] of pool) {
    const rest = left.get(k)?.qty ?? p.qty;
    if (rest > 0) byPart.set(basePart(p.lot.part), (byPart.get(basePart(p.lot.part)) ?? 0) + rest);
  }
  let otherColor = 0;
  for (const m of missing) {
    const avail = byPart.get(basePart(m.part)) ?? 0;
    const n = Math.min(avail, m.qty);
    if (!n) continue;
    m.otherColor = n;
    byPart.set(basePart(m.part), avail - n);
    otherColor += n;
  }
  missing.sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
  return {
    need,
    have,
    missingQty: need - have,
    otherColor,
    missing,
    fromSets: [...used.entries()].map(([setId, qty]) => ({ setId, qty })).sort((a, b) => b.qty - a.qty),
  };
}

export interface Candidate extends AltModel {
  /** Sets, zu denen Rebrickable diese Bauidee vorschlägt */
  from: string[];
  /** Bauidee zu einem LEGO-Set, das du nicht hast (z. B. Classic-Kiste) – Setnummer */
  via?: string;
}

/** Bauideen-Sammlung zu einem fremden LEGO-Set */
export interface ExtraIdeas {
  setNum: string;
  alts: AltModel[];
}

/** Höchstens so viele fremde Bauideen prüfen (die Liste soll überschaubar bleiben) */
export const MAX_EXTRA = 150;

/** Bauideen der gewählten Sets; zu große Modelle (mehr als ein Viertel über den vorhandenen Steinen) fallen weg.
 *  Dazu auf Wunsch Ideen zu fremden LEGO-Sets – für Steine anderer Hersteller oder lose Steine. */
export function buildCandidates(lists: PartsList[], poolTotal: number, extra: ExtraIdeas[] = []): Candidate[] {
  const map = new Map<string, Candidate>();
  for (const list of lists) {
    for (const a of list.alternates ?? []) {
      let c = map.get(a.setNum);
      if (!c) map.set(a.setNum, (c = { ...a, from: [] }));
      if (!c.from.includes(list.setId)) c.from.push(list.setId);
    }
  }
  const fits = (c: AltModel) => c.pieces > 0 && c.pieces <= poolTotal * 1.25;
  const own = [...map.values()].filter(fits).sort((a, b) => b.from.length - a.from.length || b.pieces - a.pieces);
  const others = new Map<string, Candidate>();
  for (const g of extra) {
    for (const a of g.alts)
      if (!map.has(a.setNum) && !others.has(a.setNum) && fits(a)) others.set(a.setNum, { ...a, from: [], via: g.setNum });
  }
  // größere Modelle zuerst, aber nicht über den vorhandenen Steinen
  const rest = [...others.values()]
    .sort((a, b) => Number(a.pieces > poolTotal) - Number(b.pieces > poolTotal) || b.pieces - a.pieces)
    .slice(0, MAX_EXTRA);
  return [...own, ...rest];
}

/** Beliebte LEGO-Sets mit vielen Bauideen aus Grundsteinen (Classic-Kisten, Creator 3-in-1) */
export const IDEA_SETS: { setNum: string; name: string }[] = [
  { setNum: '10698-1', name: t('Classic Große Bausteine-Box') },
  { setNum: '10696-1', name: t('Classic Mittelgroße Bausteine-Box') },
  { setNum: '10717-1', name: t('Classic Extra großes Set mit Bausteinen') },
  { setNum: '11717-1', name: t('Classic Kreativ-Bauset mit Steinen und Platten') },
  { setNum: '10713-1', name: t('Classic Bausteine-Koffer') },
  { setNum: '11001-1', name: t('Classic Bausteine-Set') },
  { setNum: '31120-1', name: t('Creator Mittelalterliche Burg') },
  { setNum: '31109-1', name: t('Creator Piratenschiff') },
  { setNum: '31141-1', name: t('Creator Hauptstraße') },
  { setNum: '31139-1', name: t('Creator Gemütliches Haus') },
];
const EXTRA_KEY = 'extra-ideas';

export async function cachedExtraIdeas(store: Store): Promise<{ groups: ExtraIdeas[]; at: number } | undefined> {
  const v = (await store.kv.get(EXTRA_KEY))?.value as { groups: ExtraIdeas[]; at: number } | undefined;
  return v && Array.isArray(v.groups) && Date.now() - v.at < MAX_AGE_MS ? v : undefined;
}

/** Bauideen der beliebten Sets laden und auf dem Gerät merken (etwa eine Abfrage pro Sekunde). */
export async function loadExtraIdeas(
  store: Store,
  key: string,
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ExtraIdeas[]> {
  const groups: ExtraIdeas[] = [];
  for (let i = 0; i < IDEA_SETS.length; i++) {
    if (signal?.aborted) break;
    onProgress(i, IDEA_SETS.length);
    try {
      const alts = await fetchAlternates(IDEA_SETS[i].setNum, key);
      if (alts.length) groups.push({ setNum: IDEA_SETS[i].setNum, alts });
    } catch (e) {
      if (e instanceof RebrickableError && e.code === 'key') throw e;
    }
  }
  onProgress(IDEA_SETS.length, IDEA_SETS.length);
  if (groups.length && !signal?.aborted) await store.kv.put({ id: EXTRA_KEY, value: { groups, at: Date.now() } });
  return groups;
}

// --- Teilelisten der Bauideen (nur auf diesem Gerät gespeichert) ---

const CACHE_PREFIX = 'moc-parts|';
const MAX_AGE_MS = 180 * 24 * 3600_000;
interface CachedMoc {
  /** null: Rebrickable gibt die Teileliste nicht heraus */
  lots: PartLot[] | null;
  at: number;
}

/** Gespeicherte Teilelisten; fehlt eine Nummer in der Antwort, ist sie noch nicht geladen (oder veraltet). */
export async function cachedMocParts(store: Store, nums: string[]): Promise<Map<string, PartLot[] | null>> {
  const out = new Map<string, PartLot[] | null>();
  const now = Date.now();
  for (const n of nums) {
    const row = (await store.kv.get(CACHE_PREFIX + n))?.value as CachedMoc | undefined;
    if (row && now - row.at < MAX_AGE_MS) out.set(n, row.lots);
  }
  return out;
}

/** Teilelisten nacheinander laden (Rebrickable: etwa eine Abfrage pro Sekunde). */
export async function loadMocParts(
  store: Store,
  nums: string[],
  key: string,
  onProgress: (done: number, total: number, current?: string) => void,
  signal?: AbortSignal,
): Promise<{ loaded: number; unavailable: number; failed: number }> {
  let loaded = 0;
  let unavailable = 0;
  let failed = 0;
  for (let i = 0; i < nums.length; i++) {
    if (signal?.aborted) break;
    onProgress(i, nums.length, nums[i]);
    try {
      const lots = await fetchMocParts(nums[i], key);
      // Nur, was die Prüfung braucht (hält den Speicher klein)
      const slim = lots?.map(({ part, name, colorId, color, rgb, trans, qty, img }) => ({
        part,
        name,
        colorId,
        color,
        rgb,
        trans,
        qty,
        img,
      }));
      await store.kv.put({ id: CACHE_PREFIX + nums[i], value: { lots: slim ?? null, at: Date.now() } satisfies CachedMoc });
      if (lots) loaded++;
      else unavailable++;
    } catch (e) {
      if (e instanceof RebrickableError && e.code === 'key') throw e;
      failed++;
    }
  }
  onProgress(nums.length, nums.length);
  return { loaded, unavailable, failed };
}

// --- Fehlliste weitergeben ---

/** Fehlliste als Text („3× Stein 2 x 4 – Rot (3001)“). */
export function missingText(title: string, missing: MissingLot[], colorName: (en: string) => string = (c) => c): string {
  const lines = missing.map((m) => `${m.qty}× ${m.name} – ${colorName(m.color)} (${m.part})`);
  return [t('Fehlende Teile für „{0}“:', [title]), ...lines].join('\n');
}

/** Fehlliste als CSV zum Import bei Rebrickable (Teilenummer, Rebrickable-Farbnummer, Anzahl). */
export function missingCsv(missing: MissingLot[]): string {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return ['Part,Color,Quantity', ...missing.map((m) => `${cell(m.part)},${m.colorId},${m.qty}`)].join('\n') + '\n';
}
