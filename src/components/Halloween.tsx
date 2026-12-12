// Halloween (24. bis 31. Oktober): freundlich, nicht gruselig. Noppi trägt einen Hexenhut, die Karte auf der
// Startseite hat eine Bau-Idee für jeden Tag und eine Tür zum Anklopfen: meistens gibt es Süßes, manchmal
// ruft ein kleines Gespenst „Buh!“ (dafür gibt es einen geheimen Sticker).
import { useState } from 'preact/hooks';
import { celebrate } from '../lib/celebrate';
import { halloweenDay, now, useFeasts } from '../lib/feasts';
import { markEvent } from '../lib/stickers';
import { toast } from './ui';
import { t } from '../i18n';

/** Bau-Idee für den Tag 0 (24. Oktober) bis 7 (31. Oktober) */
export function halloweenIdea(day: number): string {
  switch (day) {
    case 0:
      return t('Bau einen Kürbis mit einem lustigen Gesicht.');
    case 1:
      return t('Bau ein kleines Gespenst, das freundlich winkt.');
    case 2:
      return t('Bau eine Fledermaus mit großen Flügeln.');
    case 3:
      return t('Bau einen Hexenbesen, auf dem eine Figur reiten kann.');
    case 4:
      return t('Bau ein Spukschloss mit hellen Fenstern.');
    case 5:
      return t('Bau einen Kessel voller bunter Steine.');
    case 6:
      return t('Bau eine Spinne mit acht Beinen.');
    default:
      return t('Verkleide eine Figur: als Gespenst, Kürbis oder Monster?');
  }
}

/** Kürbis mit freundlichem Gesicht */
export function PumpkinSvg({ size = 46 }: { size?: number }) {
  return (
    <svg class="fest-mini" viewBox="0 0 46 46" width={size} height={size} aria-hidden="true">
      <path d="M23 11 C22 7 23 4 26 2" fill="none" stroke="#3f7a35" stroke-width="3" stroke-linecap="round" />
      <path d="M26 7 q6 -4 10 0 q-5 3 -10 0z" fill="#5aa04a" />
      <ellipse cx="15" cy="27" rx="11" ry="14" fill="#f08a24" />
      <ellipse cx="31" cy="27" rx="11" ry="14" fill="#f08a24" />
      <ellipse cx="23" cy="27" rx="10" ry="15" fill="#ff9f3a" />
      <path d="M23 12 V42 M14 14 Q9 27 14 40 M32 14 Q37 27 32 40" fill="none" stroke="#c96a12" stroke-width="1.3" opacity=".7" />
      <circle cx="17" cy="25" r="2.6" fill="#5a2a0a" />
      <circle cx="29" cy="25" r="2.6" fill="#5a2a0a" />
      <circle cx="17.8" cy="24.2" r=".9" fill="#fff" />
      <circle cx="29.8" cy="24.2" r=".9" fill="#fff" />
      <path d="M16 31 Q23 37 30 31" fill="none" stroke="#5a2a0a" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  );
}

/** Kleines Gespenst, das kurz aus der Karte springt */
function Ghost() {
  return (
    <svg viewBox="0 0 52 60" width="52" height="60" aria-hidden="true">
      <path
        d="M6 56 V24 A20 20 0 0 1 46 24 V56 L39.5 51 L33 56 L26 51 L19 56 L12.5 51 Z"
        fill="#fff"
        stroke="#c9cfe0"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <ellipse cx="19" cy="25" rx="3.2" ry="4" fill="#2b2f4a" />
      <ellipse cx="33" cy="25" rx="3.2" ry="4" fill="#2b2f4a" />
      <ellipse cx="26" cy="34" rx="4" ry="4.6" fill="#2b2f4a" />
      <ellipse cx="13" cy="31" rx="3" ry="2" fill="#ffb3c4" opacity=".8" />
      <ellipse cx="39" cy="31" rx="3" ry="2" fill="#ffb3c4" opacity=".8" />
    </svg>
  );
}

/** Karte auf der Startseite */
export function HalloweenCard() {
  const on = useFeasts().feasts.includes('halloween');
  const [boo, setBoo] = useState(0);
  if (!on) return null;
  const day = halloweenDay(now()) ?? 0;
  return (
    <div class="fest-card fc-halloween">
      <PumpkinSvg />
      <span class="fest-text">
        <b>{day === 7 ? t('Fröhliches Halloween!') : t('Süßes oder Saures?')}</b>
        <span>
          <span class="fest-label">{t('Bau-Idee für heute:')}</span> {halloweenIdea(day)}
        </span>
      </span>
      <button
        class="btn fest-btn"
        onClick={(e) => {
          if (Math.random() < 0.7) {
            celebrate(e.currentTarget, 'suesses');
            toast(Math.random() < 0.5 ? t('Süßes! Noppi schenkt dir eine Handvoll Bonbons.') : t('Süßes! Heute gibt es Schoko-Steine.'));
          } else {
            setBoo(boo + 1);
            markEvent('buh');
            toast(t('Saures! Ein kleines Gespenst ruft „Buh!“ – und kichert.'));
          }
        }}
      >
        {t('Klopf, klopf!')}
      </button>
      {boo > 0 && (
        <span class="hw-ghost" key={boo} aria-hidden="true">
          <Ghost />
          <i>{t('Buh!')}</i>
        </span>
      )}
    </div>
  );
}
