// Lokale Datenbank im Browser (IndexedDB über Dexie).
// Ist IndexedDB nicht verfügbar (z. B. in manchen Vorschau-Umgebungen),
// wird ein flüchtiger Speicher im Arbeitsspeicher verwendet.
//
// Änderungen an Sets, Anleitungen und eigenen Herstellern werden in einer
// Ausgangsliste (outbox) vermerkt, damit der Online-Abgleich weiß, was
// hochgeladen werden muss. Der Abgleich selbst schreibt über `raw`, damit
// heruntergeladene Daten nicht wieder in der Ausgangsliste landen.
import Dexie, { type Table as DexieTable } from 'dexie';
import type { BrickSet, CustomManufacturer, Instruction, PartsList, Settings, StoredFile, SyncedSettings } from '../types';
import { DEFAULT_SETTINGS, setFileIds } from '../types';


export interface Table<T extends { id: string }> {
  all(): Promise<T[]>;
  get(id: string): Promise<T | undefined>;
  put(v: T): Promise<void>;
  delete(id: string): Promise<void>;
  where<K extends keyof T>(field: K, value: T[K]): Promise<T[]>;
}

interface KV {
  id: string;
  value: unknown;
}

/** Synchronisierte Datensatzarten (entspricht `records.kind` online). */
export type SyncKind = 'set' | 'instruction' | 'manufacturer' | 'parts' | 'settings';
/** Ausgangsliste: zusätzlich Fotos, die online gelöscht werden müssen. */
export type OutboxKind = SyncKind | 'photo-del';

export interface OutboxEntry {
  /** `${kind}:${rid}` */
  id: string;
  kind: OutboxKind;
  rid: string;
  /** Zeitpunkt der Änderung (für Löschungen der Löschzeitpunkt) */
  at: number;
  deleted: boolean;
  /** Eindeutige Revision, damit eine neuere Änderung während des Hochladens nicht verloren geht */
  rev: number;
}

class AppDexie extends Dexie {
  sets!: DexieTable<BrickSet, string>;
  instructions!: DexieTable<Instruction, string>;
  files!: DexieTable<StoredFile, string>;
  manufacturers!: DexieTable<CustomManufacturer, string>;
  kv!: DexieTable<KV, string>;
  outbox!: DexieTable<OutboxEntry, string>;
  parts!: DexieTable<PartsList, string>;
  prefs!: DexieTable<SyncedSettings, string>;
  constructor() {
    super('baustein-sammlung');
    this.version(1).stores({
      sets: 'id, manufacturerId, status, updatedAt',
      instructions: 'id, setId, updatedAt',
      files: 'id',
      manufacturers: 'id',
      kv: 'id',
    });
    this.version(2).stores({
      outbox: 'id, kind',
    });
    this.version(3).stores({
      parts: 'id, setId',
      prefs: 'id',
    });
  }
}

function dexieTable<T extends { id: string }>(t: DexieTable<T, string>): Table<T> {
  return {
    all: () => t.toArray(),
    get: (id) => t.get(id),
    put: async (v) => {
      await t.put(v);
    },
    delete: (id) => t.delete(id),
    where: (field, value) => t.where(field as string).equals(value as never).toArray(),
  };
}

function memoryTable<T extends { id: string }>(): Table<T> {
  const m = new Map<string, T>();
  return {
    all: async () => [...m.values()],
    get: async (id) => m.get(id),
    put: async (v) => {
      m.set(v.id, v);
    },
    delete: async (id) => {
      m.delete(id);
    },
    where: async (field, value) => [...m.values()].filter((v) => v[field] === value),
  };
}

interface RawTables {
  sets: Table<BrickSet>;
  instructions: Table<Instruction>;
  files: Table<StoredFile>;
  manufacturers: Table<CustomManufacturer>;
  kv: Table<KV>;
  outbox: Table<OutboxEntry>;
  parts: Table<PartsList>;
  prefs: Table<SyncedSettings>;
}

export interface Store {
  persistent: boolean;
  sets: Table<BrickSet>;
  instructions: Table<Instruction>;
  files: Table<StoredFile>;
  manufacturers: Table<CustomManufacturer>;
  parts: Table<PartsList>;
  /** Abgeglichene Einstellungen (Rebrickable-Schlüssel) */
  prefs: Table<SyncedSettings>;
  kv: Table<KV>;
  /** Direkter Zugriff ohne Vermerk in der Ausgangsliste (nur für den Abgleich) */
  raw: RawTables;
}

// --- Ausgangsliste ---
let revCounter = 0;
function nextRev() {
  revCounter = (revCounter + 1) % 1000;
  return Date.now() * 1000 + revCounter;
}

type WriteListener = () => void;
const writeListeners = new Set<WriteListener>();
/** Wird nach jeder lokalen Änderung an synchronisierten Daten aufgerufen. */
export function onLocalWrite(fn: WriteListener): () => void {
  writeListeners.add(fn);
  return () => writeListeners.delete(fn);
}

export const UPLOADED_PHOTOS_KEY = 'sync-photos';

export async function markOutbox(raw: RawTables, kind: OutboxKind, rid: string, at: number, deleted: boolean) {
  await raw.outbox.put({ id: `${kind}:${rid}`, kind, rid, at, deleted, rev: nextRev() });
  for (const fn of writeListeners) fn();
}

