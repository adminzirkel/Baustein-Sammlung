// Server-Funktion „anleitung-suchen“ (Supabase Edge Function).
//
// Aktionen (POST, JSON):
//  * search: sucht Bauanleitungen – zuerst direkt beim Hersteller (Produktseite, Anleitungsverzeichnis),
//            sonst über Tavily – und liefert bewertete Treffer.
//  * fetch:  lädt eine öffentlich erreichbare PDF und reicht sie an die App weiter
//            (der Browser darf fremde Seiten wegen CORS nicht direkt abrufen).
//  * info:   sucht Name, Teilezahl und Bild eines Sets (für Hersteller ohne eigene Datenbank).
//  * ean:    findet zu einem Strichcode Hersteller, Setnummer und Set-Daten (Brickset, Hersteller-Shops, sonst Websuche).
//
// Sicherheit:
//  * Nur für angemeldete Nutzer MIT Authenticator-Code (aal2); das Token wird beim Auth-Server geprüft.
//  * Nur http(s), keine IP-Adressen oder internen Hostnamen, höchstens 5 Weiterleitungen, Größenlimit,
//    Inhalt muss mit „%PDF“ beginnen.
//  * Sperrt eine Seite automatische Zugriffe (401/403/429), wird das respektiert und nicht umgangen;
//    was robots.txt verbietet (z. B. Downloads von Google Drive), wird nur als Link angezeigt.
//
// Der Code ist laufzeitunabhängig (Deno in Supabase, Node in den Tests).

import { PlayError, verifyPlus } from './plus.ts';

export interface Env {
  get(name: string): string | undefined;
}

const DEFAULT_ORIGINS = ['https://adminzirkel.github.io', 'http://localhost:5173', 'http://localhost:4173', 'http://localhost:4174'];

/** Erlaubte Herkunft der App; weitere (z. B. die eigene Domain) über das Secret APP_ORIGINS, durch Komma getrennt. */
export function allowedOrigins(env: Env): Set<string> {
  const extra = (env.get('APP_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => /^https:\/\/[a-z0-9.-]+$/i.test(o));
  return new Set([...DEFAULT_ORIGINS, ...extra]);
}
export const MAX_PDF_BYTES = 200 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const USER_AGENT = 'NoppiBricks/0.16 (privater Anleitungs-Download; +https://adminzirkel.github.io/Baustein-Sammlung/)';
const MARKETPLACES = /(^|\.)(amazon\.[a-z.]+|ebay\.[a-z.]+|aliexpress\.com|temu\.com|alibaba\.com|idealo\.de|kleinanzeigen\.de)$/i;

type Json = Record<string, unknown>;

function corsHeaders(origin: string, allowed: Set<string>): Record<string, string> {
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Expose-Headers': 'X-Filename, Content-Length',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowed.has(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

function json(body: Json, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
}

function decodeJwtPayload(token: string): Json | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

type Auth = { ok: true; userId: string; token: string; apikey: string } | { ok: false; status: number; error: string };

async function checkAuth(req: Request, env: Env, fetchImpl: typeof fetch): Promise<Auth> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const claims = token ? decodeJwtPayload(token) : null;
  if (!claims || typeof claims.sub !== 'string') return { ok: false, status: 401, error: 'Bitte anmelden.' };
  if (typeof claims.exp === 'number' && claims.exp * 1000 < Date.now()) return { ok: false, status: 401, error: 'Anmeldung abgelaufen.' };
  if (claims.aal !== 'aal2') return { ok: false, status: 403, error: 'Bitte mit dem Code aus der Authenticator-App bestätigen.' };
  const base = env.get('SUPABASE_URL');
  const apikey = env.get('SUPABASE_ANON_KEY') ?? req.headers.get('apikey') ?? '';
  if (!base) return { ok: false, status: 500, error: 'Server falsch eingerichtet.' };
  // Signatur und Gültigkeit beim Auth-Server prüfen (funktioniert mit allen Schlüsselarten)
  const r = await fetchImpl(`${base}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey } });
  if (!r.ok) return { ok: false, status: 401, error: 'Anmeldung ungültig.' };
  // Das Token ist jetzt geprüft, seine Angaben sind echt
  return { ok: true, userId: claims.sub, token, apikey };
}

// --- Kontingent für die Websuche (nur Abfragen beim Suchdienst zählen) ---

export interface Quota {
  ok: boolean;
  plus: boolean;
  limit: number;
  used: number;
}

/** Zählt eine Websuche über die Datenbank-Funktion use_quota (mit dem Token des Nutzers). null: noch nicht eingerichtet. */
async function useQuota(auth: Extract<Auth, { ok: true }>, env: Env, fetchImpl: typeof fetch): Promise<Quota | null> {
  const r = await fetchImpl(`${env.get('SUPABASE_URL')}/rest/v1/rpc/use_quota`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth.token}`, apikey: auth.apikey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_action: 'websuche' }),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new SearchError('Das Kontingent konnte gerade nicht geprüft werden. Bitte später noch einmal versuchen.', 503);
  return (await r.json()) as Quota;
}

export function quotaMessage(q: Quota): string {
  return q.plus
    ? `Du hast diesen Monat schon alle ${q.limit} Websuchen genutzt. Ab dem 1. geht es weiter.`
    : `Deine ${q.limit} kostenlosen Websuchen für diesen Monat sind aufgebraucht. Mit Noppi Bricks Plus sind es mehr.`;
}

/** Vor einer Abfrage beim Suchdienst: null = weiter, sonst die Antwort „Kontingent aufgebraucht“ */
type Gate = () => Promise<Quota | null>;

const clean = (v: unknown, max = 100) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

export interface Found {
  title: string;
  url: string;
  domain: string;
  pdf: boolean;
  official: boolean;
  snippet: string;
  score: number;
  /** Woran der Treffer als passend erkannt wurde */
  match: 'nummer' | 'name';
  /** Direkt vom Hersteller (Produktseite oder Anleitungsverzeichnis) */
  direct?: boolean;
  /** Hinweis, was nach dem Öffnen zu tun ist (z. B. bei Google Drive) */
  hint?: string;
}

interface TavilyResult {
  title?: string;
  url?: string;
  content?: string;
  raw_content?: string | null;
  score?: number;
  images?: (string | { url?: string; description?: string })[];
}

interface TavilyOptions {
  includeDomains?: string[];
  excludeDomains?: string[];
  /** Bilder und Seitentext je Treffer (für die Set-Info) */
  details?: boolean;
  /** Bildsuche: Bilder mit kurzer Beschreibung, auch die Bildliste zur ganzen Suche */
  images?: boolean;
  maxResults?: number;
}

type TavilyImage = string | { url?: string; description?: string };

async function tavily(key: string, query: string, fetchImpl: typeof fetch, opts: TavilyOptions = {}): Promise<TavilyResult[]> {
  return (await tavilyData(key, query, fetchImpl, opts)).results;
}

async function tavilyData(key: string, query: string, fetchImpl: typeof fetch, opts: TavilyOptions = {}): Promise<{ results: TavilyResult[]; images: TavilyImage[] }> {
  const r = await fetchImpl('https://api.tavily.com/search', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      search_depth: 'basic',
      max_results: opts.maxResults ?? 10,
      include_answer: false,
      include_images: !!opts.details || !!opts.images,
      ...(opts.images ? { include_image_descriptions: true } : {}),
      include_raw_content: opts.details ? 'text' : false,
      ...(opts.includeDomains?.length ? { include_domains: opts.includeDomains } : {}),
      ...(opts.excludeDomains?.length ? { exclude_domains: opts.excludeDomains } : {}),
    }),
  });
  if (r.status === 401 || r.status === 403) throw new SearchError('Der Tavily-Schlüssel ist ungültig.', 502);
  if (r.status === 429 || r.status === 432 || r.status === 433) throw new SearchError('Das Suchkontingent ist aufgebraucht (kostenlos: 1.000 Suchen pro Monat).', 429);
  if (!r.ok) throw new SearchError(`Suchdienst antwortet mit Fehler ${r.status}.`, 502);
  const data = (await r.json()) as { results?: TavilyResult[]; images?: TavilyImage[] };
  return { results: Array.isArray(data.results) ? data.results : [], images: Array.isArray(data.images) ? data.images : [] };
}

class SearchError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// --- Passt der Treffer zum Set? ---

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');

function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Setnummer ohne LEGO-Variante („60337-1“ → „60337“). */
const baseNumber = (setNumber: string) => setNumber.trim().replace(/-\d{1,2}$/, '');

/** Kommt die Setnummer als eigene Zahl im Text vor (nicht als Teil einer längeren Zahl)? */
export function hasNumber(text: string, setNumber: string): boolean {
  const n = baseNumber(setNumber);
  if (n.length < 3) return false;
  return new RegExp(`(?<![0-9])${esc(n)}(?![0-9])`, 'i').test(text);
}

