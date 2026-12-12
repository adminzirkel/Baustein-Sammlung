// Stickerheft: Abzeichen für Sets, Steine, Hersteller, Bauen, Ordnung, Wünsche, besondere Tage und ein paar geheime.
// Fast alles wird aus der Sammlung berechnet (zählt also sofort mit). Was sich nicht aus den Daten ablesen lässt
// (Besuch an Festtagen, Bautage, erfüllte Wünsche, kleine Geheimnisse), zählt die App ab jetzt auf diesem Gerät mit.
// Keine Serien, die man verlieren kann, keine Uhrzeit-Sticker: Kinder sollen sich nicht unter Druck gesetzt fühlen.
import type { FeastId } from './feasts';
import { isOwned, type BrickSet, type Instruction, type PartsList } from '../types';
import { nf } from './util';
import { t } from '../i18n';

export type StickerGroup = 'sets' | 'steine' | 'hersteller' | 'gross' | 'bauen' | 'ordnung' | 'wuensche' | 'tage' | 'geheim';
export const GROUPS: StickerGroup[] = ['sets', 'steine', 'hersteller', 'gross', 'bauen', 'ordnung', 'wuensche', 'tage', 'geheim'];

/** Bilder auf den Stickern (gezeichnet in StickerGlyph) */
export type Glyph =
  | 'brick'
  | 'shelf'
  | 'stack'
  | 'bucket'
  | 'mountain'
  | 'compass'
  | 'tower'
  | 'wrench'
  | 'clock'
  | 'calendar'
  | 'box'
  | 'camera'
  | 'magnifier'
  | 'pages'
  | 'shield'
  | 'heart'
  | 'gift'
  | 'star'
  | 'tree'
  | 'boot'
  | 'firework'
  | 'mask'
  | 'egg'
  | 'pumpkin'
  | 'lantern'
  | 'candles'
  | 'moon'
  | 'sweets'
  | 'lights'
  | 'cake'
  | 'sign'
  | 'confetti'
  | 'night'
  | 'icecream'
  | 'leaf'
  | 'ghost';

/** Alles, woraus die Sticker berechnet werden */
export interface StickerFacts {
  owned: number;
  pieces: number;
  brands: number;
  biggest: number;
  /** fertig gebaute Sets (Bau-Tagebuch) und davon mit Anleitung in der App */
  builtSets: number;
  builtWithGuide: number;
  buildHours: number;
  buildDays: number;
  located: number;
  diaryPhotos: number;
  missingSets: number;
  pdfParts: number;
  backups: number;
  wishes: number;
  wishesFulfilled: number;
  displayed: number;
  /** Zähler und Merker auf diesem Gerät, z. B. fest:advent, schild, raketen */
  events: Record<string, number>;
  /** gewählte Feste: Sticker nicht gefeierter Feste stehen nicht im Heft */
  chosen: FeastId[];
}

export interface StickerDef {
  id: string;
  group: StickerGroup;
  glyph: Glyph;
  /** 1 Bronze, 2 Silber, 3 Gold, 0 ohne Rang */
  tier: 0 | 1 | 2 | 3;
  target: number;
  value: (f: StickerFacts) => number;
  /** gehört zu einem Fest, das man abwählen kann */
  feast?: FeastId;
  secret?: boolean;
}

const ev = (name: string) => (f: StickerFacts) => f.events[name] ?? 0;

function series(
  group: StickerGroup,
  glyph: Glyph,
  key: string,
  value: (f: StickerFacts) => number,
  targets: number[],
  tiers: (0 | 1 | 2 | 3)[],
): StickerDef[] {
  return targets.map((target, i) => ({ id: `${key}-${target}`, group, glyph, tier: tiers[i], target, value }));
}

