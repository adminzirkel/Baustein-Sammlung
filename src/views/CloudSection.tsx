import { useState } from 'preact/hooks';
import { confirmDialog, Icon, toast } from '../components/ui';
import {
  deleteAccount,
  runSync,
  sendPasswordReset,
  setNewPassword,
  signIn,
  signOut,
  signUp,
  startTotpSetup,
  useCloud,
  verifyTotp,
  type TotpSetup,
} from '../lib/cloud';

const MIN_PASSWORD = 12;

function useBusy() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

function CodeInput({ value, onInput }: { value: string; onInput: (v: string) => void }) {
  return (
    <label class="field">
      <span>6-stelliger Code aus der Authenticator-App</span>
      <input
        class="code-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        placeholder="123 456"
        value={value}
        onInput={(e) => onInput((e.target as HTMLInputElement).value.replace(/[^0-9 ]/g, ''))}
      />
    </label>
  );
}

function SignInForm() {
  const [mode, setMode] = useState<'anmelden' | 'registrieren' | 'vergessen'>('anmelden');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, run, setError } = useBusy();

  const submit = (e: Event) => {
    e.preventDefault();
    const mail = email.trim();
    if (mode === 'vergessen') {
      run(async () => {
        await sendPasswordReset(mail);
        setDone(`Falls ein Konto existiert, ist eine E-Mail an ${mail} unterwegs. Öffne den Link darin auf diesem Gerät.`);
      });
      return;
    }
    if (mode === 'registrieren') {
      if (password.length < MIN_PASSWORD) return setError(`Das Passwort braucht mindestens ${MIN_PASSWORD} Zeichen.`);
      if (password !== password2) return setError('Die beiden Passwörter stimmen nicht überein.');
      run(async () => {
        const r = await signUp(mail, password);
        if (r === 'bestaetigen') {
          setDone(
            `Fast geschafft: Wir haben eine E-Mail an ${mail} geschickt. Öffne den Bestätigungslink darin (am besten auf diesem Handy) und melde dich danach hier an.`,
          );
          setMode('anmelden');
          setPassword2('');
        }
      });
      return;
    }
    run(() => signIn(mail, password));
  };

  return (
    <form onSubmit={submit} class="cloud-form">
      <div class="segmented" role="group" aria-label="Konto">
        <button type="button" class={mode !== 'registrieren' ? 'on' : ''} onClick={() => (setMode('anmelden'), setError(null))}>
          Anmelden
        </button>
        <button type="button" class={mode === 'registrieren' ? 'on' : ''} onClick={() => (setMode('registrieren'), setError(null))}>
          Konto erstellen
        </button>
      </div>
      {mode === 'registrieren' && (
        <p class="muted small">
          Nimm die E-Mail-Adresse deines Supabase-Kontos: Nur an diese Adresse darf Supabase ohne eigenen Mailserver
          Bestätigungs-E-Mails senden.
        </p>
      )}
      <label class="field">
        <span>E-Mail</span>
        <input
          type="email"
          autoComplete="username"
          required
          value={email}
          onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
        />
      </label>
      {mode !== 'vergessen' && (
        <label class="field">
          <span>Passwort{mode === 'registrieren' ? ` (mind. ${MIN_PASSWORD} Zeichen)` : ''}</span>
          <input
            type="password"
            autoComplete={mode === 'registrieren' ? 'new-password' : 'current-password'}
            required
            minLength={mode === 'registrieren' ? MIN_PASSWORD : undefined}
            value={password}
            onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
          />
        </label>
      )}
      {mode === 'registrieren' && (
        <label class="field">
          <span>Passwort wiederholen</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            value={password2}
            onInput={(e) => setPassword2((e.target as HTMLInputElement).value)}
          />
        </label>
      )}
      {error && <p class="form-error">{error}</p>}
      {done && <div class="info-box">{done}</div>}
      <div class="btn-row">
        <button type="submit" class="btn btn-primary" disabled={busy}>
          {busy ? 'Bitte warten …' : mode === 'registrieren' ? 'Konto erstellen' : mode === 'vergessen' ? 'Link senden' : 'Anmelden'}
        </button>
        {mode === 'anmelden' && (
          <button type="button" class="btn btn-ghost" onClick={() => (setMode('vergessen'), setError(null), setDone(null))}>
            Passwort vergessen?
          </button>
        )}
        {mode === 'vergessen' && (
          <button type="button" class="btn btn-ghost" onClick={() => setMode('anmelden')}>
            Zurück
          </button>
        )}
      </div>
    </form>
  );
}

