// Test „Teileliste aus der Anleitung lesen“: Seitenanalyse an einer gezeichneten Testseite,
// Farbzuordnung, Bilderkennung (mit nachgebautem Dienst) und Zwischenstand.
// Ausführen: npm run test:reader
declare const process: { exit(code: number): never };
import { recognizePart, partCategory, toLot, BrickognizeError, type BgResult } from '../src/lib/brickognize';
import { buildPool, checkBuild } from '../src/lib/builds';
import { colorByName, deltaE, rbColors, searchColors } from '../src/lib/colors';
import {
  colorDoubt,
  colorOptions,
  draftDoubts,
  draftLots,
  draftState,
  draftToList,
  refreshColors,
  suggestedColor,
  withResult,
  type DraftPart,
  type PartsDraft,
} from '../src/lib/partsDraft';
import { basePart } from '../src/lib/partnum';
import type { DigitTemplate, Img } from '../src/pdf/layout';
import { cropSpot, findQtyLabels, locateParts, pickPartsRun, spotColor } from '../src/pdf/partsPage';
import { digitTemplates, markTemplates } from '../src/pdf/templates';
import type { PartLot, PartsList } from '../src/types';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}

// --- Testseite zeichnen: Teile als farbige Kästen mit Umriss, darunter Mengen wie „12x“ ---
const W = 1000,
  H = 1000;
const page: Img = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(255) };
function rect(x0: number, y0: number, x1: number, y1: number, rgb: [number, number, number]) {
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
      const i = (y * W + x) * 4;
      page.data[i] = rgb[0];
      page.data[i + 1] = rgb[1];
      page.data[i + 2] = rgb[2];
    }
}
function part(x0: number, y0: number, x1: number, y1: number, rgb: [number, number, number]) {
  rect(x0, y0, x1, y1, [20, 20, 20]);
  rect(x0 + 2, y0 + 2, x1 - 2, y1 - 2, rgb);
}
/** Zeichen aus dem Vergleichsmuster nachzeichnen (Zellen mit genug Fläche werden schwarz). */
function glyph(t: DigitTemplate, x: number, y: number, h: number): number {
  const w = Math.round(t.ar * h);
  for (let gy = 0; gy < 16; gy++)
    for (let gx = 0; gx < 12; gx++) {
      if (t.v[gy * 12 + gx] < 0.4) continue;
      rect(
        x + Math.floor((gx * w) / 12),
        y + Math.floor((gy * h) / 16),
        x + Math.ceil(((gx + 1) * w) / 12),
        y + Math.ceil(((gy + 1) * h) / 16),
        [0, 0, 0],
      );
    }
  return w;
}
const DH = 30;
function label(text: string, x: number, bottom: number) {
  const digits = digitTemplates().slice(0, 10);
  const mark = markTemplates()[0];
  for (const ch of text) {
    if (ch === 'x') x += glyph(mark, x, bottom - Math.round(mark.hr * DH), Math.round(mark.hr * DH)) + 4;
    else x += glyph(digits[+ch], x, bottom - DH, DH) + 4;
  }
}
const TAN: [number, number, number] = [149, 138, 115];
const GREEN: [number, number, number] = [75, 159, 74];
part(60, 60, 220, 140, TAN);
label('12x', 60, 180);
part(320, 40, 420, 160, GREEN);
label('3x', 320, 200);
part(60, 260, 300, 330, TAN);
label('124x', 60, 370);
part(560, 300, 600, 340, GREEN);
rect(570, 310, 590, 330, [30, 30, 30]); // dunkle Noppe auf dem Teil
label('1x', 560, 380);
// schwarzes Teil: dunkle Fläche mit hellen Kanten wie in BlueBrixx-Zeichnungen
part(700, 60, 860, 160, [14, 14, 18]);
rect(705, 64, 855, 66, [190, 190, 190]);
rect(705, 64, 707, 155, [190, 190, 190]);
label('6x', 700, 200);
label('17', 900, 960); // Seitenzahl ohne „x“

