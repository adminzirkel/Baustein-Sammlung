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
const USER_AGENT = 'Baustein-Sammlung/0.5 (privater Anleitungs-Download; +https://adminzirkel.github.io/Baustein-Sammlung/)';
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

export function rank(results: TavilyResult[], setNumber: string, officialDomain: string): Found[] {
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
    const hay = `${r.url} ${r.title ?? ''}`.toLowerCase();
    let score = typeof r.score === 'number' ? r.score : 0.3;
    if (pdf) score += 1;
    if (setNumber && hay.includes(setNumber.toLowerCase())) score += 0.6;
    if (official) score += 0.5;
    if (MARKETPLACES.test(domain)) score -= 0.4;
    out.push({
      title: clean(r.title, 160) || domain,
      url: r.url,
      domain,
      pdf,
      official,
      snippet: clean(r.content, 220),
      score: Math.round(score * 100) / 100,
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 15);
}

async function search(body: Json, env: Env, fetchImpl: typeof fetch, cors: Record<string, string>): Promise<Response> {
  const key = env.get('TAVILY_API_KEY');
  if (!key) return json({ error: 'Der Suchdienst ist noch nicht eingerichtet (TAVILY_API_KEY fehlt in Supabase).' }, 503, cors);
  const brand = clean(body.brand, 60);
  const setNumber = clean(body.setNumber, 40);
  const name = clean(body.name, 100);
  const officialDomain = clean(body.domain, 80).toLowerCase().replace(/^www\./, '');
  const subject = [brand, setNumber || name].filter(Boolean).join(' ');
  if (!subject) return json({ error: 'Setnummer oder Name fehlt.' }, 400, cors);
  try {
    const queries: Promise<TavilyResult[]>[] = [tavily(key, `${subject} Bauanleitung PDF`, fetchImpl)];
    if (officialDomain) queries.push(tavily(key, `${subject} Bauanleitung`, fetchImpl, { includeDomains: [officialDomain] }));
    else queries.push(tavily(key, `${subject} building instructions PDF`, fetchImpl));
    const settled = await Promise.allSettled(queries);
    const ok = settled.filter((s): s is PromiseFulfilledResult<TavilyResult[]> => s.status === 'fulfilled');
    if (!ok.length) throw (settled[0] as PromiseRejectedResult).reason;
    return json({ results: rank(ok.flatMap((s) => s.value), setNumber, officialDomain) }, 200, cors);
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
const PIECES_AFTER = new RegExp(String.raw`${NUM}\s*(?:Teilen?|Steinen?|Bausteinen?|Klemmbausteinen?|Elementen?|pcs\.?|pieces|Stück)(?![a-zäöüß])`, 'gi');
const PIECES_BEFORE = new RegExp(
  String.raw`(?<![a-zäöüß])(?:Teile(?:anzahl|zahl)?|Anzahl(?:\s+der)?\s+(?:Teile|Steine)|Steine|Bausteine|Pieces|Piece count|Pcs)\s*[:：]?\s*${NUM}(?![0-9])`,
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
  if (!key) return json({ error: 'Der Suchdienst ist noch nicht eingerichtet (TAVILY_API_KEY fehlt in Supabase).' }, 503, cors);
  const brand = clean(body.brand, 60);
  const setNumber = clean(body.setNumber, 40);
  const officialDomain = clean(body.domain, 80).toLowerCase().replace(/^www\./, '');
  if (!setNumber) return json({ error: 'Setnummer fehlt.' }, 400, cors);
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
