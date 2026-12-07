// Abgleich der lokalen Datenbank mit der Online-Datenbank.
//
// Grundsätze:
//  * Lokal zuerst: Die App arbeitet immer mit der lokalen Datenbank, der Abgleich läuft im Hintergrund.
//  * Neuester Stand gewinnt (updated_at, Gerätezeit in ms). Der Server überschreibt nie neuere mit älteren Ständen.
//  * Löschungen werden als Markierung (deleted) übertragen, damit andere Geräte sie mitbekommen.
//  * PDFs bleiben auf dem Gerät (Speichergrenze im kostenlosen Tarif); Schritt-Aufteilung und Fortschritt
//    werden übertragen. Fotos der Sets liegen im privaten Speicher-Bucket.
import { setFileIds, validPhotos, type BrickSet, type Instruction } from '../types';
import { validMissing } from './missing';
import { UPLOADED_PHOTOS_KEY, type OutboxEntry, type Store, type SyncKind } from './db';

export interface RemoteRow {
  kind: SyncKind;
  id: string;
  data: unknown;
  updated_at: number;
  deleted: boolean;
  /** Serverzeit als Text (Mikrosekunden), nur beim Herunterladen */
  synced_at?: string;
}

export interface Remote {
  /** Nutzer-ID (Ordnername im Foto-Speicher) */
  uid: string;
  /** Datensätze mit synced_at >= since, sortiert nach synced_at, kind, id */
  pull(since: string | null, limit: number): Promise<RemoteRow[]>;
  push(rows: RemoteRow[]): Promise<void>;
  uploadPhoto(name: string, blob: Blob): Promise<void>;
  /** null, wenn das Foto (noch) nicht online liegt */
  downloadPhoto(name: string): Promise<Blob | null>;
  deletePhoto(name: string): Promise<void>;
}

export interface SyncState {
  uid: string;
  /** synced_at des zuletzt verarbeiteten Datensatzes */
  cursor: string | null;
  lastSync?: number;
}

export interface SyncResult {
  pulled: number;
  applied: number;
  pushed: number;
  photosUp: number;
  photosDown: number;
  /** Zurückgestellt, weil die Online-Datenbank die Datensatzart noch nicht kennt */
  deferred?: number;
}

const STATE_KEY = 'sync-state';
// Unter der Supabase-Grenze von 1000 Zeilen je Abfrage bleiben, sonst wäre "weniger als PULL_LIMIT" kein sicheres Ende
const PULL_LIMIT = 500;
const PUSH_BATCH = 100;
/** Sicherheitsabstand beim Herunterladen: kurz zuvor geschriebene, später bestätigte Daten nicht verpassen */
const OVERLAP_MS = 2 * 60 * 1000;
const KINDS: SyncKind[] = ['set', 'instruction', 'manufacturer', 'parts', 'settings'];

type AnyRecord = { id: string; updatedAt: number };

function table(store: Store, kind: SyncKind) {
  const r = store.raw;
  const t = { set: r.sets, instruction: r.instructions, manufacturer: r.manufacturers, parts: r.parts, settings: r.prefs }[kind];
  return t as unknown as {
    get(id: string): Promise<AnyRecord | undefined>;
    put(v: AnyRecord): Promise<void>;
    delete(id: string): Promise<void>;
    all(): Promise<AnyRecord[]>;
  };
}

export async function getSyncState(store: Store): Promise<SyncState | undefined> {
  return (await store.kv.get(STATE_KEY))?.value as SyncState | undefined;
}

async function saveState(store: Store, st: SyncState) {
  await store.kv.put({ id: STATE_KEY, value: st });
}

/** Abgleich-Stand vergessen (z. B. nach dem Löschen des Kontos): ein neues Konto bekommt wieder alles. */
export async function resetSyncState(store: Store) {
  await store.kv.delete(STATE_KEY);
  await store.kv.delete(UPLOADED_PHOTOS_KEY);
}

export async function pendingCount(store: Store): Promise<number> {
  return (await store.raw.outbox.all()).length;
}

async function uploadedPhotos(store: Store): Promise<Set<string>> {
  return new Set(((await store.kv.get(UPLOADED_PHOTOS_KEY))?.value as string[] | undefined) ?? []);
}
async function saveUploadedPhotos(store: Store, ids: Set<string>) {
  await store.kv.put({ id: UPLOADED_PHOTOS_KEY, value: [...ids] });
}

function isRecord(kind: SyncKind, id: string, data: unknown): data is AnyRecord {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (d.id !== id || typeof d.updatedAt !== 'number') return false;
  if (kind === 'set') return typeof d.name === 'string' && typeof d.manufacturerId === 'string' && validPhotos(d.photos) && validMissing(d.missing);
  if (kind === 'instruction') return typeof d.setId === 'string' && Array.isArray(d.pages) && typeof d.fileId === 'string';
  if (kind === 'parts') return typeof d.setId === 'string' && Array.isArray(d.lots);
  if (kind === 'settings') return id === 'main' && (d.rebrickableKey === undefined || typeof d.rebrickableKey === 'string');
  return typeof d.name === 'string';
}

