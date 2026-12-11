// Sicherung der Sammlung als ZIP-Datei – auf Wunsch mit allen PDFs und Fotos.
//
// Inhalt: sammlung.json (Sets, Anleitungen mit Schritt-Aufteilung und Fortschritt, eigene Hersteller,
// Teilelisten), LIESMICH.txt und die Dateien in „anleitungen/“ und „fotos/“ mit lesbaren Namen.
// Dazu kommen, was nur auf dem Gerät liegt: eure Geburtstage und das Stickerheft („extras“).
// Nicht enthalten: Rebrickable-Schlüssel, Anmeldedaten, Zwischenspeicher.
//
// Einspielen fügt nur hinzu: Was fehlt, kommt dazu; ist der Stand in der Sicherung neuer, wird er
// übernommen; neuere Daten auf dem Gerät bleiben. Es wird nichts gelöscht. Übernommene Datensätze gelten
// als jetzt geändert, damit der Online-Abgleich sie auf alle Geräte bringt.
import { MANUFACTURERS } from '../data/manufacturers';
import type { BrickSet, CustomManufacturer, Instruction, PartsList, StoredFile } from '../types';
import { STATUS_LABEL, setFileIds, validPhotos } from '../types';
import { validMissing } from './missing';
import { APP_VERSION } from '../version';
import type { Store } from './db';
import { ZipError, createZip, entryBlob, entryText, readZip, type ZipEntry, type ZipInput } from './zip';

import { LOCALE, t } from '../i18n';

export const BACKUP_FORMAT = 'baustein-sammlung-sicherung';
export const BACKUP_VERSION = 1;
const MANIFEST = 'sammlung.json';
const LAST_KEY = 'backup-last';

export interface BackupFileInfo {
  id: string;
  name: string;
  type: string;
  size: number;
  createdAt: number;
  /** Pfad im ZIP-Archiv */
  path: string;
  role: 'anleitung' | 'foto';
}

/** Daten, die nur auf dem Gerät liegen (nicht im Online-Speicher); werden beim Einspielen dazugenommen */
export interface BackupExtras {
  birthdays?: unknown;
  stickers?: unknown;
}

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  version: number;
  app: string;
  exportedAt: number;
  withFiles: boolean;
  sets: BrickSet[];
  instructions: Instruction[];
  manufacturers: CustomManufacturer[];
  parts: PartsList[];
  files: BackupFileInfo[];
  extras?: BackupExtras;
}

export interface BackupPlan {
  sets: number;
  instructions: number;
  pdfs: number;
  pdfBytes: number;
  photos: number;
  photoBytes: number;
  /** Anleitungen, deren PDF auf diesem Gerät fehlt (kann nicht mitgesichert werden) */
  missingPdfs: number;
}

export interface LastBackup {
  at: number;
  withFiles: boolean;
  size: number;
  sets: number;
}

const fileSize = (f: StoredFile) => f.size || f.blob?.size || 0;

/** Was eine Sicherung enthalten würde. */
export async function planBackup(store: Store): Promise<BackupPlan> {
  const [sets, instructions] = await Promise.all([store.sets.all(), store.instructions.all()]);
  const plan: BackupPlan = {
    sets: sets.length,
    instructions: instructions.length,
    pdfs: 0,
    pdfBytes: 0,
    photos: 0,
    photoBytes: 0,
    missingPdfs: 0,
  };
  const seen = new Set<string>();
  for (const ins of instructions) {
    if (seen.has(ins.fileId)) continue;
    seen.add(ins.fileId);
    const f = await store.files.get(ins.fileId);
    if (!f) plan.missingPdfs++;
    else {
      plan.pdfs++;
      plan.pdfBytes += fileSize(f);
    }
  }
  for (const set of sets) {
    for (const id of setFileIds(set)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const f = await store.files.get(id);
      if (f) {
        plan.photos++;
        plan.photoBytes += fileSize(f);
      }
    }
  }
  return plan;
}

export async function lastBackup(store: Store): Promise<LastBackup | undefined> {
  return (await store.kv.get(LAST_KEY))?.value as LastBackup | undefined;
}

