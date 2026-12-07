import { useEffect, useState } from 'preact/hooks';
import { openHelp, resetTips } from '../components/Help';
import { MovedBanner } from '../components/MovedBanner';
import { Noppi } from '../components/Noppi';
import { Icon, toast, Toggle, ToyTitle } from '../components/ui';
import { notifyChange, saveSettings, storePromise } from '../lib/db';
import { useData } from '../lib/hooks';
import { formatBytes } from '../lib/util';
import { getSettings } from '../lib/db';
import { cloudAvailable } from '../lib/cloud';
import { APP_VERSION } from '../version';
import { BackupSection } from './BackupSection';
import { CsvSection } from './CsvSection';
import { CloudSection } from './CloudSection';
import { PlusSection } from './PlusSection';
import { BRICKOGNIZE_CONSENT_KEY } from './PhotoPartSearch';

export function SettingsView() {
  const settings = useData(getSettings);
  const store = useData(() => storePromise);
  const [key, setKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [storage, setStorage] = useState<{ usage?: number; quota?: number; persisted?: boolean }>({});

  useEffect(() => {
    if (settings?.rebrickableKey) setKey(settings.rebrickableKey);
  }, [settings?.rebrickableKey]);

  const refreshStorage = async () => {
    try {
      const est = await navigator.storage?.estimate?.();
      const persisted = await navigator.storage?.persisted?.();
      setStorage({ usage: est?.usage, quota: est?.quota, persisted });
    } catch {
      /* nicht verfügbar */
    }
  };
  useEffect(() => {
    refreshStorage();
  }, []);

  const persist = async () => {
    try {
      const ok = await navigator.storage?.persist?.();
      toast(ok ? 'Daten werden dauerhaft gespeichert.' : 'Der Browser hat die dauerhafte Speicherung abgelehnt.');
    } catch {
      toast('Nicht unterstützt.');
    }
    refreshStorage();
  };

  if (!settings) return <div class="loading">Lade …</div>;

  return (
    <div class="view">
      <header class="hero hero-toy">
        <div>
          <ToyTitle text="Einstellungen" />
        </div>
      </header>
      <MovedBanner />

      {__PREVIEW_BUILD__ && (
        <div class="info-box warn section">
          <h3>Vorschau-Version</h3>
          <p>
            Diese Vorschau läuft in einer gesicherten Umgebung: Online-Abfragen (Rebrickable) und Offline-Installation sind gesperrt, und
            gespeicherte Daten können verloren gehen. Zum Ausprobieren der Schritt-Ansicht reicht sie.
          </p>
        </div>
      )}
      {store && !store.persistent && (
        <div class="info-box warn section">
          <p>Der Browser erlaubt hier keine Datenbank. Alles bleibt nur bis zum Schließen erhalten.</p>
        </div>
      )}

      {cloudAvailable && <CloudSection />}
      {cloudAvailable && <PlusSection />}

      <BackupSection />

      <CsvSection />

      <section class="section">
        <h3 class="section-title">Schritt-Ansicht</h3>
        <Toggle
          label="Einheitlicher Hintergrund"
          hint="Farbige Seitenhintergründe (z. B. hellblau bei LEGO) werden weiß dargestellt"
          checked={settings.unifyBackground}
          onChange={(v) => saveSettings({ unifyBackground: v })}
        />
        <Toggle
          label="Infoseiten überspringen"
          hint="Seiten ohne Schrittnummer (Deckblatt, Teilelisten) ausblenden"
          checked={settings.skipInfoPages}
          onChange={(v) => saveSettings({ skipInfoPages: v })}
        />
      </section>

      <section class="section">
        <h3 class="section-title">Set-Daten und Teilelisten für LEGO und Duplo</h3>
        <p class="muted">
          Name, Teilezahl, Jahr, Bild, Teileliste und alternative Modelle kommen von Rebrickable. Dafür brauchst du einen kostenlosen
          API-Schlüssel: Konto auf rebrickable.com anlegen, dann unter Profil → Einstellungen → API einen Schlüssel erzeugen. Mit
          Online-Konto reicht es, ihn auf einem Gerät einzutragen.
        </p>
        <form
          class="field-row"
          onSubmit={async (e) => {
            e.preventDefault();
            await saveSettings({ rebrickableKey: key.trim() || undefined });
            toast(key.trim() ? 'Schlüssel gespeichert' : 'Schlüssel entfernt');
          }}
        >
          <label class="field grow">
            <span>Rebrickable-API-Schlüssel</span>
            <input
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellcheck={false}
              value={key}
              onInput={(e) => setKey((e.target as HTMLInputElement).value)}
            />
          </label>
          <button type="button" class="icon-btn field-btn" onClick={() => setShowKey(!showKey)} aria-label="Schlüssel anzeigen">
            <Icon name={showKey ? 'eyeOff' : 'eye'} />
          </button>
          <button type="submit" class="btn btn-secondary field-btn">
            Speichern
          </button>
        </form>
        <a href="https://rebrickable.com/api/" target="_blank" rel="noopener noreferrer" class="small">
          rebrickable.com/api
        </a>
      </section>

      <section class="section">
        <h3 class="section-title">Hilfe</h3>
        <div class="help-entry">
          <Noppi pose="happy" size={64} />
          <div class="help-entry-text">
            <p>Noppi erklärt dir die App in sieben kurzen Schritten.</p>
            <div class="btn-row">
              <button class="btn btn-primary" onClick={() => openHelp()}>
                Hilfe von Noppi
              </button>
              <button
                class="btn btn-secondary"
                onClick={() => {
                  resetTips();
                  toast('Noppis Tipps erscheinen wieder.');
                }}
              >
                Tipps wieder zeigen
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <h3 class="section-title">Hersteller</h3>
        <a class="source" href="#/hersteller">
          <Icon name="factory" />
          <span>
            <strong>Hersteller verwalten</strong>
            <small class="muted">Woher Set-Daten und Anleitungen kommen, eigene Hersteller ergänzen</small>
          </span>
          <Icon name="next" />
        </a>
      </section>

      <section class="section">
        <h3 class="section-title">Speicher</h3>
        <p>
          {storage.usage != null
            ? `Belegt: ${formatBytes(storage.usage)}${storage.quota ? ` von ca. ${formatBytes(storage.quota)}` : ''}`
            : 'Speicherbelegung unbekannt'}
        </p>
        <p class="muted">
          {storage.persisted
            ? 'Daten sind vor automatischem Löschen durch den Browser geschützt.'
            : 'Android kann Browser-Daten bei Platzmangel löschen. Dauerhafte Speicherung verhindert das.'}
        </p>
        {!storage.persisted && (
          <button class="btn btn-secondary" onClick={persist}>
            <Icon name="shield" /> Dauerhaft speichern
          </button>
        )}
      </section>

      <section class="section">
        <h3 class="section-title">Datenschutz</h3>
        <ul class="plain-list">
          <li>Ohne Online-Konto liegen alle Daten nur auf diesem Gerät.</li>
          <li>
            Mit Online-Konto: Sets, Schritt-Aufteilung, Fortschritt und Fotos liegen zusätzlich in deiner eigenen Supabase-Datenbank
            (Rechenzentrum Frankfurt). Zugriff nur mit Passwort und Authenticator-Code; jede Zeile ist per Sicherheitsregel an dein Konto
            gebunden.
          </li>
          <li>
            PDF-Anleitungen werden nie hochgeladen. Eine Sicherung ist eine Datei auf deinem Gerät – wohin sie danach kommt, entscheidest
            du.
          </li>
          <li>
            „Teileliste aus der Anleitung lesen“ untersucht die Seiten auf dem Gerät. Nur die kleinen Bilder einzelner Teile gehen – nach
            deiner Zustimmung – an den Bilderkennungsdienst Brickognize, nie Seiten oder die PDF.
          </li>
          <li>
            „Teil per Foto suchen“ schickt nur das eine Foto – verkleinert und ohne Ortsdaten – nach deiner Zustimmung an Brickognize.
          </li>
          <li>
            Der Rebrickable-Schlüssel wird nur an rebrickable.com gesendet. Mit Online-Konto wird er wie deine Sets in deiner Datenbank
            abgeglichen, damit er auf allen Geräten da ist.
          </li>
          <li>
            „In der App suchen“ schickt Hersteller, Setnummer und Setname an deine Supabase-Funktion und von dort an den Suchdienst Tavily.
            Übernommene PDFs lädt diese Funktion direkt von der gefundenen Seite.
          </li>
        </ul>
        <BrickognizeConsent />
        <p class="legal-links">
          <a href="#/datenschutz">Datenschutzerklärung</a>
          <a href="#/impressum">Impressum</a>
        </p>
        <p class="muted small">Version {APP_VERSION}</p>
      </section>
    </div>
  );
}

/** Einwilligung für die Bilderkennung zurücknehmen (die App fragt dann vor der nächsten Nutzung erneut) */
function BrickognizeConsent() {
  const consent = useData(async () => !!(await (await storePromise).kv.get(BRICKOGNIZE_CONSENT_KEY))?.value);
  if (!consent) return null;
  const revoke = async () => {
    await (await storePromise).kv.delete(BRICKOGNIZE_CONSENT_KEY);
    notifyChange();
    toast('Zustimmung zurückgenommen. Vor der nächsten Bilderkennung fragt die App wieder.');
  };
  return (
    <button class="btn btn-ghost btn-small" onClick={revoke}>
      Zustimmung für Brickognize zurücknehmen
    </button>
  );
}
