import { t } from './i18n';
// Gemeinsame Datentypen. Alle Datensätze haben eine UUID und Zeitstempel,
// damit sie später mit einer Online-Datenbank abgeglichen werden können.

export type SetStatus = 'ovp' | 'im-bau' | 'gebaut' | 'zerlegt' | 'ausgestellt' | 'wunsch';

export const STATUS_LABEL: Record<SetStatus, string> = {
  ovp: t('Originalverpackt'),
  'im-bau': t('Im Bau'),
  gebaut: t('Aufgebaut'),
  zerlegt: t('Zerlegt'),
  ausgestellt: t('Ausgestellt'),
  wunsch: t('Wunschliste'),
};

/** Sets auf der Wunschliste gehören (noch) nicht zur Sammlung: keine Steine, nicht in den Zählern. */
export const isOwned = (s: { status: SetStatus }) => s.status !== 'wunsch';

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
  /** Wunschliste: so viel darf das Set höchstens kosten */
  wishPrice?: number;
  /** Aufbewahrungsort, z. B. „Regal Wohnzimmer“ oder „Kiste 3“ */
  location?: string;
  /** Bau-Tagebuch: fertig gebaut am (JJJJ-MM-TT) */
  builtAt?: string;
  /** Bau-Tagebuch: Fortschrittsfotos */
  photos?: BuildPhoto[];
  /** Teile, die in diesem Set fehlen */
  missing?: MissingPart[];
  notes?: string;
  /** Eigenes Foto (Datei-ID) oder Bild-URL aus einer Online-Datenbank */
  imageFileId?: string;
  imageUrl?: string;
  /** Strichcode vom Karton (EAN-13), falls gescannt */
  ean?: string;
  createdAt: number;
  updatedAt: number;
}

/** Foto im Bau-Tagebuch (Datei liegt in `files`, wird wie das Set-Foto abgeglichen). */
export interface BuildPhoto {
  fileId: string;
  at: number;
}

/** Ein fehlendes Teil eines Sets (Teil und Farbe wie in der Teileliste). */
export interface MissingPart {
  part: string;
  colorId: number;
  qty: number;
  name: string;
  color: string;
  rgb: string;
  img?: string;
}

/** Datei-IDs sind UUIDs; sie werden auch als Pfad im Online-Speicher benutzt. */
export const isFileId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(v);

/** Fotos des Bau-Tagebuchs prüfen (aus Sicherung oder Abgleich). */
export const validPhotos = (v: unknown) =>
  v === undefined || (Array.isArray(v) && v.length <= 500 && v.every((p) => !!p && typeof p === 'object' && isFileId((p as BuildPhoto).fileId)));

/** Alle Dateien (Fotos) eines Sets: Set-Foto und Fotos aus dem Bau-Tagebuch. */
export function setFileIds(s: Pick<BrickSet, 'imageFileId' | 'photos'>): string[] {
  const ids = [s.imageFileId, ...(s.photos ?? []).map((p) => p.fileId)].filter((x): x is string => !!x);
  return [...new Set(ids)];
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
  /** Bau-Tagebuch: zum ersten Mal geöffnet und aktive Bauzeit in Millisekunden */
  startedAt?: number;
  buildMs?: number;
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

/** Ein Teileposten: ein Teil in einer Farbe. */
export interface PartLot {
  /** Teilenummer bei Rebrickable, z. B. "3001" */
  part: string;
  name: string;
  colorId: number;
  color: string;
  /** Farbe als Hex ohne #, z. B. "C91A09" */
  rgb: string;
  trans?: boolean;
  qty: number;
  /** Ersatzteile (liegen im Set zusätzlich bei) */
  spare?: number;
  img?: string;
  /** Kategorie-ID bei Rebrickable */
  cat?: number;
}

/** Alternatives Modell aus den Teilen eines Sets (Bauidee). */
export interface AltModel {
  setNum: string;
  name: string;
  pieces: number;
  year?: number;
  img?: string;
  url?: string;
  designer?: string;
}

/** Teileliste eines Sets (ID = Set-ID): von Rebrickable oder aus der Anleitung gelesen. */
export interface PartsList {
  id: string;
  setId: string;
  source: 'rebrickable' | 'anleitung';
  setNum: string;
  lots: PartLot[];
  alternates?: AltModel[];
  fetchedAt: number;
  updatedAt: number;
}

/** Einstellungen, die zwischen den Geräten abgeglichen werden. */
export interface SyncedSettings {
  id: 'main';
  rebrickableKey?: string;
  updatedAt: number;
}

export interface Settings {
  rebrickableKey?: string;
  unifyBackground: boolean;
  skipInfoPages: boolean;
  /** im Querformat zwei Schritte nebeneinander, wenn beide groß genug bleiben */
  twoUp: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  unifyBackground: true,
  skipInfoPages: false,
  twoUp: true,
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
