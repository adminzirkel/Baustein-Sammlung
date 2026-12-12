// Test des Festkalenders: Ostern, Karneval, Advent, Chanukka, Ramadan, Jahreszeiten; Advents- und Ramadan-Kalender,
// Ostereier-Suche, Zuckerfest, Halloween, Chanukka-Abende und Opferfest.
// Ausführen: npm run test:feasts
declare const process: { exit(code: number): never };
import {
  accessoryFor,
  candleState,
  carnival,
  carnivalDay,
  chanukkaNight,
  easterSunday,
  eidDay,
  feastOn,
  feastState,
  halloweenDay,
  opferfestDay,
  ramadanDay,
  seasonOf,
  type FeastId,
} from '../src/lib/feasts';
import { RAMADAN_DOORS, RAMADAN_ORDER, ramadanStatus, readRamadan, writeRamadan } from '../src/lib/ramadan';
import { DOOR_ORDER, DOORS, adventStatus, adventToday, doorLocked, openDoor, setDone } from '../src/lib/advent';
import { EGGS, EGG_SPOTS, addEgg, easterDay, nextEgg, readEggs, writeEggs } from '../src/lib/easter';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}
const day = (s: string) => new Date(s.length <= 10 ? s + 'T12:00:00' : s);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

console.log('Ostern');
for (const [y, want] of [
  [2024, '2024-03-31'],
  [2025, '2025-04-20'],
  [2026, '2026-04-05'],
  [2027, '2027-03-28'],
  [2028, '2028-04-16'],
  [2038, '2038-04-25'],
  [2285, '2285-03-22'],
] as const)
  check(iso(easterSunday(y)) === want, `Ostersonntag ${y} = ${want}`);

console.log('Karneval');
check(iso(carnival(2027).from) === '2027-02-04' && iso(carnival(2027).to) === '2027-02-09', '2027: 4.–9. Februar');
check(iso(carnival(2026).from) === '2026-02-12' && iso(carnival(2026).to) === '2026-02-17', '2026: 12.–17. Februar');
check(feastOn('karneval', day('2027-02-08')), 'Rosenmontag 2027');
check(!feastOn('karneval', day('2027-02-10')), 'Aschermittwoch ist vorbei');
check(!feastOn('karneval', day('2026-11-11T11:10')), '11.11. um 11:10 noch nicht');
check(feastOn('karneval', day('2026-11-11T11:11')), '11.11. ab 11:11');

console.log('Advent, Nikolaus, Silvester');
check(!feastOn('advent', day('2026-11-30')) && feastOn('advent', day('2026-12-01')), 'Advent ab 1. Dezember');
check(feastOn('advent', day('2026-12-26')) && !feastOn('advent', day('2026-12-27')), 'Advent bis 26. Dezember');
check(feastOn('nikolaus', day('2026-12-06')) && !feastOn('nikolaus', day('2026-12-07')), 'Nikolaus am 6. Dezember');
check(
  feastOn('silvester', day('2026-12-31')) && feastOn('silvester', day('2027-01-01')) && !feastOn('silvester', day('2027-01-02')),
  'Silvester und Neujahr',
);

console.log('Ostern, Halloween, St. Martin');
check(feastOn('ostern', day('2027-03-21')) && feastOn('ostern', day('2027-03-29')), 'Palmsonntag bis Ostermontag 2027');
check(!feastOn('ostern', day('2027-03-20')) && !feastOn('ostern', day('2027-03-30')), 'davor und danach nicht');
check(
  feastOn('halloween', day('2027-10-24')) && feastOn('halloween', day('2027-10-31')) && !feastOn('halloween', day('2027-11-01')),
  'Halloween 24.–31. Oktober',
);
check(feastOn('martin', day('2027-11-11')) && !feastOn('martin', day('2027-11-12')), 'St. Martin');

console.log('Chanukka, Ramadan, Zuckerfest, Opferfest');
check(!feastOn('chanukka', day('2026-12-03')) && feastOn('chanukka', day('2026-12-04')), 'Chanukka 2026 ab Vorabend 4. Dezember');
check(feastOn('chanukka', day('2026-12-12')) && !feastOn('chanukka', day('2026-12-13')), 'Chanukka 2026 bis 12. Dezember');
check(feastOn('chanukka', day('2027-12-24')) && feastOn('chanukka', day('2028-01-01')), 'Chanukka 2027 über Weihnachten');
check(!feastOn('ramadan', day('2027-02-07')) && feastOn('ramadan', day('2027-02-08')), 'Ramadan 2027 ab 8. Februar');
check(feastOn('ramadan', day('2027-03-08')) && !feastOn('ramadan', day('2027-03-09')), 'Ramadan 2027 bis 8. März');
check(
  feastOn('zuckerfest', day('2027-03-09')) && feastOn('zuckerfest', day('2027-03-11')) && !feastOn('zuckerfest', day('2027-03-12')),
  'Zuckerfest 2027',
);
check(feastOn('opferfest', day('2027-05-16')) && !feastOn('opferfest', day('2027-05-15')), 'Opferfest 2027');

