// Test des Abgleichs mit zwei simulierten Geräten und einem nachgebauten Server.
// Ausführen: npm run test:sync
declare const process: { exit(code: number): never };
import { deleteSetDeep, getSettings, memoryStore, saveSettings, storePromise, type Store } from '../src/lib/db';
import { pendingCount, syncOnce, type Remote, type RemoteRow } from '../src/lib/sync';
import { deleteInstructionWithUndo, deleteSetWithUndo, restoreInstruction, restorePhoto, restoreSet } from '../src/lib/undo';
import type { BrickSet, Instruction } from '../src/types';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}

// --- Nachgebauter Server (verhält sich wie Tabelle records + Trigger) ---
class FakeServer {
  rows = new Map<string, Required<RemoteRow>>();
  photos = new Map<string, Blob>();
  private micros = Date.UTC(2026, 11, 6, 10) * 1000;
  private sameTsLeft = 0;
  private ts = '';
  /** Mehrere Schreibvorgänge mit derselben Serverzeit (wie gleichzeitige Transaktionen) */
  groupTransactions = 1;

  private nextTs() {
    if (this.sameTsLeft > 0) {
      this.sameTsLeft--;
      return this.ts;
    }
    this.micros += 1 + Math.floor(Math.random() * 999);
    this.sameTsLeft = this.groupTransactions - 1;
    // Postgres lässt Nullen am Ende der Sekundenbruchteile weg
    const ms = Math.floor(this.micros / 1000);
    const frac = String(this.micros % 1_000_000).padStart(6, '0').replace(/0+$/, '');
    this.ts = new Date(ms).toISOString().slice(0, 19) + (frac ? '.' + frac : '') + '+00:00';
    return this.ts;
  }

  static toMicros(iso: string) {
    const m = /^(.*T\d\d:\d\d:\d\d)(?:\.(\d+))?(Z|[+-]\d\d:\d\d)$/.exec(iso);
    if (!m) throw new Error('Zeitformat: ' + iso);
    const base = Date.parse(m[1] + m[3]) * 1000;
    return base + Number((m[2] ?? '').padEnd(6, '0').slice(0, 6) || 0);
  }

  /** Datensatzarten, die die Prüfregel (noch) ablehnt – wie vor einer Migration */
  rejectKinds = new Set<string>();

  push(rows: RemoteRow[]) {
    if (rows.some((r) => this.rejectKinds.has(r.kind))) {
      throw Object.assign(new Error('new row violates check constraint "records_kind_check"'), { code: '23514' });
    }
    const ts = this.nextTs();
    for (const r of rows) {
      const key = `${r.kind}:${r.id}`;
      const old = this.rows.get(key);
      if (old && r.updated_at < old.updated_at) continue; // Trigger: älterer Stand ändert nichts
      this.rows.set(key, JSON.parse(JSON.stringify({ ...r, synced_at: ts })));
    }
  }

  pull(since: string | null, limit: number): RemoteRow[] {
    const s = since ? FakeServer.toMicros(since) : -Infinity;
    return [...this.rows.values()]
      .filter((r) => FakeServer.toMicros(r.synced_at) >= s)
      .sort(
        (a, b) =>
          FakeServer.toMicros(a.synced_at) - FakeServer.toMicros(b.synced_at) ||
          a.kind.localeCompare(b.kind) ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      )
      .slice(0, limit)
      .map((r) => JSON.parse(JSON.stringify(r)));
  }

  remote(uid: string): Remote {
    return {
      uid,
      pull: async (since, limit) => this.pull(since, limit),
      push: async (rows) => this.push(rows),
      uploadPhoto: async (name, blob) => void this.photos.set(name, blob),
      downloadPhoto: async (name) => this.photos.get(name) ?? null,
      deletePhoto: async (name) => void this.photos.delete(name),
    };
  }
}

// --- Hilfen ---
let clock = Date.now();
const tick = () => (clock += 1000);

function makeSet(id: string, name: string, extra: Partial<BrickSet> = {}): BrickSet {
  const t = tick();
  return { id, manufacturerId: 'lego', setNumber: '10300', name, status: 'ovp', scale: 'system', createdAt: t, updatedAt: t, ...extra };
}

