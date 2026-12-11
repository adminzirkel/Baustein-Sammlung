// Ostern (Palmsonntag bis Ostermontag): Noppi trägt Hasenohren, und in der App verstecken sich fünf Eier mit Noppen
// (Startseite, Steine, Statistik, Stickerheft, Einstellungen). Die Karte auf der Startseite zeigt, wie viele schon
// gefunden sind, gibt einen Tipp für das nächste und eine Bau-Idee für den Tag. Alle fünf: geheimer Sticker.
import { useEffect, useState } from 'preact/hooks';
import { celebrate } from '../lib/celebrate';
import { EGGS, EGG_SPOTS, addEgg, easterDay, nextEgg, readEggs, writeEggs, type EggSpot } from '../lib/easter';
import { now, useFeasts } from '../lib/feasts';
import { markEvent } from '../lib/stickers';
import { toast } from './ui';
import { t } from '../i18n';

/** Bau-Idee für den Tag der Osterzeit (0 = Palmsonntag … 8 = Ostermontag) */
export function easterIdea(day: number): string {
  switch (day) {
    case 0:
      return t('Bau einen Osterstrauch mit bunten Eiern an den Zweigen.');
    case 1:
      return t('Bau einen Hasen mit langen Ohren – wie die von Noppi.');
    case 2:
      return t('Bau ein Nest, in das genau fünf Eier passen.');
    case 3:
      return t('Bau ein Küken, das gerade aus seinem Ei schlüpft.');
    case 4:
      return t('Bau einen kleinen Garten mit Frühlingsblumen.');
    case 5:
      return t('Bau einen Schmetterling in deinen Lieblingsfarben.');
    case 6:
      return t('Bau einen Korb mit Henkel für die Eiersuche.');
    case 7:
      return t('Bau ein Riesen-Osterei mit Streifen und Punkten.');
    default:
      return t('Bau eine Strecke für einen Eierlauf, mit Start und Ziel.');
  }
}

/** Tipp der Karte für das nächste Versteck */
export function eggHint(spot: EggSpot): string {
  switch (spot) {
    case 'laden':
      return t('Tipp: Eins versteckt sich ganz oben auf dieser Seite.');
    case 'steine':
      return t('Tipp: Eins liegt bei deinen Steinen.');
    case 'statistik':
      return t('Tipp: Eins hat sich in der Statistik versteckt.');
    case 'sticker':
      return t('Tipp: Eins klebt im Stickerheft.');
    case 'einstellungen':
      return t('Tipp: Eins ist in den Einstellungen gelandet.');
  }
}

const EGG_COLORS: Record<EggSpot, [string, string, string]> = {
  laden: ['#f6a5c0', '#d9799b', '#fff'],
  steine: ['#8fd3f4', '#5aa9d6', '#ffe066'],
  statistik: ['#ffe066', '#d9b52a', '#f6a5c0'],
  sticker: ['#b5e5a4', '#7fbf6c', '#fff'],
  einstellungen: ['#c9a8f0', '#9d7ad0', '#ffe066'],
};

/** Ein Ei mit zwei Noppen obendrauf; leer: nur gestrichelter Umriss (noch nicht gefunden) */
export function EggSvg({ spot, size = 30, empty = false }: { spot: EggSpot; size?: number; empty?: boolean }) {
  const [fill, edge, band] = EGG_COLORS[spot];
  const shape = 'M15 6 C24.5 6 28.5 17.5 28.5 25.5 C28.5 33 22.5 37.5 15 37.5 C7.5 37.5 1.5 33 1.5 25.5 C1.5 17.5 5.5 6 15 6 Z';
  return (
    <svg class={'egg-svg' + (empty ? ' egg-empty' : '')} viewBox="0 0 30 39" width={size} height={(size * 39) / 30} aria-hidden="true">
      {empty ? (
        <path d={shape} fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" />
      ) : (
        <>
          <rect x="8.5" y="2.5" width="5.5" height="6" rx="1.4" fill={edge} />
          <rect x="16" y="2.5" width="5.5" height="6" rx="1.4" fill={edge} />
          <path d={shape} fill={fill} stroke={edge} stroke-width="1.2" />
          <path
            d="M2.2 22 L6.6 18.5 L11 22 L15 18.5 L19 22 L23.4 18.5 L27.8 22"
            fill="none"
            stroke={band}
            stroke-width="2.4"
            stroke-linejoin="round"
          />
          <circle cx="9" cy="29" r="1.8" fill={band} />
          <circle cx="15" cy="31.5" r="1.8" fill={band} />
          <circle cx="21" cy="29" r="1.8" fill={band} />
          <path d="M8 12 Q10 9 13 8.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".55" />
        </>
      )}
    </svg>
  );
}

const listeners = new Set<() => void>();

/** Ostern gerade an? Welche Eier sind gefunden? (alle Eier und die Karte bleiben im Gleichschritt) */
function useEggs() {
  const on = useFeasts().feasts.includes('ostern');
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((x) => x + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  const year = now().getFullYear();
  const found = on ? readEggs(year) : [];
  function find(spot: EggSpot, el: Element) {
    const next = addEgg(readEggs(year), spot);
    writeEggs(year, next);
    celebrate(el);
    if (next.length === EGGS) {
      markEvent('eier-alle');
      toast(t('Alle fünf Ostereier gefunden! Dafür gibt es einen geheimen Sticker.'));
    } else
      toast(
        EGGS - next.length === 1
          ? t('Osterei gefunden! Noch eins ist versteckt.')
          : t('Osterei gefunden! Noch {0} sind versteckt.', [EGGS - next.length]),
      );
    listeners.forEach((f) => f());
  }
  return { on, found, find };
}

/** Ein verstecktes Ei an dieser Stelle (nur zu Ostern und nur, solange es nicht gefunden ist) */
export function EasterEgg({ spot }: { spot: EggSpot }) {
  const { on, found, find } = useEggs();
  if (!on || found.includes(spot)) return null;
  return (
    <span class={'egg-spot egg-at-' + spot}>
      <button class="egg-btn" aria-label={t('Osterei einsammeln')} onClick={(e) => find(spot, e.currentTarget)}>
        <EggSvg spot={spot} />
      </button>
    </span>
  );
}

/** Karte auf der Startseite */
export function EasterCard() {
  const { on, found } = useEggs();
  if (!on) return null;
  const day = easterDay(now()) ?? 0;
  const next = nextEgg(found);
  return (
    <div class="easter-card">
      <span class="easter-eggs" role="img" aria-label={t('{0} von 5 Eiern gefunden', [found.length])}>
        {EGG_SPOTS.map((s) => (
          <EggSvg key={s} spot={s} size={22} empty={!found.includes(s)} />
        ))}
      </span>
      <span class="easter-text">
        <b>{day >= 7 ? t('Frohe Ostern!') : t('Ostereier-Suche')}</b>
        <span>
          {next
            ? (found.length ? t('{0} von 5 Eiern gefunden.', [found.length]) : t('Fünf Eier sind in der App versteckt.')) +
              ' ' +
              eggHint(next)
            : t('Alle 5 Eier gefunden! Im Stickerheft wartet ein geheimer Sticker.')}
        </span>
        <span>
          <span class="easter-label">{t('Bau-Idee für heute:')}</span> {easterIdea(day)}
        </span>
      </span>
    </div>
  );
}
