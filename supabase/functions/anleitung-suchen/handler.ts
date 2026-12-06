// Server-Funktion „anleitung-suchen“ (Supabase Edge Function).
//
// Aktionen (POST, JSON):
//  * search: sucht über Tavily nach Bauanleitungen und liefert bewertete Treffer.
//  * fetch:  lädt eine öffentlich erreichbare PDF und reicht sie an die App weiter
//            (der Browser darf fremde Seiten wegen CORS nicht direkt abrufen).
//  * info:   sucht Name, Teilezahl und Bild eines Sets (für Hersteller ohne eigene Datenbank).
//
// Sicherheit:
//  * Nur für angemeldete Nutzer MIT Authenticator-Code (aal2); das Token wird beim Auth-Server geprüft.
//  * Nur http(s), keine IP-Adressen oder internen Hostnamen, höchstens 5 Weiterleitungen, Größenlimit,
//    Inhalt muss mit „%PDF“ beginnen.
//  * Sperrt eine Seite automatische Zugriffe (401/403/429), wird das respektiert und nicht umgangen.
//
// Der Code ist laufzeitunabhängig (Deno in Supabase, Node in den Tests).

export interface Env {
  get(name: string): string | undefined;
}

const ALLOWED_ORIGINS = new Set(['https://adminzirkel.github.io', 'http://localhost:5173', 'http://localhost:4173', 'http://localhost:4174']);
export const MAX_PDF_BYTES = 80 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const USER_AGENT = 'Baustein-Sammlung/0.6 (privater Anleitungs-Download; +https://adminzirkel.github.io/Baustein-Sammlung/)';
const MARKETPLACES = /(^|\.)(amazon\.[a-z.]+|ebay\.[a-z.]+|aliexpress\.com|temu\.com|alibaba\.com|idealo\.de|kleinanzeigen\.de)$/i;

type Json = Record<string, unknown>;

function corsHeaders(origin: string): Record<string, string> {
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Expose-Headers': 'X-Filename, Content-Length',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (ALLOWED_ORIGINS.has(origin)) h['Access-Control-Allow-Origin'] = origin;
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

async function checkAuth(req: Request, env: Env, fetchImpl: typeof fetch): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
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
  return { ok: true };
}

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
  /** Direkt von der Produktseite des Herstellers gelesen */
  direct?: boolean;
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
  maxResults?: number;
}

async function tavily(key: string, query: string, fetchImpl: typeof fetch, opts: TavilyOptions = {}): Promise<TavilyResult[]> {
  const r = await fetchImpl('https://api.tavily.com/search', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      search_depth: 'basic',
      max_results: opts.maxResults ?? 10,
      include_answer: false,
      include_images: !!opts.details,
      include_raw_content: opts.details ? 'text' : false,
      ...(opts.includeDomains?.length ? { include_domains: opts.includeDomains } : {}),
      ...(opts.excludeDomains?.length ? { exclude_domains: opts.excludeDomains } : {}),
    }),
  });
  if (r.status === 401 || r.status === 403) throw new SearchError('Der Tavily-Schlüssel ist ungültig.', 502);
  if (r.status === 429 || r.status === 432 || r.status === 433) throw new SearchError('Das Suchkontingent ist aufgebraucht (kostenlos: 1.000 Suchen pro Monat).', 429);
  if (!r.ok) throw new SearchError(`Suchdienst antwortet mit Fehler ${r.status}.`, 502);
  const data = (await r.json()) as { results?: TavilyResult[] };
  return data.results ?? [];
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

// --- Produktseite des Herstellers direkt lesen ---

/** Hersteller, deren Shop-Suche direkt auf die Produktseite weiterleitet (robots.txt erlaubt das). */
const SHOP_SEARCH: Record<string, (nr: string) => string> = {
  'bluebrixx.com': (nr) => `https://www.bluebrixx.com/de/search?search=${encodeURIComponent(nr)}`,
};
const MAX_HTML_BYTES = 3 * 1024 * 1024;
const PAGE_TIMEOUT_MS = 10_000;

