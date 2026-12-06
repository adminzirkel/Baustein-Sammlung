// Test der Server-Funktion „anleitung-suchen“ mit simulierten Antworten (kein Netz nötig).
// Ausführen: npm run test:finder
declare const process: { exit(code: number): never };
import { MAX_PDF_BYTES, cleanName, createHandler, parsePieces, rank, safeUrl } from '../supabase/functions/anleitung-suchen/handler';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}

const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (claims: object) => `${b64url({ alg: 'ES256' })}.${b64url(claims)}.sig`;
const future = Math.floor(Date.now() / 1000) + 3600;
const GOOD = jwt({ sub: 'u1', aal: 'aal2', exp: future });
const AAL1 = jwt({ sub: 'u1', aal: 'aal1', exp: future });
const REVOKED = jwt({ sub: 'u2', aal: 'aal2', exp: future });

const env = (vars: Record<string, string>) => ({ get: (k: string) => vars[k] });
const ENV = env({ SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_ANON_KEY: 'anon', TAVILY_API_KEY: 'tvly-test' });

const pdfBytes = (n: number) => {
  const a = new Uint8Array(n);
  a.set([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  return a;
};
let tavilyCalls: { query: string; include_domains?: string[]; exclude_domains?: string[]; include_raw_content?: unknown; include_images?: boolean }[] = [];

const fakeFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : (input as Request).url;
  const headers = new Headers(init?.headers);
  if (url === 'https://proj.supabase.co/auth/v1/user') {
    const tok = headers.get('Authorization')?.replace('Bearer ', '');
    return new Response('{}', { status: tok === REVOKED ? 401 : 200 });
  }
  if (url === 'https://api.tavily.com/search') {
    const body = JSON.parse(String(init?.body));
    tavilyCalls.push(body);
    if (headers.get('Authorization') === 'Bearer tvly-bad') return new Response('{}', { status: 401 });
    if (body.include_raw_content === 'text') {
      // Set-Info-Suche
      if (body.query.includes('104000') && body.include_domains) {
        return Response.json({
          results: [
            {
              title: 'BlueBrixx 104000 - Burg Blaustein | BlueBrixx',
              url: 'https://www.bluebrixx.com/de/burgen/104000/Burg-Blaustein',
              content: 'Große Burg mit Zugbrücke.',
              raw_content: 'Burg Blaustein\nArt.-Nr. 104000\nTeileanzahl: 2.345\nPreis 129,95 €',
              score: 0.8,
              images: [{ url: 'https://www.bluebrixx.com/img/logo.svg' }, { url: 'https://www.bluebrixx.com/img/104000.jpg', description: '' }],
            },
          ],
        });
      }
      if (body.include_domains) return Response.json({ results: [{ title: 'Neuheiten | BlueBrixx', url: 'https://www.bluebrixx.com/de/neu', content: 'Alles neu', score: 0.5 }] });
      return Response.json({
        results: [
          { title: 'Pantasy 999999 Segelschiff – Klemmbausteine Shop', url: 'https://www.klemmshop.example/p/999999', content: 'Segelschiff mit 1.024 Teilen? Nein: 1.024 Teile, 2023', score: 0.6, images: ['https://www.klemmshop.example/img/999999.webp'] },
          { title: 'Alles über Klemmbausteine', url: 'https://blog.example.org/klemm', content: '50 Steine pro Beutel', score: 0.7 },
          { title: 'Anleitung 999999', url: 'https://files.example.org/999999.pdf', content: 'PDF', score: 0.9 },
        ],
      });
    }
    return Response.json({
      results: body.include_domains
        ? [{ title: 'Bauanleitung 104000 Testburg', url: 'https://www.bluebrixx.com/de/bauanleitungen/104000', content: 'Download', score: 0.7 }]
        : [
            { title: 'Testburg bei Amazon', url: 'https://www.amazon.de/dp/XYZ', content: 'Kaufen', score: 0.9 },
            { title: 'Anleitung', url: 'https://files.example.org/anleitungen/104000.pdf', content: 'PDF', score: 0.5 },
            { title: 'Anleitung (doppelt)', url: 'https://files.example.org/anleitungen/104000.pdf#page=2', content: 'PDF', score: 0.4 },
            { title: 'Forum', url: 'https://forum.example.org/thread/1', content: 'Hat jemand die Anleitung?', score: 0.6 },
            { title: 'Ungültig', url: 'ftp://example.org/x.pdf' },
          ],
    });
  }
  // PDF-Server
  if (url === 'https://files.example.org/redirect') return new Response(null, { status: 302, headers: { Location: '/real.pdf' } });
  if (url === 'https://files.example.org/real.pdf')
    return new Response(pdfBytes(5000), { status: 200, headers: { 'Content-Type': 'application/pdf', 'Content-Length': '5000', 'Content-Disposition': 'attachment; filename="Burg 104000.pdf"' } });
  if (url === 'https://files.example.org/evil-redirect') return new Response(null, { status: 302, headers: { Location: 'http://169.254.169.254/latest' } });
  if (url === 'https://blocked.example.org/a.pdf') return new Response('nein', { status: 403 });
  if (url === 'https://files.example.org/page.pdf') return new Response('<html>keine pdf</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  if (url === 'https://files.example.org/huge.pdf') return new Response(pdfBytes(10), { status: 200, headers: { 'Content-Length': String(MAX_PDF_BYTES + 1) } });
  if (url === 'https://files.example.org/loop') return new Response(null, { status: 302, headers: { Location: '/loop' } });
  return new Response('nicht gefunden', { status: 404 });
};

const handler = createHandler(ENV, fakeFetch);
const call = (body: object, token = GOOD, origin = 'https://adminzirkel.github.io') =>
  handler(new Request('https://proj.supabase.co/functions/v1/anleitung-suchen', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Origin: origin, apikey: 'pub' },
    body: JSON.stringify(body),
  }));