const STOPWORDS = new Set(
  'the and with from for set der die das und mit von fur ein eine einer zum zur auf aus ist bauanleitung anleitung instructions klemmbausteine bausteine modell model edition bricks'.split(
    ' ',
  ),
);

/** Kennzeichnende Wörter des Set-Namens (ohne Füllwörter und Marke). */
export function nameWords(name: string, brand = ''): string[] {
  const brandWords = new Set(fold(brand).split(/[^a-z0-9]+/));
  const words = fold(name)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !brandWords.has(w) && !/^\d+$/.test(w));
  return [...new Set(words)].slice(0, 6);
}

/** Mindestens zwei Namenswörter (bei einwortigen Namen: das eine) kommen im Text vor. */
export function nameMatches(text: string, words: string[]): boolean {
  if (!words.length) return false;
  const t = fold(text);
  return words.filter((w) => t.includes(w)).length >= Math.min(2, words.length);
}

export function rank(results: TavilyResult[], setNumber: string, officialDomain: string, name = '', brand = ''): Found[] {
  const words = nameWords(name, brand);
  const seen = new Set<string>();
  const out: Found[] = [];
  for (const r of results) {
    if (!r.url || !/^https?:\/\//i.test(r.url)) continue;
    const key = r.url.replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const domain = hostOf(r.url);
    let path = '';
    try {
      path = new URL(r.url).pathname;
    } catch {
      /* ignorieren */
    }
    const pdf = /\.pdf$/i.test(path);
    const official = !!officialDomain && (domain === officialDomain || domain.endsWith('.' + officialDomain));
    const head = `${decodeSafe(r.url)} ${r.title ?? ''}`;
    const body = `${r.content ?? ''}`;
    // Nur Treffer, in denen die Setnummer oder der Name vorkommt – alles andere ist eine fremde Anleitung
    let match: Found['match'] | null = null;
    let score = typeof r.score === 'number' ? r.score : 0.3;
    if (hasNumber(head, setNumber)) {
      match = 'nummer';
      score += 1.6;
    } else if (hasNumber(body, setNumber)) {
      match = 'nummer';
      score += 0.8;
    } else if (nameMatches(`${head} ${body}`, words)) {
      match = 'name';
      score += 0.5;
    }
    if (!match) continue;
    if (pdf) score += 1;
    if (official) score += 0.5;
    if (MARKETPLACES.test(domain)) score -= 0.6;
    out.push({
      title: clean(r.title, 160) || domain,
      url: r.url,
      domain,
      pdf,
      official,
      snippet: clean(r.content, 220),
      score: Math.round(score * 100) / 100,
      match,
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 15);
}

// --- Offizielle Quellen der Hersteller (kosten kein Suchkontingent) ---

/** Eintrag eines Anleitungsverzeichnisses */
export interface ManualEntry {
  /** Artikelnummern-Teil der Beschriftung, z. B. „F9035 / 10007“ oder „85046“ */
  code: string;
  name: string;
  url: string;
  /** Direkt ladbare PDF (sonst nur zum Öffnen, z. B. Google Drive) */
  pdf: boolean;
  folder?: boolean;
}

interface ManualIndex {
  url: string;
  /** „pdf-liste“: Liste mit echten PDF-Dateien; „drive“: Links zu Google Drive (nur öffnen, nicht automatisch laden) */
  kind: 'pdf-liste' | 'drive';
}

export interface Source {
  /** Shop-Suche (robots.txt erlaubt sie), führt zur Produktseite oder zu einer Trefferliste */
  search?: (nr: string) => string;
  /** Adresse (Pfad) der Produktseite genau dieses Sets */
  product?: (nr: string) => RegExp;
  /** Shopify-Shop: öffentliche Produktliste für Name, Teilezahl und Bild */
  shopify?: string;
  /** Anleitungsverzeichnisse des Herstellers, in dieser Reihenfolge */
  manuals?: ManualIndex[];
  /** Markennamen, die aus Produktnamen entfernt werden */
  names: string[];
}

const LUMIBRICKS: Source = {
  shopify: 'https://www.lumibricks.com',
  manuals: [
    { url: 'https://manuals.lumibricks.com/', kind: 'pdf-liste' },
    { url: 'https://www.lumibricks.com/pages/instruction-pdf', kind: 'drive' },
  ],
  names: ['lumibricks', 'funwhole'],
};

/** Hersteller mit direkt lesbaren Quellen (Schlüssel: offizielle Domain ohne „www.“). */
export const SOURCES: Record<string, Source> = {
  'bluebrixx.com': {
    search: (nr) => `https://www.bluebrixx.com/de/search?search=${encodeURIComponent(nr)}`,
    product: (nr) => new RegExp(`/prod(?:uct)?/${esc(nr)}(?![0-9a-z])`, 'i'),
    names: ['bluebrixx'],
  },
  'kiddicraft.store': {
    search: (nr) => `https://kiddicraft.store/?qs=${encodeURIComponent(nr)}`,
    product: (nr) => new RegExp(`^/Kiddicraft-[a-z]{0,4}${esc(nr)}-`, 'i'),
    names: ['kiddicraft', 'kiddycraft'],
  },
  'pantasy.com': {
    shopify: 'https://pantasy.com',
    manuals: [{ url: 'https://pantasy.com/pages/instruction', kind: 'drive' }],
    names: ['pantasy'],
  },
  'lumibricks.com': LUMIBRICKS,
  'funwhole.com': LUMIBRICKS,
};

const MAX_HTML_BYTES = 3 * 1024 * 1024;
const MAX_JSON_BYTES = 8 * 1024 * 1024;
const PAGE_TIMEOUT_MS = 10_000;
const VALID_CODE = /^[a-z0-9-]{3,20}$/i;

/** Seite holen: nur öffentliche Adressen, Weiterleitungen geprüft, Größe begrenzt; Sperren werden respektiert. */
async function fetchText(raw: string, fetchImpl: typeof fetch, kind: 'html' | 'json' = 'html'): Promise<{ url: URL; text: string } | null> {
  let url = safeUrl(raw);
  if (!url) return null;
  const max = kind === 'json' ? MAX_JSON_BYTES : MAX_HTML_BYTES;
  const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(PAGE_TIMEOUT_MS) : undefined;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetchImpl(url.href, {
        redirect: 'manual',
        signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: kind === 'json' ? 'application/json' : 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'Accept-Language': 'de,en;q=0.8',
        },
      });
      const loc = res.headers.get('Location');
      if (res.status >= 300 && res.status < 400 && loc) {
        res.body?.cancel().catch(() => undefined);
        const next = safeUrl(new URL(loc, url).href);
        if (!next) return null;
        url = next;
        continue;
      }
      const type = res.headers.get('Content-Type') ?? '';
      if (!res.ok || !res.body || !(kind === 'json' ? /json/i : /html/i).test(type)) {
        res.body?.cancel().catch(() => undefined);
        return null;
      }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.length;
        if (total >= max) {
          reader.cancel().catch(() => undefined);
          // Abgeschnittenes JSON ist unbrauchbar; bei HTML reicht der Anfang
          if (kind === 'json') return null;
          break;
        }
      }
      const all = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        all.set(c, off);
        off += c.length;
      }
      return { url, text: new TextDecoder().decode(all) };
    }
  } catch {
    return null;
  }
  return null;
}

// Kurzzeit-Speicher für Produktlisten und Anleitungsverzeichnisse (Set-Daten und Anleitung werden meist direkt nacheinander gesucht)
const CACHE_MS = 30 * 60_000;
const caches = new WeakMap<typeof fetch, Map<string, { at: number; value: Promise<unknown> }>>();
function remember<T>(fetchImpl: typeof fetch, key: string, load: () => Promise<T | null>): Promise<T | null> {
  let cache = caches.get(fetchImpl);
  if (!cache) caches.set(fetchImpl, (cache = new Map()));
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Promise<T | null>;
  const value = load().catch(() => null);
  cache.set(key, { at: Date.now(), value });
  value.then((v) => {
    if (v === null) cache.delete(key);
  });
  while (cache.size > 12) cache.delete(cache.keys().next().value as string);
  return value;
}

const decodeEntities = (s: string) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
const textOf = (html: string) =>
  decodeEntities(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

/** Produktnamen säubern: Werbe-Vorsätze („VIP |“), Marke und Artikelnummer entfernen. */
export function tidyName(raw: string, brand: string, nr: string, extra: string[] = []): string {
  let n = decodeEntities(raw).replace(/^(?:\s*[A-Z0-9][A-Z0-9 &-]{0,14}\s*\|)+/, ' ');
  const words = [brand, ...extra].flatMap((b) => b.split(/[\s/]+/)).filter((w) => w.length >= 3);
  for (const w of words) n = n.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, 'giu'), ' ');
  if (nr) n = n.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:Nr|Art\\.?-?Nr)\\.?\\s*)?#?[a-z]{0,4}[-#]?${esc(nr)}[a-z]{0,3}(?![\\p{L}\\p{N}])`, 'giu'), ' ');
  n = n
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:,|·–—-]+|[\s:,|·–—-]+$/g, '')
    .trim();
  return (n || raw.trim()).slice(0, 160);
}

