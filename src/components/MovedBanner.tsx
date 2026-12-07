import { navigate } from '../lib/router';
import { useMovedTo } from '../lib/site';

/** Hinweis auf der alten Adresse: wie man mit allen Daten zur neuen Adresse umzieht */
export function MovedBanner() {
  const target = useMovedTo();
  if (!target) return null;
  const host = new URL(target).host;
  return (
    <div class="info-box moved-banner" role="status">
      <p>
        <strong>Die App hat eine neue Adresse: {host}</strong>
      </p>
      <ol>
        <li>Hier eine Sicherung erstellen – damit kommen auch die PDF-Anleitungen mit.</li>
        <li>Die neue Adresse öffnen, die App dort installieren und mit deinem Online-Konto anmelden.</li>
        <li>Dort unter Einstellungen → Sicherung die Datei einlesen.</li>
      </ol>
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={() => navigate('/einstellungen')}>
          Sicherung erstellen
        </button>
        <a class="btn btn-primary" href={target} target="_blank" rel="noopener">
          Neue Adresse öffnen
        </a>
      </div>
    </div>
  );
}
