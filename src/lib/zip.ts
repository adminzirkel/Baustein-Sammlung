import { t } from '../i18n';
// Kleines ZIP-Modul für die Sicherung (ohne Fremdbibliothek).
//
// * Schreiben: Dateien werden unverändert abgelegt („stored“) – PDFs und Fotos sind schon komprimiert,
//   und so bleibt der Speicherbedarf klein: Das Ergebnis ist ein Blob, der auf die vorhandenen Blobs verweist.
//   Nur Text (sammlung.json) wird komprimiert, wenn der Browser CompressionStream kennt.
// * Über 4 GB oder 65.535 Einträge wird automatisch ZIP64 verwendet.
// * Lesen: Nur das Inhaltsverzeichnis am Dateiende wird gelesen; Einträge werden als Ausschnitt
//   (Blob.slice) geliefert, ohne die ganze Datei in den Arbeitsspeicher zu laden.

const MAX32 = 0xffffffff;
const MAX16 = 0xffff;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 fortlaufend berechnen (Startwert 0). */
export function crc32(data: Uint8Array, crc = 0): number {
  let c = ~crc >>> 0;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

async function crcOfBlob(blob: Blob, onBytes: (n: number) => void, signal?: AbortSignal): Promise<number> {
  const reader = blob.stream().getReader();
  let crc = 0;
  try {
    for (;;) {
      if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
      const { value, done } = await reader.read();
      if (done) break;
      crc = crc32(value, crc);
      onBytes(value.length);
    }
  } finally {
    reader.releaseLock();
  }
  return crc;
}

function dosDateTime(d: Date): { time: number; date: number } {
  const year = Math.min(Math.max(d.getFullYear(), 1980), 2107);
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export interface ZipInput {
  /** Pfad im Archiv, z. B. „anleitungen/Burg.pdf“ */
  name: string;
  data: Blob | string;
}

export interface ZipOptions {
  date?: Date;
  /** Fortschritt in Bytes (für die Prüfsummen) */
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
  /** Nur für Tests: ZIP64 auch für kleine Archive */
  forceZip64?: boolean;
}

interface Written {
  nameBytes: Uint8Array;
  method: 0 | 8;
  crc: number;
  size: number;
  csize: number;
  offset: number;
}

const enc = new TextEncoder();

/** Erstellt ein ZIP-Archiv als Blob. */
export async function createZip(inputs: ZipInput[], opts: ZipOptions = {}): Promise<Blob> {
  const { time, date } = dosDateTime(opts.date ?? new Date());
  const force = !!opts.forceZip64;
  const total = inputs.reduce((n, i) => n + (typeof i.data === 'string' ? 0 : i.data.size), 0);
  let done = 0;
  const parts: BlobPart[] = [];
  const written: Written[] = [];
  let offset = 0;

  for (const input of inputs) {
    const nameBytes = enc.encode(input.name);
    let method: 0 | 8 = 0;
    let crc: number;
    let size: number;
    let body: Blob;
    if (typeof input.data === 'string') {
      const raw = enc.encode(input.data);
      crc = crc32(raw);
      size = raw.length;
      body = new Blob([raw]);
      if (typeof CompressionStream === 'function' && raw.length > 512) {
        body = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).blob();
        method = 8;
      }
    } else {
      body = input.data;
      size = body.size;
      crc = await crcOfBlob(body, (n) => opts.onProgress?.((done += n), total), opts.signal);
    }
    const csize = body.size;
    const big = force || size >= MAX32 || csize >= MAX32;
    const extra = big ? new Uint8Array(20) : new Uint8Array(0);
    if (big) {
      const x = new DataView(extra.buffer);
      x.setUint16(0, 0x0001, true);
      x.setUint16(2, 16, true);
      x.setBigUint64(4, BigInt(size), true);
      x.setBigUint64(12, BigInt(csize), true);
    }
    const head = new Uint8Array(30 + nameBytes.length + extra.length);
    const h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, big ? 45 : 20, true);
    h.setUint16(6, 0x0800, true); // Namen in UTF-8
    h.setUint16(8, method, true);
    h.setUint16(10, time, true);
    h.setUint16(12, date, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, big ? MAX32 : csize, true);
    h.setUint32(22, big ? MAX32 : size, true);
    h.setUint16(26, nameBytes.length, true);
    h.setUint16(28, extra.length, true);
    head.set(nameBytes, 30);
    head.set(extra, 30 + nameBytes.length);
    parts.push(head, body);
    written.push({ nameBytes, method, crc, size, csize, offset });
    offset += head.length + csize;
  }

  // Inhaltsverzeichnis
  const cdStart = offset;
  for (const w of written) {
    const sizesBig = force || w.size >= MAX32 || w.csize >= MAX32;
    const offsetBig = force || w.offset >= MAX32;
    const fields: number[] = [];
    if (sizesBig) fields.push(w.size, w.csize);
    if (offsetBig) fields.push(w.offset);
    const extra = new Uint8Array(fields.length ? 4 + fields.length * 8 : 0);
    if (fields.length) {
      const x = new DataView(extra.buffer);
      x.setUint16(0, 0x0001, true);
      x.setUint16(2, fields.length * 8, true);
      fields.forEach((v, i) => x.setBigUint64(4 + i * 8, BigInt(v), true));
    }
    const rec = new Uint8Array(46 + w.nameBytes.length + extra.length);
    const c = new DataView(rec.buffer);
    const version = fields.length ? 45 : 20;
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, version, true);
    c.setUint16(6, version, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, w.method, true);
    c.setUint16(12, time, true);
    c.setUint16(14, date, true);
    c.setUint32(16, w.crc, true);
    c.setUint32(20, sizesBig ? MAX32 : w.csize, true);
    c.setUint32(24, sizesBig ? MAX32 : w.size, true);
    c.setUint16(28, w.nameBytes.length, true);
    c.setUint16(30, extra.length, true);
    // Kommentar, Datenträger, interne/externe Attribute: 0
    c.setUint32(42, offsetBig ? MAX32 : w.offset, true);
    rec.set(w.nameBytes, 46);
    rec.set(extra, 46 + w.nameBytes.length);
    parts.push(rec);
    offset += rec.length;
  }
  const cdSize = offset - cdStart;
  const count = written.length;
  const zip64 = force || count >= MAX16 || cdSize >= MAX32 || cdStart >= MAX32;
  if (zip64) {
    const r = new Uint8Array(56 + 20);
    const d = new DataView(r.buffer);
    d.setUint32(0, 0x06064b50, true);
    d.setBigUint64(4, 44n, true);
    d.setUint16(12, 45, true);
    d.setUint16(14, 45, true);
    d.setBigUint64(24, BigInt(count), true);
    d.setBigUint64(32, BigInt(count), true);
    d.setBigUint64(40, BigInt(cdSize), true);
    d.setBigUint64(48, BigInt(cdStart), true);
    // Verweis auf den ZIP64-Abschluss
    d.setUint32(56, 0x07064b50, true);
    d.setBigUint64(64, BigInt(offset), true);
    d.setUint32(72, 1, true);
    parts.push(r);
  }
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, zip64 ? MAX16 : count, true);
  e.setUint16(10, zip64 ? MAX16 : count, true);
  e.setUint32(12, zip64 ? MAX32 : cdSize, true);
  e.setUint32(16, zip64 ? MAX32 : cdStart, true);
  parts.push(end);
  return new Blob(parts, { type: 'application/zip' });
}