export interface ProductPage {
  url: string;
  name?: string;
  pieces?: number;
  image?: string;
  pdfs: { url: string; title: string }[];
}

const LEGAL_PDF = /agb|widerruf|datenschutz|privacy|terms|impressum|imprint|batter|konformit|conformity|safety|sicherheit|katalog|catalog/i;
const MANUAL_HINT = /anleitung|instruction|manual|bauplan/i;

/** Anleitungs-PDFs, Name, Teilezahl und Bild aus einer Produktseite lesen. */
export function parseProductPage(html: string, pageUrl: URL, setNumber: string): ProductPage {
  const page: ProductPage = { url: pageUrl.href, pdfs: [] };
  const seen = new Set<string>();
  const markup = html.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/gi, ' ');
  for (const m of markup.matchAll(/<a\b([^>]*?)href\s*=\s*["']([^"']+?\.pdf(?:\?[^"']*)?)["']([^>]*)>([\s\S]{0,400}?)<\/a>/gi)) {
    let abs: URL | null = null;
    try {
      abs = safeUrl(new URL(decodeEntities(m[2]), pageUrl).href);
    } catch {
      abs = null;
    }
    if (!abs || seen.has(abs.href)) continue;
    const titleAttr = /title\s*=\s*["']([^"']*)["']/i.exec(`${m[1]} ${m[3]}`)?.[1] ?? '';
    const label = (textOf(m[4]) || decodeEntities(titleAttr)).slice(0, 160);
    const file = decodeSafe(abs.pathname.split('/').pop() ?? '');
    if (LEGAL_PDF.test(file) || LEGAL_PDF.test(label)) continue;
    if (!hasNumber(`${abs.href} ${label}`, setNumber) && !MANUAL_HINT.test(`${file} ${label}`)) continue;
    seen.add(abs.href);
    page.pdfs.push({ url: abs.href, title: label || file });
  }
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const og = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html);
  const name = h1 ? textOf(h1[1]) : og ? decodeEntities(og[1]) : '';
  if (name) page.name = name.replace(/\s+(online\s+)?(kaufen|bestellen)\b.*$/i, '').replace(/^buy\s+(.+?)\s+online\b.*$/i, '$1').slice(0, 160);
  const pieces = parsePieces(textOf(html), setNumber);
  if (pieces) page.pieces = pieces;
  const img = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html);
  if (img && /^https:\/\//i.test(img[1])) page.image = decodeEntities(img[1]).slice(0, 600);
  return page;
}

const sameSite = (u: URL, domain: string) => {
  const d = hostOf(u.href);
  return d === domain || d.endsWith('.' + domain);
};

/** Shop-Suche des Herstellers: führt sie zur Produktseite genau dieses Sets, wird diese gelesen. */
async function shopLookup(src: Source, domain: string, nr: string, brand: string, fetchImpl: typeof fetch): Promise<ProductPage | null> {
  if (!src.search || !src.product) return null;
  const isProduct = src.product(nr);
  let got = await fetchText(src.search(nr), fetchImpl);
  if (!got || !sameSite(got.url, domain)) return null;
  // Landet die Suche auf einer Trefferliste: dem Link zur Produktseite genau dieses Sets folgen
  if (!isProduct.test(got.url.pathname)) {
    const markup = got.text.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/gi, ' ');
    let next: URL | null = null;
    for (const m of markup.matchAll(/href\s*=\s*["']([^"'#]+)/gi)) {
      let u: URL | null = null;
      try {
        u = safeUrl(new URL(decodeEntities(m[1]), got.url).href);
      } catch {
        u = null;
      }
      if (u && sameSite(u, domain) && isProduct.test(u.pathname)) {
        next = u;
        break;
      }
    }
    if (!next) return null;
    got = await fetchText(next.href, fetchImpl);
    // Nur wenn die Adresse der Produktseite zu genau dieser Setnummer gehört (sonst fremdes Set)
    if (!got || !sameSite(got.url, domain) || !isProduct.test(got.url.pathname)) return null;
  }
  const page = parseProductPage(got.text, got.url, nr);
  if (page.name) page.name = tidyName(page.name, brand, nr, src.names);
  return page;
}

interface ShopItem {
  title: string;
  handle: string;
  codes: string;
  text: string;
  image?: string;
}

/** Öffentliche Produktliste eines Shopify-Shops (products.json, robots.txt erlaubt sie). */
function shopifyProducts(origin: string, fetchImpl: typeof fetch): Promise<ShopItem[] | null> {
  return remember(fetchImpl, `shopify|${origin}`, async () => {
    const items: ShopItem[] = [];
    for (let page = 1; page <= 4; page++) {
      const got = await fetchText(`${origin}/products.json?limit=250&page=${page}`, fetchImpl, 'json');
      let products: unknown[] = [];
      try {
        const data = got ? (JSON.parse(got.text) as { products?: unknown }) : null;
        if (Array.isArray(data?.products)) products = data.products;
        else if (page === 1) return null;
      } catch {
        if (page === 1) return null;
      }
      for (const raw of products) {
        const p = raw as { title?: unknown; handle?: unknown; body_html?: unknown; variants?: unknown; images?: unknown };
        if (typeof p?.title !== 'string' || typeof p.handle !== 'string') continue;
        const variants = Array.isArray(p.variants) ? (p.variants as { sku?: unknown }[]) : [];
        const images = Array.isArray(p.images) ? (p.images as { src?: unknown }[]) : [];
        const src = typeof images[0]?.src === 'string' ? images[0].src.replace(/^\/\//, 'https://') : '';
        items.push({
          title: p.title.slice(0, 200),
          handle: p.handle.slice(0, 200),
          codes: variants
            .map((v) => (typeof v?.sku === 'string' ? v.sku : ''))
            .join(' ')
            .slice(0, 400),
          text: textOf(typeof p.body_html === 'string' ? p.body_html : '').slice(0, 12000),
          ...(/^https:\/\//i.test(src) ? { image: src.slice(0, 600) } : {}),
        });
      }
      if (products.length < 250) break;
    }
    return items;
  });
}

/** Produkt zu einer Setnummer: zuerst über die Artikelnummer (SKU), sonst über Adresse und Titel; Bundles zuletzt. */
export function pickProduct(items: ShopItem[], nr: string): ShopItem | null {
  const rate = (it: ShopItem) => {
    let r = hasNumber(it.codes, nr) ? 3 : hasNumber(`${it.handle} ${it.title}`, nr) ? 2 : 0;
    if (!r) return 0;
    if (/bundle|combo|\bset of\b|\bpack\b/i.test(it.title)) r -= 1.5;
    if (it.title.includes('|')) r -= 0.2;
    return r;
  };
  let best: ShopItem | null = null;
  let bestRate = 0;
  for (const it of items) {
    const r = rate(it);
    if (r > bestRate) {
      best = it;
      bestRate = r;
    }
  }
  return best;
}

function shopPage(origin: string, it: ShopItem, brand: string, nr: string, src: Source): ProductPage {
  const page: ProductPage = { url: `${origin}/products/${encodeURIComponent(it.handle)}`, name: tidyName(it.title, brand, nr, src.names), pdfs: [] };
  const pieces = parsePieces(it.text, nr);
  if (pieces) page.pieces = pieces;
  if (it.image) page.image = it.image;
  return page;
}

/** Google-Drive-Link vereinheitlichen (Datei oder Ordner). Er wird nur angezeigt, nie automatisch geladen. */
function driveLink(raw: string): { id: string; url: string; folder: boolean } | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.hostname !== 'drive.google.com') return null;
  const folder = /^\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,})/.exec(u.pathname)?.[1];
  if (folder) return { id: folder, url: `https://drive.google.com/drive/folders/${folder}`, folder: true };
  const qid = u.searchParams.get('id') ?? '';
  const file = /^\/file\/d\/([\w-]{10,})/.exec(u.pathname)?.[1] ?? (/^[\w-]{10,}$/.test(qid) ? qid : '');
  return file ? { id: file, url: `https://drive.google.com/file/d/${file}/view`, folder: false } : null;
}

