// Liest die Teileliste am Ende einer Anleitung aus dem Seitenbild: Mengenangaben
// wie „12x“ finden, die gezeichneten Teile daneben abgrenzen und beides einander
// zuordnen. Reine Funktionen ohne DOM-Zugriff (im Browser und in Tests nutzbar).
import {
  components,
  darkMask,
  estimateBackground,
  glyphVector,
  inkMask,
  matchDigit,
  type Box,
  type Comp,
  type DigitTemplate,
  type Img,
  type RGB,
} from './layout';
import type { MarkTemplate } from './templates';

/** Eine Mengenangabe auf der Seite (Pixelkoordinaten). */
export interface QtyLabel extends Box {
  qty: number;
  /** Sicherheit der Zeichenerkennung (schwächstes Zeichen) */
  conf: number;
}

/** Ein Teil der Liste: Mengenangabe und Fläche der Zeichnung. */
export interface PartSpot {
  label: QtyLabel;
  /** Umriss der Zeichnung (Pixel), fehlt, wenn kein Teil daneben gefunden wurde */
  box?: Box;
  /** Flächen-Nummern in der verkleinerten Maske (für einen sauberen Ausschnitt) */
  comps: number[];
}

export interface PartsPage {
  W: number;
  H: number;
  bg: RGB;
  labels: QtyLabel[];
  spots: PartSpot[];
  /** Anteil der Zeichenfläche, der zu einer Mengenangabe gehört (Teilelisten-Seite: fast 1) */
  coverage: number;
  /** Verkleinerte Flächenkarte der Zeichnungen */
  grid: { s: number; w: number; h: number; ids: Int32Array };
}

const bw = (b: Box) => b.x1 - b.x0;
const bh = (b: Box) => b.y1 - b.y0;
const median = (xs: number[]) => {
  const a = [...xs].sort((p, q) => p - q);
  return a.length ? a[a.length >> 1] : 0;
};

interface Glyph extends Comp {
  dig: { digit: number; score: number };
  mark: { digit: number; score: number };
}

const MIN_SCORE = 0.25;

/** Gruppiert Zeichen zu Zeilenstücken: nebeneinander, gleiche Grundlinie, kleiner Abstand. */
function chains(glyphs: Glyph[]): Glyph[][] {
  const sorted = [...glyphs].sort((a, b) => a.x0 - b.x0);
  const used = new Set<Glyph>();
  const out: Glyph[][] = [];
  for (const g of sorted) {
    if (used.has(g)) continue;
    const chain = [g];
    used.add(g);
    let ref = bh(g);
    for (const c of sorted) {
      if (used.has(c) || c.x0 < g.x0) continue;
      const last = chain[chain.length - 1];
      // nur Zeichen ähnlicher Größe gehören zusammen
      const hr = bh(c) / bh(last);
      if (hr < 0.45 || hr > 2.2) continue;
      const gap = c.x0 - last.x1;
      if (gap < -ref * 0.1 || gap > ref * 0.45) continue;
      if (Math.abs(c.y1 - last.y1) > Math.max(2, ref * 0.16)) continue;
      chain.push(c);
      used.add(c);
      ref = Math.max(ref, bh(c));
    }
    out.push(chain);
  }
  return out;
}

/**
 * Sucht Mengenangaben („12x“, „x12“, „12×“) im Seitenbild. Ziffern und Mal-Zeichen
 * werden mit vorberechneten Mustern verglichen; ein Mal-Zeichen ist kleiner als
 * die Ziffern und sitzt auf derselben Grundlinie.
 */
