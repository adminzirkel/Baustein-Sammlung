// „Regal als Bild teilen“: zeichnet die Sammlung als Spielzeugladen (PNG) zum Teilen, z. B. in WhatsApp.
// Markise, Ladenschild mit bunten Buchstaben und Noppi, darunter ein Regal je Hersteller mit Schachteln.
// Im dunklen Design ist es der Laden bei Nacht: Sterne, Glühbirnen am Schild, Lampen über den Regalen.
// Bilder aus dem Netz werden nur übernommen, wenn der Bildserver das erlaubt (CORS) – sonst steht im
// Schachtelfenster ein gezeichneter Stein. Eigene Fotos sind immer dabei. So bleibt die Zeichenfläche
// „sauber“ und lässt sich exportieren.
import { h, render } from 'preact';
import { Noppi } from '../components/Noppi';
import type { Manufacturer } from '../data/manufacturers';
import { nf } from './util';
import { currentFeasts } from './feasts';
import type { BrickSet, SetStatus } from '../types';

import { t } from '../i18n';

const W = 1080;
const PAD = 44;
const COLS = 3;
const GAP = 28;
const BOX_W = (W - 2 * PAD - (COLS - 1) * GAP) / COLS;
const WIN_H = 206;
const BOX_H = 400;
const BOARD_H = 26;
const SHELF_HEAD = 76;
/** eine Regalreihe: Schilder, Schachteln, Brett, Abstand */
const ROW_H = SHELF_HEAD + BOX_H + BOARD_H + 34;
const HEAD_H = 430;
const FOOT_H = 130;
export const MAX_SHARE_SETS = 24;

interface Palette {
  night: boolean;
  bg: string;
  dot: string;
  ink: string;
  muted: string;
  sign: string;
  signEdge: string;
  label: string;
  labelInk: string;
  labelMuted: string;
  string: string;
  awningB: string;
  wood: [string, string, string];
  title: string[];
}
const DAY: Palette = {
  night: false,
  bg: '#f6f0e4',
  dot: '#ebe2d1',
  ink: '#1d1a16',
  muted: '#6b645a',
  sign: '#ffffff',
  signEdge: '#2b2620',
  label: '#ffffff',
  labelInk: '#1d1a16',
  labelMuted: '#6b645a',
  string: '#8b7f6c',
  awningB: '#fff8ec',
  wood: ['#e8b97f', '#cf9354', '#a8713a'],
  title: ['#d0182f', '#1a62c2', '#d96400', '#1f7a39'],
};
const NIGHT: Palette = {
  night: true,
  bg: '#0e1430',
  dot: '#18204a',
  ink: '#eef1fb',
  muted: '#aab2d2',
  sign: '#19204a',
  signEdge: '#3b4580',
  label: '#1e2752',
  labelInk: '#eef1fb',
  labelMuted: '#aab2d2',
  string: '#59607f',
  awningB: '#efe3c9',
  wood: ['#a8743f', '#845730', '#5a3a1e'],
  title: ['#ff7083', '#7fb2ff', '#ffb46b', '#7bd389'],
};
const AWNING_RED = '#d0182f';
const BRICKS = ['#d0182f', '#f5c000', '#1a62c2', '#23883f'];
const FUN = "'Fredoka', system-ui, sans-serif";
const SANS = 'system-ui, Roboto, sans-serif';

/** Status-Schildchen wie an den Schachteln in der App */
const TAG: Record<SetStatus, [string, string]> = {
  ovp: ['#dce9fb', '#124c99'],
  'im-bau': ['#f5c000', '#1d1a16'],
  gebaut: ['#d8f0dd', '#17692f'],
  zerlegt: ['#fde6cf', '#a6520a'],
  ausgestellt: ['#fbdde1', '#a3122a'],
  wunsch: ['#f3e1f7', '#7d2a91'],
};
const TAG_TEXT: Record<SetStatus, string> = {
  ovp: t('OVP'),
  'im-bau': t('Im Bau'),
  gebaut: t('Aufgebaut'),
  zerlegt: t('Zerlegt'),
  ausgestellt: t('Ausgestellt'),
  wunsch: t('Wunsch'),
};

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0xd0182f;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Farbe a zu Anteil p mit Farbe b mischen */
function mix(a: string, b: string, p: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return `rgb(${x.map((v, i) => Math.round(v * p + y[i] * (1 - p))).join(' ')})`;
}
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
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

/** Eine Zeile, die zu lang ist, endet mit „…“ */
function fitText(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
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
    /* kein Bild – gezeichneter Stein statt Foto */
  }
  return null;
}

/** Noppi als Bild: die SVG-Figur aus der App, einmal gezeichnet */
async function noppiImage(pose: 'wave' | 'happy' = 'wave'): Promise<HTMLImageElement | null> {
  try {
    const box = document.createElement('div');
    render(h(Noppi, { pose, size: 248, bob: false }), box);
    const svg = box.querySelector('svg');
    if (!svg) return null;
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
    render(null, box);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return img;
  } catch {
    return null;
  }
}

