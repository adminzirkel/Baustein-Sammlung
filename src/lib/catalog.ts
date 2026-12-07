import { MANUFACTURERS, type Manufacturer } from '../data/manufacturers';
import type { CustomManufacturer } from '../types';
import { storePromise } from './db';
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