function TotpEnroll() {
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [code, setCode] = useState('');
  const [showQr, setShowQr] = useState(false);
  const { busy, error, run } = useBusy();

  if (!setup) {
    return (
      <div class="cloud-form">
        <p>
          Zum Schutz deiner Daten brauchst du zusätzlich zum Passwort einen Code aus einer Authenticator-App (z. B. Google
          Authenticator, Microsoft Authenticator oder Aegis). Ohne diesen Code kommt niemand an deine Online-Daten, auch
          nicht mit deinem Passwort.
        </p>
        {error && <p class="form-error">{error}</p>}
        <div class="btn-row">
          <button class="btn btn-primary" disabled={busy} onClick={() => run(async () => setSetup(await startTotpSetup()))}>
            <Icon name="shield" /> Authenticator einrichten
          </button>
          <button class="btn btn-ghost" onClick={() => signOut()}>
            Abmelden
          </button>
        </div>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(setup.secret);
      toast('Schlüssel kopiert');
    } catch {
      toast('Kopieren nicht möglich – bitte abtippen.');
    }
  };

  return (
    <form
      class="cloud-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => verifyTotp(code, setup.factorId));
      }}
    >
      <ol class="steps-list">
        <li>
          <strong>Auf diesem Handy:</strong> Tippe auf den Knopf. Die Authenticator-App öffnet sich und legt den Eintrag an.
          <div class="btn-row">
            <a class="btn btn-secondary" href={setup.uri}>
              <Icon name="key" /> In Authenticator-App öffnen
            </a>
          </div>
          <span class="muted small">
            Klappt das nicht: In der App „Schlüssel eingeben“ wählen und diesen Schlüssel einfügen (zeitbasiert):
          </span>
          <div class="secret-row">
            <code class="secret">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
            <button type="button" class="icon-btn" onClick={copy} aria-label="Schlüssel kopieren">
              <Icon name="copy" />
            </button>
          </div>
          <button type="button" class="btn btn-ghost small" onClick={() => setShowQr(!showQr)}>
            {showQr ? 'QR-Code ausblenden' : 'QR-Code zeigen (für ein anderes Gerät)'}
          </button>
          {showQr && <img class="qr" src={setup.qr} alt="QR-Code für die Authenticator-App" />}
        </li>
        <li>
          Gib den 6-stelligen Code ein, den die App jetzt für „Noppi Bricks“ (früher „Baustein-Sammlung“) anzeigt.
          <CodeInput value={code} onInput={setCode} />
        </li>
      </ol>
      {error && <p class="form-error">{error}</p>}
      <div class="btn-row">
        <button type="submit" class="btn btn-primary" disabled={busy || code.replace(/\s/g, '').length !== 6}>
          {busy ? 'Prüfe …' : 'Bestätigen'}
        </button>
        <button type="button" class="btn btn-ghost" onClick={() => setSetup(null)}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

function TotpVerify() {
  const [code, setCode] = useState('');
  const { busy, error, run } = useBusy();
  return (
    <form
      class="cloud-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => verifyTotp(code));
      }}
    >
      <CodeInput value={code} onInput={setCode} />
      {error && <p class="form-error">{error}</p>}
      <div class="btn-row">
        <button type="submit" class="btn btn-primary" disabled={busy || code.replace(/\s/g, '').length !== 6}>
          {busy ? 'Prüfe …' : 'Bestätigen'}
        </button>
        <button type="button" class="btn btn-ghost" onClick={() => signOut()}>
          Abmelden
        </button>
      </div>
    </form>
  );
}

