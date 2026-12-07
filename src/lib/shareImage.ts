// „Regal als Bild teilen“: zeichnet die Sets als Bild (PNG) zum Teilen, z. B. in WhatsApp.
// Bilder aus dem Netz werden nur übernommen, wenn der Server das erlaubt (CORS) – sonst steht dort das
// Hersteller-Abzeichen. So bleibt die Zeichenfläche „sauber“ und lässt sich exportieren.
import type { Manufacturer } from '../data/manufacturers';
import { nf } from './util';
import type { BrickSet } from '../types';

import { t } from '../i18n';

const W = 1080;
const PAD = 48;
const COLS = 3;
const GAP = 24;
const CARD_W = (W - 2 * PAD - (COLS - 1) * GAP) / COLS;
const IMG_H = 230;
const CARD_H = IMG_H + 132;
const HEAD_H = 250;
const FOOT_H = 96;
export const MAX_SHARE_SETS = 24;

const C = {
  bg: '#f6f3ec',
  stud: '#ebe5d8',
  card: '#ffffff',
  line: '#e2dccf',
  ink: '#1d1a16',
  muted: '#6b645a',
  bricks: ['#d0182f', '#f2b705', '#1f5fa8', '#23883f'],
};
const FUN = "'Fredoka', system-ui, sans-serif";
const SANS = 'system-ui, Roboto, sans-serif';

/** Helle Markenfarben bekommen dunkle Schrift */
function textOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#fff';
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#1d1a16' : '#ffffff';
}

/** Text auf höchstens `lines` Zeilen umbrechen, sonst mit … kürzen */
export function wrapText(measure: (s: string) => number, text: string, max: number, lines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (measure(next) <= max) {
      cur = next;
      continue;
    }
    if (cur) out.push(cur);
    cur = words[i];
    if (out.length === lines - 1) {
      const rest = words.slice(i).join(' ');
      let t = rest;
      while (t && measure(t + '…') > max) t = t.slice(0, -1);
      out.push(t === rest ? rest : t.trimEnd() + '…');
      return out;
    }
  }
  if (cur) {
    let t = cur;
    while (t.length > 1 && measure(t) > max) t = t.slice(0, -1);
    out.push(t === cur ? cur : t.trimEnd() + '…');
  }
  return out.slice(0, lines);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

