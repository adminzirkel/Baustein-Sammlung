// Test der Server-Funktion „anleitung-suchen“ mit simulierten Antworten (kein Netz nötig).
// Ausführen: npm run test:finder
declare const process: { exit(code: number): never };
import {
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  brandIn,
  cleanName,
  createHandler,
  hasNumber,
  imageCandidates,
  nameMatches,
  nameWords,
  normalizeGtin,
  parseBrickset,
  parseDriveIndex,
  parsePieces,
  parseProductPage,
  rank,
  safeUrl,
  sniffImage,
  tidyName,
  webEanHits,
} from '../supabase/functions/anleitung-suchen/handler';
import { expandUpcE, matchManufacturer, normalizeGtin as clientGtin } from '../src/lib/barcode';
import { MANUFACTURERS } from '../src/data/manufacturers';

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
let brickCalls: string[] = [];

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

// Strichcodes: Brickset (LEGO-Datenbank), BlueBrixx-Trefferliste, Websuche
const BRICKSET_HIT = `<section class="setlist"><article class='set'><a href="https://images.brickset.com/sets/large/60337-1.jpg?202204250916" class="highslide plain mainimg"><img src="https://images.brickset.com/sets/small/60337-1.jpg?202204250916" title="60337-1: Express Passenger Train" alt="<h1>Express Passenger Train</h1>" /></a>
<div class='meta'><h1><a href="/sets/60337-1/Express-Passenger-Train"><span>60337: </span> Express Passenger Train</a></h1><div class='tags'><a href='/sets/60337-1/Express-Passenger-Train'>60337-1</a> <a href='/sets/theme-City'>City</a> <a class='subtheme' href='/sets/subtheme-Trains'>Trains</a> <a class='year' href='/sets/theme-City/year-2022'>2022</a> </div>
<div class='col'><dl><dt>Pieces</dt><dd><a class='plain' href='/inventories/60337-1'>764</a></dd><dt>Minifigs</dt><dd>6</dd></dl></div></div></article></section>`;
const BRICKSET_DUPLO = `<article class='set'><div class='meta'><h1><a href="/sets/10986-1/Family-House-on-Wheels"><span>10986: </span> Family House on Wheels</a></h1><div class='tags'><a href='/sets/theme-Duplo'>Duplo</a> <a class='year' href='/sets/theme-Duplo/year-2022'>2022</a></div><dl><dt>Pieces</dt><dd><a class='plain' href='/inventories/10986-1'>31</a></dd></dl></div></article>`;
const BRICKSET_NONE = '<h1>Sets</h1><p>No sets found</p>';
const BB_EAN_RESULTS = `<h1>Suchergebnisse für „4060904025598“</h1><div class="product"><a href="https://www.bluebrixx.com/de/prod/109579/adventskalender-the-grinch/"><img src="/img/109579.jpg"></a>
<a href="https://www.bluebrixx.com/de/prod/109579/adventskalender-the-grinch/">Adventskalender The Grinch</a></div><a href="https://www.bluebrixx.com/de/neuheiten/">Neuheiten</a>`;
const BB_EAN_PAGE = `<html><head><meta property="og:image" content="https://www.bluebrixx.com/img/items/109/109579/300/109579_1.jpg"></head><body><h1>Adventskalender The Grinch</h1><span>Teileanzahl</span> <span>1.120</span><p>Teileanzahl: 1.120</p></body></html>`;
const WEB_EAN = [
  { title: 'COBI 2414 Leopard 1 Panzer – 1.024 Teile | Klemmshop', url: 'https://www.klemmshop.example/cobi-2414-leopard', content: 'EAN 5902251024703 · ab 9 Jahren · 2023', score: 0.7, images: ['https://www.klemmshop.example/img/2414.jpg'] },
  { title: 'Leopard 1 (2414) von COBI', url: 'https://spielwaren.example/p/77881234', content: 'GTIN: 5902251024703, 1.024 Teile', score: 0.6 },
  { title: 'COBI 9999 Anderer Panzer', url: 'https://www.klemmshop.example/cobi-9999', content: 'EAN 5902251099999', score: 0.9 },
  { title: 'Neuheiten 2023 bei COBI', url: 'https://news.example/2023', content: 'Mit dabei: 5902251024703', score: 0.5 },
];

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const IMAGE_SEARCH = {
  results: [
    {
      title: 'BRYX Olympiastadion Berlin 230101 – Klemmbausteine',
      url: 'https://bryxtoys.com/produkt/olympiastadion-berlin-230101/',
      images: [{ url: 'https://bryxtoys.com/wp-content/uploads/230101-front.jpg', description: 'Stadion von vorn' }, { url: 'https://bryxtoys.com/wp-content/uploads/logo.svg' }],
    },
    { title: 'Olympiastadion bei Amazon', url: 'https://www.amazon.de/dp/B0H26VWNDW', images: ['https://m.media-amazon.com/images/I/stadion.jpg'] },
    { title: 'Blog über Stadien', url: 'https://blog.example.org/stadien', images: ['http://blog.example.org/unsicher.jpg', 'https://blog.example.org/stadion.webp'] },
  ],
  images: [
    { url: 'https://cdn.example.net/230101-box.jpg', description: 'BRYX 230101 Karton' },
    { url: 'https://bryxtoys.com/wp-content/uploads/230101-front.jpg', description: 'doppelt' },
    { url: 'https://cdn.example.net/payment-icons.png', description: '' },
  ],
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
    if (body.include_image_descriptions) return Response.json(IMAGE_SEARCH);
    if (body.include_raw_content === 'text' && body.query.startsWith('"')) {
      // Strichcode-Suche
      return Response.json({ results: body.query === '"5902251024703"' ? WEB_EAN : [] });
    }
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
  if (url === 'https://www.bluebrixx.com/de/search?search=4060904025598') return html(BB_EAN_RESULTS);
  if (url === 'https://www.bluebrixx.com/de/prod/109579/adventskalender-the-grinch/') return html(BB_EAN_PAGE);
  if (url === 'https://www.bluebrixx.com/de/search?search=4006381333931')
    return html('<a href="/de/prod/101010/eins/">Eins</a><a href="/de/prod/202020/zwei/">Zwei</a>');
  if (url.startsWith('https://brickset.com/')) brickCalls.push(url);
  if (url === 'https://brickset.com/sets?query=5702017162126') return html(BRICKSET_HIT);
  if (url === 'https://brickset.com/sets?query=673419350129') return html(BRICKSET_DUPLO);
  if (url.startsWith('https://brickset.com/sets?query=')) return html(BRICKSET_NONE);
  if (url === 'https://kiddicraft.store/?qs=4260710612856') return new Response(null, { status: 307, headers: { Location: '/Kiddicraft-KC1206-Feuerwehrstation' } });
  if (url === 'https://kiddicraft.store/Kiddicraft-KC1206-Feuerwehrstation') return html(KC_PAGE);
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
  // Bild-Server
  if (url === 'https://img.example.org/set.jpg') return new Response(JPEG, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(JPEG.length) } });
  if (url === 'https://img.example.org/weiter') return new Response(null, { status: 301, headers: { Location: '/set.png' } });
  if (url === 'https://img.example.org/set.png') return new Response(PNG, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } });
  if (url === 'https://img.example.org/seite.html') return html('<html>kein Bild</html>');
  if (url === 'https://img.example.org/falsch.jpg') return new Response('<html>doch kein Bild</html>', { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
  if (url === 'https://img.example.org/riesig.jpg') return new Response(JPEG, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(MAX_IMAGE_BYTES + 1) } });
  if (url === 'https://img.example.org/gesperrt.jpg') return new Response('nein', { status: 403 });
  if (url === 'https://img.example.org/intern') return new Response(null, { status: 302, headers: { Location: 'http://192.168.0.1/bild.jpg' } });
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

  console.log('3e. Strichcode (EAN)');
  type E = { ean?: string; hits: { brand: string; setNumber: string; name?: string; pieces?: number; year?: number; theme?: string; image?: string; url: string; source: string }[]; brandGuess?: string; error?: string };
  const byEan = async (ean: string) => {
    const r = await call({ action: 'ean', ean });
    return { status: r.status, data: (await r.json()) as E };
  };
  check(normalizeGtin('5702017162126') === '5702017162126', 'EAN-13 mit richtiger Prüfziffer');
  check(normalizeGtin('5702017162127') === null && normalizeGtin('12345') === null && normalizeGtin('0000000000000') === null, 'falsche Prüfziffer, zu kurz, nur Nullen abgelehnt');
  check(normalizeGtin('673419350129') === '0673419350129' && normalizeGtin('05702017162126') === '5702017162126', 'UPC-A und GTIN-14 werden zu EAN-13');
  check(normalizeGtin('96385074') === '96385074' && normalizeGtin('5702 0171 6212 6') === '5702017162126', 'EAN-8 und Leerzeichen');
  for (const code of ['5702017162126', '673419350129', '05702017162126', '96385074', '5702017162127', '12345']) {
    check(clientGtin(code) === normalizeGtin(code), `App und Server prüfen „${code}“ gleich`);
  }
  check(expandUpcE('04252614') === '042100005264' && clientGtin('04252614', 'upc_e') === '0042100005264', 'UPC-E wird ausgeschrieben');
  const mid = (b: string) => matchManufacturer(MANUFACTURERS, b)?.id;
  check(mid('LEGO') === 'lego' && mid('LEGO Duplo') === 'duplo' && mid('LEGO Technic') === 'lego', 'Marke → LEGO / Duplo');
  check(mid('Kiddy Craft') === 'kiddicraft' && mid('COBI') === 'cobi' && mid('Keeppley / Qman') === 'keeppley' && mid('BlueBrixx') === 'bluebrixx', 'Marke → Hersteller aus dem Katalog');
  check(mid('Unbekannt GmbH') === undefined && mid('') === undefined, 'unbekannte Marke bleibt offen');
  check(mid('BRYX') === 'bryx' && mid('Sembo Block') === 'sembo' && mid('Q-Bricks') === 'qbricks' && mid('Hubelino') === 'hubelino' && mid('Panlos') === 'panlos', 'neue Marken → Hersteller aus dem Katalog');
  const bs = parseBrickset(BRICKSET_HIT, new URL('https://brickset.com/sets?query=5702017162126'));
  check(bs.length === 1 && bs[0].setNumber === '60337' && bs[0].name === 'Express Passenger Train' && bs[0].brand === 'LEGO', 'Brickset: Nummer ohne „-1“, Name ohne Nummer, Marke');
  check(bs[0]?.theme === 'City' && bs[0].year === 2022 && bs[0].pieces === 764 && bs[0].image?.includes('/sets/large/60337-1.jpg'), 'Brickset: Thema, Jahr, Teile, großes Bild');
  check(parseBrickset(BRICKSET_NONE, new URL('https://brickset.com/')).length === 0, 'Brickset: keine Treffer');
  check(brandIn('LEGO DUPLO Familienhaus') === 'LEGO Duplo' && brandIn('Kiddy Craft Station') === 'Kiddicraft' && brandIn('Cobi Panzer') === 'COBI' && brandIn('Kaffeemaschine') === '', 'Marken im Text erkannt');
  check(brandIn('BRYX Olympiastadion Berlin 230101') === 'BRYX' && brandIn('myBrickZ Bahnhof') === 'BRYX' && brandIn('Hubelino Kugelbahn') === 'Hubelino' && brandIn('Sembo Block Street View') === 'Sembo' && brandIn('Q-Bricks Unicolor') === 'Q-Bricks' && brandIn('Mork Modular') === 'Mork', 'neue Marken im Text erkannt');

  brickCalls = [];
  pageCalls = [];
  brandCalls = [];
  tavilyCalls = [];
  let e = await byEan('5702017162126');
  check(e.status === 200 && e.data.hits.length === 1 && e.data.hits[0].setNumber === '60337' && e.data.hits[0].source === 'datenbank', 'LEGO-Strichcode: Set 60337 aus Brickset');
  check(pageCalls.length === 0 && brandCalls.length === 0 && tavilyCalls.length === 0, 'LEGO-Strichcode: keine Shop-Abfragen, kein Suchkontingent');
  e = await byEan('673419350129');
  check(e.data.hits[0]?.brand === 'LEGO Duplo' && e.data.hits[0].setNumber === '10986' && brickCalls.includes('https://brickset.com/sets?query=673419350129'), 'UPC aus den USA: 12-stellig bei Brickset, Duplo erkannt');

  brickCalls = [];
  tavilyCalls = [];
  e = await byEan('4060904025598');
  const bb = e.data.hits[0];
  check(e.data.hits.length === 1 && bb?.brand === 'BlueBrixx' && bb.setNumber === '109579' && bb.source === 'shop', 'BlueBrixx-Strichcode: Set 109579 aus der Shop-Suche');
  check(bb?.name === 'Adventskalender The Grinch' && bb.pieces === 1120 && !!bb.image, 'BlueBrixx: Name, Teile, Bild von der Produktseite');
  check(brickCalls.length === 1 && tavilyCalls.length === 0, 'auch Brickset gefragt, aber kein Suchkontingent');
  e = await byEan('4260710612856');
  check(e.data.hits.length === 1 && e.data.hits[0].brand === 'Kiddicraft' && e.data.hits[0].setNumber === 'KC1206' && e.data.hits[0].name === 'Feuerwehrstation' && e.data.hits[0].pieces === 958, 'Kiddicraft-Strichcode: Weiterleitung zu KC1206');

  tavilyCalls = [];
  e = await byEan('4006381333931');
  check(e.status === 200 && e.data.hits.length === 0 && tavilyCalls.length === 1 && tavilyCalls[0].query === '"4006381333931"', 'mehrdeutige Shop-Liste zählt nicht, dann Websuche nach genau der Nummer');
  e = await byEan('5902251024703');
  const w = e.data.hits;
  check(w[0]?.setNumber === '2414' && w[0].brand === 'COBI' && w[0].source === 'web', 'Websuche: Nummer 2414 und Marke COBI aus den Titeln');
  check(w[0]?.name === 'Leopard 1 Panzer – 1.024 Teile' || w[0]?.name === 'Leopard 1 Panzer', 'Websuche: Name ohne Marke und Nummer');
  check(!w.some((h) => h.setNumber === '9999'), 'Treffer ohne genau diesen Strichcode ignoriert');
  check(!w.some((h) => h.setNumber === '2023'), 'Jahreszahl ist keine Setnummer');
  check(w[0]?.pieces === 1024 && w[0].image === 'https://www.klemmshop.example/img/2414.jpg', 'Websuche: Teile und Bild');
  check(webEanHits(WEB_EAN, '1234567890128', false).length === 0, 'ohne den Code im Text: keine Kandidaten');
  e = await byEan('5702017162118');
  check(e.status === 400, 'falsche Prüfziffer: verständlicher Fehler');
  const noKeyEan = await createHandler(env({ SUPABASE_URL: 'https://proj.supabase.co' }), fakeFetch)(
    new Request('https://x', { method: 'POST', headers: { Authorization: `Bearer ${GOOD}` }, body: JSON.stringify({ action: 'ean', ean: '5702014606920' }) }),
  );
  const nk = (await noKeyEan.json()) as E;
  check(noKeyEan.status === 200 && nk.hits.length === 0 && nk.brandGuess === 'LEGO', 'unbekannter LEGO-Code ohne Websuche: Hinweis „LEGO“');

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

  console.log('4a. Bildsuche und Bild abrufen');
  {
    const hits = imageCandidates(IMAGE_SEARCH, '230101', 'bryxtoys.com');
    check(hits[0]?.url === 'https://bryxtoys.com/wp-content/uploads/230101-front.jpg' && hits[0].official && hits[0].match, 'Bild vom Hersteller mit Setnummer zuerst');
    check(hits[0]?.page === 'https://bryxtoys.com/produkt/olympiastadion-berlin-230101/' && hits[0].title?.startsWith('BRYX Olympiastadion'), 'Seite und Titel zum Bild');
    check(hits.length === 4 && !hits.some((h) => /logo|payment|^http:/.test(h.url)), 'keine Logos, Zahlungssymbole oder unsicheren Adressen');
    check(hits.filter((h) => h.url.endsWith('230101-front.jpg')).length === 1, 'doppelte Bilder nur einmal');
    check(hits[1]?.url === 'https://cdn.example.net/230101-box.jpg' && hits[hits.length - 1].domain === 'amazon.de', 'passende Setnummer vor Marktplatz');
    tavilyCalls = [];
    const r = await call({ action: 'bilder', brand: 'BRYX', setNumber: '230101', name: 'Olympiastadion Berlin', domain: 'bryxtoys.com' });
    const d = (await r.json()) as { images?: { url: string }[] };
    check(r.status === 200 && d.images?.length === 4, 'Bildsuche über den Server');
    check(tavilyCalls.length === 1 && tavilyCalls[0].query === 'BRYX 230101 Olympiastadion Berlin' && tavilyCalls[0].include_images === true, 'eine Suche mit Marke, Nummer und Name');
    const own = await call({ action: 'bilder', query: 'Burg mit Drachen' });
    check(own.status === 200 && tavilyCalls[1]?.query === 'Burg mit Drachen', 'eigener Suchbegriff');
    check((await call({ action: 'bilder' })).status === 400, 'ohne Suchbegriff abgelehnt');

    const img = await call({ action: 'bild', url: 'https://img.example.org/set.jpg' });
    const bytes = new Uint8Array(await img.arrayBuffer());
    check(img.status === 200 && img.headers.get('Content-Type') === 'image/jpeg' && bytes.length === JPEG.length && bytes[0] === 0xff, 'Bild geladen');
    const png = await call({ action: 'bild', url: 'https://img.example.org/weiter' });
    check(png.status === 200 && png.headers.get('Content-Type') === 'image/png', 'nach Weiterleitung, Dateiart aus den Bytes');
    const page = await call({ action: 'bild', url: 'https://img.example.org/seite.html' });
    check(page.status === 422 && ((await page.json()) as { notImage?: boolean }).notImage === true, 'Webseite statt Bild erkannt');
    check((await call({ action: 'bild', url: 'https://img.example.org/falsch.jpg' })).status === 422, 'falsche Angabe „image/jpeg“ wird an den Bytes erkannt');
    check((await call({ action: 'bild', url: 'https://img.example.org/riesig.jpg' })).status === 413, 'zu großes Bild abgelehnt');
    const locked = await call({ action: 'bild', url: 'https://img.example.org/gesperrt.jpg' });
    check(locked.status === 422 && ((await locked.json()) as { blocked?: boolean }).blocked === true, 'Sperre der Seite wird respektiert');
    check((await call({ action: 'bild', url: 'https://img.example.org/intern' })).status === 400, 'Weiterleitung ins Heimnetz blockiert');
    check((await call({ action: 'bild', url: 'http://localhost/bild.jpg' })).status === 400, 'lokale Adresse blockiert');
    check(sniffImage(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')) === 'image/webp' && sniffImage(new TextEncoder().encode('GIF89a')) === 'image/gif' && sniffImage(new Uint8Array([1, 2, 3])) === null, 'Dateiarten an den ersten Bytes');
  }

  console.log('4b. Set-Info');
  check(parsePieces('Teileanzahl: 2.345') === 2345, 'Teilezahl „Teileanzahl: 2.345“');
  check(parsePieces('Ein Set mit 812 Teilen') === 812 && parsePieces('812 Teile, ab 14') === 812 && parsePieces('300 Teilchen') === undefined, 'Teilezahl „812 Teile(n)“');
  check(parsePieces('Klemmbausteine 60337, 764 pcs', '60337') === 764, 'Setnummer wird nicht als Teilezahl genommen');
  check(parsePieces('Gute Qualität der Bausteine 100% kompatibel - 958 Teile') === 958, '„Bausteine 100% kompatibel“ ist keine Teilezahl');
  check(parsePieces('PACKAGE LIST: 3178 building blocks 15 brick bags') === 3178 && parsePieces('a 3,178-piece set') === 3178, 'englische Angaben (building blocks, -piece)');
  check(parsePieces('1.234 Stück') === 1234 && parsePieces('Preis 19.99 €') === undefined, 'Stück erkannt, Preise ignoriert');
  check(cleanName('BlueBrixx 104000 - Burg Blaustein | BlueBrixx', 'BlueBrixx', '104000', 'bluebrixx.com') === 'Burg Blaustein', 'Name ohne Marke, Nummer, Shop');
  check(cleanName('Segelschiff (999999) – Klemmshop', 'Pantasy', '999999', 'klemmshop.example') === 'Segelschiff', 'Name ohne Klammer-Nummer');
  check(cleanName('Buy The Grinch: Present Sleigh online | BlueBrixx', 'BlueBrixx', '109578', 'bluebrixx.com') === 'The Grinch: Present Sleigh', 'englischer Shop-Titel ohne „Buy … online“');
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


  console.log('6. Kontingent für die Websuche');
  {
    let quotaReply: { status: number; body?: object } = { status: 404 };
    const rpcCalls: string[] = [];
    const qFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : (input as Request).url;
      if (url === 'https://proj.supabase.co/rest/v1/rpc/use_quota') {
        rpcCalls.push(new Headers(init?.headers).get('Authorization') ?? '');
        return quotaReply.body ? Response.json(quotaReply.body, { status: quotaReply.status }) : new Response('{}', { status: quotaReply.status });
      }
      return fakeFetch(input, init);
    };
    const qh = createHandler(ENV, qFetch);
    const qcall = (body: object) =>
      qh(new Request('https://x/f', { method: 'POST', headers: { Authorization: `Bearer ${GOOD}`, Origin: 'https://adminzirkel.github.io', apikey: 'pub' }, body: JSON.stringify(body) }));
    const searchBody = { action: 'search', brand: 'BlueBrixx', setNumber: '104000', name: 'Testburg', domain: 'bluebrixx.com' };

    quotaReply = { status: 200, body: { ok: true, plus: false, limit: 5, used: 3 } };
    tavilyCalls = [];
    rpcCalls.length = 0;
    check((await qcall(searchBody)).status === 200 && tavilyCalls.length === 2 && rpcCalls.length === 1, 'eine Suche zählt einmal, auch bei zwei Abfragen');
    check(rpcCalls[0] === `Bearer ${GOOD}`, 'gezählt wird mit dem Token des Nutzers');

    quotaReply = { status: 200, body: { ok: false, plus: false, limit: 5, used: 5 } };
    tavilyCalls = [];
    const over = await qcall(searchBody);
    const overData = (await over.json()) as { error?: string; quota?: { limit: number } };
    check(over.status === 429 && tavilyCalls.length === 0, 'aufgebraucht: kein Aufruf beim Suchdienst');
    check(/5 kostenlosen Websuchen/.test(overData.error ?? '') && overData.quota?.limit === 5, 'verständliche Meldung mit Kontingent');
    const overInfo = await qcall({ action: 'info', brand: 'Pantasy', setNumber: '999999', domain: 'bluebrixx.com' });
    check(overInfo.status === 429, 'Set-Daten aus dem Netz ebenfalls gesperrt');
    tavilyCalls = [];
    const overEan = (await (await qcall({ action: 'ean', ean: '5902251024703' })).json()) as { hits: unknown[]; note?: string };
    check(overEan.hits.length === 0 && /aufgebraucht/.test(overEan.note ?? '') && tavilyCalls.length === 0, 'Strichcode: Hinweis statt Websuche');

    rpcCalls.length = 0;
    await qcall({ action: 'fetch', url: 'https://files.example.org/real.pdf' });
    check(rpcCalls.length === 0, 'PDF-Abruf zählt nicht');

    quotaReply = { status: 200, body: { ok: false, plus: true, limit: 60, used: 60 } };
    check(/alle 60 Websuchen/.test(((await (await qcall(searchBody)).json()) as { error: string }).error), 'mit Plus: Hinweis auf den nächsten Monat');

    quotaReply = { status: 500 };
    check((await qcall(searchBody)).status === 503, 'Kontingent nicht prüfbar: keine Suche');
    quotaReply = { status: 404 };
    tavilyCalls = [];
    check((await qcall(searchBody)).status === 200 && tavilyCalls.length === 2, 'noch nicht eingerichtet: Suche läuft wie bisher');

    const oh = createHandler(env({ SUPABASE_URL: 'https://proj.supabase.co', APP_ORIGINS: 'https://noppibricks.com/, http://unsicher.example' }), fakeFetch);
    const pre2 = (o: string) => oh(new Request('https://x/f', { method: 'OPTIONS', headers: { Origin: o } }));
    check((await pre2('https://noppibricks.com')).headers.get('Access-Control-Allow-Origin') === 'https://noppibricks.com', 'eigene Domain über APP_ORIGINS erlaubt');
    check(!(await pre2('http://unsicher.example')).headers.get('Access-Control-Allow-Origin'), 'unverschlüsselte Adresse wird ignoriert');
    check((await pre2('https://adminzirkel.github.io')).headers.get('Access-Control-Allow-Origin') === 'https://adminzirkel.github.io', 'alte Adresse bleibt erlaubt');
  }

  console.log('7. Plus über Google Play');
  {
    const pair = (await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;
    const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
    let bin = '';
    for (const b of der) bin += String.fromCharCode(b);
    const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(bin).replace(/.{64}/g, '$&\n')}\n-----END PRIVATE KEY-----\n`;
    const PKG = 'de.bausteinsammlung.app';
    const day = 24 * 3600_000;
    const SUBS: Record<string, object> = {
      'kauf-aktiv-12345': { subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING', lineItems: [{ productId: 'plus_monat', expiryTime: new Date(Date.now() + 30 * day).toISOString() }] },
      'kauf-gekuendigt-1': { subscriptionState: 'SUBSCRIPTION_STATE_CANCELED', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED', lineItems: [{ productId: 'plus_jahr', expiryTime: new Date(Date.now() + 5 * day).toISOString() }] },
      'kauf-abgelaufen-1': { subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED', lineItems: [{ productId: 'plus_monat', expiryTime: new Date(Date.now() - day).toISOString() }] },
      'kauf-fremd-12345': { subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', lineItems: [{ productId: 'muenzen', expiryTime: new Date(Date.now() + day).toISOString() }] },
      'kauf-anderer-1234': { subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING', lineItems: [{ productId: 'plus_monat', expiryTime: new Date(Date.now() + day).toISOString() }] },
    };
    const saved: Record<string, unknown>[] = [];
    const acks: string[] = [];
    let jwtOk = false;
    let googleAuth = true;
    const pFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : (input as Request).url;
      const h = new Headers(init?.headers);
      if (url === 'https://oauth2.googleapis.com/token') {
        const assertion = new URLSearchParams(String(init?.body)).get('assertion') ?? '';
        const [hd, cl, sg] = assertion.split('.');
        const sig = Uint8Array.from(atob(sg.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(sg.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
        const claims = JSON.parse(atob(cl.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(cl.length / 4) * 4, '=')));
        jwtOk =
          (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pair.publicKey, sig, new TextEncoder().encode(`${hd}.${cl}`))) &&
          claims.iss === 'play@projekt.iam.gserviceaccount.com' &&
          claims.scope === 'https://www.googleapis.com/auth/androidpublisher' &&
          claims.aud === 'https://oauth2.googleapis.com/token';
        return googleAuth ? Response.json({ access_token: 'ga-token' }) : new Response('{}', { status: 401 });
      }
      const sub = /\/applications\/([^/]+)\/purchases\/subscriptionsv2\/tokens\/([^/]+)$/.exec(url);
      if (sub) {
        if (h.get('Authorization') !== 'Bearer ga-token' || sub[1] !== PKG) return new Response('{}', { status: 403 });
        const d = SUBS[decodeURIComponent(sub[2])];
        return d ? Response.json(d) : new Response('{}', { status: 404 });
      }
      const ack = /\/purchases\/subscriptions\/([^/]+)\/tokens\/([^/]+):acknowledge$/.exec(url);
      if (ack && init?.method === 'POST') {
        acks.push(`${ack[1]}|${decodeURIComponent(ack[2])}`);
        return new Response('{}');
      }
      if (url === 'https://proj.supabase.co/rest/v1/rpc/set_play_plus') {
        if (h.get('apikey') !== 'service-key' || h.get('Authorization') !== 'Bearer service-key') return new Response('{}', { status: 401 });
        const args = JSON.parse(String(init?.body));
        saved.push(args);
        return Response.json(args.p_token === 'kauf-anderer-1234' ? 'anderes-konto' : 'ok');
      }
      if (url === 'https://proj.supabase.co/rest/v1/rpc/play_token_of') {
        const args = JSON.parse(String(init?.body));
        return Response.json(args.p_user === 'u1' ? [{ purchase_token: 'kauf-aktiv-12345', product: 'plus_monat' }] : []);
      }
      return fakeFetch(input, init);
    };
    const PLAY_ENV = {
      SUPABASE_URL: 'https://proj.supabase.co',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      PLAY_PACKAGE_NAME: PKG,
      GOOGLE_PLAY_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'play@projekt.iam.gserviceaccount.com', private_key: pem }),
    };
    const ph = createHandler(env(PLAY_ENV), pFetch);
    const pcall = async (body: object, token = GOOD, h = ph) => {
      const r = await h(new Request('https://x/f', { method: 'POST', headers: { Authorization: `Bearer ${token}`, apikey: 'pub' }, body: JSON.stringify(body) }));
      return { status: r.status, data: (await r.json()) as { plus?: boolean; until?: string | null; error?: string } };
    };

    let r = await pcall({ action: 'plus', purchaseToken: 'kauf-aktiv-12345' });
    check(r.status === 200 && r.data.plus === true && !!r.data.until, 'aktives Abo: Plus freigeschaltet');
    check(jwtOk, 'Anmeldung bei Google mit signiertem Dienstkonto-Token');
    check(saved[0]?.p_user === 'u1' && saved[0]?.p_product === 'plus_monat' && saved[0]?.p_expires === r.data.until, 'Kauf mit Laufzeit beim eigenen Konto gespeichert');
    check(acks.length === 1 && acks[0] === 'plus_monat|kauf-aktiv-12345', 'neuer Kauf bei Google bestätigt');

    r = await pcall({ action: 'plus', purchaseToken: 'kauf-gekuendigt-1' });
    check(r.data.plus === true && acks.length === 1, 'gekündigt: gilt bis zum Ende, keine zweite Bestätigung');
    r = await pcall({ action: 'plus', purchaseToken: 'kauf-abgelaufen-1' });
    check(r.data.plus === false && Date.parse(String(saved[saved.length - 1].p_expires)) < Date.now(), 'abgelaufen: kein Plus, Ende in der Vergangenheit');
    check((await pcall({ action: 'plus', purchaseToken: 'kauf-fremd-12345' })).status === 400, 'anderes Produkt abgelehnt');
    r = await pcall({ action: 'plus', purchaseToken: 'kauf-anderer-1234' });
    check(r.status === 409 && /anderen Online-Konto/.test(r.data.error ?? ''), 'Kauf eines anderen Kontos abgelehnt');
    check(!acks.some((a) => a.includes('kauf-anderer')), 'fremder Kauf wird nicht bestätigt');
    check((await pcall({ action: 'plus', purchaseToken: 'unbekannt-123456' })).status === 400, 'unbekannter Kauf abgelehnt');
    const before = saved.length;
    check((await pcall({ action: 'plus', purchaseToken: 'a"b<script>' })).status === 400 && saved.length === before, 'ungültige Kauf-Kennung ohne Rückfrage abgelehnt');
    r = await pcall({ action: 'plus' });
    check(r.data.plus === true && saved[saved.length - 1].p_token === 'kauf-aktiv-12345', 'ohne Kennung: gespeicherter Kauf wird erneut geprüft');
    const other = jwt({ sub: 'u3', aal: 'aal2', exp: future });
    r = await pcall({ action: 'plus' }, other);
    check(r.status === 200 && r.data.plus === false, 'ohne gespeicherten Kauf: kein Plus');
    googleAuth = false;
    check((await pcall({ action: 'plus', purchaseToken: 'kauf-aktiv-12345' })).status === 502, 'Google nicht erreichbar: Fehler statt Freischaltung');
    googleAuth = true;
    check((await pcall({ action: 'plus', purchaseToken: 'kauf-aktiv-12345' }, AAL1)).status === 403, 'nur mit Authenticator-Code');
    const noPlay = createHandler(env({ SUPABASE_URL: 'https://proj.supabase.co' }), pFetch);
    check((await pcall({ action: 'plus', purchaseToken: 'kauf-aktiv-12345' }, GOOD, noPlay)).status === 503, 'ohne Einrichtung: klare Meldung');
  }

  console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
