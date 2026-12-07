// Test der Sicherung (ZIP erstellen, prüfen, einspielen) mit zwei simulierten Geräten.
// Ausführen: npm run test:backup
declare const process: { exit(code: number): never };
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { BackupError, createBackup, importBackup, inspectBackup, planBackup } from '../src/lib/backup';
import { memoryStore, type Store } from '../src/lib/db';
import { createZip, crc32, entryBlob, entryText, readZip } from '../src/lib/zip';
import type { BrickSet, Instruction } from '../src/types';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}

const dir = mkdtempSync(`${tmpdir()}/bs-backup-`);
let n = 0;
async function onDisk(blob: Blob): Promise<string> {
  const path = `${dir}/t${++n}.zip`;
  writeFileSync(path, new Uint8Array(await blob.arrayBuffer()));
  return path;
}
/** Prüft ein Archiv mit Python (zipfile, inkl. Prüfsummen) und gibt die Namen zurück. */
function pythonCheck(path: string): string {
  return execFileSync(
    'python3',
    [
      '-I',
      '-c',
      'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nbad=z.testzip()\nprint("BAD" if bad else "OK", *z.namelist(), sep="|")',
      path,
    ],
    { encoding: 'utf8' },
  ).trim();
}

const pdf = (text: string) => new Blob([`%PDF-1.7\n${text}\n%%EOF`], { type: 'application/pdf' });
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const same = async (a: Blob, b: Blob) => {
  const x = await bytes(a);
  const y = await bytes(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
};

function set(id: string, name: string, updatedAt: number, extra: Partial<BrickSet> = {}): BrickSet {
  return {
    id,
    manufacturerId: 'bluebrixx',
    setNumber: '1095' + id.slice(-2),
    name,
    status: 'ovp',
    scale: 'system',
    createdAt: 1,
    updatedAt,
    ...extra,
  };
}
function instruction(id: string, setId: string, fileId: string, updatedAt: number, extra: Partial<Instruction> = {}): Instruction {
  return {
    id,
    setId,
    title: 'Bauanleitung',
    fileId,
    fileName: 'anleitung.pdf',
    fileSize: 100,
    pageCount: 3,
    method: 'text',
    pages: [{ page: 0, steps: [{ page: 0, rect: { x: 0, y: 0, w: 1, h: 1 }, kind: 'step', label: 1 }] }],
    progress: { page: 0, idx: 0 },
    createdAt: 1,
    updatedAt,
    ...extra,
  };
}

async function deviceA(): Promise<Store> {
  const s = memoryStore();
  await s.manufacturers.put({ id: 'eigen-1', name: 'Mein Hersteller', scale: 'system', createdAt: 1, updatedAt: 100 });
  await s.sets.put(set('s-01', 'Grinch Schlitten', 100, { imageFileId: 'foto-1' }));
  await s.sets.put(set('s-02', 'Grinch Schlitten', 100));
  await s.sets.put(set('s-03', 'Burg: „Blaustein“/Nord?', 100, { manufacturerId: 'eigen-1' }));
  await s.files.put({ id: 'pdf-1', name: 'grinch.pdf', type: 'application/pdf', size: 0, blob: pdf('Grinch'), createdAt: 5 });
  await s.files.put({ id: 'pdf-2', name: 'grinch2.pdf', type: 'application/pdf', size: 0, blob: pdf('Grinch zwei'), createdAt: 5 });
  await s.files.put({
    id: 'foto-1',
    name: 'foto.jpg',
    type: 'image/jpeg',
    size: 0,
    blob: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3])], { type: 'image/jpeg' }),
    createdAt: 5,
  });
  await s.files.put({ id: 'verwaist', name: 'alt.pdf', type: 'application/pdf', size: 0, blob: pdf('alt'), createdAt: 5 });
  await s.instructions.put(instruction('i-1', 's-01', 'pdf-1', 100, { progress: { page: 0, idx: 0 } }));
  await s.instructions.put(instruction('i-2', 's-02', 'pdf-2', 100));
  await s.instructions.put(instruction('i-3', 's-03', 'fehlt-hier', 100));
  await s.parts.put({ id: 's-01', setId: 's-01', source: 'rebrickable', setNum: '109501', lots: [], fetchedAt: 1, updatedAt: 100 });
  return s;
}

