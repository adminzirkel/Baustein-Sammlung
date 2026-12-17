// „Teil per Foto suchen“: ein einzelnes Teil fotografieren, Brickognize erkennt es,
// die App zeigt, in welchen deiner Sets es vorkommt.
import { useEffect, useState } from 'preact/hooks';
import { ImageCropper } from '../components/ImageCropper';
import { Icon, Sheet } from '../components/ui';
import { BrickognizeError, recognizePart, type BgResult } from '../lib/brickognize';
import { colorByName, colorName } from '../lib/colors';
import { storePromise } from '../lib/db';
import type { MergedLot } from '../lib/parts';
import { matchLots } from '../lib/partnum';
import { downscaleImage, nf } from '../lib/util';
import type { BrickSet } from '../types';
import { PartImg, Swatch } from './PartsBrowser';

import { t } from '../i18n';

/** Gleiche Einwilligung wie beim Lesen der Teileliste aus der Anleitung */
export const BRICKOGNIZE_CONSENT_KEY = 'brickognize-ok';

type State = { step: 'start' } | { step: 'busy' } | { step: 'done'; res: BgResult } | { step: 'error'; msg: string };

export function PhotoPartSearch({
  lots,
  sets,
  onShow,
}: {
  lots: MergedLot[];
  sets: Map<string, BrickSet>;
  /** Teil in der Steine-Übersicht suchen */
  onShow?: (part: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState<boolean | null>(null);
  const [state, setState] = useState<State>({ step: 'start' });
  const [photo, setPhoto] = useState('');
  /** Foto, das vor dem Erkennen zugeschnitten wird */
  const [cropSrc, setCropSrc] = useState<Blob | null>(null);

  useEffect(() => {
    if (!open || consent !== null) return;
    storePromise.then(async (s) => setConsent(!!(await s.kv.get(BRICKOGNIZE_CONSENT_KEY))?.value));
  }, [open]);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );

  const run = async (file: Blob | undefined) => {
    if (!file) return;
    try {
      // verkleinert und neu gespeichert: keine Ortsdaten (EXIF) im Bild
      const small = await downscaleImage(file, 800);
      setPhoto(URL.createObjectURL(small));
      setState({ step: 'busy' });
      if (!consent) {
        await (await storePromise).kv.put({ id: BRICKOGNIZE_CONSENT_KEY, value: true });
        setConsent(true);
      }
      const res = await recognizePart(small);
      setState({ step: 'done', res });
    } catch (e) {
      setPhoto('');
      setState({
        step: 'error',
        msg: e instanceof BrickognizeError ? e.message : t('Das Foto konnte nicht verarbeitet werden. Bitte ein anderes versuchen.'),
      });
    }
  };

  const picker = (label: string, primary: boolean) => (
    <label class={'btn ' + (primary ? 'btn-primary' : 'btn-secondary')}>
      <Icon name="camera" /> {label}
      <input
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          const f = input.files?.[0];
          input.value = '';
          if (f) setCropSrc(f);
        }}
      />
    </label>
  );

  const color = state.step === 'done' ? state.res.colors[0] : undefined;
  const rbColor = color ? colorByName(color.name) : undefined;

  return (
    <>
      <button class="btn btn-secondary photo-search-btn" onClick={() => setOpen(true)}>
        <Icon name="camera" /> {t('Teil per Foto suchen')}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('Teil per Foto suchen')}>
        <div class="sheet-body photo-search">
          {state.step === 'start' && (
            <>
              <p>{t('Fotografiere ein einzelnes Teil – ich sage dir, was es ist und in welchen deiner Sets es steckt.')}</p>
              <ul class="small muted tips">
                <li>{t('nur ein Teil, möglichst bildfüllend')}</li>
                <li>{t('heller, ruhiger Untergrund, schräg von oben')}</li>
              </ul>
              {consent === false && (
                <p class="small">
                  {t('Zum Erkennen schickt die App das verkleinerte Foto (ohne Ortsdaten) an den kostenlosen Dienst')}{' '}
                  <a href="https://brickognize.com/" target="_blank" rel="noopener noreferrer">
                    {t('Brickognize')}
                  </a>
                  {t('. Andere Daten werden nicht übertragen.')}
                </p>
              )}
              {consent !== null && picker(consent ? t('Foto aufnehmen oder wählen') : t('Einverstanden, Foto wählen'), true)}
            </>
          )}
          {state.step === 'busy' && (
            <div class="photo-search-busy">
              <img src={photo} alt={t('Dein Foto')} />
              <p>
                <span class="mini-spin" aria-hidden="true" /> {t('Ich schaue mir das Teil an …')}
              </p>
            </div>
          )}
          {state.step === 'error' && (
            <>
              <p class="form-error">{state.msg}</p>
              {picker(t('Neues Foto'), true)}
            </>
          )}
          {state.step === 'done' && (
            <>
              <div class="photo-search-head">
                <img src={photo} alt={t('Dein Foto')} />
                <div>
                  {state.res.items.length ? (
                    <strong>{t('Das könnte es sein:')}</strong>
                  ) : (
                    <strong>{t('Ich habe kein Teil erkannt.')}</strong>
                  )}
                  {color && (
                    <p class="part-color">
                      <Swatch rgb={rbColor?.rgb ?? 'B0B0B0'} trans={rbColor?.trans} size={16} />
                      {rbColor ? colorName(rbColor.name) : color.name}
                    </p>
                  )}
                </div>
              </div>
              <ul class="photo-hits">
                {state.res.items.map((it) => {
                  const matches = matchLots(lots, it.id, rbColor?.id);
                  const own = matches.reduce((n, m) => n + m.lot.qty, 0);
                  return (
                    <li>
                      <div class="photo-hit-head">
                        <PartImg
                          lot={{ part: it.id, name: it.name, colorId: -1, color: '', rgb: rbColor?.rgb ?? 'B0B0B0', qty: 0, img: it.img }}
                          size={56}
                        />
                        <span>
                          <strong>{it.name}</strong>
                          <small class="muted">{t('Teil {0} · {1} % sicher', [it.id, Math.round(it.score * 100)])}</small>
                        </span>
                      </div>
                      {matches.length ? (
                        <>
                          <p class="small">
                            <strong>{nf.format(own)}×</strong> {t('in deinen Steinen:')}
                          </p>
                          <ul class="photo-hit-sets">
                            {matches.slice(0, 4).flatMap((m) =>
                              (m.lot.sets ?? []).map((x) => (
                                <li class={m.sameColor ? 'same' : ''}>
                                  <Swatch rgb={m.lot.rgb} trans={m.lot.trans} size={12} />
                                  <a href={`#/set/${x.setId}`}>{sets.get(x.setId)?.name ?? t('Set')}</a>
                                  <span class="muted">
                                    {x.qty}× {colorName(m.lot.color)}
                                  </span>
                                </li>
                              )),
                            )}
                          </ul>
                        </>
                      ) : (
                        <p class="small muted">{t('In keiner deiner Teilelisten.')}</p>
                      )}
                      <div class="btn-row">
                        {matches.length > 0 && onShow && (
                          <button
                            class="btn btn-ghost btn-small"
                            onClick={() => {
                              onShow(matches[0].lot.part);
                              setOpen(false);
                            }}
                          >
                            <Icon name="grid" size={18} /> {t('In den Steinen zeigen')}
                          </button>
                        )}
                        <a
                          class="btn btn-ghost btn-small"
                          href={`https://rebrickable.com/search/?q=${encodeURIComponent(it.id)}&search_type=part`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Icon name="link" size={18} /> {t('Rebrickable')}
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {picker(t('Nächstes Teil'), false)}
              <p class="muted small">
                {t('Erkennung: Brickognize. Die Teilenummern stammen von BrickLink und passen meist zu Rebrickable.')}
              </p>
            </>
          )}
        </div>
      </Sheet>
      {cropSrc && (
        <ImageCropper
          src={cropSrc}
          max={800}
          title={t('Teil ausschneiden')}
          hint={t('Rahmen eng um das eine Teil ziehen – so erkennt Brickognize es besser.')}
          confirm={t('Erkennen')}
          onDone={(b) => {
            setCropSrc(null);
            void run(b);
          }}
          onCancel={() => setCropSrc(null)}
        />
      )}
    </>
  );
}
