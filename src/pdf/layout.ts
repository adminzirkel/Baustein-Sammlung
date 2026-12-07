// Bildanalyse einer Anleitungsseite: Hintergrund, Inhalt, Schrittnummern und
// Aufteilung der Seite in einzelne Schritte. Reine Funktionen ohne DOM-Zugriff.

export interface Img {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Rechteck in Pixeln, x1/y1 exklusiv */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Anchor extends Box {
  value: number | null;
  conf: number;
  /** Nummer steht frei (nicht auf einer Zeichnung) */
  isolated?: boolean;
}

export type RGB = [number, number, number];

const bw = (b: Box) => b.x1 - b.x0;
const bh = (b: Box) => b.y1 - b.y0;

/** Häufigste Farbe der Seite (= Hintergrund). */
export function estimateBackground(img: Img): RGB {
  const { width: W, height: H, data } = img;
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  const step = Math.max(1, Math.floor(Math.sqrt((W * H) / 40000)));
  for (let y = 0; y < H; y += step) {
    for (let x = 0; x < W; x += step) {
      const i = (y * W + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const e = bins.get(key);
      if (e) {
        e.n++; e.r += r; e.g += g; e.b += b;
      } else bins.set(key, { n: 1, r, g, b });
    }
  }
  let best = { n: 0, r: 255, g: 255, b: 255 };
  for (const e of bins.values()) if (e.n > best.n) best = e;
  return [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)];
}

/** Maske aller Pixel, die sich deutlich vom Hintergrund unterscheiden. */
export function inkMask(img: Img, bg: RGB, thr = 48): Uint8Array {
  const { width: W, height: H, data } = img;
  const m = new Uint8Array(W * H);
  for (let p = 0, i = 0; p < m.length; p++, i += 4) {
    const d = Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]);
    if (d > thr) m[p] = 1;
  }
  return m;
}

/** Maske fast schwarzer, ungesättigter Pixel (typisch für Schrittnummern). */
export function darkMask(img: Img, lumaThr = 75): Uint8Array {
  const { width: W, height: H, data } = img;
  const m = new Uint8Array(W * H);
  for (let p = 0, i = 0; p < m.length; p++, i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (l < lumaThr && sat < 70) m[p] = 1;
  }
  return m;
}

function profile(mask: Uint8Array, W: number, r: Box, axis: 'x' | 'y'): Int32Array {
  if (axis === 'y') {
    const p = new Int32Array(bh(r));
    for (let y = r.y0; y < r.y1; y++) {
      let c = 0;
      const row = y * W;
      for (let x = r.x0; x < r.x1; x++) c += mask[row + x];
      p[y - r.y0] = c;
    }
    return p;
  }
  const p = new Int32Array(bw(r));
  for (let y = r.y0; y < r.y1; y++) {
    const row = y * W;
    for (let x = r.x0; x < r.x1; x++) p[x - r.x0] += mask[row + x];
  }
  return p;
}

interface Run {
  start: number;
  end: number; // exklusiv
  /** Position einer dünnen Trennlinie innerhalb der Lücke */
  line?: number;
}

/** Lücken (Werte <= thr) im Profil; durch dünne Linien getrennte Lücken werden verbunden. */
function gaps(p: Int32Array, thr: number, maxLine = 3): Run[] {
  const runs: Run[] = [];
  let s = -1;
  for (let i = 0; i <= p.length; i++) {
    const g = i < p.length && p[i] <= thr;
    if (g && s < 0) s = i;
    else if (!g && s >= 0) {
      runs.push({ start: s, end: i });
      s = -1;
    }
  }
  const merged: Run[] = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && r.start - last.end <= maxLine) {
      last.line = (last.end + r.start) / 2;
      last.end = r.end;
    } else merged.push({ ...r });
  }
  return merged;
}

