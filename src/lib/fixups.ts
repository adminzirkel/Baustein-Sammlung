// Einmalige, kleine Korrekturen an gespeicherten Daten nach einem Update.
import { mergeOwnMakers } from './catalog';
import { notifyChange, storePromise } from './db';
import { tidyShopName } from './finder';

const KEY = 'bs-fix-namen-1';

/** Set-Namen, die als englischer Shop-Titel gespeichert wurden („Buy … online“), bereinigen */
export async function runFixups() {
  await mergeOwnMakers().catch(() => undefined);
  try {
    if (localStorage.getItem(KEY)) return;
    const s = await storePromise;
    let changed = 0;
    for (const set of await s.sets.all()) {
      if (!/^buy\s+.+\s+online$/i.test(set.name.trim())) continue;
      const name = tidyShopName(set.name);
      if (name === set.name) continue;
      await s.sets.put({ ...set, name, updatedAt: Date.now() });
      changed++;
    }
    if (changed) notifyChange();
    localStorage.setItem(KEY, '1');
  } catch {
    /* beim nächsten Start noch einmal */
  }
}
