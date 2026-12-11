// Sticker-Fakten aus der Datenbank und vom Gerät holen (nur im Browser).
import { storePromise } from './db';
import { lastBackup } from './backup';
import { applyFeasts, readFeastPrefs } from './feasts';
import { readCollectionStart, rememberCollectionStart } from './birthdays';
import { isOwned, type BrickSet } from '../types';
import { collectFacts, readDays, readEvents, type StickerFacts } from './stickers';

export async function loadStickerFacts(): Promise<StickerFacts> {
  const s = await storePromise;
  const [sets, instructions, parts, last] = await Promise.all([s.sets.all(), s.instructions.all(), s.parts.all(), lastBackup(s)]);
  noteCollectionStart(sets);
  return collectFacts(sets, instructions, parts, {
    backups: last ? 1 : 0,
    events: readEvents(),
    days: readDays().length,
    chosen: readFeastPrefs().chosen,
  });
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Geburtstag der Sammlung: frühestes Kaufdatum oder Anlegedatum eines eigenen Sets merken */
function noteCollectionStart(sets: BrickSet[]) {
  let first: string | null = null;
  for (const x of sets) {
    if (!isOwned(x)) continue;
    let d = x.purchaseDate && /^\d{4}-\d{2}-\d{2}/.test(x.purchaseDate) ? x.purchaseDate.slice(0, 10) : null;
    // Anlegedatum nur, wenn es echt aussieht (die App gibt es erst seit 2025)
    if (!d && x.createdAt > Date.UTC(2020, 0, 1)) {
      const c = new Date(x.createdAt);
      d = `${c.getFullYear()}-${pad(c.getMonth() + 1)}-${pad(c.getDate())}`;
    }
    if (d && (!first || d < first)) first = d;
  }
  if (first !== readCollectionStart()) {
    rememberCollectionStart(first);
    applyFeasts();
  }
}