console.log('Jahreszeiten und Auswahl');
check(seasonOf(day('2027-03-01')) === 'fruehling' && seasonOf(day('2027-06-01')) === 'sommer', 'Frühling, Sommer');
check(seasonOf(day('2027-09-30')) === 'herbst' && seasonOf(day('2027-02-28')) === 'winter', 'Herbst, Winter');
const std: FeastId[] = ['jahreszeiten', 'advent', 'nikolaus', 'silvester', 'karneval', 'ostern', 'halloween', 'martin', 'geburtstag'];
const s1 = feastState(day('2026-12-06'), { on: true, chosen: std });
check(s1.feasts.join() === 'advent,nikolaus' && s1.season === 'winter', 'Nikolaus: Advent und Nikolaus, Winter');
const s2 = feastState(day('2027-12-25'), { on: true, chosen: std });
check(s2.feasts.join() === 'advent', 'Chanukka nur, wenn gewählt');
const s3 = feastState(day('2027-12-25'), { on: true, chosen: [...std, 'chanukka'] });
check(s3.feasts.join() === 'advent,chanukka', 'gewählt: Weihnachten und Chanukka zusammen');
const s4 = feastState(day('2026-12-24'), { on: false, chosen: std });
check(s4.feasts.length === 0 && s4.season === null, 'ausgeschaltet: kein Schmuck');
const s5 = feastState(day('2027-02-08'), { on: true, chosen: [...std, 'ramadan'] });
check(s5.feasts.join() === 'karneval,ramadan', 'Rosenmontag und Ramadan-Beginn zusammen');

console.log('Adventskalender');
check(
  [...DOOR_ORDER].sort((a, b) => a - b).join() === Array.from({ length: DOORS }, (_, i) => i + 1).join(),
  'Raster enthält jedes Türchen 1–24 genau einmal',
);
check(adventToday(day('2026-11-30')) === 0 && adventToday(day('2026-12-27')) === 0, 'außerhalb des Advents kein Türchen');
check(adventToday(day('2026-12-01')) === 1 && adventToday(day('2026-12-11')) === 11, 'am 11. Dezember ist Türchen 11 dran');
check(adventToday(day('2026-12-25')) === 24 && adventToday(day('2026-12-26')) === 24, 'an den Feiertagen sind alle offen');
check(
  !doorLocked(3, day('2026-12-11')) && !doorLocked(11, day('2026-12-11')) && doorLocked(12, day('2026-12-11')),
  'Vergangene und heutige Türchen gehen auf, morgige nicht',
);
let st = { opened: [] as number[], done: [] as number[] };
check(adventStatus(st, day('2026-12-11')).kind === 'wartet', 'Karte: Türchen wartet');
st = openDoor(st, 11);
check(adventStatus(st, day('2026-12-11')).kind === 'offen', 'Karte: Türchen offen');
st = setDone(st, 11, true);
const g = adventStatus(st, day('2026-12-11'));
check(g.kind === 'geschafft' && g.next === 12, 'Karte: geschafft, morgen Türchen 12');
st = setDone(st, 11, false);
check(!st.done.includes(11) && st.opened.includes(11), 'Zurücknehmen lässt das Türchen offen');
st = setDone(setDone(st, 3, true), 3, true);
check(st.done.filter((x) => x === 3).length === 1 && st.opened.includes(3), 'Doppelt geschafft zählt einmal, Nachholen öffnet mit');
check(adventStatus(st, day('2026-12-25')).kind === 'weihnachten', 'Am 25. Dezember: Frohe Weihnachten');
const w = adventStatus(setDone(st, 24, true), day('2026-12-24'));
check(w.kind === 'weihnachten' && w.done === 2, 'Heiligabend geschafft: Frohe Weihnachten mit Zahl');

console.log('Karnevalstage und Narrenkappe');
check(carnivalDay(day('2027-02-04')) === 0 && carnivalDay(day('2027-02-08')) === 4, 'Weiberfastnacht ist Tag 0, Rosenmontag Tag 4');
check(carnivalDay(day('2027-02-09')) === 5 && carnivalDay(day('2027-02-10')) === null, 'Faschingsdienstag Tag 5, Aschermittwoch keiner');
check(carnivalDay(day('2026-11-11T11:15')) === -1, '11.11. ist der Auftakt');
check(accessoryFor(feastState(day('2027-02-08'), { on: true, chosen: std })) === 'narrenkappe', 'Noppi trägt im Karneval die Narrenkappe');
check(accessoryFor(feastState(day('2027-02-20'), { on: true, chosen: [...std, 'ramadan'] })) === null, 'im Ramadan keine Verkleidung');

