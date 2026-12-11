import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Manufacturer } from '../data/manufacturers';

import { t } from '../i18n';

// --- Symbole (eigene SVG-Pfade, 24×24) ---
const PATHS: Record<string, string> = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  prev: 'M15 5l-7 7 7 7',
  menu: 'M5 7h14M5 12h14M5 17h14',
  more: 'M12 6.5v.01M12 12v.01M12 17.5v.01',
  search: 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4-4',
  close: 'M6 6l12 12M18 6L6 18',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  trash: 'M5 7h14M10 11v6M14 11v6M7 7l1 12h8l1-12M9 7V4h6v3',
  book: 'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h10',
  play: 'M8 5l11 7-11 7V5z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4V8zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  factory: 'M3 20V10l6 4V10l6 4V6h6v14H3z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 7.5 4 7 3 10l2 1v2l-2 1 1 3 2-.5 1.5 1.5-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1v-2z',
  page: 'M6 3h9l4 4v14H6V3zM15 3v4h4',
  steps: 'M4 18h4v-4h4v-4h4V6h4',
  fullscreen: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  check: 'M5 12l5 5 9-10',
  crop: 'M6 2v16h16M2 6h16v16',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M3 3l18 18M10.6 6.1A9.9 9.9 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.6 6.6C3.8 8.3 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.3-1',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z',
  download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  cloud: 'M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9H7z',
  key: 'M14 10a4 4 0 1 0-3.5 4L9 15.5V18H6.5v2.5H4V18l6.1-6.1M15.5 8.5h.01',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  paste: 'M9 4h6v3H9zM9 5.5H6v15h12v-15h-3M9 12h6M9 16h4',
  alert: 'M12 3l9.5 17h-19zM12 10v4M12 17.5h.01',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  restart: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  brick: 'M3 11h18v8H3zM6 11V8h4v3M14 11V8h4v3',
  barcode: 'M3 7V4h3M18 4h3v3M21 17v3h-3M6 20H3v-3M7 8v8M10 8v8M13 8v8M17 8v8',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  pin: 'M12 21s-6-5.5-6-11a6 6 0 1 1 12 0c0 5.5-6 11-6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  sort: 'M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4',
  tag: 'M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01',
  cart: 'M3 4h2l2.4 11h10.2L20 8H6.2M10 20h.01M17 20h.01',
  share: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
};

