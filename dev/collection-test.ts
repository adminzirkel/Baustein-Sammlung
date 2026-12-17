// Test der Sammlungs-Funktionen: Statistik, Wunschliste, Preis-Links.
// Ausführen: npm run test:collection
declare const process: { exit(code: number): never };
import { MANUFACTURERS } from '../src/data/manufacturers';
import { exactManufacturer } from '../src/lib/barcode';
import { dragCrop, fitAspect, initialCrop, isWhole, outputSize } from '../src/lib/crop';
import { storePromise } from '../src/lib/db';
import { mergeOwnMakers } from '../src/lib/catalog';
import { buildPool, checkBuild, missingCsv } from '../src/lib/builds';
import { collectionCsv, parseCsv, parseDate, parseNumber, partsListCsv, planImport, rebrickableSetsCsv, toCsv } from '../src/lib/csv';
import { imprintDoc, legalDoc, legalHtml, parseInline, privacyDoc } from '../src/legal/content';
import { operatorComplete } from '../src/legal/operator';
import { matchLots } from '../src/lib/partnum';
import { newAddress, OLD_HOST } from '../src/lib/site';
import { wrapText } from '../src/lib/shareImage';
import { applyMissing, missingQty, missingTotal, setMissing, toMissingLots, validMissing } from '../src/lib/missing';
import { checkKey, extractKey } from '../src/lib/rebrickable';
import { priceSources, searchSources } from '../src/lib/search';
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

console.log('6. Tabelle (CSV)');
check(
  JSON.stringify(parseCsv('a;b;c\r\n1;"x;y";"sagt ""hallo"""\n\n2;;"zwei\nZeilen"')) ===
    JSON.stringify([
      ['a', 'b', 'c'],
      ['1', 'x;y', 'sagt "hallo"'],
      ['2', '', 'zwei\nZeilen'],
    ]),
  'CSV mit Semikolon, Anführungszeichen, Umbruch im Feld, Leerzeilen',
);
check(
  JSON.stringify(parseCsv('﻿Set Number,Quantity\n60337-1,2')) ===
    JSON.stringify([
      ['Set Number', 'Quantity'],
      ['60337-1', '2'],
    ]),
  'Komma und BOM',
);
check(toCsv([['a;b', 'c"d', 'e']]) === '"a;b";"c""d";e\r\n', 'Felder werden richtig maskiert');
check(parseCsv(toCsv([['x', 'Zeile 1\nZeile 2', 'y;z']]))[0][1] === 'Zeile 1\nZeile 2', 'hin und zurück');
check(
  parseNumber('1.234,56 €') === 1234.56 &&
    parseNumber('119,99') === 119.99 &&
    parseNumber('119.99') === 119.99 &&
    parseNumber('1,234.56') === 1234.56 &&
    parseNumber('$12.50') === 12.5,
  'Zahlen deutsch und englisch',
);
check(parseNumber('') === undefined && parseNumber('abc') === undefined && parseNumber('-3') === undefined, 'ungültige Zahlen');
check(parseDate('2.3.2025') === '2025-03-02' && parseDate('2025-03-02') === '2025-03-02' && parseDate('März') === undefined, 'Datum');

const brandName = (id: string) => MANUFACTURERS.find((m) => m.id === id)?.name ?? id;
const csvSets = [
  set({
    manufacturerId: 'bluebrixx',
    setNumber: '104393',
    name: 'Burg; „Blaustein“',
    price: 99.95,
    purchaseDate: '2025-03-02',
    location: 'Kiste 3',
    status: 'zerlegt',
    missing: [{ ...ml[0], qty: 2 }],
  }),
  set({
    manufacturerId: 'lego',
    setNumber: '60337',
    name: 'Personen-Schnellzug',
    pieces: 764,
    status: 'gebaut',
    builtAt: '2025-12-24',
    notes: 'Zeile 1\nZeile 2',
  }),
  set({ manufacturerId: 'lego', setNumber: '10316', name: 'Bruchtal', status: 'wunsch', wishPrice: 399 }),
];
const exported = collectionCsv(csvSets, brandName);
check(exported.startsWith('﻿Hersteller;Setnummer;Name'), 'Export mit Kopfzeile und BOM (Excel)');
check(
  exported.includes(';99,95;2025-03-02;') && exported.includes('Zerlegt') && exported.includes(';2;'),
  'Preis mit Komma, Zustand, Fehlteile',
);
const back = planImport(exported, MANUFACTURERS, []);
check(back.format === 'eigene' && back.rows.length === 3, `Wieder eingelesen: 3 Sets (${back.rows.length})`);
const burg = back.rows.find((r) => r.setNumber === '104393');
check(
  burg?.manufacturerId === 'bluebrixx' &&
    burg.name === 'Burg; „Blaustein“' &&
    burg.price === 99.95 &&
    burg.status === 'zerlegt' &&
    burg.location === 'Kiste 3',
  'Werte bleiben erhalten',
);
check(back.rows.find((r) => r.setNumber === '60337')?.notes === 'Zeile 1\nZeile 2', 'Notizen mit Zeilenumbruch');
const wishRow = back.rows.find((r) => r.setNumber === '10316');
check(wishRow?.status === 'wunsch' && wishRow?.wishPrice === 399, 'Wunschliste mit Wunschpreis');
const again = planImport(exported, MANUFACTURERS, csvSets);
check(again.rows.length === 0 && again.duplicates === 3, 'schon vorhandene Sets werden übersprungen');

