// Anleitungssuche über die eigene Supabase-Funktion „anleitung-suchen“ (Tavily-Websuche + PDF-Abruf).
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config';
import type { Manufacturer } from '../data/manufacturers';
import type { BrickSet } from '../types';
import { getAccessToken } from './cloud';
import { storePromise } from './db';

import { t } from '../i18n';
import { serverText } from '../i18n/server';

export interface Found {
  title: string;
  url: string;
  domain: string;
  pdf: boolean;
  official: boolean;
  snippet: string;
  score: number;
  /** Woran der Treffer als passend erkannt wurde (Setnummer oder Name kommt darin vor) */
  match?: 'nummer' | 'name';
  /** Direkt vom Hersteller (Produktseite oder Anleitungsverzeichnis) */
  direct?: boolean;
  /** Hinweis, was nach dem Öffnen zu tun ist (z. B. bei Google Drive) */
  hint?: string;
}

export type FinderErrorKind = 'auth' | 'blocked' | 'notPdf' | 'tooLarge' | 'setup' | 'other';

export class FinderError extends Error {
  constructor(
    message: string,
    public kind: FinderErrorKind,
  ) {
    super(message);
  }
}

export const ENDPOINT = `${SUPABASE_URL}/functions/v1/anleitung-suchen`;
const MAX_BYTES = 200 * 1024 * 1024;

function hostOf(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Offizielle Domain eines Herstellers (für die gezielte Suche auf dessen Seite). */
export function officialDomain(m: Manufacturer): string {
  const fromSite = hostOf(m.website);
  if (fromSite) return fromSite;
  const direct = hostOf(m.instructionsUrl?.('1'));
  return direct && !/google\./.test(direct) ? direct : '';
}

export async function call(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  const token = await getAccessToken();
  if (!token) throw new FinderError(t('Die Suche gibt es nur mit Online-Konto. Bitte in den Einstellungen anmelden.'), 'auth');
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new FinderError(t('Keine Verbindung zum Suchdienst. Bist du online?'), 'other');
  }
  if (res.ok) return res;
  let data: {
    error?: string;
    blocked?: boolean;
    notPdf?: boolean;
    tooLarge?: boolean;
  } = {};
  try {
    data = await res.json();
  } catch {
    /* keine JSON-Antwort */
  }
  if (res.status === 401) throw new FinderError(serverText(data.error) || t('Anmeldung abgelaufen. Bitte neu anmelden.'), 'auth');
  if (data.blocked) throw new FinderError(serverText(data.error) || t('Diese Seite erlaubt keinen automatischen Download.'), 'blocked');
  if (data.notPdf) throw new FinderError(serverText(data.error) || t('Unter diesem Link liegt keine PDF-Datei.'), 'notPdf');
  if (data.tooLarge || res.status === 413) throw new FinderError(serverText(data.error) || t('Die Datei ist zu groß.'), 'tooLarge');
  if (res.status === 404 || res.status === 503) {
    throw new FinderError(serverText(data.error) || t('Der Suchdienst ist noch nicht eingerichtet.'), 'setup');
  }
  throw new FinderError(serverText(data.error) || t('Fehler {0} beim Suchdienst.', [res.status]), 'other');
}

export async function findInstructions(m: Manufacturer, set: Pick<BrickSet, 'setNumber' | 'name'>, signal?: AbortSignal): Promise<Found[]> {
  const brand = m.id === 'sonstige' || m.custom ? '' : m.name;
  const res = await call(
    {
      action: 'search',
      brand,
      setNumber: set.setNumber.trim(),
      name: set.name.trim(),
      domain: officialDomain(m),
    },
    signal,
  );
  const data = (await res.json()) as { results?: Found[] };
  return Array.isArray(data.results) ? data.results : [];
}

/** PDF über die Funktion laden (umgeht CORS, prüft Adresse und Dateiart). */
export async function downloadPdf(url: string, onProgress?: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<File> {
  const res = await call({ action: 'fetch', url }, signal);
  let name = 'anleitung.pdf';
  try {
    name = decodeURIComponent(res.headers.get('X-Filename') ?? '') || name;
  } catch {
    /* Name bleibt Standard */
  }
  const total = Number(res.headers.get('Content-Length') ?? 0);
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  const reader = res.body?.getReader();
  if (!reader) throw new FinderError(t('Leere Antwort vom Suchdienst.'), 'other');
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      loaded += value.length;
      if (loaded > MAX_BYTES) throw new FinderError(t('Die Datei ist zu groß für den Direktimport. Bitte „Öffnen“ und die PDF selbst laden.'), 'tooLarge');
      chunks.push(value);
      onProgress?.(loaded, total);
    }
  } catch (e) {
    reader.cancel().catch(() => undefined);
    if (e instanceof FinderError || (e as Error).name === 'AbortError') throw e;
    throw new FinderError(t('Download abgebrochen. Bitte nochmal versuchen – oder „Öffnen“ und die PDF selbst laden.'), 'other');
  }
  const head = chunks[0];
  if (!head || head[0] !== 0x25 || head[1] !== 0x50 || head[2] !== 0x44 || head[3] !== 0x46) {
    throw new FinderError(t('Unter diesem Link liegt keine PDF-Datei.'), 'notPdf');
  }
  return new File(chunks as BlobPart[], name, { type: 'application/pdf' });
}

