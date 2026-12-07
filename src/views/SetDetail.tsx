import { useState } from 'preact/hooks';
import { BrandBadge, Icon, Progress, Sheet, TopBar, confirmDialog, toast } from '../components/ui';
import { priceSources, searchSources } from '../lib/search';
import { loadPartsInBackground } from '../lib/parts';
import { FinderPanel } from './FinderPanel';
import { requestInfoLookup } from './SetForm';
import { consumeAutoSearch } from '../lib/finder';
import { SetPartsSection } from './SetParts';
import { MissingSection } from './SetMissing';
import { BuildDiary } from './BuildDiary';
import { pick, useCatalog } from '../lib/catalog';
import { deleteInstruction, deleteSetDeep, notifyChange, storePromise } from '../lib/db';
import { useData, useFileUrl } from '../lib/hooks';
import { back, navigate } from '../lib/router';
import { formatBytes, formatPrice, nf, today } from '../lib/util';
import { STATUS_LABEL, countBuildSteps, flattenSteps, indexOfRef, type Instruction, type SetStatus } from '../types';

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
    // Anleitungen von einem anderen Gerät: Schritt-Aufteilung ist da, die PDF muss hier zugeordnet werden
    const missing = new Set<string>();
    for (const i of ins) if (!(await s.files.get(i.fileId))) missing.add(i.id);
    return { set, ins, missing };
  }, [id]);
  const photo = useFileUrl(data?.set?.imageFileId);
  const [imgFailed, setImgFailed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const [buy, setBuy] = useState<{ price: string; date: string } | null>(null);
  // Gerade angelegt? Dann sucht die Anleitungssuche sofort (einmalig)
  const [autoSearch] = useState(() => consumeAutoSearch(id));

  if (!data) return <div class="loading">Lade …</div>;
  const { set, ins, missing } = data;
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
    const cur = (await s.sets.get(set.id)) ?? set;
    // Vom Bauen zu „gebaut“: Datum fürs Bau-Tagebuch merken
    const done = cur.status === 'im-bau' && (status === 'gebaut' || status === 'ausgestellt') && !cur.builtAt;
    await s.sets.put({ ...cur, status, builtAt: done ? today() : cur.builtAt, updatedAt: Date.now() });
    notifyChange();
  };

  const remove = async () => {
    const ok = await confirmDialog({
      title: 'Set löschen?',
      text: `„${set.name}“ wird mit allen Anleitungen gelöscht (bei Online-Konto auch auf deinen anderen Geräten).`,
      confirm: 'Löschen',
      danger: true,
    });
    if (!ok) return;
    await deleteSetDeep(set.id);
    toast('Set gelöscht');
    navigate('/', true);
  };

  const restartIns = async (i: Instruction) => {
    const ok = await confirmDialog({
      title: 'Von vorn beginnen?',
      text: `Der Fortschritt in „${i.title}“ wird auf den Anfang zurückgesetzt.`,
      confirm: 'Von vorn',
    });
    if (!ok) return;
    const s = await storePromise;
    const cur = (await s.instructions.get(i.id)) ?? i;
    await s.instructions.put({ ...cur, progress: { page: 0, idx: 0 }, updatedAt: Date.now() });
    notifyChange();
    toast('Fortschritt zurückgesetzt');
  };

  const removeIns = async (insId: string, title: string) => {
    const ok = await confirmDialog({ title: 'Anleitung löschen?', text: `„${title}“ wird entfernt.`, confirm: 'Löschen', danger: true });
    if (ok) await deleteInstruction(insId);
  };

  const attachPdf = async (i: Instruction, file: File) => {
    if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) {
      toast('Bitte eine PDF-Datei wählen.');
      return;
    }
    if (file.size !== i.fileSize) {
      const ok = await confirmDialog({
        title: 'Andere Datei?',
        text: `Die gewählte Datei ist ${formatBytes(file.size)} groß, die ursprüngliche war ${formatBytes(i.fileSize)}. Bei einer anderen Version passt die Schritt-Aufteilung eventuell nicht.`,
        confirm: 'Trotzdem verwenden',
      });
      if (!ok) return;
    }
    const s = await storePromise;
    await s.files.put({ id: i.fileId, name: file.name, type: 'application/pdf', size: file.size, blob: file, createdAt: Date.now() });
    notifyChange();
    toast('PDF zugeordnet');
  };

  const sources = searchSources(m, set);
  const wish = set.status === 'wunsch';

  const openBuy = () => setBuy({ price: set.wishPrice != null ? String(set.wishPrice).replace('.', ',') : '', date: today() });

  const confirmBuy = async () => {
    if (!buy) return;
    const s = await storePromise;
    const cur = (await s.sets.get(set.id)) ?? set;
    const price = buy.price.trim() ? Number(buy.price.replace(',', '.')) : undefined;
    const next = {
      ...cur,
      status: 'ovp' as const,
      price: price != null && Number.isFinite(price) ? price : cur.price,
      purchaseDate: buy.date || cur.purchaseDate,
      updatedAt: Date.now(),
    };
    await s.sets.put(next);
    notifyChange();
    setBuy(null);
    void loadPartsInBackground(next, m);
    toast('Glückwunsch! Das Set steht jetzt in deiner Sammlung.');
  };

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
          <img src={img} alt={set.name} referrerpolicy="no-referrer" onError={() => setImgFailed(true)} />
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
        {set.setNumber && (set.pieces == null || (!set.imageUrl && !set.imageFileId)) && (
          <button
            class="btn btn-secondary btn-small fill-btn"
            onClick={() => {
              requestInfoLookup(set.id);
              navigate(`/set/${set.id}/bearbeiten`);
            }}
          >
            <Icon name="search" size={18} /> Fehlende Daten ergänzen
          </button>
        )}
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
          {set.purchaseDate && !wish && (
            <div>
              <dt>Gekauft</dt>
              <dd>{new Date(set.purchaseDate + 'T12:00:00').toLocaleDateString('de-DE')}</dd>
            </div>
          )}
          {set.location && !wish && (
            <div>
              <dt>Aufbewahrt</dt>
              <dd>{set.location}</dd>
            </div>
          )}
        </dl>
        {wish && (
          <div class="wish-box">
            <p>
              <Icon name="heart" size={20} /> <strong>Auf deiner Wunschliste</strong>
              {set.wishPrice != null && <span class="muted"> · bis {formatPrice(set.wishPrice)}</span>}
            </p>
            <div class="btn-row">
              <button class="btn btn-primary" onClick={openBuy}>
                <Icon name="cart" /> Gekauft!
              </button>
              <button class="btn btn-secondary" onClick={() => setPriceOpen(true)}>
                <Icon name="tag" /> Preise vergleichen
              </button>
            </div>
          </div>
        )}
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
        {ins.length === 0 && <FinderPanel m={m} set={set} inline auto={autoSearch} onDone={() => undefined} />}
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
                {missing.has(i.id) && (
                  <p class="ins-missing">
                    PDF fehlt auf diesem Gerät ({i.fileName}, {formatBytes(i.fileSize)}). Fortschritt und Schritte sind da. Tipp: Eine
                    Sicherung vom anderen Gerät (Einstellungen → Sicherung) bringt alle PDFs auf einmal.
                  </p>
                )}
                <div class="ins-actions">
                  {missing.has(i.id) ? (
                    <label class="btn btn-primary">
                      <Icon name="upload" /> PDF zuordnen
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        hidden
                        onChange={(e) => {
                          const f = (e.target as HTMLInputElement).files?.[0];
                          (e.target as HTMLInputElement).value = '';
                          if (f) attachPdf(i, f);
                        }}
                      />
                    </label>
                  ) : (
                    <>
                      <button class="btn btn-primary" onClick={() => navigate(`/bauen/${i.id}`)}>
                        <Icon name="play" /> {started ? 'Weiterbauen' : 'Bauen'}
                      </button>
                      <button class="btn btn-ghost" onClick={() => navigate(`/korrigieren/${i.id}`)}>
                        <Icon name="crop" /> Schritte
                      </button>
                    </>
                  )}
                  <span class="ins-icons">
                    {started && !missing.has(i.id) && (
                      <button class="icon-btn" onClick={() => restartIns(i)} aria-label="Von vorn beginnen" title="Von vorn beginnen">
                        <Icon name="restart" />
                      </button>
                    )}
                    <button class="icon-btn" onClick={() => removeIns(i.id, i.title)} aria-label="Anleitung löschen">
                      <Icon name="trash" />
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
        <div class="btn-row">
          <button class="btn btn-secondary" onClick={() => navigate(`/set/${set.id}/anleitung`)}>
            <Icon name="upload" /> {ins.length ? 'Weitere PDF hinzufügen' : 'PDF hinzufügen'}
          </button>
          <button class="btn btn-ghost" onClick={() => setSearchOpen(true)}>
            <Icon name="search" /> Anleitung suchen
          </button>
        </div>
        {ins.length === 1 && (
          <p class="hint">Besteht die Anleitung aus mehreren PDFs (Teil 1, Teil 2 …)? Füge die weiteren einfach hier hinzu.</p>
        )}
        <p class="hint">{m.instructionsNote}</p>
      </section>

      <Sheet open={searchOpen} onClose={() => setSearchOpen(false)} title="Anleitung suchen">
        <div class="sheet-body">
          {searchOpen && ins.length > 0 && <FinderPanel m={m} set={set} onDone={() => setSearchOpen(false)} />}
          <h3 class="sheet-sub">Selbst suchen</h3>
          <ul class="source-list">
            {sources.map((src) => (
              <li>
                <a class="source" href={src.url} target="_blank" rel="noopener noreferrer">
                  <Icon name="link" />
                  <span>
                    <strong>{src.label}</strong>
                    <small class="muted">{src.hint}</small>
                  </span>
                  <Icon name="next" />
                </a>
              </li>
            ))}
          </ul>
          <div class="info-box">
            <h3>PDF gefunden?</h3>
            <ol>
              <li>PDF im Browser herunterladen.</li>
              <li>
                In der Download-Meldung oder unter „Downloads“ auf <strong>Teilen → Baustein-Sammlung</strong> tippen.
              </li>
              <li>Set antippen – die Schritte werden automatisch erkannt.</li>
            </ol>
            <p class="muted small">Teilen funktioniert, wenn die App installiert ist (Chrome-Menü → „App installieren“).</p>
          </div>
        </div>
      </Sheet>

      <Sheet open={priceOpen} onClose={() => setPriceOpen(false)} title="Preise vergleichen">
        <div class="sheet-body">
          <p class="muted small">
            Die Links öffnen die Suche im Browser. Die App liest dort nichts automatisch aus – schau selbst, ob ein Angebot unter deinem
            Wunschpreis liegt.
          </p>
          <ul class="source-list">
            {priceSources(m, set).map((src) => (
              <li>
                <a class="source" href={src.url} target="_blank" rel="noopener noreferrer">
                  <Icon name="tag" />
                  <span>
                    <strong>{src.label}</strong>
                    <small class="muted">{src.hint}</small>
                  </span>
                  <Icon name="next" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>

      <Sheet open={!!buy} onClose={() => setBuy(null)} title="Gekauft!">
        {buy && (
          <form
            class="sheet-body form-tight"
            onSubmit={(e) => {
              e.preventDefault();
              void confirmBuy();
            }}
          >
            <p>„{set.name}“ kommt in deine Sammlung (Zustand: originalverpackt).</p>
            <div class="field-row">
              <label class="field grow">
                <span>Preis (€)</span>
                <input
                  inputMode="decimal"
                  value={buy.price}
                  onInput={(e) => setBuy({ ...buy, price: (e.target as HTMLInputElement).value })}
                />
              </label>
              <label class="field grow">
                <span>Kaufdatum</span>
                <input type="date" value={buy.date} onInput={(e) => setBuy({ ...buy, date: (e.target as HTMLInputElement).value })} />
              </label>
            </div>
            <button type="submit" class="btn btn-primary btn-wide">
              <Icon name="check" /> In die Sammlung
            </button>
          </form>
        )}
      </Sheet>

      <MissingSection set={set} />

      <BuildDiary set={set} ins={ins} />

      <SetPartsSection set={set} m={m} />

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
