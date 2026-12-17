import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { legalDoc, legalHtml } from './src/legal/content';
import { OPERATOR } from './src/legal/operator';
import site from './deploy/site.json';

// "preview"-Modus: Build für die Vorschau als Claude-Artefakt (ohne Service Worker).
export default defineConfig(({ mode }) => {
  const isPreview = mode === 'preview';
  return {
    base: './',
    define: {
      __PREVIEW_BUILD__: JSON.stringify(isPreview),
    },
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 1500,
    },
    worker: { format: 'es' },
    plugins: [
      preact(),
      // Datenschutz und Impressum zusätzlich als eigenständige Seiten (ohne JavaScript), z. B. für den Play Store
      {
        name: 'rechtstexte',
        apply: 'build',
        generateBundle() {
          const pages = [
            ['datenschutz', 'datenschutz.html', 'privacy.html'],
            ['impressum', 'impressum.html', 'legal-notice.html'],
          ] as const;
          for (const [kind, de, en] of pages) {
            const deDoc = legalDoc(kind, OPERATOR, 'de');
            const enDoc = legalDoc(kind, OPERATOR, 'en');
            this.emitFile({ type: 'asset', fileName: de, source: legalHtml(deDoc, './', { href: en, label: 'English', lang: 'en' }) });
            this.emitFile({ type: 'asset', fileName: en, source: legalHtml(enDoc, './', { href: de, label: 'Deutsch', lang: 'de' }) });
          }
        },
      },
      // Eigene Domain und Verknüpfung mit der Android-App (siehe deploy/README.md)
      {
        name: 'adresse-und-android',
        apply: 'build',
        generateBundle() {
          if (site.domain) this.emitFile({ type: 'asset', fileName: 'CNAME', source: site.domain + '\n' });
          if (site.androidFingerprints.length) {
            const links = [
              {
                relation: ['delegate_permission/common.handle_all_urls'],
                target: { namespace: 'android_app', package_name: site.androidPackage, sha256_cert_fingerprints: site.androidFingerprints },
              },
            ];
            this.emitFile({ type: 'asset', fileName: '.well-known/assetlinks.json', source: JSON.stringify(links, null, 2) + '\n' });
          }
        },
      },
      !isPreview &&
        VitePWA({
          registerType: 'autoUpdate',
          injectRegister: false,
          includeAssets: ['icon.svg'],
          manifest: {
            // feste App-Kennung (entspricht der bisherigen Startadresse, installierte Apps bleiben dieselben)
            id: './',
            name: 'Noppi Bricks',
            short_name: 'Noppi Bricks',
            // Englisch, weil das Manifest nur eine Sprache kennt; die App selbst richtet sich nach der Gerätesprache
            description: 'Your brick collection with step-by-step building instructions',
            lang: 'en',
            start_url: './',
            scope: './',
            display: 'standalone',
            orientation: 'any',
            background_color: '#f6f3ec',
            theme_color: '#c8102e',
            // „Teilen → Noppi Bricks“ für heruntergeladene PDFs (Android, installierte App)
            share_target: {
              action: './teilen',
              method: 'POST',
              enctype: 'multipart/form-data',
              params: {
                title: 'title',
                text: 'text',
                url: 'url',
                files: [
                  { name: 'pdf', accept: ['application/pdf', '.pdf'] },
                  { name: 'bild', accept: ['image/*'] },
                ],
              },
            },
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              // randlos, damit Android das Symbol rund oder eckig zuschneiden kann
              { src: 'icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
              { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          workbox: {
            globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm,bcmap,pfb,ttf}'],
            maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
            importScripts: ['share-target-sw.js'],
            globIgnores: ['share-target-sw.js'],
            // Set- und Teilebilder von Rebrickable auch offline anzeigen. Der Bildserver sendet keine CORS-Header,
            // die Antworten sind „opak“ und zählen beim Speicherplatz übergroß – daher begrenzt und bei Platzmangel geleert.
            runtimeCaching: [
              {
                urlPattern: ({ url }) => url.hostname === 'cdn.rebrickable.com',
                handler: 'CacheFirst',
                options: {
                  cacheName: 'rebrickable-bilder',
                  expiration: { maxEntries: 600, maxAgeSeconds: 60 * 24 * 3600, purgeOnQuotaError: true },
                  cacheableResponse: { statuses: [0, 200] },
                },
              },
            ],
          },
        }),
    ],
  };
});
