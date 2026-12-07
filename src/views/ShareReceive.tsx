import { useEffect, useMemo, useState } from 'preact/hooks';
import { BrandBadge, Icon, TopBar } from '../components/ui';
import { pick, useCatalog } from '../lib/catalog';
import { storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { navigate } from '../lib/router';
import { clearShared, getShared, numberHints, type SharedFileInfo, type SharedMeta } from '../lib/shared';
import { formatBytes } from '../lib/util';

const STATUS_ORDER: Record<string, number> = { 'im-bau': 0, ovp: 1, zerlegt: 2, gebaut: 3, ausgestellt: 4, wunsch: 5 };

/** Empfang über „Teilen → Baustein-Sammlung“: Set auswählen, dann startet der Import. */
export function ShareReceive() {
  const catalog = useCatalog();
  const [shared, setShared] = useState<{ meta: SharedMeta | null; files: SharedFileInfo[] } | null>(null);
  const [q, setQ] = useState('');
  const sets = useData(async () => (await storePromise).sets.all());

  useEffect(() => {
    getShared().then(setShared);
  }, []);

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

  if (!shared || !sets) return <div class="loading">Lade …</div>;

  const discard = async () => {
    await clearShared();
    navigate('/', true);
  };

  if (!shared.files.length) {
    const link = [shared.meta?.url, shared.meta?.text].map((t) => t?.match(/https?:\/\/\S+/)?.[0]).find(Boolean);
    return (
      <div class="view">
        <TopBar title="Geteilt" onBack={() => navigate('/', true)} />
        <div class="pad stack-gap">
          {link ? (
            <>
              <p>Es wurde ein Link geteilt, aber keine Datei.</p>
              <p class="muted">
                Öffne den Link, lade dort die PDF herunter und teile danach die heruntergeladene Datei (z. B. aus „Downloads“
                oder der Download-Meldung) an Baustein-Sammlung.
              </p>
              <a class="btn btn-primary" href={link} target="_blank" rel="noopener noreferrer">
                <Icon name="link" /> Link öffnen
              </a>
            </>
          ) : (
            <p>Es wurde keine Datei empfangen.</p>
          )}
          <button class="btn btn-ghost" onClick={discard}>
            Zur Sammlung
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="view">
      <TopBar title="Anleitung empfangen" onBack={discard} />
      <div class="pad stack-gap">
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
        <h2 class="section-title">Zu welchem Set gehört {shared.files.length > 1 ? 'sie' : 'die Anleitung'}?</h2>
        {sets.length > 5 && (
          <div class="searchbar">
            <Icon name="search" />
            <input type="search" placeholder="Set suchen" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
          </div>
        )}
        <ul class="pick-list">
          {list.map((s) => {
            const m = pick(catalog, s.manufacturerId);
            const likely = !!s.setNumber && hints.some((h) => h === s.setNumber || s.setNumber.includes(h) || h.includes(s.setNumber));
            return (
              <li>
                <button class={'pick' + (likely ? ' pick-likely' : '')} onClick={() => navigate(`/set/${s.id}/anleitung/geteilt`, true)}>
                  <BrandBadge m={m} />
                  <span class="pick-text">
                    <strong>{s.name}</strong>
                    <small class="muted">
                      {m.name}
                      {s.setNumber && ` · ${s.setNumber}`}
                      {likely && ' · passt zum Dateinamen'}
                    </small>
                  </span>
                  <Icon name="next" />
                </button>
              </li>
            );
          })}
        </ul>
        <button class="btn btn-secondary" onClick={() => navigate('/neu/geteilt', true)}>
          <Icon name="plus" /> Neues Set anlegen
        </button>
        <button class="btn btn-ghost" onClick={discard}>
          Verwerfen
        </button>
      </div>
    </div>
  );
}
