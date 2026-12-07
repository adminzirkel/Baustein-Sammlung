// Adresse der App. Ist in deploy/site.json eine eigene Domain eingetragen, zeigt die alte
// GitHub-Adresse einen Umzugshinweis – aber erst, wenn die neue Adresse wirklich erreichbar ist.
import { useEffect, useState } from 'preact/hooks';
import site from '../../deploy/site.json';

export const OLD_HOST = 'adminzirkel.github.io';

/** Neue Adresse, wenn die App unter der alten läuft und umgezogen ist; sonst null */
export function newAddress(domain: string = site.domain, host = location.hostname): string | null {
  if (!domain || host !== OLD_HOST || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) return null;
  return `https://${domain}/`;
}

let check: Promise<boolean> | null = null;

/** Neue Adresse, sobald sie antwortet (GitHub Pages erlaubt den Abruf von anderen Seiten) */
export function useMovedTo(): string | null {
  const target = newAddress();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!target) return;
    check ??= fetch(target + 'manifest.webmanifest', { cache: 'no-store', credentials: 'omit' }).then(
      (r) => r.ok,
      () => false,
    );
    check.then(setOk);
  }, [target]);
  return target && ok ? target : null;
}
