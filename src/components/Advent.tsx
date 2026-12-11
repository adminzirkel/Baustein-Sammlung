// Adventskalender auf der Startseite: eine kleine Karte, die einen Kalender mit 24 Stein-Türchen öffnet.
// Hinter jedem Türchen steckt eine Bauaufgabe für Familien und Sammler.
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  DOOR_ORDER,
  DOORS,
  adventStatus,
  adventToday,
  doorLocked,
  openDoor,
  readAdvent,
  setDone,
  writeAdvent,
  type AdventStore,
} from '../lib/advent';
import { now, useFeasts } from '../lib/feasts';
import { celebrate } from '../lib/celebrate';
import { markEvent } from '../lib/stickers';
import { Icon, Sheet } from './ui';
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

const DOOR_COLORS = ['red', 'green', 'yellow', 'blue'];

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
  const today = adventToday(now());
  const [sel, setSel] = useState<number | null>(null);
  const [shake, setShake] = useState<{ n: number; msg: string } | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setSel(null);
      setShake(null);
    }
  }, [open]);
  useEffect(() => {
    if (sel) panel.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [sel]);

  const tap = (n: number) => {
    if (doorLocked(n, now())) {
      const nights = n - today;
      setShake({ n, msg: nights === 1 ? t('Noch einmal schlafen!') : t('Noch {0}-mal schlafen!', [nights]) });
      setSel(null);
      return;
    }
    setShake(null);
    setSel(n);
    if (!store.opened.includes(n)) update(openDoor(store, n));
  };

  const done = sel != null && store.done.includes(sel);
  return (
    <Sheet open={open} onClose={onClose} title={t('Adventskalender')}>
      <div class="advent-panel" ref={panel} aria-live="polite">
        {sel != null ? (
          <>
            <h3>{t('Türchen {0}', [sel])}</h3>
            <p class="advent-task">{adventTask(sel)}</p>
            {done ? (
              <div class="advent-done-row">
                <span class="advent-done">
                  <Icon name="check" /> {t('Geschafft!')}
                </span>
                <button class="btn btn-ghost btn-small" onClick={() => update(setDone(store, sel, false))}>
                  {t('Doch noch nicht')}
                </button>
              </div>
            ) : (
              <button
                class="btn btn-primary"
                onClick={(e) => {
                  update(setDone(store, sel, true));
                  celebrate(e.currentTarget);
                }}
              >
                <Icon name="check" /> {t('Geschafft!')}
              </button>
            )}
          </>
        ) : shake ? (
          <p class="advent-hint">{shake.msg}</p>
        ) : (
          <p class="advent-hint">
            {today >= DOORS
              ? t('Alle Türchen sind offen. Verpasste Aufgaben kannst du jederzeit nachholen.')
              : t('Tippe auf Türchen {0}. Verpasste Türchen kannst du nachholen.', [today])}
          </p>
        )}
      </div>
      <div class="advent-grid">
        {DOOR_ORDER.map((n, i) => {
          const locked = n > today;
          const isOpen = store.opened.includes(n);
          const isDone = store.done.includes(n);
          const label = locked
            ? t('Türchen {0}, noch zu', [n])
            : isDone
              ? t('Türchen {0}, geschafft', [n])
              : isOpen
                ? t('Türchen {0}, offen', [n])
                : t('Türchen {0}', [n]);
          return (
            <button
              key={n}
              class={
                `adv-door adv-c-${DOOR_COLORS[i % 4]}` +
                (locked ? ' adv-locked' : '') +
                (isOpen ? ' adv-open' : '') +
                (isDone ? ' adv-done' : '') +
                (n === today && !isOpen ? ' adv-today' : '') +
                (sel === n ? ' adv-sel' : '') +
                (shake?.n === n ? ' adv-shake' : '')
              }
              aria-label={label}
              aria-pressed={sel === n}
              onClick={() => tap(n)}
              onAnimationEnd={() => setShake((s) => (s ? { ...s, n: 0 } : s))}
            >
              <span class="adv-inside" aria-hidden="true">
                {isDone ? <Icon name="check" /> : <i class="adv-star" />}
              </span>
              <span class="adv-leaf" aria-hidden="true">
                {n}
              </span>
            </button>
          );
        })}
      </div>
      <div class="advent-foot">
        <span class="muted small">{t('{0} von 24 geschafft', [store.done.length])}</span>
        <button class="btn btn-ghost btn-small" onClick={() => update({ ...store, hidden: true })}>
          {t('Kalender ausblenden')}
        </button>
      </div>
    </Sheet>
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