const rb = rebrickableSetsCsv([csvSets[1], csvSets[1], set({ setNumber: '21335-2' })]);
check(
  rb.csv === 'Set Number,Quantity\r\n21335-2,1\r\n60337-1,2\r\n' && rb.count === 2,
  'Setliste für Rebrickable (gleiche zusammengezählt)',
);
const rbPlan = planImport('Set Number,Quantity,Includes Spares\n60337-1,2,True\n75192-1,1,True\n,1,True\n', MANUFACTURERS, [
  { manufacturerId: 'lego', setNumber: '75192' },
]);
check(
  rbPlan.format === 'rebrickable' &&
    rbPlan.rows.length === 2 &&
    rbPlan.rows.every((r) => r.setNumber === '60337' && r.manufacturerId === 'lego' && !r.name),
  'Rebrickable-Setliste: Anzahl 2 = zwei Sets, ohne „-1“',
);
check(rbPlan.duplicates === 1 && rbPlan.invalid === 1, 'vorhandenes Set und leere Zeile übersprungen');
const odd = planImport(
  'Marke;Nummer;Bezeichnung;Zustand;Preis\nKiddyCraft;KC1206;Grinch;neu;59,90\nUnbekannt GmbH;1;X;;\n',
  MANUFACTURERS,
  [],
);
check(
  odd.rows.length === 1 && odd.rows[0].manufacturerId === 'kiddicraft' && odd.rows[0].status === 'ovp' && odd.rows[0].price === 59.9,
  'andere Spaltennamen und Hersteller-Schreibweisen',
);
check(odd.unknownBrands.join() === 'Unbekannt GmbH', 'unbekannter Hersteller gemeldet');
let threwCsv = '';
try {
  planImport('foo;bar\n1;2', MANUFACTURERS, []);
} catch (e) {
  threwCsv = (e as Error).message;
}
check(/Setnummer/.test(threwCsv), 'Datei ohne Setnummer-Spalte: verständlicher Fehler');
check(
  partsListCsv([lot('3001', 4, 3), lot('x', -1, 2), lot('3003', 0, 0)]) === 'Part,Color,Quantity\r\n3001,4,3\r\n',
  'Teileliste ohne unbekannte Farben',
);

const evilCsv = collectionCsv([set({ name: '=HYPERLINK("http://x")', notes: '-2+3', setNumber: '@1' })], brandName);
check(
  evilCsv.includes(`;"'=HYPERLINK(""http://x"")";`) && evilCsv.includes(";'-2+3") && evilCsv.includes(";'@1;"),
  'Formeln werden entschärft',
);
check(planImport(evilCsv, MANUFACTURERS, []).rows[0]?.name === '=HYPERLINK("http://x")', 'beim Einlesen wieder ohne Apostroph');