/** HTML-Seite holen: nur öffentliche Adressen, Weiterleitungen geprüft, Größe begrenzt; Sperren werden respektiert. */
async function fetchHtml(raw: string, fetchImpl: typeof fetch): Promise<{ url: URL; html: string } | null> {
  let url = safeUrl(raw);
  if (!url) return null;
  const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(PAGE_TIMEOUT_MS) : undefined;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetchImpl(url.href, {
        redirect: 'manual',
        signal,
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', 'Accept-Language': 'de,en;q=0.8' },
      });
      const loc = res.headers.get('Location');
      if (res.status >= 300 && res.status < 400 && loc) {
        res.body?.cancel().catch(() => undefined);
        const next = safeUrl(new URL(loc, url).href);
        if (!next) return null;
        url = next;
        continue;
      }
      if (!res.ok || !res.body || !/html/i.test(res.headers.get('Content-Type') ?? '')) {
        res.body?.cancel().catch(() => undefined);
        return null;
      }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (total < MAX_HTML_BYTES) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.length;
      }
      reader.cancel().catch(() => undefined);
      const all = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        all.set(c, off);
        off += c.length;
      }
      return { url, html: new TextDecoder().decode(all) };
    }
  } catch {
    return null;
  }
  return null;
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
  if (name) page.name = name.replace(/\s+(online\s+)?(kaufen|bestellen)\b.*$/i, '').slice(0, 160);
  const pieces = parsePieces(textOf(html), setNumber);
  if (pieces) page.pieces = pieces;
  const img = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html);
  if (img && /^https:\/\//i.test(img[1])) page.image = decodeEntities(img[1]).slice(0, 600);
  return page;
}

/** Shop-Suche des Herstellers: führt sie zur Produktseite genau dieses Sets, wird diese gelesen. */
async function shopLookup(officialDomain: string, setNumber: string, fetchImpl: typeof fetch): Promise<ProductPage | null> {
  const build = SHOP_SEARCH[officialDomain];
  const nr = baseNumber(setNumber);
  if (!build || !/^[a-z0-9-]{3,20}$/i.test(nr)) return null;
  const isOfficial = (u: URL) => {
    const d = hostOf(u.href);
    return d === officialDomain || d.endsWith('.' + officialDomain);
  };
  let got = await fetchHtml(build(nr), fetchImpl);
  if (!got || !isOfficial(got.url)) return null;
  // Landet die Suche auf einer Trefferliste: dem Link zur Produktseite genau dieses Sets folgen
  if (!/\/prod(?:uct)?\//i.test(got.url.pathname) || !hasNumber(got.url.pathname, nr)) {
    const markup = got.html.replace(/<script[\s\S]*?<\/script>/gi, ' ');
    const re = new RegExp(`href\\s*=\\s*["']([^"']*/prod(?:uct)?/${esc(nr)}(?:/[^"']*)?)["']`, 'i');
    const link = re.exec(markup)?.[1];
    if (!link) return null;
    const next = safeUrl(new URL(decodeEntities(link), got.url).href);
    if (!next || !isOfficial(next)) return null;
    got = await fetchHtml(next.href, fetchImpl);
    if (!got || !isOfficial(got.url)) return null;
  }
  // Nur wenn die Adresse der Produktseite die Setnummer enthält (sonst fremdes Set)
  if (!hasNumber(got.url.pathname, nr)) return null;
  return parseProductPage(got.html, got.url, nr);
}

const GENERIC_LABEL = /^(bau)?anleitung(en)?(\s+(herunterladen|download|als pdf|pdf))?$|^(herunterladen|download|pdf|hier|öffnen)$/i;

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