export const STICKERS: StickerDef[] = [
  ...series('sets', 'brick', 'sets', (f) => f.owned, [1, 5, 10, 25, 50, 100], [1, 1, 2, 2, 3, 3]),
  ...series('steine', 'bucket', 'steine', (f) => f.pieces, [1000, 5000, 10000, 25000, 50000, 100000], [1, 1, 2, 2, 3, 3]),
  ...series('hersteller', 'compass', 'hersteller', (f) => f.brands, [2, 3, 5, 8], [1, 2, 2, 3]),
  // „mehr als 1.000 Teile“: ein Set mit genau 1.000 Teilen zählt noch nicht
  ...series('gross', 'tower', 'gross', (f) => Math.max(0, f.biggest - 1), [1000, 2000, 4000], [1, 2, 3]),
  { id: 'bau-erster', group: 'bauen', glyph: 'wrench', tier: 0, target: 1, value: (f) => f.builtWithGuide },
  ...series('bauen', 'box', 'gebaut', (f) => f.builtSets, [5, 10, 25], [1, 2, 3]),
  ...series('bauen', 'clock', 'bauzeit', (f) => f.buildHours, [10, 50, 100], [1, 2, 3]),
  ...series('bauen', 'calendar', 'bautage', (f) => f.buildDays, [7, 30], [1, 3]),
  { id: 'ordnung', group: 'ordnung', glyph: 'shelf', tier: 0, target: 10, value: (f) => f.located },
  { id: 'fotograf', group: 'ordnung', glyph: 'camera', tier: 0, target: 10, value: (f) => f.diaryPhotos },
  { id: 'detektiv', group: 'ordnung', glyph: 'magnifier', tier: 0, target: 1, value: (f) => f.missingSets },
  { id: 'teileleser', group: 'ordnung', glyph: 'pages', tier: 0, target: 1, value: (f) => f.pdfParts },
  { id: 'sicherung', group: 'ordnung', glyph: 'shield', tier: 0, target: 1, value: (f) => f.backups },
  { id: 'wunschzettel', group: 'wuensche', glyph: 'heart', tier: 0, target: 1, value: (f) => f.wishes + f.wishesFulfilled },
  ...series('wuensche', 'gift', 'erfuellt', (f) => f.wishesFulfilled, [1, 5, 10], [1, 2, 3]),
  { id: 'vitrine', group: 'wuensche', glyph: 'star', tier: 0, target: 5, value: (f) => f.displayed },
  { id: 'tag-advent', group: 'tage', glyph: 'tree', tier: 0, target: 1, value: ev('fest:advent'), feast: 'advent' },
  { id: 'tag-heiligabend', group: 'tage', glyph: 'star', tier: 0, target: 1, value: ev('fest:heiligabend'), feast: 'advent' },
  { id: 'tag-nikolaus', group: 'tage', glyph: 'boot', tier: 0, target: 1, value: ev('stiefel'), feast: 'nikolaus' },
  { id: 'tag-silvester', group: 'tage', glyph: 'firework', tier: 0, target: 1, value: ev('fest:silvester'), feast: 'silvester' },
  { id: 'tag-karneval', group: 'tage', glyph: 'mask', tier: 0, target: 1, value: ev('fest:karneval'), feast: 'karneval' },
  { id: 'tag-ostern', group: 'tage', glyph: 'egg', tier: 0, target: 1, value: ev('fest:ostern'), feast: 'ostern' },
  { id: 'tag-halloween', group: 'tage', glyph: 'pumpkin', tier: 0, target: 1, value: ev('fest:halloween'), feast: 'halloween' },
  { id: 'tag-martin', group: 'tage', glyph: 'lantern', tier: 0, target: 1, value: ev('fest:martin'), feast: 'martin' },
  { id: 'tag-chanukka', group: 'tage', glyph: 'candles', tier: 0, target: 1, value: ev('fest:chanukka'), feast: 'chanukka' },
  { id: 'tag-ramadan', group: 'tage', glyph: 'moon', tier: 0, target: 1, value: ev('fest:ramadan'), feast: 'ramadan' },
  { id: 'tag-zuckerfest', group: 'tage', glyph: 'sweets', tier: 0, target: 1, value: ev('fest:zuckerfest'), feast: 'zuckerfest' },
  { id: 'tag-opferfest', group: 'tage', glyph: 'lights', tier: 0, target: 1, value: ev('fest:opferfest'), feast: 'opferfest' },
  { id: 'tag-sammlung', group: 'tage', glyph: 'cake', tier: 0, target: 1, value: ev('fest:sammlung'), feast: 'geburtstag' },
  { id: 'tag-geburtstag', group: 'tage', glyph: 'gift', tier: 0, target: 1, value: ev('fest:geburtstag'), feast: 'geburtstag' },
  { id: 'geheim-advent', group: 'geheim', glyph: 'calendar', tier: 3, target: 24, value: ev('advent-geschafft'), secret: true },
  { id: 'geheim-eier', group: 'geheim', glyph: 'egg', tier: 3, target: 1, value: ev('eier-alle'), secret: true, feast: 'ostern' },
  { id: 'geheim-schild', group: 'geheim', glyph: 'sign', tier: 2, target: 10, value: ev('schild'), secret: true },
  { id: 'geheim-nacht', group: 'geheim', glyph: 'night', tier: 2, target: 1, value: ev('nacht'), secret: true },
  { id: 'geheim-raketen', group: 'geheim', glyph: 'firework', tier: 2, target: 10, value: ev('raketen'), secret: true },
  { id: 'geheim-kerzen', group: 'geheim', glyph: 'cake', tier: 2, target: 1, value: ev('kerzen'), secret: true },
  {
    id: 'geheim-konfetti',
    group: 'geheim',
    glyph: 'confetti',
    tier: 2,
    target: 11,
    value: ev('konfetti'),
    secret: true,
    feast: 'karneval',
  },
  {
    id: 'geheim-ramadan',
    group: 'geheim',
    glyph: 'lantern',
    tier: 3,
    target: 30,
    value: ev('ramadan-geschafft'),
    secret: true,
    feast: 'ramadan',
  },
  { id: 'geheim-eis', group: 'geheim', glyph: 'icecream', tier: 2, target: 10, value: ev('eis'), secret: true, feast: 'jahreszeiten' },
  { id: 'geheim-laub', group: 'geheim', glyph: 'leaf', tier: 2, target: 10, value: ev('laub'), secret: true, feast: 'jahreszeiten' },
  { id: 'geheim-gespenst', group: 'geheim', glyph: 'ghost', tier: 2, target: 1, value: ev('buh'), secret: true, feast: 'halloween' },
  {
    id: 'geheim-leuchter',
    group: 'geheim',
    glyph: 'candles',
    tier: 3,
    target: 8,
    value: ev('leuchter'),
    secret: true,
    feast: 'chanukka',
  },
];

