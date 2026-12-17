// Empfang von Dateien über „Teilen → Noppi Bricks“ (Android, installierte App): PDF-Anleitungen und Bilder.
// Wird vom Service Worker per importScripts geladen und vor Workbox registriert.
// Die geteilten Dateien landen im Cache „geteilt“; die App holt sie dort ab (src/lib/shared.ts).
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'POST') return;
  const url = new URL(req.url);
  if (!url.pathname.endsWith('/teilen')) return;
  event.respondWith(
    (async () => {
      const scope = self.registration.scope;
      try {
        const form = await req.formData();
        // PDF-Anleitungen kommen unter „pdf“, Bilder (Set-Fotos) unter „bild“
        const files = [...form.getAll('pdf'), ...form.getAll('bild')].filter((f) => f && typeof f !== 'string');
        const cache = await caches.open('geteilt');
        for (const key of await cache.keys()) await cache.delete(key);
        let i = 0;
        for (const f of files) {
          await cache.put(
            new Request(new URL(`geteilt/${i++}`, scope).href),
            new Response(f, {
              headers: {
                'Content-Type': f.type || 'application/pdf',
                'X-Filename': encodeURIComponent(f.name || ((f.type || '').startsWith('image/') ? 'bild' : 'anleitung.pdf')),
              },
            }),
          );
        }
        const meta = {
          title: String(form.get('title') || ''),
          text: String(form.get('text') || ''),
          url: String(form.get('url') || ''),
          count: files.length,
          at: Date.now(),
        };
        await cache.put(
          new Request(new URL('geteilt/meta', scope).href),
          new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }),
        );
      } catch (e) {
        // Fehler werden in der App angezeigt („nichts empfangen“)
      }
      return Response.redirect(new URL('#/teilen', scope).href, 303);
    })(),
  );
});
