// Test der Sammlungs-Funktionen: Statistik, Wunschliste, Preis-Links.
// Ausführen: npm run test:collection
declare const process: { exit(code: number): never };
import { MANUFACTURERS } from '../src/data/manufacturers';
import { priceSources } from '../src/lib/search';
import { computeStats } from '../src/lib/stats';
import { isOwned, type BrickSet } from '../src/types';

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

if (failures) {
  console.log(`\n${failures} Fehler`);
  process.exit(1);
}
console.log('\nAlle Prüfungen bestanden.');
