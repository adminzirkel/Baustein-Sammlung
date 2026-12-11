// Adventskalender auf der Startseite: eine kleine Karte, die einen Kalender mit 24 Stein-Türchen öffnet.
// Hinter jedem Türchen steckt eine Bauaufgabe für Familien und Sammler.
import { useState } from 'preact/hooks';
import { DOOR_ORDER, DOORS, adventStatus, adventToday, readAdvent, writeAdvent, type AdventStore } from '../lib/advent';
import { now, useFeasts } from '../lib/feasts';
import { markEvent } from '../lib/stickers';
import { DoorCalendar } from './DoorCalendar';
import { t } from '../i18n';

export function adventTask(n: number): string {
  switch (n) {
    case 1:
      return t('Bau einen Tannenbaum nur aus grünen Steinen.');
    case 2:
      return t('Sortiere eine Handvoll Steine nach Farben – wie ein Regenbogen.');
    case 3:
      return t('Bau ein Tier, das im Schnee lebt.');
    case 4:
      return t('Augen zu: Bau etwas aus 10 Steinen, ohne hinzusehen.');
    case 5:
      return t('Bau einen Schneemann – ganz ohne weiße Steine.');
    case 6:
      return t('Nikolaustag! Bau einen Stiefel, den man vor die Tür stellen kann.');
    case 7:
      return t('Mach ein Foto von deinem ältesten Set für das Bau-Tagebuch.');
    case 8:
      return t('Bau ein kleines Haus mit Licht im Fenster.');
    case 9:
      return t('Heute nur 2x2-Steine: Was entsteht daraus?');
    case 10:
      return t('Bau einen Schlitten für eine Figur.');
    case 11:
      return t('Bau etwas, das sich drehen kann.');
    case 12:
      return t('Bau die Zahl 12 – so bunt wie möglich.');
    case 13:
      return t('Bau ein Geschenk mit Schleife.');
    case 14:
      return t('Wer baut in 5 Minuten den höchsten Turm?');
    case 15:
      return t('Bau dein Lieblingsplätzchen.');
    case 16:
      return t('Räum auf: Sortiere die losen Steine, die herumliegen.');
    case 17:
      return t('Bau einen Stern zum Aufhängen.');
    case 18:
      return t('Bau ein Fahrzeug für Schnee und Eis.');
    case 19:
      return t('Bau ein gemütliches Winterhaus: Hütte, Iglu oder Stall.');
    case 20:
      return t('Bau ein Rentier oder ein anderes Tier mit Geweih.');
    case 21:
      return t('Der kürzeste Tag des Jahres: Bau eine Laterne oder eine Kerze.');
    case 22:
      return t('Baut zu zweit: Abwechselnd setzt jeder einen Stein.');
    case 23:
      return t('Bau einen Stand für den Weihnachtsmarkt.');
    default:
      return t('Frohe Weihnachten! Stell dein schönstes Set ins Licht und mach ein Foto.');
  }
}

export const DOOR_COLORS = ['red', 'green', 'yellow', 'blue'];

function useAdvent() {
  const year = now().getFullYear();
  const [store, set] = useState<AdventStore>(() => readAdvent(year));
  const update = (next: AdventStore) => {
    writeAdvent(year, next);
    set(next);
    markEvent('advent-geschafft', next.done.length);
  };
  return { store, update };
}

/** Karte auf der Startseite, nur im Advent (1. bis 26. Dezember) */
export function AdventCard() {
  const fs = useFeasts();
  if (!fs.feasts.includes('advent')) return null;
  return <AdventCardInner />;
}

function AdventCardInner() {
  const { store, update } = useAdvent();
  const [open, setOpen] = useState(false);
  if (store.hidden) return null;
  const st = adventStatus(store, now());
  const line =
    st.kind === 'wartet'
      ? t('Türchen {0} wartet auf dich', [st.door])
      : st.kind === 'offen'
        ? t('Türchen {0} ist offen – schon gebaut?', [st.door])
        : st.kind === 'geschafft'
          ? t('Heute geschafft! Morgen wartet Türchen {0}.', [st.next])
          : st.done === 1
            ? t('Frohe Weihnachten! 1 Aufgabe geschafft.')
            : t('Frohe Weihnachten! {0} Aufgaben geschafft.', [st.done]);
  return (
    <>
      <button class={'advent-card' + (st.kind === 'wartet' ? ' advent-waiting' : '')} onClick={() => setOpen(true)}>
        <span class="advent-mini" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <i key={i} class={`adv-c-${DOOR_COLORS[i % 4]}`} />
          ))}
        </span>
        <span class="advent-text">
          <b>{t('Adventskalender')}</b>
          <span>{line}</span>
        </span>
        <span class="advent-count" aria-label={t('{0} von 24 geschafft', [store.done.length])}>
          {store.done.length}/{DOORS}
        </span>
      </button>
      <AdventSheet open={open} onClose={() => setOpen(false)} store={store} update={update} />
    </>
  );
}

function AdventSheet({
  open,
  onClose,
  store,
  update,
}: {
  open: boolean;
  onClose: () => void;
  store: AdventStore;
  update: (s: AdventStore) => void;
}) {
  return (
    <DoorCalendar
      open={open}
      onClose={onClose}
      store={store}
      update={update}
      spec={{
        title: t('Adventskalender'),
        order: DOOR_ORDER,
        today: adventToday(now()),
        task: adventTask,
        colors: DOOR_COLORS,
        allOpen: t('Alle Türchen sind offen. Verpasste Aufgaben kannst du jederzeit nachholen.'),
        countLabel: (done) => t('{0} von 24 geschafft', [done]),
        hideLabel: t('Kalender ausblenden'),
      }}
    />
  );
}

/** In den Einstellungen: ausgeblendeten Kalender wieder zeigen */
export function AdventRestore() {
  const fs = useFeasts();
  const { store, update } = useAdvent();
  if (!fs.feasts.includes('advent') || !store.hidden) return null;
  return (
    <button class="btn btn-secondary btn-small feast-choose" onClick={() => update({ ...store, hidden: false })}>
      {t('Adventskalender wieder zeigen')}
    </button>
  );
}
