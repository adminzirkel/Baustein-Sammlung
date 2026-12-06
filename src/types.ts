// Gemeinsame Datentypen. Alle Datensätze haben eine UUID und Zeitstempel,
// damit sie später mit einer Online-Datenbank abgeglichen werden können.

export type SetStatus = 'ovp' | 'im-bau' | 'gebaut' | 'zerlegt' | 'ausgestellt';

export const STATUS_LABEL: Record<SetStatus, string> = {
  ovp: 'Originalverpackt',
  'im-bau': 'Im Bau',
  gebaut: 'Aufgebaut',
  zerlegt: 'Zerlegt',
  ausgestellt: 'Ausgestellt',
};

/** Steingröße: normale Klemmbausteine oder große (Duplo-kompatible) Steine. */
export type BrickScale = 'system' | 'gross';

export interface BrickSet {
  id: string;
  manufacturerId: string;
  setNumber: string;
  name: string;
  theme?: string;
  year?: number;
  pieces?: number;
  status: SetStatus;
  scale: BrickScale;
  purchaseDate?: string;
  price?: number;
  notes?: string;
  /** Eigenes Foto (Datei-ID) oder Bild-URL aus einer Online-Datenbank */
  imageFileId?: string;
  imageUrl?: string;
  createdAt: number;
  updatedAt: number;
}

/** Rechteck in relativen Seitenkoordinaten (0..1). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type StepKind = 'step' | 'page';

export interface Step {
  /** Seitenindex (0-basiert) */
  page: number;
  rect: Rect;
  kind: StepKind;
  /** Erkannte Schrittnummer, falls vorhanden */
  label?: number;
}

export interface PageLayout {
  page: number;
  /** Bereiche der Schritte auf dieser Seite, in Bau-Reihenfolge */
  steps: Step[];
  /** Seite wird in der Schrittansicht übersprungen */
  hidden?: boolean;
  /** Vom Nutzer korrigiert */
  manual?: boolean;
  /** Hintergrundfarbe der Seite (für einheitliche Darstellung) */
  bg?: [number, number, number];
}

export interface StepRef {
  page: number;
  idx: number;
}

export type DetectMethod = 'text' | 'bild' | 'seiten';

export interface Instruction {
  id: string;
  setId: string;
  title: string;
  fileId: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  method: DetectMethod;
  pages: PageLayout[];
  /** Aktuelle Position: Seite und Schritt auf der Seite */
  progress: StepRef;
  /** Seitenansicht statt Einzelschritte */
  pageMode?: boolean;
  sourceUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoredFile {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  createdAt: number;
}

export interface CustomManufacturer {
  id: string;
  name: string;
  website?: string;
  scale: BrickScale;
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  rebrickableKey?: string;
  unifyBackground: boolean;
  skipInfoPages: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  unifyBackground: true,
  skipInfoPages: false,
};

export interface FlatStep extends Step {
  /** Index des Schritts auf seiner Seite */
  idx: number;
}

/** Liefert die Schrittliste einer Anleitung (ohne ausgeblendete Seiten). */
export function flattenSteps(ins: Instruction, opts: { skipInfoPages?: boolean } = {}): FlatStep[] {
  const out: FlatStep[] = [];
  for (const p of ins.pages) {
    if (p.hidden) continue;
    if (ins.pageMode) {
      out.push({ page: p.page, rect: { x: 0, y: 0, w: 1, h: 1 }, kind: 'page', idx: 0 });
      continue;
    }
    p.steps.forEach((s, idx) => {
      if (opts.skipInfoPages && s.kind === 'page') return;
      out.push({ ...s, idx });
    });
  }
  return out;
}

/** Findet die Position eines gespeicherten Fortschritts in der Schrittliste. */
export function indexOfRef(steps: FlatStep[], ref: StepRef | undefined): number {
  if (!ref || steps.length === 0) return 0;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.page > ref.page || (s.page === ref.page && s.idx >= ref.idx)) return i;
  }
  return steps.length - 1;
}

/** Zählt die nummerierten Bauschritte einer Anleitung. */
export function countBuildSteps(ins: Instruction): number {
  let n = 0;
  for (const p of ins.pages) if (!p.hidden) n += p.steps.filter((s) => s.kind === 'step').length;
  return n;
}
