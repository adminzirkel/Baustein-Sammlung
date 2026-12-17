// Über „Teilen“ empfangene Dateien (siehe public/share-target-sw.js).
const CACHE = 'geteilt';

export interface SharedMeta {
  title: string;
  text: string;
  url: string;
  count: number;
  at: number;
}

export interface SharedFileInfo {
  key: string;
  name: string;
  size: number;
  /** Dateiart, z. B. application/pdf oder image/jpeg */
  type: string;
}

/** Geteilte Bilder (statt PDF-Anleitungen)? */
export const isImageShare = (files: SharedFileInfo[]) => files.length > 0 && files.every((f) => f.type.startsWith('image/'));

function base() {
  return new URL('geteilt/', document.baseURI).href;
}

async function open(): Promise<Cache | null> {
  try {
    return 'caches' in window ? await caches.open(CACHE) : null;
  } catch {
    return null;
  }
}

export async function getShared(): Promise<{ meta: SharedMeta | null; files: SharedFileInfo[] }> {
  const cache = await open();
  if (!cache) return { meta: null, files: [] };
  const metaRes = await cache.match(base() + 'meta');
  const meta = metaRes ? ((await metaRes.json()) as SharedMeta) : null;
  const files: SharedFileInfo[] = [];
  for (const req of await cache.keys()) {
    if (!req.url.startsWith(base()) || req.url.endsWith('/meta')) continue;
    const res = await cache.match(req);
    if (!res) continue;
    const blob = await res.clone().blob();
    const type = (res.headers.get('Content-Type') ?? blob.type ?? '').split(';')[0].trim().toLowerCase() || 'application/pdf';
    files.push({ key: req.url, name: decodeURIComponent(res.headers.get('X-Filename') ?? 'anleitung.pdf'), size: blob.size, type });
  }
  files.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  return { meta, files };
}

export async function takeSharedFile(key: string): Promise<File | null> {
  const cache = await open();
  const res = await cache?.match(key);
  if (!res) return null;
  const blob = await res.blob();
  const name = decodeURIComponent(res.headers.get('X-Filename') ?? 'anleitung.pdf');
  const type = (res.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  return new File([blob], name, { type: type.startsWith('image/') ? type : 'application/pdf' });
}

export async function removeShared(key: string) {
  const cache = await open();
  await cache?.delete(key);
}

export async function clearShared() {
  const cache = await open();
  if (!cache) return;
  for (const req of await cache.keys()) await cache.delete(req);
}

/** Setnummern-Kandidaten aus Dateiname, Titel und Text (z. B. "10300", "104123"). */
export function numberHints(...texts: string[]): string[] {
  const out = new Set<string>();
  for (const t of texts) for (const m of t.matchAll(/\d{4,7}/g)) out.add(m[0]);
  return [...out];
}

/** Eine Datei so ablegen, als wäre sie geteilt worden (für „Übernehmen“ aus der Suche). */
export async function putSharedFile(file: File): Promise<boolean> {
  const cache = await open();
  if (!cache) return false;
  for (const req of await cache.keys()) await cache.delete(req);
  await cache.put(
    base() + '0',
    new Response(file, { headers: { 'Content-Type': 'application/pdf', 'X-Filename': encodeURIComponent(file.name) } }),
  );
  return true;
}