/** Umgebendes Rechteck des Inhalts innerhalb eines Bereichs. */
export function contentBox(mask: Uint8Array, W: number, r: Box): Box | null {
  const py = profile(mask, W, r, 'y');
  const px = profile(mask, W, r, 'x');
  const ty = Math.max(1, bw(r) * 0.002);
  const tx = Math.max(1, bh(r) * 0.002);
  let y0 = 0, y1 = py.length - 1, x0 = 0, x1 = px.length - 1;
  while (y0 <= y1 && py[y0] < ty) y0++;
  while (y1 >= y0 && py[y1] < ty) y1--;
  while (x0 <= x1 && px[x0] < tx) x0++;
  while (x1 >= x0 && px[x1] < tx) x1--;
  if (y0 > y1 || x0 > x1) return null;
  // dünnen Streifen ganz unten (Rest eines Fußbalkens) abschneiden
  const rh = bh(r);
  let t = y1;
  while (t >= y0 && py[t] >= ty) t--;
  const thick = y1 - t;
  let g = t;
  while (g >= y0 && py[g] < ty) g--;
  if (g >= y0 && thick <= Math.max(4, rh * 0.015) && t - g >= rh * 0.03) {
    y1 = g;
    // Breite neu bestimmen
    const sub = profile(mask, W, { x0: r.x0, y0: r.y0 + y0, x1: r.x1, y1: r.y0 + y1 + 1 }, 'x');
    x0 = 0;
    x1 = sub.length - 1;
    while (x0 <= x1 && sub[x0] < tx) x0++;
    while (x1 >= x0 && sub[x1] < tx) x1--;
    if (x0 > x1) return null;
  }
  return { x0: r.x0 + x0, y0: r.y0 + y0, x1: r.x0 + x1 + 1, y1: r.y0 + y1 + 1 };
}

/**
 * Schneidet Fußzeilen (Seitenzahl, Fortschrittsbalken) und schmale Kopfzeilen ab.
 * Gibt den nutzbaren Bereich der Seite zurück.
 */
export function bodyBox(mask: Uint8Array, W: number, H: number, anchors: Box[]): Box {
  const full: Box = { x0: 0, y0: 0, x1: W, y1: H };
  const py = profile(mask, W, full, 'y');
  const runs: Run[] = [];
  let s = -1;
  const minGap = Math.max(2, Math.round(H * 0.008));
  let lastInk = -1;
  for (let y = 0; y < H; y++) {
    if (py[y] > 0) {
      if (s < 0) s = y;
      else if (y - lastInk > minGap) {
        runs.push({ start: s, end: lastInk + 1 });
        s = y;
      }
      lastInk = y;
    }
  }
  if (s >= 0) runs.push({ start: s, end: lastInk + 1 });
  let y0 = 0, y1 = H;
  const hasAnchor = (r: Run) => anchors.some((a) => a.y1 > r.start && a.y0 < r.end);
  // Durchgehende waagerechte Linie/Balken ganz unten oder oben (Fortschrittsbalken, Trennlinie)
  const lowest = anchors.reduce((m, a) => Math.max(m, a.y1), 0);
  const highest = anchors.reduce((m, a) => Math.min(m, a.y0), H);
  const maxBar = Math.max(3, Math.round(H * 0.012));
  // dünner, dichter Streifen mit leerer Umgebung = Linie bzw. Balken
  const isBar = (y: number, dir: 1 | -1) => {
    if (py[y] <= W * 0.45) return false;
    let e = y;
    while (e + dir >= 0 && e + dir < H && py[e + dir] > W * 0.45) e += dir;
    if (Math.abs(e - y) + 1 > maxBar) return false;
    const before = y - dir * 3;
    return before >= 0 && before < H && py[before] < W * 0.15;
  };
  for (let y = Math.floor(H * 0.85); y < H; y++) {
    if (y > lowest && isBar(y, 1)) {
      y1 = y;
      break;
    }
  }
  for (let y = Math.ceil(H * 0.08); y >= 0; y--) {
    if (y < highest && isBar(y, -1)) {
      y0 = y + 1;
      break;
    }
  }
  const limited = runs.filter((r) => r.start < y1 && r.end > y0);
  runs.length = 0;
  runs.push(...limited);
  // Fußzeile: bis zu zwei schmale Streifen ganz unten
  for (let k = 0; k < 2 && runs.length > 1; k++) {
    const last = runs[runs.length - 1];
    const h = last.end - last.start;
    if (((h < H * 0.04 && last.start > H * 0.86) || (h < H * 0.055 && last.start > H * 0.9)) && !hasAnchor(last)) {
      y1 = Math.min(y1, last.start);
      runs.pop();
    } else break;
  }
  if (runs.length > 1) {
    const first = runs[0];
    if (first.end - first.start < H * 0.03 && first.end < H * 0.07 && !hasAnchor(first)) y0 = Math.max(y0, first.end);
  }
  return { x0: 0, y0, x1: W, y1 };
}