export const stickerById = new Map(STICKERS.map((s) => [s.id, s]));

const fmt = (n: number) => nf.format(n);

export function stickerTitle(id: string): string {
  switch (id) {
    case 'sets-1':
      return t('Grundstein');
    case 'sets-5':
      return t('Erstes Regal');
    case 'sets-10':
      return t('Volles Regal');
    case 'sets-25':
      return t('Sammlerzimmer');
    case 'sets-50':
      return t('Eigener Laden');
    case 'sets-100':
      return t('Steinmuseum');
    case 'steine-1000':
      return t('Eimer voll');
    case 'steine-5000':
      return t('Kiste voll');
    case 'steine-10000':
      return t('Steinreich');
    case 'steine-25000':
      return t('Steinlawine');
    case 'steine-50000':
      return t('Steinbruch');
    case 'steine-100000':
      return t('Steingebirge');
    case 'hersteller-2':
      return t('Neugierig');
    case 'hersteller-3':
      return t('Entdecker');
    case 'hersteller-5':
      return t('Weltenbummler');
    case 'hersteller-8':
      return t('Kenner');
    case 'gross-1000':
      return t('Brocken');
    case 'gross-2000':
      return t('Riese');
    case 'gross-4000':
      return t('Gigant');
    case 'bau-erster':
      return t('Erster Bau');
    case 'gebaut-5':
      return t('Baumeister');
    case 'gebaut-10':
      return t('Bauprofi');
    case 'gebaut-25':
      return t('Baulöwe');
    case 'bauzeit-10':
      return t('Ausdauer');
    case 'bauzeit-50':
      return t('Dauerbaustelle');
    case 'bauzeit-100':
      return t('Hundert Stunden');
    case 'bautage-7':
      return t('Bauwoche');
    case 'bautage-30':
      return t('Baumonat');
    case 'ordnung':
      return t('Ordnung muss sein');
    case 'fotograf':
      return t('Fotograf');
    case 'detektiv':
      return t('Detektiv');
    case 'teileleser':
      return t('Teile-Leser');
    case 'sicherung':
      return t('Sicher ist sicher');
    case 'wunschzettel':
      return t('Wunschzettel');
    case 'erfuellt-1':
      return t('Wunsch erfüllt');
    case 'erfuellt-5':
      return t('Glückspilz');
    case 'erfuellt-10':
      return t('Wunschkonzert');
    case 'vitrine':
      return t('Vitrine');
    case 'tag-advent':
      return t('Adventszeit');
    case 'tag-heiligabend':
      return t('Heiligabend im Laden');
    case 'tag-nikolaus':
      return t('Nikolausbesuch');
    case 'tag-silvester':
      return t('Prost Neujahr');
    case 'tag-karneval':
      return t('Helau und Alaaf');
    case 'tag-ostern':
      return t('Osterspaziergang');
    case 'tag-halloween':
      return t('Süßes oder Saures');
    case 'tag-martin':
      return t('Laternenkind');
    case 'tag-chanukka':
      return t('Lichterfest');
    case 'tag-ramadan':
      return t('Ramadan-Laterne');
    case 'tag-zuckerfest':
      return t('Süßes Fest');
    case 'tag-opferfest':
      return t('Festtagslichter');
    case 'tag-sammlung':
      return t('Sammlungs-Geburtstag');
    case 'tag-geburtstag':
      return t('Geburtstagskind');
    case 'geheim-advent':
      return t('Alle 24 Türchen');
    case 'geheim-eier':
      return t('Eierfinder');
    case 'geheim-schild':
      return t('Schildschubser');
    case 'geheim-nacht':
      return t('Nachtschwärmer');
    case 'geheim-raketen':
      return t('Feuerwerker');
    case 'geheim-kerzen':
      return t('Pustefix');
    case 'geheim-konfetti':
      return t('Konfettiregen');
    case 'geheim-ramadan':
      return t('Alle 30 Laternen');
    case 'geheim-eis':
      return t('Eisdielen-Stammgast');
    case 'geheim-laub':
      return t('Laubhüpfer');
    case 'geheim-gespenst':
      return t('Gespensterfreund');
    case 'geheim-leuchter':
      return t('Acht Lichter');
    default:
      return id;
  }
}

