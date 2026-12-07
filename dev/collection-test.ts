// Test der Sammlungs-Funktionen: Statistik, Wunschliste, Preis-Links.
// Ausführen: npm run test:collection
declare const process: { exit(code: number): never };
import { MANUFACTURERS } from '../src/data/manufacturers';
import { buildPool, checkBuild, missingCsv } from '../src/lib/builds';
import { applyMissing, missingQty, missingTotal, setMissing, toMissingLots, validMissing } from '../src/lib/missing';
import { priceSources } from '../src/lib/search';
import { computeStats } from '../src/lib/stats';
import { formatDuration, today } from '../src/lib/util';
import { isOwned, setFileIds, validPhotos, type BrickSet, type MissingPart, type PartLot, type PartsList } from '../src/types';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}
const near = (a: number | undefined, b: number, eps = 0.01) => a != null && Math.abs(a - b) < eps;

let n = 0;
const set = (p: Partial<BrickSet>): BrickSet => ({
  id: `s${++n}`,
  manufacturerId: 'lego',
  setNumber: String(1000 + n),
  name: `Set ${n}`,
  status: 'ovp',
  scale: 'system',
  createdAt: n,
  updatedAt: n,
  ...p,
});

console.log('1. Statistik');
const sets = [
  set({ manufacturerId: 'lego', pieces: 1000, price: 100, purchaseDate: '2024-03-01', status: 'gebaut', location: 'Regal' }),
  set({ manufacturerId: 'lego', pieces: 500, price: 40, purchaseDate: '2025-01-10', location: 'regal' }),
  set({ manufacturerId: 'bluebrixx', pieces: 2000, price: 80, purchaseDate: '2025-06-01', status: 'zerlegt', location: 'Kiste 3' }),
  set({ manufacturerId: 'bluebrixx', pieces: 300 }),
  set({ manufacturerId: 'kiddicraft', price: 20 }),
  set({ manufacturerId: 'lego', pieces: 30, price: 9.99 }),
  set({ manufacturerId: 'lego', pieces: 800, status: 'wunsch', wishPrice: 70 }),
  set({ manufacturerId: 'pantasy', status: 'wunsch' }),
];
const st = computeStats(sets);
check(st.owned === 6, `6 Sets in der Sammlung, Wunschliste zählt nicht (${st.owned})`);
check(st.pieces === 3830, `Teile ohne Wunschliste: 3830 (${st.pieces})`);
check(st.withoutPieces === 1, 'ein Set ohne Teilezahl');
check(st.priced === 5 && near(st.spent, 249.99), `5 Sets mit Preis, 249,99 € (${st.spent})`);
// Preis pro Stein nur aus Sets mit beidem: (100+40+80+9.99) / (1000+500+2000+30) * 100
check(near(st.perStone, (229.99 / 3530) * 100), `Preis pro Stein ${st.perStone?.toFixed(2)} ct`);
check(st.perStoneSets === 4, 'vier Sets mit Preis und Teilezahl');
check(st.brands[0].id === 'lego' && st.brands[0].sets === 3, 'LEGO mit 3 Sets vorn');
check(!st.brands.some((b) => b.id === 'pantasy'), 'Hersteller nur von der Wunschliste zählt nicht');
check(st.brandPerStone[0].id === 'bluebrixx' && near(st.brandPerStone[0].perStone, 4), 'BlueBrixx am günstigsten: 4 ct/Stein');
check(!st.brandPerStone.some((b) => b.id === 'kiddicraft'), 'Hersteller ohne Teilezahl hat keinen Preis pro Stein');
check(
  st.statuses.map((x) => x.status).join(',') === 'ovp,gebaut,zerlegt',
  `Zustände in fester Reihenfolge (${st.statuses.map((x) => x.status)})`,
);
check(st.statuses.find((x) => x.status === 'ovp')?.sets === 4, '4 originalverpackt');
check(st.years.map((y) => y.year).join(',') === '2024,2025' && near(st.years[1].spent, 120), 'Ausgaben je Jahr aufsteigend, 2025: 120 €');
check(st.cheapest[0]?.set.manufacturerId === 'bluebrixx', 'günstigstes Set pro Stein: BlueBrixx');
check(!st.cheapest.concat(st.priciest).some((x) => x.set.pieces === 30), 'Mini-Set (30 Teile) nicht in den Ranglisten');
check(
  st.cheapest.every((c) => !st.priciest.some((p) => p.set.id === c.set.id)),
  'kein Set gleichzeitig günstigstes und teuerstes',
);
check(st.biggest[0].set.pieces === 2000 && st.biggest.length === 3, 'größte Sets: 2000 Teile vorn');
check(st.places.length === 2 && st.places[0].sets === 2, `Orte ohne Groß/Klein-Unterschied zusammengefasst (${JSON.stringify(st.places)})`);
check(st.wishes === 2 && st.wishPriced === 1 && st.wishSum === 70, 'Wunschliste: 2 Wünsche, 70 € Wunschpreis');

