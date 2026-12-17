import { useEffect, useRef, useState } from 'preact/hooks';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { NoppiTip } from '../components/Help';
import { ImageCropper } from '../components/ImageCropper';
import { ImageSearch } from '../components/ImageSearch';
import { BrickArt, Icon, TopBar, toast } from '../components/ui';
import { matchManufacturer, scannerSupported } from '../lib/barcode';
import { pick, useCatalog } from '../lib/catalog';
import { getCloudState, useCloud } from '../lib/cloud';
import { getSettings, notifyChange, storePromise } from '../lib/db';
import { findByEan, findSetInfo, requestAutoSearch, type EanHit, type SetInfo } from '../lib/finder';
import { useFileUrl } from '../lib/hooks';
import { downloadImage, hasTouch, imageFromPaste } from '../lib/images';
import { loadPartsInBackground } from '../lib/parts';
import { RebrickableError, lookupSet } from '../lib/rebrickable';
import { back, navigate } from '../lib/router';
import { clearShared, getShared, takeSharedFile } from '../lib/shared';
import { decimalText, nf, uuid } from '../lib/util';
import { STATUS_LABEL, isOwned, type BrickScale, type BrickSet, type SetStatus } from '../types';

import { LOCALE, t, tx } from '../i18n';

type Draft = Omit<BrickSet, 'id' | 'createdAt' | 'updatedAt'>;

/** auto: beim Tippen (eigene Eingaben bleiben), manuell: Knopf (überschreibt), ergaenzen: nur leere Felder */
type LookupMode = 'auto' | 'manuell' | 'ergaenzen';

interface LookupState {
  busy: boolean;
  msg?: string;
  candidates?: SetInfo[];
  applied?: string;
  /** Vorschläge aus der Websuche nach einem Strichcode */
  eanHits?: EanHit[];
  /** Rebrickable-Schlüssel fehlt: Link zur Anleitung zeigen */
  needKey?: boolean;
}

/** Setnummer ohne Variante („60337-1“ → „60337“) für den Doppelt-Vergleich */
const baseNr = (nr: string) =>
  nr
    .trim()
    .toLowerCase()
    .replace(/-\d{1,2}$/, '');

// „Daten ergänzen“ aus der Set-Ansicht: Formular öffnet sich und sucht sofort
const infoRequests = new Set<string>();
export const requestInfoLookup = (setId: string) => infoRequests.add(setId);

const EMPTY: Draft = {
  manufacturerId: 'lego',
  setNumber: '',
  name: '',
  status: 'ovp',
  scale: 'system',
};

