// Karneval und Fasching: von Weiberfastnacht bis Faschingsdienstag und am 11.11. ab 11:11 Uhr.
// Noppi trägt die Narrenkappe, die Karte auf der Startseite hat eine Bau-Idee für jeden Tag und wirft Konfetti.
// Beim ersten Öffnen am Tag schießen zwei Konfetti-Kanonen aus den unteren Ecken (nicht im Design „Klar“).
import { useEffect } from 'preact/hooks';
import { afterEntrance } from '../lib/entrance';
import { carnivalDay, now, useFeasts } from '../lib/feasts';
import { motionOn, readLook } from '../lib/look';
import { blastConfetti } from './Fireworks';
import { t } from '../i18n';

/** Bau-Idee für den Karnevalstag (−1: Auftakt am 11.11.) */
export function carnivalIdea(day: number): string {
  switch (day) {
    case -1:
      return t('Bau eine Uhr, die 11:11 zeigt.');
    case 0:
      return t('Bau eine bunte Maske, die du dir vor die Augen halten kannst.');
    case 1:
      return t('Bau eine Narrenkappe mit drei Zipfeln – wie die von Noppi.');
    case 2:
      return t('Verkleide eine Figur: Bau ihr ein Kostüm aus Steinen.');
    case 3:
      return t('Bau ein Instrument für den Umzug: Trommel, Trompete oder Tröte.');
    case 4:
      return t('Rosenmontag! Bau einen Umzugswagen – je bunter, desto besser.');
    default:
      return t('Bau einen Teller voller Krapfen oder Berliner.');
  }
}

const SHOW_KEY = 'bs-konfetti-tag';

/** Konfetti aus beiden unteren Ecken, einmal am Tag */
function useConfettiShow(on: boolean) {
  useEffect(() => {
    if (!on || readLook() === 'klar' || !motionOn()) return;
    const d = now();
    const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    try {
      if (localStorage.getItem(SHOW_KEY) === today) return;
      localStorage.setItem(SHOW_KEY, today);
    } catch {
      return;
    }
    let alive = true;
    const timers: number[] = [];
    void afterEntrance().then(() => {
      if (!alive) return;
      const H = window.innerHeight;
      const W = window.innerWidth;
      timers.push(window.setTimeout(() => blastConfetti({ x: 0, y: H * 0.92 }, false, -62, 34, 1.15), 350));
      timers.push(window.setTimeout(() => blastConfetti({ x: W, y: H * 0.92 }, false, -118, 34, 1.15), 520));
    });
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [on]);
}

/** Karte auf der Startseite */
export function CarnivalCard() {
  const fs = useFeasts();
  const on = fs.feasts.includes('karneval');
  useConfettiShow(on);
  if (!on) return null;
  const day = carnivalDay(now()) ?? 0;
  return (
    <div class="carnival-card">
      <span class="carnival-text">
        <b>{day === -1 ? t('Die fünfte Jahreszeit beginnt!') : t('Helau und Alaaf!')}</b>
        <span>
          <span class="carnival-label">{t('Bau-Idee für heute:')}</span> {carnivalIdea(day)}
        </span>
      </span>
      <button
        class="btn carnival-btn"
        onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          blastConfetti({ x: r.left + r.width / 2, y: r.top + 4 }, true);
        }}
      >
        {t('Konfetti!')}
      </button>
    </div>
  );
}