console.log('7. Teil per Foto, Bild teilen');
const inv = [lot('3001', 0, 10), lot('3001', 4, 2), lot('3003', 4, 5), lot('3070b', 15, 3)];
const mt = matchLots(inv, '3001', 4);
check(mt.length === 2 && mt[0].lot.colorId === 4 && mt[0].sameColor && !mt[1].sameColor, 'erkannte Farbe zuerst');
check(matchLots(inv, '3001')[0].lot.qty === 10, 'ohne Farbe: größte Menge zuerst');
check(matchLots(inv, '3070')[0]?.lot.part === '3070b' && matchLots(inv, '9999').length === 0, 'Formvariante gefunden, Unbekanntes leer');
const measure = (t: string) => t.length * 10;
check(JSON.stringify(wrapText(measure, 'Personen Schnellzug', 120, 2)) === JSON.stringify(['Personen', 'Schnellzug']), 'Zeilenumbruch');
const long = wrapText(measure, 'Der sehr lange Name eines großen Sets mit vielen Wörtern', 120, 2);
check(long.length === 2 && long[1].endsWith('…') && long.every((l) => measure(l) <= 120), `lange Namen gekürzt (${long.join(' | ')})`);
check(wrapText(measure, 'Donaudampfschifffahrt', 100, 1)[0].endsWith('…'), 'zu langes Wort gekürzt');

console.log('8. Datenschutz, Impressum, neue Adresse');
const noOp = { name: '', street: '', city: '', email: '' };
const op = { name: 'Erika Muster', street: 'Hauptstr. 1', city: '12345 Musterstadt', email: 'kontakt@example.org' };
check(!operatorComplete(noOp) && operatorComplete(op) && !operatorComplete({ ...op, city: ' ' }), 'Betreiberangaben vollständig?');
check(/ergänzt/.test(JSON.stringify(imprintDoc(noOp))), 'fehlende Angaben: Hinweis statt leerer Felder');
check(
  JSON.stringify(imprintDoc(op)).includes('12345 Musterstadt') && JSON.stringify(privacyDoc(op)).includes('mailto:kontakt@example.org'),
  'Angaben im Impressum und in der Datenschutzerklärung',
);
const parts = parseInline('Siehe [GitHub](https://github.com/x) und [böse](javascript:alert(1)) Ende');
check(
  parts.length === 3 &&
    'href' in parts[1] &&
    parts[1].href === 'https://github.com/x' &&
    !parts.some((x) => 'href' in x && x.href.startsWith('javascript')),
  'nur https- und mailto-Links',
);
const html = legalHtml({
  title: 'T<i>',
  sections: [{ title: 'A & B', blocks: ['<script>x</script>', { list: ['[L](https://a.de/?q="x")'] }] }],
});
check(
  !html.includes('<script>') && html.includes('A &amp; B') && html.includes('&quot;x&quot;') && !html.includes('<i>'),
  'eigenständige Seite: Text wird maskiert',
);
check(
  /Brickognize/.test(JSON.stringify(privacyDoc(op))) && /Konto löschen/.test(JSON.stringify(privacyDoc(op))),
  'Datenschutz nennt Bilderkennung und Konto löschen',
);
const enPrivacy = JSON.stringify(legalDoc('datenschutz', op, 'en'));
const enImprint = JSON.stringify(legalDoc('impressum', op, 'en'));
check(
  /Brickognize/.test(enPrivacy) &&
    /Delete account/.test(enPrivacy) &&
    enPrivacy.includes('mailto:kontakt@example.org') &&
    enImprint.includes('12345 Musterstadt'),
  'englische Fassung: Bilderkennung, Konto löschen, Betreiberangaben',
);
check(/added before publication/.test(JSON.stringify(legalDoc('impressum', noOp, 'en'))), 'englisch: Hinweis bei fehlenden Angaben');
check(
  legalDoc('datenschutz', op, 'en').sections.length === privacyDoc(op).sections.length &&
    legalDoc('impressum', op, 'en').sections.length === imprintDoc(op).sections.length,
  'englische Fassung hat dieselben Abschnitte wie die deutsche',
);
const enHtml = legalHtml(legalDoc('impressum', op, 'en'), './', { href: 'impressum.html', label: 'Deutsch', lang: 'de' });
check(
  enHtml.includes('<html lang="en">') && enHtml.includes('Back to the app') && enHtml.includes('href="impressum.html"'),
  'englische Seite mit Link zur deutschen',
);
check(legalHtml(privacyDoc(op)).includes('<html lang="de">'), 'deutsche Seite bleibt deutsch');
check(newAddress('', OLD_HOST) === null, 'ohne eigene Domain kein Umzug');
check(newAddress('noppibricks.com', OLD_HOST) === 'https://noppibricks.com/', 'alte Adresse zeigt auf die neue');
check(newAddress('noppibricks.com', 'noppibricks.com') === null, 'auf der neuen Adresse kein Hinweis');
check(newAddress('evil.de/" onclick="x', OLD_HOST) === null, 'ungültige Domain wird ignoriert');

