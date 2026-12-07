// Abschnitt „Fehlteile“ in der Set-Ansicht: Liste, Anzahl ändern, kopieren, als CSV für Rebrickable, Teil von Hand eintragen.
import { useEffect, useState } from 'preact/hooks';
import { Icon, Sheet, toast } from '../components/ui';
import { missingCsv, missingText } from '../lib/builds';
import { colorById, colorName } from '../lib/colors';
import { notifyChange, storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { missingKey, missingTotal, setMissing, toMissingLots } from '../lib/missing';
import { basePart } from '../lib/partnum';
import { toSetNum } from '../lib/rebrickable';
import { nf } from '../lib/util';
import { isOwned, type BrickSet, type MissingPart, type PartLot } from '../types';
import { ColorPicker } from './ColorPicker';
import { PartImg, QtyStepper, Swatch } from './PartsBrowser';

import { t } from '../i18n';

/** Häufige Farben als Vorschlag: Schwarz, Weiß, Hell-/Dunkelgrau, Rot, Blau, Gelb, Grün, Braun, Beige */
const COMMON_COLORS = [0, 15, 71, 72, 4, 1, 14, 2, 70, 19];

const ADD_KEY = 'fehlteil-eintragen';
/** Aus dem Bauschritt heraus: in der Set-Ansicht gleich das Formular öffnen. */
export const requestMissingAdd = (setId: string) => sessionStorage.setItem(ADD_KEY, setId);
function consumeMissingAdd(setId: string) {
  if (sessionStorage.getItem(ADD_KEY) !== setId) return false;
  sessionStorage.removeItem(ADD_KEY);
  return true;
}

interface Draft {
  part: string;
  name: string;
  colorId?: number;
  qty: number;
}

export function MissingSection({ set }: { set: BrickSet }) {
  const list = useData(async () => {
    const l = await (await storePromise).parts.get(set.id);
    return { lots: l && l.setNum === toSetNum(set.setNumber) ? l.lots : undefined };
  }, [set.id, set.setNumber]);
  const [add, setAdd] = useState<Draft | null>(null);
  useEffect(() => {
    if (consumeMissingAdd(set.id)) setAdd({ part: '', name: '', qty: 1 });
  }, [set.id]);

  const missing = set.missing ?? [];
  if (!isOwned(set) || (!missing.length && set.status !== 'im-bau' && !add)) return null;
  const total = missingTotal(missing);

  const save = async (next: MissingPart[]) => {
    const s = await storePromise;
    const cur = (await s.sets.get(set.id)) ?? set;
    await s.sets.put({ ...cur, missing: next.length ? next : undefined, updatedAt: Date.now() });
    notifyChange();
  };
  const change = async (m: MissingPart, n: number) => {
    const s = await storePromise;
    const cur = (await s.sets.get(set.id)) ?? set;
    await save(setMissing(cur.missing, m, n));
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(missingText(set.name, toMissingLots(missing), colorName));
      toast(t('Fehlliste kopiert'));
    } catch {
      toast(t('Kopieren ging nicht – bitte die CSV-Datei nehmen.'));
    }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([missingCsv(toMissingLots(missing))], { type: 'text/csv' }));
    a.download = `fehlteile-${(set.setNumber || set.name).replace(/[^\w-]+/g, '_')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const submit = async () => {
    if (!add) return;
    const part = add.part.trim();
    if (!/^[\w.-]{1,40}$/.test(part)) {
      toast(t('Bitte die Teilenummer eingeben (steht auf dem Stein oder in der Teileliste).'));
      return;
    }
    if (add.colorId == null) {
      toast(t('Bitte eine Farbe wählen.'));
      return;
    }
    const color = colorById(add.colorId);
    const known = list?.lots?.find((l) => basePart(l.part) === basePart(part) && l.colorId === add.colorId);
    const fromList = known ?? list?.lots?.find((l) => basePart(l.part) === basePart(part));
    const lot: Pick<PartLot, 'part' | 'colorId' | 'name' | 'color' | 'rgb' | 'img'> = {
      part: known?.part ?? part,
      colorId: add.colorId,
      name: add.name.trim() || fromList?.name || t('Teil {0}', [part]),
      color: color?.name ?? known?.color ?? '',
      rgb: color?.rgb ?? known?.rgb ?? '999999',
      img: known?.img,
    };
    const s = await storePromise;
    const cur = (await s.sets.get(set.id)) ?? set;
    const have = cur.missing?.find((m) => missingKey(m.part, m.colorId) === missingKey(lot.part, lot.colorId))?.qty ?? 0;
    await save(setMissing(cur.missing, lot, have + Math.max(1, add.qty)));
    setAdd(null);
    toast(t('Fehlteil notiert'));
  };

  const nameHint = add && list?.lots?.find((l) => basePart(l.part) === basePart(add.part.trim()))?.name;

  return (
    <section class="section">
      <h3 class="section-title">{t('Fehlteile{0}', [total ? ` (${nf.format(total)})` : ''])}</h3>
      {missing.length ? (
        <ul class="fehl-list">
          {missing.map((m) => (
            <li>
              <PartImg lot={m} size={44} />
              <span class="fehl-text">
                <strong>{m.name}</strong>
                <small class="part-color">
                  <Swatch rgb={m.rgb} size={12} />
                  {colorName(m.color)} · {m.part}
                </small>
              </span>
              <QtyStepper label={t('Anzahl {0}', [m.name])} value={m.qty} max={9999} onChange={(n) => change(m, n)} />
            </li>
          ))}
        </ul>
      ) : (
        <p class="muted small">
          {t('Fehlt beim Bauen ein Stein? Notiere ihn hier – er zählt dann nicht bei den Steinen und Bauvorschlägen.')}
        </p>
      )}
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={() => setAdd({ part: '', name: '', qty: 1 })}>
          <Icon name="plus" /> {t('Teil eintragen')}
        </button>
        {list?.lots && (
          <a class="btn btn-ghost" href={`#/set/${set.id}/teile`}>
            <Icon name="grid" size={18} /> {t('In der Teileliste')}
          </a>
        )}
      </div>
      {missing.length > 0 && (
        <div class="btn-row">
          <button class="btn btn-ghost btn-small" onClick={copy}>
            <Icon name="copy" size={18} /> {t('Liste kopieren')}
          </button>
          <button class="btn btn-ghost btn-small" onClick={download}>
            <Icon name="download" size={18} /> {t('CSV für Rebrickable')}
          </button>
        </div>
      )}

      <Sheet open={!!add} onClose={() => setAdd(null)} title={t('Fehlendes Teil')}>
        {add && (
          <form
            class="sheet-body form-tight"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div class="field-row">
              <label class="field grow">
                <span>{t('Teilenummer')}</span>
                <input
                  value={add.part}
                  placeholder={t('z. B. {0}', ['3001'])}
                  autocapitalize="off"
                  autocomplete="off"
                  spellcheck={false}
                  onInput={(e) => setAdd({ ...add, part: (e.target as HTMLInputElement).value })}
                />
              </label>
              <label class="field qty-field">
                <span>{t('Anzahl')}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={999}
                  value={add.qty}
                  onInput={(e) => setAdd({ ...add, qty: Math.max(1, Math.min(999, Number((e.target as HTMLInputElement).value) || 1)) })}
                />
              </label>
            </div>
            <label class="field">
              <span>{t('Bezeichnung (freiwillig)')}</span>
              <input
                value={add.name}
                placeholder={nameHint ?? t('z. B. Stein 2 × 4')}
                onInput={(e) => setAdd({ ...add, name: (e.target as HTMLInputElement).value })}
              />
            </label>
            <ColorPicker value={add.colorId} suggested={COMMON_COLORS} onPick={(id) => setAdd({ ...add, colorId: id })} />
            <p class="muted small">
              {t(
                'Die Nummer steht klein auf dem Stein (oft innen) oder in der Teileliste am Ende der Anleitung. Für die CSV-Datei braucht Rebrickable die Nummer und die Farbe.',
              )}
            </p>
            <button type="submit" class="btn btn-primary btn-wide">
              <Icon name="check" /> {t('Notieren')}
            </button>
          </form>
        )}
      </Sheet>
    </section>
  );
}