export async function markBackupSaved(store: Store, info: LastBackup) {
  await store.kv.put({ id: LAST_KEY, value: info });
}

/** Lesbarer Dateiname (ohne verbotene Zeichen). */
function safeName(s: string): string {
  return (
    s
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90)
      .replace(/[. ]+$/, '') || 'datei'
  );
}

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function backupFileName(at: number, withFiles: boolean): string {
  const d = new Date(at);
  return `noppi-bricks-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}${withFiles ? '' : '-ohne-dateien'}.zip`;
}

const README = (m: BackupManifest) =>
  t(
    'Noppi Bricks – Sicherung vom {0}\n\nEnthalten:\n  {1} Sets, {2} Anleitungen (mit Schritt-Aufteilung und Fortschritt),\n  {3} PDF-Anleitungen, {4} Fotos.\n\nWiederherstellen:\n  In der App unter Einstellungen → Sicherung → „Sicherung einspielen“ diese ZIP-Datei wählen.\n  Es wird nichts gelöscht: Fehlendes kommt dazu, neuere Stände auf dem Gerät bleiben erhalten.\n\nDie PDFs im Ordner „anleitungen“ und die Bilder in „fotos“ kannst du auch direkt öffnen.\nsammlung.json enthält die Daten der App, dazu eure Geburtstage und das Stickerheft (nicht von Hand ändern).\n\nNicht enthalten: Rebrickable-Schlüssel und Anmeldedaten.\n',
    [
      new Date(m.exportedAt).toLocaleString(LOCALE),
      m.sets.length,
      m.instructions.length,
      m.files.filter((f) => f.role === 'anleitung').length,
      m.files.filter((f) => f.role === 'foto').length,
    ],
  );

export interface CreatedBackup {
  blob: Blob;
  fileName: string;
  info: LastBackup;
}

/** Sicherung erstellen. Fortschritt in Bytes (Prüfsummen der Dateien). */
export async function createBackup(
  store: Store,
  opts: {
    withFiles: boolean;
    onProgress?: (done: number, total: number) => void;
    signal?: AbortSignal;
    forceZip64?: boolean;
    extras?: BackupExtras;
  },
): Promise<CreatedBackup> {
  const [sets, instructions, manufacturers, parts] = await Promise.all([
    store.sets.all(),
    store.instructions.all(),
    store.manufacturers.all(),
    store.parts.all(),
  ]);
  const exportedAt = Date.now();
  const brand = new Map<string, string>([
    ...MANUFACTURERS.map((m) => [m.id, m.name] as const),
    ...manufacturers.map((m) => [m.id, m.name] as const),
  ]);
  const setById = new Map(sets.map((s) => [s.id, s]));
  const used = new Set<string>();
  const unique = (dir: string, base: string, ext: string) => {
    let path = `${dir}/${safeName(base)}.${ext}`;
    for (let i = 2; used.has(path.toLowerCase()); i++) path = `${dir}/${safeName(base)} (${i}).${ext}`;
    used.add(path.toLowerCase());
    return path;
  };
  const label = (set: BrickSet | undefined) =>
    set ? [brand.get(set.manufacturerId), set.setNumber, set.name].filter(Boolean).join(' ') : '';

  const files: BackupFileInfo[] = [];
  const data: ZipInput[] = [];
  if (opts.withFiles) {
    const seen = new Set<string>();
    const add = async (id: string, role: BackupFileInfo['role'], base: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const f = await store.files.get(id);
      if (!f?.blob) return;
      const type = f.type || f.blob.type || (role === 'anleitung' ? 'application/pdf' : 'image/jpeg');
      const ext = EXT[type] ?? (/\.([a-z0-9]{2,4})$/i.exec(f.name)?.[1].toLowerCase() || 'bin');
      const path = unique(role === 'anleitung' ? 'anleitungen' : 'fotos', base || f.name.replace(/\.[^.]+$/, ''), ext);
      files.push({ id, name: f.name, type, size: f.blob.size, createdAt: f.createdAt, path, role });
      data.push({ name: path, data: f.blob });
    };
    for (const ins of instructions) {
      const set = setById.get(ins.setId);
      // Eigener Titel (z. B. „Heft 2“) nur, wenn er mehr sagt als „Bauanleitung“
      const generic = !ins.title || ins.title === set?.name || /^(bau)?anleitung(en)?$/i.test(ins.title.trim());
      const extra = generic ? '' : ` – ${ins.title}`;
      await add(ins.fileId, 'anleitung', `${label(set)}${extra}`);
    }
    for (const set of sets) {
      if (set.imageFileId) await add(set.imageFileId, 'foto', label(set));
      for (const p of set.photos ?? []) await add(p.fileId, 'foto', `${label(set)} – Bau-Tagebuch`);
    }
  }

  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app: APP_VERSION,
    exportedAt,
    withFiles: opts.withFiles,
    sets,
    instructions,
    manufacturers,
    parts,
    files,
    ...(opts.extras ? { extras: opts.extras } : {}),
  };
  const blob = await createZip(
    [{ name: MANIFEST, data: JSON.stringify(manifest) }, { name: 'LIESMICH.txt', data: README(manifest) }, ...data],
    { date: new Date(exportedAt), onProgress: opts.onProgress, signal: opts.signal, forceZip64: opts.forceZip64 },
  );
  return {
    blob,
    fileName: backupFileName(exportedAt, opts.withFiles),
    info: { at: exportedAt, withFiles: opts.withFiles, size: blob.size, sets: sets.length },
  };
}