console.log('\n9. Rebrickable-Schlüssel');
const KEY = '3f9a0c1b2d4e5f60718293a4b5c6d7e8';
check(extractKey(KEY) === KEY, 'Schlüssel erkannt');
check(extractKey(`  ${KEY.toUpperCase()}\n`) === KEY, 'Leerzeichen und Großbuchstaben');
check(extractKey(`Your API Key: ${KEY} (keep it secret)`) === KEY, 'Schlüssel mitten im eingefügten Text');
check(extractKey(KEY.slice(0, 31)) === null && extractKey(KEY + 'a') === null, 'zu kurz oder zu lang: kein Schlüssel');
check(extractKey('mein passwort') === null, 'kein Schlüssel im Text');
const fakeRb = (status: number) =>
  (async (url: string | URL | Request, init?: RequestInit) => {
    const auth = new Headers(init?.headers).get('Authorization');
    if (!String(url).startsWith('https://rebrickable.com/api/v3/lego/colors/') || auth !== `key ${KEY}`) throw new Error('falsche Anfrage');
    return new Response('{}', { status });
  }) as typeof fetch;
check((await checkKey(KEY, fakeRb(200))) === 'ok', 'gültiger Schlüssel');
check((await checkKey(KEY, fakeRb(401))) === 'ungueltig', 'ungültiger Schlüssel');
check((await checkKey(KEY, fakeRb(429))) === 'besetzt', 'Rebrickable ausgelastet');
check((await checkKey(KEY, fakeRb(500))) === 'fehler', 'Serverfehler');
check(
  (await checkKey(KEY, (async () => {
    throw new TypeError('offline');
  }) as typeof fetch)) === 'offline',
  'keine Verbindung',
);

console.log('\nHersteller');
{
  const ids = MANUFACTURERS.map((m) => m.id);
  const shorts = MANUFACTURERS.map((m) => m.short);
  check(
    new Set(ids).size === ids.length && new Set(shorts).size === shorts.length,
    'Kennungen und Kurzzeichen der Hersteller sind eindeutig',
  );
  check(ids[ids.length - 1] === 'sonstige', '„Sonstige“ bleibt am Ende der Liste');
  const by = (id: string) => MANUFACTURERS.find((m) => m.id === id)!;
  check(
    ['bryx', 'hubelino', 'panlos', 'mork', 'sembo', 'banbao', 'qbricks'].every((id) => !!MANUFACTURERS.find((m) => m.id === id)),
    'neue Hersteller sind in der Liste',
  );
  check(by('hubelino').scale === 'gross' && by('bryx').scale === 'system', 'Hubelino im Duplo-Format, BRYX normal');
  check(
    exactManufacturer(MANUFACTURERS, 'bryx')?.id === 'bryx' &&
      exactManufacturer(MANUFACTURERS, 'myBrickZ')?.id === 'bryx' &&
      exactManufacturer(MANUFACTURERS, 'QBricks')?.id === 'qbricks',
    'BRYX, myBrickZ und QBricks werden erkannt',
  );
  check(
    exactManufacturer(MANUFACTURERS, 'Bry') === undefined && exactManufacturer(MANUFACTURERS, 'Meine Marke') === undefined,
    'nur genaue Namen gelten als gleich',
  );
  const src = searchSources(by('bryx'), { setNumber: '230101', name: 'Olympiastadion Berlin' });
  check(src[0]?.label === 'bryxtoys.com' && src[0].url.includes('s=230101'), 'BRYX: Suche im Shop des Herstellers zuerst');

  const st = await storePromise;
  await st.manufacturers.put({ id: 'eigen-a', name: 'Bryx', scale: 'system', createdAt: 1, updatedAt: 1 });
  await st.manufacturers.put({ id: 'eigen-b', name: 'Meine Marke', scale: 'system', createdAt: 1, updatedAt: 1 });
  await st.sets.put(set({ id: 'own-1', manufacturerId: 'eigen-a', updatedAt: 5 }));
  await st.sets.put(set({ id: 'own-2', manufacturerId: 'eigen-b', updatedAt: 5 }));
  check((await mergeOwnMakers()) === 1, 'eigener Hersteller „Bryx“ wird mit BRYX zusammengelegt');
  const a = await st.sets.get('own-1');
  check(
    a?.manufacturerId === 'bryx' && (a?.updatedAt ?? 0) > 5,
    'sein Set gehört jetzt zu BRYX (neu gespeichert, damit es abgeglichen wird)',
  );
  check(
    (await st.sets.get('own-2'))?.manufacturerId === 'eigen-b' && !!(await st.manufacturers.get('eigen-b')),
    'andere eigene Hersteller bleiben',
  );
  check(
    !(await st.manufacturers.get('eigen-a')) && (await mergeOwnMakers()) === 0,
    'doppelter Eintrag ist weg, zweiter Lauf ändert nichts',
  );
}