/** Anleitungsseite mit Google-Drive-Links (Pantasy, Lumibricks): Beschriftung aus dem Linktext oder der Überschrift davor. */
export function parseDriveIndex(html: string): ManualEntry[] {
  const markup = html.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/gi, ' ');
  const out: ManualEntry[] = [];
  const seen = new Set<string>();
  let header = '';
  let headerAt = -1;
  const re =
    /class\s*=\s*["'][^"']*\baccordion-header\b[^"']*["'][^>]*>([\s\S]{0,300}?)<\/|<a\b[^>]*?href\s*=\s*["'](https:\/\/drive\.google\.com\/[^"']+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi;
  for (const m of markup.matchAll(re)) {
    if (m[1] !== undefined) {
      header = textOf(m[1]);
      headerAt = m.index ?? 0;
      continue;
    }
    const link = driveLink(decodeEntities(m[2]));
    if (!link || seen.has(link.id)) continue;
    let label = textOf(m[3]);
    if (!/[0-9]{3}/.test(label.slice(0, 24)) && header && (m.index ?? 0) - headerAt < 4000) label = header;
    if (!label) continue;
    seen.add(link.id);
    out.push({ code: label.slice(0, 24), name: label.slice(0, 160), url: link.url, pdf: false, folder: link.folder });
  }
  return out;
}

/** Anleitungsliste mit echten PDFs (manuals.lumibricks.com: Einträge name/sku/file im Seitenskript). */
export function parsePdfList(html: string, base: URL): ManualEntry[] {
  const out: ManualEntry[] = [];
  const seen = new Set<string>();
  const re = /\{\s*name\s*:\s*"((?:[^"\\]|\\.){1,200})"\s*,\s*sku\s*:\s*"((?:[^"\\]|\\.){1,80})"[^{}]{0,300}?file\s*:\s*"([^"]{1,300}?\.pdf)"/gi;
  for (const m of html.matchAll(re)) {
    let url: URL | null = null;
    try {
      url = safeUrl(new URL(m[3], base).href);
    } catch {
      url = null;
    }
    // Nur Dateien vom selben Server wie die Liste
    if (!url || url.hostname !== base.hostname || seen.has(url.href)) continue;
    seen.add(url.href);
    out.push({ code: m[2], name: m[1].replace(/\\(.)/g, '$1'), url: url.href, pdf: true });
  }
  return out;
}

function manualIndex(idx: ManualIndex, fetchImpl: typeof fetch): Promise<ManualEntry[] | null> {
  return remember(fetchImpl, `index|${idx.url}`, async () => {
    const got = await fetchText(idx.url, fetchImpl);
    if (!got) return null;
    return idx.kind === 'pdf-liste' ? parsePdfList(got.text, got.url) : parseDriveIndex(got.text);
  });
}

/** Einträge der Anleitungsverzeichnisse zu dieser Setnummer (erstes Verzeichnis mit Treffern). */
async function officialManuals(src: Source, nr: string, fetchImpl: typeof fetch): Promise<{ entries: ManualEntry[]; index: string }> {
  for (const idx of src.manuals ?? []) {
    const entries = (await manualIndex(idx, fetchImpl)) ?? [];
    const hits = entries.filter((e) => hasNumber(e.code, nr));
    if (hits.length) return { entries: hits.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })), index: hostOf(idx.url) };
  }
  return { entries: [], index: '' };
}

const GENERIC_LABEL = /^(bau)?anleitung(en)?(\s+(herunterladen|download|als pdf|pdf))?$|^(herunterladen|download|pdf|hier|öffnen)$/i;
const HINT_FILE = 'Öffnet die Anleitung in Google Drive. Dort herunterladen und hier über „PDF hinzufügen“ wählen – am Handy geht auch „Teilen → Noppi Bricks“.';
const HINT_FOLDER =
  'Öffnet einen Google-Drive-Ordner des Herstellers. Dort die PDF herunterladen und hier über „PDF hinzufügen“ wählen – am Handy geht auch „Teilen → Noppi Bricks“.';

function directFound(page: ProductPage, officialDomain: string, setName: string): Found[] {
  const base = `Bauanleitung${page.name ? ` – ${page.name}` : setName ? ` – ${setName}` : ''}`;
  return page.pdfs.map((p, i) => ({
    // Mehrere Hefte: eigene Beschriftung oder Dateiname zur Unterscheidung
    title:
      page.pdfs.length > 1
        ? `${base} · ${p.title && !GENERIC_LABEL.test(p.title.trim()) ? p.title : decodeSafe(p.url.split('/').pop() ?? `Teil ${i + 1}`)}`
        : base,
    url: p.url,
    domain: hostOf(p.url) || officialDomain,
    pdf: true,
    official: true,
    snippet: page.name ? `Von der Produktseite: ${page.name}` : 'Von der Produktseite des Herstellers',
    score: 5 - i * 0.01,
    match: 'nummer' as const,
    direct: true,
  }));
}

