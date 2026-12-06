// Test des Abgleichs mit zwei simulierten Geräten und einem nachgebauten Server.
// Ausführen: npm run test:sync
declare const process: { exit(code: number): never };
import { deleteSetDeep, memoryStore, storePromise, type Store } from '../src/lib/db';
import { pendingCount, syncOnce, type Remote, type RemoteRow } from '../src/lib/sync';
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

  push(rows: RemoteRow[]) {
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

  console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
