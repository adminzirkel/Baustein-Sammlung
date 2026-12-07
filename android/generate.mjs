// Erzeugt das Android-Projekt (Trusted Web Activity) aus der gebauten Web-App.
// Vorher im Hauptordner "npm run build" ausführen. Aufruf: npm run generate (in diesem Ordner)
//
// Quelle der Wahrheit sind ../deploy/site.json (Domain, Paketname, Fingerabdrücke) und das Manifest
// der Web-App. Der erzeugte Ordner "projekt/" wird nicht eingecheckt; gebaut wird er mit Gradle
// (siehe .github/workflows/android.yml). Den Signaturschlüssel gibt es hier nicht – er bleibt beim Besitzer.
import { readFile, rm } from 'node:fs/promises';
import { ConsoleLog, TwaGenerator, TwaManifest } from '@bubblewrap/core';

const root = new URL('../', import.meta.url);
const site = JSON.parse(await readFile(new URL('deploy/site.json', root), 'utf8'));
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const webManifest = JSON.parse(await readFile(new URL('dist/manifest.webmanifest', root), 'utf8'));

const host = site.domain || 'adminzirkel.github.io';
const base = site.domain ? '/' : '/Baustein-Sammlung/';
const manifestUrl = new URL(`https://${host}${base}manifest.webmanifest`);

// Versionsnummer für Google Play muss mit jeder Veröffentlichung steigen: 0.16.2 → 1602
const [major, minor, patch] = pkg.version.split('.').map(Number);
const versionCode = major * 10000 + minor * 100 + patch;
if (!(versionCode > 0)) throw new Error(`Ungültige Version ${pkg.version}`);

const twa = new TwaManifest({
  ...TwaManifest.fromWebManifestJson(manifestUrl, webManifest).toJson(),
  packageId: site.androidPackage,
  name: 'Baustein-Sammlung',
  launcherName: 'Bausteine',
  appVersion: pkg.version,
  appVersionCode: versionCode,
  startUrl: base,
  enableNotifications: false,
  fallbackType: 'customtabs',
  features: { playBilling: { enabled: true } },
  // Farben passend zur App (hell/dunkel), damit Status- und Navigationsleiste nicht schwarz bleiben
  themeColor: '#C8102E',
  themeColorDark: '#15130F',
  backgroundColor: '#F6F3EC',
  navigationColor: '#F6F3EC',
  navigationColorDark: '#15130F',
  navigationDividerColor: '#E2DCCF',
  navigationDividerColorDark: '#3A352E',
  // Symbole von der veröffentlichten Seite (nach dem Umzug leitet die alte Adresse weiter)
  iconUrl: 'https://adminzirkel.github.io/Baustein-Sammlung/icon-512.png',
  maskableIconUrl: 'https://adminzirkel.github.io/Baustein-Sammlung/icon-maskable-512.png',
  signingKey: { path: './upload.keystore', alias: 'upload' },
  fingerprints: site.androidFingerprints.map((value) => ({ name: 'play', value })),
  generatorApp: 'baustein-sammlung/android/generate.mjs',
});

const problem = twa.validate();
if (problem) throw new Error(problem);

const target = new URL('projekt/', import.meta.url).pathname;
await rm(target, { recursive: true, force: true });
await new TwaGenerator().createTwaProject(target, twa, new ConsoleLog('android'));
await twa.saveToFile(new URL('projekt/twa-manifest.json', import.meta.url).pathname);
console.log(`Android-Projekt erzeugt: ${twa.packageId} ${twa.appVersionName} (${versionCode}) für https://${host}${base}`);