async function loadImage(set: BrickSet, getFile: (id: string) => Promise<Blob | undefined>): Promise<ImageBitmap | null> {
  try {
    if (set.imageFileId) {
      const b = await getFile(set.imageFileId);
      if (b) return await createImageBitmap(b);
    }
    if (set.imageUrl && /^https:\/\//.test(set.imageUrl)) {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 8000);
      try {
        const res = await fetch(set.imageUrl, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
        if (res.ok) return await createImageBitmap(await res.blob());
      } finally {
        clearTimeout(t);
      }
    }
  } catch {
    /* kein Bild – Abzeichen statt Foto */
  }
  return null;
}

export async function renderShelfImage(opts: {
  sets: BrickSet[];
  brand: (id: string) => Manufacturer;
  getFile: (id: string) => Promise<Blob | undefined>;
  title?: string;
}): Promise<Blob> {
  const all = opts.sets;
  const shown = all.length > MAX_SHARE_SETS ? all.slice(0, MAX_SHARE_SETS - 1) : all;
  const more = all.length - shown.length;
  const tiles = shown.length + (more ? 1 : 0);
  const rows = Math.max(1, Math.ceil(tiles / COLS));
  const H = HEAD_H + rows * CARD_H + (rows - 1) * GAP + FOOT_H;

  await Promise.all([document.fonts.load(`700 72px ${FUN}`), document.fonts.load(`600 24px ${FUN}`)]).catch(() => undefined);
  const images = await Promise.all(shown.map((s) => loadImage(s, opts.getFile)));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Hintergrund mit Noppen
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.stud;
  for (let y = 40; y < H; y += 40) for (let x = 20 + ((y / 40) % 2) * 20; x < W; x += 40) ctx.fillRect(x - 3, y - 3, 6, 6);

  // Steine-Streifen oben
  const seg = W / 8;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = C.bricks[i % 4];
    ctx.fillRect(i * seg, 0, seg, 16);
  }

  // Titel
  const owned = all.length;
  const pieces = all.reduce((n, s) => n + (s.pieces ?? 0), 0);
  const brands = new Set(all.map((s) => s.manufacturerId)).size;
  ctx.fillStyle = C.ink;
  ctx.font = `700 72px ${FUN}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(opts.title ?? t('Meine Sammlung'), PAD, 120);
  ctx.font = `500 32px ${SANS}`;
  ctx.fillStyle = C.muted;
  const sub = [
    owned === 1 ? t('1 Set') : t('{0} Sets', [nf.format(owned)]),
    pieces ? t('{0} Teile', [nf.format(pieces)]) : '',
    brands > 1 ? t('{0} Hersteller', [brands]) : '',
  ].filter(Boolean);
  ctx.fillText(sub.join(' · '), PAD, 174);

  // Karten
  for (let i = 0; i < tiles; i++) {
    const x = PAD + (i % COLS) * (CARD_W + GAP);
    const y = HEAD_H + Math.floor(i / COLS) * (CARD_H + GAP);
    ctx.fillStyle = C.line;
    roundRect(ctx, x, y + 6, CARD_W, CARD_H, 22);
    ctx.fill();
    ctx.fillStyle = C.card;
    roundRect(ctx, x, y, CARD_W, CARD_H, 22);
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 3;
    ctx.stroke();

    if (i === shown.length) {
      ctx.fillStyle = C.ink;
      ctx.font = `700 64px ${FUN}`;
      ctx.textAlign = 'center';
      ctx.fillText(`+${nf.format(more)}`, x + CARD_W / 2, y + CARD_H / 2);
      ctx.font = `500 28px ${SANS}`;
      ctx.fillStyle = C.muted;
      ctx.fillText('weitere Sets', x + CARD_W / 2, y + CARD_H / 2 + 48);
      ctx.textAlign = 'left';
      continue;
    }
    const s = shown[i];
    const m = opts.brand(s.manufacturerId);
    const img = images[i];
    const box = { x: x + 14, y: y + 14, w: CARD_W - 28, h: IMG_H - 20 };
    if (img) {
      const sc = Math.min(box.w / img.width, box.h / img.height);
      const w = img.width * sc;
      const h = img.height * sc;
      ctx.save();
      roundRect(ctx, box.x, box.y, box.w, box.h, 14);
      ctx.clip();
      ctx.drawImage(img, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
      ctx.restore();
      img.close();
    } else {
      ctx.fillStyle = '#efeae0';
      roundRect(ctx, box.x, box.y, box.w, box.h, 14);
      ctx.fill();
      ctx.fillStyle = m.color;
      roundRect(ctx, box.x + box.w / 2 - 60, box.y + box.h / 2 - 40, 120, 80, 14);
      ctx.fill();
      ctx.fillStyle = textOn(m.color);
      ctx.font = `700 40px ${FUN}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.short, box.x + box.w / 2, box.y + box.h / 2 + 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }

    // Abzeichen + Nummer
    const ty = y + IMG_H + 6;
    ctx.font = `600 22px ${FUN}`;
    const bw = Math.max(44, ctx.measureText(m.short).width + 18);
    ctx.fillStyle = m.color;
    roundRect(ctx, x + 18, ty, bw, 32, 8);
    ctx.fill();
    ctx.fillStyle = textOn(m.color);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.short, x + 18 + bw / 2, ty + 17);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (s.setNumber) {
      ctx.fillStyle = C.muted;
      ctx.font = `500 24px ${SANS}`;
      ctx.fillText(wrapText((t) => ctx.measureText(t).width, s.setNumber, CARD_W - bw - 50, 1)[0] ?? '', x + 28 + bw, ty + 25);
    }
    // Name (zwei Zeilen)
    ctx.fillStyle = C.ink;
    ctx.font = `600 27px ${SANS}`;
    const lines = wrapText((t) => ctx.measureText(t).width, s.name, CARD_W - 36, 2);
    lines.forEach((l, k) => ctx.fillText(l, x + 18, ty + 72 + k * 34));
  }

  // Fußzeile
  ctx.fillStyle = C.muted;
  ctx.font = `600 26px ${FUN}`;
  ctx.textAlign = 'center';
  ctx.fillText(t('Noppi Bricks'), W / 2, H - 40);

  return new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error(t('Bild konnte nicht erstellt werden')))), 'image/png'),
  );
}
