// Test der Server-Funktion „anleitung-suchen“ mit simulierten Antworten (kein Netz nötig).
// Ausführen: npm run test:finder
declare const process: { exit(code: number): never };
import {
  MAX_PDF_BYTES,
  cleanName,
  createHandler,
  hasNumber,
  nameMatches,
  nameWords,
  parseDriveIndex,
  parsePieces,
  parseProductPage,
  rank,
  safeUrl,
  tidyName,
} from '../supabase/functions/anleitung-suchen/handler';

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
let pageCalls: string[] = [];
const GRINCH_PAGE = `<!DOCTYPE html><html lang="de"><head><title>The Grinch: Geschenkeschlitten online kaufen | BlueBrixx</title>
<meta property="og:title" content="The Grinch: Geschenkeschlitten online kaufen | BlueBrixx"/>
<meta property="og:image" content="https://www.bluebrixx.com/media/5a/07/grinch.webp?ts=1"/></head><body>
<a href="/media/AGB_BlueBrixx.pdf">AGB</a>
<h1 class="product-detail-name" itemprop="name">The Grinch: Geschenkeschlitten</h1>
<div><span> 361 </span> <span> Teileanzahl </span></div><div><span>81x176x140 mm</span></div>
<div class="esbb-cm-download-element"><a href="http://www.bluebrixx.com/data/files/manuals/109/109578_Geschenkeschlitten.pdf" title="Bauanleitung herunterladen">Bauanleitung</a></div>
<div class="related"><a href="/data/files/manuals/109/109577_Diorama.pdf">Who-ville</a> <span>1.309 Teile</span></div>
<script>var x = "<a href='/fake.pdf'>Anleitung</a>";</script>
</body></html>`;
const html = (body: string) => new Response(body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const jsonRes = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
let brandCalls: string[] = [];

// KiddiCraft (JTL-Shop: Suche zeigt eine Trefferliste)
const KC_RESULTS = `<h1>Suchergebnisse</h1>
<a href="https://kiddicraft.store/Kiddicraft-Stackable-Baseplate-16-x-32-Noppen-127-x-255cm-Dunkelgrau">Platte</a>
<a href="https://kiddicraft.store/Kiddicraft-KC12061-Andere-Station">Fremd</a>
<a href="https://kiddicraft.store/Kiddicraft-KC1206-Feuerwehrstation?ref=suche">Feuerwehrstation</a>`;
const KC_PAGE = `<html><head><meta property="og:image" content="https://kiddicraft.store/media/image/product/1206/lg/kc1206.jpg"></head><body>
<h1 class="product-title h2" itemprop="name">Kiddicraft KC1206 Feuerwehrstation</h1>
<ul><li>Maße 30 x 20 cm</li><li> -&nbsp;958 Teile </li><li> - 1 kleines Begleitfahrzeug</li></ul>
<a href="/media/pdf/Sicherheitshinweise.pdf">Sicherheitshinweise</a></body></html>`;

// Pantasy (Shopify: Produktliste + Anleitungsseite mit Google-Drive-Links)
const PANTASY_PRODUCTS = {
  products: [
    { title: 'VIP | Pantasy Telescope 85054', handle: 'vip-pantasy-telescope-85054', body_html: '<p>Package Size: 300*240*100mm</p><p>Pieces: 1,077</p>', variants: [{ sku: 'US-85054EN' }, { sku: 'EU-85054EN' }], images: [{ src: 'https://cdn.shopify.com/s/files/telescope.jpg' }] },
    { title: 'Christmas Bundle – Popcorn Machine 85046 & Telescope 85054', handle: 'christmas-bundle', body_html: '<p>Pieces: 3,000</p>', variants: [{ sku: null }], images: [] },
    { title: 'Pantasy Popcorn Machine 85046', handle: 'pantasy-popcorn-machine-85046', body_html: '<p>Pieces: 1,234</p>', variants: [{ sku: 'US-85046EN' }], images: [{ src: '//cdn.shopify.com/s/files/popcorn.jpg' }] },
  ],
};
const PANTASY_MANUALS = `<h1>Instructions</h1>
<p><a href="https://drive.google.com/drive/folders/1TjG3FRJlXOXpcBU9KNZnOwleA1ggTta6?usp=sharing">85046 - Popcorn Machine</a></p>
<p><a href="https://drive.google.com/drive/folders/1ZZZZZZZZZZZZZZZZZZZZ?usp=sharing">850461 - Fremdes Set</a></p>
<p><a href="https://drive.google.com/file/d/1cVs7TcnBnvD5mfFVtrUn7sDdhWyL5Epv/view?usp=drive_link">99128-3EN-Astro Boy Pilot</a></p>
<p><a href="https://drive.google.com.evil.example/file/d/1cVs7TcnBnvD5mfFVtrUn7sDdhWyL5Epv/view">99128-3EN-Falle</a></p>`;

// Lumibricks (Shopify-Produktliste, eigene PDF-Liste, ältere Anleitungsseite mit Google Drive)
const LUMI_PRODUCTS = {
  products: [
    { title: 'The Hen House', handle: 'the-hen-house', body_html: '<p>Farm Life</p><p>1234PCS</p><p>21 printed bricks</p>', variants: [{ sku: 'F9034#US' }, { sku: 'F9034#DE' }], images: [{ src: 'https://cdn.shopify.com/s/files/F9034.webp' }] },
    { title: "Luv's Spinner", handle: 'luv-s-spinner-23008', body_html: '<p>Blade Runner</p>', variants: [{ sku: '23008#DE' }], images: [{ src: 'https://cdn.shopify.com/s/files/spinner.jpg' }] },
    { title: 'Edinburgh Corner', handle: 'edinburgh-corner-15021', body_html: '<p>PACKAGE LIST: 3216 building blocks 15 brick bags</p>', variants: [{ sku: '15021#DE' }], images: [{ src: 'https://cdn.shopify.com/s/files/edinburgh.jpg' }] },
  ],
};
const LUMI_LIST = `<html><body><table id="manualTableBody"></table><script>
const manuals = [
{name:"Edinburgh Corner (2/3)", sku:"15021", theme:"Town Life", file:"Lumibricks_Edinburgh_Corner_15021_Book_2.pdf"},
{name:"Edinburgh Corner (1/3)", sku:"15021", theme:"Town Life", file:"Lumibricks_Edinburgh_Corner_15021_Book_1.pdf"},
{name:"Fremd", sku:"15021", theme:"Town Life", file:"https://evil.example/15021.pdf"},
{name:"The Hen House", sku:"F9034 / 16004", theme:"Farm Life", file:"Lumibricks_The_Hen_House_F9034.pdf"},
];
</script></body></html>`;
const LUMI_DRIVE = `<div class="accordion">
  <div class="accordion-header">F9002-FUNWHOLE Jack And The Beanstalk</div>
  <div class="accordion-content"><img src="x.jpg" alt="F9002-FUNWHOLE Jack And The Beanstalk">
    <a href="https://drive.google.com/file/d/128ZORbSOvi00u6vrlgbmo-t_4KccltlC/preview" target="_blank" class="btn-preview">View Manual</a>
    <a href="https://drive.google.com/uc?export=download&amp;id=128ZORbSOvi00u6vrlgbmo-t_4KccltlC" class="btn-download">Download PDF</a>
  </div>
</div>
<div class="accordion">
  <div class="accordion-header">F9005-FUNWHOLE Castle on The Cliff</div>
  <div class="accordion-content"><a href="https://drive.google.com/file/d/1RJqyVw256NGXKUgooSPa6XYs17Gd9xtk/view?usp=sharing" class="btn-preview">View Manual</a></div>
</div>`;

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
        ? [
            { title: 'Bauanleitung 104000 Testburg', url: 'https://www.bluebrixx.com/de/bauanleitungen/104000', content: 'Download', score: 0.7 },
            { title: 'Modernes Haus', url: 'https://www.bluebrixx.com/data/files/manuals/104/104367_Modernes_Haus.pdf', content: 'Bauanleitung', score: 0.9 },
          ]
        : [
            { title: 'Testburg bei Amazon', url: 'https://www.amazon.de/dp/XYZ', content: 'Kaufen', score: 0.9 },
            { title: 'Anleitung', url: 'https://files.example.org/anleitungen/104000.pdf', content: 'PDF', score: 0.5 },
            { title: 'Anleitung (doppelt)', url: 'https://files.example.org/anleitungen/104000.pdf#page=2', content: 'PDF', score: 0.4 },
            { title: 'Forum', url: 'https://forum.example.org/thread/1', content: 'Hat jemand die Anleitung?', score: 0.6 },
            { title: 'Ungültig', url: 'ftp://example.org/x.pdf' },
          ],
    });
  }
  // BlueBrixx-Shop (Suche leitet auf die Produktseite weiter)
  if (url.startsWith('https://www.bluebrixx.com/')) pageCalls.push(url);
  if (url === 'https://www.bluebrixx.com/de/search?search=109578') return new Response(null, { status: 302, headers: { Location: '/de/prod/109578/the-grinch-geschenkeschlitten/' } });
  if (url === 'https://www.bluebrixx.com/de/prod/109578/the-grinch-geschenkeschlitten/') return html(GRINCH_PAGE);
  if (url === 'https://www.bluebrixx.com/de/search?search=109169')
    return html('<h1>Suchergebnisse</h1><a href="https://www.bluebrixx.com/de/prod/109503/upgrade-kit/">Upgrade</a><a href="https://www.bluebrixx.com/de/prod/109169/the-grinch-the-grinch/">Grinch</a>');
  if (url === 'https://www.bluebrixx.com/de/prod/109169/the-grinch-the-grinch/')
    return html('<h1>The Grinch: The Grinch</h1><span>352</span> <span>Teileanzahl</span><a href="/data/files/manuals/109/109169_Grinch_1.pdf">Bauanleitung</a><a href="/data/files/manuals/109/109169_Grinch_2.pdf">Bauanleitung</a>');
  if (url === 'https://www.bluebrixx.com/de/search?search=555555') return html('<html><h1>Suchergebnisse</h1><a href="/x/555555_a.pdf">Anleitung</a></html>');
  if (url === 'https://www.bluebrixx.com/de/search?search=666666') return new Response(null, { status: 302, headers: { Location: 'http://10.0.0.5/prod/666666/' } });
  if (url === 'https://www.bluebrixx.com/de/search?search=777777') return new Response('nein', { status: 403 });
  if (url === 'https://www.bluebrixx.com/de/bauanleitungen/104000')
    return html('<h1>Testburg</h1><a href="https://www.bluebrixx.com/data/files/manuals/104/104000_Testburg.pdf">PDF</a><a href="/datenschutz.pdf">Datenschutz</a>');
  // Weitere Hersteller
  if (/^https:\/\/(kiddicraft\.store|pantasy\.com|www\.lumibricks\.com|manuals\.lumibricks\.com)\//.test(url)) brandCalls.push(url);
  if (url === 'https://kiddicraft.store/?qs=1206' || url === 'https://kiddicraft.store/?qs=KC1206') return html(KC_RESULTS);
  if (url === 'https://kiddicraft.store/Kiddicraft-KC1206-Feuerwehrstation?ref=suche') return html(KC_PAGE);
  if (url === 'https://pantasy.com/products.json?limit=250&page=1') return jsonRes(PANTASY_PRODUCTS);
  if (url === 'https://pantasy.com/pages/instruction') return html(PANTASY_MANUALS);
  if (url === 'https://www.lumibricks.com/products.json?limit=250&page=1') return jsonRes(LUMI_PRODUCTS);
  if (url === 'https://manuals.lumibricks.com/') return html(LUMI_LIST);
  if (url === 'https://www.lumibricks.com/products/luv-s-spinner-23008')
    return html('<h1>Luv’s Spinner</h1><script>var c = ["Over 2000PCS"];</script><h3>Specifications</h3><p>Recommended age: 16+</p><p>Pieces: 812</p><p>Size: 812 pcs | 10 x 10 cm</p>');
  if (url === 'https://www.lumibricks.com/pages/instruction-pdf') return html(LUMI_DRIVE);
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
  check(data.results[0]?.pdf && (data.results[0] as { direct?: boolean }).direct && data.results[0].url.endsWith('104000_Testburg.pdf'), 'PDF von der gefundenen Produktseite steht oben');
  check(data.results[1]?.pdf && data.results[1].domain === 'files.example.org', 'danach die PDF mit Setnummer aus der Websuche');
  check(!data.results.some((r) => r.url.includes('104367')), 'fremde Anleitung desselben Herstellers aussortiert');
  check(!data.results.some((r) => r.domain === 'forum.example.org'), 'Treffer ohne Nummer und Namen aussortiert');
  check(!data.results.some((r) => r.url.includes('datenschutz')), 'Datenschutz-PDF ist keine Anleitung');
  check(/Testburg/.test(tavilyCalls[0].query) && /104000/.test(tavilyCalls[0].query), 'Suchanfrage enthält Nummer und Namen');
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

  console.log('3b. Passt der Treffer?');
  check(hasNumber('manuals/109/109578_Geschenkeschlitten.pdf', '109578'), 'Nummer im Dateinamen');
  check(!hasNumber('Artikel 1095781', '109578') && !hasNumber('21095789', '109578'), 'Nummer nicht als Teil einer längeren Zahl');
  check(hasNumber('LEGO 60337 Personenzug', '60337-1'), 'LEGO-Variante „-1“ wird ignoriert');
  check(nameWords('The Grinch: Geschenkeschlitten', 'BlueBrixx').join() === 'grinch,geschenkeschlitten', 'kennzeichnende Namenswörter');
  check(nameMatches('Grinch Geschenkeschlitten Anleitung', ['grinch', 'geschenkeschlitten']) && !nameMatches('Grinch Diorama', ['grinch', 'geschenkeschlitten']), 'Name passt nur mit beiden Wörtern');
  check(nameMatches('Straßenbahn Bauanleitung', nameWords('Strassenbahn')), 'ß und ss gleich behandelt');
  check(rank([{ url: 'https://x.de/a.pdf', title: 'Anleitung 104367' }], '104000', '').length === 0, 'fremde Setnummer wird aussortiert');

  console.log('3c. Produktseite des Herstellers (BlueBrixx)');
  tavilyCalls = [];
  pageCalls = [];
  const g = await call({ action: 'search', brand: 'BlueBrixx', setNumber: '109578', name: 'Grinch Schlitten', domain: 'bluebrixx.com' });
  const gd = (await g.json()) as { results: { url: string; pdf: boolean; official: boolean; direct?: boolean; match: string; title: string }[] };
  check(g.status === 200 && gd.results.length === 1, 'genau eine Anleitung gefunden');
  check(gd.results[0]?.url === 'http://www.bluebrixx.com/data/files/manuals/109/109578_Geschenkeschlitten.pdf' && gd.results[0].direct && gd.results[0].match === 'nummer', 'PDF direkt von der Produktseite');
  check(/Geschenkeschlitten/.test(gd.results[0]?.title ?? ''), 'Titel mit Produktnamen');
  check(tavilyCalls.length === 0, 'kein Suchkontingent verbraucht');
  check(pageCalls[0] === 'https://www.bluebrixx.com/de/search?search=109578', 'Shop-Suche mit der Setnummer');
  tavilyCalls = [];
  const gi = (await (await call({ action: 'info', brand: 'BlueBrixx', setNumber: '109578', domain: 'bluebrixx.com' })).json()) as { candidates: { name: string; pieces?: number; image?: string; match: boolean }[] };
  check(gi.candidates[0]?.name === 'The Grinch: Geschenkeschlitten' && gi.candidates[0].pieces === 361 && gi.candidates[0].match, 'Set-Daten von der Produktseite (Name, 361 Teile)');
  check(gi.candidates[0]?.image === 'https://www.bluebrixx.com/media/5a/07/grinch.webp?ts=1', 'Produktbild von der Produktseite');
  check(tavilyCalls.length === 0, 'Set-Daten ohne Suchkontingent');
  const two = (await (await call({ action: 'search', brand: 'BlueBrixx', setNumber: '109169', domain: 'bluebrixx.com' })).json()) as typeof gd;
  check(two.results.length === 2 && two.results.every((r) => r.direct && r.url.includes('/109169_Grinch_')), 'Trefferliste: dem Link zur Produktseite gefolgt, zwei Hefte');
  check(/109169_Grinch_1\.pdf$/.test(two.results[0]?.title ?? '') && /The Grinch: The Grinch/.test(two.results[0]?.title ?? ''), 'mehrere Hefte unterscheidbar benannt');
  const page = parseProductPage(GRINCH_PAGE, new URL('https://www.bluebrixx.com/de/prod/109578/x/'), '109578');
  check(page.pdfs.length === 1, 'AGB, fremdes Set und Skript-Text werden ignoriert');
  for (const [nr, what] of [
    ['555555', 'Suchergebnisseite statt Produktseite'],
    ['666666', 'Weiterleitung auf interne Adresse'],
    ['777777', 'Shop sperrt den Zugriff'],
  ]) {
    tavilyCalls = [];
    const r = await call({ action: 'search', brand: 'BlueBrixx', setNumber: nr, domain: 'bluebrixx.com' });
    check(r.status === 200 && tavilyCalls.length === 2, `${what}: weiter mit der Websuche`);
  }

  console.log('3d. Weitere Hersteller direkt (KiddiCraft, Pantasy, Lumibricks)');
  type R = { url: string; pdf: boolean; official: boolean; direct?: boolean; match: string; title: string; domain: string; hint?: string };
  type I = { candidates: { name: string; pieces?: number; image?: string; url: string; match: boolean; official: boolean }[] };
  const search = async (brand: string, setNumber: string, domain: string, name = '') =>
    (await (await call({ action: 'search', brand, setNumber, name, domain })).json()) as { results: R[] };
  const infoOf = async (brand: string, setNumber: string, domain: string) => (await (await call({ action: 'info', brand, setNumber, domain })).json()) as I;
  check(tidyName('VIP | Pantasy Telescope 85054', 'Pantasy', '85054', ['pantasy']) === 'Telescope', 'Name ohne „VIP |“, Marke und Nummer');
  check(tidyName('Kiddicraft KC1206 Feuerwehrstation', 'Kiddicraft', '1206') === 'Feuerwehrstation', 'Name ohne Artikelkürzel „KC1206“');
  check(tidyName('The Grinch: Geschenkeschlitten', 'BlueBrixx', '109578', ['bluebrixx']) === 'The Grinch: Geschenkeschlitten', 'normaler Name bleibt unverändert');

  tavilyCalls = [];
  const kc = await infoOf('Kiddicraft', '1206', 'kiddicraft.store');
  check(kc.candidates.length === 1 && kc.candidates[0].name === 'Feuerwehrstation' && kc.candidates[0].pieces === 958, 'KiddiCraft: Name und 958 Teile aus dem Shop');
  check(kc.candidates[0]?.url.startsWith('https://kiddicraft.store/Kiddicraft-KC1206-') && kc.candidates[0].image?.endsWith('kc1206.jpg'), 'KiddiCraft: richtige Produktseite (nicht KC12061), Bild');
  check(tavilyCalls.length === 0, 'KiddiCraft: Set-Daten ohne Suchkontingent');
  check((await infoOf('Kiddicraft', 'KC1206', 'kiddicraft.store')).candidates[0]?.name === 'Feuerwehrstation', 'KiddiCraft: Nummer mit „KC“ geht auch');
  tavilyCalls = [];
  await search('Kiddicraft', '1206', 'kiddicraft.store', 'Feuerwehrstation');
  check(tavilyCalls.length === 2, 'KiddiCraft ohne Anleitung im Shop: weiter mit der Websuche');

  tavilyCalls = [];
  brandCalls = [];
  const pt = await infoOf('Pantasy', '85054', 'pantasy.com');
  check(pt.candidates[0]?.name === 'Telescope' && pt.candidates[0].pieces === 1077 && pt.candidates[0].official, 'Pantasy: Name und 1.077 Teile aus der Produktliste');
  check(pt.candidates[0]?.url === 'https://pantasy.com/products/vip-pantasy-telescope-85054' && pt.candidates[0].image === 'https://cdn.shopify.com/s/files/telescope.jpg', 'Pantasy: Produktseite und Bild');
  const pop = await infoOf('Pantasy', '85046', 'pantasy.com');
  check(pop.candidates[0]?.name === 'Popcorn Machine' && pop.candidates[0].pieces === 1234, 'Pantasy: Einzelset statt Bundle');
  check(pop.candidates[0]?.image === 'https://cdn.shopify.com/s/files/popcorn.jpg', 'Pantasy: Bildadresse ohne Protokoll ergänzt');
  check(brandCalls.filter((u) => u.includes('products.json')).length === 1, 'Produktliste nur einmal geladen (Kurzzeit-Speicher)');
  const pm = await search('Pantasy', '85046', 'pantasy.com', 'Popcorn Machine');
  check(pm.results.length === 1 && pm.results[0].url === 'https://drive.google.com/drive/folders/1TjG3FRJlXOXpcBU9KNZnOwleA1ggTta6', 'Pantasy: Anleitungsordner aus der offiziellen Liste (nicht 850461)');
  check(!pm.results[0]?.pdf && pm.results[0]?.direct && pm.results[0].official && /Ordner/.test(pm.results[0].hint ?? ''), 'Google Drive nur zum Öffnen, mit Hinweis');
  check(pm.results[0]?.title === 'Bauanleitung – Popcorn Machine', 'Pantasy: Titel ohne Nummer');
  const astro = await search('Pantasy', '99128', 'pantasy.com');
  check(astro.results.length === 1 && astro.results[0].url === 'https://drive.google.com/file/d/1cVs7TcnBnvD5mfFVtrUn7sDdhWyL5Epv/view' && /Astro Boy Pilot$/.test(astro.results[0].title), 'Pantasy: Datei-Link vereinheitlicht, fremde Domain ignoriert');
  check(tavilyCalls.length === 0, 'Pantasy: kein Suchkontingent verbraucht');
  check(parseDriveIndex('<a href="https://drive.google.com/uc?export=download&id=abc">1234 - x</a>').length === 0, 'ungültige Drive-ID ignoriert');

  tavilyCalls = [];
  brandCalls = [];
  const ed = await search('Lumibricks', '15021', 'lumibricks.com', 'Edinburgh Corner');
  check(ed.results.length === 2 && ed.results.every((r) => r.pdf && r.direct && r.domain === 'manuals.lumibricks.com'), 'Lumibricks: zwei echte PDFs aus der offiziellen Liste');
  check(/\(1\/3\)$/.test(ed.results[0]?.title ?? '') && ed.results[0].url === 'https://manuals.lumibricks.com/Lumibricks_Edinburgh_Corner_15021_Book_1.pdf', 'Lumibricks: Hefte in richtiger Reihenfolge');
  check(!ed.results.some((r) => r.url.includes('evil.example')), 'Lumibricks: PDFs fremder Server ignoriert');
  await search('Lumibricks', '15021', 'lumibricks.com');
  check(brandCalls.filter((u) => u === 'https://manuals.lumibricks.com/').length === 1, 'Anleitungsliste nur einmal geladen');
  const jack = await search('Funwhole', 'F9002', 'funwhole.com');
  check(jack.results.length === 1 && jack.results[0].url === 'https://drive.google.com/file/d/128ZORbSOvi00u6vrlgbmo-t_4KccltlC/view' && !jack.results[0].pdf, 'Funwhole/Lumibricks: ältere Anleitung über Google Drive, doppelte Links zusammengefasst');
  check(jack.results[0]?.title === 'Bauanleitung – Jack And The Beanstalk', 'Funwhole: Titel ohne Nummer und Marke');
  const hen = await infoOf('Lumibricks', '16004', 'lumibricks.com');
  check(hen.candidates[0]?.name === 'The Hen House' && hen.candidates[0].pieces === 1234, 'Lumibricks: neue Nummer über die Anleitungsliste der alten zugeordnet (1234PCS)');
  const spin = await infoOf('Lumibricks', '23008', 'lumibricks.com');
  check(spin.candidates[0]?.name === "Luv's Spinner" && spin.candidates[0].pieces === 812, 'Lumibricks: Teilezahl von der Produktseite, wenn sie in der Liste fehlt');
  check((await infoOf('Funwhole', 'F9034', 'funwhole.com')).candidates[0]?.url === 'https://www.lumibricks.com/products/the-hen-house', 'Funwhole-Nummer findet das Lumibricks-Produkt');
  check(tavilyCalls.length === 0, 'Lumibricks: kein Suchkontingent verbraucht');
  tavilyCalls = [];
  await search('Lumibricks', '99999', 'lumibricks.com', 'Unbekannt');
  check(tavilyCalls.length === 2, 'unbekannte Nummer: weiter mit der Websuche');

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
  check(parsePieces('Gute Qualität der Bausteine 100% kompatibel - 958 Teile') === 958, '„Bausteine 100% kompatibel“ ist keine Teilezahl');
  check(parsePieces('PACKAGE LIST: 3178 building blocks 15 brick bags') === 3178 && parsePieces('a 3,178-piece set') === 3178, 'englische Angaben (building blocks, -piece)');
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
  check(rank([{ url: 'https://a.de/104000.PDF', title: 'x' }], '104000', '')[0]?.pdf, 'PDF-Endung unabhängig von Groß-/Kleinschreibung');

  console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
