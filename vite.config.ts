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
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          workbox: {
            globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm,bcmap,pfb,ttf}'],
            maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
            importScripts: ['share-target-sw.js'],
            globIgnores: ['share-target-sw.js'],
          },
        }),
    ],
  };
});
