import { useEffect, useState } from 'preact/hooks';
import { openHelp, resetTips } from '../components/Help';
import { MovedBanner } from '../components/MovedBanner';
import { RebrickableKeyForm } from '../components/RebrickableKey';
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

import { langChoice, setLang, t, type LangChoice } from '../i18n';

const LANG_CHOICES: [LangChoice, string, string | undefined][] = [
  ['auto', t('Automatisch'), undefined],
  ['de', 'Deutsch', 'de'],
  ['en', 'English', 'en'],
];

export function SettingsView() {
  const settings = useData(getSettings);
  const store = useData(() => storePromise);
  const choice = langChoice();
  const [storage, setStorage] = useState<{ usage?: number; quota?: number; persisted?: boolean }>({});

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
      toast(ok ? t('Daten werden dauerhaft gespeichert.') : t('Der Browser hat die dauerhafte Speicherung abgelehnt.'));
    } catch {
      toast(t('Nicht unterstützt.'));
    }
    refreshStorage();
  };

  if (!settings) return <div class="loading">{t('Lade …')}</div>;

  return (
    <div class="view">
      <header class="hero hero-toy">
        <div>
          <ToyTitle text={t('Einstellungen')} />
        </div>
      </header>
      <MovedBanner />

      {__PREVIEW_BUILD__ && (
        <div class="info-box warn section">
          <h3>{t('Vorschau-Version')}</h3>
          <p>
            {t(
              'Diese Vorschau läuft in einer gesicherten Umgebung: Online-Abfragen (Rebrickable) und Offline-Installation sind gesperrt, und gespeicherte Daten können verloren gehen. Zum Ausprobieren der Schritt-Ansicht reicht sie.',
            )}
          </p>
        </div>
      )}
      {store && !store.persistent && (
        <div class="info-box warn section">
          <p>{t('Der Browser erlaubt hier keine Datenbank. Alles bleibt nur bis zum Schließen erhalten.')}</p>
        </div>
      )}

      <section class="section">
        <h3 class="section-title" lang="de">
          Sprache · <span lang="en">Language</span>
        </h3>
        <div class="segmented" role="radiogroup" aria-label={t('Sprache')}>
          {LANG_CHOICES.map(([value, label, lang]) => (
            <button
              key={value}
              role="radio"
              aria-checked={choice === value}
              lang={lang}
              class={choice === value ? 'on' : ''}
              onClick={() => choice !== value && setLang(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <p class="muted small">{t('„Automatisch“ richtet sich nach der Sprache deines Geräts. Beim Umschalten lädt die App kurz neu.')}</p>
      </section>

      {cloudAvailable && <CloudSection />}
      {cloudAvailable && <PlusSection />}

      <BackupSection />

      <CsvSection />

      <section class="section">
        <h3 class="section-title">{t('Schritt-Ansicht')}</h3>
        <Toggle
          label={t('Einheitlicher Hintergrund')}
          hint={t('Farbige Seitenhintergründe (z. B. hellblau bei LEGO) werden weiß dargestellt')}
          checked={settings.unifyBackground}
          onChange={(v) => saveSettings({ unifyBackground: v })}
        />
        <Toggle
          label={t('Infoseiten überspringen')}
          hint={t('Seiten ohne Schrittnummer (Deckblatt, Teilelisten) ausblenden')}
          checked={settings.skipInfoPages}
          onChange={(v) => saveSettings({ skipInfoPages: v })}
        />
      </section>

      <section class="section">
        <h3 class="section-title">{t('Set-Daten und Teilelisten für LEGO und Duplo')}</h3>
        <p class="muted">
          {t('Name, Teilezahl, Jahr, Bild, Teileliste und Bauideen kommen von Rebrickable. Dafür brauchst du einen kostenlosen Schlüssel.')}
        </p>
        <a class="btn btn-secondary rb-guide-link" href="#/rebrickable">
          <Icon name="key" size={18} /> {t('So bekommst du den Schlüssel (3 Minuten)')}
        </a>
        <RebrickableKeyForm />
      </section>

      <section class="section">
        <h3 class="section-title">{t('Hilfe')}</h3>
        <div class="help-entry">
          <Noppi pose="happy" size={64} />
          <div class="help-entry-text">
            <p>{t('Noppi erklärt dir die App in sieben kurzen Schritten.')}</p>
            <div class="btn-row">
              <button class="btn btn-primary" onClick={() => openHelp()}>
                {t('Hilfe von Noppi')}
              </button>
              <button
                class="btn btn-secondary"
                onClick={() => {
                  resetTips();
                  toast(t('Noppis Tipps erscheinen wieder.'));
                }}
              >
                {t('Tipps wieder zeigen')}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <h3 class="section-title">{t('Hersteller||Überschrift')}</h3>
        <a class="source" href="#/hersteller">
          <Icon name="factory" />
          <span>
            <strong>{t('Hersteller verwalten')}</strong>
            <small class="muted">{t('Woher Set-Daten und Anleitungen kommen, eigene Hersteller ergänzen')}</small>
          </span>
          <Icon name="next" />
        </a>
      </section>

      <section class="section">
        <h3 class="section-title">{t('Speicher')}</h3>
        <p>
          {storage.usage != null
            ? t('Belegt: {0}{1}', [formatBytes(storage.usage), storage.quota ? t(' von ca. {0}', [formatBytes(storage.quota)]) : ''])
            : t('Speicherbelegung unbekannt')}
        </p>
        <p class="muted">
          {storage.persisted
            ? t('Daten sind vor automatischem Löschen durch den Browser geschützt.')
            : t('Android kann Browser-Daten bei Platzmangel löschen. Dauerhafte Speicherung verhindert das.')}
        </p>
        {!storage.persisted && (
          <button class="btn btn-secondary" onClick={persist}>
            <Icon name="shield" /> {t('Dauerhaft speichern')}
          </button>
        )}
      </section>

      <section class="section">
        <h3 class="section-title">{t('Datenschutz')}</h3>
        <ul class="plain-list">
          <li>{t('Ohne Online-Konto liegen alle Daten nur auf diesem Gerät.')}</li>
          <li>
            {t(
              'Mit Online-Konto: Sets, Schritt-Aufteilung, Fortschritt und Fotos liegen zusätzlich in deiner eigenen Supabase-Datenbank (Rechenzentrum Frankfurt). Zugriff nur mit Passwort und Authenticator-Code; jede Zeile ist per Sicherheitsregel an dein Konto gebunden.',
            )}
          </li>
          <li>
            {t(
              'PDF-Anleitungen werden nie hochgeladen. Eine Sicherung ist eine Datei auf deinem Gerät – wohin sie danach kommt, entscheidest du.',
            )}
          </li>
          <li>
            {t(
              '„Teileliste aus der Anleitung lesen“ untersucht die Seiten auf dem Gerät. Nur die kleinen Bilder einzelner Teile gehen – nach deiner Zustimmung – an den Bilderkennungsdienst Brickognize, nie Seiten oder die PDF.',
            )}
          </li>
          <li>
            {t(
              '„Teil per Foto suchen“ schickt nur das eine Foto – verkleinert und ohne Ortsdaten – nach deiner Zustimmung an Brickognize.',
            )}
          </li>
          <li>
            {t(
              'Der Rebrickable-Schlüssel wird nur an rebrickable.com gesendet. Mit Online-Konto wird er wie deine Sets in deiner Datenbank abgeglichen, damit er auf allen Geräten da ist.',
            )}
          </li>
          <li>
            {t(
              '„In der App suchen“ schickt Hersteller, Setnummer und Setname an deine Supabase-Funktion und von dort an den Suchdienst Tavily. Übernommene PDFs lädt diese Funktion direkt von der gefundenen Seite.',
            )}
          </li>
        </ul>
        <BrickognizeConsent />
        <p class="legal-links">
          <a href="#/datenschutz">{t('Datenschutzerklärung')}</a>
          <a href="#/impressum">{t('Impressum')}</a>
        </p>
        <p class="muted small">{t('Version {0}', [APP_VERSION])}</p>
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
    toast(t('Zustimmung zurückgenommen. Vor der nächsten Bilderkennung fragt die App wieder.'));
  };
  return (
    <button class="btn btn-ghost btn-small" onClick={revoke}>
      {t('Zustimmung für Brickognize zurücknehmen')}
    </button>
  );
}