console.log('Ramadan-Kalender');
check(
  [...RAMADAN_ORDER].sort((a, b) => a - b).join() === Array.from({ length: RAMADAN_DOORS }, (_, i) => i + 1).join(),
  'Raster enthält jedes Türchen 1–30 genau einmal',
);
const r1 = ramadanDay(day('2027-02-08'));
check(r1?.year === 1448 && r1.day === 1 && !r1.fest, '8. Februar 2027: Ramadan 1448, Türchen 1');
check(ramadanDay(day('2027-02-07')) === null, 'am Vortag noch kein Kalender');
const r29 = ramadanDay(day('2027-03-08'));
check(r29?.day === 29 && !r29.fest, '8. März 2027: Türchen 29 (der Monat hat 29 Tage)');
const rf = ramadanDay(day('2027-03-09'));
check(rf?.day === 30 && rf.fest, 'Zuckerfest: alle 30 Türchen offen, auch Türchen 30');
check(
  ramadanDay(day('2027-03-11'))?.fest === true && ramadanDay(day('2027-03-12')) === null,
  'drei Tage Zuckerfest, dann ist der Kalender weg',
);
check(
  ramadanDay(day('2030-12-26'))?.year === 1452 && ramadanDay(day('2030-01-05'))?.year === 1451,
  '2030 zwei Ramadane mit eigenem Kalender',
);
let rs = { opened: [] as number[], done: [] as number[] };
check(ramadanStatus(rs, 5, false).kind === 'wartet', 'Karte: Türchen wartet');
rs = setDone(rs, 5, true);
const rg = ramadanStatus(rs, 5, false);
check(rg.kind === 'geschafft' && rg.next === 6, 'Karte: geschafft, morgen Türchen 6');
check(ramadanStatus(setDone(rs, 30, true), 30, false).kind === 'fertig', 'Türchen 30 geschafft: fertig');
const rfest = ramadanStatus(rs, 30, true);
check(rfest.kind === 'fest' && rfest.done === 1, 'Zuckerfest mit Zahl der geschafften Aufgaben');
const mem: Record<string, string> = {};
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem[k] ?? null,
  setItem: (k: string, v: string) => void (mem[k] = v),
  removeItem: (k: string) => void delete mem[k],
} as Storage;
writeRamadan(1448, { opened: [1, 2], done: [2] });
check(readRamadan(1448).done.join() === '2' && readRamadan(1449).opened.length === 0, 'jedes Jahr ein eigener Kalender');
mem['bs-ramadan-1450'] = JSON.stringify({ opened: [1, 99, 'x', 3.5], done: [0, 2] });
const bad = readRamadan(1450);
check(bad.opened.join() === '1' && bad.done.join() === '2', 'ungültige Türchen werden verworfen');
mem['bs-ramadan-1451'] = '{kaputt';
check(readRamadan(1451).opened.length === 0, 'kaputter Eintrag: neu anfangen');

console.log('Ostereier-Suche und Zuckerfest');
check(easterDay(day('2027-03-20')) === null && easterDay(day('2027-03-21')) === 0, 'Osterzeit 2027 beginnt am Palmsonntag (21. März)');
check(easterDay(day('2027-03-28')) === 7 && easterDay(day('2027-03-29')) === 8, 'Ostersonntag ist Tag 7, Ostermontag Tag 8');
check(easterDay(day('2027-03-30')) === null, 'danach keine Eiersuche mehr');
check(accessoryFor(feastState(day('2027-03-25'), { on: true, chosen: std })) === 'hasenohren', 'Noppi trägt zu Ostern Hasenohren');
check(EGGS === 5 && new Set(EGG_SPOTS).size === 5, 'fünf verschiedene Verstecke');
let eggs = addEgg([], 'statistik');
eggs = addEgg(eggs, 'laden');
eggs = addEgg(eggs, 'statistik');
check(eggs.join() === 'laden,statistik', 'jedes Ei zählt einmal, in fester Reihenfolge');
check(nextEgg(eggs) === 'steine' && nextEgg([...EGG_SPOTS]) === null, 'Tipp für das nächste Versteck, keiner wenn alle gefunden');
writeEggs(2027, eggs);
check(readEggs(2027).join() === 'laden,statistik' && readEggs(2028).length === 0, 'jedes Jahr eine eigene Suche');
mem['bs-eier-2029'] = JSON.stringify(['sticker', 'quatsch', 'sticker', 3]);
check(readEggs(2029).join() === 'sticker', 'Unbekanntes und Doppeltes wird verworfen');
mem['bs-eier-2030'] = '{kaputt';
check(readEggs(2030).length === 0, 'kaputter Eintrag: neu suchen');
check(eidDay(day('2027-03-08')) === null && eidDay(day('2027-03-09')) === 1, 'Zuckerfest 2027 beginnt am 9. März');
check(eidDay(day('2027-03-11')) === 3 && eidDay(day('2027-03-12')) === null, 'drei Festtage');
const z = feastState(day('2027-03-10'), { on: true, chosen: [...std, 'zuckerfest'] });
check(z.feasts.join() === 'zuckerfest' && z.season === 'fruehling', 'Zuckerfest im Frühling');

