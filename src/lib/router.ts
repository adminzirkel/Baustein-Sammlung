// Einfache Navigation über den URL-Anker (#/pfad). Funktioniert ohne Server-Konfiguration
// und unterstützt die Zurück-Taste von Android.
import { useEffect, useState } from 'preact/hooks';
import { motionOn } from './look';

export function currentPath(): string {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/';
}

let depth = 0;
window.addEventListener('popstate', () => {
  depth = Math.max(0, depth - 1);
});

export function navigate(path: string, replace = false) {
  const url = '#' + path;
  if (replace) history.replaceState(null, '', url);
  else {
    history.pushState(null, '', url);
    depth++;
  }
  window.dispatchEvent(new Event('app:navigate'));
}

/** Zurück innerhalb der App; ohne Verlauf zur angegebenen Seite. */
export function back(fallback = '/') {
  if (depth > 0) history.back();
  else navigate(fallback, true);
}

// --- Weiche Übergänge zwischen den Seiten (View Transitions, wo der Browser sie kann) ---
type Transition = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
type WithTransitions = Document & { startViewTransition?: (update: () => Promise<void>) => Transition };

/** Set, dessen Schachtel gerade zur großen Set-Seite „aufgeht“ – beim Zurückgehen schließt sie sich wieder */
let heroSet: string | null = null;
const named = new Set<HTMLElement>();
function nameHero(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty('view-transition-name', 'set-hero');
  named.add(el);
}
/** Beim Antippen einer Schachtel: ihr Bild wird im Übergang zum großen Bild der Set-Seite */
export function markHero(el: HTMLElement | null, setId: string) {
  heroSet = setId;
  nameHero(el);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Warten, bis die neue Seite steht (ihre Daten kommen aus der Datenbank), höchstens gut 300 ms */
async function settle(prev: string, next: string) {
  for (let i = 0; i < 20; i++) {
    await wait(16);
    if (!document.querySelector('.main .loading')) break;
  }
  if (heroSet && next === '/' && prev === `/set/${heroSet}`) {
    nameHero(document.querySelector<HTMLElement>(`[data-set="${CSS.escape(heroSet)}"] .toybox-window`));
  }
}

let shown = currentPath();

export function useRoute(): string {
  const [path, setPath] = useState(shown);
  useEffect(() => {
    const update = () => {
      const next = currentPath();
      if (next === shown) return;
      const prev = shown;
      shown = next;
      const doc = document as WithTransitions;
      if (!doc.startViewTransition || !motionOn() || document.visibilityState !== 'visible') {
        named.forEach((el) => el.style.removeProperty('view-transition-name'));
        named.clear();
        setPath(next);
        return;
      }
      const vt = doc.startViewTransition(async () => {
        setPath(next);
        await settle(prev, next);
      });
      const done = () => {
        named.forEach((el) => el.style.removeProperty('view-transition-name'));
        named.clear();
      };
      vt.ready.catch(() => undefined);
      vt.updateCallbackDone.catch(() => undefined);
      vt.finished.then(done, done);
    };
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    window.addEventListener('app:navigate', update);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
      window.removeEventListener('app:navigate', update);
    };
  }, []);
  return path;
}

/** Prüft einen Pfad gegen ein Muster wie /set/:id und liefert die Parameter. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}