// --- Einspielen ---

export class BackupError extends Error {}

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max = 1000) => typeof v === 'string' && v.length <= max;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const ID = 200;

function validSet(v: unknown): v is BrickSet {
  return (
    obj(v) &&
    str(v.id, ID) &&
    str(v.manufacturerId, ID) &&
    str(v.name) &&
    typeof v.setNumber === 'string' &&
    num(v.updatedAt) &&
    num(v.createdAt) &&
    typeof v.status === 'string' &&
    v.status in STATUS_LABEL &&
    (v.scale === 'system' || v.scale === 'gross') &&
    (v.imageFileId === undefined || str(v.imageFileId, ID)) &&
    validPhotos(v.photos) &&
    validMissing(v.missing)
  );
}
function validInstruction(v: unknown): v is Instruction {
  return (
    obj(v) &&
    str(v.id, ID) &&
    str(v.setId, ID) &&
    str(v.fileId, ID) &&
    typeof v.title === 'string' &&
    typeof v.fileName === 'string' &&
    num(v.updatedAt) &&
    num(v.pageCount) &&
    Array.isArray(v.pages) &&
    obj(v.progress) &&
    num(v.progress.page) &&
    num(v.progress.idx) &&
    (v.method === 'text' || v.method === 'bild' || v.method === 'seiten')
  );
}
function validManufacturer(v: unknown): v is CustomManufacturer {
  return obj(v) && str(v.id, ID) && str(v.name) && num(v.updatedAt) && (v.scale === 'system' || v.scale === 'gross');
}
function validParts(v: unknown): v is PartsList {
  return obj(v) && str(v.id, ID) && str(v.setId, ID) && Array.isArray(v.lots) && num(v.updatedAt);
}
function validFile(v: unknown): v is BackupFileInfo {
  return (
    obj(v) &&
    str(v.id, ID) &&
    str(v.path, 400) &&
    typeof v.name === 'string' &&
    typeof v.type === 'string' &&
    num(v.size) &&
    (v.role === 'anleitung' || v.role === 'foto')
  );
}

type Verdict = 'neu' | 'neuer' | 'aktuell';
const verdict = (local: { updatedAt: number } | undefined, incoming: { updatedAt: number }): Verdict =>
  !local ? 'neu' : incoming.updatedAt > local.updatedAt ? 'neuer' : 'aktuell';

export interface Counts {
  neu: number;
  neuer: number;
  aktuell: number;
}

