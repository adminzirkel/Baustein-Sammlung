// Bilder für Sets: Bildsuche im Netz, Bild von einer Adresse laden, Bild aus der Zwischenablage.
import type { Manufacturer } from '../data/manufacturers';
import type { BrickSet } from '../types';
import { call, FinderError, officialDomain } from './finder';

import { t } from '../i18n';

export interface ImageHit {
  url: string;
  domain: string;
  page?: string;
  title?: string;
  official: boolean;
  match: boolean;
}

const brandOf = (m: Manufacturer) => (m.id === 'sonstige' || m.custom ? '' : m.name);

/** Suchbegriff für die Bildsuche: Marke, Setnummer, Name (ohne Dopplungen). */
export function imageQuery(m: Manufacturer, set: Pick<BrickSet, 'setNumber' | 'name'>): string {
  const parts: string[] = [];
  for (const p of [brandOf(m), set.setNumber.trim(), set.name.trim()]) {
    if (p && !parts.some((x) => x.toLowerCase().includes(p.toLowerCase()))) parts.push(p);
  }
  return parts.join(' ');
}

/** Bildsuchen im Browser (öffnen in einem neuen Fenster, die App liest dort nichts aus). */
export function webImageSearches(q: string): { label: string; url: string }[] {
  const enc = encodeURIComponent(q);
  return [
    { label: t('Google Bilder'), url: `https://www.google.com/search?tbm=isch&q=${enc}` },
    { label: t('Bing Bilder'), url: `https://www.bing.com/images/search?q=${enc}` },
  ];
}

/** Bildsuche über den Suchdienst (Online-Konto). */
export async function findImages(
  m: Manufacturer,
  q: string,
  set: Pick<BrickSet, 'setNumber' | 'name'>,
  signal?: AbortSignal,
): Promise<ImageHit[]> {
  const res = await call(
    { action: 'bilder', query: q, brand: brandOf(m), setNumber: set.setNumber.trim(), name: set.name.trim(), domain: officialDomain(m) },
    signal,
  );
  const data = (await res.json()) as { images?: ImageHit[] };
  return Array.isArray(data.images) ? data.images.filter((h) => h && typeof h.url === 'string' && /^https:\/\//.test(h.url)) : [];
}

const isImageType = (type: string) => /^image\/(jpeg|png|webp|gif|avif|bmp)$/i.test(type);

/** Bild als Datei holen: direkt (wenn die Seite es erlaubt), sonst über den Suchdienst. */
export async function downloadImage(url: string, signal?: AbortSignal): Promise<Blob> {
  if (!/^https:\/\//i.test(url)) throw new FinderError(t('Bitte eine Bildadresse mit https:// einfügen.'), 'other');
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    signal?.addEventListener('abort', () => ctl.abort());
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const blob = await res.blob();
      if (isImageType(blob.type) && blob.size > 0 && blob.size <= 8 * 1024 * 1024) return blob;
    }
  } catch (e) {
    if (signal?.aborted) throw e;
    /* fremde Seite erlaubt kein direktes Laden: weiter über den Suchdienst */
  }
  const res = await call({ action: 'bild', url }, signal);
  const blob = await res.blob();
  if (!isImageType(blob.type) || !blob.size) throw new FinderError(t('Unter dieser Adresse liegt kein Bild.'), 'other');
  return blob;
}

/** Lässt sich das Bild wenigstens anzeigen? (für Bilder, die nur verlinkt werden können) */
export function canShowImage(url: string, timeout = 8000): Promise<boolean> {
  return new Promise((res) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const timer = setTimeout(() => res(false), timeout);
    img.onload = () => {
      clearTimeout(timer);
      res(img.naturalWidth > 0);
    };
    img.onerror = () => {
      clearTimeout(timer);
      res(false);
    };
    img.src = url;
  });
}

/** Bild aus einem Einfüge-Ereignis (Strg+V). */
export function imageFromPaste(e: ClipboardEvent): File | null {
  const files = [...(e.clipboardData?.files ?? [])];
  const f = files.find((x) => x.type.startsWith('image/'));
  if (f) return f;
  for (const item of [...(e.clipboardData?.items ?? [])]) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
}

/** Kann die App ein Bild aus der Zwischenablage lesen (Knopf „Einfügen“)? */
export const canReadClipboardImage = () => typeof navigator !== 'undefined' && !!navigator.clipboard && 'read' in navigator.clipboard;

/** Bild aus der Zwischenablage lesen; null, wenn dort keines liegt. Fragt beim ersten Mal nach der Erlaubnis. */
export async function clipboardImage(): Promise<Blob | null> {
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const type = item.types.find((x) => x.startsWith('image/'));
    if (type) return item.getType(type);
  }
  return null;
}

/** Handy oder Tablet (Kamera-Knopf zeigen)? */
export const hasTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