export interface Region {
  box: Box;
  anchors: Anchor[];
}

const center = (a: Box, axis: 'x' | 'y') => (axis === 'x' ? (a.x0 + a.x1) / 2 : (a.y0 + a.y1) / 2);

/**
 * Teilt einen Bereich rekursiv entlang von Leerräumen, bis jeder Teil genau eine
 * Schrittnummer enthält (XY-Schnitt, gesteuert durch die Schrittnummern).
 */
export function segment(mask: Uint8Array, W: number, region: Box, anchors: Anchor[], out: Region[] = []): Region[] {
  if (anchors.length <= 1) {
    out.push({ box: region, anchors });
    return out;
  }
  type Cand = { axis: 'x' | 'y'; cut: number; score: number; line?: boolean };
  let best: Cand | null = null;
  for (const axis of ['y', 'x'] as const) {
    const p = profile(mask, W, region, axis);
    const other = axis === 'y' ? bw(region) : bh(region);
    const thr = Math.max(1, other * 0.02);
    const off = axis === 'y' ? region.y0 : region.x0;
    for (const g of gaps(p, thr)) {
      if (g.start === 0 || g.end === p.length) continue;
      const cut = off + (g.line ?? (g.start + g.end) / 2);
      const lo = (a: Box) => (axis === 'y' ? a.y0 : a.x0);
      const hi = (a: Box) => (axis === 'y' ? a.y1 : a.x1);
      if (anchors.some((a) => lo(a) < cut && hi(a) > cut)) continue;
      const nA = anchors.filter((a) => center(a, axis) < cut).length;
      if (nA === 0 || nA === anchors.length) continue;
      const score = g.end - g.start;
      if (!best || score > best.score) best = { axis, cut, score, line: g.line != null };
    }
  }
  if (!best) best = fallbackCut(mask, W, region, anchors);
  const { axis, cut } = best;
  const c = Math.round(cut);
  const A = anchors.filter((a) => center(a, axis) < cut);
  const B = anchors.filter((a) => center(a, axis) >= cut);
  if (A.length === 0 || B.length === 0 || c <= (axis === 'y' ? region.y0 : region.x0) || c >= (axis === 'y' ? region.y1 : region.x1)) {
    // nicht weiter teilbar (z. B. übereinanderliegende Nummern)
    out.push({ box: region, anchors });
    return out;
  }
  // Trennlinien selbst gehören zu keinem Schritt
  const gap = 'line' in best && best.line ? 3 : 0;
  const rA: Box = axis === 'y' ? { ...region, y1: c - gap } : { ...region, x1: c - gap };
  const rB: Box = axis === 'y' ? { ...region, y0: c + gap } : { ...region, x0: c + gap };
  segment(mask, W, rA, A, out);
  segment(mask, W, rB, B, out);
  return out;
}

/** Ohne sauberen Leerraum: Schnitt an der inhaltsärmsten Stelle zwischen zwei Nummern. */
function fallbackCut(mask: Uint8Array, W: number, region: Box, anchors: Anchor[]) {
  const spread = (axis: 'x' | 'y') => {
    const cs = anchors.map((a) => center(a, axis));
    return (Math.max(...cs) - Math.min(...cs)) / (axis === 'x' ? bw(region) : bh(region));
  };
  const axis: 'x' | 'y' = spread('y') >= spread('x') ? 'y' : 'x';
  const sorted = [...anchors].sort((a, b) => center(a, axis) - center(b, axis));
  let k = 0, jump = -1;
  for (let i = 0; i + 1 < sorted.length; i++) {
    const d = center(sorted[i + 1], axis) - center(sorted[i], axis);
    if (d > jump) { jump = d; k = i; }
  }
  const from = axis === 'y' ? sorted[k].y1 : sorted[k].x1;
  const to = axis === 'y' ? sorted[k + 1].y0 : sorted[k + 1].x0;
  const p = profile(mask, W, region, axis);
  const off = axis === 'y' ? region.y0 : region.x0;
  let cut = (from + to) / 2, min = Infinity;
  for (let v = Math.ceil(from); v < Math.floor(to); v++) {
    const val = p[v - off];
    // bei Gleichstand näher an der nächsten Nummer schneiden
    if (val <= min) { min = val; cut = v; }
  }
  if (to <= from) cut = (center(sorted[k], axis) + center(sorted[k + 1], axis)) / 2;
  return { axis, cut, score: 0 };
}