export function findQtyLabels(img: Img, digits: DigitTemplate[], marks: MarkTemplate[]): QtyLabel[] {
  const { width: W, height: H } = img;
  const dark = darkMask(img, 110);
  const { labels, comps } = components(dark, W, H);
  const minH = Math.max(7, H * 0.004),
    maxH = H * 0.04;
  const glyphs: Glyph[] = [];
  for (const c of comps) {
    const w = bw(c),
      h = bh(c);
    if (h < minH * 0.6 || h > maxH || w > h * 1.6 || c.n < 10) continue;
    const isOn = (x: number, y: number) => labels[y * W + x] === c.id;
    const v = glyphVector(isOn, c);
    const ar = w / h;
    glyphs.push({ ...c, dig: matchDigit(v, ar, digits), mark: matchDigit(v, ar, marks) });
  }

  const out: QtyLabel[] = [];
  for (const chain of chains(glyphs)) {
    if (chain.length < 2) continue;
    const ref = Math.max(...chain.map(bh));
    if (ref < minH) continue;
    const isDigit = (g: Glyph) => bh(g) >= ref * 0.86 && g.dig.score >= MIN_SCORE && bw(g) <= bh(g) * 1.05;
    const isMark = (g: Glyph) => {
      const r = bh(g) / ref;
      return r >= 0.45 && r < 0.86 && g.mark.score >= MIN_SCORE && g.mark.score > g.dig.score - 0.05;
    };
    const taken = new Set<number>();
    chain.forEach((g, k) => {
      if (!isMark(g) || taken.has(k)) return;
      // Ziffern davor („12x“), sonst danach („x12“)
      let run: number[] = [];
      for (let j = k - 1; j >= 0 && run.length < 4 && isDigit(chain[j]) && !taken.has(j); j--) run.unshift(j);
      if (!run.length) for (let j = k + 1; j < chain.length && run.length < 4 && isDigit(chain[j]); j++) run.push(j);
      if (!run.length) return;
      const ds = run.map((j) => chain[j]);
      // Ziffern einer Zahl sind gleich hoch
      const dh = median(ds.map(bh));
      if (ds.some((d) => Math.abs(bh(d) - dh) > Math.max(2, dh * 0.12))) return;
      const qty = parseInt(ds.map((d) => d.dig.digit).join(''), 10);
      if (!qty) return;
      const all = [...ds, g];
      for (const j of [...run, k]) taken.add(j);
      out.push({
        x0: Math.min(...all.map((a) => a.x0)),
        y0: Math.min(...all.map((a) => a.y0)),
        x1: Math.max(...all.map((a) => a.x1)),
        y1: Math.max(...all.map((a) => a.y1)),
        qty,
        conf: Math.min(g.mark.score, ...ds.map((d) => d.dig.score)),
      });
    });
  }
  // Ausreißer in der Größe verwerfen (z. B. Zahlen in Zeichnungen oder Überschriften)
  if (out.length >= 3) {
    const mh = median(out.map(bh));
    return out.filter((l) => Math.abs(bh(l) / mh - 1) <= 0.35);
  }
  return out;
}

/** Abstand einer Zeichnung zu einer Mengenangabe; Teile stehen meist darüber oder daneben. */
function cost(c: Box, l: Box): number {
  const dx = Math.max(0, l.x0 - c.x1, c.x0 - l.x1);
  let dy = 0;
  if (c.y1 <= l.y0) dy = l.y0 - c.y1;
  else if (c.y0 >= l.y1) dy = (c.y0 - l.y1) * 3;
  return Math.hypot(dx * 1.2, dy);
}

/**
 * Grenzt die Teile-Zeichnungen ab und ordnet jede Fläche der nächsten
 * Mengenangabe zu. Flächen, die zu weit von jeder Angabe entfernt sind
 * (Seitenzahl, Logo), bleiben übrig.
 */
