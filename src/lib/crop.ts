// Rechnung für das Zuschneiden von Fotos: Rahmen in Bildpunkten, verschieben und an Ecken/Kanten ziehen.
// Reine Funktionen ohne DOM, damit sie sich prüfen lassen (dev/collection-test.ts).

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Was gezogen wird: der ganze Rahmen oder eine Ecke/Kante (Himmelsrichtung). */
export type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** Größter Rahmen im gewünschten Seitenverhältnis (Breite/Höhe), mittig; ohne Verhältnis das ganze Bild. */
export function initialCrop(iw: number, ih: number, aspect: number | null): Rect {
  if (!aspect) return { x: 0, y: 0, w: iw, h: ih };
  let w = iw;
  let h = w / aspect;
  if (h > ih) {
    h = ih;
    w = h * aspect;
  }
  return { x: (iw - w) / 2, y: (ih - h) / 2, w, h };
}

/** Rahmen auf ein neues Seitenverhältnis bringen: gleiche Mitte, so groß wie möglich innerhalb des alten Rahmens bzw. Bildes. */
export function fitAspect(r: Rect, aspect: number | null, iw: number, ih: number): Rect {
  if (!aspect) return r;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  // Fläche ungefähr erhalten, dann ins Bild einpassen
  let w = Math.sqrt(r.w * r.h * aspect);
  let h = w / aspect;
  const scale = Math.min(1, iw / w, ih / h);
  w *= scale;
  h *= scale;
  return { x: clamp(cx - w / 2, 0, iw - w), y: clamp(cy - h / 2, 0, ih - h), w, h };
}

/**
 * Rahmen nach einer Zieh-Bewegung (dx/dy in Bildpunkten seit Beginn des Ziehens).
 * Mit festem Seitenverhältnis gibt es nur Ecken; der Rahmen wächst von der gegenüberliegenden Ecke aus.
 */
export function dragCrop(
  start: Rect,
  handle: Handle,
  dx: number,
  dy: number,
  iw: number,
  ih: number,
  aspect: number | null,
  min: number,
): Rect {
  if (handle === 'move') {
    return { ...start, x: clamp(start.x + dx, 0, iw - start.w), y: clamp(start.y + dy, 0, ih - start.h) };
  }
  const west = handle.includes('w');
  const east = handle.includes('e');
  const north = handle.includes('n');
  const south = handle.includes('s');

  if (aspect && (west || east) && (north || south)) {
    const ax = west ? start.x + start.w : start.x;
    const ay = north ? start.y + start.h : start.y;
    const px = (west ? start.x : start.x + start.w) + dx;
    const py = (north ? start.y : start.y + start.h) + dy;
    const rawW = west ? ax - px : px - ax;
    const rawH = north ? ay - py : py - ay;
    const availW = west ? ax : iw - ax;
    const availH = north ? ay : ih - ay;
    const minW = Math.max(min, min * aspect);
    // die Richtung mit der größeren Bewegung bestimmt die Größe (so geht auch Verkleinern nur waagerecht oder senkrecht)
    let w = Math.abs(dx) >= Math.abs(dy) * aspect ? rawW : rawH * aspect;
    w = Math.min(w, availW, availH * aspect);
    w = Math.max(w, Math.min(minW, availW, availH * aspect));
    const h = w / aspect;
    return { x: west ? ax - w : ax, y: north ? ay - h : ay, w, h };
  }

  let { x, y, w, h } = start;
  if (west) {
    const nx = clamp(start.x + dx, 0, start.x + start.w - min);
    w = start.x + start.w - nx;
    x = nx;
  } else if (east) {
    w = clamp(start.w + dx, min, iw - start.x);
  }
  if (north) {
    const ny = clamp(start.y + dy, 0, start.y + start.h - min);
    h = start.y + start.h - ny;
    y = ny;
  } else if (south) {
    h = clamp(start.h + dy, min, ih - start.y);
  }
  return { x, y, w, h };
}

/** Größe des fertigen Bildes: längste Seite höchstens `max`, nie vergrößert, mindestens 1 Punkt. */
export function outputSize(r: Rect, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(r.w, r.h));
  return { w: Math.max(1, Math.round(r.w * s)), h: Math.max(1, Math.round(r.h * s)) };
}

/** Deckt der Rahmen (fast) das ganze Bild ab? Dann muss nicht zugeschnitten werden. */
export function isWhole(r: Rect, iw: number, ih: number): boolean {
  return r.x <= 0.5 && r.y <= 0.5 && r.w >= iw - 1 && r.h >= ih - 1;
}