export function SetForm({ id, fromShare, sharedImage, wish }: { id?: string; fromShare?: boolean; sharedImage?: boolean; wish?: boolean }) {
  const catalog = useCatalog();
  const [draft, setDraft] = useState<Draft | null>(id ? null : { ...EMPTY, status: wish ? 'wunsch' : 'ovp' });
  const [orig, setOrig] = useState<BrickSet | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string>();
  /** Bild, das gerade zugeschnitten wird */
  const [cropSrc, setCropSrc] = useState<Blob | null>(null);
  const [imgSearch, setImgSearch] = useState(false);
  /** eigenes Foto entfernt (wird beim Speichern gelöscht) */
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState<LookupState>({ busy: false });
  const savedPhoto = useFileUrl(orig?.imageFileId);
  const cloud = useCloud();
  /** Felder, die der Nutzer selbst eingetippt hat – die automatische Suche lässt sie stehen */
  const touched = useRef(new Set<keyof Draft>());
  const lastAuto = useRef('');
  const reqId = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const lookupRef = useRef<(mode: LookupMode) => void>();
  const [scanning, setScanning] = useState(false);
  const [dupe, setDupe] = useState<BrickSet | null>(null);
  /** Bisher benutzte Aufbewahrungsorte als Vorschläge */
  const [places, setPlaces] = useState<string[]>([]);
  const canScan = !id && scannerSupported();

  useEffect(() => {
    storePromise.then(async (s) => {
      const all = await s.sets.all();
      const seen = new Map<string, string>();
      for (const x of all) {
        const p = x.location?.trim();
        if (p && !seen.has(p.toLowerCase())) seen.set(p.toLowerCase(), p);
      }
      setPlaces([...seen.values()].sort((a, b) => a.localeCompare(b, LOCALE, { numeric: true })));
    });
  }, []);

  // Neues Set: nach kurzer Tipp-Pause automatisch Daten suchen
  const nrKey = draft ? `${draft.manufacturerId}|${draft.setNumber.trim()}` : '';
  useEffect(() => {
    if (id || !draft) return;
    const nr = draft.setNumber.trim();
    if (nr.length < 3 || nrKey === lastAuto.current) return;
    const t = setTimeout(() => lookupRef.current?.('auto'), 900);
    return () => clearTimeout(t);
  }, [nrKey, cloud.phase]);

  // Neues Set: Hinweis, wenn es schon in der Sammlung ist (gleicher Strichcode oder gleiche Nummer)
  const dupeKey = draft ? `${draft.manufacturerId}|${baseNr(draft.setNumber)}|${draft.ean ?? ''}` : '';
  useEffect(() => {
    if (id || !draft) return;
    const nr = baseNr(draft.setNumber);
    const { ean, manufacturerId } = draft;
    if (nr.length < 3 && !ean) return setDupe(null);
    let cancelled = false;
    const t = setTimeout(async () => {
      const all = await (await storePromise).sets.all();
      if (cancelled) return;
      setDupe(
        all.find(
          (x) => (!!ean && x.ean === ean) || (nr.length >= 3 && x.manufacturerId === manufacturerId && baseNr(x.setNumber) === nr),
        ) ?? null,
      );
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [dupeKey]);

  // Bestehendes Set: „Daten ergänzen“
  useEffect(() => {
    if (id && draft && infoRequests.delete(id)) lookupRef.current?.('ergaenzen');
  }, [id, !!draft]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Kopiertes Bild mit Strg+V einfügen (z. B. aus der Bildsuche im Browser)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = imageFromPaste(e);
      if (!f) return;
      e.preventDefault();
      setImgSearch(false);
      setCropSrc(f);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  // Über „Teilen → Noppi Bricks“ empfangenes Bild: gleich zum Zuschneiden
  useEffect(() => {
    if (!sharedImage) return;
    getShared().then(async ({ files }) => {
      const f = files.find((x) => x.type.startsWith('image/'));
      const file = f && (await takeSharedFile(f.key));
      if (file) setCropSrc(file);
      else toast(t('Es wurde kein Bild empfangen.'));
    });
  }, [sharedImage]);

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

  if (!draft) return <div class="loading">{t('Lade …')}</div>;
  const m = pick(catalog, draft.manufacturerId);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    touched.current.add(k);
    setDraft({ ...draft, [k]: v });
  };

  const onManufacturer = (mid: string) => {
    const nm = pick(catalog, mid);
    setDraft({ ...draft, manufacturerId: mid, scale: nm.scale });
    setLook({ busy: false });
    lastAuto.current = '';
  };

  /** Gefundene Werte eintragen – je nach Modus ohne eigene Eingaben zu überschreiben. */
  const apply = (fields: Partial<Draft>, mode: LookupMode) =>
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d } as Record<string, unknown>;
      for (const [k, v] of Object.entries(fields)) {
        if (v === undefined || v === null || v === '') continue;
        const key = k as keyof Draft;
        const cur = d[key];
        const empty = cur === undefined || cur === null || cur === '';
        if (mode === 'manuell' || (mode === 'auto' && !touched.current.has(key)) || (mode === 'ergaenzen' && empty)) next[k] = v;
      }
      return next as Draft;
    });

  const lookup = async (mode: LookupMode) => {
    const nr = draft.setNumber.trim();
    if (!nr) {
      if (mode !== 'auto') setLook({ busy: false, msg: t('Bitte zuerst die Setnummer eingeben.') });
      return;
    }
    const isRebrickable = m.dataSource === 'rebrickable';
    if (!isRebrickable && getCloudState().phase !== 'bereit') {
      setLook({ busy: false, msg: t('Mit Online-Konto (Einstellungen) sucht die App Name, Teilezahl und Bild automatisch im Netz.') });
      return;
    }
    lastAuto.current = `${draft.manufacturerId}|${nr}`;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const my = ++reqId.current;
    const stale = () => my !== reqId.current;
    if (isRebrickable) {
      const settings = await getSettings();
      if (!settings.rebrickableKey) {
        setLook({ busy: false, needKey: true, msg: t('Für den automatischen Abruf brauchst du einen kostenlosen Rebrickable-Schlüssel.') });
        return;
      }
      setLook({ busy: true, msg: t('Suche bei Rebrickable …') });
      try {
        const r = await lookupSet(nr, settings.rebrickableKey);
        if (stale()) return;
        apply({ name: r.name, year: r.year, pieces: r.pieces, theme: r.theme, imageUrl: r.imageUrl }, mode);
        setLook({ busy: false, msg: t('Gefunden bei Rebrickable: {0} ({1})', [r.name, r.year]) });
      } catch (e) {
        if (!stale()) setLook({ busy: false, msg: e instanceof RebrickableError ? e.message : t('Abruf fehlgeschlagen.') });
      }
      return;
    }
    setLook({ busy: true, msg: t('Suche im Netz …') });
    try {
      const found = await findSetInfo(m, nr, ac.signal);
      if (stale()) return;
      const best = found.find((c) => c.match);
      if (best) {
        apply({ name: best.name, pieces: best.pieces, imageUrl: best.image }, mode);
        setLook({ busy: false, candidates: found, applied: best.url, msg: t('Gefunden auf {0} – bitte kurz prüfen.', [best.domain]) });
      } else if (found.length) {
        setLook({ busy: false, candidates: found, msg: t('Kein eindeutiger Treffer. Passt einer davon?') });
      } else {
        setLook({ busy: false, msg: t('Nichts gefunden – bitte Name selbst eintragen.') });
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError' && !stale()) setLook({ busy: false, msg: (e as Error).message });
    }
  };
  lookupRef.current = lookup;

  const takeCandidate = (c: SetInfo) => {
    apply({ name: c.name, pieces: c.pieces, imageUrl: c.image }, 'manuell');
    setLook({ ...look, applied: c.url, msg: t('Übernommen von {0}.', [c.domain]) });
  };

  /** Treffer zum Strichcode übernehmen: Hersteller, Nummer und gefundene Daten (überschreibt, denn Scannen ist eine bewusste Aktion). */
  const takeEanHit = (hit: EanHit, ean: string) => {
    const nm = matchManufacturer(catalog, hit.brand) ?? pick(catalog, 'sonstige');
    // Mit Name braucht es keine zweite Suche; ohne Name sucht die automatische Suche wie beim Tippen
    lastAuto.current = hit.name ? `${nm.id}|${hit.setNumber}` : '';
    setDraft((d) =>
      d
        ? {
            ...d,
            manufacturerId: nm.id,
            scale: nm.scale,
            setNumber: hit.setNumber,
            ean,
            name: hit.name ?? d.name,
            pieces: hit.pieces ?? d.pieces,
            year: hit.year ?? d.year,
            theme: hit.theme ?? d.theme,
            imageUrl: hit.image ?? d.imageUrl,
          }
        : d,
    );
    const where =
      hit.source === 'datenbank'
        ? t('in der LEGO-Datenbank Brickset')
        : hit.source === 'shop'
          ? t('im {0}-Shop', [hit.brand])
          : t('auf {0}', [hit.domain]);
    const brandNote = nm.id === 'sonstige' && hit.brand ? t(' Marke laut Fundstelle: {0}.', [hit.brand]) : '';
    return t('{0} {1} {2} gefunden.', [nm.id === 'sonstige' ? t('Set') : nm.name, hit.setNumber, where]) + brandNote;
  };

  const onEan = async (ean: string) => {
    setScanning(false);
    setDraft((d) => (d ? { ...d, ean } : d));
    if (getCloudState().phase !== 'bereit') {
      setLook({
        busy: false,
        msg: t(
          'Strichcode {0} gelesen. Zum Nachschlagen braucht die App das Online-Konto (Einstellungen) – bis dahin bitte Hersteller und Setnummer eintippen.',
          [ean],
        ),
      });
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const my = ++reqId.current;
    setLook({ busy: true, msg: t('Strichcode {0} – ich suche das Set …', [ean]) });
    try {
      const r = await findByEan(ean, ac.signal);
      if (my !== reqId.current) return;
      const direct = r.hits.filter((h) => h.source !== 'web');
      if (direct.length) {
        setLook({ busy: false, msg: takeEanHit(direct[0], r.ean) + (direct[0].name ? t(' Bitte kurz prüfen.') : '') });
      } else if (r.hits.length) {
        setLook({ busy: false, eanHits: r.hits, msg: t('Im Netz habe ich das hier gefunden – welches ist es?') });
      } else {
        const guess = r.brandGuess ? matchManufacturer(catalog, r.brandGuess) : undefined;
        if (guess) {
          lastAuto.current = '';
          setDraft((d) => (d ? { ...d, manufacturerId: guess.id, scale: guess.scale } : d));
        }
        setLook({
          busy: false,
          msg: t('Zum Strichcode {0} habe ich {1}{2}. Bitte {3}Setnummer eintippen.', [
            r.ean,
            guess ? t('nur „{0}“ erkannt', [guess.name]) : t('nichts gefunden'),
            r.note ? ` (${r.note})` : '',
            guess ? '' : t('Hersteller und '),
          ]),
        });
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError' && my === reqId.current) setLook({ busy: false, msg: (e as Error).message });
    }
  };

  const pickEanHit = (hit: EanHit) => {
    const msg = takeEanHit(hit, draft.ean ?? '');
    setLook({ busy: false, eanHits: look.eanHits, applied: hit.url, msg: t('{0} Bitte kurz prüfen.', [msg]) });
  };

  const onPhoto = (f: Blob | undefined | null) => {
    if (!f) return;
    setImgSearch(false);
    setCropSrc(f);
  };

  const onCropped = (b: Blob) => {
    setPhoto(b);
    setRemoved(false);
    setCropSrc(null);
  };

  /** Bild nur verlinken (fremde Seite gibt es nicht heraus): ersetzt ein eigenes Foto */
  const onLink = (url: string) => {
    setImgSearch(false);
    setPhoto(null);
    setPhotoUrl(undefined);
    if (draft.imageFileId) setRemoved(true);
    setDraft({ ...draft, imageUrl: url });
  };

  const removePhoto = () => {
    setPhoto(null);
    setPhotoUrl(undefined);
    if (draft.imageFileId) setRemoved(true);
    setDraft({ ...draft, imageUrl: undefined });
  };

  /** Vorhandenes Bild zuschneiden: neues Foto, eigenes Foto oder Bild aus dem Netz */
  const cropCurrent = async () => {
    if (photo) return setCropSrc(photo);
    if (draft.imageFileId && !removed) {
      const f = await (await storePromise).files.get(draft.imageFileId);
      if (f) return setCropSrc(f.blob);
    }
    if (draft.imageUrl) {
      try {
        setCropSrc(await downloadImage(draft.imageUrl));
      } catch {
        toast(
          t(
            'Dieses Bild liegt auf einer fremden Seite und lässt sich hier nicht zuschneiden. Speichere es und wähle es dann mit „Bild wählen“.',
          ),
        );
      }
    }
  };

  const onDrop = (e: DragEvent) => {
    const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith('image/'));
    if (!f) return;
    e.preventDefault();
    onPhoto(f);
  };

  const save = async (e: Event) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      toast(t('Bitte einen Namen eingeben.'));
      return;
    }
    setBusy(true);
    const s = await storePromise;
    const now = Date.now();
    let imageFileId = draft.imageFileId;
    // Fotos aus dem Bau-Tagebuch bleiben, auch wenn eines davon das Set-Foto war
    const dropOld = async () => {
      if (imageFileId && !(draft.photos ?? []).some((p) => p.fileId === imageFileId)) await s.files.delete(imageFileId);
    };
    if (photo) {
      await dropOld();
      imageFileId = uuid();
      await s.files.put({ id: imageFileId, name: 'foto.jpg', type: 'image/jpeg', size: photo.size, blob: photo, createdAt: now });
    } else if (removed) {
      await dropOld();
      imageFileId = undefined;
    }
    const rec: BrickSet = {
      ...draft,
      name: draft.name.trim(),
      setNumber: draft.setNumber.trim(),
      location: draft.location?.trim() || undefined,
      imageFileId,
      id: orig?.id ?? uuid(),
      createdAt: orig?.createdAt ?? now,
      updatedAt: now,
    };
    await s.sets.put(rec);
    notifyChange();
    setBusy(false);
    if (sharedImage) void clearShared();
    if (isOwned(rec)) {
      // Teileliste und Bauideen im Hintergrund holen (LEGO/Duplo mit Schlüssel)
      void loadPartsInBackground(rec, m);
      // Neues Set: in der Set-Ansicht gleich nach der Anleitung suchen
      if (!orig && !fromShare) requestAutoSearch(rec.id);
    }
    navigate(fromShare ? `/set/${rec.id}/anleitung/geteilt` : `/set/${rec.id}`, true);
  };

  const touch = hasTouch();
  const preview = photoUrl ?? (removed ? undefined : savedPhoto) ?? draft.imageUrl;
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));

  return (
    <div class="view">
      <TopBar
        title={id ? t('Set bearbeiten') : wish ? t('Auf die Wunschliste') : t('Neues Set')}
        onBack={() => back(id ? `/set/${id}` : '/')}
      />
      <form class="form" onSubmit={save}>
        {!id && (
          <NoppiTip id="neues-set">
            {canScan ? (
              <>
                {tx(
                  'Scanne den {0} auf dem Karton – oder wähle den Hersteller und tippe die {1} ein.',
                  <b>{t('Strichcode')}</b>,
                  <b>{t('Setnummer||im Satz')}</b>,
                )}
              </>
            ) : (
              <>{tx('Wähle den Hersteller und tippe die {0} ein.', <b>{t('Setnummer||im Satz')}</b>)}</>
            )}{' '}
            {t('Name, Teilezahl und Bild suche ich dann von selbst – und nach dem Speichern auch die Bauanleitung.')}
          </NoppiTip>
        )}
        {canScan && (
          <button type="button" class="btn btn-secondary btn-wide scan-btn" onClick={() => setScanning(true)} disabled={busy || look.busy}>
            <Icon name="barcode" /> {t('Strichcode scannen')}
          </button>
        )}
        <label class="field">
          <span>{t('Hersteller')}</span>
          <select value={draft.manufacturerId} onChange={(e) => onManufacturer((e.target as HTMLSelectElement).value)}>
            {catalog.map((c) => (
              <option value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>

        <div class="field-row">
          <label class="field grow">
            <span>{t('Setnummer')}</span>
            <input
              value={draft.setNumber}
              inputMode="text"
              autoComplete="off"
              placeholder={m.numberHint ?? t('Nummer auf dem Karton')}
              onInput={(e) => set('setNumber', (e.target as HTMLInputElement).value)}
            />
          </label>
          <button type="button" class="btn btn-secondary field-btn" onClick={() => lookup('manuell')} disabled={busy || look.busy}>
            {look.busy ? <span class="mini-spin" aria-hidden="true" /> : <Icon name="search" />} {id ? t('Daten suchen') : t('Suchen')}
          </button>
        </div>
        {look.msg && (
          <p class={'hint lookup-msg' + (look.busy ? ' busy' : '')} aria-live="polite">
            {look.msg}
            {look.needKey && (
              <>
                {' '}
                <a href="#/rebrickable">{t('So bekommst du ihn')}</a>
              </>
            )}
          </p>
        )}
        {!!look.candidates?.length && (
          <ul class="info-cands">
            {look.candidates.slice(0, 4).map((c) => (
              <li>
                <button type="button" class={'info-cand' + (look.applied === c.url ? ' on' : '')} onClick={() => takeCandidate(c)}>
                  {c.image ? <img src={c.image} alt="" loading="lazy" referrerpolicy="no-referrer" /> : <span class="info-noimg" />}
                  <span class="info-text">
                    <strong>{c.name}</strong>
                    <small class="muted">
                      {[c.pieces ? t('{0} Teile', [nf.format(c.pieces)]) : '', c.domain].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  {look.applied === c.url && <Icon name="check" size={20} />}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!!look.eanHits?.length && (
          <ul class="info-cands">
            {look.eanHits.map((h) => (
              <li>
                <button type="button" class={'info-cand' + (look.applied === h.url ? ' on' : '')} onClick={() => pickEanHit(h)}>
                  {h.image ? <img src={h.image} alt="" loading="lazy" referrerpolicy="no-referrer" /> : <span class="info-noimg" />}
                  <span class="info-text">
                    <strong>{[h.brand, h.setNumber].filter(Boolean).join(' ')}</strong>
                    <small class="muted">
                      {[h.name, h.pieces ? t('{0} Teile', [nf.format(h.pieces)]) : '', h.domain].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  {look.applied === h.url && <Icon name="check" size={20} />}
                </button>
              </li>
            ))}
          </ul>
        )}
        {dupe && (
          <p class="dupe-hint" role="status">
            <Icon name="bulb" size={18} />
            {dupe.status === 'wunsch' ? (
              <span>
                {t('Das Set steht schon auf deiner Wunschliste:')} <a href={`#/set/${dupe.id}`}>{dupe.name || dupe.setNumber}</a>
                {t('. Dort kannst du es mit „Gekauft!“ in die Sammlung übernehmen.')}
              </span>
            ) : (
              <span>
                {t('Das Set hast du schon:')} <a href={`#/set/${dupe.id}`}>{dupe.name || dupe.setNumber}</a>
                {t('. Speichern legt ein weiteres Exemplar an.')}
              </span>
            )}
          </p>
        )}

        <label class="field">
          <span>{t('Name')}</span>
          <input value={draft.name} required onInput={(e) => set('name', (e.target as HTMLInputElement).value)} />
        </label>

        <div class="field-row">
          <label class="field grow">
            <span>{t('Teile')}</span>
            <input
              inputMode="numeric"
              value={draft.pieces ?? ''}
              onInput={(e) => set('pieces', num((e.target as HTMLInputElement).value))}
            />
          </label>
          <label class="field grow">
            <span>{t('Jahr')}</span>
            <input inputMode="numeric" value={draft.year ?? ''} onInput={(e) => set('year', num((e.target as HTMLInputElement).value))} />
          </label>
        </div>

        <label class="field">
          <span>{t('Thema / Serie')}</span>
          <input value={draft.theme ?? ''} onInput={(e) => set('theme', (e.target as HTMLInputElement).value || undefined)} />
        </label>

        <fieldset class="field">
          <legend>{t('Zustand')}</legend>
          <div class="segmented">
            {(Object.keys(STATUS_LABEL) as SetStatus[]).map((st) => (
              <button type="button" class={draft.status === st ? 'on' : ''} onClick={() => set('status', st)}>
                <i class={'st-dot st-' + st} aria-hidden="true" />
                {STATUS_LABEL[st]}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset class="field">
          <legend>{t('Steingröße')}</legend>
          <div class="segmented">
            {(
              [
                ['system', 'Normal'],
                ['gross', t('Groß (Duplo-Format)')],
              ] as [BrickScale, string][]
            ).map(([v, l]) => (
              <button type="button" class={draft.scale === v ? 'on' : ''} onClick={() => set('scale', v)}>
                {l}
              </button>
            ))}
          </div>
        </fieldset>

        <div class="field">
          <span>{t('Foto')}</span>
          <div class="photo-row" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
            {preview ? (
              <img class="photo-prev" src={preview} alt={t('Vorschau')} referrerpolicy="no-referrer" />
            ) : (
              <div class="photo-prev photo-empty" style={{ '--brand': m.color } as never}>
                <BrickArt color={m.color} size={54} />
              </div>
            )}
            <div class="photo-btns">
              {touch && (
                <label class="btn btn-secondary">
                  <Icon name="camera" /> {t('Foto aufnehmen')}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    class="visually-hidden"
                    onChange={(e) => {
                      const input = e.target as HTMLInputElement;
                      const f = input.files?.[0];
                      input.value = '';
                      onPhoto(f);
                    }}
                  />
                </label>
              )}
              <label class="btn btn-secondary">
                <Icon name="upload" /> {t('Bild wählen')}
                <input
                  type="file"
                  accept="image/*"
                  class="visually-hidden"
                  onChange={(e) => {
                    const input = e.target as HTMLInputElement;
                    const f = input.files?.[0];
                    input.value = '';
                    onPhoto(f);
                  }}
                />
              </label>
              <button type="button" class="btn btn-secondary" onClick={() => setImgSearch(true)}>
                <Icon name="search" /> {t('Bild suchen')}
              </button>
            </div>
          </div>
          {preview && (
            <div class="btn-row photo-edit">
              <button type="button" class="btn btn-ghost" onClick={cropCurrent}>
                <Icon name="crop" /> {t('Zuschneiden')}
              </button>
              <button type="button" class="btn btn-ghost" onClick={removePhoto}>
                <Icon name="trash" /> {t('Foto entfernen')}
              </button>
            </div>
          )}
          {!touch && (
            <p class="muted small photo-paste-hint">
              {t('Tipp: Ein kopiertes Bild fügst du hier mit Strg+V ein, oder zieh es auf das Feld.')}
            </p>
          )}
        </div>

        {draft.status === 'wunsch' ? (
          <label class="field">
            <span>{t('Wunschpreis (€)')}</span>
            <input
              inputMode="decimal"
              placeholder={t('So viel darf es höchstens kosten')}
              value={decimalText(draft.wishPrice)}
              onInput={(e) => set('wishPrice', num((e.target as HTMLInputElement).value))}
            />
          </label>
        ) : (
          <>
            <div class="field-row">
              <label class="field grow">
                <span>{t('Kaufdatum')}</span>
                <input
                  type="date"
                  value={draft.purchaseDate ?? ''}
                  onInput={(e) => set('purchaseDate', (e.target as HTMLInputElement).value || undefined)}
                />
              </label>
              <label class="field grow">
                <span>{t('Preis (€)')}</span>
                <input
                  inputMode="decimal"
                  value={decimalText(draft.price)}
                  onInput={(e) => set('price', num((e.target as HTMLInputElement).value))}
                />
              </label>
            </div>
            <label class="field">
              <span>{t('Aufbewahrungsort')}</span>
              <input
                value={draft.location ?? ''}
                list="place-list"
                autoComplete="off"
                placeholder={t('z. B. Regal Wohnzimmer, Kiste 3')}
                onInput={(e) => set('location', (e.target as HTMLInputElement).value || undefined)}
              />
              <datalist id="place-list">
                {places.map((p) => (
                  <option value={p} />
                ))}
              </datalist>
            </label>
            {(draft.status === 'gebaut' || draft.status === 'ausgestellt' || draft.status === 'zerlegt' || draft.builtAt) && (
              <label class="field">
                <span>{t('Fertig gebaut am')}</span>
                <input
                  type="date"
                  value={draft.builtAt ?? ''}
                  onInput={(e) => set('builtAt', (e.target as HTMLInputElement).value || undefined)}
                />
              </label>
            )}
          </>
        )}

        <label class="field">
          <span>{t('Notizen')}</span>
          <textarea
            rows={3}
            value={draft.notes ?? ''}
            onInput={(e) => set('notes', (e.target as HTMLTextAreaElement).value || undefined)}
          />
        </label>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary btn-wide" disabled={busy}>
            <Icon name="check" /> {t('Speichern')}
          </button>
        </div>
      </form>
      {scanning && <BarcodeScanner onResult={onEan} onClose={() => setScanning(false)} />}
      <ImageSearch
        open={imgSearch}
        onClose={() => setImgSearch(false)}
        m={m}
        set={draft}
        signedIn={cloud.phase === 'bereit'}
        onBlob={onPhoto}
        onLink={onLink}
      />
      {cropSrc && <ImageCropper src={cropSrc} title={t('Set-Foto zuschneiden')} onDone={onCropped} onCancel={() => setCropSrc(null)} />}
    </div>
  );
}
