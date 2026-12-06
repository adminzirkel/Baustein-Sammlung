import { useEffect, useState } from 'preact/hooks';
import { Icon, TopBar, toast } from '../components/ui';
import { pick, useCatalog } from '../lib/catalog';
import { getSettings, notifyChange, storePromise } from '../lib/db';
import { useFileUrl } from '../lib/hooks';
import { loadPartsInBackground } from '../lib/parts';
import { RebrickableError, lookupSet } from '../lib/rebrickable';
import { back, navigate } from '../lib/router';
import { downscaleImage, uuid } from '../lib/util';
import { STATUS_LABEL, type BrickScale, type BrickSet, type SetStatus } from '../types';

type Draft = Omit<BrickSet, 'id' | 'createdAt' | 'updatedAt'>;

const EMPTY: Draft = {
  manufacturerId: 'lego',
  setNumber: '',
  name: '',
  status: 'ovp',
  scale: 'system',
};

export function SetForm({ id, fromShare }: { id?: string; fromShare?: boolean }) {
  const catalog = useCatalog();
  const [draft, setDraft] = useState<Draft | null>(id ? null : EMPTY);
  const [orig, setOrig] = useState<BrickSet | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const savedPhoto = useFileUrl(orig?.imageFileId);

  useEffect(() => {
    if (!id) return;
    storePromise.then(async (s) => {
      const set = await s.sets.get(id);
      if (!set) return navigate('/', true);
      setOrig(set);
      const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = set;
      setDraft(rest);
    });
  }, [id]);

  useEffect(() => {
    if (!photo) return;
    const u = URL.createObjectURL(photo);
    setPhotoUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  if (!draft) return <div class="loading">Lade …</div>;
  const m = pick(catalog, draft.manufacturerId);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });

  const onManufacturer = (mid: string) => {
    const nm = pick(catalog, mid);
    setDraft({ ...draft, manufacturerId: mid, scale: nm.scale });
    setLookupMsg(null);
  };

  const doLookup = async () => {
    const settings = await getSettings();
    if (!settings.rebrickableKey) {
      setLookupMsg('Für den automatischen Abruf wird ein kostenloser Rebrickable-Schlüssel benötigt (Einstellungen).');
      return;
    }
    if (!draft.setNumber.trim()) {
      setLookupMsg('Bitte zuerst die Setnummer eingeben.');
      return;
    }
    setBusy(true);
    setLookupMsg(null);
    try {
      const r = await lookupSet(draft.setNumber, settings.rebrickableKey);
      setDraft({
        ...draft,
        name: r.name,
        year: r.year,
        pieces: r.pieces,
        theme: r.theme ?? draft.theme,
        imageUrl: r.imageUrl ?? draft.imageUrl,
      });
      setLookupMsg(`Gefunden: ${r.name} (${r.year})`);
    } catch (e) {
      setLookupMsg(e instanceof RebrickableError ? e.message : 'Abruf fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPhoto(await downscaleImage(f));
    } catch {
      toast('Das Foto konnte nicht gelesen werden.');
    }
  };

  const save = async (e: Event) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      toast('Bitte einen Namen eingeben.');
      return;
    }
    setBusy(true);
    const s = await storePromise;
    const now = Date.now();
    let imageFileId = draft.imageFileId;
    if (photo) {
      if (imageFileId) await s.files.delete(imageFileId);
      imageFileId = uuid();
      await s.files.put({ id: imageFileId, name: 'foto.jpg', type: 'image/jpeg', size: photo.size, blob: photo, createdAt: now });
    }
    const rec: BrickSet = {
      ...draft,
      name: draft.name.trim(),
      setNumber: draft.setNumber.trim(),
      imageFileId,
      id: orig?.id ?? uuid(),
      createdAt: orig?.createdAt ?? now,
      updatedAt: now,
    };
    await s.sets.put(rec);
    notifyChange();
    setBusy(false);
    // Teileliste und Bauideen im Hintergrund holen (LEGO/Duplo mit Schlüssel)
    void loadPartsInBackground(rec, m);
    navigate(fromShare ? `/set/${rec.id}/anleitung/geteilt` : `/set/${rec.id}`, true);
  };

  const preview = photoUrl ?? savedPhoto ?? draft.imageUrl;
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));

  return (
    <div class="view">
      <TopBar title={id ? 'Set bearbeiten' : 'Neues Set'} onBack={() => back(id ? `/set/${id}` : '/')} />
      <form class="form" onSubmit={save}>
        <label class="field">
          <span>Hersteller</span>
          <select value={draft.manufacturerId} onChange={(e) => onManufacturer((e.target as HTMLSelectElement).value)}>
            {catalog.map((c) => (
              <option value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>

        <div class="field-row">
          <label class="field grow">
            <span>Setnummer</span>
            <input
              value={draft.setNumber}
              inputMode="text"
              autoComplete="off"
              placeholder={m.numberHint ?? 'Nummer auf dem Karton'}
              onInput={(e) => set('setNumber', (e.target as HTMLInputElement).value)}
            />
          </label>
          {m.dataSource === 'rebrickable' && (
            <button type="button" class="btn btn-secondary field-btn" onClick={doLookup} disabled={busy}>
              <Icon name="search" /> Daten laden
            </button>
          )}
        </div>
        {lookupMsg && <p class="hint">{lookupMsg}</p>}

        <label class="field">
          <span>Name</span>
          <input value={draft.name} required onInput={(e) => set('name', (e.target as HTMLInputElement).value)} />
        </label>

        <div class="field-row">
          <label class="field grow">
            <span>Teile</span>
            <input
              inputMode="numeric"
              value={draft.pieces ?? ''}
              onInput={(e) => set('pieces', num((e.target as HTMLInputElement).value))}
            />
          </label>
          <label class="field grow">
            <span>Jahr</span>
            <input
              inputMode="numeric"
              value={draft.year ?? ''}
              onInput={(e) => set('year', num((e.target as HTMLInputElement).value))}
            />
          </label>
        </div>

        <label class="field">
          <span>Thema / Serie</span>
          <input value={draft.theme ?? ''} onInput={(e) => set('theme', (e.target as HTMLInputElement).value || undefined)} />
        </label>

        <fieldset class="field">
          <legend>Zustand</legend>
          <div class="segmented">
            {(Object.keys(STATUS_LABEL) as SetStatus[]).map((st) => (
              <button type="button" class={draft.status === st ? 'on' : ''} onClick={() => set('status', st)}>
                {STATUS_LABEL[st]}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset class="field">
          <legend>Steingröße</legend>
          <div class="segmented">
            {(
              [
                ['system', 'Normal'],
                ['gross', 'Groß (Duplo-Format)'],
              ] as [BrickScale, string][]
            ).map(([v, l]) => (
              <button type="button" class={draft.scale === v ? 'on' : ''} onClick={() => set('scale', v)}>
                {l}
              </button>
            ))}
          </div>
        </fieldset>

        <div class="field">
          <span>Foto</span>
          <div class="photo-row">
            {preview ? <img class="photo-prev" src={preview} alt="Vorschau" /> : <div class="photo-prev photo-empty" />}
            <label class="btn btn-secondary">
              <Icon name="camera" /> Foto aufnehmen oder wählen
              <input
                type="file"
                accept="image/*"
                capture="environment"
                class="visually-hidden"
                onChange={(e) => onPhoto((e.target as HTMLInputElement).files?.[0])}
              />
            </label>
          </div>
        </div>

        <div class="field-row">
          <label class="field grow">
            <span>Kaufdatum</span>
            <input type="date" value={draft.purchaseDate ?? ''} onInput={(e) => set('purchaseDate', (e.target as HTMLInputElement).value || undefined)} />
          </label>
          <label class="field grow">
            <span>Preis (€)</span>
            <input
              inputMode="decimal"
              value={draft.price != null ? String(draft.price).replace('.', ',') : ''}
              onInput={(e) => set('price', num((e.target as HTMLInputElement).value))}
            />
          </label>
        </div>

        <label class="field">
          <span>Notizen</span>
          <textarea rows={3} value={draft.notes ?? ''} onInput={(e) => set('notes', (e.target as HTMLTextAreaElement).value || undefined)} />
        </label>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary btn-wide" disabled={busy}>
            <Icon name="check" /> Speichern
          </button>
        </div>
      </form>
    </div>
  );
}