async function main() {
  console.log('1. Mengenangaben lesen');
  const labels = findQtyLabels(page, digitTemplates(), markTemplates());
  const qtys = labels.map((l) => l.qty).sort((a, b) => a - b);
  check(JSON.stringify(qtys) === '[1,3,6,12,124]', `fünf Mengen gelesen (${qtys.join(', ')})`);
  check(!labels.some((l) => l.qty === 17), 'Seitenzahl ohne „x“ wird nicht als Menge gelesen');

  console.log('2. Teile zuordnen und ausschneiden');
  const res = locateParts(page, labels);
  const spotOf = (q: number) => res.spots.find((s) => s.label.qty === q)!;
  const inside = (q: number, x: number, y: number) => {
    const b = spotOf(q).box;
    return !!b && b.x0 <= x && b.x1 >= x && b.y0 <= y && b.y1 >= y;
  };
  check(inside(12, 140, 100) && inside(3, 370, 100) && inside(124, 180, 295) && inside(1, 580, 320), 'jede Menge gehört zum Teil darüber');
  check(!inside(12, 370, 100) && !inside(124, 140, 100), 'Nachbarteile gehören nicht dazu');
  check(res.coverage > 0.95, `fast alles auf der Seite gehört zu einer Menge (${res.coverage.toFixed(2)})`);
  const crop = cropSpot(page, res, spotOf(124))!;
  const px = (x: number, y: number) => Array.from(crop.data.slice((y * crop.width + x) * 4, (y * crop.width + x) * 4 + 3));
  check(crop && px(0, 0).every((v) => v === 255), 'Ausschnitt hat weißen Rand');
  const mid = px(crop.width >> 1, crop.height >> 1);
  check(Math.abs(mid[0] - TAN[0]) < 8 && Math.abs(mid[2] - TAN[2]) < 8, 'Ausschnitt zeigt das Teil in seiner Farbe');
  const big = cropSpot(page, res, spotOf(124), 64)!;
  check(Math.max(big.width, big.height) === 64, 'große Ausschnitte werden verkleinert');

  console.log('3. Seiten der Teileliste wählen');
  const pc = (page: number, count: number, lh: number) => ({ page, count, lh });
  // LEGO: Rückseite mit einem falschen Treffer in anderer Größe, davor vier Listenseiten
  const legoRun = pickPartsRun([pc(143, 1, 30), pc(142, 22, 14), pc(141, 25, 14), pc(140, 24, 15), pc(139, 20, 14)]).map((p) => p.page);
  check(JSON.stringify(legoRun) === '[139,140,141,142]', `Rückseite fällt weg (${legoRun.join(',')})`);
  // Bauschritte mit größeren Mengenangaben vor der Liste
  const bb = pickPartsRun([pc(10, 4, 21), pc(11, 6, 21), pc(12, 60, 14), pc(13, 1, 14), pc(14, 30, 14)]).map((p) => p.page);
  check(JSON.stringify(bb) === '[12,13,14]', `Bauschritte davor fallen weg (${bb.join(',')})`);
  check(pickPartsRun([]).length === 0, 'ohne Kandidaten keine Seiten');

  console.log('4. Farben');
  check(colorByName('Dark Tan')?.id === 28 && colorByName('dark tan')?.id === 28, 'BrickLink-Name → Rebrickable-Farbe');
  check(colorByName('Satin Trans-Clear')?.name === 'Opal Trans-Clear', '„Satin“ heißt bei Rebrickable „Opal“');
  check(
    colorByName('Lilac')?.name === 'Lavender' && colorByName('Gibt es nicht') === undefined,
    'Ersatznamen, unbekannte Farbe bleibt offen',
  );
  check(rbColors()[0].name === 'Black' && rbColors().length > 200, 'Farbtabelle nach Häufigkeit');

  console.log('5. Bilderkennung (nachgebauter Dienst)');
  const answer = {
    listing_id: 'x',
    bounding_box: {},
    items: [
      {
        id: '3070',
        name: 'Tile 1 x 1',
        img_url: 'https://storage.googleapis.com/x/3070.webp',
        score: 0.86,
        category: 'Tile',
        type: 'part',
      },
      { id: '3069', name: 'Tile 1 x 2', img_url: 'javascript:alert(1)', score: 0.38 },
    ],
    colors: [
      { id: '69', name: 'Dark Tan', score: 0.84 },
      { id: '2', name: 'Tan', score: 0.1 },
    ],
  };
  const calls: { url: string; body: unknown }[] = [];
  let busy = 1;
  const fakeFetch = (async (url: string, init: { body: unknown }) => {
    calls.push({ url, body: init.body });
    if (busy-- > 0) return new Response('', { status: 429, headers: { 'retry-after': '0.01' } });
    return new Response(JSON.stringify(answer), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await recognizePart(new Blob(['jpg'], { type: 'image/jpeg' }), undefined, fakeFetch);
  check(calls.length === 2, 'bei Überlastung einmal wiederholt');
  check(
    calls[0].url.startsWith('https://api.brickognize.com/predict/parts/?') && calls[0].url.includes('predict_color=true'),
    'richtige Adresse mit Farberkennung',
  );
  check(calls[0].body instanceof FormData && (calls[0].body as FormData).get('query_image') instanceof Blob, 'nur das Bild wird geschickt');
  check(
    r.items.length === 2 && r.items[0].img?.startsWith('https://') && r.items[1].img === undefined,
    'Treffer gelesen, unsichere Bildadresse verworfen',
  );
  let err: unknown;
  try {
    await recognizePart(new Blob(['x']), undefined, (async () => new Response('', { status: 400 })) as unknown as typeof fetch);
  } catch (e) {
    err = e;
  }
  check(err instanceof BrickognizeError && /400/.test((err as Error).message), 'Fehler des Dienstes wird verständlich gemeldet');
  const lot = toLot(r.items[0], r.colors[0], 5);
  check(
    lot.part === '3070' && lot.colorId === 28 && lot.color === 'Dark Tan' && lot.rgb === '958A73' && lot.qty === 5 && lot.cat === 19,
    'Teileposten mit Rebrickable-Farbe und Kategorie',
  );
  check(toLot(r.items[0], { id: '0', name: 'Mondfarbe', score: 1 }, 1).colorId === -1, 'unbekannte Farbe wird als unbekannt gespeichert');
  check(
    partCategory('Slope, Curved 2 x 1') === 37 && partCategory('Plate, Round 1 x 1') === 21 && partCategory('Brick 1 x 1') === 11,
    'Kategorien aus dem Namen',
  );
  check(
    basePart('3070b') === '3070' && basePart('3001') === '3001' && basePart('3626pb12') === '3626pb12',
    'Formvarianten zusammengefasst, Drucke nicht',
  );

  console.log('6. Zwischenstand und Liste');
  const res2: BgResult = {
    items: [{ id: '3005', name: 'Brick 1 x 1', score: 0.85 }],
    colors: [{ id: '48', name: 'Sand Green', score: 0.7 }],
  };
  const unsure: BgResult = {
    items: [
      { id: '3069', name: 'Tile 1 x 2', score: 0.62 },
      { id: '3069a', name: 'Tile 1 x 2 alt', score: 0.58 },
    ],
    colors: [{ id: '1', name: 'White', score: 0.5 }],
  };
  const base = (id: string, qty: number): DraftPart => ({ id, page: 1, qty, conf: 0.8, crop: new Blob(['x']), item: 0 });
  const parts: DraftPart[] = [
    withResult(base('a', 10), r),
    withResult(base('b', 3), { ...r, items: [{ ...r.items[0], id: '3070b' }] }),
    withResult(base('c', 2), res2),
    withResult(base('d', 4), unsure),
    base('e', 1),
    { ...base('f', 7), crop: undefined },
    { ...withResult(base('g', 9), res2), removed: true },
  ];
  check(parts[0].colorId === 28 && suggestedColor(unsure) === 15, 'Farbvorschlag vorbelegt');
  const close: BgResult = {
    items: [],
    colors: [
      { id: '110', name: 'Bright Light Orange', score: 0.4 },
      { id: '115', name: 'Pearl Gold', score: 0.35 },
    ],
  };
  check(
    suggestedColor(close) === 191 && suggestedColor(close, 'C08F23') === 297,
    'bei knappen Vorschlägen entscheidet die gemessene Farbe',
  );
  check(
    suggestedColor({ ...close, colors: [{ ...close.colors[0], score: 0.8 }, close.colors[1]] }, 'C08F23') === 191,
    'sicherer Vorschlag bleibt',
  );
  check(spotColor(page, res, spotOf(124))?.join(',') === TAN.join(','), 'Farbe der Zeichnung gemessen');
  check(spotColor(page, res, spotOf(1))?.join(',') === GREEN.join(','), 'dunkle Noppe verfälscht die Farbe nicht');
  const black = spotColor(page, res, spotOf(6));
  check(!!black && Math.max(...black) < 40, `schwarzes Teil wird schwarz gemessen, nicht nach seinen hellen Kanten (${black?.join(',')})`);
  check(
    draftState(parts[0]) === 'ok' &&
      draftState(parts[3]) === 'unsicher' &&
      draftState(parts[4]) === 'offen' &&
      draftState(parts[5]) === 'fehlt',
    'Zustände: sicher, bitte prüfen, offen, ohne Bild',
  );
  check(draftState({ ...parts[3], item: 1 }) === 'ok', 'selbst gewählter Treffer gilt als geprüft');
  const lots = draftLots(parts);
  const tile = lots.find((l) => basePart(l.part) === '3070');
  check(lots.length === 3 && tile?.qty === 13, 'gleiche Teile zusammengezählt, Offenes und Entferntes weggelassen');
  const recolored = draftLots([{ ...parts[2], colorId: 4 }]);
  check(recolored[0].colorId === 4 && recolored[0].color === 'Red', 'gewählte Farbe wird übernommen');
  const draft: PartsDraft = { setId: 'S', insId: 'I', pages: [1], parts, createdAt: 1, updatedAt: 1 };
  const pl = draftToList(draft, '104367-1', 99);
  check(pl.source === 'anleitung' && pl.setNum === '104367-1' && pl.id === 'S' && pl.fetchedAt === 99, 'Teileliste mit Quelle „anleitung“');

  console.log('7. Farbwahl mit gemessener Farbe');
  check(
    Math.abs(deltaE([50, 2.6772, -79.7751], [50, 0, -82.7485]) - 2.0425) < 1e-3 &&
      Math.abs(deltaE([50, 2.5, 0], [73, 25, -18]) - 27.1492) < 1e-3,
    'Farbabstand nach CIEDE2000 (Referenzwerte)',
  );
  // Erkennung meint Gelb, die Zeichnung ist aber eindeutig braun (Rückmeldung aus der Praxis)
  const yellowish: BgResult = {
    items: [{ id: '3023', name: 'Plate 1 x 2', score: 0.9 }],
    colors: [
      { id: '3', name: 'Yellow', score: 0.55 },
      { id: '88', name: 'Reddish Brown', score: 0.3 },
      { id: '86', name: 'Light Bluish Gray', score: 0.1 },
    ],
  };
  const brownOpts = colorOptions(yellowish, '54240E');
  check(suggestedColor(yellowish, '54240E') === 70, 'braun gezeichnet → Rotbraun, auch wenn die Erkennung Gelb vorn sieht');
  check(!brownOpts.some((o) => o.id === 14 || o.id === 71), 'Gelb und Hellgrau tauchen bei einem braunen Teil nicht als Vorschlag auf');
  check(
    brownOpts.some((o) => o.id === 308) && brownOpts.length <= 6,
    `ähnliche Farben kommen dazu (${brownOpts.map((o) => o.id).join(',')})`,
  );
  check(suggestedColor(yellowish, 'FED52E') === 14, 'gelb gezeichnet → Gelb');
  const whiteBg: BgResult = {
    items: [],
    colors: [
      { id: '1', name: 'White', score: 0.68 },
      { id: '12', name: 'Trans-Clear', score: 0.35 },
    ],
  };
  check(suggestedColor(whiteBg, 'B1B1B1') === 15, 'weiße Teile wirken in der Zeichnung grau – Weiß bleibt');
  check(suggestedColor({ items: [], colors: [{ id: '11', name: 'Black', score: 0.7 }] }, '030813') === 0, 'schwarz gemessen → Schwarz');
  check(suggestedColor(yellowish, '0A0F18') === 0, 'schwarz gemessen schlägt eine falsche Erkennung');
  const darkTan: BgResult = {
    items: [],
    colors: [
      { id: '10', name: 'Dark Gray', score: 0.24 },
      { id: '2', name: 'Tan', score: 0.16 },
    ],
  };
  check(suggestedColor(darkTan, '948A72') === 28, 'unsichere Erkennung: die gemessene Farbe entscheidet (Dunkelbeige)');
  check(
    suggestedColor({ items: [], colors: [{ id: '69', name: 'Dark Tan', score: 0.84 }] }) === 28,
    'ohne gemessene Farbe zählt die Erkennung',
  );
  const pd = (rgb: string, r: BgResult): DraftPart => ({ id: 'x', page: 0, qty: 1, conf: 1, item: 0, rgb, result: r });
  const tileRes: BgResult = { items: [{ id: '3070', name: 'Tile 1 x 1', score: 0.9 }], colors: [{ id: '69', name: 'Dark Tan', score: 0.83 }] };
  check(!colorDoubt(pd('958A71', tileRes)) && draftState(pd('958A71', tileRes)) === 'ok', 'Erkennung und Zeichnung passen → kein Prüfhinweis');
  const knapp: BgResult = {
    ...tileRes,
    colors: [
      { id: '1', name: 'White', score: 0.5 },
      { id: '12', name: 'Trans-Clear', score: 0.43 },
    ],
  };
  check(JSON.stringify(draftDoubts(pd('CFCFCF', knapp))) === '["farbe"]', 'knapp zwischen Weiß und Durchsichtig → „Farbe prüfen“');
  check(draftState({ ...pd('CFCFCF', knapp), colorPicked: true, colorId: 15 }) === 'ok', 'selbst gewählte Farbe gilt als geprüft');
  check(JSON.stringify(draftDoubts({ ...pd('958A71', tileRes), conf: 0.2 })) === '["menge"]', 'unsichere Menge → „Menge prüfen“');
  const old: PartsDraft = {
    setId: 'S',
    insId: 'I',
    pages: [0],
    parts: [
      { ...pd('54240E', yellowish), colorId: 14 },
      { ...pd('54240E', yellowish), id: 'y', colorId: 1, colorPicked: true },
    ],
    createdAt: 1,
    updatedAt: 1,
  };
  const fresh = refreshColors(old);
  check(
    fresh.parts[0].colorId === 70 && fresh.parts[1].colorId === 1,
    'alter Zwischenstand: Farben neu vorbelegt, selbst gewählte bleiben',
  );

  console.log('8. Farbsuche');
  const names = (q: string) => searchColors(q).map((c) => c.name);
  check(
    names('braun')[0] === 'Brown' && names('braun').includes('Reddish Brown') && names('braun').includes('Dark Brown'),
    '„braun“ findet Braun zuerst, dann Rotbraun, Dunkelbraun',
  );
  check(names('grun').includes('Green') && names('GRÜN').includes('Dark Green'), 'Umlaute und Großschreibung egal');
  check(names('dunkel grün')[0] === 'Dark Green', 'mehrere Wörter');
  check(names('reddish brown')[0] === 'Reddish Brown', 'englische Namen gehen auch');
  check(
    names('weiss').includes('White') && names('xyzq').length === 0 && names('').length === rbColors().length,
    'ß = ss, keine Treffer, leere Suche zeigt alles',
  );

  console.log('9. Gelesene Listen zählen bei den Bauvorschlägen mit');
  const lego: PartsList = { ...pl, id: 'L', setId: 'L', source: 'rebrickable', lots: [] };
  const { pool } = buildPool([pl, lego]);
  const moc: PartLot[] = [{ part: '3070b', name: 'Tile 1 x 1', colorId: 28, color: 'Dark Tan', rgb: '958A73', qty: 12 }];
  const chk = checkBuild(moc, pool);
  check(chk.missingQty === 0 && chk.have === 12, 'BrickLink-Nummer 3070 passt zu Rebrickable 3070b');

  console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