export interface BackupPreview {
  file: Blob;
  manifest: BackupManifest;
  entries: Map<string, ZipEntry>;
  sets: Counts;
  instructions: Counts;
  manufacturers: Counts;
  parts: Counts;
  /** Dateien, die auf diesem Gerät fehlen und aus der Sicherung ergänzt werden */
  addFiles: BackupFileInfo[];
  addBytes: number;
  /** Ungültige Einträge, die übersprungen werden */
  invalid: number;
  /** Datensatz-Entscheidungen (intern) */
  plan: {
    sets: BrickSet[];
    instructions: Instruction[];
    manufacturers: CustomManufacturer[];
    parts: PartsList[];
    /** Anleitungen, deren alte PDF nach der Übernahme nicht mehr gebraucht wird */
    replacedFiles: string[];
  };
}

const zero = (): Counts => ({ neu: 0, neuer: 0, aktuell: 0 });

/** Sicherung lesen und mit den Daten auf dem Gerät vergleichen (ändert noch nichts). */
export async function inspectBackup(store: Store, file: Blob): Promise<BackupPreview> {
  let entries: ZipEntry[];
  try {
    entries = await readZip(file);
  } catch (e) {
    throw new BackupError(
      e instanceof ZipError ? t('Das ist keine gültige Sicherung: {0}', [e.message]) : t('Die Datei kann nicht gelesen werden.'),
    );
  }
  const byName = new Map(entries.map((e) => [e.name, e]));
  const manifestEntry = byName.get(MANIFEST);
  if (!manifestEntry) throw new BackupError(t('Das ist keine Sicherung von Noppi Bricks (sammlung.json fehlt).'));
  let raw: unknown;
  try {
    raw = JSON.parse(await entryText(file, manifestEntry));
  } catch (e) {
    throw new BackupError(e instanceof ZipError ? e.message : t('sammlung.json ist beschädigt.'));
  }
  if (!obj(raw) || raw.format !== BACKUP_FORMAT) throw new BackupError(t('Das ist keine Sicherung von Noppi Bricks.'));
  if (!num(raw.version) || (raw.version as number) > BACKUP_VERSION) {
    throw new BackupError(
      t('Diese Sicherung stammt aus einer neueren Version der App. Bitte die App zuerst aktualisieren (Seite neu laden).'),
    );
  }
  let invalid = 0;
  const list = <T>(v: unknown, ok: (x: unknown) => x is T): T[] => {
    if (!Array.isArray(v)) return [];
    const good = v.filter(ok);
    invalid += v.length - good.length;
    return good;
  };
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    version: raw.version as number,
    app: str(raw.app, 40) ? (raw.app as string) : '?',
    exportedAt: num(raw.exportedAt) ? (raw.exportedAt as number) : 0,
    withFiles: raw.withFiles === true,
    sets: list(raw.sets, validSet),
    instructions: list(raw.instructions, validInstruction),
    manufacturers: list(raw.manufacturers, validManufacturer),
    parts: list(raw.parts, validParts),
    files: list(raw.files, validFile).filter((f) => byName.has(f.path)),
    extras: obj(raw.extras) ? { birthdays: raw.extras.birthdays, stickers: raw.extras.stickers } : undefined,
  };

  const preview: BackupPreview = {
    file,
    manifest,
    entries: byName,
    sets: zero(),
    instructions: zero(),
    manufacturers: zero(),
    parts: zero(),
    addFiles: [],
    addBytes: 0,
    invalid,
    plan: { sets: [], instructions: [], manufacturers: [], parts: [], replacedFiles: [] },
  };
  const fileInBackup = new Map(manifest.files.map((f) => [f.id, f]));
  const hasLocalFile = async (id: string) => !!(await store.files.get(id));

  for (const m of manifest.manufacturers) {
    const v = verdict(await store.manufacturers.get(m.id), m);
    preview.manufacturers[v]++;
    if (v !== 'aktuell') preview.plan.manufacturers.push(m);
  }
  const finalSets = new Map((await store.sets.all()).map((s) => [s.id, s]));
  for (const s of manifest.sets) {
    const v = verdict(finalSets.get(s.id), s);
    preview.sets[v]++;
    if (v !== 'aktuell') {
      preview.plan.sets.push(s);
      finalSets.set(s.id, s);
    }
  }
  const finalInstructions = new Map((await store.instructions.all()).map((i) => [i.id, i]));
  for (const ins of manifest.instructions) {
    if (!finalSets.has(ins.setId)) {
      preview.invalid++;
      continue;
    }
    const local = finalInstructions.get(ins.id);
    let v = verdict(local, ins);
    if (v === 'neuer' && local && local.fileId !== ins.fileId) {
      // Andere PDF zugeordnet: nur übernehmen, wenn die neue PDF verfügbar ist – sonst ginge die vorhandene verloren
      if (!fileInBackup.has(ins.fileId) && !(await hasLocalFile(ins.fileId))) v = 'aktuell';
      else preview.plan.replacedFiles.push(local.fileId);
    }
    preview.instructions[v]++;
    if (v !== 'aktuell') {
      preview.plan.instructions.push(ins);
      finalInstructions.set(ins.id, ins);
    }
  }
  for (const p of manifest.parts) {
    if (!finalSets.has(p.setId)) {
      preview.invalid++;
      continue;
    }
    const v = verdict(await store.parts.get(p.id), p);
    preview.parts[v]++;
    if (v !== 'aktuell') preview.plan.parts.push(p);
  }
  // Dateien, die nach dem Einspielen gebraucht werden und auf dem Gerät fehlen
  const needed = new Set<string>();
  for (const i of finalInstructions.values()) needed.add(i.fileId);
  for (const s of finalSets.values()) for (const f of setFileIds(s)) needed.add(f);
  for (const id of needed) {
    const f = fileInBackup.get(id);
    if (f && !(await hasLocalFile(id))) {
      preview.addFiles.push(f);
      preview.addBytes += f.size;
    }
  }
  // Alte PDFs nur aufräumen, wenn keine Anleitung sie mehr braucht
  preview.plan.replacedFiles = preview.plan.replacedFiles.filter((id) => !needed.has(id));
  return preview;
}

