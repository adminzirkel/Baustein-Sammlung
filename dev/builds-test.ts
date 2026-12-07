// Test der Bauvorschläge: Steine mehrerer Sets zusammenlegen und mit Bauideen vergleichen.
// Ausführen: npm run test:builds
declare const process: { exit(code: number): never };
import { buildCandidates, buildPool, cachedMocParts, checkBuild, loadMocParts, missingCsv, missingText } from '../src/lib/builds';
import { memoryStore } from '../src/lib/db';
import type { PartLot, PartsList } from '../src/types';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}

const lot = (part: string, colorId: number, qty: number, extra: Partial<PartLot> = {}): PartLot => ({
  part,
  name: `Teil ${part}`,
  colorId,
  color: { 4: 'Red', 1: 'Blue', 15: 'White', 0: 'Black', 14: 'Yellow' }[colorId] ?? 'Gray',
  rgb: 'C91A09',
  qty,
  ...extra,
});
const list = (setId: string, lots: PartLot[], alternates: PartsList['alternates'] = []): PartsList => ({
  id: setId,
  setId,
  source: 'rebrickable',
  setNum: setId + '-1',
  lots,
  alternates,
  fetchedAt: 1,
  updatedAt: 1,
});

const A = list(
  'A',
  [lot('3001', 4, 4), lot('3001', 1, 2), lot('3003', 15, 10)],
  [
    { setNum: 'MOC-1', name: 'Kleines Haus', pieces: 26 },
    { setNum: 'MOC-2', name: 'Riesenburg', pieces: 400 },
  ],
);
const B = list(
  'B',
  [lot('3001', 4, 2), lot('3020', 0, 5, { spare: 1 })],
  [
    { setNum: 'MOC-1', name: 'Kleines Haus', pieces: 26 },
    { setNum: 'MOC-3', name: 'Auto', pieces: 12 },
  ],
);
const MOC1 = [lot('3001', 4, 7), lot('3003', 15, 10), lot('3020', 0, 6), lot('3062', 14, 3), lot('3070', 4, 0, { spare: 2 })];