/** Entfernt doppelte, sich überlappende Nummern (z. B. doppelt gesetzter Text). */
export function dedupeAnchors(anchors: Anchor[]): Anchor[] {
  const out: Anchor[] = [];
  for (const a of anchors) {
    const dup = out.find((b) => {
      const i = intersect(a, b);
      const ia = Math.max(0, bw(i)) * Math.max(0, bh(i));
      return ia > 0.5 * Math.min(bw(a) * bh(a), bw(b) * bh(b));
    });
    if (!dup) out.push(a);
  }
  return out;
}

export function union(a: Box, b: Box): Box {
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

export function intersect(a: Box, b: Box): Box {
  return { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) };
}

export function pad(b: Box, p: number, limit: Box): Box {
  return intersect({ x0: b.x0 - p, y0: b.y0 - p, x1: b.x1 + p, y1: b.y1 + p }, limit);
}

// ---------------------------------------------------------------------------
// Erkennung gedruckter Schrittnummern im Bild (für PDFs ohne Textebene)
// ---------------------------------------------------------------------------

export const GW = 12;
export const GH = 16;

export interface DigitTemplate {
  digit: number;
  ar: number;
  v: Float32Array;
}

export interface Comp extends Box {
  id: number;
  n: number;
}

/** Zusammenhängende Flächen in einer Maske (8er-Nachbarschaft). */
export function components(mask: Uint8Array, W: number, H: number): { labels: Int32Array; comps: Comp[] } {
  const labels = new Int32Array(W * H);
  const parent: number[] = [0];
  const find = (a: number) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  let next = 1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (!mask[p]) continue;
      const nb: number[] = [];
      if (x > 0 && labels[p - 1]) nb.push(labels[p - 1]);
      if (y > 0) {
        const q = p - W;
        if (labels[q]) nb.push(labels[q]);
        if (x > 0 && labels[q - 1]) nb.push(labels[q - 1]);
        if (x < W - 1 && labels[q + 1]) nb.push(labels[q + 1]);
      }
      if (nb.length === 0) {
        parent.push(next);
        labels[p] = next++;
      } else {
        let m = nb[0];
        for (const l of nb) if (l < m) m = l;
        labels[p] = m;
        for (const l of nb) unite(m, l);
      }
    }
  }
  const map = new Map<number, Comp>();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (!labels[p]) continue;
      const r = find(labels[p]);
      labels[p] = r;
      const c = map.get(r);
      if (c) {
        c.n++;
        if (x < c.x0) c.x0 = x;
        if (x >= c.x1) c.x1 = x + 1;
        if (y >= c.y1) c.y1 = y + 1;
      } else map.set(r, { id: r, n: 1, x0: x, y0: y, x1: x + 1, y1: y + 1 });
    }
  }
  return { labels, comps: [...map.values()] };
}

/** Normalisiertes Glyphenraster (Flächenanteile) einer Komponente. */
export function glyphVector(
  isOn: (x: number, y: number) => boolean,
  b: Box,
): Float32Array {
  const v = new Float32Array(GW * GH);
  const w = bw(b), h = bh(b);
  for (let y = b.y0; y < b.y1; y++) {
    const gy = Math.min(GH - 1, Math.floor(((y - b.y0) / h) * GH));
    for (let x = b.x0; x < b.x1; x++) {
      if (!isOn(x, y)) continue;
      const gx = Math.min(GW - 1, Math.floor(((x - b.x0) / w) * GW));
      v[gy * GW + gx] += 1;
    }
  }
  const cellArea = (w / GW) * (h / GH);
  for (let i = 0; i < v.length; i++) v[i] = Math.min(1, v[i] / cellArea);
  return v;
}

export function matchDigit(v: Float32Array, ar: number, templates: DigitTemplate[]): { digit: number; score: number } {
  let best = { digit: -1, score: -Infinity };
  for (const t of templates) {
    let mn = 0, mx = 0;
    for (let i = 0; i < v.length; i++) {
      const a = v[i], b = t.v[i];
      mn += a < b ? a : b;
      mx += a > b ? a : b;
    }
    const iou = mx > 0 ? mn / mx : 0;
    const score = iou - 0.5 * Math.abs(Math.log(ar / t.ar));
    if (score > best.score) best = { digit: t.digit, score };
  }
  return best;
}

