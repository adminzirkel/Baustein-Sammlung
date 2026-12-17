// Foto zuschneiden: Rahmen verschieben, an Ecken und Kanten ziehen, Format wählen, drehen.
// Liefert ein verkleinertes JPEG (weißer Hintergrund statt Transparenz).
import { useEffect, useRef, useState } from 'preact/hooks';
import { dragCrop, fitAspect, initialCrop, isWhole, outputSize, type Handle, type Rect } from '../lib/crop';
import { Portal } from './Portal';
import { Icon, toast } from './ui';

import { t } from '../i18n';

/** Größe, auf die das Bild vor dem Zuschneiden verkleinert wird (spart Speicher auf dem Handy). */
const WORK_MAX = 2560;

const ASPECTS: { key: string; ratio: number | null; label: () => string }[] = [
  { key: 'frei', ratio: null, label: () => t('Frei') },
  { key: '1', ratio: 1, label: () => t('Quadrat') },
  { key: '43', ratio: 4 / 3, label: () => t('Quer 4:3') },
  { key: '34', ratio: 3 / 4, label: () => t('Hoch 3:4') },
];

const HANDLES_FREE: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const HANDLES_FIXED: Handle[] = ['nw', 'ne', 'se', 'sw'];

async function loadWork(src: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(src, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const s = Math.min(1, WORK_MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * s));
  c.height = Math.max(1, Math.round(bmp.height * s));
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

function rotated(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.height;
  c.height = src.width;
  const g = c.getContext('2d')!;
  g.translate(c.width, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(src, 0, 0);
  return c;
}

function toJpeg(src: HTMLCanvasElement, r: Rect, max: number): Promise<Blob> {
  const size = outputSize(r, max);
  const c = document.createElement('canvas');
  c.width = size.w;
  c.height = size.h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size.w, size.h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, size.w, size.h);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/jpeg', 0.86));
}

export interface CropperProps {
  /** Das Bild (Foto, Datei, geteiltes oder gefundenes Bild) */
  src: Blob;
  /** Längste Seite des Ergebnisses */
  max?: number;
  title?: string;
  /** Erklärung unter dem Titel, z. B. „Nur das Teil, möglichst groß“ */
  hint?: string;
  confirm?: string;
  onDone: (blob: Blob) => void;
  onCancel: () => void;
}

export function ImageCropper(props: CropperProps) {
  return (
    <Portal>
      <CropperView {...props} />
    </Portal>
  );
}

function CropperView({ src, max = 1400, title, hint, confirm, onDone, onCancel }: CropperProps) {
  const [work, setWork] = useState<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [aspect, setAspect] = useState('frei');
  const [rect, setRect] = useState<Rect>({ x: 0, y: 0, w: 1, h: 1 });
  const [busy, setBusy] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ handle: Handle; px: number; py: number; start: Rect; id: number } | null>(null);
  const ratio = ASPECTS.find((a) => a.key === aspect)?.ratio ?? null;

  useEffect(() => {
    let alive = true;
    loadWork(src)
      .then((c) => {
        if (!alive) return;
        setWork(c);
        setRect(initialCrop(c.width, c.height, null));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [src]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [work]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !work) return;
    c.width = work.width;
    c.height = work.height;
    c.getContext('2d')!.drawImage(work, 0, 0);
  }, [work]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onCancel]);

  if (failed) {
    return (
      <div class="cropper" role="dialog" aria-modal="true" aria-label={title ?? t('Bild zuschneiden')}>
        <div class="cropper-top">
          <h2>{title ?? t('Bild zuschneiden')}</h2>
        </div>
        <p class="cropper-msg">{t('Dieses Bild kann ich nicht öffnen. Bitte ein Foto als JPG, PNG oder WebP wählen.')}</p>
        <div class="cropper-actions">
          <button type="button" class="btn btn-primary" onClick={onCancel}>
            {t('Schließen')}
          </button>
        </div>
      </div>
    );
  }

  const iw = work?.width ?? 1;
  const ih = work?.height ?? 1;
  const scale = work && box.w && box.h ? Math.min(box.w / iw, box.h / ih) : 0;
  const dw = iw * scale;
  const dh = ih * scale;
  const minCrop = Math.max(24, 44 / (scale || 1));

  const chooseAspect = (key: string) => {
    setAspect(key);
    const r = ASPECTS.find((a) => a.key === key)?.ratio ?? null;
    if (r && work) setRect((cur) => fitAspect(cur, r, iw, ih));
  };

  const rotate = () => {
    if (!work) return;
    const next = rotated(work);
    setWork(next);
    setRect(initialCrop(next.width, next.height, ratio));
  };

  const reset = () => setRect(initialCrop(iw, ih, ratio));

  const onDown = (handle: Handle) => (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { handle, px: e.clientX, py: e.clientY, start: rect, id: e.pointerId };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !scale) return;
    setRect(dragCrop(d.start, d.handle, (e.clientX - d.px) / scale, (e.clientY - d.py) / scale, iw, ih, ratio, minCrop));
  };
  const onUp = (e: PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const onBoxKey = (e: KeyboardEvent) => {
    const step = Math.max(iw, ih) * (e.altKey ? 0.002 : 0.02);
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    setRect((cur) => dragCrop(cur, e.shiftKey ? 'se' : 'move', dx, dy, iw, ih, ratio, minCrop));
  };

  const done = async () => {
    if (!work || busy) return;
    setBusy(true);
    try {
      // ganzes Bild und schon klein genug: trotzdem neu speichern (EXIF-Daten wie Ort fallen so weg)
      onDone(await toJpeg(work, isWhole(rect, iw, ih) ? { x: 0, y: 0, w: iw, h: ih } : rect, max));
    } catch {
      toast(t('Bild konnte nicht verarbeitet werden'));
      setBusy(false);
    }
  };

  const px = (v: number) => `${v * scale}px`;
  const handles = ratio ? HANDLES_FIXED : HANDLES_FREE;
  const out = outputSize(rect, max);

  return (
    <div class="cropper" role="dialog" aria-modal="true" aria-label={title ?? t('Bild zuschneiden')}>
      <div class="cropper-top">
        <div>
          <h2>{title ?? t('Bild zuschneiden')}</h2>
          {hint && <p class="cropper-hint">{hint}</p>}
        </div>
        <button type="button" class="icon-btn" onClick={onCancel} aria-label={t('Abbrechen')}>
          <Icon name="close" />
        </button>
      </div>
      <div class="cropper-stage" ref={stageRef} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {!work ? (
          <p class="cropper-msg">{t('Lade …')}</p>
        ) : (
          <div class="cropper-img" style={{ width: `${dw}px`, height: `${dh}px` }}>
            <canvas ref={canvasRef} aria-hidden="true" />
            <div class="cropper-clip" aria-hidden="true">
              <span class="cropper-shade" style={{ left: px(rect.x), top: px(rect.y), width: px(rect.w), height: px(rect.h) }} />
            </div>
            <div
              class="cropper-box"
              style={{ left: px(rect.x), top: px(rect.y), width: px(rect.w), height: px(rect.h) }}
              tabIndex={0}
              role="group"
              aria-label={t('Ausschnitt: mit den Pfeiltasten verschieben, mit Umschalt + Pfeil größer oder kleiner')}
              onPointerDown={onDown('move')}
              onKeyDown={onBoxKey}
            >
              <span class="cropper-grid" aria-hidden="true" />
              {handles.map((h) => (
                <span class={`cropper-h cropper-h-${h}`} onPointerDown={onDown(h)} aria-hidden="true" />
              ))}
            </div>
          </div>
        )}
      </div>
      <div class="cropper-tools">
        <div class="segmented cropper-aspects" role="group" aria-label={t('Format')}>
          {ASPECTS.map((a) => (
            <button type="button" class={aspect === a.key ? 'on' : ''} aria-pressed={aspect === a.key} onClick={() => chooseAspect(a.key)}>
              {a.label()}
            </button>
          ))}
        </div>
        <div class="cropper-row">
          <button type="button" class="btn btn-ghost" onClick={rotate} disabled={!work}>
            <Icon name="refresh" /> {t('Drehen')}
          </button>
          <button type="button" class="btn btn-ghost" onClick={reset} disabled={!work || isWhole(rect, iw, ih)}>
            {t('Ganzes Bild')}
          </button>
          <span class="cropper-size" aria-live="polite">
            {work ? `${out.w} × ${out.h}` : ''}
          </span>
        </div>
      </div>
      <div class="cropper-actions">
        <button type="button" class="btn btn-secondary" onClick={onCancel}>
          {t('Abbrechen')}
        </button>
        <button type="button" class="btn btn-primary" onClick={done} disabled={!work || busy}>
          <Icon name="check" /> {confirm ?? t('Übernehmen')}
        </button>
      </div>
    </div>
  );
}
