import { LANG, LOCALE, t } from '../i18n';
export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${dec1.format(n / 1024 ** 2)} MB`;
  return `${dec2.format(n / 1024 ** 3)} GB`;
}
const dec1 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dec2 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Zahl für ein Eingabefeld: deutsch mit Dezimalkomma, englisch mit Punkt */
export const decimalText = (v?: number) => (v == null ? '' : LANG === 'de' ? String(v).replace('.', ',') : String(v));

export const nf = new Intl.NumberFormat(LOCALE);

export function formatPrice(v: number | undefined): string {
  if (v == null) return '';
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR' }).format(v);
}

/** Verkleinert ein Foto auf maximal `max` Pixel Kantenlänge (JPEG). */
export async function downscaleImage(file: Blob, max = 1400): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error(t('Bild konnte nicht verarbeitet werden')))), 'image/jpeg', 0.85),
  );
}

/** Heutiges Datum (Ortszeit) als JJJJ-MM-TT. */
export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Dauer lesbar: „unter 1 Min.“, „45 Min.“, „3 Std. 20 Min.“ */
export function formatDuration(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return t('unter 1 Min.');
  if (min < 60) return t('{0} Min.', [min]);
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? t('{0} Std. {1} Min.', [nf.format(h), rest]) : t('{0} Std.', [nf.format(h)]);
}
