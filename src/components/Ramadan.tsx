// Ramadan-Kalender auf der Startseite: eine Karte, die einen Kalender mit 30 Laternen-Türchen öffnet.
// Hinter jedem Türchen steckt eine kleine Bauaufgabe für die Familie. Nur, wenn „Ramadan“ bei den Festen gewählt ist.
import { useState } from 'preact/hooks';
import { now, ramadanDay, useFeastPrefs, useFeasts } from '../lib/feasts';
import { RAMADAN_DOORS, RAMADAN_ORDER, ramadanStatus, readRamadan, writeRamadan } from '../lib/ramadan';
import type { AdventStore as DoorStore } from '../lib/advent';
import { markEvent } from '../lib/stickers';
import { DOOR_COLORS } from './Advent';
import { DoorCalendar } from './DoorCalendar';
import { t } from '../i18n';

export function ramadanTask(n: number): string {
  switch (n) {
    case 1:
      return t('Der Ramadan beginnt: Bau eine Mondsichel aus gelben Steinen.');
    case 2:
      return t('Bau eine Laterne mit bunten Fenstern.');
    case 3:
      return t('Bau einen Sternenhimmel: eine dunkle Platte und helle Steine als Sterne.');
    case 4:
      return t('Bau einen langen Tisch, an dem die ganze Familie Platz hat.');
    case 5:
      return t('Sortiere deine Steine nach Größe – vom kleinsten bis zum größten.');
    case 6:
      return t('Bau ein Geschenk für jemanden, der dir geholfen hat.');
    case 7:
      return t('Bau eine Schale mit Datteln und Obst.');
    case 8:
      return t('Baut zu zweit: Einer fängt an, der andere baut weiter.');
    case 9:
      return t('Bau ein Haus mit vielen Fenstern, in denen Licht brennt.');
    case 10:
      return t('Bau einen Teller mit deinem Lieblingsessen.');
    case 11:
      return t('Bau ein Mosaik mit einem Muster, das sich immer wiederholt.');
    case 12:
      return t('Bau eine Lichterkette mit Mond und Sternen.');
    case 13:
      return t('Bau eine Teekanne und Gläser für Besuch.');
    case 14:
      return t('Bau eine Palme mit großen Blättern.');
    case 15:
      return t('Bergfest: Die Hälfte ist geschafft! Bau einen Berg mit einer Fahne obendrauf.');
    case 16:
      return t('Bau ein Tier, das nachts wach ist – zum Beispiel eine Eule.');
    case 17:
      return t('Räum auf: Sortiere die losen Steine nach Farben.');
    case 18:
      return t('Bau ein Fernrohr, mit dem man den Mond beobachten kann.');
    case 19:
      return t('Bau einen Marktstand mit Obst und Gemüse.');
    case 20:
      return t('Bau etwas aus genau 30 Steinen.');
    case 21:
      return t('Bau eine gemütliche Sitzecke mit Kissen für Gäste.');
    case 22:
      return t('Bau ein Fahrzeug, das Besuch zu euch bringt.');
    case 23:
      return t('Bau eine Grußkarte für Freunde oder Nachbarn.');
    case 24:
      return t('Bau eine Rakete, die bis zum Mond fliegt.');
    case 25:
      return t('Baut gemeinsam den höchsten Turm, der noch stehen bleibt.');
    case 26:
      return t('Bau eine Brücke, über die eine Figur laufen kann.');
    case 27:
      return t('Bau einen Kuchen oder eine Torte für das Fest.');
    case 28:
      return t('Bau eine Schachtel voller Süßigkeiten.');
    case 29:
      return t('Bau einen Geschenkkorb für das Zuckerfest.');
    default:
      return t('Fast geschafft! Bau einen Festtagstisch mit allem, was zum Zuckerfest gehört.');
  }
}

/** Heute ein Ramadan-Kalender? (Ramadan gewählt, im Fastenmonat oder an den Tagen des Zuckerfests) */
function useRamadanToday() {
  useFeasts(); // neu zeichnen, wenn der Tag wechselt
  const prefs = useFeastPrefs();
  if (!prefs.on || !prefs.chosen.includes('ramadan')) return null;
  return ramadanDay(now());
}