const empty = computeStats([]);
check(empty.owned === 0 && empty.perStone === undefined && empty.cheapest.length === 0, 'leere Sammlung ohne Fehler');
const one = computeStats([set({ pieces: 100, price: 10 })]);
check(one.cheapest.length === 0 && one.priciest.length === 0, 'mit nur einem Set keine Rangliste');

console.log('2. Wunschliste');
check(!isOwned({ status: 'wunsch' }) && isOwned({ status: 'zerlegt' }), 'isOwned');

console.log('3. Preis-Links');
const lego = MANUFACTURERS.find((m) => m.id === 'lego')!;
const bb = MANUFACTURERS.find((m) => m.id === 'bluebrixx')!;
const lp = priceSources(lego, { setNumber: '60367', name: 'Flugzeug' });
check(
  lp.some((s) => s.url.includes('idealo.de') && s.url.includes('LEGO%2060367')),
  'idealo mit Marke und Nummer',
);
check(
  lp.some((s) => s.url.includes('bricklink.com') && s.url.includes('S=60367-1')),
  'BrickLink mit Variante -1',
);
check(
  lp.some((s) => s.url.includes('kleinanzeigen.de/s-LEGO-60367/k0')),
  'Kleinanzeigen-Suche',
);
const bp = priceSources(bb, { setNumber: '104393', name: 'Burg' });
check(
  bp.some((s) => s.url.startsWith('https://www.bluebrixx.com/de/search?search=104393')),
  'BlueBrixx-Shop',
);
check(!bp.some((s) => s.url.includes('bricklink')), 'BrickLink nur bei LEGO');
check(
  lp.every((s) => s.url.startsWith('https://')),
  'alle Links mit https',
);

console.log('4. Fehlteile');
const lot = (part: string, colorId: number, qty: number, spare?: number): PartLot => ({
  part,
  colorId,
  qty,
  spare,
  name: `Teil ${part}`,
  color: colorId === 4 ? 'Red' : 'Black',
  rgb: colorId === 4 ? 'C91A09' : '05131D',
});
let ml: MissingPart[] = setMissing(undefined, lot('3001', 4, 4), 2);
check(ml.length === 1 && ml[0].qty === 2 && ml[0].name === 'Teil 3001', 'Fehlteil eingetragen');
ml = setMissing(ml, lot('3002', 0, 1), 1);
ml = setMissing(ml, lot('3001', 4, 4), 3);
check(ml.length === 2 && ml[0].part === '3001' && ml[0].qty === 3, 'Anzahl geändert, Reihenfolge bleibt');
check(missingQty(ml, '3001', 4) === 3 && missingQty(ml, '3001', 0) === 0, 'Abfrage nach Teil und Farbe');
check(missingQty(setMissing(undefined, lot('3070b', 0, 1), 1), '3070', 0) === 1, 'Formvariante (3070b) zählt als dasselbe Teil');
check(missingTotal(ml) === 4, 'Summe 4');
ml = setMissing(ml, lot('3002', 0, 1), 0);
check(ml.length === 1 && missingQty(ml, '3002', 0) === 0, 'Anzahl 0 entfernt das Teil');
check(setMissing(undefined, lot('x', 0, 1), -5).length === 0 && setMissing(undefined, lot('x', 0, 1), 1e9)[0].qty === 9999, 'Grenzen');

