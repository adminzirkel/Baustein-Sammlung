// Opferfest (vier Tage im Dhu l-Hiddscha, zum Dazunehmen): Karte mit Glückwunsch, einer Bau-Idee für jeden Festtag
// und einer Lichterkette zum Anknipsen. Nur festliche Zeichen (Lichter, Laternen, Mondsichel), keine Tiere.
import { useState } from 'preact/hooks';
import { now, opferfestDay, useFeasts } from '../lib/feasts';
import { t } from '../i18n';

/** Bau-Idee für den Festtag 1 bis 4 */
export function opferfestIdea(day: number): string {
  switch (day) {
    case 1:
      return t('Bau einen großen Tisch, an dem die ganze Familie Platz hat.');
    case 2:
      return t('Bau Geschenke für Menschen, die du gern hast.');
    case 3:
      return t('Bau eine Laterne, die den Abend hell macht.');
    default:
      return t('Bau etwas, das du mit anderen teilen kannst.');
  }
}

const BULBS = ['#e3263b', '#f5c000', '#23883f', '#1a62c2', '#c84bd6', '#ff8a00', '#12a1a6', '#e3263b', '#f5c000'];

/** Karte auf der Startseite */
export function OpferfestCard() {
  const on = useFeasts().feasts.includes('opferfest');
  const [light, setLight] = useState(false);
  if (!on) return null;
  const day = opferfestDay(now()) ?? 1;
  return (
    <div class={'fest-card fc-opfer' + (light ? ' lit' : '')}>
      <div class="opfer-top">
        <svg class="fest-mini" viewBox="0 0 46 46" width="46" height="46" aria-hidden="true">
          <path d="M19 5a15 15 0 1 0 15 20A12 12 0 0 1 19 5z" fill="#ffd35a" />
          <path d="M34 9 V14 M31.5 11.5 H36.5" stroke="#ffd35a" stroke-width="2" stroke-linecap="round" />
        </svg>
        <span class="fest-text">
          <b>{t('Frohes Opferfest!')}</b>
          <span>
            <span class="fest-label">{t('Bau-Idee für heute:')}</span> {opferfestIdea(day)}
          </span>
        </span>
      </div>
      <div class="opfer-lights" aria-hidden="true">
        <svg viewBox="0 0 300 40" preserveAspectRatio="none">
          <path d="M0 6 Q75 30 150 8 Q225 30 300 6" fill="none" stroke="#c9a85a" stroke-width="2" />
        </svg>
        {BULBS.map((c, i) => (
          <i key={i} style={{ '--c': c, '--i': i, left: `${6 + i * 11}%`, top: `${[6, 12, 15, 13, 9, 13, 15, 12, 6][i]}px` } as never} />
        ))}
      </div>
      <button class="btn fest-btn" aria-pressed={light} onClick={() => setLight(!light)}>
        {light ? t('Lichter aus') : t('Lichterkette anknipsen')}
      </button>
    </div>
  );
}
