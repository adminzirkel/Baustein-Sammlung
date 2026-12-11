// Feste und Jahreszeiten: Auswahl in den Einstellungen und Noppis einmalige Frage auf der Startseite.
import { BirthdaySettings } from './Birthdays';
import { useState } from 'preact/hooks';
import { FEASTS, feastsAsked, markFeastsAsked, setFeastPrefs, useFeastPrefs, useFeasts, type FeastId } from '../lib/feasts';
import { Noppi } from './Noppi';
import { AdventRestore } from './Advent';
import { RamadanRestore } from './Ramadan';
import { Sheet, Toggle } from './ui';
import { t } from '../i18n';

export function feastName(id: FeastId): string {
  switch (id) {
    case 'jahreszeiten':
      return t('Jahreszeiten');
    case 'advent':
      return t('Advent und Weihnachten');
    case 'nikolaus':
      return t('Nikolaus');
    case 'silvester':
      return t('Silvester und Neujahr');
    case 'karneval':
      return t('Karneval und Fasching');
    case 'ostern':
      return t('Ostern');
    case 'halloween':
      return t('Halloween');
    case 'martin':
      return t('St. Martin');
    case 'geburtstag':
      return t('Geburtstage');
    case 'chanukka':
      return t('Chanukka');
    case 'ramadan':
      return t('Ramadan');
    case 'zuckerfest':
      return t('Zuckerfest');
    case 'opferfest':
      return t('Opferfest');
  }
}

function feastHint(id: FeastId): string {
  switch (id) {
    case 'jahreszeiten':
      return t('Blüten, Sonne, Laub und Schnee – passend zur Jahreszeit');
    case 'advent':
      return t('1. bis 26. Dezember, mit Adventskalender');
    case 'nikolaus':
      return t('6. Dezember');
    case 'silvester':
      return t('31. Dezember und 1. Januar');
    case 'karneval':
      return t('Weiberfastnacht bis Faschingsdienstag, dazu der 11.11. ab 11:11 Uhr');
    case 'ostern':
      return t('Palmsonntag bis Ostermontag');
    case 'halloween':
      return t('24. bis 31. Oktober');
    case 'martin':
      return t('11. November');
    case 'geburtstag':
      return t('Jahrestag der Sammlung und eure Geburtstage');
    case 'chanukka':
      return t('acht Tage im Dezember, eine Kerze mehr an jedem Abend');
    case 'ramadan':
      return t('der ganze Fastenmonat, mit Ramadan-Kalender');
    case 'zuckerfest':
      return t('drei Tage zum Ende des Ramadan');
    case 'opferfest':
      return t('vier Tage, gut zwei Monate nach dem Zuckerfest');
  }
}

/** Liste zum Ankreuzen: verbreitete Feste und weitere zum Dazunehmen */
export function FeastPicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const prefs = useFeastPrefs();
  const now = useFeasts();
  const toggle = (id: FeastId, on: boolean) => {
    const chosen = on ? [...new Set([...prefs.chosen, id])] : prefs.chosen.filter((x) => x !== id);
    setFeastPrefs({ on: true, chosen });
  };
  const row = (id: FeastId) => (
    <label class="feast-row" key={id}>
      <input type="checkbox" checked={prefs.chosen.includes(id)} onChange={(e) => toggle(id, (e.target as HTMLInputElement).checked)} />
      <span class="feast-text">
        <span class="feast-name">
          {feastName(id)}
          {(now.feasts.includes(id) || (id === 'jahreszeiten' && now.season)) && <span class="feast-now">{t('gerade')}</span>}
        </span>
        <small>{feastHint(id)}</small>
      </span>
    </label>
  );
  return (
    <Sheet open={open} onClose={onClose} title={t('Welche Feste feiert ihr?')}>
      <p class="muted small feast-intro">
        {t('Zu diesen Festen schmückt sich der Laden, und Noppi verkleidet sich. Alles wird auf diesem Gerät aus dem Datum berechnet.')}
      </p>
      <div class="feast-list">{FEASTS.filter((f) => f.standard).map((f) => row(f.id))}</div>
      <h3 class="feast-group">{t('Weitere Feste')}</h3>
      <div class="feast-list">{FEASTS.filter((f) => !f.standard).map((f) => row(f.id))}</div>
      <p class="muted small">
        {t(
          'Die Termine von Chanukka, Ramadan, Zuckerfest und Opferfest richten sich nach dem Mond; je nach Gemeinde kann es einen Tag Unterschied geben.',
        )}
      </p>
      <button class="btn btn-primary btn-block" onClick={onClose}>
        {t('Fertig')}
      </button>
    </Sheet>
  );
}

/** Schalter und Auswahl unter Einstellungen → Aussehen */
export function FeastSettings() {
  const prefs = useFeastPrefs();
  const [open, setOpen] = useState(false);
  const n = prefs.chosen.length;
  return (
    <>
      <Toggle
        label={t('Feste und Jahreszeiten')}
        hint={t('Der Laden schmückt sich zu Weihnachten, Ostern und anderen Festen. Ohne Bewegung bleibt der Schmuck still stehen.')}
        checked={prefs.on}
        onChange={(on) => setFeastPrefs({ ...prefs, on })}
      />
      {prefs.on && (
        <button class="btn btn-secondary btn-small feast-choose" onClick={() => setOpen(true)}>
          {n === 1 ? t('Welche Feste? (1 ausgewählt)') : t('Welche Feste? ({0} ausgewählt)', [n])}
        </button>
      )}
      {prefs.on && <AdventRestore />}
      {prefs.on && <RamadanRestore />}
      {prefs.on && prefs.chosen.includes('geburtstag') && <BirthdaySettings />}
      <FeastPicker open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Noppi fragt einmal nach dem Update, welche Feste gefeiert werden */
export function FeastAsk() {
  const [asked, setAsked] = useState(feastsAsked);
  const [open, setOpen] = useState(false);
  if (asked && !open) return null;
  const done = () => {
    markFeastsAsked();
    setAsked(true);
  };
  return (
    <>
      {!asked && (
        <div class="noppi-tip feast-ask" role="note">
          <Noppi pose="happy" size={56} bob={false} />
          <div class="bubble">
            <p>{t('Neu: Der Laden schmückt sich zu Festen und Jahreszeiten. Welche Feste feiert ihr?')}</p>
            <div class="btn-row">
              <button class="btn btn-ghost btn-small" onClick={done}>
                {t('Passt so')}
              </button>
              <button
                class="btn btn-primary btn-small"
                onClick={() => {
                  done();
                  setOpen(true);
                }}
              >
                {t('Feste auswählen')}
              </button>
            </div>
          </div>
        </div>
      )}
      <FeastPicker open={open} onClose={() => setOpen(false)} />
    </>
  );
}
