import { useEffect, useState } from 'preact/hooks';
import { getSettings, saveSettings } from '../lib/db';
import { useData } from '../lib/hooks';
import { checkKey, extractKey, type KeyCheck } from '../lib/rebrickable';
import { back } from '../lib/router';
import { Noppi } from './Noppi';
import { Icon, toast, TopBar } from './ui';

export const RB_REGISTER = 'https://rebrickable.com/register/';
export const RB_LOGIN = 'https://rebrickable.com/login/';

type Status = { kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; result: KeyCheck; saved: boolean };

const MESSAGES: Record<KeyCheck, string> = {
  ok: 'Der Schlüssel funktioniert und ist gespeichert.',
  ungueltig: 'Rebrickable kennt diesen Schlüssel nicht. Bitte noch einmal kopieren – er hat genau 32 Zeichen.',
  offline: 'Keine Verbindung zu Rebrickable. Der Schlüssel ist gespeichert und wird beim nächsten Abruf benutzt.',
  besetzt: 'Rebrickable ist gerade ausgelastet. Der Schlüssel ist gespeichert; versuch es gleich noch einmal.',
  fehler: 'Rebrickable antwortet gerade nicht richtig. Der Schlüssel ist gespeichert; versuch es später noch einmal.',
};

/** Eingabefeld für den Rebrickable-Schlüssel: einfügen, sofort prüfen, speichern. */
export function RebrickableKeyForm({ onSaved }: { onSaved?: () => void }) {
  const settings = useData(getSettings);
  const saved = settings?.rebrickableKey ?? '';
  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  useEffect(() => {
    if (!editing) setValue(saved);
  }, [saved, editing]);

  const submit = async (raw: string) => {
    const key = extractKey(raw);
    if (!key) {
      setStatus({ kind: 'idle' });
      toast(
        raw.trim()
          ? 'Das sieht nicht wie ein Schlüssel aus: Er besteht aus 32 Buchstaben (a–f) und Zahlen.'
          : 'Bitte zuerst den Schlüssel einfügen.',
      );
      return;
    }
    setValue(key);
    setStatus({ kind: 'busy' });
    const result = await checkKey(key);
    const keep = result !== 'ungueltig';
    if (keep) {
      await saveSettings({ rebrickableKey: key });
      setEditing(false);
      onSaved?.();
    }
    setStatus({ kind: 'done', result, saved: keep });
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setEditing(true);
      setValue(text.trim());
      await submit(text);
    } catch {
      toast('Einfügen ist hier nicht erlaubt. Bitte lange ins Feld tippen und „Einfügen“ wählen.');
      document.getElementById('rb-key')?.focus();
    }
  };

  const remove = async () => {
    await saveSettings({ rebrickableKey: undefined });
    setValue('');
    setStatus({ kind: 'idle' });
    toast('Schlüssel entfernt');
  };

  const busy = status.kind === 'busy';
  return (
    <div class="rb-form">
      {saved && !editing && status.kind !== 'done' && (
        <p class="rb-status ok">
          <Icon name="check" size={18} /> Schlüssel ist eingetragen.
        </p>
      )}
      <form
        class="field-row"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(value);
        }}
      >
        <label class="field grow">
          <span>Rebrickable-Schlüssel</span>
          <input
            id="rb-key"
            type={show ? 'text' : 'password'}
            autoComplete="off"
            spellcheck={false}
            placeholder="32 Zeichen, z. B. 3f9a…"
            value={value}
            onInput={(e) => {
              const v = (e.target as HTMLInputElement).value;
              setEditing(true);
              setValue(v);
              setStatus({ kind: 'idle' });
              // Eingefügter Schlüssel: gleich prüfen
              const k = extractKey(v);
              if (k && k !== saved && (e as InputEvent).inputType === 'insertFromPaste') void submit(v);
            }}
          />
        </label>
        <button type="button" class="icon-btn field-btn" onClick={() => setShow(!show)} aria-label="Schlüssel anzeigen">
          <Icon name={show ? 'eyeOff' : 'eye'} />
        </button>
      </form>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" onClick={paste} disabled={busy}>
          <Icon name="paste" size={18} /> Einfügen
        </button>
        <button type="button" class="btn btn-secondary" onClick={() => submit(value)} disabled={busy || !value.trim()}>
          {busy ? <span class="mini-spin" aria-hidden="true" /> : <Icon name="check" size={18} />} Prüfen und speichern
        </button>
        {saved && (
          <button type="button" class="btn btn-ghost" onClick={remove} disabled={busy}>
            Entfernen
          </button>
        )}
      </div>
      {status.kind === 'done' && (
        <p class={'rb-status ' + (status.result === 'ok' ? 'ok' : status.saved ? 'warn' : 'bad')} aria-live="polite">
          <Icon name={status.result === 'ok' ? 'check' : 'alert'} size={18} /> {MESSAGES[status.result]}
        </p>
      )}
    </div>
  );
}