console.log('\nZuschneiden');
{
  const W = 4000;
  const H = 3000;
  const full = initialCrop(W, H, null);
  check(full.x === 0 && full.y === 0 && full.w === W && full.h === H && isWhole(full, W, H), 'ohne Format: ganzes Bild');
  const sq = initialCrop(W, H, 1);
  check(sq.w === 3000 && sq.h === 3000 && sq.x === 500 && sq.y === 0, 'Quadrat: so groß wie möglich, mittig');
  const tall = initialCrop(W, H, 3 / 4);
  check(Math.abs(tall.w / tall.h - 0.75) < 1e-9 && tall.h === 3000, 'Hochformat 3:4 im Querbild');
  const moved = dragCrop(sq, 'move', 5000, -200, W, H, 1, 30);
  check(moved.x === 1000 && moved.y === 0 && moved.w === 3000, 'Verschieben bleibt im Bild');
  const free = dragCrop(full, 'nw', 1000, 500, W, H, null, 30);
  check(free.x === 1000 && free.y === 500 && free.w === 3000 && free.h === 2500, 'freie Ecke oben links');
  const tiny = dragCrop(full, 'se', -9000, -9000, W, H, null, 30);
  check(tiny.w === 30 && tiny.h === 30 && tiny.x === 0 && tiny.y === 0, 'nie kleiner als die Mindestgröße');
  const edge = dragCrop({ x: 100, y: 100, w: 1000, h: 1000 }, 'e', 9000, 0, W, H, null, 30);
  check(edge.w === 3900 && edge.h === 1000 && edge.x === 100, 'Kante rechts endet am Bildrand');
  const locked = dragCrop({ x: 1000, y: 1000, w: 1000, h: 1000 }, 'se', 400, 100, W, H, 1, 30);
  check(locked.w === 1400 && locked.h === 1400 && locked.x === 1000 && locked.y === 1000, 'festes Format: Ecke zieht gleichmäßig');
  const lockedBig = dragCrop({ x: 1000, y: 1000, w: 1000, h: 1000 }, 'se', 9000, 9000, W, H, 1, 30);
  check(lockedBig.w === 2000 && lockedBig.h === 2000, 'festes Format: endet am nächsten Bildrand');
  const lockedNw = dragCrop({ x: 1000, y: 1000, w: 1000, h: 750 }, 'nw', -300, 0, W, H, 4 / 3, 30);
  check(
    Math.abs(lockedNw.x + lockedNw.w - 2000) < 1e-9 &&
      Math.abs(lockedNw.y + lockedNw.h - 1750) < 1e-9 &&
      Math.abs(lockedNw.w / lockedNw.h - 4 / 3) < 1e-9,
    'festes Format: gegenüberliegende Ecke bleibt stehen',
  );
  const shrink = dragCrop({ x: 1000, y: 1000, w: 1000, h: 1000 }, 'se', -400, 0, W, H, 1, 30);
  check(shrink.w === 600 && shrink.h === 600 && shrink.x === 1000, 'festes Format: nur waagerecht ziehen verkleinert auch');
  const fit = fitAspect({ x: 0, y: 0, w: 4000, h: 3000 }, 1, W, H);
  check(Math.abs(fit.w - fit.h) < 1e-9 && fit.w <= 3000 && fit.x >= 0 && fit.x + fit.w <= W, 'Formatwechsel bleibt im Bild');
  const o = outputSize({ x: 0, y: 0, w: 3000, h: 1500 }, 1400);
  check(o.w === 1400 && o.h === 700 && outputSize({ x: 0, y: 0, w: 300, h: 200 }, 1400).w === 300, 'Ergebnis verkleinert, nie vergrößert');
}

if (failures) {
  console.log(`\n${failures} Fehler`);
  process.exit(1);
}
console.log('\nAlle Prüfungen bestanden.');