function makeInstruction(id: string, setId: string, fileId: string): Instruction {
  const t = tick();
  return {
    id,
    setId,
    title: 'Heft 1',
    fileId,
    fileName: 'a.pdf',
    fileSize: 3,
    pageCount: 2,
    method: 'text',
    pages: [{ page: 0, steps: [{ page: 0, rect: { x: 0, y: 0, w: 1, h: 1 }, kind: 'step', label: 1 }] }],
    progress: { page: 0, idx: 0 },
    createdAt: t,
    updatedAt: t,
  };
}

async function main() {
  const server = new FakeServer();
  const A: Store = await storePromise; // Gerät A (Handy) – nutzt die globale Datenbank wegen deleteSetDeep
  const B: Store = memoryStore(); // Gerät B (PC)
  const rA = server.remote('user-1');
  const rB = server.remote('user-1');

  console.log('1. Gerät A legt Daten an und gleicht ab');
  const photo = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
  await A.files.put({ id: 'foto-1', name: 'foto.jpg', type: 'image/jpeg', size: 3, blob: photo, createdAt: tick() });
  await A.sets.put(makeSet('set-1', 'Burg', { imageFileId: 'foto-1' }));
  await A.files.put({ id: 'pdf-1', name: 'a.pdf', type: 'application/pdf', size: 3, blob: new Blob(['pdf']), createdAt: tick() });
  await A.instructions.put(makeInstruction('ins-1', 'set-1', 'pdf-1'));
  await A.manufacturers.put({ id: 'eigen-1', name: 'Meine Marke', scale: 'system', createdAt: tick(), updatedAt: tick() });
  check((await pendingCount(A)) === 3, 'drei Änderungen vorgemerkt');
  let res = await syncOnce(A, rA);
  check(res.pushed === 3 && server.rows.size === 3, 'drei Datensätze online');
  check(server.photos.has('user-1/foto-1'), 'Foto hochgeladen (Ordner = Nutzer-ID)');
  check((await pendingCount(A)) === 0, 'Ausgangsliste leer');

  console.log('2. Gerät B gleicht zum ersten Mal ab');
  let notified = 0;
  res = await syncOnce(B, rB, () => notified++);
  check((await B.sets.get('set-1'))?.name === 'Burg', 'Set auf B angekommen');
  check((await B.manufacturers.get('eigen-1'))?.name === 'Meine Marke', 'eigener Hersteller auf B');
  check(!!(await B.files.get('foto-1')), 'Foto auf B heruntergeladen');
  check(!(await B.files.get('pdf-1')), 'PDF bleibt auf A (wird nicht übertragen)');
  check(notified > 0, 'Ansichten wurden benachrichtigt');
  check((await pendingCount(B)) === 0 && res.pushed === 0, 'B lädt nichts doppelt hoch');

  console.log('3. Beide ändern Verschiedenes');
  const insB = (await B.instructions.get('ins-1'))!;
  await B.instructions.put({ ...insB, progress: { page: 0, idx: 0 }, pageMode: true, updatedAt: tick() });
  const setA = (await A.sets.get('set-1'))!;
  await A.sets.put({ ...setA, status: 'im-bau', updatedAt: tick() });
  await syncOnce(B, rB);
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check((await A.instructions.get('ins-1'))?.pageMode === true, 'Änderung von B auf A');
  check((await B.sets.get('set-1'))?.status === 'im-bau', 'Änderung von A auf B');
  check(!!(await A.files.get('pdf-1')), 'PDF auf A bleibt beim Übernehmen erhalten');

  console.log('4. Konflikt: beide ändern dasselbe Set, neuerer Stand gewinnt');
  const s1 = (await A.sets.get('set-1'))!;
  await A.sets.put({ ...s1, name: 'Burg (A, älter)', updatedAt: tick() });
  const s2 = (await B.sets.get('set-1'))!;
  await B.sets.put({ ...s2, name: 'Burg (B, neuer)', updatedAt: tick() });
  await syncOnce(B, rB); // B zuerst online
  await syncOnce(A, rA); // A versucht älteren Stand hochzuladen
  await syncOnce(B, rB);
  check((await A.sets.get('set-1'))?.name === 'Burg (B, neuer)', 'A übernimmt neueren Stand von B');
  check(server.rows.get('set:set-1')?.data && (server.rows.get('set:set-1')!.data as BrickSet).name === 'Burg (B, neuer)', 'Server behält neueren Stand');
  check((await B.sets.get('set-1'))?.name === 'Burg (B, neuer)', 'B behält seinen Stand');

  console.log('5. Noch nicht hochgeladene neuere Änderung wird nicht überschrieben');
  const s3 = (await A.sets.get('set-1'))!;
  await A.sets.put({ ...s3, notes: 'A', updatedAt: tick() });
  await syncOnce(A, rA);
  const s4 = (await B.sets.get('set-1'))!;
  await B.sets.put({ ...s4, notes: 'B neuer', updatedAt: tick() }); // noch nicht hochgeladen
  await syncOnce(B, rB);
  check((await B.sets.get('set-1'))?.notes === 'B neuer', 'B behält eigene neuere Änderung');
  await syncOnce(A, rA);
  check((await A.sets.get('set-1'))?.notes === 'B neuer', 'A erhält danach den Stand von B');

  console.log('6. Viele Datensätze, gleiche Serverzeiten über Seitengrenzen');
  server.groupTransactions = 3; // je 3 Pakete à 100 mit identischer Serverzeit
  for (let i = 0; i < 2450; i++) {
    await A.manufacturers.put({ id: `m-${String(i).padStart(4, '0')}`, name: 'H' + i, scale: 'system', createdAt: clock, updatedAt: tick() });
  }
  await syncOnce(A, rA);
  server.groupTransactions = 1;
  check(server.rows.size === 3 + 2450, 'alle 2450 online');
  const C = memoryStore();
  await syncOnce(C, server.remote('user-1'));
  check((await C.manufacturers.all()).length === 2451, 'neues Gerät C erhält alle (2450 + 1)');
  await syncOnce(B, rB);
  check((await B.manufacturers.all()).length === 2451, 'B erhält alle neuen');

  console.log('7. Löschen wird übertragen, samt Foto');
  await deleteSetDeep('set-1');
  check(!(await A.files.get('pdf-1')) && !(await A.files.get('foto-1')), 'lokal samt Dateien gelöscht');
  await syncOnce(A, rA);
  check(server.rows.get('set:set-1')?.deleted === true && server.rows.get('instruction:ins-1')?.deleted === true, 'Löschmarkierungen online');
  check(!server.photos.has('user-1/foto-1'), 'Foto online gelöscht');
  await syncOnce(B, rB);
  check(!(await B.sets.get('set-1')) && !(await B.instructions.get('ins-1')), 'auf B gelöscht');
  check(!(await B.files.get('foto-1')), 'Foto auf B entfernt');

  console.log('8. Gelöschter Datensatz kommt nicht durch alten Stand zurück');
  await B.sets.put(makeSet('set-2', 'Haus'));
  await syncOnce(B, rB);
  await syncOnce(A, rA);
  const old = (await A.sets.get('set-2'))!;
  await B.sets.delete('set-2');
  await syncOnce(B, rB);
  server.push([{ kind: 'set', id: 'set-2', data: old, updated_at: old.updatedAt, deleted: false }]); // verspäteter alter Stand
  check(server.rows.get('set:set-2')?.deleted === true, 'Server ignoriert älteren Stand nach Löschung');
  await syncOnce(A, rA);
  check(!(await A.sets.get('set-2')), 'auf A gelöscht');

  console.log('9. Wiederholter Abgleich ohne Änderungen');
  res = await syncOnce(A, rA);
  check(res.pushed === 0 && res.applied === 0, 'nichts zu tun (Überlappung harmlos)');

  console.log('10. Ungültige Daten vom Server werden ignoriert');
  server.push([{ kind: 'set', id: 'set-x', data: { id: 'anders', updatedAt: 1 }, updated_at: tick(), deleted: false }]);
  await syncOnce(A, rA);
  check(!(await A.sets.get('set-x')) && !(await A.sets.get('anders')), 'kaputter Datensatz nicht übernommen');

  console.log('11. Teilelisten werden abgeglichen und mit dem Set gelöscht');
  await A.sets.put(makeSet('set-3', 'Bahnhof', { setNumber: '60335' }));
  const lots = [{ part: '3001', name: 'Brick 2 x 4', colorId: 4, color: 'Red', rgb: 'C91A09', qty: 12, spare: 1 }];
  await A.parts.put({ id: 'set-3', setId: 'set-3', source: 'rebrickable', setNum: '60335-1', lots, alternates: [{ setNum: 'MOC-1', name: 'Tram', pieces: 300 }], fetchedAt: tick(), updatedAt: tick() });
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  const pl = await B.parts.get('set-3');
  check(pl?.lots[0]?.qty === 12 && pl?.alternates?.[0]?.name === 'Tram', 'Teileliste samt Bauideen auf B');
  await deleteSetDeep('set-3');
  check(!(await A.parts.get('set-3')), 'Teileliste auf A mit dem Set gelöscht');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check(!(await B.parts.get('set-3')) && !(await B.sets.get('set-3')), 'auf B ebenfalls gelöscht');

  console.log('12. Rebrickable-Schlüssel wird übernommen und abgeglichen');
  await A.kv.put({ id: 'settings', value: { unifyBackground: false, skipInfoPages: true, rebrickableKey: 'alt-schluessel' } });
  let st = await getSettings();
  check(st.rebrickableKey === 'alt-schluessel' && st.unifyBackground === false, 'alter Schlüssel wird weiter gefunden');
  check(!('rebrickableKey' in ((await A.kv.get('settings'))!.value as object)), 'Schlüssel aus Geräte-Einstellungen entfernt');
  check((await A.prefs.get('main'))?.rebrickableKey === 'alt-schluessel', 'Schlüssel in abgeglichenen Einstellungen');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check((await B.prefs.get('main'))?.rebrickableKey === 'alt-schluessel', 'Schlüssel auf B angekommen');
  await B.prefs.put({ id: 'main', rebrickableKey: 'neu-schluessel', updatedAt: tick() });
  await syncOnce(B, rB);
  await syncOnce(A, rA);
  st = await getSettings();
  check(st.rebrickableKey === 'neu-schluessel' && st.skipInfoPages === true, 'neuer Schlüssel auf A, Geräte-Einstellungen bleiben');
  await saveSettings({ unifyBackground: true });
  check((await pendingCount(A)) === 0, 'Geräte-Einstellung ändern löst keinen Abgleich aus');
  await saveSettings({ rebrickableKey: undefined });
  check((await getSettings()).rebrickableKey === undefined && (await pendingCount(A)) === 1, 'Schlüssel entfernen wird abgeglichen');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check((await B.prefs.get('main'))?.rebrickableKey === undefined, 'Schlüssel auch auf B entfernt');

  console.log('13. Ungültige Einstellungen und Teilelisten werden ignoriert');
  server.push([
    { kind: 'settings', id: 'anders', data: { id: 'anders', updatedAt: tick() }, updated_at: tick(), deleted: false },
    { kind: 'parts', id: 'p-x', data: { id: 'p-x', setId: 'p-x', lots: 'kaputt', updatedAt: tick() }, updated_at: tick(), deleted: false },
  ]);
  await syncOnce(A, rA);
  check(!(await A.prefs.get('anders')) && !(await A.parts.get('p-x')), 'nicht übernommen');

  console.log('14. Online-Datenbank ohne Migration blockiert den übrigen Abgleich nicht');
  server.rejectKinds = new Set(['parts', 'settings']);
  await A.sets.put(makeSet('set-4', 'Leuchtturm', { setNumber: '21335' }));
  await A.parts.put({ id: 'set-4', setId: 'set-4', source: 'rebrickable', setNum: '21335-1', lots: [], fetchedAt: tick(), updatedAt: tick() });
  await saveSettings({ rebrickableKey: 'schluessel-3' });
  res = await syncOnce(A, rA);
  check(server.rows.get('set:set-4')?.deleted === false, 'Set trotzdem online');
  check(res.deferred === 2 && (await pendingCount(A)) === 2, 'Teileliste und Schlüssel bleiben vorgemerkt');
  server.rejectKinds.clear();
  res = await syncOnce(A, rA);
  check(!res.deferred && (await pendingCount(A)) === 0 && !!server.rows.get('parts:set-4'), 'nach der Migration nachgeholt');
  server.rejectKinds = new Set(['set']);
  await A.sets.put(makeSet('set-5', 'Fehlerfall'));
  let threw = false;
  try {
    await syncOnce(A, rA);
  } catch {
    threw = true;
  }
  check(threw, 'Fehler bei Grunddaten werden weiterhin gemeldet');
  server.rejectKinds.clear();

  console.log('15. Bau-Tagebuch: Fotos und Fehlteile werden abgeglichen');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  const jpg = (b: number) => new Blob([new Uint8Array([b])], { type: 'image/jpeg' });
  await A.files.put({ id: 'bau-1', name: 'b.jpg', type: 'image/jpeg', size: 1, blob: jpg(1), createdAt: tick() });
  await A.files.put({ id: 'bau-2', name: 'b.jpg', type: 'image/jpeg', size: 1, blob: jpg(2), createdAt: tick() });
  await A.sets.put(
    makeSet('set-6', 'Tagebuch', {
      photos: [
        { fileId: 'bau-1', at: 1 },
        { fileId: 'bau-2', at: 2 },
      ],
      missing: [{ part: '3001', colorId: 4, qty: 2, name: 'Brick 2 x 4', color: 'Red', rgb: 'C91A09' }],
    }),
  );
  await syncOnce(A, rA);
  check(server.photos.has('user-1/bau-1') && server.photos.has('user-1/bau-2'), 'Tagebuch-Fotos hochgeladen');
  await syncOnce(B, rB);
  check(!!(await B.files.get('bau-1')) && !!(await B.files.get('bau-2')), 'Tagebuch-Fotos auf B');
  check((await B.sets.get('set-6'))?.missing?.[0]?.qty === 2, 'Fehlteile auf B');
  const s6 = (await A.sets.get('set-6'))!;
  await A.sets.put({ ...s6, photos: [{ fileId: 'bau-2', at: 2 }], updatedAt: tick() });
  await A.files.delete('bau-1');
  await syncOnce(A, rA);
  check(!server.photos.has('user-1/bau-1') && server.photos.has('user-1/bau-2'), 'gelöschtes Foto auch online weg');
  await syncOnce(B, rB);
  check(!(await B.files.get('bau-1')) && !!(await B.files.get('bau-2')), 'B räumt das gelöschte Foto weg');
  await deleteSetDeep('set-6');
  await syncOnce(A, rA);
  check(!server.photos.has('user-1/bau-2'), 'Set gelöscht: Tagebuch-Fotos online weg');
  await syncOnce(B, rB);
  check(!(await B.files.get('bau-2')) && !(await B.sets.get('set-6')), 'Set gelöscht: auch auf B weg');
  server.push([
    {
      kind: 'set',
      id: 'boese',
      data: { ...makeSet('boese', 'X'), photos: [{ fileId: '../../anderer-nutzer/foto', at: 1 }] },
      updated_at: tick(),
      deleted: false,
    },
  ]);
  await syncOnce(B, rB);
  check(!(await B.sets.get('boese')), 'Set mit ungültiger Datei-ID wird ignoriert');


  console.log('16. Ohne Plus: nur herunterladen, eigene Änderungen warten');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  await A.sets.put(makeSet('set-7', 'Neu ohne Plus'));
  await A.files.put({ id: 'foto-7', name: 'f.jpg', type: 'image/jpeg', size: 1, blob: new Blob([new Uint8Array([7])], { type: 'image/jpeg' }), createdAt: tick() });
  const s7 = (await A.sets.get('set-7'))!;
  await A.sets.put({ ...s7, imageFileId: 'foto-7', updatedAt: tick() });
  await B.sets.put(makeSet('set-8', 'Von B mit Plus'));
  await syncOnce(B, rB);
  const waiting = await pendingCount(A);
  const pushedBefore = server.rows.size;
  await syncOnce(A, rA, undefined, { readOnly: true });
  check(!!(await A.sets.get('set-8')), 'Änderungen anderer Geräte kommen trotzdem an');
  check(server.rows.size === pushedBefore && !server.photos.has('user-1/foto-7'), 'nichts hochgeladen, auch kein Foto');
  check((await pendingCount(A)) === waiting && waiting > 0, 'Warteschlange bleibt erhalten');
  await syncOnce(A, rA);
  check(server.photos.has('user-1/foto-7') && (await pendingCount(A)) === 0, 'mit Plus wird alles Wartende nachgeholt');
  await syncOnce(B, rB);
  check((await B.sets.get('set-7'))?.name === 'Neu ohne Plus', 'und kommt auf dem anderen Gerät an');

  console.log('17. Rückgängig nach dem Löschen');
  await A.files.put({ id: 'foto-u', name: 'f.jpg', type: 'image/jpeg', size: 1, blob: jpg(7), createdAt: tick() });
  await A.files.put({ id: 'bau-u1', name: 'b.jpg', type: 'image/jpeg', size: 1, blob: jpg(8), createdAt: tick() });
  await A.files.put({ id: 'bau-u2', name: 'b.jpg', type: 'image/jpeg', size: 1, blob: jpg(9), createdAt: tick() });
  await A.files.put({ id: 'pdf-u', name: 'u.pdf', type: 'application/pdf', size: 3, blob: new Blob(['pdf']), createdAt: tick() });
  await A.sets.put(
    makeSet('set-u', 'Rückgängig', {
      imageFileId: 'foto-u',
      photos: [
        { fileId: 'bau-u1', at: 1 },
        { fileId: 'bau-u2', at: 2 },
      ],
    }),
  );
  await A.instructions.put(makeInstruction('ins-u', 'set-u', 'pdf-u'));
  await A.instructions.put({ ...makeInstruction('ins-u', 'set-u', 'pdf-u'), progress: { page: 1, idx: 0 } });
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check(!!(await B.sets.get('set-u')), 'Set auf B angekommen');
  // a) gelöscht und sofort zurückgeholt, noch vor dem Abgleich
  let snap = await deleteSetWithUndo('set-u');
  check(!(await A.sets.get('set-u')) && !(await A.files.get('pdf-u')) && !(await A.files.get('bau-u1')), 'gelöscht samt Dateien');
  await restoreSet(snap!);
  check(
    !!(await A.sets.get('set-u')) && !!(await A.files.get('pdf-u')) && !!(await A.files.get('foto-u')) && !!(await A.files.get('bau-u2')),
    'Set, PDF und Fotos zurück',
  );
  check((await A.instructions.get('ins-u'))?.progress.page === 1, 'Anleitung samt Fortschritt zurück');
  await syncOnce(A, rA);
  check(server.rows.get('set:set-u')?.deleted === false && server.photos.has('user-1/foto-u'), 'online nichts gelöscht');
  await syncOnce(B, rB);
  check(!!(await B.sets.get('set-u')) && !!(await B.files.get('bau-u1')), 'B behält das Set');
  // b) Löschung schon abgeglichen, dann zurückgeholt
  snap = await deleteSetWithUndo('set-u');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check(!(await B.sets.get('set-u')) && !server.photos.has('user-1/foto-u'), 'Löschung online und auf B angekommen');
  await restoreSet(snap!);
  await syncOnce(A, rA);
  check(
    server.rows.get('set:set-u')?.deleted === false && server.rows.get('instruction:ins-u')?.deleted === false,
    'Set und Anleitung online wieder da',
  );
  check(server.photos.has('user-1/foto-u') && server.photos.has('user-1/bau-u1'), 'Fotos wieder hochgeladen');
  await syncOnce(B, rB);
  check(
    !!(await B.sets.get('set-u')) && !!(await B.instructions.get('ins-u')) && !!(await B.files.get('foto-u')),
    'auf B wieder da, mit Foto',
  );
  // c) einzelne Anleitung
  const isnap = await deleteInstructionWithUndo('ins-u');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check(!(await B.instructions.get('ins-u')), 'Anleitung auf B gelöscht');
  await restoreInstruction(isnap!);
  check(!!(await A.files.get('pdf-u')), 'PDF der Anleitung zurück');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check(!!(await B.instructions.get('ins-u')), 'Anleitung auf B wieder da');
  // d) Foto aus dem Bau-Tagebuch (so wie die Tagebuch-Ansicht löscht)
  const su = (await A.sets.get('set-u'))!;
  const bau1 = (await A.files.get('bau-u1'))!;
  await A.sets.put({ ...su, photos: su.photos!.filter((p) => p.fileId !== 'bau-u1'), updatedAt: tick() });
  await A.files.delete('bau-u1');
  await syncOnce(A, rA);
  check(!server.photos.has('user-1/bau-u1'), 'Tagebuch-Foto online gelöscht');
  await restorePhoto('set-u', { fileId: 'bau-u1', at: 1 }, 0, bau1);
  check((await A.sets.get('set-u'))?.photos?.map((p) => p.fileId).join() === 'bau-u1,bau-u2', 'Foto an alter Stelle zurück');
  await syncOnce(A, rA);
  await syncOnce(B, rB);
  check(server.photos.has('user-1/bau-u1') && !!(await B.files.get('bau-u1')), 'Foto online und auf B wieder da');

  console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
