import { useEffect, useState } from 'preact/hooks';

/**
 * Aussehen der App, pro Gerät gespeichert (ein Kinder-Tablet darf anders aussehen als das Handy der Eltern).
 * klar: ruhig wie eine Bauanleitung · bunt: Steinfarben und Noppen · laden: Spielzeugladen mit Markise und Regalen
 */
export type Look = 'klar' | 'bunt' | 'laden';
export const LOOKS: Look[] = ['klar', 'bunt', 'laden'];
export const DEFAULT_LOOK: Look = 'bunt';

const KEY = 'bs-look';
/** Farbe der Browser-Leiste je Aussehen */
const THEME_COLOR: Record<Look, string> = { klar: '#14263d', bunt: '#e1251b', laden: '#c8102e' };

export function readLook(): Look {
  try {
    const v = localStorage.getItem(KEY) as Look | null;
    return v && LOOKS.includes(v) ? v : DEFAULT_LOOK;
  } catch {
    return DEFAULT_LOOK;
  }
}

/** Aussehen am <html>-Element setzen; die Stylesheets reagieren auf data-look */
export function applyLook(look: Look) {
  document.documentElement.dataset.look = look;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[look]);
}

const listeners = new Set<(l: Look) => void>();

export function setLook(look: Look) {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* ohne Speicher gilt die Wahl bis zum Neuladen */
  }
  applyLook(look);
  listeners.forEach((f) => f(look));
}

export function useLook(): Look {
  const [look, set] = useState(readLook);
  useEffect(() => {
    listeners.add(set);
    return () => {
      listeners.delete(set);
    };
  }, []);
  return look;
}