function shiftIso(iso: string, ms: number): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t - ms).toISOString() : iso;
}

/** Alle lokalen Datensätze zum Hochladen vormerken (erster Abgleich oder Kontowechsel). */
async function enqueueAll(store: Store) {
  for (const kind of KINDS) {
    for (const rec of await table(store, kind).all()) {
      const key = `${kind}:${rec.id}`;
      if (!(await store.raw.outbox.get(key))) {
        await store.raw.outbox.put({ id: key, kind, rid: rec.id, at: rec.updatedAt ?? Date.now(), deleted: false, rev: 0 });
      }
    }
  }
}

/** Einen heruntergeladenen Datensatz lokal übernehmen. Gibt true zurück, wenn sich lokal etwas geändert hat. */
async function applyRow(store: Store, row: RemoteRow, needPhotos: Set<string>): Promise<boolean> {
  if (!KINDS.includes(row.kind)) return false;
  const key = `${row.kind}:${row.id}`;
  const pending = await store.raw.outbox.get(key);
  if (pending) {
    // Lokale, noch nicht hochgeladene Änderung ist neuer oder gleich alt: sie gewinnt.
    if (pending.at >= row.updated_at) return false;
    await store.raw.outbox.delete(key);
  }
  const t = table(store, row.kind);
  const local = await t.get(row.id);
  if (local && local.updatedAt >= row.updated_at && !row.deleted) return false;

  if (row.deleted) {
    if (!local) return false;
    if (local.updatedAt > row.updated_at) return false;
    await t.delete(row.id);
    // Zugehörige Dateien auf diesem Gerät entfernen (werden nicht abgeglichen)
    if (row.kind === 'set') for (const f of setFileIds(local as unknown as BrickSet)) await store.raw.files.delete(f);
    if (row.kind === 'instruction') await store.raw.files.delete((local as unknown as Instruction).fileId);
    return true;
  }

  if (!isRecord(row.kind, row.id, row.data)) return false;
  const next = row.data;
  if (row.kind === 'set') {
    const set = next as unknown as BrickSet;
    const old = local as unknown as BrickSet | undefined;
    const keep = new Set(setFileIds(set));
    for (const f of old ? setFileIds(old) : []) if (!keep.has(f)) await store.raw.files.delete(f);
    for (const f of keep) if (!(await store.raw.files.get(f))) needPhotos.add(f);
  }
  await t.put(next);
  return true;
}

async function pull(store: Store, remote: Remote, st: SyncState, result: SyncResult): Promise<Set<string>> {
  const needPhotos = new Set<string>();
  // Mit Überlappung beginnen: bereits gesehene Datensätze kommen erneut, das ist harmlos (neuester Stand gewinnt).
  let since = st.cursor ? shiftIso(st.cursor, OVERLAP_MS) : null;
  // Datensätze mit genau der Serverzeit `since`, die in diesem Durchlauf schon verarbeitet wurden
  let seen = new Set<string>();
  for (let guard = 0; guard < 10000; guard++) {
    const rows = await remote.pull(since, PULL_LIMIT);
    const fresh = rows.filter((r) => !(since !== null && r.synced_at === since && seen.has(`${r.kind}:${r.id}`)));
    for (const r of fresh) {
      result.pulled++;
      if (await applyRow(store, r, needPhotos)) result.applied++;
    }
    if (!rows.length) break;
    const last = rows[rows.length - 1].synced_at ?? null;
    if (last !== since) seen = new Set();
    for (const r of rows) if (r.synced_at === last) seen.add(`${r.kind}:${r.id}`);
    since = last;
    if (last && (!st.cursor || last > st.cursor)) st.cursor = last;
    if (rows.length < PULL_LIMIT || !fresh.length) break;
  }
  return needPhotos;
}

async function push(store: Store, remote: Remote, result: SyncResult) {
  const uploaded = await uploadedPhotos(store);
  let photosChanged = false;

  // 1. Online zu löschende Fotos
  const all = await store.raw.outbox.all();
  for (const e of all.filter((x) => x.kind === 'photo-del')) {
    await remote.deletePhoto(`${remote.uid}/${e.rid}`);
    uploaded.delete(e.rid);
    photosChanged = true;
    await removeIfUnchanged(store, e);
  }

  // 2. Datensätze in Paketen. Neuere Datensatzarten getrennt, damit eine noch nicht aktualisierte
  //    Online-Datenbank (Prüfregel kennt die Art nicht) den Abgleich der übrigen Daten nicht blockiert.
  const entries = all.filter((x) => x.kind !== 'photo-del').sort((a, b) => a.at - b.at);
  const core = entries.filter((x) => CORE_KINDS.includes(x.kind as SyncKind));
  const newer = entries.filter((x) => !CORE_KINDS.includes(x.kind as SyncKind));
  await pushEntries(store, remote, core, uploaded, result, () => (photosChanged = true));
  try {
    await pushEntries(store, remote, newer, uploaded, result, () => (photosChanged = true));
  } catch (e) {
    if ((e as { code?: string })?.code !== CHECK_VIOLATION) throw e;
    console.warn('Online-Datenbank kennt Teilelisten/Einstellungen noch nicht (Migration fehlt); bleibt vorgemerkt.');
    result.deferred = newer.length;
  }
  if (photosChanged) await saveUploadedPhotos(store, uploaded);
}

