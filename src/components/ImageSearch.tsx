// Bild für ein Set suchen: mit Online-Konto Treffer direkt in der App, sonst (und zusätzlich) Bildsuche im Browser.
// Gewählte Bilder gehen zum Zuschneiden; Bilder, die eine Seite nicht herausgibt, werden nur verlinkt.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Manufacturer } from '../data/manufacturers';
import { FinderError } from '../lib/finder';
import {
  canReadClipboardImage,
  canShowImage,
  clipboardImage,
  downloadImage,
  findImages,
  hasTouch,
  imageQuery,
  webImageSearches,
  type ImageHit,
} from '../lib/images';
import type { BrickSet } from '../types';
import { Icon, Sheet, toast } from './ui';

import { t } from '../i18n';

type Results =
  | { state: 'idle' }
  | { state: 'busy' }
  | { state: 'done'; q: string; hits: ImageHit[] }
  | { state: 'error'; msg: string; later?: boolean };

export function ImageSearch(props: {
  open: boolean;
  onClose: () => void;
  m: Manufacturer;
  set: Pick<BrickSet, 'setNumber' | 'name'>;
  signedIn: boolean;
  /** Bild als Datei (geht weiter zum Zuschneiden) */
  onBlob: (b: Blob) => void;
  /** Bild nur verlinken (die Seite gibt es nicht heraus) */
  onLink: (url: string) => void;
}) {
  const { open, onClose, m, set, signedIn, onBlob, onLink } = props;
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Results>({ state: 'idle' });
  const [loading, setLoading] = useState('');
  const [addr, setAddr] = useState('');
  const ac = useRef<AbortController | null>(null);
  const touch = hasTouch();

  useEffect(() => {
    if (!open) {
      ac.current?.abort();
      setLoading('');
      return;
    }
    const start = imageQuery(m, set);
    setQ(start);
    // nur einmal je Suchbegriff (jede Suche zählt beim Suchdienst)
    if (signedIn && start && !(res.state === 'done' && res.q === start)) void search(start);
  }, [open]);

  const search = async (term: string) => {
    const query = term.trim();
    if (!query) return;
    if (!signedIn) {
      window.open(webImageSearches(query)[0].url, '_blank', 'noopener,noreferrer');
      return;
    }
    ac.current?.abort();
    const ctl = new AbortController();
    ac.current = ctl;
    setRes({ state: 'busy' });
    try {
      const hits = await findImages(m, query, set, ctl.signal);
      if (!ctl.signal.aborted) setRes({ state: 'done', q: query, hits });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      const msg = (e as Error).message;
      // Server noch ohne Bildsuche (wird mit dem nächsten Update eingespielt)
      const later = /Unbekannte Aktion|Unknown action/i.test(msg) || (e instanceof FinderError && e.kind === 'setup');
      setRes({ state: 'error', msg, later });
    }
  };

  const take = async (url: string) => {
    if (loading) return;
    setLoading(url);
    try {
      onBlob(await downloadImage(url));
    } catch (e) {
      if (await canShowImage(url)) {
        onLink(url);
        toast(t('Bild übernommen. Diese Seite gibt das Bild nicht zum Zuschneiden heraus, es wird verlinkt.'));
      } else {
        toast(
          e instanceof FinderError && e.kind !== 'auth' ? e.message : t('Dieses Bild lässt sich nicht laden. Bitte ein anderes wählen.'),
        );
      }
    } finally {
      setLoading('');
    }
  };

  const paste = async () => {
    try {
      const b = await clipboardImage();
      if (b) onBlob(b);
      else toast(t('In der Zwischenablage liegt kein Bild. Erst ein Bild kopieren, dann einfügen.'));
    } catch {
      toast(t('Die App darf die Zwischenablage nicht lesen. Bitte erlauben oder das Bild speichern und „Bild wählen“ tippen.'));
    }
  };

  const links = webImageSearches(q.trim() || imageQuery(m, set));

  return (
    <Sheet open={open} onClose={onClose} title={t('Bild suchen')}>
      <div class="img-search">
        <form
          class="img-search-q"
          onSubmit={(e) => {
            e.preventDefault();
            void search(q);
          }}
        >
          <input type="search" value={q} aria-label={t('Suchbegriff')} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
          <button class="btn btn-primary" type="submit" disabled={!q.trim() || res.state === 'busy'}>
            <Icon name="search" /> {t('Suchen')}
          </button>
        </form>

        {signedIn && res.state === 'busy' && (
          <p class="muted small">
            <span class="mini-spin" aria-hidden="true" /> {t('Ich suche Bilder …')}
          </p>
        )}
        {signedIn && res.state === 'error' && (
          <p class="muted small">
            {res.later
              ? t('Die Bildsuche in der App kommt mit dem nächsten Server-Update. Bis dahin hilft die Suche im Browser (unten).')
              : res.msg}
          </p>
        )}
        {signedIn && res.state === 'done' && !res.hits.length && (
          <p class="muted small">{t('Keine Bilder gefunden. Probier einen anderen Suchbegriff oder die Suche im Browser.')}</p>
        )}
        {signedIn && res.state === 'done' && res.hits.length > 0 && (
          <>
            <p class="muted small">{t('Tippe auf ein Bild. Danach kannst du es zuschneiden.')}</p>
            <ul class="img-grid" role="list">
              {res.hits.map((h) => (
                <li class={h.official ? 'img-official' : ''}>
                  <button
                    type="button"
                    onClick={() => take(h.url)}
                    disabled={!!loading}
                    aria-label={t('Bild von {0} übernehmen', [h.domain])}
                    title={h.title ?? h.domain}
                  >
                    <img
                      src={h.url}
                      alt=""
                      loading="lazy"
                      referrerpolicy="no-referrer"
                      onError={(e) => ((e.currentTarget as HTMLImageElement).closest('li')!.hidden = true)}
                    />
                    <small>{h.official ? t('Hersteller') : h.domain}</small>
                    {loading === h.url && <span class="mini-spin img-grid-spin" aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 class="section-title small-title">{signedIn ? t('Oder im Browser suchen') : t('Im Browser suchen')}</h3>
        <div class="img-search-links">
          {links.map((l) => (
            <a class="btn btn-secondary" href={l.url} target="_blank" rel="noopener noreferrer">
              <Icon name="external" /> {l.label}
            </a>
          ))}
          {m.website && (
            <a class="btn btn-secondary" href={m.website} target="_blank" rel="noopener noreferrer">
              <Icon name="factory" /> {t('Website von {0}', [m.name])}
            </a>
          )}
        </div>
        <ol class="img-search-how small muted">
          {touch ? (
            <>
              <li>{t('Bild gedrückt halten und „Bild kopieren“ wählen.')}</li>
              <li>{t('Zurück zu Noppi Bricks und hier „Einfügen“ tippen.')}</li>
              <li>{t('Klappt das nicht: „Bild herunterladen“ und dann „Bild wählen“.')}</li>
            </>
          ) : (
            <>
              <li>{t('Rechtsklick auf das Bild und „Bild kopieren“ wählen.')}</li>
              <li>{t('Hier „Einfügen“ klicken oder Strg+V drücken.')}</li>
            </>
          )}
        </ol>
        <div class="btn-row">
          {canReadClipboardImage() && (
            <button type="button" class="btn btn-primary" onClick={paste}>
              <Icon name="paste" /> {t('Einfügen')}
            </button>
          )}
          <label class="btn btn-secondary">
            <Icon name="upload" /> {t('Bild wählen')}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const input = e.target as HTMLInputElement;
                const f = input.files?.[0];
                input.value = '';
                if (f) onBlob(f);
              }}
            />
          </label>
        </div>
        <form
          class="img-search-q"
          onSubmit={(e) => {
            e.preventDefault();
            if (addr.trim()) void take(addr.trim());
          }}
        >
          <input
            type="url"
            inputMode="url"
            placeholder={t('Bildadresse einfügen (https://…)')}
            aria-label={t('Bildadresse')}
            value={addr}
            onInput={(e) => setAddr((e.target as HTMLInputElement).value)}
          />
          <button class="btn btn-secondary" type="submit" disabled={!/^https:\/\/\S+$/i.test(addr.trim()) || !!loading}>
            {t('Laden')}
          </button>
        </form>
      </div>
    </Sheet>
  );
}