// --- Lesen ---

export interface ZipEntry {
  name: string;
  method: number;
  crc: number;
  size: number;
  csize: number;
  offset: number;
}

export class ZipError extends Error {}

const MAX_DIRECTORY_BYTES = 64 * 1024 * 1024;

async function bytesOf(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

const u64 = (d: DataView, at: number) => Number(d.getBigUint64(at, true));

/** Liest das Inhaltsverzeichnis eines ZIP-Archivs. */
export async function readZip(file: Blob): Promise<ZipEntry[]> {
  if (file.size < 22) throw new ZipError(t('Keine ZIP-Datei.'));
  const tailStart = Math.max(0, file.size - (22 + 65535));
  const tail = await bytesOf(file, tailStart, file.size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError(t('Keine ZIP-Datei oder Datei beschädigt.'));
  let count = tail.getUint16(eocd + 10, true);
  let cdSize = tail.getUint32(eocd + 12, true);
  let cdStart = tail.getUint32(eocd + 16, true);
  if (count === MAX16 || cdSize === MAX32 || cdStart === MAX32) {
    const loc = eocd - 20;
    if (loc < 0 || tail.getUint32(loc, true) !== 0x07064b50) throw new ZipError(t('ZIP64-Verzeichnis fehlt.'));
    const at = u64(tail, loc + 8);
    const z = await bytesOf(file, at, at + 56);
    if (z.getUint32(0, true) !== 0x06064b50) throw new ZipError(t('ZIP64-Verzeichnis beschädigt.'));
    count = u64(z, 32);
    cdSize = u64(z, 40);
    cdStart = u64(z, 48);
  }
  if (cdSize > MAX_DIRECTORY_BYTES || cdStart + cdSize > file.size) throw new ZipError(t('Inhaltsverzeichnis ungültig.'));
  const cd = await bytesOf(file, cdStart, cdStart + cdSize);
  const dec = new TextDecoder();
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== 0x02014b50) throw new ZipError(t('Inhaltsverzeichnis beschädigt.'));
    const method = cd.getUint16(p + 10, true);
    const crc = cd.getUint32(p + 16, true);
    let csize = cd.getUint32(p + 20, true);
    let size = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true);
    const extraLen = cd.getUint16(p + 30, true);
    const commentLen = cd.getUint16(p + 32, true);
    let offset = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    // ZIP64-Zusatzfeld: nur die Werte, die im Kopf auf 0xFFFFFFFF stehen, in fester Reihenfolge
    let x = p + 46 + nameLen;
    const xEnd = x + extraLen;
    while (x + 4 <= xEnd) {
      const id = cd.getUint16(x, true);
      const len = cd.getUint16(x + 2, true);
      if (id === 0x0001) {
        let q = x + 4;
        if (size === MAX32) ((size = u64(cd, q)), (q += 8));
        if (csize === MAX32) ((csize = u64(cd, q)), (q += 8));
        if (offset === MAX32) offset = u64(cd, q);
      }
      x += 4 + len;
    }
    entries.push({ name, method, crc, size, csize, offset });
    p = xEnd + commentLen;
  }
  return entries;
}

