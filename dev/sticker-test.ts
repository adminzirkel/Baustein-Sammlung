// Test des Stickerhefts: Fakten aus der Sammlung, Fortschritt, erstes Berechnen, Zähler, Sicherung.
// Ausführen: npm run test:stickers
declare const process: { exit(code: number): never };
declare const globalThis: { localStorage?: unknown };

// kleiner Ersatz für localStorage (Node hat keinen)
const mem = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};

import type { BrickSet } from '../src/types';
import {
  STICKERS,
  collectFacts,
  countEvent,
  markBuildDay,
  markEvent,
  mergeStickerBackup,
  missingText,
  progress,
  readDays,
  readEarned,
  readEvents,
  settle,
  stickerBackup,
  stickerById,
  stickerHow,
  stickerTitle,
  visible,
} from '../src/lib/stickers';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}

let n = 0;
const set = (p: Partial<BrickSet>): BrickSet => ({
  id: 's' + ++n,
  manufacturerId: 'lego',
  setNumber: String(n),
  name: 'Set ' + n,
  status: 'ovp',
  scale: 'system',
  createdAt: n,
  updatedAt: n,
  ...p,
});
const local = (events: Record<string, number> = {}) => ({ backups: 0, events, days: 0, chosen: ['advent', 'silvester'] as never[] });
const def = (id: string) => stickerById.get(id)!;

console.log('Liste');
check(new Set(STICKERS.map((s) => s.id)).size === STICKERS.length, 'jede Kennung nur einmal');
check(
  STICKERS.every((s) => stickerTitle(s.id) !== s.id && stickerHow(s).length > 0),
  'jeder Sticker hat Namen und Beschreibung',
);
check(STICKERS.length >= 45, `mindestens 45 Sticker (${STICKERS.length})`);

console.log('Fakten');
const sets = [
  set({
    pieces: 1000,
    builtAt: '2026-01-02',
    location: 'Regal',
    photos: [
      { fileId: 'a', at: 1 },
      { fileId: 'b', at: 2 },
    ],
  }),
  set({
    pieces: 1001,
    manufacturerId: 'bluebrixx',
    status: 'ausgestellt',
    missing: [{ part: '3001', colorId: 1, qty: 1, name: 'x', color: 'y', rgb: '000' }],
  }),
  set({ pieces: 500, manufacturerId: 'cada', builtAt: '2026-02-03' }),
  set({ pieces: 9000, status: 'wunsch', manufacturerId: 'mould-king' }),
];
const f = collectFacts(
  sets,
  [
    { setId: sets[0].id, buildMs: 5.5 * 3_600_000 },
    { setId: sets[1].id, buildMs: 5 * 3_600_000 },
    { setId: sets[3].id, buildMs: 99 * 3_600_000 },
  ],
  [
    { setId: sets[0].id, source: 'anleitung' },
    { setId: sets[1].id, source: 'rebrickable' },
  ],
  local(),
);
check(f.owned === 3 && f.wishes === 1, 'Wünsche zählen nicht zur Sammlung');
check(f.pieces === 2501, 'Steine nur aus eigenen Sets');
check(f.brands === 3, 'drei Hersteller (der Wunsch zählt nicht)');
check(f.builtSets === 2 && f.builtWithGuide === 1, 'zwei gebaut, eines davon mit Anleitung');
check(f.buildHours === 10, 'Bauzeit abgerundet, Wunsch-Anleitung zählt nicht');
check(
  f.located === 1 && f.diaryPhotos === 2 && f.missingSets === 1 && f.pdfParts === 1 && f.displayed === 1,
  'Ordnung, Fotos, Fehlteile, Teile-Leser, Vitrine',
);
check(progress(def('gross-1000'), f).earned, 'Set mit 1.001 Teilen ist ein „Brocken“');
const f1000 = collectFacts([set({ pieces: 1000 })], [], [], local());
check(!progress(def('gross-1000'), f1000).earned, 'genau 1.000 Teile reichen nicht');
check(progress(def('bauzeit-10'), f).earned && !progress(def('bauzeit-50'), f).earned, '10 Stunden ja, 50 noch nicht');
check(missingText(def('sets-5'), f) === 'Noch 2 Sets', 'Noch 2 Sets');
check(missingText(def('sets-1'), collectFacts([], [], [], local())) === 'Noch 1 Set', 'Noch 1 Set');
check(progress(def('sets-10'), f).have === 3 && progress(def('sets-10'), f).need === 10, 'Fortschritt 3 von 10');

