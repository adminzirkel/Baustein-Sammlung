// Test des Jahresrückblicks (Zeitraum, neue Sets, Bauzeit, Lieblingshersteller, Sticker) und der Geburtstage.
// Ausführen: npm run test:review
declare const process: { exit(code: number): never };
declare const globalThis: { localStorage?: unknown };

// kleiner Ersatz für localStorage (Node hat keinen)
const mem = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};

import type { BrickSet, Instruction } from '../src/types';
import { acquiredYear, computeReview, reviewWindow, reviewYear } from '../src/lib/review';
import {
  addBirthday,
  birthdaysOn,
  cleanName,
  collectionAge,
  mergeBirthdayBackup,
  newBirthdaysIn,
  readBirthdays,
  removeBirthday,
} from '../src/lib/birthdays';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}

const ms = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const set = (id: string, extra: Partial<BrickSet>): BrickSet => ({
  id,
  manufacturerId: 'lego',
  setNumber: id,
  name: 'Set ' + id,
  status: 'ovp',
  scale: 'system',
  createdAt: ms(2026, 3, 1),
  updatedAt: ms(2026, 3, 1),
  ...extra,
});
const ins = (id: string, setId: string, buildMs: number, startedAt?: number): Instruction => ({
  id,
  setId,
  title: id,
  fileId: 'f',
  fileName: 'f.pdf',
  fileSize: 1,
  pageCount: 1,
  method: 'text',
  pages: [],
  progress: { page: 0, idx: 0 },
  buildMs,
  startedAt,
  createdAt: 1,
  updatedAt: 1,
});

console.log('Zeitraum');
check(reviewWindow(new Date(2026, 11, 25)) === null, '25.12. noch kein Rückblick');
check(reviewWindow(new Date(2026, 11, 26)) === 2026, '26.12. Rückblick auf 2026');
check(reviewWindow(new Date(2026, 11, 31)) === 2026, '31.12. Rückblick auf 2026');
check(reviewWindow(new Date(2027, 0, 1)) === 2026, '1.1.2027 Rückblick auf 2026');
check(reviewWindow(new Date(2027, 0, 6)) === 2026, '6.1.2027 Rückblick auf 2026');
check(reviewWindow(new Date(2027, 0, 7)) === null, '7.1. vorbei');
check(reviewYear(new Date(2026, 5, 1)).sofar && reviewYear(new Date(2026, 5, 1)).year === 2026, 'im Juni: laufendes Jahr bisher');

console.log('Kaufdatum vor Anlegedatum');
check(acquiredYear(set('x', { purchaseDate: '2024-05-02', createdAt: ms(2026, 1, 3) })) === 2024, 'Kaufdatum zählt');
check(acquiredYear(set('x', { createdAt: ms(2025, 8, 3) })) === 2025, 'ohne Kaufdatum: angelegt');

console.log('Rechnung');
const sets: BrickSet[] = [
  set('a', { pieces: 1200, builtAt: '2026-11-02' }),
  set('b', { manufacturerId: 'bluebrixx', pieces: 800 }),
  set('c', { manufacturerId: 'bluebrixx', pieces: 400, purchaseDate: '2026-02-10' }),
  set('d', { manufacturerId: 'lego', pieces: 300, purchaseDate: '2023-01-01', builtAt: '2026-01-15' }),
  set('w', { status: 'wunsch', pieces: 5000 }),
  set('alt', { createdAt: ms(2025, 6, 1), pieces: 9999 }),
];
const instructions = [
  ins('i1', 'a', 3 * 3600_000, ms(2026, 10, 1)),
  ins('i2', 'd', 2 * 3600_000, ms(2024, 1, 1)),
  ins('i3', 'alt', 5 * 3600_000, ms(2025, 6, 2)),
  ins('i4', 'w', 9 * 3600_000, ms(2026, 6, 2)),
];
const r = computeReview(sets, instructions, 2026, { 'sets-1': 1, 'sets-5': ms(2026, 12, 27), 'x-alt': ms(2025, 5, 5) });
check(r.newSets === 3, 'drei neue Sets (ohne Wunsch, ohne altes Kaufdatum, ohne Vorjahr)');
check(r.newPieces === 2400, 'Teile der neuen Sets');
check(r.towerM === 23, 'Turm: 2400 Steine × 9,6 mm ≈ 23 m');
check(r.built === 2, 'zwei Sets in diesem Jahr fertig gebaut');
check(r.buildMs === 5 * 3600_000, 'Bauzeit: begonnen oder fertig in diesem Jahr, ohne Wunsch-Sets');
check(r.favourite?.id === 'bluebrixx' && r.favourite.sets === 2, 'Lieblingshersteller mit den meisten neuen Sets');
check(r.biggest?.id === 'a' && r.biggest.pieces === 1200, 'größtes neues Set');
check(r.stickers === 1, 'nur Sticker aus diesem Jahr (ohne die schon vorher verdienten)');
check(!r.empty, 'Jahr ist nicht leer');