/** Nummern am Anfang einer Beschriftung entfernen („L9106-11016-LUMIBRICKS Steamboat“ → „LUMIBRICKS Steamboat“). */
const stripCodes = (label: string) => label.replace(/^(?:\s*[a-z]{0,3}[0-9][\w.#]*\s*[-–:/|]\s*)+/i, '').trim();

function manualFound(entries: ManualEntry[], index: string, src: Source, brand: string, nr: string): Found[] {
  return entries.map((e, i) => {
    const name = tidyName(stripCodes(e.name) || e.name, brand, nr, src.names);
    const common = { title: `Bauanleitung – ${name}`, url: e.url, official: true, score: 5 - i * 0.01, match: 'nummer' as const, direct: true };
    return e.pdf
      ? { ...common, domain: hostOf(e.url), pdf: true, snippet: `Aus der offiziellen Anleitungsliste (${index})` }
      : { ...common, domain: 'drive.google.com', pdf: false, snippet: `Verlinkt auf der offiziellen Anleitungsseite (${index})`, hint: e.folder ? HINT_FOLDER : HINT_FILE };
  });
}

/** Anleitungen direkt vom Hersteller: Produktseite, sonst dessen Anleitungsverzeichnis. */
async function manualsFromManufacturer(domain: string, setNumber: string, brand: string, setName: string, fetchImpl: typeof fetch): Promise<Found[]> {
  const src = SOURCES[domain];
  const nr = baseNumber(setNumber);
  if (!src || !VALID_CODE.test(nr)) return [];
  if (src.search) {
    const page = await shopLookup(src, domain, nr, brand, fetchImpl);
    if (page?.pdfs.length) return directFound(page, domain, setName);
  }
  const { entries, index } = await officialManuals(src, nr, fetchImpl);
  return manualFound(entries, index, src, brand, nr);
}

/** Set-Daten direkt vom Hersteller: Produktseite oder Shopify-Produktliste. */
async function infoFromManufacturer(domain: string, setNumber: string, brand: string, fetchImpl: typeof fetch): Promise<ProductPage | null> {
  const src = SOURCES[domain];
  const nr = baseNumber(setNumber);
  if (!src || !VALID_CODE.test(nr)) return null;
  if (src.search) {
    const page = await shopLookup(src, domain, nr, brand, fetchImpl);
    if (page?.name) return page;
  }
  if (src.shopify) {
    const items = (await shopifyProducts(src.shopify, fetchImpl)) ?? [];
    let hit = pickProduct(items, nr);
    // Neue und alte Nummer (z. B. „F9034 / 16004“) stehen im Anleitungsverzeichnis: über die andere Nummer suchen
    if (!hit && items.length && src.manuals) {
      const { entries } = await officialManuals(src, nr, fetchImpl);
      const others = new Set(entries.flatMap((e) => e.code.split(/[\s/,]+/)).filter((c) => VALID_CODE.test(c) && c.toLowerCase() !== nr.toLowerCase()));
      for (const other of others) {
        hit = pickProduct(items, other);
        if (hit) break;
      }
    }
    if (hit) {
      const page = shopPage(src.shopify, hit, brand, nr, src);
      // Teilezahl steht nicht immer in der Produktliste, aber meist in den Angaben der Produktseite
      if (!page.pieces) {
        const got = await fetchText(page.url, fetchImpl);
        const pieces = got && sameSite(got.url, domain) ? parsePieces(textOf(got.text), nr) : undefined;
        if (pieces) page.pieces = pieces;
      }
      return page;
    }
  }
  return null;
}

async function search(body: Json, env: Env, fetchImpl: typeof fetch, cors: Record<string, string>, gate: Gate): Promise<Response> {
  const brand = clean(body.brand, 60);
  const setNumber = clean(body.setNumber, 40);
  const name = clean(body.name, 100);
  const officialDomain = clean(body.domain, 80).toLowerCase().replace(/^www\./, '');
  if (!setNumber && !name) return json({ error: 'Setnummer oder Name fehlt.' }, 400, cors);

  // 1. Direkt vom Hersteller: Produktseite oder Anleitungsverzeichnis (kostet kein Suchkontingent)
  if (officialDomain && setNumber) {
    const direct = await manualsFromManufacturer(officialDomain, setNumber, brand, name, fetchImpl);
    if (direct.length) return json({ results: direct }, 200, cors);
  }

  const key = env.get('TAVILY_API_KEY');
  if (!key) return json({ error: 'Der Suchdienst ist noch nicht eingerichtet (TAVILY_API_KEY fehlt in Supabase).' }, 503, cors);
  try {
    const over = await gate();
    if (over) return json({ error: quotaMessage(over), quota: over }, 429, cors);
    // 2. Websuche mit Nummer UND Name, dazu gezielt auf der Herstellerseite
    const full = [brand, setNumber, name].filter(Boolean).join(' ');
    const queries: Promise<TavilyResult[]>[] = [tavily(key, `${full} Bauanleitung PDF`, fetchImpl)];
    if (officialDomain) queries.push(tavily(key, `${[setNumber, name].filter(Boolean).join(' ')} Bauanleitung`, fetchImpl, { includeDomains: [officialDomain] }));
    else queries.push(tavily(key, `${full} building instructions PDF`, fetchImpl));
    const settled = await Promise.allSettled(queries);
    const ok = settled.filter((s): s is PromiseFulfilledResult<TavilyResult[]> => s.status === 'fulfilled');
    if (!ok.length) throw (settled[0] as PromiseRejectedResult).reason;
    const ranked = rank(
      ok.flatMap((s) => s.value),
      setNumber,
      officialDomain,
      name,
      brand,
    );

    // 3. Gefundene Produktseiten des Herstellers nach Anleitungs-PDFs durchsehen
    const pages = ranked.filter((f) => f.official && !f.pdf && setNumber && hasNumber(`${decodeSafe(f.url)} ${f.title}`, setNumber)).slice(0, 2);
    const scanned = await Promise.allSettled(
      pages.map(async (f) => {
        const got = await fetchText(f.url, fetchImpl);
        return got ? parseProductPage(got.text, got.url, setNumber) : null;
      }),
    );
    const direct = scanned.flatMap((s) => (s.status === 'fulfilled' && s.value ? directFound(s.value, officialDomain, name) : []));
    const known = new Set(direct.map((d) => d.url.toLowerCase()));
    const results = [...direct, ...ranked.filter((f) => !known.has(f.url.toLowerCase()))].slice(0, 15);
    return json({ results }, 200, cors);
  } catch (e) {
    if (e instanceof SearchError) return json({ error: e.message }, e.status, cors);
    return json({ error: 'Suchdienst nicht erreichbar.' }, 502, cors);
  }
}

// --- Set-Info: Name, Teilezahl, Bild aus Suchtreffern ---

export interface SetInfo {
  name: string;
  pieces?: number;
  image?: string;
  url: string;
  domain: string;
  official: boolean;
  /** Setnummer steht im Titel oder in der Adresse */
  match: boolean;
  score: number;
}

const MARKETPLACE_DOMAINS = ['amazon.de', 'amazon.com', 'ebay.de', 'ebay.com', 'aliexpress.com', 'temu.com', 'alibaba.com', 'idealo.de', 'kleinanzeigen.de'];
const NUM = String.raw`(\d{1,3}(?:[.,\u00a0 ]\d{3})+|\d{2,5})`;
const PIECES_AFTER = new RegExp(String.raw`${NUM}\s*(?:Teile(?:anzahl)?|Teilen|Steinen?|Bausteinen?|Klemmbausteinen?|Elementen?|pcs\.?|-?pieces?|Stück|building blocks)(?![a-zäöüß])`, 'gi');
const PIECES_BEFORE = new RegExp(
  String.raw`(?<![a-zäöüß0-9])(?:Teile(?:anzahl|zahl)?|Anzahl(?:\s+der)?\s+(?:Teile|Steine)|Steine|Bausteine|Pieces|Piece count|Pcs)\s*[:：]?\s*${NUM}(?![0-9]|\s*[x×*]\s*\d|\s*(?:%|€|\$|cm|mm|kg|\+))`,
  'gi',
);

/** Teilezahl aus einem Text (z. B. „2.345 Teile“, „Teileanzahl: 812“). */
export function parsePieces(text: string, setNumber = ''): number | undefined {
  for (const re of [PIECES_BEFORE, PIECES_AFTER]) {
    for (const m of text.matchAll(re)) {
      const digits = m[1].replace(/[.,\u00a0 ]/g, '');
      const n = Number(digits);
      if (digits !== setNumber && n >= 10 && n <= 40000) return n;
    }
  }
  return undefined;
}

/** Produktname aus einem Seitentitel: Shop-Zusätze, Marke und Setnummer entfernen. */
export function cleanName(title: string, brand: string, setNumber: string, domain: string): string {
  const site = domain.split('.')[0];
  const noise = (seg: string) => {
    const t = seg.trim().toLowerCase();
    return !t || t === brand.toLowerCase() || t.includes(site) || /^(online[- ]?shop|shop|store|offizieller.*|official.*|home)$/.test(t);
  };
  const parts = title.split(/\s+[|–—]\s+|\s+-\s+/).filter((p) => !noise(p));
  let name = (parts.length ? parts.sort((a, b) => b.length - a.length)[0] : title).trim();
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (brand) name = name.replace(new RegExp(`^${esc(brand)}\\b[\\s:-]*`, 'i'), '');
  if (setNumber) name = name.replace(new RegExp(`(\\(|\\[|\\b(?:Nr\\.?|Art\\.?-?Nr\\.?|Set)\\s*)?#?${esc(setNumber)}(\\)|\\])?`, 'gi'), ' ');
  name = name.replace(/\s{2,}/g, ' ').replace(/^[\s:,–—-]+|[\s:,–—-]+$/g, '').trim();
  // englische Shop-Titel: „Buy … online“
  name = name.replace(/^buy\s+(.+?)\s+online$/i, '$1').replace(/\s+online$/i, '').trim();
  return name.slice(0, 120) || title.trim().slice(0, 120);
}

function firstImage(r: TavilyResult): string | undefined {
  for (const img of r.images ?? []) {
    const url = typeof img === 'string' ? img : img?.url;
    if (url && /^https:\/\//i.test(url) && !/\.svg(\?|$)|logo|icon|sprite|placeholder/i.test(url)) return url.slice(0, 600);
  }
  return undefined;
}

export function infoCandidates(results: TavilyResult[], brand: string, setNumber: string, officialDomain: string): SetInfo[] {
  const seen = new Set<string>();
  const out: SetInfo[] = [];
  for (const r of results) {
    if (!r.url || !/^https?:\/\//i.test(r.url) || !r.title) continue;
    const key = r.url.replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const domain = hostOf(r.url);
    if (/\.pdf($|\?)/i.test(r.url)) continue;
    const official = !!officialDomain && (domain === officialDomain || domain.endsWith('.' + officialDomain));
    const nr = setNumber.toLowerCase();
    const match = !!nr && new RegExp(`(^|[^0-9a-z])${nr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^0-9a-z]|$)`, 'i').test(`${r.title} ${r.url}`);
    const text = `${r.content ?? ''}\n${(r.raw_content ?? '').slice(0, 30000)}`;
    const pieces = parsePieces(text, setNumber);
    const image = firstImage(r);
    let score = typeof r.score === 'number' ? r.score : 0.3;
    if (match) score += 1;
    if (official) score += 0.6;
    if (pieces) score += 0.2;
    if (image) score += 0.2;
    if (MARKETPLACES.test(domain)) score -= 1;
    const info: SetInfo = { name: cleanName(clean(r.title, 200), brand, setNumber, domain), url: r.url, domain, official, match, score: Math.round(score * 100) / 100 };
    if (pieces) info.pieces = pieces;
    if (image) info.image = image;
    out.push(info);
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}

async function setInfo(body: Json, env: Env, fetchImpl: typeof fetch, cors: Record<string, string>, gate: Gate): Promise<Response> {
  const key = env.get('TAVILY_API_KEY');
  const brand = clean(body.brand, 60);
  const setNumber = clean(body.setNumber, 40);
  const officialDomain = clean(body.domain, 80).toLowerCase().replace(/^www\./, '');
  if (!setNumber) return json({ error: 'Setnummer fehlt.' }, 400, cors);
  // Direkt vom Hersteller (zuverlässig auch bei ganz neuen Sets, kostet kein Suchkontingent)
  if (officialDomain) {
    const page = await infoFromManufacturer(officialDomain, setNumber, brand, fetchImpl);
    if (page?.name) {
      const info: SetInfo = { name: page.name, url: page.url, domain: hostOf(page.url), official: true, match: true, score: 5 };
      if (page.pieces) info.pieces = page.pieces;
      if (page.image) info.image = page.image;
      return json({ candidates: [info] }, 200, cors);
    }
  }
  if (!key) return json({ error: 'Der Suchdienst ist noch nicht eingerichtet (TAVILY_API_KEY fehlt in Supabase).' }, 503, cors);
  try {
    const over = await gate();
    if (over) return json({ error: quotaMessage(over), quota: over }, 429, cors);
    let found: SetInfo[] = [];
    // 1. Auf der Herstellerseite suchen, 2. sonst im ganzen Netz (ohne Marktplätze)
    if (officialDomain) {
      const r = await tavily(key, `${brand} ${setNumber}`.trim(), fetchImpl, { includeDomains: [officialDomain], details: true, maxResults: 5 });
      found = infoCandidates(r, brand, setNumber, officialDomain);
    }
    if (!found.some((f) => f.match)) {
      const q = brand ? `${brand} ${setNumber} Klemmbausteine Set` : `${setNumber} Klemmbausteine Set`;
      const r = await tavily(key, q, fetchImpl, { excludeDomains: MARKETPLACE_DOMAINS, details: true, maxResults: 8 });
      found = infoCandidates([...r], brand, setNumber, officialDomain).concat(found);
      found.sort((a, b) => b.score - a.score);
    }
    return json({ candidates: found.slice(0, 5) }, 200, cors);
  } catch (e) {
    if (e instanceof SearchError) return json({ error: e.message }, e.status, cors);
    return json({ error: 'Suchdienst nicht erreichbar.' }, 502, cors);
  }
}

// --- Strichcode (EAN/GTIN): Hersteller, Setnummer und Set-Daten ---

/** Prüfziffer einer GTIN prüfen (EAN-8, UPC-A, EAN-13, GTIN-14); UPC-A und GTIN-14 mit führender 0 werden zu EAN-13. */
export function normalizeGtin(raw: string): string | null {
  let d = raw.replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12,14})$/.test(d) || /^0+$/.test(d)) return null;
  let sum = 0;
  for (let i = d.length - 2, w = 3; i >= 0; i--, w = 4 - w) sum += Number(d[i]) * w;
  if ((10 - (sum % 10)) % 10 !== Number(d[d.length - 1])) return null;
  if (d.length === 12) d = '0' + d;
  if (d.length === 14 && d[0] === '0') d = d.slice(1);
  return d;
}

/** Firmenpräfixe von LEGO (Dänemark 570201…, USA 673419…) */
const LEGO_GTIN = /^(570201|0673419)/;

export interface EanHit {
  /** Marke, wie die Quelle sie nennt (z. B. „LEGO“, „LEGO Duplo“, „BlueBrixx“) */
  brand: string;
  setNumber: string;
  name?: string;
  pieces?: number;
  year?: number;
  theme?: string;
  image?: string;
  url: string;
  domain: string;
  /** shop: Shop des Herstellers, datenbank: Brickset (LEGO), web: Websuche (bitte prüfen) */
  source: 'shop' | 'datenbank' | 'web';
}

/** Shops, deren Suche auch Strichcodes kennt; „nr“ liest die Setnummer aus der Adresse der Produktseite. */
const EAN_SHOPS: { domain: string; brand: string; nr: RegExp }[] = [
  { domain: 'bluebrixx.com', brand: 'BlueBrixx', nr: /\/prod(?:uct)?\/(\d{3,8})(?![0-9a-z])/i },
  { domain: 'kiddicraft.store', brand: 'Kiddicraft', nr: /^\/Kiddicraft-([a-z]{0,4}\d{2,6})-/i },
];

async function eanFromShop(shop: (typeof EAN_SHOPS)[number], ean: string, fetchImpl: typeof fetch): Promise<EanHit | null> {
  const src = SOURCES[shop.domain];
  if (!src?.search) return null;
  let got = await fetchText(src.search(ean), fetchImpl);
  if (!got || !sameSite(got.url, shop.domain)) return null;
  let m = shop.nr.exec(got.url.pathname);
  if (!m) {
    // Trefferliste: nur wenn sie genau ein Set zeigt (sonst ist der Treffer nicht eindeutig)
    const markup = got.text.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/gi, ' ');
    const found = new Map<string, URL>();
    for (const a of markup.matchAll(/href\s*=\s*["']([^"'#]+)/gi)) {
      let u: URL | null = null;
      try {
        u = safeUrl(new URL(decodeEntities(a[1]), got.url).href);
      } catch {
        u = null;
      }
      const nr = u && sameSite(u, shop.domain) ? shop.nr.exec(u.pathname)?.[1] : undefined;
      if (u && nr && !found.has(nr.toLowerCase())) found.set(nr.toLowerCase(), u);
    }
    if (found.size !== 1) return null;
    got = await fetchText([...found.values()][0].href, fetchImpl);
    if (!got || !sameSite(got.url, shop.domain)) return null;
    m = shop.nr.exec(got.url.pathname);
    if (!m) return null;
  }
  const nr = m[1];
  const page = parseProductPage(got.text, got.url, nr);
  const hit: EanHit = { brand: shop.brand, setNumber: nr, url: got.url.href, domain: shop.domain, source: 'shop' };
  if (page.name) hit.name = tidyName(page.name, shop.brand, nr, src.names);
  if (page.pieces) hit.pieces = page.pieces;
  if (page.image) hit.image = page.image;
  return hit;
}

/** Trefferliste von Brickset (LEGO-Datenbank) lesen: Setnummer, Name, Thema, Jahr, Teile, Bild. */
export function parseBrickset(html: string, base: URL): EanHit[] {
  const out: EanHit[] = [];
  for (const art of html.split(/<article class=['"]set['"]>/i).slice(1, 4)) {
    const head = /<div class=['"]meta['"]>\s*<h1>\s*<a href=["'](\/sets\/([0-9a-z]+(?:-\d{1,2})?)\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i.exec(art);
    if (!head) continue;
    const name = textOf(head[3]).replace(/^[0-9a-z-]{1,20}:\s*/i, '');
    if (!name) continue;
    const theme = /href=['"]\/sets\/theme-[^'"]+['"]>([^<]{1,60})</i.exec(art)?.[1];
    const year = Number(/class=['"]year['"][^>]*>(\d{4})</i.exec(art)?.[1]);
    const pieces = Number(/<dt>Pieces<\/dt>\s*<dd>(?:<a[^>]*>)?\s*([\d,.]+)/i.exec(art)?.[1]?.replace(/[,.]/g, ''));
    const image = /https:\/\/images\.brickset\.com\/sets\/large\/[^"'\s<>]+/i.exec(art)?.[0] ?? /https:\/\/images\.brickset\.com\/sets\/[a-z]+\/[^"'\s<>]+/i.exec(art)?.[0];
    const hit: EanHit = {
      brand: theme && /^duplo$/i.test(theme.trim()) ? 'LEGO Duplo' : 'LEGO',
      setNumber: head[2].replace(/-1$/, ''),
      name: decodeEntities(name).slice(0, 160),
      url: new URL(head[1], base).href,
      domain: 'brickset.com',
      source: 'datenbank',
    };
    if (theme) hit.theme = decodeEntities(theme).trim();
    if (year >= 1949 && year <= 2100) hit.year = year;
    if (pieces > 0 && pieces <= 40000) hit.pieces = pieces;
    if (image) hit.image = decodeEntities(image).slice(0, 600);
    out.push(hit);
  }
  return out;
}

async function eanFromBrickset(ean: string, fetchImpl: typeof fetch): Promise<EanHit[]> {
  // UPC-Nummern (USA) kennt Brickset in ihrer 12-stelligen Form
  const q = ean.length === 13 && ean[0] === '0' ? ean.slice(1) : ean;
  const got = await fetchText(`https://brickset.com/sets?query=${q}`, fetchImpl);
  if (!got || !sameSite(got.url, 'brickset.com')) return [];
  return parseBrickset(got.text, got.url);
}

const BRANDS: [RegExp, string][] = [
  [/\b(lego\s*)?duplo\b/i, 'LEGO Duplo'],
  [/\blego\b/i, 'LEGO'],
  [/\bblue\s?brixx\b/i, 'BlueBrixx'],
  [/\bkidd[iy]\s?craft\b/i, 'Kiddicraft'],
  [/\blumibricks\b/i, 'Lumibricks'],
  [/\bfunwhole\b/i, 'Funwhole'],
  [/\bpantasy\b/i, 'Pantasy'],
  [/\bcada\b/i, 'CaDA'],
  [/\bmould\s?king\b/i, 'Mould King'],
  [/\bcobi\b/i, 'COBI'],
  [/\bmega\s+(bloks|construx|brands)\b/i, 'MEGA (Mattel)'],
  [/\breobrix\b/i, 'Reobrix'],
  [/\bxingbao\b/i, 'Xingbao'],
  [/\bwange\b/i, 'Wange'],
  [/\bsluban\b/i, 'Sluban'],
  [/\bjmbricklayer\b/i, 'JMBricklayer'],
  [/\b(keeppley|qman)\b/i, 'Keeppley / Qman'],
  [/\bgobricks\b/i, 'GoBricks'],
  [/\b(bryx|mybrickz)\b/i, 'BRYX'],
  [/\bhubelino\b/i, 'Hubelino'],
  [/\bpanlos(\s?brick)?\b/i, 'Panlos'],
  [/\bmork\b/i, 'Mork'],
  [/\bsembo\b/i, 'Sembo'],
  [/\bban\s?bao\b/i, 'BanBao'],
  [/\bq-?bricks\b/i, 'Q-Bricks'],
];
export const brandIn = (text: string) => BRANDS.find(([re]) => re.test(text))?.[1] ?? '';

// Setnummer-Kandidaten im Titel: 3–6 Ziffern, gern mit Buchstaben davor (KC1206, F9034); keine Teilezahl, Maße oder Preise
const NR_TOKEN = /(?<![\p{L}\p{N}.,])((?:[a-z]{1,4}-?)?\d{3,6}(?:-\d{1,2})?)(?![\p{L}\p{N}]|[.,]\d|\s*(?:teile|tlg|pcs|pieces?|stück|steine|bausteine|klemmbausteine|elemente|cm|mm|€|%|\+|x\s*\d))/giu;

/** Websuche nach dem Strichcode: nur Treffer, deren Text den Code enthält; die häufigste Nummer in den Titeln gewinnt. */
export function webEanHits(results: TavilyResult[], ean: string, lego: boolean): EanHit[] {
  const short = ean.length === 13 && ean[0] === '0' ? ean.slice(1) : ean;
  const tally = new Map<string, { score: number; best: TavilyResult; brands: string[] }>();
  for (const r of results) {
    if (!r.url || !/^https:\/\//i.test(r.url) || !r.title || /\.pdf($|\?)/i.test(r.url)) continue;
    const text = `${r.title}\n${r.content ?? ''}\n${(r.raw_content ?? '').slice(0, 30000)}`;
    if (!text.includes(ean) && !text.includes(short)) continue;
    const brand = brandIn(r.title) || brandIn(`${r.content ?? ''} ${(r.raw_content ?? '').slice(0, 3000)}`) || (lego ? 'LEGO' : '');
    const path = decodeSafe(safeUrl(r.url)?.pathname ?? '');
    const seen = new Set<string>();
    for (const m of r.title.matchAll(NR_TOKEN)) {
      const nr = m[1].toUpperCase();
      if (seen.has(nr)) continue;
      seen.add(nr);
      const digits = nr.replace(/\D/g, '');
      const year = /^(19[5-9]\d|20[0-3]\d)$/.test(nr);
      let score = year ? 0.5 : 2;
      if (!year && new RegExp(`(^|[^0-9a-z])${esc(nr)}([^0-9a-z]|$)`, 'i').test(path)) score += 1;
      if (lego && !/^\d{4,6}$/.test(digits)) score -= 1;
      if (MARKETPLACES.test(hostOf(r.url))) score -= 0.5;
      const t = tally.get(nr) ?? { score: 0, best: r, brands: [] };
      t.score += score;
      if (brand) t.brands.push(brand);
      tally.set(nr, t);
    }
  }
  return [...tally.entries()]
    .filter(([, t]) => t.score >= 1.5)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 3)
    .map(([nr, t]) => {
      const count = (b: string) => t.brands.filter((x) => x === b).length;
      const brand = [...t.brands].sort((a, b) => count(b) - count(a))[0] ?? '';
      const domain = hostOf(t.best.url!);
      const hit: EanHit = { brand, setNumber: nr, name: cleanName(clean(t.best.title, 200), brand, nr, domain), url: t.best.url!, domain, source: 'web' };
      const pieces = parsePieces(`${t.best.title}\n${t.best.content ?? ''}\n${(t.best.raw_content ?? '').slice(0, 30000)}`, nr);
      if (pieces) hit.pieces = pieces;
      const image = firstImage(t.best);
      if (image) hit.image = image;
      return hit;
    });
}

async function eanLookup(body: Json, env: Env, fetchImpl: typeof fetch, cors: Record<string, string>, gate: Gate): Promise<Response> {
  const ean = normalizeGtin(clean(body.ean, 24));
  if (!ean) return json({ error: 'Das ist keine gültige Strichcode-Nummer (EAN).' }, 400, cors);
  const lego = LEGO_GTIN.test(ean);
  const brandGuess = lego ? 'LEGO' : undefined;
  // 1. Direkt: LEGO-Datenbank Brickset und die Shops der Hersteller (kostet kein Suchkontingent)
  const tasks: Promise<EanHit[]>[] = [eanFromBrickset(ean, fetchImpl)];
  if (!lego) for (const shop of EAN_SHOPS) tasks.push(eanFromShop(shop, ean, fetchImpl).then((h) => (h ? [h] : [])));
  const settled = await Promise.allSettled(tasks);
  const hits = settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : []));
  if (hits.length) return json({ ean, hits }, 200, cors);
  // 2. Websuche nach genau dieser Nummer
  const key = env.get('TAVILY_API_KEY');
  if (!key) return json({ ean, hits: [], brandGuess }, 200, cors);
  try {
    const over = await gate();
    if (over) return json({ ean, hits: [], brandGuess, note: quotaMessage(over), quota: over }, 200, cors);
    const r = await tavily(key, `"${ean}"`, fetchImpl, { details: true, maxResults: 8 });
    return json({ ean, hits: webEanHits(r, ean, lego), brandGuess }, 200, cors);
  } catch (e) {
    return json({ ean, hits: [], brandGuess, note: e instanceof SearchError ? e.message : 'Suchdienst nicht erreichbar.' }, 200, cors);
  }
}

/** Nur öffentliche Hostnamen: keine IP-Adressen, kein localhost, keine internen Namen, Standard-Ports. */
export function safeUrl(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== '80' && u.port !== '443') return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || h.endsWith('.')) return null;
  if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|supabase\.co|supabase\.in)$/.test(h)) return null;
  return u;
}

function fileNameFrom(res: Response, url: URL): string {
  const cd = res.headers.get('Content-Disposition') ?? '';
  const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(cd);
  let name = '';
  try {
    name = m ? decodeURIComponent(m[1] ?? m[2]) : decodeURIComponent(url.pathname.split('/').pop() ?? '');
  } catch {
    name = '';
  }
  name = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120) || 'anleitung';
  return /\.pdf$/i.test(name) ? name : name + '.pdf';
}

/** Adresse abrufen und Weiterleitungen nur zu erlaubten Adressen folgen. */
async function fetchFollow(start: URL, fetchImpl: typeof fetch, accept: string): Promise<{ res: Response; url: URL } | { error: string; status: number }> {
  let url = start;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetchImpl(url.href, { redirect: 'manual', headers: { 'User-Agent': USER_AGENT, Accept: accept } });
      if (res.status >= 300 && res.status < 400 && res.headers.get('Location')) {
        const next = safeUrl(new URL(res.headers.get('Location')!, url).href);
        if (!next) return { error: 'Die Weiterleitung führt zu einer nicht erlaubten Adresse.', status: 400 };
        url = next;
        continue;
      }
      return { res, url };
    }
  } catch {
    return { error: 'Die Seite ist nicht erreichbar.', status: 502 };
  }
  return { error: 'Zu viele Weiterleitungen.', status: 502 };
}

async function fetchPdf(body: Json, fetchImpl: typeof fetch, cors: Record<string, string>): Promise<Response> {
  const start = safeUrl(clean(body.url, 2000));
  if (!start) return json({ error: 'Dieser Link kann nicht abgerufen werden.' }, 400, cors);
  const got = await fetchFollow(start, fetchImpl, 'application/pdf,*/*;q=0.5');
  if ('error' in got) return json({ error: got.error }, got.status, cors);
  const { res, url } = got;
  if (res.status === 401 || res.status === 403 || res.status === 429) {
    return json({ error: 'Diese Seite erlaubt keinen automatischen Download. Bitte die Seite öffnen und die PDF selbst laden.', blocked: true }, 422, cors);
  }
  if (!res.ok || !res.body) return json({ error: `Die Seite antwortet mit Fehler ${res.status}.` }, 502, cors);
  const len = Number(res.headers.get('Content-Length') ?? 0);
  if (len > MAX_PDF_BYTES) return json({ error: 'Die Datei ist zu groß für den Direktimport. Bitte „Öffnen“ und die PDF selbst laden.', tooLarge: true }, 413, cors);

  // Anfang prüfen: echte PDF?
  const reader = res.body.getReader();
  let head = new Uint8Array(0);
  while (head.length < 5) {
    const { value, done } = await reader.read();
    if (done) break;
    const merged = new Uint8Array(head.length + value.length);
    merged.set(head);
    merged.set(value, head.length);
    head = merged;
  }
  const isPdf = head.length >= 4 && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
  if (!isPdf) {
    reader.cancel().catch(() => undefined);
    return json({ error: 'Unter diesem Link liegt keine PDF-Datei.', notPdf: true }, 422, cors);
  }
  let total = head.length;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(head);
    },
    async pull(controller) {
      const { value, done } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      total += value.length;
      if (total > MAX_PDF_BYTES) {
        reader.cancel().catch(() => undefined);
        controller.error(new Error('zu groß'));
        return;
      }
      controller.enqueue(value);
    },
    cancel() {
      reader.cancel().catch(() => undefined);
    },
  });
  const headers: Record<string, string> = {
    ...cors,
    'Content-Type': 'application/pdf',
    'X-Filename': encodeURIComponent(fileNameFrom(res, url)),
    'Cache-Control': 'no-store',
  };
  if (len) headers['Content-Length'] = String(len);
  return new Response(stream, { status: 200, headers });
}