async function main() {
  console.log('1. Anmeldung');
  check((await call({ action: 'search', brand: 'BlueBrixx', setNumber: '104000' }, AAL1)).status === 403, 'nur Passwort (aal1) wird abgelehnt');
  check((await call({ action: 'search', brand: 'BlueBrixx', setNumber: '104000' }, REVOKED)).status === 401, 'ungültiges Token wird abgelehnt');
  check((await call({ action: 'search', brand: 'BlueBrixx', setNumber: '104000' }, 'kaputt')).status === 401, 'kaputtes Token wird abgelehnt');
  const expired = jwt({ sub: 'u1', aal: 'aal2', exp: 1000 });
  check((await call({ action: 'search', brand: 'X', setNumber: '1' }, expired)).status === 401, 'abgelaufenes Token wird abgelehnt');

  console.log('2. CORS');
  const pre = await handler(new Request('https://x/f', { method: 'OPTIONS', headers: { Origin: 'https://adminzirkel.github.io' } }));
  check(pre.status === 204 && pre.headers.get('Access-Control-Allow-Origin') === 'https://adminzirkel.github.io', 'Vorabanfrage der App erlaubt');
  const foreign = await call({ action: 'search', brand: 'X', setNumber: '1' }, GOOD, 'https://evil.example');
  check(!foreign.headers.get('Access-Control-Allow-Origin'), 'fremde Webseite bekommt keine CORS-Freigabe');

  console.log('3. Suche');
  tavilyCalls = [];
  const res = await call({ action: 'search', brand: 'BlueBrixx', setNumber: '104000', name: 'Testburg', domain: 'bluebrixx.com' });
  const data = (await res.json()) as { results: { url: string; pdf: boolean; official: boolean; domain: string }[] };
  check(res.status === 200, 'Suche erfolgreich');
  check(tavilyCalls.length === 2 && tavilyCalls[1].include_domains?.[0] === 'bluebrixx.com', 'zwei Suchen, eine davon nur auf der Herstellerseite');
  check(data.results[0].pdf && data.results[0].domain === 'files.example.org', 'PDF mit Setnummer steht oben');
  check(data.results.some((r) => r.official), 'Herstellerseite erkannt');
  check(data.results[data.results.length - 1].domain === 'amazon.de', 'Marktplatz steht unten');
  check(data.results.filter((r) => r.url.includes('104000.pdf')).length === 1, 'doppelte Treffer zusammengefasst');
  check(!data.results.some((r) => r.url.startsWith('ftp')), 'ungültige Links entfernt');
  const noKey = await createHandler(env({ SUPABASE_URL: 'https://proj.supabase.co' }), fakeFetch)(
    new Request('https://x', { method: 'POST', headers: { Authorization: `Bearer ${GOOD}` }, body: JSON.stringify({ action: 'search', brand: 'A', setNumber: '1' }) }),
  );
  check(noKey.status === 503, 'ohne Tavily-Schlüssel verständlicher Fehler');
  const badKey = await createHandler(env({ SUPABASE_URL: 'https://proj.supabase.co', TAVILY_API_KEY: 'tvly-bad' }), fakeFetch)(
    new Request('https://x', { method: 'POST', headers: { Authorization: `Bearer ${GOOD}` }, body: JSON.stringify({ action: 'search', brand: 'A', setNumber: '1' }) }),
  );
  check(badKey.status === 502 && /ungültig/.test(((await badKey.json()) as { error: string }).error), 'falscher Tavily-Schlüssel wird gemeldet');

  console.log('4. PDF abrufen');
  const ok = await call({ action: 'fetch', url: 'https://files.example.org/redirect' });
  const buf = new Uint8Array(await ok.arrayBuffer());
  check(ok.status === 200 && buf.length === 5000 && buf[0] === 0x25, 'PDF über Weiterleitung vollständig geladen');
  check(decodeURIComponent(ok.headers.get('X-Filename') ?? '') === 'Burg 104000.pdf', 'Dateiname übernommen');
  const blocked = await call({ action: 'fetch', url: 'https://blocked.example.org/a.pdf' });
  check(blocked.status === 422 && ((await blocked.json()) as { blocked?: boolean }).blocked === true, 'Sperre der Seite wird respektiert und gemeldet');
  const notPdf = await call({ action: 'fetch', url: 'https://files.example.org/page.pdf' });
  check(notPdf.status === 422 && ((await notPdf.json()) as { notPdf?: boolean }).notPdf === true, 'HTML statt PDF wird erkannt');
  check((await call({ action: 'fetch', url: 'https://files.example.org/huge.pdf' })).status === 413, 'zu große Datei abgelehnt');
  check((await call({ action: 'fetch', url: 'https://files.example.org/evil-redirect' })).status === 400, 'Weiterleitung auf interne Adresse blockiert');
  check((await call({ action: 'fetch', url: 'https://files.example.org/loop' })).status === 502, 'Weiterleitungsschleife abgebrochen');
  check((await call({ action: 'fetch', url: 'http://127.0.0.1/a.pdf' })).status === 400, 'IP-Adresse blockiert');

  console.log('4b. Set-Info');
  check(parsePieces('Teileanzahl: 2.345') === 2345, 'Teilezahl „Teileanzahl: 2.345“');
  check(parsePieces('Ein Set mit 812 Teilen') === 812 && parsePieces('812 Teile, ab 14') === 812 && parsePieces('300 Teilchen') === undefined, 'Teilezahl „812 Teile(n)“');
  check(parsePieces('Klemmbausteine 60337, 764 pcs', '60337') === 764, 'Setnummer wird nicht als Teilezahl genommen');
  check(parsePieces('1.234 Stück') === 1234 && parsePieces('Preis 19.99 €') === undefined, 'Stück erkannt, Preise ignoriert');
  check(cleanName('BlueBrixx 104000 - Burg Blaustein | BlueBrixx', 'BlueBrixx', '104000', 'bluebrixx.com') === 'Burg Blaustein', 'Name ohne Marke, Nummer, Shop');
  check(cleanName('Segelschiff (999999) – Klemmshop', 'Pantasy', '999999', 'klemmshop.example') === 'Segelschiff', 'Name ohne Klammer-Nummer');
  tavilyCalls = [];
  let info = (await (await call({ action: 'info', brand: 'BlueBrixx', setNumber: '104000', domain: 'bluebrixx.com' })).json()) as { candidates: { name: string; pieces?: number; image?: string; official: boolean; match: boolean }[] };
  const c0 = info.candidates[0];
  check(c0?.name === 'Burg Blaustein' && c0.pieces === 2345 && c0.official && c0.match, 'Herstellerseite: Name, Teilezahl, Treffer');
  check(c0?.image === 'https://www.bluebrixx.com/img/104000.jpg', 'Produktbild statt Logo');
  check(tavilyCalls.length === 1 && tavilyCalls[0].include_domains?.[0] === 'bluebrixx.com' && tavilyCalls[0].include_images === true, 'nur eine Abfrage, auf der Herstellerseite');
  tavilyCalls = [];
  info = (await (await call({ action: 'info', brand: 'Pantasy', setNumber: '999999', domain: 'bluebrixx.com' })).json()) as typeof info;
  check(tavilyCalls.length === 2 && !!tavilyCalls[1].exclude_domains?.includes('amazon.de'), 'ohne Treffer: zweite Suche im Netz ohne Marktplätze');
  check(info.candidates[0]?.name === 'Segelschiff' && info.candidates[0].pieces === 1024 && info.candidates[0].match, 'bester Treffer aus dem Netz');
  check(info.candidates[0]?.image === 'https://www.klemmshop.example/img/999999.webp', 'Bild als einfache Adresse');
  check(!info.candidates.some((c) => /\.pdf/.test((c as { url?: string }).url ?? '')), 'PDFs sind keine Set-Info');
  check((await call({ action: 'info', brand: 'X' })).status === 400, 'ohne Setnummer abgelehnt');

  console.log('5. Adressprüfung');
  for (const bad of ['http://localhost/x', 'http://10.0.0.1/x', 'http://[::1]/x', 'http://intranet/x', 'https://x.supabase.co/x', 'https://a.b:8080/x', 'https://u:p@a.de/x', 'file:///etc/passwd', 'http://printer.local/x']) {
    check(!safeUrl(bad), `blockiert: ${bad}`);
  }
  check(!!safeUrl('https://www.bluebrixx.com/data/x.pdf'), 'erlaubt: öffentliche Adresse');
  check(rank([{ url: 'https://a.de/x.PDF', title: 'x' }], '', '')[0].pdf, 'PDF-Endung unabhängig von Groß-/Kleinschreibung');

  console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