export function locateParts(img: Img, labels: QtyLabel[], bg = estimateBackground(img), erase: Box[] = []): PartsPage {
  const { width: W, height: H } = img;
  const lh = labels.length ? median(labels.map(bh)) : Math.max(8, H * 0.012);
  const ink = inkMask(img, bg, 40);
  // Mengenangaben selbst gehören nicht zur Zeichnung
  // (ebenso weitere Texte wie Elementnummern, falls bekannt)
  const m = Math.ceil(lh * 0.2);
  for (const l of [...labels, ...erase]) {
    const x0 = Math.max(0, Math.floor(l.x0) - m),
      x1 = Math.min(W, Math.ceil(l.x1) + m);
    if (x1 <= x0) continue;
    for (let y = Math.max(0, Math.floor(l.y0) - m); y < Math.min(H, Math.ceil(l.y1) + m); y++) ink.fill(0, y * W + x0, y * W + x1);
  }
  // verkleinern (Zelle an, wenn ein Pixel Farbe hat) und um eine Zelle verdicken
  const s = Math.max(1, Math.round(lh / 7));
  const w = Math.ceil(W / s),
    h = Math.ceil(H / s);
  const small = new Uint8Array(w * h);
  for (let y = 0; y < H; y++) {
    const row = y * W,
      srow = Math.floor(y / s) * w;
    for (let x = 0; x < W; x++) if (ink[row + x]) small[srow + Math.floor(x / s)] = 1;
  }
  const grown = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!small[y * w + x]) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < w) grown[yy * w + xx] = 1;
        }
      }
    }
  }
  const { labels: ids, comps } = components(grown, w, h);
  const sl = labels.map((l) => ({ x0: l.x0 / s, y0: l.y0 / s, x1: l.x1 / s, y1: l.y1 / s }));
  const maxD = (lh / s) * 7;
  const owner = new Map<number, number>();
  let area = 0,
    ownedArea = 0;
  for (const c of comps) {
    if (c.n < 6) continue;
    // Linien über die ganze Seite (Kopf-/Fußzeile) sind keine Teile
    if ((bw(c) > w * 0.6 && bh(c) < h * 0.03) || (bh(c) <= 3 && bw(c) > 15)) continue;
    area += c.n;
    let best = -1,
      bestCost = maxD;
    sl.forEach((l, i) => {
      const d = cost(c, l);
      if (d < bestCost) {
        bestCost = d;
        best = i;
      }
    });
    if (best >= 0) {
      owner.set(c.id, best);
      ownedArea += c.n;
    }
  }
  const spots: PartSpot[] = labels.map((label) => ({ label, comps: [] }));
  for (const c of comps) {
    const i = owner.get(c.id);
    if (i == null) continue;
    const sp = spots[i];
    sp.comps.push(c.id);
    const b = { x0: c.x0 * s, y0: c.y0 * s, x1: Math.min(W, c.x1 * s), y1: Math.min(H, c.y1 * s) };
    sp.box = sp.box
      ? { x0: Math.min(sp.box.x0, b.x0), y0: Math.min(sp.box.y0, b.y0), x1: Math.max(sp.box.x1, b.x1), y1: Math.max(sp.box.y1, b.y1) }
      : b;
  }
  // winzige Reste (z. B. nur ein Strich) zählen nicht als Teil
  for (const sp of spots) {
    if (sp.box && (bw(sp.box) < lh * 0.6 || bh(sp.box) < lh * 0.6)) {
      sp.box = undefined;
      sp.comps = [];
    }
  }
  return { W, H, bg, labels, spots, coverage: area ? ownedArea / area : 0, grid: { s, w, h, ids } };
}

/** Komplette Analyse einer Seite. */
export function readPartsPage(img: Img, digits: DigitTemplate[], marks: MarkTemplate[]): PartsPage {
  return locateParts(img, findQtyLabels(img, digits, marks));
}

/**
 * Schneidet ein Teil sauber aus: alles, was nicht zur Zeichnung gehört
 * (Nachbarteile, Hintergrund), wird weiß. Gibt RGBA-Pixel zurück.
 */
export function cropSpot(img: Img, page: PartsPage, spot: PartSpot, maxSide = 384): Img | null {
  if (!spot.box) return null;
  const { width: W, data } = img;
  const { s, w: gw, ids } = page.grid;
  const own = new Set(spot.comps);
  const lh = bh(spot.label);
  const padPx = Math.round(lh * 0.6);
  const b = spot.box;
  const x0 = Math.max(0, b.x0 - padPx),
    y0 = Math.max(0, b.y0 - padPx);
  const x1 = Math.min(W, b.x1 + padPx),
    y1 = Math.min(page.H, b.y1 + padPx);
  const cw = x1 - x0,
    ch = y1 - y0;
  const k = Math.min(1, maxSide / Math.max(cw, ch));
  const ow = Math.max(1, Math.round(cw * k)),
    oh = Math.max(1, Math.round(ch * k));
  const out = new Uint8ClampedArray(ow * oh * 4);
  const [br, bgc, bb] = page.bg;
  // Flächenmittel über die Quellpixel (einfaches Verkleinern)
  for (let oy = 0; oy < oh; oy++) {
    const sy0 = y0 + Math.floor(oy / k),
      sy1 = Math.min(y1, Math.max(sy0 + 1, y0 + Math.floor((oy + 1) / k)));
    for (let ox = 0; ox < ow; ox++) {
      const sx0 = x0 + Math.floor(ox / k),
        sx1 = Math.min(x1, Math.max(sx0 + 1, x0 + Math.floor((ox + 1) / k)));
      let r = 0,
        g = 0,
        bl = 0,
        n = 0;
      for (let y = sy0; y < sy1; y++) {
        const grow = Math.floor(y / s) * gw;
        for (let x = sx0; x < sx1; x++) {
          const i = (y * W + x) * 4;
          let pr = data[i],
            pg = data[i + 1],
            pb = data[i + 2];
          const mine = own.has(ids[grow + Math.floor(x / s)]);
          const isBg = Math.abs(pr - br) + Math.abs(pg - bgc) + Math.abs(pb - bb) <= 40;
          if (!mine || isBg) pr = pg = pb = 255;
          r += pr;
          g += pg;
          bl += pb;
          n++;
        }
      }
      const o = (oy * ow + ox) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = bl / n;
      out[o + 3] = 255;
    }
  }
  return { width: ow, height: oh, data: out };
}