/** Die vier Schritte bis zum Schlüssel, leicht verständlich */
export function RebrickableSteps() {
  return (
    <ol class="rb-steps">
      <li>
        <strong>Kostenloses Konto anlegen</strong>
        <p>Benutzername, E-Mail-Adresse und Passwort wählen. Schickt Rebrickable dir eine E-Mail, den Link darin antippen.</p>
        <div class="btn-row">
          <a class="btn btn-secondary" href={RB_REGISTER} target="_blank" rel="noopener noreferrer">
            <Icon name="external" size={18} /> Bei Rebrickable registrieren
          </a>
          <a class="btn btn-ghost" href={RB_LOGIN} target="_blank" rel="noopener noreferrer">
            Schon ein Konto? Anmelden
          </a>
        </div>
      </li>
      <li>
        <strong>Einstellungen öffnen</strong>
        <p>
          Angemeldet oben rechts auf deinen Benutzernamen tippen (am Handy zuerst auf das Menü <b>☰</b>) und <b>Settings</b> wählen.
        </p>
      </li>
      <li>
        <strong>Schlüssel erzeugen</strong>
        <p>
          Den Reiter <b>API</b> öffnen und <b>Generate new API Key</b> antippen. Es erscheint eine lange Zeichenfolge mit 32 Zeichen – das
          ist dein Schlüssel.
        </p>
      </li>
      <li>
        <strong>Kopieren und hier einfügen</strong>
        <p>
          Den Schlüssel lange antippen und <b>Kopieren</b> wählen. Zurück in Noppi Bricks auf <b>Einfügen</b> tippen – die App prüft ihn
          sofort.
        </p>
      </li>
    </ol>
  );
}

/** Eigene Seite: Schritt für Schritt zum Rebrickable-Schlüssel */
export function RebrickableGuide() {
  const [done, setDone] = useState(false);
  return (
    <div class="view">
      <TopBar title="Rebrickable-Schlüssel" onBack={() => back('/einstellungen')} />
      <section class="section rb-guide">
        <div class="rb-intro">
          <Noppi pose={done ? 'happy' : 'wave'} size={72} />
          <div>
            <h2>In drei Minuten zum Schlüssel</h2>
            <p>
              Rebrickable ist eine kostenlose Datenbank für LEGO-Sets. Damit Noppi Bricks dort Name, Bild, Teileliste und Bauideen abrufen
              darf, brauchst du einen eigenen Schlüssel – eine lange Kombination aus Buchstaben und Zahlen. Er kostet nichts, ist kein Abo,
              und du brauchst ihn nur einmal.
            </p>
          </div>
        </div>
        <RebrickableSteps />
        <RebrickableKeyForm onSaved={() => setDone(true)} />
        {done && (
          <button class="btn btn-primary" onClick={() => back('/einstellungen')}>
            Fertig – zurück
          </button>
        )}
        <p class="muted small">
          Tipp: Rebrickable ist auf Englisch. In Chrome kannst du die Seite übersetzen lassen (Menü <b>⋮</b> → <b>Übersetzen</b>).
        </p>
        <p class="muted small">
          Der Schlüssel wird nur an rebrickable.com gesendet und nicht in Sicherungen gespeichert. Mit Online-Konto reicht es, ihn auf einem
          Gerät einzutragen.
        </p>
      </section>
    </div>
  );
}