// --- Bildsuche: Bilder zu einem Set finden und ein gewähltes Bild laden (Vorschau und Zuschneiden in der App) ---

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = /^image\/(jpeg|pjpeg|png|webp|gif|avif)$/;
const NOT_A_PHOTO = /\.svg(\?|$)|logo|icon|sprite|placeholder|avatar|banner|badge|payment|paypal|klarna|flag|emoji|spinner|loading|tracking|1x1/i;

export interface ImageHit {
  url: string;
  domain: string;
  /** Seite, auf der das Bild gefunden wurde */
  page?: string;
  title?: string;
  /** vom Hersteller */
  official: boolean;
  /** Setnummer steht bei Bild oder Seite */
  match: boolean;
}

/** Bilder aus einer Tavily-Suche: Herstellerseite und passende Setnummer zuerst, keine Logos, keine Dubletten. */
export function imageCandidates(data: { results?: TavilyResult[]; images?: TavilyImage[] }, setNumber: string, officialDomain: string, max = 12): ImageHit[] {
  const nrRe = setNumber ? new RegExp(`(^|[^0-9a-z])${esc(setNumber)}([^0-9a-z]|$)`, 'i') : null;
  const isOfficial = (d: string) => !!officialDomain && (d === officialDomain || d.endsWith('.' + officialDomain));
  const seen = new Set<string>();
  const out: { hit: ImageHit; score: number }[] = [];
  let order = 0;
  const add = (img: TavilyImage, page: TavilyResult | null) => {
    order++;
    const url = typeof img === 'string' ? img : img?.url;
    const description = typeof img === 'string' ? '' : (img?.description ?? '');
    if (!url || !/^https:\/\//i.test(url) || url.length > 1000 || NOT_A_PHOTO.test(url)) return;
    const key = url.replace(/#.*$/, '');
    if (seen.has(key)) return;
    seen.add(key);
    const pageUrl = page?.url && /^https?:\/\//i.test(page.url) ? page.url : '';
    const domain = hostOf(pageUrl || url);
    const official = isOfficial(domain) || isOfficial(hostOf(url));
    const match = !!nrRe && nrRe.test(`${page?.title ?? ''} ${pageUrl} ${description} ${url}`);
    let score = 1 - order * 0.01;
    if (official) score += 1;
    if (match) score += 0.8;
    if (MARKETPLACES.test(domain)) score -= 0.3;
    const hit: ImageHit = { url, domain, official, match };
    if (pageUrl) hit.page = pageUrl.slice(0, 1000);
    const title = clean(page?.title, 120) || clean(description, 120);
    if (title) hit.title = title;
    out.push({ hit, score });
  };
  for (const r of data.results ?? []) for (const img of r.images ?? []) add(img, r);
  for (const img of data.images ?? []) add(img, null);
  return out
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.hit);
}

async function imageSearch(body: Json, env: Env, fetchImpl: typeof fetch, cors: Record<string, string>, gate: Gate): Promise<Response> {
  const key = env.get('TAVILY_API_KEY');
  const brand = clean(body.brand, 60);
  const setNumber = clean(body.setNumber, 40);
  const name = clean(body.name, 120);
  const officialDomain = clean(body.domain, 80).toLowerCase().replace(/^www\./, '');
  const query = clean(body.query, 200) || [brand, setNumber, name].filter(Boolean).join(' ');
  if (!query) return json({ error: 'Suchbegriff fehlt.' }, 400, cors);
  if (!key) return json({ error: 'Der Suchdienst ist noch nicht eingerichtet (TAVILY_API_KEY fehlt in Supabase).' }, 503, cors);
  try {
    const over = await gate();
    if (over) return json({ error: quotaMessage(over), quota: over }, 429, cors);
    const data = await tavilyData(key, query, fetchImpl, { images: true, maxResults: 8 });
    return json({ images: imageCandidates(data, setNumber, officialDomain) }, 200, cors);
  } catch (e) {
    if (e instanceof SearchError) return json({ error: e.message }, e.status, cors);
    return json({ error: 'Suchdienst nicht erreichbar.' }, 502, cors);
  }
}

/** Dateiart an den ersten Bytes erkennen (nicht der Angabe des Servers trauen). */
export function sniffImage(b: Uint8Array): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (b.length >= 12 && ascii(4, 8) === 'ftyp' && /^avi[fs]$/.test(ascii(8, 12))) return 'image/avif';
  return null;
}

