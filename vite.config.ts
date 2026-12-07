import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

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
      !isPreview &&
        VitePWA({
          registerType: 'autoUpdate',
          injectRegister: false,
          includeAssets: ['icon.svg'],
          manifest: {
            // feste App-Kennung (entspricht der bisherigen Startadresse, installierte Apps bleiben dieselben)
            id: './',
            name: 'Baustein-Sammlung',
            short_name: 'Bausteine',
            description: 'Klemmbaustein-Sammlung mit Schritt-für-Schritt-Anleitungen',
            lang: 'de',
            start_url: './',
            scope: './',
            display: 'standalone',
            orientation: 'any',
            background_color: '#f6f3ec',
            theme_color: '#c8102e',
            // „Teilen → Baustein-Sammlung“ für heruntergeladene PDFs (Android, installierte App)
            share_target: {
              action: './teilen',
              method: 'POST',
              enctype: 'multipart/form-data',
              params: {
                title: 'title',
                text: 'text',
                url: 'url',
                files: [{ name: 'pdf', accept: ['application/pdf', '.pdf'] }],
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