// Eine lokale Änderung muss immer neuer sein als der Stand, auf dem sie aufbaut – auch wenn die Uhr
// eines anderen Geräts vorgeht. Sonst würde der Abgleich sie als veraltet verwerfen.
function tracked<T extends { id: string; updatedAt: number }>(raw: RawTables, kind: SyncKind, t: Table<T>): Table<T> {
  return {
    ...t,
    put: async (v) => {
      const prev = await t.get(v.id);
      if (prev && !(v.updatedAt > prev.updatedAt)) v.updatedAt = prev.updatedAt + 1;
      await t.put(v);
      await markOutbox(raw, kind, v.id, v.updatedAt, false);
    },
    delete: async (id) => {
      const prev = await t.get(id);
      await t.delete(id);
      await markOutbox(raw, kind, id, Math.max(Date.now(), (prev?.updatedAt ?? 0) + 1), true);
    },
  };
}

/** Dateien werden nicht abgeglichen, aber hochgeladene Fotos müssen online mitgelöscht werden. */
function trackedFiles(raw: RawTables): Table<StoredFile> {
  return {
    ...raw.files,
    delete: async (id) => {
      await raw.files.delete(id);
      const uploaded = ((await raw.kv.get(UPLOADED_PHOTOS_KEY))?.value as string[] | undefined) ?? [];
      if (uploaded.includes(id)) await markOutbox(raw, 'photo-del', id, Date.now(), true);
    },
  };
}

function buildStore(persistent: boolean, raw: RawTables): Store {
  return {
    persistent,
    sets: tracked(raw, 'set', raw.sets),
    instructions: tracked(raw, 'instruction', raw.instructions),
    files: trackedFiles(raw),
    manufacturers: tracked(raw, 'manufacturer', raw.manufacturers),
    parts: tracked(raw, 'parts', raw.parts),
    prefs: tracked(raw, 'settings', raw.prefs),
    kv: raw.kv,
    raw,
  };
}

export function memoryStore(): Store {
  return buildStore(false, {
    sets: memoryTable(),
    instructions: memoryTable(),
    files: memoryTable(),
    manufacturers: memoryTable(),
    kv: memoryTable(),
    outbox: memoryTable(),
    parts: memoryTable(),
    prefs: memoryTable(),
  });
}

async function openStore(): Promise<Store> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('kein IndexedDB');
    const d = new AppDexie();
    await d.open();
    return buildStore(true, {
      sets: dexieTable(d.sets),
      instructions: dexieTable(d.instructions),
      files: dexieTable(d.files),
      manufacturers: dexieTable(d.manufacturers),
      kv: dexieTable(d.kv),
      outbox: dexieTable(d.outbox),
      parts: dexieTable(d.parts),
      prefs: dexieTable(d.prefs),
    });
  } catch (err) {
    console.warn('IndexedDB nicht verfügbar, Daten werden nur vorübergehend gespeichert', err);
    return memoryStore();
  }
}

export const storePromise = openStore();

// --- Änderungsbenachrichtigung, damit Ansichten neu laden ---
type Listener = () => void;
const listeners = new Set<Listener>();
export function onChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function notifyChange() {
  for (const fn of listeners) fn();
}

// Gerätebezogene Einstellungen liegen in kv, der Rebrickable-Schlüssel wird abgeglichen (prefs).
export async function getSettings(): Promise<Settings> {
  const s = await storePromise;
  const row = await s.kv.get('settings');
  const local = { ...((row?.value as Partial<Settings>) ?? {}) };
  const synced = await s.prefs.get('main');
  if (local.rebrickableKey !== undefined) {
    // Schlüssel aus älteren Versionen einmalig in die abgeglichenen Einstellungen übernehmen
    if (!synced?.rebrickableKey) await s.prefs.put({ id: 'main', rebrickableKey: local.rebrickableKey, updatedAt: Date.now() });
    const { rebrickableKey: _old, ...rest } = local;
    await s.kv.put({ id: 'settings', value: rest });
    return { ...DEFAULT_SETTINGS, ...rest, rebrickableKey: synced?.rebrickableKey || local.rebrickableKey };
  }
  return { ...DEFAULT_SETTINGS, ...local, rebrickableKey: synced?.rebrickableKey };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const s = await storePromise;
  const current = await getSettings();
  const next = { ...current, ...patch };
  const { rebrickableKey, ...local } = next;
  await s.kv.put({ id: 'settings', value: local });
  if ('rebrickableKey' in patch && rebrickableKey !== current.rebrickableKey) {
    await s.prefs.put({ id: 'main', rebrickableKey, updatedAt: Date.now() });
  }
  notifyChange();
  return next;
}

/** Löscht ein Set samt Anleitungen und Dateien. */
export async function deleteSetDeep(id: string) {
  const s = await storePromise;
  const set = await s.sets.get(id);
  for (const ins of await s.instructions.where('setId', id)) {
    await s.files.delete(ins.fileId);
    await s.instructions.delete(ins.id);
  }
  if (set) for (const f of setFileIds(set)) await s.files.delete(f);
  if (await s.parts.get(id)) await s.parts.delete(id);
  // Zwischenstand vom Teileliste-Lesen (nur auf diesem Gerät)
  await s.kv.delete(`pl-draft|${id}`);
  await s.sets.delete(id);
  notifyChange();
}

export async function deleteInstruction(id: string) {
  const s = await storePromise;
  const ins = await s.instructions.get(id);
  if (ins) await s.files.delete(ins.fileId);
  await s.instructions.delete(id);
  notifyChange();
}
