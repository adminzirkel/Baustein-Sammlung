import { MANUFACTURERS, type Manufacturer } from '../data/manufacturers';
import type { CustomManufacturer } from '../types';
import { exactManufacturer } from './barcode';
import { notifyChange, storePromise } from './db';
import { useData } from './hooks';

import { t } from '../i18n';

export function customToManufacturer(c: CustomManufacturer): Manufacturer {
  const initials = c.name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return {
    id: c.id,
    name: c.name,
    short: initials || '??',
    color: '#5f6b7a',
    website: c.website,
    scale: c.scale,
    dataSource: 'manuell',
    instructionsNote: t('Eigener Hersteller.'),
    instructionsUrl: (n) => `https://www.google.com/search?q=${encodeURIComponent(`${c.name} ${n} Bauanleitung PDF`)}`,
    custom: true,
  };
}

/** Alle Hersteller (Katalog + eigene). */
export function useCatalog(): Manufacturer[] {
  const custom = useData(async () => (await storePromise).manufacturers.all(), []);
  const list = [...MANUFACTURERS];
  const own = (custom ?? []).map(customToManufacturer);
  // eigene Hersteller vor "Sonstige"
  list.splice(list.length - 1, 0, ...own);
  return list;
}

export function pick(list: Manufacturer[], id: string): Manufacturer {
  return list.find((m) => m.id === id) ?? list[list.length - 1];
}

/**
 * Eigene Hersteller, die es inzwischen fest in der Liste gibt (z. B. ein selbst angelegtes „BRYX“):
 * Sets auf den festen Eintrag umhängen und den eigenen entfernen, damit nichts doppelt erscheint.
 * Läuft bei jedem Start, kostet ohne eigene Hersteller nur einen Blick in die Tabelle.
 */
export async function mergeOwnMakers(): Promise<number> {
  const s = await storePromise;
  const target = new Map<string, string>();
  for (const own of await s.manufacturers.all()) {
    const fixed = exactManufacturer(MANUFACTURERS, own.name);
    if (fixed && fixed.id !== 'sonstige') target.set(own.id, fixed.id);
  }
  if (!target.size) return 0;
  const now = Date.now();
  for (const set of await s.sets.all()) {
    const to = target.get(set.manufacturerId);
    if (to) await s.sets.put({ ...set, manufacturerId: to, updatedAt: now });
  }
  for (const id of target.keys()) await s.manufacturers.delete(id);
  notifyChange();
  return target.size;
}
