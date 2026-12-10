import { gotoSettings } from '../lib/settingsNav';
import { useMovedTo } from '../lib/site';

import { t } from '../i18n';

/** Hinweis auf der alten Adresse: wie man mit allen Daten zur neuen Adresse umzieht */
export function MovedBanner() {
  const target = useMovedTo();
  if (!target) return null;
  const host = new URL(target).host;
  return (
    <div class="info-box moved-banner" role="status">
      <p>
        <strong>{t('Die App hat eine neue Adresse: {0}', [host])}</strong>
      </p>
      <ol>
        <li>{t('Hier eine Sicherung erstellen – damit kommen auch die PDF-Anleitungen mit.')}</li>
        <li>{t('Die neue Adresse öffnen, die App dort installieren und mit deinem Online-Konto anmelden.')}</li>
        <li>{t('Dort unter Einstellungen → Sicherung die Datei einlesen.')}</li>
      </ol>
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={() => gotoSettings('sicherung')}>
          {t('Sicherung erstellen')}
        </button>
        <a class="btn btn-primary" href={target} target="_blank" rel="noopener">
          {t('Neue Adresse öffnen')}
        </a>
      </div>
    </div>
  );
}
