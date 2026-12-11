// Kalender mit Türchen im Blatt: oben die Aufgabe des gewählten Türchens, darunter die Türchen.
// Gemeinsam für den Adventskalender (24 Stein-Türchen) und den Ramadan-Kalender (30 Laternen-Türchen).
import { useEffect, useRef, useState } from 'preact/hooks';
import { openDoor, setDone, type AdventStore as DoorStore } from '../lib/advent';
import { celebrate } from '../lib/celebrate';
import { Icon, Sheet } from './ui';
import { t } from '../i18n';

export interface CalendarSpec {
  title: string;
  /** Reihenfolge im Raster */
  order: number[];
  /** höchstes Türchen, das schon auf darf */
  today: number;
  task: (n: number) => string;
  /** Farbklassen der Türchen der Reihe nach (adv-c-…) */
  colors: string[];
  /** 'ramadan': Laternen-Türchen mit Mond dahinter */
  variant?: 'ramadan';
  /** Hinweis, wenn alle Türchen offen sind */
  allOpen: string;
  /** z. B. „3 von 24 geschafft“ */
  countLabel: (done: number) => string;
  hideLabel: string;
}

export function DoorCalendar({
  open,
  onClose,
  store,
  update,
  spec,
}: {
  open: boolean;
  onClose: () => void;
  store: DoorStore;
  update: (s: DoorStore) => void;
  spec: CalendarSpec;
}) {
  const { today, order } = spec;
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
    if (n > today) {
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
  const ramadan = spec.variant === 'ramadan';
  return (
    <Sheet open={open} onClose={onClose} title={spec.title}>
      <div class="advent-panel" ref={panel} aria-live="polite">
        {sel != null ? (
          <>
            <h3>{t('Türchen {0}', [sel])}</h3>
            <p class="advent-task">{spec.task(sel)}</p>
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
            {today >= order.length ? spec.allOpen : t('Tippe auf Türchen {0}. Verpasste Türchen kannst du nachholen.', [today])}
          </p>
        )}
      </div>
      <div class={'advent-grid' + (ramadan ? ' ramadan-grid' : '')}>
        {order.map((n, i) => {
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
                `adv-door adv-c-${spec.colors[i % spec.colors.length]}` +
                (ramadan ? ' rmd-door' : '') +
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
                {isDone ? <Icon name="check" /> : <i class={ramadan ? 'rmd-moon' : 'adv-star'} />}
              </span>
              <span class="adv-leaf" aria-hidden="true">
                {n}
              </span>
            </button>
          );
        })}
      </div>
      <div class="advent-foot">
        <span class="muted small">{spec.countLabel(store.done.length)}</span>
        <button class="btn btn-ghost btn-small" onClick={() => update({ ...store, hidden: true })}>
          {spec.hideLabel}
        </button>
      </div>
    </Sheet>
  );
}