/** Wofür es den Sticker gibt */
export function stickerHow(d: StickerDef): string {
  const n = fmt(d.target);
  switch (d.id.replace(/-\d+$/, '')) {
    case 'sets':
      return d.target === 1 ? t('Das erste Set in der Sammlung') : t('{0} Sets in der Sammlung', [n]);
    case 'steine':
      return t('{0} Steine in der Sammlung', [n]);
    case 'hersteller':
      return t('Sets von {0} Herstellern', [n]);
    case 'gross':
      return t('Ein Set mit mehr als {0} Teilen', [n]);
    case 'bau-erster':
      return t('Ein Set mit der Anleitung in der App fertig gebaut');
    case 'gebaut':
      return t('{0} Sets fertig gebaut', [n]);
    case 'bauzeit':
      return t('{0} Stunden Bauzeit mit der Anleitung', [n]);
    case 'bautage':
      return t('An {0} verschiedenen Tagen gebaut', [n]);
    case 'ordnung':
      return t('Bei 10 Sets steht, wo sie aufbewahrt sind');
    case 'fotograf':
      return t('10 Fotos im Bau-Tagebuch');
    case 'detektiv':
      return t('Das erste fehlende Teil notiert');
    case 'teileleser':
      return t('Die erste Teileliste aus einer PDF gelesen');
    case 'sicherung':
      return t('Die erste Sicherung gespeichert');
    case 'wunschzettel':
      return t('Der erste Wunsch auf dem Wunschzettel');
    case 'erfuellt':
      return d.target === 1 ? t('Ein Wunsch ist in Erfüllung gegangen') : t('{0} Wünsche sind in Erfüllung gegangen', [n]);
    case 'vitrine':
      return t('5 Sets ausgestellt');
    case 'tag-advent':
      return t('Im Advent im Laden vorbeigeschaut');
    case 'tag-heiligabend':
      return t('Am 24. Dezember im Laden vorbeigeschaut');
    case 'tag-nikolaus':
      return t('Am Nikolaustag den Stiefel vor Noppis Laden angetippt');
    case 'tag-silvester':
      return t('An Silvester oder Neujahr im Laden vorbeigeschaut');
    case 'tag-karneval':
      return t('Im Karneval im Laden vorbeigeschaut');
    case 'tag-ostern':
      return t('An Ostern im Laden vorbeigeschaut');
    case 'tag-halloween':
      return t('An Halloween im Laden vorbeigeschaut');
    case 'tag-martin':
      return t('An St. Martin im Laden vorbeigeschaut');
    case 'tag-chanukka':
      return t('An Chanukka im Laden vorbeigeschaut');
    case 'tag-ramadan':
      return t('Im Ramadan im Laden vorbeigeschaut');
    case 'tag-zuckerfest':
      return t('Am Zuckerfest im Laden vorbeigeschaut');
    case 'tag-opferfest':
      return t('Am Opferfest im Laden vorbeigeschaut');
    case 'tag-sammlung':
      return t('Am Jahrestag des ersten Sets im Laden vorbeigeschaut');
    case 'tag-geburtstag':
      return t('Am eigenen Geburtstag im Laden vorbeigeschaut');
    case 'geheim-advent':
      return t('Alle 24 Aufgaben im Adventskalender geschafft');
    case 'geheim-eier':
      return t('Alle Ostereier gefunden');
    case 'geheim-schild':
      return t('Das Ladenschild zehnmal angeschubst');
    case 'geheim-nacht':
      return t('Den Laden bei Nacht besucht');
    case 'geheim-raketen':
      return t('10 Raketen an Silvester gestartet');
    case 'geheim-kerzen':
      return t('Die Kerzen auf der Geburtstagstorte ausgepustet');
    case 'geheim-konfetti':
      return t('Im Karneval 11-mal Konfetti geworfen');
    case 'geheim-ramadan':
      return t('Alle 30 Aufgaben im Ramadan-Kalender geschafft');
    case 'geheim-eis':
      return t('10 Eis in Noppis Eisdiele bestellt');
    case 'geheim-laub':
      return t('10-mal in den Laubhaufen gesprungen');
    case 'geheim-gespenst':
      return t('An Halloween dem kleinen Gespenst begegnet');
    case 'geheim-leuchter':
      return t('Am achten Chanukka-Abend alle Kerzen angezündet');
    default:
      return '';
  }
}

