// Lokale Datenbank im Browser (IndexedDB über Dexie).
// Ist IndexedDB nicht verfügbar (z. B. in manchen Vorschau-Umgebungen),
// wird ein flüchtiger Speicher im Arbeitsspeicher verwendet.
import Dexie, { type Table as DexieTable } from 'dexie';
import type { BrickSet, CustomManufacturer, Instruction, Settings, StoredFile } from '../types';
import { DEFAULT_SETTINGS } from '../types';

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

class AppDexie extends Dexie {
  sets!: DexieTable<BrickSet, string>;
  instructions!: DexieTable<Instruction, string>;
  files!: DexieTable<StoredFile, string>;
  manufacturers!: DexieTable<CustomManufacturer, string>;
  kv!: DexieTable<KV, string>;
  constructor() {
    super('baustein-sammlung');
    this.version(1).stores({
      sets: 'id, manufacturerId, status, updatedAt',
      instructions: 'id, setId, updatedAt',
      files: 'id',
      manufacturers: 'id',
      kv: 'id',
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

export interface Store {
  persistent: boolean;
  sets: Table<BrickSet>;
  instructions: Table<Instruction>;
  files: Table<StoredFile>;
  manufacturers: Table<CustomManufacturer>;
  kv: Table<KV>;
}

async function openStore(): Promise<Store> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('kein IndexedDB');
    const d = new AppDexie();
    await d.open();
    return {
      persistent: true,
      sets: dexieTable(d.sets),
      instructions: dexieTable(d.instructions),
      files: dexieTable(d.files),
      manufacturers: dexieTable(d.manufacturers),
      kv: dexieTable(d.kv),
    };
  } catch (err) {
    console.warn('IndexedDB nicht verfügbar, Daten werden nur vorübergehend gespeichert', err);
    return {
      persistent: false,
      sets: memoryTable(),
      instructions: memoryTable(),
      files: memoryTable(),
      manufacturers: memoryTable(),
      kv: memoryTable(),
    };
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

export async function getSettings(): Promise<Settings> {
  const s = await storePromise;
  const row = await s.kv.get('settings');
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const s = await storePromise;
  const next = { ...(await getSettings()), ...patch };
  await s.kv.put({ id: 'settings', value: next });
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
  if (set?.imageFileId) await s.files.delete(set.imageFileId);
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
