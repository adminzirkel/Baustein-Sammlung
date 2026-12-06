import { useState } from 'preact/hooks';
import { BrandBadge, Icon, Progress, TopBar, confirmDialog, toast } from '../components/ui';
import { pick, useCatalog } from '../lib/catalog';
import { deleteInstruction, deleteSetDeep, notifyChange, storePromise } from '../lib/db';
import { useData, useFileUrl } from '../lib/hooks';
import { back, navigate } from '../lib/router';
import { formatBytes, formatPrice, nf } from '../lib/util';
import { STATUS_LABEL, countBuildSteps, flattenSteps, indexOfRef, type SetStatus } from '../types';

const METHOD_LABEL = {
  text: 'Schritte aus dem PDF-Text erkannt',
  bild: 'Schritte im Bild erkannt',
  seiten: 'Seitenweise',
};

export function SetDetail({ id }: { id: string }) {
  const catalog = useCatalog();
  const data = useData(async () => {
    const s = await storePromise;
    const set = await s.sets.get(id);
    const ins = await s.instructions.where('setId', id);
    ins.sort((a, b) => a.createdAt - b.createdAt);
    return { set, ins };
  }, [id]);
  const photo = useFileUrl(data?.set?.imageFileId);
  const [imgFailed, setImgFailed] = useState(false);

  if (!data) return <div class="loading">Lade …</div>;
  const { set, ins } = data;
  if (!set) {
    return (
      <div class="view">
        <TopBar title="Set" onBack={() => navigate('/', true)} />
        <p class="pad">Dieses Set gibt es nicht mehr.</p>
      </div>
    );
  }
  const m = pick(catalog, set.manufacturerId);
  const img = photo ?? set.imageUrl;

  const setStatus = async (status: SetStatus) => {
    const s = await storePromise;
    await s.sets.put({ ...set, status, updatedAt: Date.now() });
    notifyChange();
  };

  const remove = async () => {
    const ok = await confirmDialog({
      title: 'Set löschen?',
      text: `„${set.name}“ wird mit allen Anleitungen von diesem Gerät gelöscht.`,
      confirm: 'Löschen',
      danger: true,
    });
    if (!ok) return;
    await deleteSetDeep(set.id);
    toast('Set gelöscht');
    navigate('/', true);
  };

  const removeIns = async (insId: string, title: string) => {
    const ok = await confirmDialog({ title: 'Anleitung löschen?', text: `„${title}“ wird entfernt.`, confirm: 'Löschen', danger: true });
    if (ok) await deleteInstruction(insId);
  };

  const searchUrl = m.instructionsUrl?.(set.setNumber || set.name);

  return (
    <div class="view">
      <TopBar
        title={set.name}
        onBack={() => back('/')}
        actions={
          <button class="icon-btn" onClick={() => navigate(`/set/${set.id}/bearbeiten`)} aria-label="Bearbeiten">
            <Icon name="edit" />
          </button>
        }
      />
      <div class="detail-hero">
        {img && !imgFailed ? (
          <img src={img} alt={set.name} onError={() => setImgFailed(true)} />
        ) : (
          <div class="detail-hero-empty">
            <BrandBadge m={m} large />
          </div>
        )}
      </div>

      <section class="section">
        <div class="card-meta">
          <BrandBadge m={m} />
          <span>{m.name}</span>
          {set.setNumber && <span class="muted">· {set.setNumber}</span>}
        </div>
        <h2 class="detail-title">{set.name}</h2>
        <dl class="facts">
          {set.pieces != null && (
            <div>
              <dt>Teile</dt>
              <dd>{nf.format(set.pieces)}</dd>
            </div>
          )}
          {set.year != null && (
            <div>
              <dt>Jahr</dt>
              <dd>{set.year}</dd>
            </div>
          )}
          {set.theme && (
            <div>
              <dt>Serie</dt>
              <dd>{set.theme}</dd>
            </div>
          )}
          <div>
            <dt>Steine</dt>
            <dd>{set.scale === 'gross' ? 'Groß (Duplo)' : 'Normal'}</dd>
          </div>
          {set.price != null && (
            <div>
              <dt>Preis</dt>
              <dd>{formatPrice(set.price)}</dd>
            </div>
          )}
          {set.purchaseDate && (
            <div>
              <dt>Gekauft</dt>
              <dd>{new Date(set.purchaseDate + 'T12:00:00').toLocaleDateString('de-DE')}</dd>
            </div>
          )}
        </dl>
        <div class="segmented segmented-scroll" role="group" aria-label="Zustand">
          {(Object.keys(STATUS_LABEL) as SetStatus[]).map((st) => (
            <button class={set.status === st ? 'on' : ''} onClick={() => setStatus(st)}>
              {STATUS_LABEL[st]}
            </button>
          ))}
        </div>
      </section>

      <section class="section">
        <h3 class="section-title">Bauanleitungen</h3>
        {ins.length === 0 && (
          <p class="muted">
            Noch keine Anleitung. Lade die PDF herunter (z. B. über „Online suchen“) und füge sie hier hinzu.
          </p>
        )}
        <ul class="ins-list">
          {ins.map((i) => {
            const steps = flattenSteps(i);
            const pos = indexOfRef(steps, i.progress);
            const started = pos > 0;
            return (
              <li class="ins">
                <div class="ins-head">
                  <Icon name="book" />
                  <div class="ins-text">
                    <strong>{i.title}</strong>
                    <small class="muted">
                      {countBuildSteps(i)} Schritte · {i.pageCount} Seiten · {formatBytes(i.fileSize)}
                    </small>
                    <small class="muted">{METHOD_LABEL[i.method]}</small>
                  </div>
                </div>
                {started && <Progress value={pos + 1} max={steps.length} />}
                <div class="ins-actions">
                  <button class="btn btn-primary" onClick={() => navigate(`/bauen/${i.id}`)}>
                    <Icon name="play" /> {started ? 'Weiterbauen' : 'Bauen'}
                  </button>
                  <button class="btn btn-ghost" onClick={() => navigate(`/korrigieren/${i.id}`)}>
                    <Icon name="crop" /> Schritte
                  </button>
                  <button class="icon-btn" onClick={() => removeIns(i.id, i.title)} aria-label="Anleitung löschen">
                    <Icon name="trash" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <div class="btn-row">
          <button class="btn btn-secondary" onClick={() => navigate(`/set/${set.id}/anleitung`)}>
            <Icon name="upload" /> PDF hinzufügen
          </button>
          {searchUrl && (
            <a class="btn btn-ghost" href={searchUrl} target="_blank" rel="noopener noreferrer">
              <Icon name="link" /> Online suchen
            </a>
          )}
        </div>
        <p class="hint">{m.instructionsNote}</p>
      </section>

      {set.notes && (
        <section class="section">
          <h3 class="section-title">Notizen</h3>
          <p class="notes">{set.notes}</p>
        </section>
      )}

      <section class="section">
        <button class="btn btn-danger-ghost" onClick={remove}>
          <Icon name="trash" /> Set löschen
        </button>
      </section>
    </div>
  );
}