console.log('Feste');
check(visible(def('tag-advent'), f, false), 'gewähltes Fest steht im Heft');
check(!visible(def('tag-ramadan'), f, false), 'nicht gewähltes Fest fehlt');
check(visible(def('tag-ramadan'), f, true), 'schon verdient: bleibt im Heft');

check(
  !progress(def('tag-nikolaus'), collectFacts([], [], [], local({ 'fest:nikolaus': 1 }))).earned,
  'Nikolaus: der Tag allein reicht nicht',
);
check(progress(def('tag-nikolaus'), collectFacts([], [], [], local({ stiefel: 1 }))).earned, 'Nikolaus: Stiefel angetippt');
const eis = progress(def('geheim-eis'), collectFacts([], [], [], local({ eis: 4 })));
check(eis.have === 4 && eis.need === 10 && !eis.earned, 'Eisdiele: 4 von 10 Eis');
check(progress(def('geheim-laub'), collectFacts([], [], [], local({ laub: 10 }))).earned, 'Laubhüpfer nach 10 Sprüngen');
check(progress(def('geheim-gespenst'), collectFacts([], [], [], local({ buh: 1 }))).earned, 'Gespensterfreund nach einem „Buh!“');
check(
  !progress(def('geheim-leuchter'), collectFacts([], [], [], local({ leuchter: 7 }))).earned,
  'Acht Lichter: sieben Kerzen reichen nicht',
);
check(progress(def('geheim-leuchter'), collectFacts([], [], [], local({ leuchter: 8 }))).earned, 'Acht Lichter am achten Abend');
check(
  !visible(def('geheim-gespenst'), f, false) && !visible(def('geheim-leuchter'), f, false),
  'Halloween- und Chanukka-Sticker nur, wenn das Fest gewählt ist',
);
console.log('Erstes Berechnen und neue Sticker');
check(readEarned() === null, 'am Anfang noch nichts berechnet');
const r1 = settle(f, 100);
check(r1.first && r1.fresh.length === 0 && Object.keys(r1.earned).includes('sets-1'), 'beim ersten Mal still: Vorhandenes zählt mit');
const r2 = settle(f, 200);
check(!r2.first && r2.fresh.length === 0, 'nichts Neues');
markEvent('fest:advent');
markEvent('fest:advent');
check(readEvents()['fest:advent'] === 1, 'Merker bleibt 1');
const r3 = settle(collectFacts(sets, [], [], local(readEvents())), 300);
check(r3.fresh.join() === 'tag-advent' && r3.earned['tag-advent'] === 300, 'Adventszeit neu verdient');
const r4 = settle(collectFacts([], [], [], local()), 400);
check(r4.earned['sets-1'] === 1, 'verdiente Sticker bleiben, auch wenn ein Set gelöscht wird');

console.log('Zähler und Bautage');
for (let i = 0; i < 10; i++) countEvent('schild');
check(readEvents().schild === 10, 'Schild zehnmal angeschubst');
markEvent('advent-geschafft', 5);
markEvent('advent-geschafft', 3);
check(readEvents()['advent-geschafft'] === 5, 'Merker sinkt nicht');
markBuildDay('2026-12-11');
markBuildDay('2026-12-11');
markBuildDay('2026-12-12');
check(readDays().length === 2, 'Bautage ohne Doppelte');

console.log('Sicherung');
const b = stickerBackup();
check(b.earned['sets-1'] === 1 && b.events.schild === 10 && b.days.length === 2, 'Sicherung enthält Sticker, Zähler, Bautage');
mem.clear();
mergeStickerBackup({
  earned: { 'sets-1': 5, gibtsnicht: 1, 'sets-5': 'x' },
  events: { schild: 4, raketen: 2, '': -1 },
  days: ['2026-1-1', 'kaputt', 7],
});
mergeStickerBackup({ events: { schild: 3 } });
check(
  readEarned()!['sets-1'] === 5 && !('gibtsnicht' in readEarned()!) && !('sets-5' in readEarned()!),
  'nur bekannte, gültige Sticker übernommen',
);
check(readEvents().schild === 4 && readEvents().raketen === 2, 'Zähler: jeweils der größere Wert');
check(readDays().join() === '2026-1-1', 'nur gültige Bautage');
mergeStickerBackup(null);
mergeStickerBackup('quatsch');
check(readEvents().schild === 4, 'kaputte Sicherung ändert nichts');

if (failures) {
  console.log(`\n${failures} Fehler.`);
  process.exit(1);
}
console.log('\nAlles in Ordnung.');
