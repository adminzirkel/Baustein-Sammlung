// Silvester (31. Dezember und 1. Januar): Feuerwerk aus kleinen Steinen über dem Laden.
// Raketen startet man über die Karte auf der Startseite oder mit einem Tipp auf die Markise.
// Beim ersten Öffnen am Tag steigen von selbst ein paar Raketen auf (nicht im Design „Klar“).
// Ohne Bewegung erscheint statt der fliegenden Rakete nur kurz ein stehendes Feuerwerk.
// Dieselbe Leinwand wirft im Karneval Konfetti aus kleinen Platten (blastConfetti).
import { useEffect } from 'preact/hooks';
import { afterEntrance } from '../lib/entrance';
import { now, useFeasts } from '../lib/feasts';
import { motionOn, readLook } from '../lib/look';
import { countEvent } from '../lib/stickers';

import { t } from '../i18n';

const COLORS = ['#e3263b', '#f5c000', '#1a62c2', '#23883f', '#ee7d14', '#c84bd6', '#21b5c9'];
const GRAVITY = 110;

interface Rocket {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  color: string;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  rot: number;
  vr: number;
  /** Funkenspur der Rakete: klein, ohne Noppe, ohne Schwerkraft */
  trail?: boolean;
  /** Konfetti: flache 1x2-Platte, die beim Fallen taumelt und hin und her pendelt */
  plate?: boolean;
  wob?: number;
}

let canvas: HTMLCanvasElement | null = null;
let raf = 0;
let last = 0;
const rockets: Rocket[] = [];
const sparks: Spark[] = [];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const night = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;

function resize() {
  if (!canvas) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}

function ensureCanvas(): HTMLCanvasElement {
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.className = 'fireworks';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  resize();
  window.addEventListener('resize', resize);
  return canvas;
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
  window.removeEventListener('resize', resize);
  canvas?.remove();
  canvas = null;
}

function burst(x: number, y: number, color: string, still: boolean) {
  const plain = readLook() === 'klar';
  const n = plain ? 18 : 30;
  const second = pick(COLORS.filter((c) => c !== color));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(-0.12, 0.12);
    const v = rnd(110, 190);
    const r = still ? rnd(34, 62) : 0;
    sparks.push({
      x: x + Math.cos(a) * r,
      y: y + Math.sin(a) * r,
      vx: still ? 0 : Math.cos(a) * v,
      vy: still ? 0 : Math.sin(a) * v,
      life: still ? 1.3 : rnd(1.1, 1.6),
      max: still ? 1.3 : 1.6,
      color: i % 4 === 3 && !plain ? second : color,
      size: rnd(5, 7.5),
      rot: rnd(0, Math.PI),
      vr: still ? 0 : rnd(-6, 6),
    });
  }
  // kleiner innerer Ring in der Zweitfarbe
  if (!plain)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const v = rnd(45, 70);
      sparks.push({
        x: x + (still ? Math.cos(a) * 18 : 0),
        y: y + (still ? Math.sin(a) * 18 : 0),
        vx: still ? 0 : Math.cos(a) * v,
        vy: still ? 0 : Math.sin(a) * v,
        life: still ? 1.1 : rnd(0.8, 1.1),
        max: 1.1,
        color: '#ffe9a6',
        size: 3.5,
        rot: 0,
        vr: 0,
      });
    }
}

/** ein Stein mit Noppe; nachts mit Leuchten, tagsüber mit dunklem Rand, damit er auf hellem Grund sichtbar ist */
function drawBrick(ctx: CanvasRenderingContext2D, s: Spark, alpha: number, glow: boolean) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rot);
  if (glow) {
    ctx.shadowColor = s.color;
    ctx.shadowBlur = 8;
  }
  ctx.fillStyle = s.color;
  const h = s.size;
  ctx.fillRect(-h / 2, -h / 2, h, h);
  if (!s.trail && h > 4) {
    ctx.fillRect(-h / 4, -h / 2 - h / 3, h / 2, h / 3);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgb(255 255 255 / 0.35)';
    ctx.fillRect(-h / 2, -h / 2, h, h / 4);
  }
  if (!glow) {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgb(0 0 0 / 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-h / 2, -h / 2, h, h);
  }
  ctx.restore();
}

/** Konfetti-Platte: dreht sich um die Längsachse (wird dabei schmaler), mit zwei Noppen */
function drawPlate(ctx: CanvasRenderingContext2D, s: Spark, alpha: number, glow: boolean) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rot);
  ctx.scale(1, Math.max(0.18, Math.abs(Math.cos(s.rot * 1.7 + (s.wob ?? 0)))));
  if (glow) {
    ctx.shadowColor = s.color;
    ctx.shadowBlur = 6;
  }
  const w = s.size * 1.9;
  const h = s.size * 0.85;
  ctx.fillStyle = s.color;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgb(255 255 255 / 0.4)';
  ctx.fillRect(-w / 2 + w * 0.14, -h / 2 - h * 0.32, w * 0.24, h * 0.32);
  ctx.fillRect(w / 2 - w * 0.38, -h / 2 - h * 0.32, w * 0.24, h * 0.32);
  if (!glow) {
    ctx.strokeStyle = 'rgb(0 0 0 / 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
  }
  ctx.restore();
}