/**
 * Typische Farbe einer Zeichnung: Median der Flächenpixel ohne Umrisse (fast schwarz)
 * und ohne Hintergrund. Hilft, zwischen ähnlichen Farbvorschlägen zu entscheiden.
 */
export function spotColor(img: Img, page: PartsPage, spot: PartSpot): RGB | undefined {
  if (!spot.box) return undefined;
  const { width: W, data } = img;
  const { s, w: gw, ids } = page.grid;
  const own = new Set(spot.comps);
  const [br, bgc, bb] = page.bg;
  const b = spot.box;
  const area = bw(b) * bh(b);
  const step = Math.max(1, Math.floor(Math.sqrt(area / 6000)));
  const rs: number[] = [],
    gs: number[] = [],
    bs: number[] = [];
  // sehr dunkle Pixel: meist Umrisslinien – bei schwarzen Teilen aber die Fläche selbst
  const dr: number[] = [],
    dg: number[] = [],
    db: number[] = [];
  for (let y = b.y0; y < b.y1; y += step) {
    const grow = Math.floor(y / s) * gw;
    for (let x = b.x0; x < b.x1; x += step) {
      if (!own.has(ids[grow + Math.floor(x / s)])) continue;
      const i = (y * W + x) * 4;
      const r = data[i],
        g = data[i + 1],
        bl = data[i + 2];
      if (Math.abs(r - br) + Math.abs(g - bgc) + Math.abs(bl - bb) <= 40) continue;
      const dark = Math.max(r, g, bl) < 50;
      (dark ? dr : rs).push(r);
      (dark ? dg : gs).push(g);
      (dark ? db : bs).push(bl);
    }
  }
  const n = rs.length + dr.length;
  if (n < 30) return undefined;
  // überwiegend dunkel: schwarzes (oder sehr dunkles) Teil, die hellen Kanten nicht überbewerten
  if (dr.length >= n * 0.4) return [median([...rs, ...dr]), median([...gs, ...dg]), median([...bs, ...db])];
  if (rs.length < 30) return undefined;
  return [median(rs), median(gs), median(bs)];
}

/** Eine untersuchte Seite beim Suchen der Teileliste. */
export interface PageCandidate {
  page: number;
  /** Anzahl der Mengenangaben */
  count: number;
  /** typische Höhe der Mengenangaben (Pixel) */
  lh: number;
}

/** Häufigste Schrifthöhe, gewichtet nach Anzahl der Mengenangaben. */
export function typicalLabelHeight(pages: PageCandidate[]): number {
  const sorted = [...pages].sort((a, b) => a.lh - b.lh);
  const total = sorted.reduce((n, p) => n + p.count, 0);
  let acc = 0;
  for (const p of sorted) {
    acc += p.count;
    if (acc * 2 >= total) return p.lh;
  }
  return 0;
}

/**
 * Wählt aus aufeinanderfolgenden Seiten mit Mengenangaben die eigentliche Teileliste:
 * den zusammenhängenden Block in der vorherrschenden Schrifthöhe mit den meisten Angaben.
 * Einzelne Ausreißer (Rückseite, Werbung, Bauschritte mit größerer Schrift) fallen weg.
 */
export function pickPartsRun<T extends PageCandidate>(pages: T[]): T[] {
  if (!pages.length) return [];
  const ref = typicalLabelHeight(pages);
  const sorted = [...pages].sort((a, b) => a.page - b.page);
  let best: T[] = [],
    cur: T[] = [];
  const score = (run: T[]) => run.reduce((n, p) => n + p.count, 0);
  for (const p of sorted) {
    const fits = ref > 0 && Math.abs(p.lh / ref - 1) <= 0.2;
    const adjacent = !cur.length || p.page === cur[cur.length - 1].page + 1;
    if (fits && adjacent) cur.push(p);
    else {
      if (score(cur) > score(best)) best = cur;
      cur = fits ? [p] : [];
    }
  }
  if (score(cur) > score(best)) best = cur;
  return best;
}