/** Medianer Strichdicke-Anteil einer Glyphe (horizontale Läufe in der Mitte). */
function strokeRatio(isOn: (x: number, y: number) => boolean, b: Box): number {
  const runs: number[] = [];
  for (const f of [0.3, 0.5, 0.7]) {
    const y = Math.floor(b.y0 + bh(b) * f);
    let run = 0;
    for (let x = b.x0; x <= b.x1; x++) {
      if (x < b.x1 && isOn(x, y)) run++;
      else if (run > 0) {
        runs.push(run);
        run = 0;
      }
    }
  }
  if (!runs.length) return 0;
  runs.sort((a, b) => a - b);
  return runs[Math.floor(runs.length / 2)] / bh(b);
}

/**
 * Sucht große, fette, freistehende Zahlen (typische Schrittnummern) im Seitenbild.
 */
export function findNumbers(
  img: Img,
  ink: Uint8Array,
  templates: DigitTemplate[],
  debug?: (info: Record<string, unknown>) => void,
): Anchor[] {
  const { width: W, height: H } = img;
  const dark = darkMask(img);
  const { labels, comps } = components(dark, W, H);
  const minH = Math.max(12, H * 0.03), maxH = H * 0.16;
  const digits: (Comp & { digit: number; score: number })[] = [];
  for (const c of comps) {
    const w = bw(c), h = bh(c);
    if (h < minH || h > maxH) continue;
    const ar = w / h;
    const fill = c.n / (w * h);
    const isOn = (x: number, y: number) => labels[y * W + x] === c.id;
    const sr = strokeRatio(isOn, c);
    const m = matchDigit(glyphVector(isOn, c), ar, templates);
    debug?.({ x: c.x0, y: c.y0, w, h, ar: +ar.toFixed(2), fill: +fill.toFixed(2), sr: +sr.toFixed(2), digit: m.digit, score: +m.score.toFixed(2) });
    if (ar < 0.15 || ar > 0.95) continue;
    if (fill < 0.22 || fill > 0.92) continue;
    if (sr < 0.06 || sr > 0.4) continue;
    if (m.score < 0.35) continue;
    digits.push({ ...c, ...m });
  }
  digits.sort((a, b) => a.x0 - b.x0);
  const used = new Set<number>();
  const out: Anchor[] = [];
  for (let i = 0; i < digits.length; i++) {
    if (used.has(i)) continue;
    const group = [digits[i]];
    used.add(i);
    for (let j = i + 1; j < digits.length && group.length < 4; j++) {
      if (used.has(j)) continue;
      const last = group[group.length - 1];
      const d = digits[j];
      const h = bh(last);
      const gap = d.x0 - last.x1;
      if (gap > h * 0.5) break;
      if (gap < -h * 0.05) continue;
      if (Math.abs(d.y0 - last.y0) > h * 0.15 || Math.abs(d.y1 - last.y1) > h * 0.15) continue;
      group.push(d);
      used.add(j);
    }
    const box = group.reduce<Box>((acc, g) => union(acc, g), { ...group[0] });
    const h = bh(box);
    // Freistehend? Umgebung muss weitgehend leer sein.
    const ring = intersect(
      { x0: box.x0 - h * 0.25, y0: box.y0 - h * 0.15, x1: box.x1 + h * 0.25, y1: box.y1 + h * 0.15 },
      { x0: 0, y0: 0, x1: W, y1: H },
    );
    const rx0 = Math.floor(ring.x0), ry0 = Math.floor(ring.y0), rx1 = Math.ceil(ring.x1), ry1 = Math.ceil(ring.y1);
    let inkCount = 0, area = 0;
    for (let y = ry0; y < ry1; y++) {
      for (let x = rx0; x < rx1; x++) {
        if (x >= box.x0 && x < box.x1 && y >= box.y0 && y < box.y1) continue;
        area++;
        if (ink[y * W + x]) inkCount++;
      }
    }
    const isolated = !(area > 0 && inkCount / area > 0.06);
    const value = parseInt(group.map((g) => g.digit).join(''), 10);
    const conf = Math.min(...group.map((g) => g.score));
    out.push({ ...box, value, conf, isolated });
  }
  return out;
}