function frame(ts: number) {
  if (!canvas) return;
  const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
  last = ts;
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / window.innerWidth;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  const glow = night();

  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.t += dt;
    const p = Math.min(1, r.t / r.dur);
    const e = 1 - Math.pow(1 - p, 2.2);
    const x = r.sx + (r.tx - r.sx) * e;
    const y = r.sy + (r.ty - r.sy) * e;
    sparks.push({
      x: x + rnd(-1.5, 1.5),
      y: y + 6,
      vx: rnd(-12, 12),
      vy: rnd(10, 40),
      life: 0.4,
      max: 0.4,
      color: '#ffd76a',
      size: 2.5,
      rot: 0,
      vr: 0,
      trail: true,
    });
    // die Rakete: ein schmaler 1x2-Stein, der nach oben zeigt
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(r.ty - r.sy, r.tx - r.sx) + Math.PI / 2);
    if (glow) {
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = r.color;
    ctx.fillRect(-3, -6, 6, 12);
    ctx.fillRect(-1.5, -8.5, 3, 2.5);
    ctx.restore();
    if (p >= 1) {
      rockets.splice(i, 1);
      burst(r.tx, r.ty, r.color, false);
    }
  }

  const drag = Math.pow(0.32, dt);
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life -= dt;
    if (s.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    if (!s.trail) s.vy += GRAVITY * dt;
    s.vx *= drag;
    s.vy *= drag;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.rot += s.vr * dt;
    const a = Math.min(1, (s.life / s.max) * 1.6);
    if (s.plate) {
      // Pendeln beim Herabsegeln
      if (s.vx || s.vy) s.x += Math.sin(s.life * 4 + (s.wob ?? 0)) * 22 * dt;
      drawPlate(ctx, s, a, glow);
    } else drawBrick(ctx, s, a, glow);
  }

  if (!rockets.length && !sparks.length) stop();
  else raf = requestAnimationFrame(frame);
}

function start() {
  ensureCanvas();
  if (!raf) {
    last = 0;
    raf = requestAnimationFrame(frame);
  }
}

/** Rakete starten (von einem Punkt aus, sonst vom unteren Rand); `byUser` zählt für den Sticker */
export function launchRocket(from?: { x: number; y: number }, byUser = false) {
  if (byUser) countEvent('raketen');
  const W = window.innerWidth;
  const H = window.innerHeight;
  const sx = from?.x ?? W * rnd(0.2, 0.8);
  const sy = from?.y ?? H * 0.7;
  const tx = Math.min(W * 0.88, Math.max(W * 0.12, sx + rnd(-0.22, 0.22) * W));
  const ty = Math.max(40, Math.min(sy - 120, H * rnd(0.1, 0.28)));
  const color = pick(COLORS);
  if (!motionOn()) burst(tx, ty, color, true);
  else rockets.push({ sx, sy, tx, ty, t: 0, dur: rnd(0.8, 1.05), color });
  start();
}

/** Konfetti aus kleinen Platten werfen. `angle` ist die Wurfrichtung in Grad (−90 nach oben, 90 nach unten),
 *  `spread` die Streuung; `byUser` zählt für den geheimen Sticker. Ohne Bewegung liegt es kurz still da. */
export function blastConfetti(from: { x: number; y: number }, byUser = false, angle = -90, spread = 70, speed = 1) {
  if (byUser) countEvent('konfetti');
  const plain = readLook() === 'klar';
  const n = plain ? 26 : 48;
  const still = !motionOn();
  for (let i = 0; i < n; i++) {
    const a = ((angle + rnd(-spread / 2, spread / 2)) * Math.PI) / 180;
    const v = rnd(260, 620) * speed;
    const r = still ? rnd(20, 90) : 0;
    sparks.push({
      x: from.x + Math.cos(a) * r,
      y: from.y + Math.sin(a) * r,
      vx: still ? 0 : Math.cos(a) * v,
      vy: still ? 0 : Math.sin(a) * v,
      life: still ? 1.4 : rnd(2.4, 3.4),
      max: still ? 1.4 : 3.4,
      color: COLORS[i % COLORS.length],
      size: rnd(5, 7),
      rot: rnd(0, Math.PI * 2),
      vr: still ? 0 : rnd(-7, 7),
      plate: true,
      wob: rnd(0, Math.PI * 2),
    });
  }
  start();
}

const SHOW_KEY = 'bs-feuerwerk';

/** Karte auf der Startseite: Raketen starten, beim ersten Öffnen des Tages ein kleines Feuerwerk */
export function SilvesterCard() {
  const fs = useFeasts();
  const on = fs.feasts.includes('silvester');
  useEffect(() => {
    if (!on || readLook() === 'klar' || !motionOn()) return;
    const d = now();
    const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    try {
      if (localStorage.getItem(SHOW_KEY) === today) return;
      localStorage.setItem(SHOW_KEY, today);
    } catch {
      return;
    }
    let alive = true;
    const timers: number[] = [];
    void afterEntrance().then(() => {
      if (!alive) return;
      for (let i = 0; i < 4; i++) timers.push(window.setTimeout(() => launchRocket(), 300 + i * 520));
    });
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [on]);
  if (!on) return null;
  const newYear = now().getMonth() === 0;
  return (
    <div class="nye-card">
      <span class="nye-text">
        <b>{newYear ? t('Frohes neues Jahr!') : t('Guten Rutsch!')}</b>
        <span>{t('Starte ein Feuerwerk aus Steinen über dem Laden.')}</span>
      </span>
      <button
        class="btn nye-btn"
        onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          launchRocket({ x: r.left + r.width / 2, y: r.top }, true);
        }}
      >
        {t('Rakete starten')}
      </button>
    </div>
  );
}
