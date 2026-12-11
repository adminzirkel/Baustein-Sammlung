// Geburtstage: Eingabe in den Einstellungen (bei „Feste und Jahreszeiten“) und die Geburtstagskarte auf der
// Startseite mit einem Kuchen aus Steinen, dessen Kerzen man auspustet. Noppi trägt dann einen Partyhut.
import { useEffect, useRef, useState } from 'preact/hooks';
import { LOCALE, t } from '../i18n';
import {
  addBirthday,
  birthdaysOn,
  collectionAge,
  daysIn,
  NAME_MAX,
  readBirthdays,
  removeBirthday,
  writeBirthdays,
  type Birthday,
} from '../lib/birthdays';
import { celebrate } from '../lib/celebrate';
import { applyFeasts, now, useFeasts } from '../lib/feasts';
import { markEvent } from '../lib/stickers';
import { Icon, toast } from './ui';

const dayMonth = (day: number, month: number) =>
  new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long' }).format(new Date(2000, month - 1, day));
const monthName = (month: number) => new Intl.DateTimeFormat(LOCALE, { month: 'long' }).format(new Date(2000, month - 1, 1));

/** Liste und Eingabe in den Einstellungen */
export function BirthdaySettings() {
  const [list, setList] = useState<Birthday[]>(readBirthdays);
  const today = now();
  const [name, setName] = useState('');
  const [day, setDay] = useState(today.getDate());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const changed = () => {
    setList(readBirthdays());
    applyFeasts();
  };
  const add = (e: Event) => {
    e.preventDefault();
    const b = addBirthday(name, Math.min(day, daysIn(month)), month);
    if (!b) return;
    setName('');
    changed();
    toast(t('Geburtstag von {0} eingetragen.', [b.name]));
  };
  const remove = (b: Birthday) => {
    const before = readBirthdays();
    removeBirthday(b.id);
    changed();
    toast(t('Geburtstag von {0} entfernt.', [b.name]), {
      label: t('Rückgängig'),
      run: () => {
        writeBirthdays(before);
        changed();
      },
    });
  };
  return (
    <div class="bday-settings">
      <h4>{t('Geburtstage')}</h4>
      <p class="muted small">
        {t(
          'Am Geburtstag trägt Noppi einen Partyhut und hat einen Kuchen dabei. Nur Name und Tag, ohne Jahr. Bleibt auf diesem Gerät und kommt nur in deine Sicherungsdatei, nicht in den Online-Speicher.',
        )}
      </p>
      {list.length > 0 && (
        <ul class="bday-list">
          {list.map((b) => (
            <li key={b.id}>
              <span class="bday-dot" aria-hidden="true" />
              <b>{b.name}</b>
              <span class="muted">{dayMonth(b.day, b.month)}</span>
              <button class="icon-btn" onClick={() => remove(b)} aria-label={t('Geburtstag von {0} entfernen', [b.name])}>
                <Icon name="trash" size={20} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form class="bday-add" onSubmit={add}>
        <label class="field">
          <span>{t('Name oder Spitzname')}</span>
          <input value={name} maxLength={NAME_MAX} autoComplete="off" onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </label>
        <div class="field-row">
          <label class="field">
            <span>{t('Tag')}</span>
            <select value={Math.min(day, daysIn(month))} onChange={(e) => setDay(Number((e.target as HTMLSelectElement).value))}>
              {Array.from({ length: daysIn(month) }, (_, i) => (
                <option value={i + 1}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label class="field grow">
            <span>{t('Monat')}</span>
            <select value={month} onChange={(e) => setMonth(Number((e.target as HTMLSelectElement).value))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option value={i + 1}>{monthName(i + 1)}</option>
              ))}
            </select>
          </label>
        </div>
        <button class="btn btn-secondary btn-small" type="submit" disabled={!name.trim()}>
          <Icon name="plus" size={20} />
          {t('Geburtstag eintragen')}
        </button>
      </form>
    </div>
  );
}

const CANDLE_COLORS = ['#1a62c2', '#f5c000', '#23883f', '#e3263b', '#c84bd6', '#21b5c9'];
const CANDLE_KEY = 'bs-kerzen';

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function readOut(today: string): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(CANDLE_KEY) ?? 'null') as { day?: string; out?: unknown } | null;
    return v?.day === today && Array.isArray(v.out) ? v.out.filter((x): x is number => Number.isInteger(x)) : [];
  } catch {
    return [];
  }
}
function writeOut(today: string, out: number[]) {
  try {
    localStorage.setItem(CANDLE_KEY, JSON.stringify({ day: today, out }));
  } catch {
    /* egal */
  }
}

/** Karte auf der Startseite am Geburtstag (eigener oder der Sammlung) */
export function BirthdayCard() {
  const fs = useFeasts();
  if (!fs.feasts.includes('geburtstag')) return null;
  const d = now();
  const people = birthdaysOn(d);
  const age = collectionAge(d);
  if (!people.length && age === null) return null;
  return <BirthdayCardInner key={dayKey(d)} names={people.map((b) => b.name)} age={age} today={dayKey(d)} />;
}

function BirthdayCardInner({ names, age, today }: { names: string[]; age: number | null; today: string }) {
  const n = names.length ? 3 : Math.min(Math.max(age ?? 1, 1), 6);
  const [out, setOut] = useState<number[]>(() => readOut(today));
  const cake = useRef<HTMLDivElement>(null);
  const allOut = out.length >= n;
  useEffect(() => writeOut(today, out), [out, today]);

  const blow = (i: number) => {
    if (out.includes(i)) return;
    const next = [...out, i];
    setOut(next);
    if (next.length >= n) {
      celebrate(cake.current ?? undefined);
      markEvent('kerzen');
    }
  };
  const list =
    typeof Intl.ListFormat === 'function' ? new Intl.ListFormat(LOCALE, { type: 'conjunction' }).format(names) : names.join(', ');
  const ageLine =
    age === null ? null : age === 1 ? t('Deine Sammlung wird heute 1 Jahr alt!') : t('Deine Sammlung wird heute {0} Jahre alt!', [age]);
  const title = names.length ? t('Alles Gute, {0}!', [list]) : ageLine!;

  return (
    <section class="bday-card" aria-label={title}>
      <div class="bday-head">
        <svg class="bday-gift" viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">
          <path d="M24 14 C17 3 8 6 12 11 C14 13.5 19 14 24 14 Z M24 14 C31 3 40 6 36 11 C34 13.5 29 14 24 14 Z" fill="#e3263b" />
          <rect x="7" y="21" width="34" height="23" rx="3" fill="#1a62c2" />
          <rect x="4" y="14" width="40" height="9" rx="2.5" fill="#3d82e6" />
          <rect x="21" y="14" width="6" height="30" fill="#f5c000" />
          <rect x="7" y="21" width="34" height="3" fill="#000" opacity=".14" />
        </svg>
        <div class="bday-text">
          <b>{title}</b>
          {names.length > 0 && ageLine && <span>{ageLine}</span>}
          <span>
            {allOut
              ? t('Alle Kerzen sind aus – jetzt darfst du dir was wünschen!')
              : t('Noppi hat einen Kuchen aus Steinen gebacken. Tippe auf die Kerzen, um sie auszupusten!')}
          </span>
        </div>
      </div>
      <div class="cake" ref={cake} style={{ '--n': n } as never}>
        <div class="cake-candles">
          {Array.from({ length: n }, (_, i) => {
            const lit = !out.includes(i);
            return (
              <button
                key={i}
                class={'candle' + (lit ? ' lit' : ' out')}
                style={{ '--c': CANDLE_COLORS[i % CANDLE_COLORS.length], '--i': i } as never}
                onClick={() => blow(i)}
                aria-label={lit ? t('Kerze {0} auspusten', [i + 1]) : t('Kerze {0} ist aus', [i + 1])}
                aria-pressed={!lit}
              >
                <span class="flame" aria-hidden="true" />
                <span class="stick" aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <span class="cake-layer cake-top" aria-hidden="true" />
        <span class="cake-layer cake-mid" aria-hidden="true" />
        <span class="cake-layer cake-base" aria-hidden="true" />
        <span class="cake-plate" aria-hidden="true" />
      </div>
      {allOut && (
        <button class="btn btn-ghost btn-small bday-relight" onClick={() => setOut([])}>
          {t('Kerzen wieder anzünden')}
        </button>
      )}
    </section>
  );
}