const tie = computeReview([set('l', { pieces: 100 }), set('m', { manufacturerId: 'cada', pieces: 900 })], [], 2026);
check(tie.favourite?.id === 'cada', 'Gleichstand: Hersteller mit mehr Teilen');

const leer = computeReview(sets, instructions, 2022);
check(leer.empty && leer.favourite === null && leer.biggest === null && leer.towerM === 0, 'ruhiges Jahr ist leer');

console.log('Geburtstage');
check(addBirthday('  Lena  ', 12, 3)?.name === 'Lena', 'Name wird bereinigt');
check(addBirthday('Tom', 29, 2) !== null, '29. Februar ist erlaubt');
check(addBirthday('Mia', 31, 4) === null, '31. April wird abgelehnt');
check(addBirthday('   ', 1, 1) === null, 'leerer Name wird abgelehnt');
check(cleanName('x'.repeat(50)).length === 30, 'Name höchstens 30 Zeichen');
check(readBirthdays().length === 2, 'zwei Geburtstage gespeichert');
check(
  birthdaysOn(new Date(2027, 2, 12))
    .map((b) => b.name)
    .join() === 'Lena',
  'Lena am 12. März',
);
check(
  birthdaysOn(new Date(2027, 1, 28))
    .map((b) => b.name)
    .join() === 'Tom',
  '29.2. wird im Nicht-Schaltjahr am 28.2. gefeiert',
);
check(birthdaysOn(new Date(2028, 1, 28)).length === 0 && birthdaysOn(new Date(2028, 1, 29)).length === 1, 'im Schaltjahr am 29.2.');
mem.set('bs-geburtstage', '[{"name":"Ok","day":1,"month":1},{"name":"<b>","day":40,"month":1},"kaputt",{"day":1}]');
check(readBirthdays().length === 1, 'kaputte Einträge werden übergangen');
mem.delete('bs-geburtstage');
addBirthday('Lena', 12, 3);
const tom = addBirthday('Tom', 29, 2)!;
removeBirthday(tom.id);
check(
  readBirthdays()
    .map((b) => b.name)
    .join() === 'Lena',
  'Entfernen',
);
const backup = [
  { name: 'lena', day: 12, month: 3 },
  { name: 'Oma', day: 5, month: 9 },
  { name: 'Oma', day: 5, month: 9 },
  { name: '', day: 1, month: 1 },
];
check(newBirthdaysIn(backup) === 1, 'Sicherung: ein neuer Geburtstag (gleicher Name und Tag zählt als vorhanden)');
check(mergeBirthdayBackup(backup) === 1 && readBirthdays().length === 2, 'Sicherung einspielen ergänzt nur Fehlendes');
check(mergeBirthdayBackup('unsinn') === 0, 'unsinnige Sicherung wird ignoriert');

console.log('Geburtstag der Sammlung');
check(collectionAge(new Date(2027, 2, 12), '2025-03-12') === 2, 'wird 2 Jahre alt');
check(collectionAge(new Date(2025, 2, 12), '2025-03-12') === null, 'am ersten Tag noch kein Geburtstag');
check(collectionAge(new Date(2027, 2, 13), '2025-03-12') === null, 'nur am Jahrestag');
check(collectionAge(new Date(2027, 1, 28), '2024-02-29') === 3, 'Schaltjahr-Start: im Nicht-Schaltjahr am 28.2.');
check(collectionAge(new Date(2027, 2, 12), null) === null, 'ohne Sets kein Geburtstag');

if (failures) {
  console.log(`\n${failures} Fehler.`);
  process.exit(1);
}
console.log('\nAlles in Ordnung.');