// --- Fakten aus der Sammlung ---

export function collectFacts(
  sets: BrickSet[],
  instructions: Pick<Instruction, 'setId' | 'buildMs'>[],
  parts: Pick<PartsList, 'setId' | 'source'>[],
  local: { backups: number; events: Record<string, number>; days: number; chosen: FeastId[] },
): StickerFacts {
  const owned = sets.filter(isOwned);
  const withGuide = new Set(instructions.map((i) => i.setId));
  const ms = instructions.filter((i) => owned.some((s) => s.id === i.setId)).reduce((n, i) => n + (i.buildMs ?? 0), 0);
  return {
    owned: owned.length,
    pieces: owned.reduce((n, s) => n + (s.pieces ?? 0), 0),
    brands: new Set(owned.map((s) => s.manufacturerId)).size,
    biggest: owned.reduce((m, s) => Math.max(m, s.pieces ?? 0), 0),
    builtSets: owned.filter((s) => !!s.builtAt).length,
    builtWithGuide: owned.filter((s) => !!s.builtAt && withGuide.has(s.id)).length,
    buildHours: Math.floor(ms / 3_600_000),
    buildDays: local.days,
    located: owned.filter((s) => !!s.location?.trim()).length,
    diaryPhotos: owned.reduce((n, s) => n + (s.photos?.length ?? 0), 0),
    missingSets: owned.filter((s) => (s.missing?.length ?? 0) > 0).length,
    pdfParts: parts.filter((p) => p.source === 'anleitung').length,
    backups: local.backups,
    wishes: sets.length - owned.length,
    wishesFulfilled: local.events['wunsch-erfuellt'] ?? 0,
    displayed: owned.filter((s) => s.status === 'ausgestellt').length,
    events: local.events,
    chosen: local.chosen,
  };
}