/** Gezeichneter 2x2-Stein (wie in der App), Mitte bei cx/cy, Breite w */
function drawBrick(ctx: CanvasRenderingContext2D, color: string, cx: number, cy: number, w: number) {
  const s = w / 120;
  ctx.save();
  ctx.translate(cx - 60 * s, cy - 55 * s);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = mix(color, '#000000', 0.55);
  const top = mix(color, '#ffffff', 0.68);
  const left = color;
  const right = mix(color, '#000000', 0.7);
  const face = (d: string, fill: string) => {
    const p = new Path2D(d);
    ctx.fillStyle = fill;
    ctx.fill(p);
    ctx.stroke(p);
  };
  face('M20 40L60 60V86L20 66Z', left);
  face('M60 60L100 40V66L60 86Z', right);
  face('M60 20L100 40L60 60L20 40Z', top);
  for (const [x, y] of [
    [60, 30],
    [40, 40],
    [80, 40],
    [60, 50],
  ]) {
    face(`M${x - 9} ${y - 5}V${y}A9 4.5 0 0 0 ${x + 9} ${y}V${y - 5}Z`, left);
    const e = new Path2D();
    e.ellipse(x, y - 5, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = top;
    ctx.fill(e);
    ctx.stroke(e);
  }
  ctx.restore();
}

/** Hintergrund: Noppenplatte, nachts mit Sternen, im Winter mit Flocken */
function drawBackdrop(ctx: CanvasRenderingContext2D, pal: Palette, H: number, snowy: boolean) {
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);
  if (pal.night) {
    const sky = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, 900);
    sky.addColorStop(0, '#1d2a62');
    sky.addColorStop(1, 'rgb(29 42 98 / 0)');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 900);
  }
  ctx.fillStyle = pal.dot;
  for (let y = 24; y < H; y += 32)
    for (let x = 16; x < W; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  if (pal.night) {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const r = 0.8 + rnd() * 1.6;
      ctx.fillStyle = `rgb(255 ${230 + Math.round(rnd() * 25)} ${190 + Math.round(rnd() * 65)} / ${0.35 + rnd() * 0.5})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // im Winter fallen Flocken
  if (snowy) {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < Math.round((W * H) / 9000); i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const r = 2.5 + rnd() * 4;
      ctx.fillStyle = pal.night ? `rgb(255 255 255 / ${0.35 + rnd() * 0.45})` : `rgb(120 160 210 / ${0.25 + rnd() * 0.3})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Fußzeile: kleine Steinreihe und Name der App */
function drawFooter(ctx: CanvasRenderingContext2D, pal: Palette, H: number) {
  const fy = H - FOOT_H / 2;
  ctx.font = `700 34px ${FUN}`;
  const appName = t('Noppi Bricks');
  const nameW = ctx.measureText(appName).width;
  const rowW = 4 * 30 + 3 * 8;
  const total = rowW + 20 + nameW;
  let bx = (W - total) / 2;
  BRICKS.forEach((c) => {
    ctx.fillStyle = c;
    roundRect(ctx, bx + 6, fy - 22, 18, 8, [4, 4, 0, 0]);
    ctx.fill();
    roundRect(ctx, bx, fy - 16, 30, 26, 5);
    ctx.fill();
    bx += 38;
  });
  ctx.fillStyle = pal.ink;
  ctx.textBaseline = 'middle';
  ctx.fillText(appName, bx + 12, fy - 2);
  ctx.textBaseline = 'alphabetic';
}

/** Glühbirnen rund um das Ladenschild (nur nachts) */
function drawBulbs(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number) {
  const step = 30;
  const pts: [number, number][] = [];
  for (let px = x + 24; px <= x + w - 24; px += step) pts.push([px, y], [px, y + hh]);
  for (let py = y + 24; py <= y + hh - 24; py += step) pts.push([x, py], [x + w, py]);
  ctx.save();
  pts.forEach(([px, py], i) => {
    const g = ctx.createRadialGradient(px, py, 0, px, py, 12);
    const on = i % 4 !== 3;
    g.addColorStop(0, on ? '#fff7d6' : '#d9c48a');
    g.addColorStop(0.25, on ? '#ffcf6a' : '#a8915a');
    g.addColorStop(0.5, on ? 'rgb(255 180 70 / 0.35)' : 'rgb(255 180 70 / 0.08)');
    g.addColorStop(1, 'rgb(255 180 70 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - 12, py - 12, 24, 24);
  });
  ctx.restore();
}

/** Stein-Schildchen mit Noppen (Zahlen auf dem Ladenschild) */
function drawStatBrick(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, ink: string): number {
  ctx.font = `600 30px ${FUN}`;
  const w = ctx.measureText(text).width + 34;
  const hh = 50;
  // Noppen
  ctx.fillStyle = color;
  for (let sx = x + 14; sx + 18 <= x + w - 8; sx += 26) {
    roundRect(ctx, sx, y - 7, 18, 10, [4, 4, 0, 0]);
    ctx.fill();
  }
  roundRect(ctx, x, y, w, hh, 10);
  ctx.fill();
  ctx.fillStyle = 'rgb(0 0 0 / 0.2)';
  roundRect(ctx, x, y + hh - 6, w, 6, [0, 0, 10, 10]);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 17, y + hh / 2 - 1);
  ctx.textBaseline = 'alphabetic';
  return w;
}

/** Titel mit bunten, leicht verdrehten Buchstaben wie in der App; verkleinert sich, bis er passt */
function drawToyTitle(ctx: CanvasRenderingContext2D, pal: Palette, text: string, x: number, y: number, max: number) {
  let size = 92;
  const measure = () => {
    ctx.font = `700 ${size}px ${FUN}`;
    return ctx.measureText(text).width + text.length * size * 0.02;
  };
  while (size > 48 && measure() > max) size -= 4;
  ctx.font = `700 ${size}px ${FUN}`;
  let cx = x;
  let n = 0;
  for (const ch of text) {
    const adv = ctx.measureText(ch).width + size * 0.02;
    if (ch !== ' ') {
      const c = pal.title[n % pal.title.length];
      ctx.save();
      ctx.translate(cx + adv / 2, y);
      ctx.rotate(((((n % 3) * 3 - 3) * Math.PI) / 180) * 1);
      if (pal.night) {
        ctx.shadowColor = c;
        ctx.shadowBlur = 22;
      } else {
        ctx.fillStyle = mix(c, '#ffffff', 0.45);
        ctx.fillText(ch, -adv / 2, 4);
      }
      ctx.fillStyle = c;
      ctx.fillText(ch, -adv / 2, 0);
      ctx.restore();
      n++;
    }
    cx += adv;
  }
}

function drawBoard(ctx: CanvasRenderingContext2D, pal: Palette, y: number) {
  const [top, mid, dark] = pal.wood;
  ctx.fillStyle = 'rgb(0 0 0 / 0.16)';
  ctx.fillRect(PAD - 18, y + BOARD_H, W - 2 * PAD + 36, 8);
  ctx.fillStyle = top;
  ctx.fillRect(PAD - 18, y, W - 2 * PAD + 36, 7);
  ctx.fillStyle = mid;
  ctx.fillRect(PAD - 18, y + 7, W - 2 * PAD + 36, 12);
  ctx.fillStyle = dark;
  ctx.fillRect(PAD - 18, y + 19, W - 2 * PAD + 36, BOARD_H - 19);
}

/** Schnee: eine Haube mit runden Zapfen, die über die Kante hängen (Schild und Regalbretter im Winter) */
function drawSnow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, depth: number, night: boolean) {
  ctx.save();
  ctx.shadowColor = night ? 'rgb(0 0 0 / 0.3)' : 'rgb(90 130 180 / 0.45)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  roundRect(ctx, x, y - depth * 0.55, w, depth, [depth * 0.6, depth * 0.6, 2, 2]);
  ctx.fill();
  // Zapfen in wechselnder Größe, kleine Hügel obendrauf
  let seed = Math.abs(Math.round(x + y)) || 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let cx = x + depth * 0.7; cx < x + w - depth * 0.4; cx += depth * (0.9 + rnd() * 0.9)) {
    const r = depth * (0.22 + rnd() * 0.24);
    ctx.beginPath();
    ctx.arc(cx, y + depth * 0.45, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let cx = x + depth; cx < x + w - depth; cx += depth * (1.6 + rnd() * 1.4)) {
    ctx.beginPath();
    ctx.ellipse(cx, y - depth * 0.5, depth * (0.7 + rnd() * 0.6), depth * 0.32, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();
}

/** Lichterkette unter der Markise (Advent): durchhängender Draht mit bunten Birnen */
function drawGarland(ctx: CanvasRenderingContext2D, y: number, night: boolean) {
  const span = W / 7;
  const sag = 34;
  const colors = ['#e3263b', '#2fb04f', '#f5c000', '#3d8bf0'];
  ctx.save();
  ctx.strokeStyle = '#324a36';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    ctx.moveTo(i * span, y);
    ctx.quadraticCurveTo(i * span + span / 2, y + sag, (i + 1) * span, y);
  }
  ctx.stroke();
  let k = 0;
  for (let i = 0; i < 7; i++) {
    for (const tt of [0.25, 0.75]) {
      const bx = i * span + tt * span;
      const by = y + 2 * tt * (1 - tt) * sag;
      const c = colors[k++ % colors.length];
      ctx.fillStyle = '#283a2c';
      ctx.fillRect(bx - 5, by - 2, 10, 9);
      ctx.save();
      if (night) {
        ctx.shadowColor = c;
        ctx.shadowBlur = 22;
      }
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(bx, by + 18, 9, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgb(255 255 255 / 0.6)';
      ctx.beginPath();
      ctx.ellipse(bx - 3, by + 13, 2.6, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Karneval: Bogen aus Luftschlangen unter der Markise, dazwischen hängende Locken */
function drawStreamers(ctx: CanvasRenderingContext2D, y: number) {
  const n = 9;
  const span = W / n;
  const colors = ['#e3263b', '#e0a800', '#1a62c2', '#23883f', '#c84bd6'];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ee7d14';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    ctx.moveTo(i * span, y);
    ctx.quadraticCurveTo(i * span + span / 2, y + 26, (i + 1) * span, y);
  }
  ctx.stroke();
  for (let i = 0; i <= n; i++) {
    const x = i * span;
    const loops = 3 + (i % 3);
    ctx.strokeStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(x, y);
    let yy = y;
    for (let k = 0; k < loops; k++) {
      const dir = k % 2 ? -1 : 1;
      ctx.bezierCurveTo(x + dir * 16, yy + 3, x + dir * 16, yy + 17, x, yy + 19);
      yy += 19;
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Ramadan: Kette mit Laternen, Mondsicheln und Sternen; nachts leuchten die Laternen */
function drawLanterns(ctx: CanvasRenderingContext2D, y: number, night: boolean) {
  const n = 7;
  const span = W / n;
  const sag = 30;
  const glass = ['#ffc94a', '#ff8a5c'];
  ctx.save();
  ctx.strokeStyle = '#8a6a2a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    ctx.moveTo(i * span, y);
    ctx.quadraticCurveTo(i * span + span / 2, y + sag, (i + 1) * span, y);
  }
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    for (const tt of [0.25, 0.75]) {
      const x = i * span + tt * span;
      const top = y + 2 * tt * (1 - tt) * sag;
      ctx.strokeStyle = '#8a6a2a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + 10);
      ctx.stroke();
      if (tt === 0.25) {
        // Laterne: Dach, Glas mit Rahmen, Spitze
        ctx.fillStyle = '#e0a800';
        ctx.beginPath();
        ctx.moveTo(x - 15, top + 24);
        ctx.lineTo(x, top + 10);
        ctx.lineTo(x + 15, top + 24);
        ctx.fill();
        ctx.save();
        if (night) {
          ctx.shadowColor = '#ffc94a';
          ctx.shadowBlur = 28;
        }
        ctx.fillStyle = glass[i % 2];
        roundRect(ctx, x - 14, top + 24, 28, 38, 6);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = '#b8860b';
        ctx.lineWidth = 3;
        roundRect(ctx, x - 14, top + 24, 28, 38, 6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, top + 26);
        ctx.lineTo(x, top + 60);
        ctx.moveTo(x - 13, top + 43);
        ctx.lineTo(x + 13, top + 43);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#e0a800';
        ctx.beginPath();
        ctx.moveTo(x - 11, top + 62);
        ctx.lineTo(x + 11, top + 62);
        ctx.lineTo(x, top + 74);
        ctx.fill();
      } else {
        // abwechselnd Mondsichel und Stern
        ctx.save();
        if (night) {
          ctx.shadowColor = '#ffd35a';
          ctx.shadowBlur = 16;
        }
        ctx.fillStyle = '#f5c000';
        ctx.beginPath();
        if (i % 2 === 0) {
          // Mondsichel: Kreis, aus dem ein versetzter Kreis ausgespart ist
          ctx.arc(x, top + 26, 15, 0, Math.PI * 2);
          ctx.clip();
          ctx.beginPath();
          ctx.rect(x - 20, top + 6, 40, 40);
          ctx.arc(x + 7, top + 21, 12.5, 0, Math.PI * 2);
          ctx.fill('evenodd');
        } else {
          for (let k = 0; k < 10; k++) {
            const r = k % 2 ? 6.5 : 15;
            const a = -Math.PI / 2 + (k * Math.PI) / 5;
            ctx.lineTo(x + Math.cos(a) * r, top + 26 + Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function drawBox(
  ctx: CanvasRenderingContext2D,
  pal: Palette,
  s: BrickSet,
  m: Manufacturer,
  img: ImageBitmap | null,
  x: number,
  y: number,
  tilt: number,
) {
  ctx.save();
  ctx.translate(x + BOX_W / 2, y + BOX_H);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.translate(-BOX_W / 2, -BOX_H);
  const body = mix(m.color, '#000000', 0.88);
  // Schatten und Licht von oben
  ctx.save();
  ctx.shadowColor = pal.night ? 'rgb(255 200 112 / 0.55)' : 'rgb(0 0 0 / 0.18)';
  ctx.shadowBlur = pal.night ? 30 : 16;
  ctx.shadowOffsetY = pal.night ? -6 : 6;
  ctx.fillStyle = body;
  roundRect(ctx, 0, 0, BOX_W, BOX_H, 22);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgb(0 0 0 / 0.22)';
  roundRect(ctx, 0, BOX_H - 10, BOX_W, 10, [0, 0, 22, 22]);
  ctx.fill();
  ctx.fillStyle = 'rgb(255 255 255 / 0.16)';
  ctx.fillRect(16, 3, BOX_W - 32, 3);
  if (luminance(m.color) < 0.03) {
    ctx.strokeStyle = 'rgb(255 255 255 / 0.22)';
    ctx.lineWidth = 2;
    roundRect(ctx, 1, 1, BOX_W - 2, BOX_H - 2, 21);
    ctx.stroke();
  }

  // Deckel: Hersteller und Nummer
  ctx.fillStyle = luminance(m.color) > 0.45 ? '#1d1a16' : '#ffffff';
  ctx.font = `700 21px ${FUN}`;
  ctx.textBaseline = 'middle';
  const nr = s.setNumber ? s.setNumber.slice(0, 14) : '';
  const nrW = nr ? ctx.measureText(nr).width : 0;
  ctx.fillText(wrapText((v) => ctx.measureText(v).width, m.name.toUpperCase(), BOX_W - 48 - nrW, 1)[0] ?? '', 18, 27);
  if (nr) ctx.fillText(nr, BOX_W - 16 - nrW, 27);
  ctx.textBaseline = 'alphabetic';

  // Fenster mit Foto oder gezeichnetem Stein
  const win = { x: 12, y: 50, w: BOX_W - 24, h: WIN_H };
  ctx.save();
  roundRect(ctx, win.x, win.y, win.w, win.h, 14);
  ctx.clip();
  if (img) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(win.x, win.y, win.w, win.h);
    const sc = Math.min((win.w - 12) / img.width, (win.h - 12) / img.height);
    const w = img.width * sc;
    const hh = img.height * sc;
    ctx.drawImage(img, win.x + (win.w - w) / 2, win.y + (win.h - hh) / 2, w, hh);
  } else {
    ctx.fillStyle = pal.night ? mix(m.color, '#1e2752', 0.16) : mix(m.color, '#ffffff', 0.1);
    ctx.fillRect(win.x, win.y, win.w, win.h);
    drawBrick(ctx, m.color, win.x + win.w / 2, win.y + win.h / 2 + 4, 150);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgb(0 0 0 / 0.1)';
  ctx.lineWidth = 3;
  roundRect(ctx, win.x + 1.5, win.y + 1.5, win.w - 3, win.h - 3, 13);
  ctx.stroke();

  // Etikett: Name und Teile
  const lab = { x: 12, y: win.y + win.h + 8, w: BOX_W - 24, h: BOX_H - win.y - win.h - 8 - 18 };
  ctx.fillStyle = pal.label;
  roundRect(ctx, lab.x, lab.y, lab.w, lab.h, 12);
  ctx.fill();
  ctx.fillStyle = pal.labelInk;
  ctx.font = `600 27px ${FUN}`;
  const lines = wrapText((v) => ctx.measureText(v).width, s.name, lab.w - 28, 2);
  lines.forEach((l, k) => ctx.fillText(l, lab.x + 14, lab.y + 36 + k * 31));
  if (s.pieces) {
    ctx.fillStyle = pal.labelMuted;
    ctx.font = `500 21px ${SANS}`;
    ctx.fillText(t('{0} Teile', [nf.format(s.pieces)]), lab.x + 14, lab.y + lab.h - 14);
  }

  // Status-Schildchen, schräg an der Schachtel
  const [bg, ink] = TAG[s.status] ?? TAG.ovp;
  const label = TAG_TEXT[s.status] ?? '';
  if (label) {
    ctx.save();
    ctx.translate(BOX_W - 8, 62);
    ctx.rotate((9 * Math.PI) / 180);
    ctx.font = `700 20px ${FUN}`;
    const tw = ctx.measureText(label).width + 30;
    ctx.shadowColor = 'rgb(0 0 0 / 0.25)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-tw + 10, -16);
    ctx.lineTo(12, -16);
    ctx.quadraticCurveTo(18, -16, 18, -10);
    ctx.lineTo(18, 10);
    ctx.quadraticCurveTo(18, 16, 12, 16);
    ctx.lineTo(-tw + 10, 16);
    ctx.lineTo(-tw - 4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = pal.night ? '#182044' : '#ffffff';
    ctx.beginPath();
    ctx.arc(-tw + 6, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, -tw + 16, 1);
    ctx.restore();
  }
  ctx.restore();
}

interface ShelfPart {
  /** Hersteller dieses Abschnitts; fehlt beim Feld „+ weitere Sets“ */
  group?: { m: Manufacturer; sets: BrickSet[] };
  sets: BrickSet[];
  col: number;
  n: number;
}

/**
 * Hersteller auf Regalreihen zu je drei Schachteln verteilen. Große Hersteller füllen ganze Reihen;
 * kleine (bis drei Sets) kommen in die erste Reihe mit genug Platz – so bleibt kein Brett halb leer.
 */
export function packShelves(groups: { m: Manufacturer; sets: BrickSet[] }[], more: number): { used: number; parts: ShelfPart[] }[] {
  const rows: { used: number; parts: ShelfPart[] }[] = [];
  const place = (part: Omit<ShelfPart, 'col'>, firstFit: boolean) => {
    let row = firstFit ? rows.find((r) => COLS - r.used >= part.n) : undefined;
    if (!row) {
      row = { used: 0, parts: [] };
      rows.push(row);
    }
    row.parts.push({ ...part, col: row.used });
    row.used += part.n;
  };
  for (const g of groups) {
    if (g.sets.length <= COLS) {
      place({ group: g, sets: g.sets, n: g.sets.length }, true);
      continue;
    }
    for (let i = 0; i < g.sets.length; i += COLS) {
      const chunk = g.sets.slice(i, i + COLS);
      place({ group: i === 0 ? g : { ...g, sets: [] }, sets: chunk, n: chunk.length }, false);
    }
  }
  if (more) place({ sets: [], n: 1 }, true);
  return rows;
}

/** Schild eines Herstellers über seinen Schachteln (Name in der Herstellerfarbe und Anzahl) */
function drawShelfSign(ctx: CanvasRenderingContext2D, pal: Palette, m: Manufacturer, count: number, x: number, y: number, max: number) {
  if (!count) return;
  ctx.font = `700 30px ${FUN}`;
  const name = wrapText((v) => ctx.measureText(v).width, m.name, Math.min(max, BOX_W) - 40, 1)[0] ?? m.name;
  const nameW = ctx.measureText(name).width;
  ctx.save();
  ctx.translate(x, y + 8);
  ctx.rotate((-1.5 * Math.PI) / 180);
  ctx.fillStyle = m.color;
  roundRect(ctx, 0, 0, nameW + 36, 50, 12);
  ctx.fill();
  ctx.fillStyle = 'rgb(0 0 0 / 0.2)';
  roundRect(ctx, 0, 44, nameW + 36, 6, [0, 0, 12, 12]);
  ctx.fill();
  if (luminance(m.color) < 0.03) {
    ctx.strokeStyle = 'rgb(255 255 255 / 0.3)';
    ctx.lineWidth = 2;
    roundRect(ctx, 1, 1, nameW + 34, 48, 11);
    ctx.stroke();
  }
  ctx.fillStyle = luminance(m.color) > 0.45 ? '#1d1a16' : '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 18, 24);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
  const label = count === 1 ? t('1 Set') : t('{0} Sets', [nf.format(count)]);
  ctx.font = `500 24px ${SANS}`;
  if (nameW + 56 + ctx.measureText(label).width <= max) {
    ctx.fillStyle = pal.muted;
    ctx.fillText(label, x + nameW + 52, y + 41);
  }
}

export async function renderShelfImage(opts: {
  sets: BrickSet[];
  brand: (id: string) => Manufacturer;
  getFile: (id: string) => Promise<Blob | undefined>;
  title?: string;
}): Promise<Blob> {
  const pal = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? NIGHT : DAY;
  const fest = currentFeasts();
  const advent = fest.feasts.includes('advent');
  const carnival = fest.feasts.includes('karneval');
  const ramadan = fest.feasts.includes('ramadan');
  const snowy = advent || fest.season === 'winter';
  const all = opts.sets;
  const shown = all.length > MAX_SHARE_SETS ? all.slice(0, MAX_SHARE_SETS - 1) : all;
  const more = all.length - shown.length;

  // Ein Regal je Hersteller, in der Reihenfolge der Sammlung
  const groups: { m: Manufacturer; sets: BrickSet[] }[] = [];
  for (const s of shown) {
    const g = groups.find((x) => x.m.id === s.manufacturerId);
    if (g) g.sets.push(s);
    else groups.push({ m: opts.brand(s.manufacturerId), sets: [s] });
  }
  const rows = packShelves(groups, more);
  const H = HEAD_H + rows.length * ROW_H + FOOT_H;

  await Promise.all([document.fonts.load(`700 92px ${FUN}`), document.fonts.load(`600 27px ${FUN}`)]).catch(() => undefined);
  const [images, noppi] = await Promise.all([Promise.all(shown.map((s) => loadImage(s, opts.getFile))), noppiImage()]);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  drawBackdrop(ctx, pal, H, snowy);

  // Markise mit Bogenkante
  const AW = 84;
  const stripe = W / 14;
  ctx.save();
  ctx.shadowColor = 'rgb(0 0 0 / 0.22)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? pal.awningB : AWNING_RED;
    ctx.beginPath();
    ctx.arc(i * stripe + stripe / 2, AW, stripe / 2, 0, Math.PI);
    ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? pal.awningB : AWNING_RED;
    ctx.fillRect(i * stripe, 0, stripe, AW);
    ctx.beginPath();
    ctx.arc(i * stripe + stripe / 2, AW, stripe / 2, 0, Math.PI);
    ctx.fill();
  }
  const shade = ctx.createLinearGradient(0, 0, 0, AW);
  shade.addColorStop(0, 'rgb(255 255 255 / 0.16)');
  shade.addColorStop(0.5, 'rgb(255 255 255 / 0)');
  shade.addColorStop(1, 'rgb(0 0 0 / 0.12)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, AW);
  if (advent) drawGarland(ctx, AW + 6, pal.night);
  else if (carnival) drawStreamers(ctx, AW + 4);
  else if (ramadan) drawLanterns(ctx, AW + 6, pal.night);

  // Ladenschild an zwei Schnüren
  const sign = { x: PAD, y: 150, w: W - 2 * PAD, h: 236 };
  ctx.fillStyle = pal.string;
  ctx.fillRect(sign.x + 70, AW + 20, 6, sign.y - AW - 18);
  ctx.fillRect(sign.x + sign.w - 300, AW + 20, 6, sign.y - AW - 18);
  ctx.save();
  ctx.translate(sign.x + sign.w / 2, sign.y);
  ctx.rotate((-0.7 * Math.PI) / 180);
  ctx.translate(-sign.w / 2, 0);
  ctx.save();
  if (pal.night) {
    ctx.shadowColor = 'rgb(255 200 112 / 0.3)';
    ctx.shadowBlur = 60;
  }
  ctx.fillStyle = pal.night ? '#070a1c' : pal.signEdge;
  roundRect(ctx, 0, 8, sign.w, sign.h, 30);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = pal.sign;
  roundRect(ctx, 0, 0, sign.w, sign.h, 30);
  ctx.fill();
  ctx.strokeStyle = pal.signEdge;
  ctx.lineWidth = 5;
  ctx.stroke();
  if (pal.night) drawBulbs(ctx, 0, 0, sign.w, sign.h);
  if (snowy) drawSnow(ctx, 18, 0, sign.w - 36, 26, pal.night);

  drawToyTitle(ctx, pal, opts.title ?? t('Meine Sammlung'), 40, 112, sign.w - 40 - 250);

  const owned = all.length;
  const pieces = all.reduce((n, s) => n + (s.pieces ?? 0), 0);
  const brands = new Set(all.map((s) => s.manufacturerId)).size;
  let sx = 40;
  const sy = 156;
  sx += drawStatBrick(ctx, sx, sy, owned === 1 ? t('1 Set') : t('{0} Sets', [nf.format(owned)]), BRICKS[0], '#ffffff') + 16;
  if (pieces) sx += drawStatBrick(ctx, sx, sy, t('{0} Teile', [nf.format(pieces)]), BRICKS[2], '#ffffff') + 16;
  if (brands > 1) drawStatBrick(ctx, sx, sy, t('{0} Hersteller', [brands]), BRICKS[1], '#1d1a16');
  ctx.restore();

  // Noppi steht am Schild und winkt (nachts im Lichtkegel)
  if (noppi) {
    const nw = 230;
    const nh = (nw * 150) / 124;
    const nx = W - PAD - nw - 6;
    const ny = sign.y + sign.h - nh + 36;
    if (pal.night) {
      const g = ctx.createRadialGradient(nx + nw / 2, ny + nh - 8, 0, nx + nw / 2, ny + nh - 8, 150);
      g.addColorStop(0, 'rgb(255 200 112 / 0.4)');
      g.addColorStop(1, 'rgb(255 200 112 / 0)');
      ctx.fillStyle = g;
      ctx.fillRect(nx - 60, ny + nh - 120, nw + 120, 200);
    }
    ctx.drawImage(noppi, nx, ny, nw, nh);
  }

  // Regalreihen: kleine Hersteller teilen sich ein Brett, jeder mit eigenem Schild
  let boxNo = 0;
  rows.forEach((row, r) => {
    const rowY = HEAD_H + r * ROW_H;
    const boxY = rowY + SHELF_HEAD;
    const boardY = boxY + BOX_H;
    // nachts: Lampenleiste und Lichtkegel über dem Brett
    if (pal.night) {
      const cone = ctx.createRadialGradient(W / 2, boxY - 8, 10, W / 2, boxY - 8, 620);
      cone.addColorStop(0, 'rgb(255 200 112 / 0.24)');
      cone.addColorStop(1, 'rgb(255 200 112 / 0)');
      ctx.fillStyle = cone;
      ctx.fillRect(PAD - 18, boxY - 8, W - 2 * PAD + 36, BOX_H + BOARD_H);
      const led = ctx.createLinearGradient(PAD, 0, W - PAD, 0);
      led.addColorStop(0, 'rgb(255 216 148 / 0)');
      led.addColorStop(0.06, '#ffd894');
      led.addColorStop(0.5, '#fff2cc');
      led.addColorStop(0.94, '#ffd894');
      led.addColorStop(1, 'rgb(255 216 148 / 0)');
      ctx.save();
      ctx.shadowColor = 'rgb(255 200 112 / 0.8)';
      ctx.shadowBlur = 20;
      ctx.fillStyle = led;
      ctx.fillRect(PAD - 10, boxY - 14, W - 2 * PAD + 20, 5);
      ctx.restore();
    }
    drawBoard(ctx, pal, boardY);
    if (snowy) drawSnow(ctx, PAD - 18, boardY + 3, W - 2 * PAD + 36, 12, pal.night);
    for (const part of row.parts) {
      const x0 = PAD + part.col * (BOX_W + GAP);
      if (part.group) drawShelfSign(ctx, pal, part.group.m, part.group.sets.length, x0, rowY + 6, part.n * (BOX_W + GAP) - GAP);
      for (let k = 0; k < part.n; k++) {
        const x = x0 + k * (BOX_W + GAP);
        const s = part.sets[k];
        if (!s) {
          // „+ weitere Sets“ als offene, leere Schachtel
          ctx.fillStyle = pal.label;
          roundRect(ctx, x, boxY + 40, BOX_W, BOX_H - 40, 22);
          ctx.fill();
          ctx.setLineDash([14, 10]);
          ctx.strokeStyle = pal.muted;
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = pal.ink;
          ctx.textAlign = 'center';
          ctx.font = `700 76px ${FUN}`;
          ctx.fillText(`+${nf.format(more)}`, x + BOX_W / 2, boxY + 40 + (BOX_H - 40) / 2 + 10);
          ctx.font = `500 26px ${SANS}`;
          ctx.fillStyle = pal.muted;
          ctx.fillText(t('weitere Sets'), x + BOX_W / 2, boxY + 40 + (BOX_H - 40) / 2 + 56);
          ctx.textAlign = 'left';
          continue;
        }
        const img = images[shown.indexOf(s)];
        drawBox(ctx, pal, s, part.group!.m, img, x, boxY, [-1.4, 1, -0.6, 1.3, -1, 0.6][boxNo++ % 6]);
        img?.close();
      }
    }
  });

  drawFooter(ctx, pal, H);

  return new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error(t('Bild konnte nicht erstellt werden')))), 'image/png'),
  );
}

export interface ReviewImageData {
  year: number;
  sofar: boolean;
  newSets: number;
  newPieces: number;
  built: number;
  buildTime: string;
  /** Zusatzzeilen unten: Lieblingshersteller, größtes Set, Sticker (Farbe = Punkt davor) */
  lines: { text: string; color: string }[];
}

/** „Mein Jahr in Steinen“ als Bild (4:5): Jahreszahl aus großen Steinen, vier Kennzahl-Steine, Zusatzzeilen. */
export async function renderReviewImage(d: ReviewImageData): Promise<Blob> {
  const pal = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? NIGHT : DAY;
  const fest = currentFeasts();
  const snowy = fest.feasts.includes('advent') || fest.season === 'winter';
  const LINE_H = 58;
  const listH = d.lines.length ? 48 + d.lines.length * LINE_H : 0;
  const TILES_Y = 560;
  const TILE_H = 196;
  const TILE_GAP = 40;
  const listY = TILES_Y + 2 * TILE_H + TILE_GAP + 44;
  const H = listY + listH + (listH ? 24 : 0) + FOOT_H;

  await Promise.all([document.fonts.load(`700 92px ${FUN}`), document.fonts.load(`600 27px ${FUN}`)]).catch(() => undefined);
  const noppi = await noppiImage('happy');
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  drawBackdrop(ctx, pal, H, snowy);

  // Titel und Noppi
  const title = d.sofar ? t('Mein Jahr bisher') : t('Mein Jahr in Steinen');
  drawToyTitle(ctx, pal, title, PAD, 150, W - 2 * PAD - 230);
  if (noppi) ctx.drawImage(noppi, W - PAD - 220, 36, 220, 220);

  // Jahreszahl: ein großer Stein je Ziffer
  const digits = String(d.year).split('');
  const BW = 204;
  const BG = 26;
  const BH = 196;
  let bx = (W - (digits.length * BW + (digits.length - 1) * BG)) / 2;
  const by = 300;
  digits.forEach((ch, i) => {
    const c = BRICKS[i % BRICKS.length];
    const ink = c === '#f5c000' ? '#1d1a14' : '#ffffff';
    ctx.save();
    ctx.translate(bx + BW / 2, by + BH / 2);
    ctx.rotate((([-2, 1.5, -1, 2][i % 4] ?? 0) * Math.PI) / 180);
    ctx.translate(-BW / 2, -BH / 2);
    ctx.shadowColor = 'rgb(0 0 0 / 0.25)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = c;
    roundRect(ctx, 0, 0, BW, BH, 14);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    for (const sx of [BW * 0.28, BW * 0.72]) {
      roundRect(ctx, sx - 30, -16, 60, 20, [8, 8, 0, 0]);
      ctx.fill();
      ctx.fillStyle = 'rgb(255 255 255 / 0.25)';
      roundRect(ctx, sx - 22, -12, 16, 6, 3);
      ctx.fill();
      ctx.fillStyle = c;
    }
    ctx.fillStyle = 'rgb(0 0 0 / 0.18)';
    roundRect(ctx, 0, BH - 14, BW, 14, [0, 0, 14, 14]);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = `700 150px ${FUN}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, BW / 2, BH / 2 + 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (snowy) drawSnow(ctx, -4, -16, BW + 8, 22, pal.night);
    ctx.restore();
    bx += BW + BG;
  });

  // vier Kennzahlen als Steine
  const TW = (W - 2 * PAD - GAP) / 2;
  const tiles: [string, string, string][] = [
    [nf.format(d.newSets), d.newSets === 1 ? t('neues Set') : t('neue Sets'), '#d0182f'],
    [nf.format(d.newPieces), t('neue Teile'), '#1a62c2'],
    [nf.format(d.built), d.built === 1 ? t('Set fertig gebaut') : t('Sets fertig gebaut'), '#f5c000'],
    [d.buildTime, t('mit der Anleitung gebaut'), '#23883f'],
  ];
  tiles.forEach(([value, label, c], i) => {
    const x = PAD + (i % 2) * (TW + GAP);
    const y = TILES_Y + Math.floor(i / 2) * (TILE_H + TILE_GAP);
    const ink = c === '#f5c000' ? '#1d1a14' : '#ffffff';
    ctx.fillStyle = c;
    for (let sx = x + 26; sx + 46 <= x + TW - 14; sx += 70) {
      roundRect(ctx, sx, y - 14, 46, 18, [7, 7, 0, 0]);
      ctx.fill();
    }
    ctx.save();
    ctx.shadowColor = 'rgb(0 0 0 / 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    roundRect(ctx, x, y, TW, TILE_H, 14);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgb(0 0 0 / 0.18)';
    roundRect(ctx, x, y + TILE_H - 12, TW, 12, [0, 0, 14, 14]);
    ctx.fill();
    ctx.fillStyle = ink;
    let size = 88;
    ctx.font = `700 ${size}px ${FUN}`;
    while (size > 44 && ctx.measureText(value).width > TW - 56) ctx.font = `700 ${(size -= 4)}px ${FUN}`;
    ctx.fillText(value, x + 28, y + 104);
    ctx.font = `500 30px ${SANS}`;
    ctx.globalAlpha = 0.9;
    ctx.fillText(fitText(ctx, label, TW - 56), x + 28, y + 154);
    ctx.globalAlpha = 1;
  });

  // Zusatzzeilen auf einem Schild
  if (d.lines.length) {
    ctx.save();
    ctx.shadowColor = 'rgb(0 0 0 / 0.16)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = pal.label;
    roundRect(ctx, PAD, listY, W - 2 * PAD, listH, 22);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = pal.night ? pal.signEdge : 'rgb(0 0 0 / 0.08)';
    ctx.lineWidth = 3;
    roundRect(ctx, PAD, listY, W - 2 * PAD, listH, 22);
    ctx.stroke();
    d.lines.forEach((l, i) => {
      const y = listY + 24 + i * LINE_H + LINE_H / 2;
      ctx.fillStyle = l.color;
      roundRect(ctx, PAD + 30, y - 13, 26, 26, 6);
      ctx.fill();
      ctx.fillStyle = pal.labelInk;
      ctx.font = `500 32px ${SANS}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(fitText(ctx, l.text, W - 2 * PAD - 110), PAD + 76, y + 1);
      ctx.textBaseline = 'alphabetic';
    });
  }

  drawFooter(ctx, pal, H);
  return new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error(t('Bild konnte nicht erstellt werden')))), 'image/png'),
  );
}

/** Bild weitergeben: auf dem Handy über „Teilen“, sonst als Download. */
export async function sharePng(blob: Blob, fileName: string, title: string): Promise<'geteilt' | 'gespeichert'> {
  const file = new File([blob], `${fileName}.png`, { type: 'image/png' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') throw e;
    }
    return 'geteilt';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return 'gespeichert';
}