// --- Set-Info (Name, Teilezahl, Bild) für Hersteller ohne eigene Datenbank ---

export interface SetInfo {
  name: string;
  pieces?: number;
  image?: string;
  url: string;
  domain: string;
  official: boolean;
  /** Setnummer steht im Titel oder in der Adresse des Treffers */
  match: boolean;
}

/**
 * Shop-Zusätze aus einem Produktnamen entfernen: „Buy The Grinch: Present Sleigh online“ → „The Grinch: Present Sleigh“,
 * „Feuerwehrstation online kaufen“ → „Feuerwehrstation“.
 */
export function tidyShopName(name: string): string {
  const out = name
    .trim()
    .replace(/^buy\s+(.+?)\s+online$/i, '$1')
    .replace(/\s+(?:jetzt\s+)?(?:online\s+)?(?:kaufen|bestellen)$/i, '')
    .replace(/\s+online$/i, '')
    .trim();
  return out || name.trim();
}

export async function findSetInfo(m: Manufacturer, setNumber: string, signal?: AbortSignal): Promise<SetInfo[]> {
  const brand = m.id === 'sonstige' || m.custom ? '' : m.name;
  const res = await call({ action: 'info', brand, setNumber: setNumber.trim(), domain: officialDomain(m) }, signal);
  const data = (await res.json()) as { candidates?: SetInfo[] };
  return Array.isArray(data.candidates)
    ? data.candidates.filter((c) => c && typeof c.name === 'string' && typeof c.url === 'string').map((c) => ({ ...c, name: tidyShopName(c.name) }))
    : [];
}

// --- Strichcode (EAN) → Hersteller, Setnummer und Set-Daten ---

export interface EanHit {
  /** Marke laut Quelle, z. B. „LEGO“, „LEGO Duplo“, „BlueBrixx“ */
  brand: string;
  setNumber: string;
  name?: string;
  pieces?: number;
  year?: number;
  theme?: string;
  image?: string;
  url: string;
  domain: string;
  /** shop: Hersteller-Shop, datenbank: Brickset (LEGO), web: Websuche (bitte prüfen) */
  source: 'shop' | 'datenbank' | 'web';
}

export interface EanResult {
  ean: string;
  hits: EanHit[];
  /** Marke, die sich am Code erkennen lässt (LEGO), auch wenn das Set nicht gefunden wurde */
  brandGuess?: string;
  /** z. B. aufgebrauchtes Suchkontingent */
  note?: string;
}

export async function findByEan(ean: string, signal?: AbortSignal): Promise<EanResult> {
  const res = await call({ action: 'ean', ean }, signal);
  const data = (await res.json()) as Partial<EanResult>;
  const hits = Array.isArray(data.hits)
    ? data.hits
        .filter((h) => h && typeof h.setNumber === 'string' && h.setNumber && typeof h.url === 'string')
        .map((h) => (typeof h.name === 'string' ? { ...h, name: tidyShopName(h.name) } : h))
    : [];
  return { ean: typeof data.ean === 'string' ? data.ean : ean, hits, brandGuess: data.brandGuess, note: data.note };
}

// --- Automatische Anleitungssuche nach dem Anlegen ---
const autoSearch = new Set<string>();
/** Nach dem Speichern eines neuen Sets: in der Set-Ansicht gleich suchen. */
export const requestAutoSearch = (setId: string) => autoSearch.add(setId);
export const consumeAutoSearch = (setId: string) => autoSearch.delete(setId);

// --- Zwischenspeicher der Treffer (nur auf diesem Gerät), damit das Kontingent geschont wird ---
const CACHE_DAYS = 30;
interface CachedResults {
  key: string;
  at: number;
  results: Found[];
}
// „v3“: Treffer älterer Versionen werden verworfen (v2: Prüfung auf Nummer/Name, v3: weitere Hersteller direkt)
const cacheKey = (m: Manufacturer, set: Pick<BrickSet, 'setNumber' | 'name'>) =>
  `v3|${m.id}|${set.setNumber.trim()}|${set.setNumber.trim() ? '' : set.name.trim()}`;

export async function cachedResults(m: Manufacturer, set: BrickSet): Promise<Found[] | null> {
  const s = await storePromise;
  const row = (await s.kv.get(`finder:${set.id}`))?.value as CachedResults | undefined;
  if (!row || row.key !== cacheKey(m, set) || Date.now() - row.at > CACHE_DAYS * 864e5) return null;
  return row.results;
}

export async function saveResults(m: Manufacturer, set: BrickSet, results: Found[]) {
  const s = await storePromise;
  await s.kv.put({ id: `finder:${set.id}`, value: { key: cacheKey(m, set), at: Date.now(), results } satisfies CachedResults });
}
