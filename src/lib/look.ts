import { useEffect, useState } from 'preact/hooks';

/**
 * Aussehen der App, pro Gerät gespeichert (ein Kinder-Tablet darf anders aussehen als das Handy der Eltern).
 * klar: ruhig wie eine Bauanleitung · bunt: Steinfarben und Noppen · laden: Spielzeugladen mit Markise und Regalen
 */
export type Look = 'klar' | 'bunt' | 'laden';
export const LOOKS: Look[] = ['klar', 'bunt', 'laden'];
export const DEFAULT_LOOK: Look = 'bunt';

const KEY = 'bs-look';
const MOTION_KEY = 'bs-motion';
/** Farbe der Browser-Leiste je Aussehen, hell und dunkel */
const THEME_COLOR: Record<Look, [string, string]> = {
  klar: ['#14263d', '#0f1b2b'],
  bunt: ['#e1251b', '#141a2e'],
  laden: ['#c8102e', '#0e1430'],
};
const dark = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function readLook(): Look {
  try {
    const v = localStorage.getItem(KEY) as Look | null;
    return v && LOOKS.includes(v) ? v : DEFAULT_LOOK;
  } catch {
    return DEFAULT_LOOK;
  }
}

/** Bewegung (Animationen, Konfetti, Übergänge): an, außer man schaltet sie aus */
export function readMotion(): boolean {
  try {
    return localStorage.getItem(MOTION_KEY) !== 'aus';
  } catch {
    return true;
  }
}

/** Darf sich gerade etwas bewegen? Eigene Einstellung und die des Systems („Bewegung reduzieren“) */
export function motionOn(): boolean {
  return document.documentElement.dataset.motion !== 'aus' && !reduced?.matches;
}

/** Aussehen am <html>-Element setzen; die Stylesheets reagieren auf data-look und data-motion */
export function applyLook(look: Look, motion = readMotion()) {
  const root = document.documentElement;
  root.dataset.look = look;
  root.dataset.motion = motion ? 'an' : 'aus';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[look][dark?.matches ? 1 : 0]);
}
dark?.addEventListener?.('change', () => applyLook(readLook()));

const listeners = new Set<(l: Look) => void>();
const motionListeners = new Set<(m: boolean) => void>();

export function setLook(look: Look) {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* ohne Speicher gilt die Wahl bis zum Neuladen */
  }
  applyLook(look);
  listeners.forEach((f) => f(look));
}

export function setMotion(on: boolean) {
  try {
    localStorage.setItem(MOTION_KEY, on ? 'an' : 'aus');
  } catch {
    /* gilt bis zum Neuladen */
  }
  applyLook(readLook(), on);
  motionListeners.forEach((f) => f(on));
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

export function useMotion(): boolean {
  const [on, set] = useState(readMotion);
  useEffect(() => {
    motionListeners.add(set);
    return () => {
      motionListeners.delete(set);
    };
  }, []);
  return on;
}
