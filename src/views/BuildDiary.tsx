// Abschnitt „Bau-Tagebuch“ in der Set-Ansicht: angefangen, Bauzeit, fertig gebaut, Fortschrittsfotos.
import { useState } from 'preact/hooks';
import { Icon, Sheet, confirmDialog, toast } from '../components/ui';
import { notifyChange, storePromise } from '../lib/db';
import { useFileUrl } from '../lib/hooks';
import { downscaleImage, formatDuration, uuid } from '../lib/util';
import { isOwned, type BrickSet, type BuildPhoto, type Instruction } from '../types';

const MAX_PHOTOS = 200;
const dateDe = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('de-DE');

/** Bauzeit und Beginn über alle Teile der Anleitung */
export function buildSummary(ins: Instruction[]) {
  const ms = ins.reduce((n, i) => n + (i.buildMs ?? 0), 0);
  const starts = ins.map((i) => i.startedAt).filter((x): x is number => !!x);
  return { ms, startedAt: starts.length ? Math.min(...starts) : undefined };
}

function Thumb({ p, onOpen }: { p: BuildPhoto; onOpen: () => void }) {
  const url = useFileUrl(p.fileId);
  return (
    <li>
      <button
        type="button"
        class="diary-thumb"
        onClick={onOpen}
        aria-label={`Foto vom ${new Date(p.at).toLocaleDateString('de-DE')} öffnen`}
      >
        {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : <Icon name="camera" />}
      </button>
    </li>
  );
}

function BigPhoto({ p }: { p: BuildPhoto }) {
  const url = useFileUrl(p.fileId);
  return url ? (
    <img class="diary-big" src={url} alt="" />
  ) : (
    <p class="muted small">Das Foto ist auf diesem Gerät (noch) nicht da – es kommt mit dem nächsten Abgleich.</p>
  );
}

export function BuildDiary({ set, ins }: { set: BrickSet; ins: Instruction[] }) {
  const [open, setOpen] = useState<BuildPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const photos = set.photos ?? [];
  const { ms, startedAt } = buildSummary(ins);
  if (!isOwned(set)) return null;
  const hasData = photos.length > 0 || ms > 0 || !!startedAt || !!set.builtAt;
  if (!hasData && set.status === 'ovp') return null;

  const addPhotos = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    try {
      const s = await storePromise;
      const added: BuildPhoto[] = [];
      for (const f of files) {
        if (photos.length + added.length >= MAX_PHOTOS) {
          toast(`Höchstens ${MAX_PHOTOS} Fotos pro Set.`);
          break;
        }
        try {
          const blob = await downscaleImage(f, 1600);
          const id = uuid();
          await s.files.put({ id, name: 'bau-foto.jpg', type: 'image/jpeg', size: blob.size, blob, createdAt: Date.now() });
          added.push({ fileId: id, at: f.lastModified && f.lastModified < Date.now() ? f.lastModified : Date.now() });
        } catch {
          toast('Ein Foto konnte nicht gelesen werden.');
        }
      }
      if (!added.length) return;
      const cur = (await s.sets.get(set.id)) ?? set;
      const next = [...(cur.photos ?? []), ...added].sort((a, b) => a.at - b.at);
      await s.sets.put({ ...cur, photos: next, updatedAt: Date.now() });
      notifyChange();
      toast(added.length === 1 ? 'Foto gespeichert' : `${added.length} Fotos gespeichert`);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async (p: BuildPhoto) => {
    const ok = await confirmDialog({
      title: 'Foto löschen?',
      text: 'Das Foto wird aus dem Bau-Tagebuch entfernt.',
      confirm: 'Löschen',
      danger: true,
    });
    if (!ok) return;
    const s = await storePromise;
    const cur = (await s.sets.get(set.id)) ?? set;
    const next = (cur.photos ?? []).filter((x) => x.fileId !== p.fileId);
    await s.sets.put({ ...cur, photos: next.length ? next : undefined, updatedAt: Date.now() });
    notifyChange();
    // Set-Foto nicht mitlöschen, falls dieselbe Datei
    if (cur.imageFileId !== p.fileId) await s.files.delete(p.fileId);
    setOpen(null);
    toast('Foto gelöscht');
  };

  const makeCover = async (p: BuildPhoto) => {
    const s = await storePromise;
    const cur = (await s.sets.get(set.id)) ?? set;
    const old = cur.imageFileId;
    await s.sets.put({ ...cur, imageFileId: p.fileId, updatedAt: Date.now() });
    notifyChange();
    // altes Set-Foto aufräumen, wenn es nicht im Tagebuch steht
    if (old && old !== p.fileId && !(cur.photos ?? []).some((x) => x.fileId === old)) await s.files.delete(old);
    setOpen(null);
    toast('Als Set-Foto übernommen');
  };

  return (
    <section class="section">
      <h3 class="section-title">Bau-Tagebuch</h3>
      {(startedAt || ms > 0 || set.builtAt) && (
        <dl class="facts">
          {startedAt && (
            <div>
              <dt>Angefangen</dt>
              <dd>{new Date(startedAt).toLocaleDateString('de-DE')}</dd>
            </div>
          )}
          {ms > 0 && (
            <div>
              <dt>Bauzeit</dt>
              <dd>{formatDuration(ms)}</dd>
            </div>
          )}
          {set.builtAt && (
            <div>
              <dt>Fertig gebaut</dt>
              <dd>{dateDe(set.builtAt)}</dd>
            </div>
          )}
        </dl>
      )}
      {photos.length > 0 && (
        <ul class="diary-grid">
          {photos.map((p) => (
            <Thumb key={p.fileId} p={p} onOpen={() => setOpen(p)} />
          ))}
        </ul>
      )}
      {!hasData && (
        <p class="muted small">Halte deinen Baufortschritt mit Fotos fest. Die Bauzeit zählt die App beim Bauen mit der Anleitung mit.</p>
      )}
      <label class={'btn btn-secondary' + (busy ? ' disabled' : '')}>
        {busy ? <span class="mini-spin" aria-hidden="true" /> : <Icon name="camera" />} Foto hinzufügen
        <input
          type="file"
          accept="image/*"
          multiple
          hidden
          disabled={busy}
          onChange={(e) => {
            const input = e.target as HTMLInputElement;
            const files = [...(input.files ?? [])];
            input.value = '';
            void addPhotos(files);
          }}
        />
      </label>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? new Date(open.at).toLocaleDateString('de-DE') : ''}>
        {open && (
          <div class="sheet-body diary-sheet">
            <BigPhoto p={open} />
            <div class="btn-row">
              {set.imageFileId !== open.fileId && (
                <button class="btn btn-secondary" onClick={() => makeCover(open)}>
                  <Icon name="check" /> Als Set-Foto
                </button>
              )}
              <button class="btn btn-danger-ghost" onClick={() => removePhoto(open)}>
                <Icon name="trash" /> Löschen
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </section>
  );
}