export function Icon({ name, size = 22 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg
      class="ic"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

export function BrandBadge({ m, large }: { m: Manufacturer; large?: boolean }) {
  return (
    <span class={'brand' + (large ? ' brand-lg' : '')} style={{ '--brand': m.color }} title={m.name}>
      {m.short}
    </span>
  );
}

const STUDS = [
  [60, 30],
  [40, 40],
  [80, 40],
  [60, 50],
];

/** Gezeichneter 2x2-Stein in der Farbe des Herstellers, wenn ein Set kein Bild hat */
export function BrickArt({ color, size = 88 }: { color: string; size?: number }) {
  return (
    <svg class="brick-art" viewBox="0 0 120 100" width={size} height={Math.round((size * 100) / 120)} style={{ '--brand': color }} aria-hidden="true">
      <path class="ba-l" d="M20 40L60 60V86L20 66Z" />
      <path class="ba-r" d="M60 60L100 40V66L60 86Z" />
      <path class="ba-t" d="M60 20L100 40L60 60L20 40Z" />
      {STUDS.map(([x, y]) => (
        <g>
          <path class="ba-l" d={`M${x - 9} ${y - 5}V${y}A9 4.5 0 0 0 ${x + 9} ${y}V${y - 5}Z`} />
          <ellipse class="ba-t" cx={x} cy={y - 5} rx="9" ry="4.5" />
        </g>
      ))}
    </svg>
  );
}

export function Progress({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div class="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: pct + '%' }} />
    </div>
  );
}

export function TopBar(props: { title: ComponentChildren; onBack?: () => void; actions?: ComponentChildren }) {
  return (
    <header class="topbar">
      {props.onBack && (
        <button class="icon-btn" onClick={props.onBack} aria-label={t('Zurück')}>
          <Icon name="back" />
        </button>
      )}
      <h1 class="topbar-title">{props.title}</h1>
      <div class="topbar-actions">{props.actions}</div>
    </header>
  );
}

// --- Dialoge und Hinweise (die Browser-Dialoge sind in der Vorschau gesperrt) ---
interface DialogState {
  title: string;
  text?: string;
  confirm: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}
let showDialog: ((d: DialogState) => void) | null = null;
export interface ToastAction {
  label: string;
  run: () => void | Promise<void>;
}
interface ToastState {
  text: string;
  action?: ToastAction;
  tag?: string;
}
let showToast: ((t: ToastState) => void) | null = null;
let hideTagged: ((tag: string) => void) | null = null;

export function confirmDialog(opts: { title: string; text?: string; confirm?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    if (!showDialog) return resolve(false);
    showDialog({ confirm: t('OK'), ...opts, resolve });
  });
}

/** Kurzer Hinweis unten; mit `action` (z. B. „Rückgängig“) bleibt er länger stehen. */
export function toast(text: string, action?: ToastAction, tag?: string) {
  showToast?.({ text, action, tag });
}

/** Blendet einen Hinweis mit diesem Kennzeichen aus (z. B. wenn man sein Ziel schon geöffnet hat). */
export function hideToast(tag: string) {
  hideTagged?.(tag);
}

export function Overlays() {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [msg, setMsg] = useState<ToastState | null>(null);
  useEffect(() => {
    showDialog = setDialog;
    let timer: number | undefined;
    showToast = (t) => {
      setMsg(t);
      clearTimeout(timer);
      timer = window.setTimeout(() => setMsg(null), t.action ? 8000 : 3200);
    };
    hideTagged = (tag) => setMsg((m) => (m && m.tag === tag ? null : m));
    return () => {
      showDialog = null;
      showToast = null;
      hideTagged = null;
    };
  }, []);
  const close = (ok: boolean) => {
    dialog?.resolve(ok);
    setDialog(null);
  };
  return (
    <>
      {dialog && (
        <div class="scrim" onClick={() => close(false)}>
          <div class="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>{dialog.title}</h2>
            {dialog.text && <p>{dialog.text}</p>}
            <div class="dialog-actions">
              <button class="btn btn-ghost" onClick={() => close(false)}>{t('Abbrechen')}</button>
              <button class={'btn ' + (dialog.danger ? 'btn-danger' : 'btn-primary')} onClick={() => close(true)}>
                {dialog.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
      {msg && (
        <div class={'toast' + (msg.action ? ' toast-action' : '')} role="status">
          <span>{msg.text}</span>
          {msg.action && (
            <button
              class="toast-btn"
              onClick={() => {
                const run = msg.action!.run;
                setMsg(null);
                void run();
              }}
            >
              {msg.action.label}
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function Sheet(props: { open: boolean; onClose: () => void; title: string; children: ComponentChildren }) {
  if (!props.open) return null;
  return (
    <div class="scrim scrim-bottom" onClick={props.onClose}>
      <div class="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div class="sheet-head">
          <h2>{props.title}</h2>
          <button class="icon-btn" onClick={props.onClose} aria-label={t('Schließen')}>
            <Icon name="close" />
          </button>
        </div>
        {props.children}
      </div>
    </div>
  );
}

export function Toggle(props: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="toggle">
      <span class="toggle-text">
        <span>{props.label}</span>
        {props.hint && <small>{props.hint}</small>}
      </span>
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange((e.target as HTMLInputElement).checked)} />
      <span class="toggle-track" aria-hidden="true" />
    </label>
  );
}

const BRICK_COLORS = ['var(--brick-red)', 'var(--brick-yellow)', 'var(--brick-blue)', 'var(--brick-green)'];

/** Kleine Reihe bunter Steine als Schmuck über Überschriften. */
export function BrickRow({ n = 4 }: { n?: number }) {
  return (
    <div class="brick-row" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span style={{ '--c': BRICK_COLORS[i % BRICK_COLORS.length] } as never} />
      ))}
    </div>
  );
}

/** Gestapelte Steine (Illustration für leere Ansichten). */
export function BrickStack({ size = 120 }: { size?: number }) {
  const brick = (x: number, y: number, w: number, fill: string, studs: number) => (
    <g>
      {Array.from({ length: studs }, (_, i) => (
        <rect x={x + 6 + (i * (w - 12)) / Math.max(1, studs - 1) - 5} y={y - 6} width="10" height="8" rx="2" fill={fill} />
      ))}
      <rect x={x} y={y} width={w} height="22" rx="4" fill={fill} />
      <rect x={x} y={y + 16} width={w} height="6" rx="3" fill="#000" opacity=".18" />
    </g>
  );
  return (
    <svg class="brick-stack" viewBox="0 0 120 96" width={size} height={size * 0.8} aria-hidden="true">
      {brick(18, 70, 84, 'var(--brick-blue)', 4)}
      {brick(30, 44, 60, 'var(--brick-yellow)', 3)}
      {brick(42, 18, 36, 'var(--brick-red)', 2)}
    </svg>
  );
}

/** Buchstabenfarben der Überschriften (passen zu hellem und dunklem Hintergrund). */
const TITLE_COLORS = ['var(--toy-red)', 'var(--toy-blue)', 'var(--toy-orange)', 'var(--toy-green)'];

/** Überschrift mit bunten, leicht verdrehten Buchstaben. */
export function ToyTitle({ text }: { text: string }) {
  let n = 0;
  return (
    <h1 class="toy-title" aria-label={text}>
      {text.split(' ').map((word) => (
        <span class="toy-word" aria-hidden="true">
          {[...word].map((ch) => {
            const i = n++;
            return (
              <span class="toy-letter" style={{ '--c': TITLE_COLORS[i % TITLE_COLORS.length], '--r': `${(i % 3) * 3 - 3}deg` } as never}>
                {ch}
              </span>
            );
          })}
        </span>
      ))}
    </h1>
  );
}