/** Fortschritt eines Stickers: wie viel schon da ist (höchstens das Ziel) */
export function progress(d: StickerDef, f: StickerFacts): { have: number; need: number; earned: boolean } {
  const v = d.value(f);
  return { have: Math.min(v, d.target), need: d.target, earned: v >= d.target };
}

/** Steht der Sticker im Heft? Sticker abgewählter Feste nur, wenn sie schon verdient sind */
export function visible(d: StickerDef, f: StickerFacts, earned: boolean): boolean {
  return earned || !d.feast || f.chosen.includes(d.feast);
}

/** Was fehlt noch, z. B. „Noch 3 Sets“ */
export function missingText(d: StickerDef, f: StickerFacts): string {
  const left = d.target - Math.min(d.value(f), d.target);
  const n = fmt(left);
  switch (d.id.replace(/-\d+$/, '')) {
    case 'sets':
      return left === 1 ? t('Noch 1 Set') : t('Noch {0} Sets', [n]);
    case 'steine':
      return left === 1 ? t('Noch 1 Stein') : t('Noch {0} Steine', [n]);
    case 'hersteller':
      return left === 1 ? t('Noch 1 Hersteller') : t('Noch {0} Hersteller', [n]);
    case 'gebaut':
      return left === 1 ? t('Noch 1 Set bauen') : t('Noch {0} Sets bauen', [n]);
    case 'bauzeit':
      return left === 1 ? t('Noch 1 Stunde') : t('Noch {0} Stunden', [n]);
    case 'bautage':
      return left === 1 ? t('Noch 1 Bautag') : t('Noch {0} Bautage', [n]);
    case 'ordnung':
      return left === 1 ? t('Noch bei 1 Set') : t('Noch bei {0} Sets', [n]);
    case 'fotograf':
      return left === 1 ? t('Noch 1 Foto') : t('Noch {0} Fotos', [n]);
    case 'erfuellt':
      return left === 1 ? t('Noch 1 Wunsch') : t('Noch {0} Wünsche', [n]);
    case 'vitrine':
      return left === 1 ? t('Noch 1 Set ausstellen') : t('Noch {0} Sets ausstellen', [n]);
    default:
      return '';
  }
}

// --- Speicher auf diesem Gerät ---

const EARNED = 'bs-sticker';
const EVENTS = 'bs-sticker-zaehler';
const DAYS = 'bs-sticker-bautage';

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    return v && typeof v === 'object' ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* Speicher voll oder gesperrt */
  }
}

