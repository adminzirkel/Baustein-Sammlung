import { useMemo, useState } from 'preact/hooks';
import { BrandBadge, BrickRow, BrickStack, Icon, Progress } from '../components/ui';
import { pick, useCatalog } from '../lib/catalog';
import { storePromise } from '../lib/db';
import { useData, useFileUrl } from '../lib/hooks';
import { navigate } from '../lib/router';
import { nf } from '../lib/util';
import { STATUS_LABEL, countBuildSteps, flattenSteps, indexOfRef, type BrickSet, type Instruction, type SetStatus } from '../types';

function SetImage({ set }: { set: BrickSet }) {
  const own = useFileUrl(set.imageFileId);
  const src = own ?? set.imageUrl;
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div class="card-img card-img-empty" aria-hidden="true">
        <svg viewBox="0 0 64 40" width="64" height="40">
          <rect x="4" y="14" width="56" height="22" rx="3" fill="currentColor" opacity=".18" />
          {[14, 28, 42].map((x) => (
            <rect x={x - 5} y="6" width="14" height="9" rx="2" fill="currentColor" opacity=".18" />
          ))}
        </svg>
      </div>
    );
  }
  return <img class="card-img" src={src} alt="" loading="lazy" referrerpolicy="no-referrer" onError={() => setFailed(true)} />;
}

export function SetList() {
  const catalog = useCatalog();
  const data = useData(async () => {
    const s = await storePromise;
    return { sets: await s.sets.all(), instructions: await s.instructions.all() };
  });
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState<string | null>(null);
  const [status, setStatus] = useState<SetStatus | null>(null);

  const sets = data?.sets ?? [];
  const insBySet = useMemo(() => {
    const m = new Map<string, Instruction[]>();
    for (const i of data?.instructions ?? []) m.set(i.setId, [...(m.get(i.setId) ?? []), i]);
    return m;
  }, [data]);

  const usedBrands = [...new Set(sets.map((s) => s.manufacturerId))];
  const needle = q.trim().toLowerCase();
  const shown = sets
    .filter((s) => !brand || s.manufacturerId === brand)
    .filter((s) => !status || s.status === status)
    .filter((s) => {
      if (!needle) return true;
      const m = pick(catalog, s.manufacturerId);
      return [s.name, s.setNumber, s.theme ?? '', m.name].some((t) => t.toLowerCase().includes(needle));
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const totalPieces = sets.reduce((n, s) => n + (s.pieces ?? 0), 0);

  // zuletzt benutzte, angefangene Anleitung
  const resume = useMemo(() => {
    const started = (data?.instructions ?? []).filter((i) => i.progress && (i.progress.page > 0 || i.progress.idx > 0));
    started.sort((a, b) => b.updatedAt - a.updatedAt);
    const ins = started[0];
    if (!ins) return null;
    const set = sets.find((s) => s.id === ins.setId);
    if (!set || set.status === 'gebaut' || set.status === 'ausgestellt') return null;
    const steps = flattenSteps(ins);
    const pos = indexOfRef(steps, ins.progress);
    return { ins, set, pos, total: steps.length, label: steps[pos]?.label };
  }, [data]);

  if (!data) return <div class="loading">Lade Sammlung …</div>;

  return (
    <div class="view">
      <header class="hero">
        <div>
          <BrickRow />
          <h1>Meine Sammlung</h1>
          <p class="hero-sub">
            {sets.length === 1 ? '1 Set' : `${nf.format(sets.length)} Sets`}
            {totalPieces > 0 && ` · ${nf.format(totalPieces)} Teile`}
          </p>
        </div>
      </header>

      {resume && (
        <button class="resume" onClick={() => navigate(`/bauen/${resume.ins.id}`)}>
          <span class="resume-play">
            <Icon name="play" />
          </span>
          <span class="resume-text">
            <strong>Weiterbauen</strong>
            <span>
              {resume.set.name} · {resume.label ? `Schritt ${resume.label}` : `Position ${resume.pos + 1}`}
            </span>
          </span>
          <span class="resume-bar">
            <Progress value={resume.pos + 1} max={resume.total} />
          </span>
        </button>
      )}

      {sets.length === 0 ? (
        <div class="empty">
          <BrickStack />
          <h2>Noch keine Sets</h2>
          <p>
            Lege dein erstes Set an. Danach kannst du die Bauanleitung als PDF hinzufügen. Die App zerlegt sie in
            einzelne Schritte, die du am Handy Schritt für Schritt durchtippst.
          </p>
          <button class="btn btn-primary" onClick={() => navigate('/neu')}>
            <Icon name="plus" /> Set hinzufügen
          </button>
        </div>
      ) : (
        <>
          <div class="searchbar">
            <Icon name="search" />
            <input
              type="search"
              placeholder="Name, Nummer, Hersteller …"
              value={q}
              onInput={(e) => setQ((e.target as HTMLInputElement).value)}
              aria-label="Sammlung durchsuchen"
            />
          </div>
          <div class="chips" role="group" aria-label="Filter">
            {usedBrands.map((id) => {
              const m = pick(catalog, id);
              return (
                <button class={'chip' + (brand === id ? ' chip-on' : '')} onClick={() => setBrand(brand === id ? null : id)}>
                  {m.name}
                </button>
              );
            })}
            {(Object.keys(STATUS_LABEL) as SetStatus[]).map((st) =>
              sets.some((s) => s.status === st) ? (
                <button class={'chip' + (status === st ? ' chip-on' : '')} onClick={() => setStatus(status === st ? null : st)}>
                  {STATUS_LABEL[st]}
                </button>
              ) : null,
            )}
          </div>
          {shown.length === 0 && <p class="muted pad">Keine Treffer.</p>}
          <ul class="grid">
            {shown.map((s) => {
              const m = pick(catalog, s.manufacturerId);
              const ins = insBySet.get(s.id) ?? [];
              const main = ins[0];
              const total = main ? flattenSteps(main).length : 0;
              const pos = main ? indexOfRef(flattenSteps(main), main.progress) : 0;
              return (
                <li>
                  <a class="card" href={`#/set/${s.id}`} style={{ '--brand': m.color } as never}>
                    <SetImage set={s} />
                    <div class="card-body">
                      <div class="card-meta">
                        <BrandBadge m={m} />
                        <span class="muted">{s.setNumber}</span>
                      </div>
                      <h3 class="card-title">{s.name}</h3>
                      <div class="card-foot">
                        <span class={'status status-' + s.status}>{STATUS_LABEL[s.status]}</span>
                        {main && <span class="muted small">{countBuildSteps(main)} Schritte</span>}
                      </div>
                      {main && pos > 0 && <Progress value={pos + 1} max={total} />}
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <button class="fab" onClick={() => navigate('/neu')} aria-label="Set hinzufügen">
        <Icon name="plus" size={26} />
      </button>
    </div>
  );
}
