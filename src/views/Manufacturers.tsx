import { useState } from 'preact/hooks';
import { BrandBadge, Icon, TopBar, confirmDialog, toast } from '../components/ui';
import { exactManufacturer } from '../lib/barcode';
import { useCatalog } from '../lib/catalog';
import { notifyChange, storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { back } from '../lib/router';
import { uuid } from '../lib/util';
import type { BrickScale } from '../types';

import { t } from '../i18n';

export function Manufacturers() {
  const catalog = useCatalog();
  const counts = useData(async () => {
    const sets = await (await storePromise).sets.all();
    const m = new Map<string, number>();
    for (const s of sets) m.set(s.manufacturerId, (m.get(s.manufacturerId) ?? 0) + 1);
    return m;
  });
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [scale, setScale] = useState<BrickScale>('system');

  const add = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    const known = exactManufacturer(catalog, name);
    if (known && known.id !== 'sonstige') {
      toast(t('„{0}“ steht schon in der Liste.', [known.name]));
      return;
    }
    const s = await storePromise;
    const now = Date.now();
    await s.manufacturers.put({
      id: 'eigen-' + uuid(),
      name: name.trim(),
      website: website.trim() || undefined,
      scale,
      createdAt: now,
      updatedAt: now,
    });
    notifyChange();
    setName('');
    setWebsite('');
    toast(t('Hersteller hinzugefügt'));
  };

  const remove = async (id: string, label: string) => {
    if ((counts?.get(id) ?? 0) > 0) {
      toast(t('Dieser Hersteller wird noch von Sets verwendet.'));
      return;
    }
    if (!(await confirmDialog({ title: t('Hersteller entfernen?'), text: label, confirm: t('Entfernen'), danger: true }))) return;
    await (await storePromise).manufacturers.delete(id);
    notifyChange();
  };

  return (
    <div class="view">
      <TopBar title={t('Hersteller||Überschrift')} onBack={() => back('/einstellungen')} />
      <p class="muted small pad">{t('Wo es Set-Daten und Bauanleitungen gibt – und eigene Hersteller ergänzen.')}</p>
      <ul class="maker-list">
        {catalog.map((m) => (
          <li class="maker">
            <BrandBadge m={m} large />
            <div class="maker-text">
              <div class="maker-head">
                <strong>{m.name}</strong>
                {(counts?.get(m.id) ?? 0) > 0 && (
                  <span class="pill">
                    {counts!.get(m.id)} {counts!.get(m.id) === 1 ? t('Set||Anzahl') : t('Sets||Anzahl')}
                  </span>
                )}
              </div>
              <p>{m.instructionsNote}</p>
              <p class="muted small">
                {m.dataSource === 'rebrickable' ? t('Set-Daten automatisch (Rebrickable)') : t('Set-Daten von Hand')}
                {m.scale === 'gross' && t(' · große Steine')}
              </p>
              {m.website && (
                <a href={m.website} target="_blank" rel="noopener noreferrer" class="small">
                  {m.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                </a>
              )}
            </div>
            {m.custom && (
              <button class="icon-btn" onClick={() => remove(m.id, m.name)} aria-label={`${m.name} entfernen`}>
                <Icon name="trash" />
              </button>
            )}
          </li>
        ))}
      </ul>

      <form class="form section" onSubmit={add}>
        <h3 class="section-title">{t('Eigenen Hersteller ergänzen')}</h3>
        <label class="field">
          <span>{t('Name')}</span>
          <input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} required />
        </label>
        <label class="field">
          <span>{t('Webseite (optional)')}</span>
          <input type="url" value={website} placeholder="https://" onInput={(e) => setWebsite((e.target as HTMLInputElement).value)} />
        </label>
        <div class="segmented">
          <button type="button" class={scale === 'system' ? 'on' : ''} onClick={() => setScale('system')}>
            {t('Normale Steine')}
          </button>
          <button type="button" class={scale === 'gross' ? 'on' : ''} onClick={() => setScale('gross')}>
            {t('Große Steine')}
          </button>
        </div>
        <button class="btn btn-primary" type="submit">
          <Icon name="plus" /> {t('Hinzufügen')}
        </button>
      </form>
    </div>
  );
}