/** Verdiente Sticker: Kennung → Zeitpunkt. null, wenn das Heft noch nie berechnet wurde */
export function readEarned(): Record<string, number> | null {
  try {
    if (localStorage.getItem(EARNED) == null) return null;
  } catch {
    return null;
  }
  return readJson<Record<string, number>>(EARNED, {});
}
export function writeEarned(e: Record<string, number>) {
  writeJson(EARNED, e);
}
export function readEvents(): Record<string, number> {
  return readJson<Record<string, number>>(EVENTS, {});
}
export function readDays(): string[] {
  const v = readJson<unknown>(DAYS, []);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

const listeners = new Set<() => void>();
export function onStickerEvent(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function changed() {
  listeners.forEach((f) => f());
}

/** Etwas ist passiert (Ladenschild angeschubst, Rakete gestartet …): Zähler hoch */
export function countEvent(name: string, by = 1) {
  const e = readEvents();
  e[name] = (e[name] ?? 0) + by;
  writeJson(EVENTS, e);
  changed();
}
/** Merker setzen (zählt höchstens bis zum Wert), z. B. fest:advent = 1 */
export function markEvent(name: string, value = 1) {
  const e = readEvents();
  if ((e[name] ?? 0) >= value) return;
  e[name] = value;
  writeJson(EVENTS, e);
  changed();
}
/** Heute wurde gebaut (für „Bauwoche“ und „Baumonat“) */
export function markBuildDay(day: string) {
  const days = readDays();
  if (days.includes(day)) return;
  days.push(day);
  writeJson(DAYS, days.slice(-400));
  changed();
}

/** Neu verdiente Sticker eintragen. Beim allerersten Mal zählt alles Vorhandene still mit
 * (Zeitpunkt 1 = „schon vor dem Stickerheft gesammelt“, dann steht kein Datum dabei). */
export function settle(facts: StickerFacts, at = Date.now()): { fresh: string[]; first: boolean; earned: Record<string, number> } {
  const before = readEarned();
  const first = before == null;
  const earned = { ...(before ?? {}) };
  const fresh: string[] = [];
  for (const d of STICKERS) {
    if (earned[d.id]) continue;
    if (progress(d, facts).earned) {
      earned[d.id] = first ? 1 : at;
      fresh.push(d.id);
    }
  }
  if (first || fresh.length) writeEarned(earned);
  return { fresh: first ? [] : fresh, first, earned };
}

/** Für die Sicherung: verdiente Sticker, Zähler und Bautage */
export function stickerBackup() {
  return { earned: readEarned() ?? {}, events: readEvents(), days: readDays() };
}
/** Aus einer Sicherung dazunehmen (nichts geht verloren: jeweils das Größere bzw. die Vereinigung) */
export function mergeStickerBackup(v: unknown) {
  if (!v || typeof v !== 'object') return;
  const o = v as { earned?: unknown; events?: unknown; days?: unknown };
  const nums = (x: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (x && typeof x === 'object')
      for (const [k, n] of Object.entries(x as Record<string, unknown>))
        if (k.length <= 60 && typeof n === 'number' && Number.isFinite(n) && n >= 0) out[k] = n;
    return out;
  };
  const earned = { ...(readEarned() ?? {}) };
  for (const [k, at] of Object.entries(nums(o.earned))) if (stickerById.has(k) && !earned[k]) earned[k] = at;
  writeEarned(earned);
  const events = readEvents();
  for (const [k, n] of Object.entries(nums(o.events))) events[k] = Math.max(events[k] ?? 0, n);
  writeJson(EVENTS, events);
  if (Array.isArray(o.days)) {
    const days = new Set(readDays());
    for (const d of o.days) if (typeof d === 'string' && /^\d{4}-\d{1,2}-\d{1,2}$/.test(d)) days.add(d);
    writeJson(DAYS, [...days].slice(-400));
  }
  changed();
}
