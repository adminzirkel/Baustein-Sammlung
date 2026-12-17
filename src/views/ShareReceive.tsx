import { useEffect, useMemo, useState } from 'preact/hooks';
import { BrandBadge, Icon, TopBar } from '../components/ui';
import { pick, useCatalog } from '../lib/catalog';
import { storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { navigate } from '../lib/router';
import { clearShared, getShared, isImageShare, numberHints, takeSharedFile, type SharedFileInfo, type SharedMeta } from '../lib/shared';
import { formatBytes } from '../lib/util';

import { t } from '../i18n';

const STATUS_ORDER: Record<string, number> = { 'im-bau': 0, ovp: 1, zerlegt: 2, gebaut: 3, ausgestellt: 4, wunsch: 5 };

/** Empfang über „Teilen → Noppi Bricks“: Set auswählen, dann startet der Import. */
export function ShareReceive() {
  const catalog = useCatalog();
  const [shared, setShared] = useState<{ meta: SharedMeta | null; files: SharedFileInfo[] } | null>(null);
  const [q, setQ] = useState('');
  const sets = useData(async () => (await storePromise).sets.all());

  const [thumb, setThumb] = useState<string>();

  useEffect(() => {
    getShared().then(setShared);
  }, []);

  const images = !!shared && isImageShare(shared.files);
  useEffect(() => {
    if (!images || !shared) return;
    let u: string | undefined;
    takeSharedFile(shared.files[0].key).then((f) => {
      if (f) setThumb((u = URL.createObjectURL(f)));
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [images]);

  const hints = useMemo(
    () => (shared ? numberHints(...shared.files.map((f) => f.name), shared.meta?.title ?? '', shared.meta?.text ?? '') : []),
    [shared],
  );

  const list = useMemo(() => {
    if (!sets) return [];
    const needle = q.trim().toLowerCase();
    const score = (n: string) => (n && hints.some((h) => h === n || n.includes(h) || h.includes(n)) ? 0 : 1);
    return sets
      .filter((s) => !needle || s.name.toLowerCase().includes(needle) || s.setNumber.toLowerCase().includes(needle))
      .sort(
        (a, b) =>
          score(a.setNumber) - score(b.setNumber) ||
          (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
          b.updatedAt - a.updatedAt,
      );
  }, [sets, q, hints]);

  if (!shared || !sets) return <div class="loading">{t('Lade …')}</div>;

  const discard = async () => {
    await clearShared();
    navigate('/', true);
  };

  if (!shared.files.length) {
    const link = [shared.meta?.url, shared.meta?.text].map((t) => t?.match(/https?:\/\/\S+/)?.[0]).find(Boolean);
    return (
      <div class="view">
        <TopBar title={t('Geteilt')} onBack={() => navigate('/', true)} />
        <div class="pad stack-gap">
          {link ? (
            <>
              <p>{t('Es wurde ein Link geteilt, aber keine Datei.')}</p>
              <p class="muted">{t('Öffne den Link, lade dort die PDF herunter und teile danach die heruntergeladene Datei (z. B. aus „Downloads“ oder der Download-Meldung) an Noppi Bricks.')}</p>
              <a class="btn btn-primary" href={link} target="_blank" rel="noopener noreferrer">
                <Icon name="link" />{' '}{t('Link öffnen')}</a>
            </>
          ) : (
            <p>{t('Es wurde keine Datei empfangen.')}</p>
          )}
          <button class="btn btn-ghost" onClick={discard}>{t('Zur Sammlung')}</button>
        </div>
      </div>
    );
  }

  const target = (setId: string) => (images ? `/set/${setId}/bild` : `/set/${setId}/anleitung/geteilt`);

  return (
    <div class="view">
      <TopBar title={images ? t('Bild empfangen') : t('Anleitung empfangen')} onBack={discard} />
      <div class="pad stack-gap">
        {images ? (
          <div class="shared-image">
            {thumb && <img src={thumb} alt={t('Empfangenes Bild')} />}
            <p class="muted small">{t('Wähle das Set, zu dem das Bild gehört. Danach kannst du es zuschneiden.')}</p>
          </div>
        ) : (
        <ul class="shared-files">
          {shared.files.map((f) => (
            <li>
              <Icon name="page" />
              <span>
                {f.name}
                <small class="muted"> · {formatBytes(f.size)}</small>
              </span>
            </li>
          ))}
        </ul>
        )}
        <h2 class="section-title">{images ? t('Zu welchem Set gehört das Bild?') : shared.files.length > 1 ? t('Zu welchem Set gehören die Anleitungen?') : t('Zu welchem Set gehört die Anleitung?')}</h2>
        {sets.length > 5 && (
          <div class="searchbar">
            <Icon name="search" />
            <input type="search" placeholder={t('Set suchen')} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
          </div>
        )}
        <ul class="pick-list">
          {list.map((s) => {
            const m = pick(catalog, s.manufacturerId);
            const likely = !!s.setNumber && hints.some((h) => h === s.setNumber || s.setNumber.includes(h) || h.includes(s.setNumber));
            return (
              <li>
                <button class={'pick' + (likely ? ' pick-likely' : '')} onClick={() => navigate(target(s.id), true)}>
                  <BrandBadge m={m} />
                  <span class="pick-text">
                    <strong>{s.name}</strong>
                    <small class="muted">
                      {m.name}
                      {s.setNumber && ` · ${s.setNumber}`}
                      {likely && t(' · passt zum Dateinamen')}
                    </small>
                  </span>
                  <Icon name="next" />
                </button>
              </li>
            );
          })}
        </ul>
        <button class="btn btn-secondary" onClick={() => navigate(images ? '/neu/bild' : '/neu/geteilt', true)}>
          <Icon name="plus" />{' '}{t('Neues Set anlegen')}</button>
        <button class="btn btn-ghost" onClick={discard}>{t('Verwerfen')}</button>
      </div>
    </div>
  );
}