const plist: PartsList = {
  id: 'a',
  setId: 'a',
  source: 'rebrickable',
  setNum: '1-1',
  lots: [lot('3001', 4, 4, 1), lot('3001', 0, 2), lot('3003', 0, 1)],
  fetchedAt: 1,
  updatedAt: 1,
};
check(applyMissing(plist, undefined) === plist && applyMissing(plist, []) === plist, 'ohne Fehlteile unverändert');
const ap = applyMissing(plist, setMissing(undefined, lot('3001', 4, 4), 2));
check(ap.lots[0].qty === 2 && ap.lots[0].spare === 1 && ap.lots[1].qty === 2, 'Fehlteile von der Menge abgezogen, andere Farbe bleibt');
const ap2 = applyMissing(plist, setMissing(setMissing(undefined, lot('3001', 4, 4), 5), lot('3003', 0, 1), 1));
check(
  ap2.lots.length === 1 && ap2.lots[0].colorId === 0 && ap2.lots[0].part === '3001',
  'ganz fehlende Posten entfallen (auch Ersatzteile)',
);
check(plist.lots[0].qty === 4, 'Original-Teileliste bleibt unverändert');
const ap3 = applyMissing(plist, setMissing(undefined, lot('3001', 4, 4), 4));
check(ap3.lots[0].qty === 0 && ap3.lots[0].spare === 1, 'Ersatzteil bleibt, wenn genau die Menge fehlt');
// Bauvorschlag: fehlt im Set ein Teil, fehlt es auch im Modell
const moc = [lot('3001', 4, 3)];
check(checkBuild(moc, buildPool([plist]).pool).missingQty === 0, 'Bauvorschlag ohne Fehlteile baubar');
check(checkBuild(moc, buildPool([ap]).pool).missingQty === 0, 'mit 2 fehlenden: 2 + 1 Ersatzteil reichen');
check(checkBuild(moc, buildPool([ap2]).pool).missingQty === 3, 'mit 5 fehlenden: alle 3 fehlen');
check(missingCsv(toMissingLots(ml)) === 'Part,Color,Quantity\n3001,4,3\n', 'CSV für Rebrickable');
check(validMissing(undefined) && validMissing(ml), 'gültige Fehlteile');
check(
  !validMissing('x') &&
    !validMissing([{ ...ml[0], qty: 0 }]) &&
    !validMissing([{ ...ml[0], colorId: '4' }]) &&
    !validMissing([{ ...ml[0], part: '' }]) &&
    !validMissing([null]),
  'ungültige Fehlteile abgelehnt',
);

console.log('5. Bau-Tagebuch');
check(
  setFileIds({
    imageFileId: 'a',
    photos: [
      { fileId: 'b', at: 1 },
      { fileId: 'a', at: 2 },
    ],
  }).join() === 'a,b',
  'Datei-IDs: Set-Foto und Tagebuch, ohne Doppelte',
);
check(setFileIds({}).length === 0, 'ohne Fotos leer');
check(validPhotos(undefined) && validPhotos([{ fileId: 'abc-123_X', at: 1 }]), 'gültige Fotos');
check(
  !validPhotos([{ fileId: '../x', at: 1 }]) && !validPhotos([{ fileId: 'a/b', at: 1 }]) && !validPhotos('a') && !validPhotos([{}]),
  'Pfade und Unsinn als Datei-ID abgelehnt',
);
check(formatDuration(30_000) === 'unter 1 Min.' && formatDuration(45 * 60_000) === '45 Min.', 'Dauer in Minuten');
check(formatDuration(200 * 60_000) === '3 Std. 20 Min.' && formatDuration(120 * 60_000) === '2 Std.', 'Dauer in Stunden');
check(today(new Date(2026, 0, 5, 23, 30)) === '2026-01-05', 'heutiges Datum in Ortszeit');

const b1 = set({ pieces: 100, status: 'gebaut', builtAt: '2025-12-24', missing: [{ ...ml[0], qty: 2 }] });
const b2 = set({ pieces: 100, status: 'gebaut', builtAt: '2026-02-01' });
const b3 = set({ pieces: 100, status: 'im-bau', missing: [{ ...ml[0], qty: 1 }] });
const bw = set({ pieces: 100, status: 'wunsch', builtAt: '2026-01-01', missing: [{ ...ml[0], qty: 9 }] });
const bs = computeStats(
  [b1, b2, b3, bw],
  [
    { setId: b1.id, buildMs: 3_600_000 },
    { setId: b1.id, buildMs: 1_800_000 },
    { setId: b2.id, buildMs: 600_000 },
    { setId: bw.id, buildMs: 9_999_999 },
    { setId: 'weg', buildMs: 1 },
    { setId: b3.id },
  ],
);
check(bs.buildMs === 6_000_000 && bs.buildSets === 2, 'Bauzeit nur eigener Sets, mehrteilige Anleitungen zusammen');
check(bs.longestBuilds[0].set.id === b1.id && bs.longestBuilds[0].ms === 5_400_000, 'längste Bauzeit');
check(bs.builtTotal === 2 && bs.built.map((y) => `${y.year}:${y.sets}`).join() === '2025:1,2026:1', 'fertig gebaut je Jahr');
check(bs.missing === 3 && bs.missingSets === 2, 'Fehlteile gezählt (ohne Wunschliste)');
check(computeStats([]).buildMs === 0 && computeStats([]).built.length === 0, 'leer ohne Fehler');

if (failures) {
  console.log(`\n${failures} Fehler`);
  process.exit(1);
}
console.log('\nAlle Prüfungen bestanden.');