const CORE_KINDS: SyncKind[] = ['set', 'instruction', 'manufacturer'];
/** Postgres-Fehlercode für eine verletzte Prüfregel (check constraint) */
const CHECK_VIOLATION = '23514';

async function pushEntries(
  store: Store,
  remote: Remote,
  entries: OutboxEntry[],
  uploaded: Set<string>,
  result: SyncResult,
  onPhoto: () => void,
) {
  for (let i = 0; i < entries.length; i += PUSH_BATCH) {
    const batch = entries.slice(i, i + PUSH_BATCH);
    const rows: RemoteRow[] = [];
    for (const e of batch) {
      const kind = e.kind as SyncKind;
      const rec = e.deleted ? undefined : await table(store, kind).get(e.rid);
      if (!rec) {
        rows.push({ kind, id: e.rid, data: null, updated_at: e.at, deleted: true });
        continue;
      }
      // Fotos vor dem Datensatz hochladen, damit andere Geräte sie finden
      for (const fileId of kind === 'set' ? setFileIds(rec as unknown as BrickSet) : []) {
        if (uploaded.has(fileId)) continue;
        const f = await store.raw.files.get(fileId);
        if (f) {
          await remote.uploadPhoto(`${remote.uid}/${fileId}`, f.blob);
          uploaded.add(fileId);
          onPhoto();
          result.photosUp++;
        }
      }
      rows.push({ kind, id: e.rid, data: rec, updated_at: rec.updatedAt ?? e.at, deleted: false });
    }
    await remote.push(rows);
    result.pushed += rows.length;
    for (const e of batch) await removeIfUnchanged(store, e);
  }
}

/** Eintrag nur entfernen, wenn er sich während des Hochladens nicht geändert hat. */
async function removeIfUnchanged(store: Store, e: OutboxEntry) {
  const now = await store.raw.outbox.get(e.id);
  if (now && now.rev === e.rev) await store.raw.outbox.delete(e.id);
}

async function downloadPhotos(store: Store, remote: Remote, need: Set<string>, result: SyncResult) {
  // Auch früher fehlgeschlagene Downloads erneut versuchen
  for (const set of await store.raw.sets.all()) {
    for (const f of setFileIds(set)) if (!(await store.raw.files.get(f))) need.add(f);
  }
  if (!need.size) return;
  const uploaded = await uploadedPhotos(store);
  for (const id of need) {
    const blob = await remote.downloadPhoto(`${remote.uid}/${id}`);
    if (!blob) continue;
    await store.raw.files.put({ id, name: 'foto.jpg', type: blob.type || 'image/jpeg', size: blob.size, blob, createdAt: Date.now() });
    uploaded.add(id);
    result.photosDown++;
  }
  await saveUploadedPhotos(store, uploaded);
}

/**
 * Ein vollständiger Abgleich: herunterladen, hochladen, fehlende Fotos holen.
 * `onApplied` wird aufgerufen, sobald sich lokal etwas geändert hat (Ansichten neu laden).
 */
export interface SyncOptions {
  /** nur herunterladen (z. B. ohne Plus): lokale Änderungen bleiben in der Warteschlange */
  readOnly?: boolean;
}

export async function syncOnce(store: Store, remote: Remote, onApplied?: () => void, opts: SyncOptions = {}): Promise<SyncResult> {
  const result: SyncResult = { pulled: 0, applied: 0, pushed: 0, photosUp: 0, photosDown: 0 };
  let st = await getSyncState(store);
  if (!st || st.uid !== remote.uid) {
    // Erster Abgleich mit diesem Konto: alles herunterladen, dann alles Lokale hochladen
    st = { uid: remote.uid, cursor: null };
    await enqueueAll(store);
  }
  const needPhotos = await pull(store, remote, st, result);
  await saveState(store, st);
  if (result.applied) onApplied?.();
  if (!opts.readOnly) await push(store, remote, result);
  await downloadPhotos(store, remote, needPhotos, result);
  if (result.photosDown) onApplied?.();
  st.lastSync = Date.now();
  await saveState(store, st);
  return result;
}

