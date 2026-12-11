// Hinweise auf den Jahresrückblick: Karte auf der Startseite und Eintrag in der Statistik
// (nur vom 26. Dezember bis 6. Januar). Die Seite selbst ist views/ReviewView.tsx.
import { now, useFeasts } from '../lib/feasts';
import { navigate } from '../lib/router';
import { reviewWindow } from '../lib/review';
import { Icon } from './ui';

import { t } from '../i18n';

/** Jahreszahl aus großen Steinen (fallen beim Öffnen nacheinander herunter) */
export function YearBricks({ year, small }: { year: number; small?: boolean }) {
  return (
    <span class={'year-bricks' + (small ? ' year-bricks-s' : '')} role="img" aria-label={String(year)}>
      {String(year)
        .split('')
        .map((ch, i) => (
          <span key={i} class="year-brick" style={{ '--i': i } as never} aria-hidden="true">
            {ch}
          </span>
        ))}
    </span>
  );
}

/** Rückblick-Jahr, solange der Rückblick läuft (abhängig vom Tag, darum an useFeasts gehängt) */
function useReviewYear(): number | null {
  useFeasts();
  return reviewWindow(now());
}

export function ReviewCard() {
  const year = useReviewYear();
  if (year === null) return null;
  return (
    <button class="review-card" onClick={() => navigate('/rueckblick')}>
      <YearBricks year={year} small />
      <span class="review-card-text">
        <b>{t('Dein Jahr in Steinen')}</b>
        <span>{t('Schau dir an, was {0} dazukam und gebaut wurde.', [year])}</span>
      </span>
      <Icon name="next" />
    </button>
  );
}

export function ReviewLink() {
  const year = useReviewYear();
  if (year === null) return null;
  return (
    <a class="sticker-link" href="#/rueckblick">
      <YearBricks year={year} small />
      <span class="sticker-link-text">
        <b>{t('Jahresrückblick {0}', [year])}</b>
        <small>{t('Dein Jahr in Steinen')}</small>
      </span>
      <Icon name="next" />
    </a>
  );
}
