// Sprache der Oberfläche. Die deutschen Texte im Code sind zugleich die Schlüssel; en.ts enthält die
// englischen Übersetzungen. Fehlt eine Übersetzung, erscheint der deutsche Text.
import { EN } from './en';

export type Lang = 'de' | 'en';
export type LangChoice = Lang | 'auto';

const KEY = 'nb-lang';

function stored(): LangChoice {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return v === 'de' || v === 'en' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/** Sprache des Geräts: Deutsch, wenn Deutsch vor Englisch bevorzugt wird; sonst Englisch. */
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    if (/^de\b/i.test(l)) return 'de';
    if (/^en\b/i.test(l)) return 'en';
  }
  return languages.length ? 'en' : 'de';
}

function initial(): Lang {
  const s = stored();
  if (s !== 'auto') return s;
  // Ohne Browser (Tests) bleibt es bei Deutsch
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'de';
  return detectLang(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

export const LANG: Lang = initial();
export const langChoice = (): LangChoice => stored();

/** Für Zahlen und Datumsangaben */
export const LOCALE =
  LANG === 'de' ? 'de-DE' : typeof navigator !== 'undefined' && /^en\b/i.test(navigator.language) ? navigator.language : 'en-GB';

if (typeof document !== 'undefined') document.documentElement.lang = LANG;

/** Sprache wechseln: wird gespeichert, die App lädt neu */
export function setLang(choice: LangChoice) {
  try {
    if (choice === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* privat-Modus */
  }
  location.reload();
}

type Params = readonly unknown[] | Record<string, unknown>;

/**
 * Gleiches deutsches Wort, aber verschiedene englische Übersetzungen? Dann mit Zusatz hinter „||“ unterscheiden:
 * t('Hersteller||Überschrift') zeigt deutsch „Hersteller“, englisch „Brands“ (statt „Brand“).
 */
const lookup = (lang: Lang, de: string) => (lang === 'en' ? EN[de] : undefined) ?? de.split('||')[0];

/** Übersetzt einen deutschen Text; {0}, {1} … werden durch die Parameter ersetzt. */
export function t(de: string, params?: Params): string {
  return tIn(LANG, de, params);
}

/** Übersetzung in einer bestimmten Sprache (für Tests) */
export function tIn(lang: Lang, de: string, params?: Params): string {
  const s = lookup(lang, de);
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (_m, k: string) => {
    const v = (params as Record<string, unknown>)[k];
    return v === undefined || v === null ? '' : String(v);
  });
}

/**
 * Wie t(), aber Platzhalter dürfen Elemente sein (z. B. fett gesetzte Wörter):
 * tx('Den Reiter {0} öffnen.', <b>API</b>) → ['Den Reiter ', <b>API</b>, ' öffnen.']
 */
export function tx<N>(de: string, ...nodes: N[]): (string | N)[] {
  const s = lookup(LANG, de);
  const out: (string | N)[] = [];
  let last = 0;
  for (const m of s.matchAll(/\{(\d+)\}/g)) {
    if (m.index! > last) out.push(s.slice(last, m.index));
    out.push(nodes[Number(m[1])]);
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
