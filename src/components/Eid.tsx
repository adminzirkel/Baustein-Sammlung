// Zuckerfest (die drei Tage nach dem Ramadan): Karte mit Glückwunsch, einer Bau-Idee für jeden Festtag und einem Knopf,
// der eine Handvoll Bonbons und Lutscher fliegen lässt. Nur festliche Zeichen (Sterne, Mondsicheln, Süßes, Geschenke).
import { celebrate } from '../lib/celebrate';
import { eidDay, now, useFeasts } from '../lib/feasts';
import { t } from '../i18n';

/** Bau-Idee für den Festtag 1 bis 3 */
export function eidIdea(day: number): string {
  switch (day) {
    case 1:
      return t('Bau eine Schale voller bunter Bonbons.');
    case 2:
      return t('Bau ein Geschenk mit Schleife für jemanden, den du magst.');
    default:
      return t('Bau eine Lichterkette mit Sternen und Mondsicheln.');
  }
}

/** Mondsichel, Stern und ein Bonbon für die Karte */
function EidMini() {
  return (
    <svg class="eid-mini" viewBox="0 0 46 46" width="46" height="46" aria-hidden="true">
      <path d="M17 4a14 14 0 1 0 14 19A11 11 0 0 1 17 4z" fill="#ffd35a" />
      <path d="M33 5l1.8 4.2 4.5.4-3.4 3 1 4.4-3.9-2.3-3.9 2.3 1-4.4-3.4-3 4.5-.4z" fill="#ffd35a" />
      <g transform="rotate(-18 30 35)">
        <path d="M17 35 l5 -4.5 v9 z M43 35 l-5 -4.5 v9 z" fill="#f6a5c0" />
        <ellipse cx="30" cy="35" rx="8.5" ry="6" fill="#e3263b" />
        <path d="M25 33 q2 -2.4 5 -2.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".6" />
      </g>
    </svg>
  );
}

/** Karte auf der Startseite */
export function EidCard() {
  const on = useFeasts().feasts.includes('zuckerfest');
  if (!on) return null;
  const day = eidDay(now()) ?? 1;
  return (
    <div class="eid-card">
      <EidMini />
      <span class="eid-text">
        <b>{t('Frohes Zuckerfest!')}</b>
        <span>
          <span class="eid-label">{t('Bau-Idee für heute:')}</span> {eidIdea(day)}
        </span>
      </span>
      <button class="btn eid-btn" onClick={(e) => celebrate(e.currentTarget, 'suesses')}>
        {t('Süßes!')}
      </button>
    </div>
  );
}