console.log('Paket 5: Sommer, Herbst, Halloween, Chanukka-Abende, Opferfest');
check(
  chanukkaNight(day('2026-12-03')) === null && chanukkaNight(day('2026-12-04')) === 1 && chanukkaNight(day('2026-12-05')) === 2,
  'Chanukka 2026: am 4. Dezember brennt abends die erste Kerze',
);
check(
  chanukkaNight(day('2026-12-11')) === 8 && chanukkaNight(day('2026-12-12')) === 8 && chanukkaNight(day('2026-12-13')) === null,
  'achter Abend am 11. Dezember, am letzten Tag bleiben alle acht stehen',
);
check(
  chanukkaNight(day('2027-12-24')) === 1 && chanukkaNight(day('2027-12-28')) === 5,
  'Chanukka 2027: Heiligabend erste Kerze, 28. Dezember fünf',
);
const c0 = candleState(3, 0);
check(!c0.shamash && c0.candles.length === 3 && c0.candles.every((c) => !c.on), 'dritter Abend, noch nichts angezündet');
const c1 = candleState(3, 1);
check(c1.shamash && c1.candles.every((c) => !c.on), 'zuerst die Helferkerze');
const c2 = candleState(3, 2);
check(c2.candles.map((c) => c.on).join() === 'false,false,true', 'dann die neueste Kerze (links), weiter nach rechts');
const c4 = candleState(3, 4);
check(
  c4.candles.every((c) => c.on),
  'nach Helferkerze und drei Kerzen brennt alles',
);
check(candleState(8, 9).candles.length === 8 && candleState(8, 9).candles.every((c) => c.on), 'achter Abend: alle acht Kerzen');
check(
  halloweenDay(day('2027-10-23')) === null && halloweenDay(day('2027-10-24')) === 0 && halloweenDay(day('2027-10-31')) === 7,
  'Halloween-Woche 24. bis 31. Oktober (Tag 0 bis 7)',
);
check(halloweenDay(day('2027-11-01')) === null, 'am 1. November ist Halloween vorbei');
check(opferfestDay(day('2027-05-15')) === null && opferfestDay(day('2027-05-16')) === 1, 'Opferfest 2027 beginnt am 16. Mai');
check(opferfestDay(day('2027-05-19')) === 4 && opferfestDay(day('2027-05-20')) === null, 'vier Festtage');
const o = feastState(day('2027-05-17'), { on: true, chosen: [...std, 'opferfest'] });
check(o.feasts.join() === 'opferfest' && o.season === 'fruehling', 'Opferfest im Frühling, nur wenn gewählt');
check(feastState(day('2027-05-17'), { on: true, chosen: std }).feasts.length === 0, 'ohne Wahl kein Opferfest');
check(accessoryFor(feastState(day('2027-07-15'), { on: true, chosen: std })) === 'sonnenbrille', 'Noppi trägt im Sommer die Sonnenbrille');
check(accessoryFor(feastState(day('2027-07-15'), { on: true, chosen: ['advent'] })) === null, 'ohne Jahreszeiten keine Sonnenbrille');
check(accessoryFor(feastState(day('2027-10-28'), { on: true, chosen: std })) === 'hexenhut', 'Noppi trägt an Halloween den Hexenhut');
check(accessoryFor(feastState(day('2027-09-20'), { on: true, chosen: std })) === null, 'im Herbst sonst nichts auf dem Kopf');
check(accessoryFor(feastState(day('2027-12-06'), { on: true, chosen: std })) === 'muetze', 'am Nikolaustag die Mütze');
check(
  seasonOf(day('2027-06-01')) === 'sommer' && seasonOf(day('2027-08-31')) === 'sommer' && seasonOf(day('2027-09-01')) === 'herbst',
  'Sommer Juni bis August',
);

if (failures) {
  console.log(`\n${failures} Fehler.`);
  process.exit(1);
}
console.log('\nAlles in Ordnung.');