async function search(body: Json, env: Env, fetchImpl: typeof fetch, cors: Record<string, string>): Promise<Response> {
  const brand = clean(body.brand, 60);
  const setNumber = clean(body.setNumber, 40);
  const name = clean(body.name, 100);
  const officialDomain = clean(body.domain, 80).toLowerCase().replace(/^www\./, '');
  if (!setNumber && !name) return json({ error: 'Setnummer oder Name fehlt.' }, 400, cors);

  // 1. Produktseite des Herstellers direkt (kostet kein Suchkontingent)
  if (officialDomain && setNumber) {
    const page = await shopLookup(officialDomain, setNumber, fetchImpl);
    if (page?.pdfs.length) return json({ results: directFound(page, officialDomain, name) }, 200, cors);
  }

  const key = env.get('TAVILY_API_KEY');
  if (!key) return json({ error: 'Der Suchdienst ist noch nicht eingerichtet (TAVILY_API_KEY fehlt in Supabase).' }, 503, cors);
  try {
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
        const got = await fetchHtml(f.url, fetchImpl);
        return got ? parseProductPage(got.html, got.url, setNumber) : null;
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
const PIECES_AFTER = new RegExp(String.raw`${NUM}\s*(?:Teile(?:anzahl)?|Teilen|Steinen?|Bausteinen?|Klemmbausteinen?|Elementen?|pcs\.?|pieces|Stück)(?![a-zäöüß])`, 'gi');
const PIECES_BEFORE = new RegExp(
  String.raw`(?<![a-zäöüß])(?:Teile(?:anzahl|zahl)?|Anzahl(?:\s+der)?\s+(?:Teile|Steine)|Steine|Bausteine|Pieces|Piece count|Pcs)\s*[:：]?\s*${NUM}(?![0-9]|\s*[x×*]\s*\d)`,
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

async function setInfo(body: Json, env: Env, fetchImpl: typeof fetch, cors: Record<string, string>): Promise<Response> {
  const key = env.get('TAVILY_API_KEY');
  const brand = clean(body.brand, 60);
  const setNumber = clean(body.setNumber, 40);
  const officialDomain = clean(body.domain, 80).toLowerCase().replace(/^www\./, '');
  if (!setNumber) return json({ error: 'Setnummer fehlt.' }, 400, cors);
  // Produktseite des Herstellers direkt (zuverlässig auch bei ganz neuen Sets, kostet kein Suchkontingent)
  if (officialDomain) {
    const page = await shopLookup(officialDomain, setNumber, fetchImpl);
    if (page?.name) {
      const info: SetInfo = { name: page.name, url: page.url, domain: hostOf(page.url), official: true, match: true, score: 5 };
      if (page.pieces) info.pieces = page.pieces;
      if (page.image) info.image = page.image;
      return json({ candidates: [info] }, 200, cors);
    }
  }
  if (!key) return json({ error: 'Der Suchdienst ist noch nicht eingerichtet (TAVILY_API_KEY fehlt in Supabase).' }, 503, cors);
  try {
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

async function fetchPdf(body: Json, fetchImpl: typeof fetch, cors: Record<string, string>): Promise<Response> {
  let url = safeUrl(clean(body.url, 2000));
  if (!url) return json({ error: 'Dieser Link kann nicht abgerufen werden.' }, 400, cors);
  let res: Response | null = null;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      res = await fetchImpl(url.href, {
        redirect: 'manual',
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/pdf,*/*;q=0.5' },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get('Location')) {
        const next = safeUrl(new URL(res.headers.get('Location')!, url).href);
        if (!next) return json({ error: 'Die Weiterleitung führt zu einer nicht erlaubten Adresse.' }, 400, cors);
        url = next;
        res = null;
        continue;
      }
      break;
    }
  } catch {
    return json({ error: 'Die Seite ist nicht erreichbar.' }, 502, cors);
  }
  if (!res) return json({ error: 'Zu viele Weiterleitungen.' }, 502, cors);
  if (res.status === 401 || res.status === 403 || res.status === 429) {
    return json({ error: 'Diese Seite erlaubt keinen automatischen Download. Bitte die Seite öffnen und die PDF selbst laden.', blocked: true }, 422, cors);
  }
  if (!res.ok || !res.body) return json({ error: `Die Seite antwortet mit Fehler ${res.status}.` }, 502, cors);
  const len = Number(res.headers.get('Content-Length') ?? 0);
  if (len > MAX_PDF_BYTES) return json({ error: 'Die Datei ist zu groß.', tooLarge: true }, 413, cors);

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

export function createHandler(env: Env, fetchImpl: typeof fetch = fetch) {
  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req.headers.get('Origin') ?? '');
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
    if (body?.action === 'search') return search(body, env, fetchImpl, cors);
    if (body?.action === 'fetch') return fetchPdf(body, fetchImpl, cors);
    if (body?.action === 'info') return setInfo(body, env, fetchImpl, cors);
    return json({ error: 'Unbekannte Aktion.' }, 400, cors);
  };
}