async function fetchImage(body: Json, fetchImpl: typeof fetch, cors: Record<string, string>): Promise<Response> {
  const start = safeUrl(clean(body.url, 2000));
  if (!start) return json({ error: 'Diese Bildadresse kann nicht abgerufen werden.' }, 400, cors);
  const got = await fetchFollow(start, fetchImpl, 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8');
  if ('error' in got) return json({ error: got.error }, got.status, cors);
  const { res } = got;
  if (res.status === 401 || res.status === 403 || res.status === 429) {
    return json({ error: 'Diese Seite gibt das Bild nicht heraus. Bitte das Bild selbst speichern und dann in der App auswählen.', blocked: true }, 422, cors);
  }
  if (!res.ok || !res.body) return json({ error: `Die Seite antwortet mit Fehler ${res.status}.` }, 502, cors);
  const declared = (res.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (declared && !IMAGE_TYPES.test(declared) && declared !== 'application/octet-stream' && declared !== 'binary/octet-stream') {
    res.body.cancel().catch(() => undefined);
    return json({ error: 'Unter dieser Adresse liegt kein Bild.', notImage: true }, 422, cors);
  }
  const len = Number(res.headers.get('Content-Length') ?? 0);
  if (len > MAX_IMAGE_BYTES) {
    res.body.cancel().catch(() => undefined);
    return json({ error: 'Das Bild ist zu groß.', tooLarge: true }, 413, cors);
  }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_IMAGE_BYTES) {
      reader.cancel().catch(() => undefined);
      return json({ error: 'Das Bild ist zu groß.', tooLarge: true }, 413, cors);
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  const type = sniffImage(bytes);
  if (!type) return json({ error: 'Unter dieser Adresse liegt kein Bild.', notImage: true }, 422, cors);
  return new Response(bytes, { status: 200, headers: { ...cors, 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

// --- Plus: Kauf aus Google Play prüfen bzw. gespeicherten Kauf erneut prüfen ---

async function plusAction(body: Json, auth: Extract<Auth, { ok: true }>, env: Env, fetchImpl: typeof fetch, cors: Record<string, string>): Promise<Response> {
  const raw = typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
  if (raw && !/^[A-Za-z0-9._\-:]{10,1000}$/.test(raw)) return json({ error: 'Ungültige Kauf-Kennung.' }, 400, cors);
  try {
    return json({ ...(await verifyPlus(env, fetchImpl, auth.userId, raw || null)) }, 200, cors);
  } catch (e) {
    if (e instanceof PlayError) return json({ error: e.message }, e.status, cors);
    return json({ error: 'Plus konnte gerade nicht geprüft werden.' }, 502, cors);
  }
}

export function createHandler(env: Env, fetchImpl: typeof fetch = fetch) {
  const origins = allowedOrigins(env);
  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req.headers.get('Origin') ?? '', origins);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return json({ error: 'Nur POST erlaubt.' }, 405, cors);
    const auth = await checkAuth(req, env, fetchImpl);
    if (!auth.ok) return json({ error: auth.error }, auth.status, cors);
    let body: Json;
    try {
      body = (await req.json()) as Json;
    } catch {
      return json({ error: 'Ungültige Anfrage.' }, 400, cors);
    }
    // höchstens eine Zählung je Anfrage, und nur, wenn wirklich beim Suchdienst gesucht wird
    let counted: Promise<Quota | null> | undefined;
    const gate: Gate = async () => {
      counted ??= useQuota(auth, env, fetchImpl);
      const q = await counted;
      return q && !q.ok ? q : null;
    };
    if (body?.action === 'search') return search(body, env, fetchImpl, cors, gate);
    if (body?.action === 'fetch') return fetchPdf(body, fetchImpl, cors);
    if (body?.action === 'info') return setInfo(body, env, fetchImpl, cors, gate);
    if (body?.action === 'ean') return eanLookup(body, env, fetchImpl, cors, gate);
    if (body?.action === 'plus') return plusAction(body, auth, env, fetchImpl, cors);
    if (body?.action === 'bilder') return imageSearch(body, env, fetchImpl, cors, gate);
    if (body?.action === 'bild') return fetchImage(body, fetchImpl, cors);
    return json({ error: 'Unbekannte Aktion.' }, 400, cors);
  };
}