export interface ImportResult {
  sets: number;
  instructions: number;
  manufacturers: number;
  parts: number;
  pdfs: number;
  photos: number;
  /** Dateien, die beschädigt waren und übersprungen wurden */
  badFiles: number;
}

const isPdf = async (b: Blob) => {
  const h = new Uint8Array(await b.slice(0, 4).arrayBuffer());
  return h[0] === 0x25 && h[1] === 0x50 && h[2] === 0x44 && h[3] === 0x46;
};

/** Sicherung einspielen (nach inspectBackup). */
export async function importBackup(
  store: Store,
  preview: BackupPreview,
  onProgress?: (done: number, total: number) => void,
): Promise<ImportResult> {
  const now = Date.now();
  const res: ImportResult = { sets: 0, instructions: 0, manufacturers: 0, parts: 0, pdfs: 0, photos: 0, badFiles: 0 };
  // Zuerst die Dateien, dann die Datensätze, die auf sie verweisen
  let done = 0;
  for (const f of preview.addFiles) {
    const entry = preview.entries.get(f.path);
    try {
      if (!entry) throw new Error('fehlt');
      const blob = await entryBlob(preview.file, entry, f.type);
      if (blob.size !== f.size || (f.role === 'anleitung' && !(await isPdf(blob)))) throw new Error(t('beschädigt'));
      await store.files.put({ id: f.id, name: f.name, type: f.type, size: f.size, blob, createdAt: f.createdAt || now });
      if (f.role === 'anleitung') res.pdfs++;
      else res.photos++;
    } catch {
      res.badFiles++;
    }
    done += f.size;
    onProgress?.(done, preview.addBytes);
  }
  for (const m of preview.plan.manufacturers) {
    await store.manufacturers.put({ ...m, updatedAt: now });
    res.manufacturers++;
  }
  for (const s of preview.plan.sets) {
    await store.sets.put({ ...s, updatedAt: now });
    res.sets++;
  }
  for (const i of preview.plan.instructions) {
    await store.instructions.put({ ...i, updatedAt: now });
    res.instructions++;
  }
  for (const p of preview.plan.parts) {
    await store.parts.put({ ...p, updatedAt: now });
    res.parts++;
  }
  for (const id of preview.plan.replacedFiles) await store.files.delete(id);
  return res;
}