/** Inhalt eines Eintrags als Blob (bei „stored“ ohne Kopie, nur als Ausschnitt). */
export async function entryBlob(file: Blob, e: ZipEntry, type = ''): Promise<Blob> {
  const h = await bytesOf(file, e.offset, e.offset + 30);
  if (h.getUint32(0, true) !== 0x04034b50) throw new ZipError(t('Eintrag „{0}“ beschädigt.', [e.name]));
  const start = e.offset + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  if (start + e.csize > file.size) throw new ZipError(t('Eintrag „{0}“ unvollständig.', [e.name]));
  const raw = file.slice(start, start + e.csize, type);
  if (e.method === 0) return raw;
  if (e.method === 8 && typeof DecompressionStream === 'function') {
    return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  }
  throw new ZipError(t('Eintrag „{0}“ ist in einem nicht unterstützten Format komprimiert.', [e.name]));
}

/** Text eines Eintrags; prüft Größe und Prüfsumme (entpackt höchstens die angegebene Größe). */
export async function entryText(file: Blob, e: ZipEntry, maxBytes = 256 * 1024 * 1024): Promise<string> {
  if (e.size > maxBytes) throw new ZipError(t('„{0}“ ist zu groß.', [e.name]));
  let stream: ReadableStream<Uint8Array>;
  if (e.method === 8) {
    const raw = await entryBlob(file, { ...e, method: 0 });
    if (typeof DecompressionStream !== 'function') throw new ZipError(t('Dieser Browser kann die Sicherung nicht entpacken.'));
    stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  } else {
    stream = (await entryBlob(file, e)).stream();
  }
  const out = new Uint8Array(e.size);
  let n = 0;
  const reader = stream.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (n + value.length > e.size) throw new ZipError(t('„{0}“ ist beschädigt.', [e.name]));
      out.set(value, n);
      n += value.length;
    }
  } catch (err) {
    reader.cancel().catch(() => undefined);
    if (err instanceof ZipError) throw err;
    throw new ZipError(t('„{0}“ ist beschädigt.', [e.name]));
  }
  if (n !== e.size || crc32(out) !== e.crc) throw new ZipError(t('„{0}“ ist beschädigt (Prüfsumme).', [e.name]));
  return new TextDecoder().decode(out);
}