async function main() {
  console.log('1. Steine zusammenlegen');
  const { pool, total } = buildPool([A, B]);
  check(total === 24, 'alle Steine beider Sets, Ersatzteile mitgezählt (24)');
  check(pool.get('3001|4')?.qty === 6 && pool.get('3001|4')?.sets.length === 2, 'rote 2x4-Steine aus beiden Sets zusammen (6)');

  console.log('2. Modell prüfen');
  const r = checkBuild(MOC1, pool);
  check(r.need === 26 && r.have === 22 && r.missingQty === 4, 'braucht 26, 22 da, 4 fehlen (Ersatzteile des Modells zählen nicht)');
  check(
    r.missing.length === 2 &&
      r.missing[0].part === '3062' &&
      r.missing[0].qty === 3 &&
      r.missing[1].part === '3001' &&
      r.missing[1].qty === 1,
    'Fehlliste: 3× 3062, 1× roter 3001',
  );
  check(r.otherColor === 1 && r.missing[1].otherColor === 1 && r.missing[0].otherColor === 0, 'fehlender roter Stein ist in Blau da');
  const from = Object.fromEntries(r.fromSets.map((f) => [f.setId, f.qty]));
  check(
    from.A === 14 && from.B === 8 && r.fromSets[0].setId === 'A',
    'Steine kommen aus beiden Sets (A 14, B 8) – das ist die Kombination',
  );
  const onlyA = checkBuild(MOC1, buildPool([A]).pool);
  check(onlyA.missingQty === 12 && onlyA.fromSets.length === 1, 'nur mit Set A fehlen 12 Teile');
  const again = checkBuild(MOC1, pool);
  check(again.have === 22 && pool.get('3001|4')?.qty === 6, 'Prüfung verändert den Steine-Vorrat nicht');
  const doubled = checkBuild([lot('3001', 4, 5), lot('3001', 4, 3)], pool);
  check(doubled.have === 6 && doubled.missingQty === 2, 'gleiches Teil zweimal im Modell: Vorrat wird nur einmal verbraucht');
  const swap = checkBuild([lot('3001', 14, 3), lot('3001', 15, 5)], pool);
  check(swap.have === 0 && swap.otherColor === 8, 'andere Farben: 8 rote/blaue 3001 als Ersatz');

  console.log('3. Bauideen auswählen');
  const cands = buildCandidates([A, B], total);
  check(cands.map((c) => c.setNum).join(',') === 'MOC-1,MOC-3', 'doppelte Idee zusammengefasst und vorn, zu große Riesenburg fällt weg');
  check(cands[0].from.join(',') === 'A,B', 'Idee kennt beide Sets, zu denen sie gehört');
  const alt = (setNum: string, pieces: number) => ({ setNum, name: setNum, pieces });
  const extra = [
    { setNum: '10698-1', alts: [alt('MOC-1', 20), alt('X-groß', 999), alt('X-klein', 5), alt('X-mittel', 25)] },
    { setNum: '11717-1', alts: [alt('X-mittel', 25), alt('X-null', 0)] },
  ];
  const withExtra = buildCandidates([A, B], total, extra);
  check(
    withExtra.map((c) => c.setNum).join(',') === 'MOC-1,MOC-3,X-klein,X-mittel',
    `fremde Ideen hinten, ohne Doppelte und zu große; mehr Teile als vorhanden zuletzt (${withExtra.map((c) => c.setNum).join(',')})`,
  );
  check(withExtra[2].via === '10698-1' && withExtra[2].from.length === 0 && !withExtra[0].via, 'fremde Idee merkt sich das LEGO-Set');
  check(
    buildCandidates([], 30, extra)
      .map((c) => c.setNum)
      .join(',') === 'X-mittel,MOC-1,X-klein',
    'auch ganz ohne eigene Bauideen',
  );

  console.log('4. Teilelisten laden und merken');
  const store = memoryStore();
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (url.includes('/lego/mocs/MOC-1/parts/'))
      return json({
        next: null,
        results: [
          {
            part: { part_num: '3001', name: 'Brick 2 x 4', part_img_url: 'https://cdn.rebrickable.com/3001.png', part_cat_id: 11 },
            color: { id: 4, name: 'Red', rgb: 'C91A09' },
            quantity: 7,
            is_spare: false,
          },
          {
            part: { part_num: '3062', name: 'Round Brick 1 x 1' },
            color: { id: 14, name: 'Yellow', rgb: 'F2CD37' },
            quantity: 3,
            is_spare: false,
          },
          {
            part: { part_num: '3062', name: 'Round Brick 1 x 1' },
            color: { id: 14, name: 'Yellow', rgb: 'F2CD37' },
            quantity: 1,
            is_spare: true,
          },
        ],
      });
    if (url.includes('/lego/mocs/MOC-3/parts/')) return json({ detail: 'Not found.' }, 404);
    return json({}, 500);
  }) as typeof fetch;
  const progress: number[] = [];
  const res = await loadMocParts(store, ['MOC-1', 'MOC-3'], 'k', (d) => progress.push(d));
  globalThis.fetch = realFetch;
  check(res.loaded === 1 && res.unavailable === 1 && res.failed === 0, 'eine Liste geladen, eine gibt Rebrickable nicht heraus');
  check(
    calls.every((c) => c.startsWith('https://rebrickable.com/api/v3/lego/mocs/')),
    'nur Abfragen an Rebrickable',
  );
  check(progress[progress.length - 1] === 2, 'Fortschritt bis zum Ende gemeldet');
  const cache = await cachedMocParts(store, ['MOC-1', 'MOC-3', 'MOC-9']);
  const m1 = cache.get('MOC-1');
  check(
    m1?.length === 2 && m1[0].qty === 7 && m1[1].qty === 3 && m1[0].img?.endsWith('3001.png'),
    'gemerkt: Teile und Mengen, Ersatzteile getrennt',
  );
  check(m1 !== undefined && !('cat' in (m1![0] as object)), 'nur nötige Felder gespeichert');
  check(cache.get('MOC-3') === null && !cache.has('MOC-9'), 'nicht verfügbar wird gemerkt, unbekannt bleibt offen');

  console.log('5. Fehlliste weitergeben');
  const text = missingText('Kleines Haus', r.missing, (c) => (c === 'Yellow' ? 'Gelb' : c));
  check(text.startsWith('Fehlende Teile für „Kleines Haus“:') && text.includes('3× Teil 3062 – Gelb (3062)'), 'Text mit deutscher Farbe');
  const csv = missingCsv([...r.missing, { ...r.missing[0], part: 'x"1,2', qty: 1 }]);
  check(
    csv.split('\n')[0] === 'Part,Color,Quantity' && csv.includes('\n3062,14,3\n') && csv.includes('"x""1,2",14,1'),
    'CSV für Rebrickable, Sonderzeichen maskiert',
  );

  console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