function useRamadanStore(year: number) {
  const [store, set] = useState<DoorStore>(() => readRamadan(year));
  const update = (next: DoorStore) => {
    writeRamadan(year, next);
    set(next);
    markEvent('ramadan-geschafft', next.done.length);
  };
  return { store, update };
}

/** kleine Laterne mit Mondsichel für die Karte */
function LanternMini() {
  return (
    <svg class="ramadan-mini" viewBox="0 0 44 48" width="44" height="48" aria-hidden="true">
      <path d="M13 5a9 9 0 1 0 8.5 12.5A7 7 0 0 1 13 5z" fill="#ffd35a" />
      <path d="M31 0v8" stroke="#ffd35a" stroke-width="1.6" />
      <circle cx="31" cy="9" r="2" fill="none" stroke="#f5c000" stroke-width="1.6" />
      <path d="M24.5 16L31 10.5L37.5 16Z" fill="#f5c000" />
      <rect class="ramadan-glass" x="24" y="16" width="14" height="19" rx="3" fill="#ffc94a" stroke="#c99a00" stroke-width="1.6" />
      <path d="M31 17v17M24.5 25.5h13" stroke="#c99a00" stroke-width="1.2" />
      <path d="M25.5 35h11L31 41Z" fill="#f5c000" />
    </svg>
  );
}

/** Karte auf der Startseite */
export function RamadanCard() {
  const r = useRamadanToday();
  if (!r) return null;
  return <RamadanCardInner key={r.year} year={r.year} day={r.day} fest={r.fest} />;
}

function RamadanCardInner({ year, day, fest }: { year: number; day: number; fest: boolean }) {
  const { store, update } = useRamadanStore(year);
  const [open, setOpen] = useState(false);
  if (store.hidden) return null;
  const st = ramadanStatus(store, day, fest);
  const line =
    st.kind === 'wartet'
      ? t('Türchen {0} wartet auf dich', [st.door])
      : st.kind === 'offen'
        ? t('Türchen {0} ist offen – schon gebaut?', [st.door])
        : st.kind === 'geschafft'
          ? t('Heute geschafft! Morgen wartet Türchen {0}.', [st.next])
          : st.kind === 'fest'
            ? t('Frohes Zuckerfest! {0} von 30 Aufgaben geschafft.', [st.done])
            : st.done === RAMADAN_DOORS
              ? t('Alle 30 Aufgaben geschafft!')
              : t('Alle Türchen sind offen. {0} von 30 geschafft.', [st.done]);
  return (
    <>
      <button class={'ramadan-card' + (st.kind === 'wartet' ? ' advent-waiting' : '')} onClick={() => setOpen(true)}>
        <LanternMini />
        <span class="advent-text">
          <b>{t('Ramadan-Kalender')}</b>
          <span>{line}</span>
        </span>
        <span class="advent-count" aria-label={t('{0} von 30 geschafft', [store.done.length])}>
          {store.done.length}/{RAMADAN_DOORS}
        </span>
      </button>
      <DoorCalendar
        open={open}
        onClose={() => setOpen(false)}
        store={store}
        update={update}
        spec={{
          title: t('Ramadan-Kalender'),
          order: RAMADAN_ORDER,
          today: day,
          task: ramadanTask,
          colors: DOOR_COLORS,
          variant: 'ramadan',
          allOpen: t('Alle Türchen sind offen. Verpasste Aufgaben kannst du jederzeit nachholen.'),
          countLabel: (done) => t('{0} von 30 geschafft', [done]),
          hideLabel: t('Kalender ausblenden'),
        }}
      />
    </>
  );
}

/** In den Einstellungen: ausgeblendeten Kalender wieder zeigen */
export function RamadanRestore() {
  const r = useRamadanToday();
  if (!r) return null;
  return <RamadanRestoreInner key={r.year} year={r.year} />;
}

function RamadanRestoreInner({ year }: { year: number }) {
  const { store, update } = useRamadanStore(year);
  if (!store.hidden) return null;
  return (
    <button class="btn btn-secondary btn-small feast-choose" onClick={() => update({ ...store, hidden: false })}>
      {t('Ramadan-Kalender wieder zeigen')}
    </button>
  );
}