async function main() {
  console.log('1. ZIP');
  check(crc32(new TextEncoder().encode('123456789')) === 0xcbf43926, 'CRC-32 korrekt (Prüfwert)');
  const binary = new Uint8Array(70000).map((_, i) => (i * 31) % 256);
  const inputs = [
    { name: 'text.json', data: JSON.stringify({ a: 'x'.repeat(5000), umlaut: 'Grüße' }) },
    { name: 'anleitungen/Grüße – ß.pdf', data: new Blob([binary]) },
    { name: 'leer.txt', data: new Blob([]) },
  ];
  for (const force of [false, true]) {
    const z = await createZip(inputs, { forceZip64: force });
    const label = force ? 'ZIP64' : 'normal';
    const py = pythonCheck(await onDisk(z));
    check(py === 'OK|text.json|anleitungen/Grüße – ß.pdf|leer.txt', `${label}: Python liest alle Einträge, Prüfsummen stimmen`);
    const ux = execFileSync('unzip', ['-tq', await onDisk(z)], { encoding: 'utf8' });
    check(/No errors/.test(ux), `${label}: unzip -t ohne Fehler`);
    const entries = await readZip(z);
    check(entries.length === 3 && entries[1].name === 'anleitungen/Grüße – ß.pdf', `${label}: Inhaltsverzeichnis gelesen (UTF-8-Namen)`);
    check(JSON.parse(await entryText(z, entries[0])).umlaut === 'Grüße', `${label}: komprimierter Text entpackt`);
    check(await same(await entryBlob(z, entries[1]), new Blob([binary])), `${label}: Datei unverändert (ohne Kopie gelesen)`);
    check((await entryBlob(z, entries[2])).size === 0, `${label}: leere Datei`);
  }
  // Beschädigter Text wird erkannt
  const zt = await createZip([{ name: 'a.txt', data: new Blob(['hallo welt']) }]);
  const broken = await bytes(zt);
  broken[30 + 5] ^= 0xff;
  let crcError = '';
  try {
    const b = new Blob([broken]);
    await entryText(b, (await readZip(b))[0]);
  } catch (e) {
    crcError = (e as Error).message;
  }
  check(/Prüfsumme/.test(crcError), 'beschädigter Inhalt wird über die Prüfsumme erkannt');

  console.log('2. Sicherung erstellen');
  const a = await deviceA();
  const plan = await planBackup(a);
  check(
    plan.sets === 3 && plan.instructions === 3 && plan.pdfs === 2 && plan.photos === 1 && plan.missingPdfs === 1,
    'Übersicht: 3 Sets, 2 PDFs, 1 Foto, 1 fehlende PDF',
  );
  let progressCalls = 0;
  const full = await createBackup(a, { withFiles: true, onProgress: () => progressCalls++ });
  check(/^baustein-sammlung-\d{4}-\d{2}-\d{2}\.zip$/.test(full.fileName), `Dateiname ${full.fileName}`);
  const names = pythonCheck(await onDisk(full.blob)).split('|');
  check(names[0] === 'OK', 'Sicherung ist ein gültiges ZIP (Python)');
  check(names.includes('sammlung.json') && names.includes('LIESMICH.txt'), 'enthält sammlung.json und LIESMICH.txt');
  check(
    names.includes('anleitungen/BlueBrixx 109501 Grinch Schlitten.pdf') &&
      names.includes('anleitungen/BlueBrixx 109502 Grinch Schlitten.pdf'),
    'PDFs mit lesbaren Namen',
  );
  check(names.includes('fotos/BlueBrixx 109501 Grinch Schlitten.jpg'), 'Foto mit lesbarem Namen');
  check(!names.some((x) => /[:?*"<>|\\]/.test(x)), 'keine verbotenen Zeichen in Dateinamen');
  check(!names.some((x) => x.includes('alt')), 'verwaiste Dateien werden nicht gesichert');
  check(progressCalls > 0, 'Fortschritt wird gemeldet');
  const manifest = JSON.parse(await entryText(full.blob, (await readZip(full.blob)).find((e) => e.name === 'sammlung.json')!));
  check(!JSON.stringify(manifest).includes('rebrickableKey'), 'kein Rebrickable-Schlüssel in der Sicherung');
  const lite = await createBackup(a, { withFiles: false });
  check(lite.fileName.endsWith('-ohne-dateien.zip') && (await readZip(lite.blob)).length === 2, 'ohne Dateien: nur Daten');
  const big = await createBackup(a, { withFiles: true, forceZip64: true });
  check(pythonCheck(await onDisk(big.blob)).startsWith('OK|'), 'ZIP64-Sicherung gültig');

  console.log('3. Einspielen auf leerem Gerät');
  const b = memoryStore();
  const pv = await inspectBackup(b, full.blob);
  check(pv.sets.neu === 3 && pv.instructions.neu === 3 && pv.manufacturers.neu === 1 && pv.parts.neu === 1, 'Vorschau: alles neu');
  check(pv.addFiles.length === 3 && pv.addBytes > 0, 'Vorschau: 2 PDFs und 1 Foto werden ergänzt');
  const r = await importBackup(b, pv);
  check(r.sets === 3 && r.instructions === 3 && r.pdfs === 2 && r.photos === 1 && r.badFiles === 0, 'alles übernommen');
  check(await same((await b.files.get('pdf-1'))!.blob, (await a.files.get('pdf-1'))!.blob), 'PDF-Inhalt identisch');
  check((await b.files.get('pdf-1'))!.type === 'application/pdf', 'Dateiart übernommen');
  check((await b.raw.outbox.all()).length >= 8, 'übernommene Daten für den Online-Abgleich vorgemerkt');
  check((await b.sets.get('s-01'))!.updatedAt > 100, 'übernommene Datensätze gelten als jetzt geändert (gewinnen beim Abgleich)');
  const again = await inspectBackup(b, full.blob);
  check(again.sets.aktuell === 3 && again.addFiles.length === 0 && again.plan.sets.length === 0, 'zweites Einspielen: nichts zu tun');

  console.log('4. Zusammenführen');
  const c = await deviceA();
  // Gerät C: Set 1 inzwischen geändert (neuer als die Sicherung), Set 2 gelöscht, PDF 2 fehlt (wie auf einem zweiten Gerät nach dem Abgleich)
  await c.sets.put({ ...(await c.sets.get('s-01'))!, name: 'Neuer Name', updatedAt: Date.now() + 60_000 });
  await c.instructions.put({ ...(await c.instructions.get('i-1'))!, progress: { page: 2, idx: 0 }, updatedAt: Date.now() + 60_000 });
  await c.files.delete('pdf-2');
  const pc = await inspectBackup(c, full.blob);
  check(pc.sets.aktuell === 3 && pc.instructions.aktuell === 3, 'neuere oder gleiche Stände auf dem Gerät bleiben');
  check(pc.addFiles.length === 1 && pc.addFiles[0].id === 'pdf-2', 'fehlende PDF wird aus der Sicherung ergänzt (Gerätewechsel)');
  await importBackup(c, pc);
  check(
    (await c.sets.get('s-01'))!.name === 'Neuer Name' && (await c.instructions.get('i-1'))!.progress.page === 2,
    'neuere Daten und Fortschritt nicht überschrieben',
  );
  check(!!(await c.files.get('pdf-2')), 'PDF wieder da');
  // Älterer Stand auf dem Gerät: Sicherung gewinnt
  const d = await deviceA();
  await d.raw.sets.put({ ...(await d.sets.get('s-02'))!, name: 'Alt', updatedAt: 50 });
  const pd = await inspectBackup(d, full.blob);
  check(pd.sets.neuer === 1, 'älterer Stand auf dem Gerät wird erkannt');
  await importBackup(d, pd);
  check((await d.sets.get('s-02'))!.name === 'Grinch Schlitten', 'neuerer Stand aus der Sicherung übernommen');
  // Andere PDF zugeordnet, Sicherung ohne Dateien: vorhandene PDF darf nicht verloren gehen
  const e = await deviceA();
  await e.raw.instructions.put({ ...(await e.instructions.get('i-1'))!, fileId: 'pdf-neu', updatedAt: 50 });
  await e.files.put({ id: 'pdf-neu', name: 'neu.pdf', type: 'application/pdf', size: 0, blob: pdf('neu'), createdAt: 5 });
  await e.files.delete('pdf-1');
  const pe = await inspectBackup(e, lite.blob);
  await importBackup(e, pe);
  check((await e.instructions.get('i-1'))!.fileId === 'pdf-neu', 'Anleitung mit anderer PDF bleibt, wenn die PDF der Sicherung fehlt');
  // Mit Dateien: Austausch erlaubt, alte PDF wird aufgeräumt
  const pe2 = await inspectBackup(e, full.blob);
  await importBackup(e, pe2);
  check(
    (await e.instructions.get('i-1'))!.fileId === 'pdf-1' && !(await e.files.get('pdf-neu')) && !!(await e.files.get('pdf-1')),
    'mit PDF in der Sicherung: übernommen, alte PDF aufgeräumt',
  );

  console.log('5. Ungültige Dateien');
  const fail = async (blob: Blob) => {
    try {
      await inspectBackup(memoryStore(), blob);
      return '';
    } catch (err) {
      return err instanceof BackupError ? err.message : `FALSCHER FEHLER ${(err as Error).message}`;
    }
  };
  check(/keine gültige Sicherung/.test(await fail(new Blob(['kein zip']))), 'keine ZIP-Datei');
  check(/sammlung\.json fehlt/.test(await fail(await createZip([{ name: 'x.txt', data: 'x' }]))), 'ZIP ohne sammlung.json');
  check(/keine Sicherung/.test(await fail(await createZip([{ name: 'sammlung.json', data: '{"format":"anderes"}' }]))), 'fremdes Format');
  check(
    /neueren Version/.test(
      await fail(await createZip([{ name: 'sammlung.json', data: '{"format":"baustein-sammlung-sicherung","version":99}' }])),
    ),
    'Sicherung einer neueren App-Version',
  );
  check(/beschädigt/.test(await fail(await createZip([{ name: 'sammlung.json', data: '{kaputt' }]))), 'kaputtes JSON');
  const evil = await createZip([
    {
      name: 'sammlung.json',
      data: JSON.stringify({
        format: 'baustein-sammlung-sicherung',
        version: 1,
        exportedAt: 1,
        sets: [set('s-01', 'Gut', 100), { id: 5, name: null }, set('s-02', 'Bild', 100, { imageFileId: 'f' })],
        instructions: [instruction('i-9', 'gibt-es-nicht', 'p', 100), instruction('i-1', 's-01', 'p', 100)],
        manufacturers: 'nein',
        parts: [],
        files: [
          { id: 'p', name: 'p.pdf', type: 'application/pdf', size: 12, path: 'anleitungen/p.pdf', role: 'anleitung', createdAt: 1 },
          { id: 'f', name: 'f.jpg', type: 'image/jpeg', size: 3, path: 'fotos/fehlt.jpg', role: 'foto', createdAt: 1 },
        ],
      }),
    },
    { name: 'anleitungen/p.pdf', data: new Blob(['<html>12345']) },
  ]);
  const pv2 = await inspectBackup(memoryStore(), evil);
  check(pv2.sets.neu === 2 && pv2.invalid === 2, 'ungültige Einträge und Anleitungen ohne Set werden übersprungen');
  check(pv2.addFiles.length === 1, 'Dateien, die im Archiv fehlen, werden ignoriert');
  const target = memoryStore();
  const r2 = await importBackup(target, await inspectBackup(target, evil));
  check(r2.badFiles === 1 && !(await target.files.get('p')), 'Datei, die keine PDF ist, wird nicht übernommen');

  console.log('6. Bau-Tagebuch und Fehlteile');
  const jpg = (b: number) => new Blob([new Uint8Array([0xff, 0xd8, 0xff, b])], { type: 'image/jpeg' });
  const g = memoryStore();
  for (const id of ['bau-1', 'bau-2']) {
    await g.files.put({ id, name: 'bau.jpg', type: 'image/jpeg', size: 4, blob: jpg(id.length), createdAt: 5 });
  }
  const miss = [{ part: '3001', colorId: 4, qty: 2, name: 'Brick 2 x 4', color: 'Red', rgb: 'C91A09' }];
  await g.sets.put(
    set('s-07', 'Tagebuch', 100, {
      imageFileId: 'bau-2',
      photos: [
        { fileId: 'bau-1', at: 1 },
        { fileId: 'bau-2', at: 2 },
      ],
      missing: miss,
      builtAt: '2026-11-30',
    }),
  );
  const gp = await planBackup(g);
  check(gp.photos === 2, 'Übersicht zählt Tagebuch-Fotos (Set-Foto nicht doppelt)');
  const gb = await createBackup(g, { withFiles: true });
  const gNames = pythonCheck(await onDisk(gb.blob)).split('|');
  check(gNames.filter((x) => x.startsWith('fotos/')).length === 2, 'jedes Foto genau einmal im ZIP');
  check(
    gNames.some((x) => x.includes('Bau-Tagebuch')),
    'Tagebuch-Fotos mit lesbarem Namen',
  );
  const h = memoryStore();
  const ph = await inspectBackup(h, gb.blob);
  const rh = await importBackup(h, ph);
  const hs = await h.sets.get('s-07');
  check(rh.photos === 2 && !!(await h.files.get('bau-1')) && !!(await h.files.get('bau-2')), 'Tagebuch-Fotos eingespielt');
  check(hs?.missing?.[0]?.qty === 2 && hs?.builtAt === '2026-11-30' && hs?.photos?.length === 2, 'Fehlteile und Datum übernommen');
  const badDiary = await createZip([
    {
      name: 'sammlung.json',
      data: JSON.stringify({
        format: 'baustein-sammlung-sicherung',
        version: 1,
        exportedAt: 1,
        sets: [
          set('s-08', 'Pfad', 100, { photos: [{ fileId: '../../geheim', at: 1 }] } as never),
          set('s-09', 'Menge', 100, { missing: [{ ...miss[0], qty: -3 }] }),
          set('s-10', 'Gut', 100, { missing: miss }),
        ],
        instructions: [],
        manufacturers: [],
        parts: [],
        files: [],
      }),
    },
  ]);
  const pb = await inspectBackup(memoryStore(), badDiary);
  check(pb.sets.neu === 1 && pb.invalid === 2, 'ungültige Datei-IDs und Fehlteile werden abgelehnt');

  rmSync(dir, { recursive: true, force: true });
  console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
  if (failures) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
