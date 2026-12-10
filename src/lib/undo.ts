// Rückgängig nach dem Löschen: vorher alles einsammeln, was mitgelöscht wird, und es bei Bedarf
// wieder zurückschreiben. Mit Online-Konto bekommen die wiederhergestellten Datensätze einen neueren
// Zeitstempel als die Löschung, damit die anderen Geräte sie wieder übernehmen.
import { deleteInstruction, deleteSetDeep, notifyChange, storePromise, type Store } from './db';
import { setFileIds, type BrickSet, type Instruction, type PartsList, type StoredFile } from '../types';

type KvRow = NonNullable<Awaited<ReturnType<Store['kv']['get']>>>;

export interface SetSnapshot {
  set: BrickSet;
  instructions: Instruction[];
  files: StoredFile[];
  parts?: PartsList;
  draft?: KvRow;
}

export interface InstructionSnapshot {
  instruction: Instruction;
  file?: StoredFile;
}

/** Neuer als die Löschung (die mindestens updatedAt + 1 und „jetzt“ trägt) */
const fresh = (updatedAt: number) => Math.max(Date.now() + 1, updatedAt + 2);

async function getFile(s: Store, id: string, into: StoredFile[]) {
  if (into.some((f) => f.id === id)) return;
  const f = await s.files.get(id);
  if (f) into.push(f);
}

async function restoreFiles(s: Store, files: StoredFile[]) {
  for (const f of files) {
    await s.files.put(f);
    // Noch nicht abgeschickte Löschung des Fotos online verwerfen
    await s.raw.outbox.delete(`photo-del:${f.id}`);
  }
}

export async function snapshotSet(id: string): Promise<SetSnapshot | null> {
  const s = await storePromise;
  const set = await s.sets.get(id);
  if (!set) return null;
  const instructions = await s.instructions.where('setId', id);
  const files: StoredFile[] = [];
  for (const ins of instructions) await getFile(s, ins.fileId, files);
  for (const f of setFileIds(set)) await getFile(s, f, files);
  return { set, instructions, files, parts: await s.parts.get(id), draft: await s.kv.get(`pl-draft|${id}`) };
}

/** Set löschen und das Gelöschte zurückgeben (für „Rückgängig“) */
export async function deleteSetWithUndo(id: string): Promise<SetSnapshot | null> {
  const snap = await snapshotSet(id);
  await deleteSetDeep(id);
  return snap;
}

export async function restoreSet(snap: SetSnapshot) {
  const s = await storePromise;
  await restoreFiles(s, snap.files);
  if (snap.parts) await s.parts.put({ ...snap.parts, updatedAt: fresh(snap.parts.updatedAt) });
  for (const ins of snap.instructions) await s.instructions.put({ ...ins, updatedAt: fresh(ins.updatedAt) });
  if (snap.draft) await s.kv.put(snap.draft);
  // Das Set zuletzt: beim Abgleich sind seine Fotos dann schon da
  await s.sets.put({ ...snap.set, updatedAt: fresh(snap.set.updatedAt) });
  notifyChange();
}

export async function deleteInstructionWithUndo(id: string): Promise<InstructionSnapshot | null> {
  const s = await storePromise;
  const instruction = await s.instructions.get(id);
  if (!instruction) return null;
  const file = await s.files.get(instruction.fileId);
  await deleteInstruction(id);
  return { instruction, file };
}

export async function restoreInstruction(snap: InstructionSnapshot) {
  const s = await storePromise;
  if (snap.file) await restoreFiles(s, [snap.file]);
  await s.instructions.put({ ...snap.instruction, updatedAt: fresh(snap.instruction.updatedAt) });
  notifyChange();
}

/** Foto aus dem Bau-Tagebuch zurückholen (an seiner alten Stelle) */
export async function restorePhoto(setId: string, photo: NonNullable<BrickSet['photos']>[number], index: number, file?: StoredFile) {
  const s = await storePromise;
  if (file) await restoreFiles(s, [file]);
  const cur = await s.sets.get(setId);
  if (!cur) return;
  const photos = [...(cur.photos ?? [])].filter((p) => p.fileId !== photo.fileId);
  photos.splice(Math.min(index, photos.length), 0, photo);
  await s.sets.put({ ...cur, photos, updatedAt: fresh(cur.updatedAt) });
  notifyChange();
}
