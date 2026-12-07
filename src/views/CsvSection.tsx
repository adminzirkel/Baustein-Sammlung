// Tabelle (CSV) exportieren und importieren: eigene Sammlung, Setliste und Teileliste für Rebrickable.
import { useRef, useState } from 'preact/hooks';
import { Icon, Progress, toast } from '../components/ui';
import { pick, useCatalog } from '../lib/catalog';
import { collectionCsv, partsListCsv, planImport, rebrickableSetsCsv, type ImportPlan } from '../lib/csv';
import { getSettings, notifyChange, storePromise } from '../lib/db';
import { applyMissing } from '../lib/missing';
import { mergeInventory } from '../lib/parts';
import { RebrickableError, lookupSet, toSetNum } from '../lib/rebrickable';
import { nf, today, uuid } from '../lib/util';
import { isOwned, type BrickSet } from '../types';

import { t } from '../i18n';

function save(text: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const setsWord = (n: number) => (n === 1 ? '1 Set' : `${nf.format(n)} Sets`);

export function CsvSection() {
  const catalog = useCatalog();
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [error, setError] = useState('');
  /** Neu importierte Sets ohne Namen, deren Daten Rebrickable liefern kann */
  const [fill, setFill] = useState<string[]>([]);
  const [job, setJob] = useState<{ done: number; total: number } | null>(null);
  const stopRef = useRef(false);
  const brand = (id: string) => pick(catalog, id).name;

  const exportCollection = async () => {
    const sets = await (await storePromise).sets.all();
    if (!sets.length) return toast(t('Noch keine Sets in der Sammlung.'));
    save(collectionCsv(sets, brand), `${t('sammlung')}-${today()}.csv`);
  };
  const exportRebrickableSets = async () => {
    const sets = (await (await storePromise).sets.all()).filter(
      (s) => isOwned(s) && pick(catalog, s.manufacturerId).dataSource === 'rebrickable',
    );
    const { csv, count } = rebrickableSetsCsv(sets);
    if (!count) return toast(t('Keine LEGO- oder Duplo-Sets in der Sammlung.'));
    save(csv, `rebrickable-sets-${today()}.csv`);
  };
  const exportParts = async () => {
    const s = await storePromise;
    const [sets, lists] = await Promise.all([s.sets.all(), s.parts.all()]);
    const byId = new Map(sets.map((x) => [x.id, x]));
    const current = lists
      .filter((l) => {
        const set = byId.get(l.setId);
        return set && isOwned(set) && l.setNum === toSetNum(set.setNumber);
      })
      .map((l) => applyMissing(l, byId.get(l.setId)?.missing));
    const inv = mergeInventory(current);
    if (!inv.lots.length) return toast(t('Noch keine Teilelisten – erst im Tab „Steine“ laden.'));
    save(partsListCsv(inv.lots), `${t('steine')}-${today()}.csv`);
  };

  const onFile = async (f: File | undefined) => {
    setError('');
    setPlan(null);
    if (!f) return;
    if (f.size > 5_000_000) return setError(t('Die Datei ist zu groß (höchstens 5 MB).'));
    try {
      const sets = await (await storePromise).sets.all();
      const p = planImport(await f.text(), catalog, sets);
      if (!p.rows.length && !p.duplicates) setError(t('In der Datei habe ich keine Sets gefunden.'));
      setPlan(p);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const runImport = async () => {
    if (!plan) return;
    const s = await storePromise;
    const now = Date.now();
    const needData: string[] = [];
    for (const [i, r] of plan.rows.entries()) {
      const m = pick(catalog, r.manufacturerId);
      const id = uuid();
      const rec: BrickSet = {
        id,
        manufacturerId: r.manufacturerId,
        setNumber: r.setNumber,
        name: r.name || `${m.name} ${r.setNumber}`,
        theme: r.theme,
        year: r.year,
        pieces: r.pieces,
        status: r.status,
        scale: m.scale,
        price: r.price,
        purchaseDate: r.purchaseDate,
        wishPrice: r.wishPrice,
        location: r.location,
        builtAt: r.builtAt,
        notes: r.notes,
        createdAt: now + i,
        updatedAt: now + i,
      };
      await s.sets.put(rec);
      if (!r.name && r.setNumber && m.dataSource === 'rebrickable') needData.push(id);
    }
    notifyChange();
    toast(t('{0} übernommen', [setsWord(plan.rows.length)]));
    setPlan(null);
    setFill(needData);
  };

  const fillData = async () => {
    const key = (await getSettings()).rebrickableKey;
    if (!key) return toast(t('Dafür brauche ich einen Rebrickable-Schlüssel (weiter unten).'));
    stopRef.current = false;
    const ids = [...fill];
    setJob({ done: 0, total: ids.length });
    let failed = 0;
    const s = await storePromise;
    for (const [i, id] of ids.entries()) {
      if (stopRef.current) break;
      const cur = await s.sets.get(id);
      if (cur) {
        try {
          const info = await lookupSet(cur.setNumber, key);
          const now = (await s.sets.get(id)) ?? cur;
          await s.sets.put({
            ...now,
            name: info.name || now.name,
            year: now.year ?? info.year,
            pieces: now.pieces ?? info.pieces,
            theme: now.theme ?? info.theme,
            imageUrl: now.imageUrl ?? info.imageUrl,
            updatedAt: Date.now(),
          });
          notifyChange();
        } catch (e) {
          failed++;
          if (e instanceof RebrickableError && e.code === 'key') {
            toast(e.message);
            break;
          }
        }
      }
      setFill((f) => f.filter((x) => x !== id));
      setJob({ done: i + 1, total: ids.length });
    }
    setJob(null);
    if (failed) toast(t('{0} nicht gefunden – Setnummer prüfen.', [setsWord(failed)]));
    else if (!stopRef.current) toast(t('Set-Daten ergänzt'));
  };

  return (
    <section class="section">
      <h3 class="section-title">{t('Tabelle (CSV)')}</h3>
      <p class="muted small">{t('Für Excel, LibreOffice oder Rebrickable. Fotos und Anleitungen gehören in die Sicherung oben.')}</p>
      <div class="btn-col">
        <button class="btn btn-secondary" onClick={exportCollection}>
          <Icon name="download" size={18} /> {t('Sammlung als Tabelle')}
        </button>
        <button class="btn btn-ghost" onClick={exportRebrickableSets}>
          <Icon name="download" size={18} /> {t('LEGO-Sets für Rebrickable')}
        </button>
        <button class="btn btn-ghost" onClick={exportParts}>
          <Icon name="download" size={18} /> {t('Alle Steine für Rebrickable')}
        </button>
      </div>

      <h4 class="sheet-sub">{t('Sets aus einer Tabelle übernehmen')}</h4>
      <p class="muted small">
        {t(
          'Eine Tabelle aus dieser App oder eine Setliste von Rebrickable (Spalten „Set Number“ und „Quantity“). Sets, die schon da sind, überspringe ich.',
        )}
      </p>
      <label class="btn btn-secondary">
        <Icon name="upload" size={18} /> {t('CSV-Datei wählen')}
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          hidden
          onChange={(e) => {
            const input = e.target as HTMLInputElement;
            const f = input.files?.[0];
            input.value = '';
            void onFile(f);
          }}
        />
      </label>
      {error && <p class="form-error">{error}</p>}
      {plan && (plan.rows.length > 0 || plan.duplicates > 0) && (
        <div class="info-box csv-plan">
          <h3>{plan.format === 'rebrickable' ? t('Setliste von Rebrickable') : t('Tabelle')}</h3>
          <ul class="small">
            <li>
              <strong>{setsWord(plan.rows.length)}</strong> {t('neu')}
            </li>
            {plan.duplicates > 0 && <li>{t('{0} schon in der Sammlung', [setsWord(plan.duplicates)])}</li>}
            {plan.invalid > 0 && <li>{t('{0} Zeile(n) ohne Setnummer übersprungen', [plan.invalid])}</li>}
            {plan.unknownBrands.length > 0 && (
              <li>
                {t('Unbekannte Hersteller (übersprungen): {0} – unter „Hersteller“ anlegen und die Datei nochmal wählen.', [
                  plan.unknownBrands.join(', '),
                ])}
              </li>
            )}
          </ul>
          {plan.rows.length > 0 && (
            <div class="btn-row">
              <button class="btn btn-primary" onClick={runImport}>
                <Icon name="check" /> {t('Übernehmen')}
              </button>
              <button class="btn btn-ghost" onClick={() => setPlan(null)}>
                {t('Abbrechen')}
              </button>
            </div>
          )}
        </div>
      )}
      {fill.length > 0 && (
        <div class="info-box">
          {job ? (
            <>
              <p>
                <strong>{t('Lade Set-Daten … {0} von {1}', [job.done, job.total])}</strong>
              </p>
              <Progress value={job.done} max={job.total || 1} />
              <button class="btn btn-ghost btn-small" onClick={() => (stopRef.current = true)}>
                {t('Anhalten')}
              </button>
            </>
          ) : (
            <>
              <p>
                <strong>{t('{0} ohne Namen und Bild.', [setsWord(fill.length)])}</strong>
                <br />
                <span class="muted small">{t('Rebrickable liefert Name, Teilezahl, Jahr und Bild – etwa 2 Sekunden pro Set.')}</span>
              </p>
              <button class="btn btn-primary" onClick={fillData}>
                <Icon name="download" size={18} /> {t('Set-Daten laden')}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