function NewPassword() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const { busy, error, run, setError } = useBusy();
  return (
    <form
      class="cloud-form info-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (pw.length < MIN_PASSWORD) return setError(`Mindestens ${MIN_PASSWORD} Zeichen.`);
        if (pw !== pw2) return setError('Die beiden Passwörter stimmen nicht überein.');
        run(async () => {
          await setNewPassword(pw);
          toast('Neues Passwort gespeichert');
        });
      }}
    >
      <h3>Neues Passwort festlegen</h3>
      <label class="field">
        <span>Neues Passwort (mind. {MIN_PASSWORD} Zeichen)</span>
        <input type="password" autoComplete="new-password" value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} />
      </label>
      <label class="field">
        <span>Wiederholen</span>
        <input type="password" autoComplete="new-password" value={pw2} onInput={(e) => setPw2((e.target as HTMLInputElement).value)} />
      </label>
      {error && <p class="form-error">{error}</p>}
      <button type="submit" class="btn btn-primary" disabled={busy}>
        Speichern
      </button>
    </form>
  );
}

function timeAgo(t?: number) {
  if (!t) return 'noch nie';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.round(s / 60)} Min.`;
  return new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
}

export function CloudSection() {
  const c = useCloud();

  return (
    <section class="section">
      <h3 class="section-title">Online-Konto (Handy und PC)</h3>
      {c.phase === 'aus' && <p class="muted">In dieser Vorschau nicht verfügbar.</p>}
      {c.phase === 'laden' && <p class="muted">Verbinde …</p>}
      {c.notice && <div class="info-box">{c.notice}</div>}

      {c.phase === 'abgemeldet' && (
        <>
          <p class="muted">
            Mit einem Konto werden Sets, Schritt-Aufteilung, Baufortschritt und Fotos zwischen deinen Geräten abgeglichen.
            Die PDFs bleiben auf dem jeweiligen Gerät. Gespeichert wird in Frankfurt; Zugriff nur mit Passwort und Code aus
            der Authenticator-App.
          </p>
          {c.error && <p class="form-error">{c.error}</p>}
          <SignInForm />
        </>
      )}

      {c.phase === 'mfa-einrichten' && (
        <>
          <p>
            Angemeldet als <strong>{c.email}</strong>. Letzter Schritt:
          </p>
          <TotpEnroll />
        </>
      )}

      {c.phase === 'mfa-pruefen' && (
        <>
          <p>
            Angemeldet als <strong>{c.email}</strong>. Bitte bestätige mit dem Code aus deiner Authenticator-App.
          </p>
          <TotpVerify />
        </>
      )}

      {c.phase === 'bereit' && (
        <>
          {c.recovery && <NewPassword />}
          <div class="cloud-status">
            <Icon name="cloud" />
            <div>
              <strong>{c.email}</strong>
              <small class="muted">
                {c.syncing
                  ? 'Gleiche ab …'
                  : `Zuletzt abgeglichen: ${timeAgo(c.lastSync)}${c.pending ? ` · ${c.pending} Änderung(en) warten` : ''}`}
              </small>
            </div>
          </div>
          {c.error && <p class="form-error">{c.error}</p>}
          {c.plus && !c.plus.plus && (
            <p class="info-box small">
              Ohne Plus lädt die App deine Daten nur herunter. Eigene Änderungen warten auf diesem Gerät, bis Plus aktiv ist (siehe unten).
            </p>
          )}
          <div class="btn-row">
            <button class="btn btn-secondary" disabled={c.syncing} onClick={() => runSync()}>
              <Icon name="refresh" /> Jetzt abgleichen
            </button>
            <button class="btn btn-ghost" onClick={() => signOut()}>
              <Icon name="logout" /> Abmelden
            </button>
          </div>
          <p class="muted small">Abmelden betrifft nur dieses Gerät. Deine Daten bleiben hier und online erhalten.</p>
          <DeleteAccount />
        </>
      )}
    </section>
  );
}

/** Konto mit allen online gespeicherten Daten löschen (verlangt auch Google Play) */
function DeleteAccount() {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    const ok = await confirmDialog({
      title: 'Konto löschen?',
      text: 'Dein Online-Konto wird mit allen online gespeicherten Sets, Fotos und Einstellungen gelöscht. Die Daten auf diesem und deinen anderen Geräten bleiben erhalten, werden aber nicht mehr abgeglichen. Das lässt sich nicht rückgängig machen.',
      confirm: 'Endgültig löschen',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteAccount();
      toast('Konto gelöscht. Deine Daten auf diesem Gerät sind noch da.');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button class="btn btn-ghost btn-small btn-danger-ghost" disabled={busy} onClick={run}>
      {busy ? 'Lösche …' : 'Konto löschen'}
    </button>
  );
}
