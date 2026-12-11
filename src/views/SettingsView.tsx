import type { ComponentChildren } from 'preact';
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
import { cloudAvailable, useCloud } from '../lib/cloud';
import { lastBackup } from '../lib/backup';
import { FeastSettings } from '../components/Feasts';
import { takeSettingsGoto, type SettingsGroupId } from '../lib/settingsNav';
import { setLook, setMotion, useLook, useMotion, type Look } from '../lib/look';
import { APP_VERSION } from '../version';
import { BackupSection, since } from './BackupSection';
import { CsvSection } from './CsvSection';
import { CloudSection } from './CloudSection';
import { PlusSection } from './PlusSection';
import { BRICKOGNIZE_CONSENT_KEY } from './PhotoPartSearch';

import { EasterEgg } from '../components/Easter';
import { langChoice, setLang, t, type LangChoice } from '../i18n';

const LANG_CHOICES: [LangChoice, string, string | undefined][] = [
  ['auto', t('Automatisch'), undefined],
  ['de', 'Deutsch', 'de'],
  ['en', 'English', 'en'],
];

const LOOK_CHOICES: [Look, string, string][] = [
  ['klar', t('Klar||Design'), t('Ruhig und übersichtlich, wie eine Bauanleitung')],
  ['bunt', t('Bunt||Design'), t('Fröhliche Farben und Noppen, gut für Kinder')],
  ['laden', t('Spielzeugladen'), t('Markise, Regale und Schachteln: am fantasievollsten')],
];

const OPEN_KEY = 'bs-settings-open';

function readOpen(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(OPEN_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Aufklappbare Gruppe: Titel und eine Zeile zum aktuellen Stand, Inhalt erst beim Aufklappen sichtbar */
function Group(props: {
  id: SettingsGroupId;
  icon: string;
  color: string;
  title: string;
  status?: string;
  warn?: boolean;
  open: boolean;
  onToggle: (id: SettingsGroupId, open: boolean) => void;
  children: ComponentChildren;
}) {
  return (
    <details
      class="sgroup"
      id={'gruppe-' + props.id}
      open={props.open}
      style={{ '--g': props.color } as never}
      onToggle={(e) => props.onToggle(props.id, (e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <span class="sgroup-ic" aria-hidden="true">
          <Icon name={props.icon} size={20} />
        </span>
        <span class="sgroup-text">
          <strong>{props.title}</strong>
          {props.status && <small class={props.warn ? 'sgroup-warn' : undefined}>{props.status}</small>}
        </span>
        <span class="sgroup-chev" aria-hidden="true">
          <Icon name="next" size={20} />
        </span>
      </summary>
      <div class="sgroup-body">{props.children}</div>
    </details>
  );
}

export function SettingsView() {
  const settings = useData(getSettings);
  const store = useData(() => storePromise);
  const last = useData(async () => {
    const s = await storePromise;
    const [info, sets] = await Promise.all([lastBackup(s), s.sets.all()]);
    return { info: info ?? null, hasSets: sets.length > 0 };
  });
  const cloud = useCloud();
  const choice = langChoice();
  const look = useLook();
  const motion = useMotion();
  const [storage, setStorage] = useState<{ usage?: number; quota?: number; persisted?: boolean }>({});
  const [goto] = useState(takeSettingsGoto);
  const [open, setOpen] = useState<string[]>(() => {
    const o = readOpen();
    return goto && !o.includes(goto) ? [...o, goto] : o;
  });

  const toggle = (id: SettingsGroupId, isOpen: boolean) => {
    setOpen((o) => {
      if (o.includes(id) === isOpen) return o;
      const next = isOpen ? [...o, id] : o.filter((x) => x !== id);
      try {
        sessionStorage.setItem(OPEN_KEY, JSON.stringify(next));
      } catch {
        /* egal */
      }
      return next;
    });
  };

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

  // Von einem Hinweis (z. B. „Jetzt sichern“) hierher gesprungen: Gruppe zeigen
  useEffect(() => {
    if (!goto || !settings) return;
    const id = setTimeout(() => document.getElementById('gruppe-' + goto)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    return () => clearTimeout(id);
  }, [!!settings]);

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

  const g = (id: SettingsGroupId) => ({ id, open: open.includes(id), onToggle: toggle });

  const cloudStatus =
    cloud.phase === 'bereit'
      ? (cloud.email ? t('Angemeldet als {0}', [cloud.email]) : t('Angemeldet')) + (cloud.plus?.plus ? ' · Plus' : '')
      : cloud.phase === 'abgemeldet'
        ? t('Nicht angemeldet – Sets auf Handy und PC abgleichen')
        : cloud.phase === 'mfa-einrichten' || cloud.phase === 'mfa-pruefen'
          ? t('Anmeldung noch nicht abgeschlossen')
          : t('Verbinde …');

  const unprotected = storage.persisted === false;
  const lastAt = last?.info?.at;
  const backupStatus =
    last === undefined
      ? undefined
      : (lastAt ? t('Letzte Sicherung: {0}', [since(lastAt)]) : t('Noch keine Sicherung')) +
        (unprotected ? ' · ' + t('Speicher nicht geschützt') : '');
  // Warnen erst, wenn es etwas zu verlieren gibt
  const backupWarn = !!last?.hasSets && (!lastAt || Date.now() - lastAt > 30 * 864e5 || unprotected);

  const viewOptions = [settings.unifyBackground && t('Einheitlicher Hintergrund'), settings.skipInfoPages && t('Infoseiten überspringen')]
    .filter(Boolean)
    .join(' · ');

  return (
    <div class="view settings-view">
      <header class="hero hero-toy">
        <div>
          <ToyTitle text={t('Einstellungen')} />
        </div>
        <EasterEgg spot="einstellungen" />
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

      <section class="section lang-section">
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

      <section class="section look-section">
        <h3 class="section-title">{t('Aussehen')}</h3>
        <div class="look-pick" role="radiogroup" aria-label={t('Aussehen')}>
          {LOOK_CHOICES.map(([value, label, hint]) => (
            <button
              key={value}
              role="radio"
              aria-checked={look === value}
              class={'look-opt' + (look === value ? ' on' : '')}
              onClick={() => setLook(value)}
            >
              <span class={'look-thumb look-' + value} aria-hidden="true">
                <i class="lt-a" />
                <i class="lt-b" />
                <i class="lt-c" />
              </span>
              {look === value && (
                <span class="look-check" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
              )}
              <span class="look-name">{label}</span>
              <span class="look-hint">{hint}</span>
            </button>
          ))}
        </div>
        <Toggle
          label={t('Bewegung und Effekte')}
          hint={t('Konfetti beim Fertigbauen, weiche Übergänge, Lichter im Laden. Aus, wenn es ruhiger sein soll.')}
          checked={motion}
          onChange={setMotion}
        />
        <FeastSettings />
      </section>

      <div class="sgroups">
        {cloudAvailable && (
          <Group {...g('konto')} icon="cloud" color="var(--brick-blue)" title={t('Online-Konto||Überschrift')} status={cloudStatus}>
            <CloudSection bare />
            <PlusSection />
          </Group>
        )}

        <Group
          {...g('sicherung')}
          icon="download"
          color="var(--brick-green)"
          title={t('Daten sichern')}
          status={backupStatus}
          warn={backupWarn}
        >
          <BackupSection />
          <CsvSection />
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
        </Group>

        <Group
          {...g('rebrickable')}
          icon="key"
          color="var(--brick-yellow-dark)"
          title={t('Rebrickable-Schlüssel')}
          status={
            settings.rebrickableKey
              ? t('Eingetragen – Set-Daten für LEGO und Duplo')
              : t('Noch nicht eingetragen – nötig für LEGO- und Duplo-Daten')
          }
        >
          <p class="muted">
            {t(
              'Name, Teilezahl, Jahr, Bild, Teileliste und Bauideen kommen von Rebrickable. Dafür brauchst du einen kostenlosen Schlüssel.',
            )}
          </p>
          <a class="btn btn-secondary rb-guide-link" href="#/rebrickable">
            <Icon name="key" size={18} /> {t('So bekommst du den Schlüssel (3 Minuten)')}
          </a>
          <RebrickableKeyForm />
        </Group>

        <Group
          {...g('bauen')}
          icon="steps"
          color="var(--brick-red)"
          title={t('Schritt-Ansicht')}
          status={viewOptions || t('Seiten wie in der Anleitung')}
        >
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
        </Group>

        <Group
          {...g('hilfe')}
          icon="bulb"
          color="var(--brick-orange)"
          title={t('Hilfe')}
          status={t('Kurze Tour mit Noppi, Tipps wieder zeigen')}
        >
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
        </Group>

        <a class="sgroup sgroup-link" href="#/hersteller" style={{ '--g': 'var(--brick-blue)' } as never}>
          <span class="sgroup-ic" aria-hidden="true">
            <Icon name="factory" size={20} />
          </span>
          <span class="sgroup-text">
            <strong>{t('Hersteller||Überschrift')}</strong>
            <small>{t('Woher Set-Daten und Anleitungen kommen, eigene Hersteller ergänzen')}</small>
          </span>
          <span class="sgroup-chev" aria-hidden="true">
            <Icon name="next" size={20} />
          </span>
        </a>

        <Group
          {...g('datenschutz')}
          icon="shield"
          color="var(--brick-green)"
          title={t('Datenschutz und Impressum')}
          status={t('Was die App wohin schickt')}
        >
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
        </Group>
      </div>

      <footer class="settings-foot">
        <p class="legal-links">
          <a href="#/datenschutz">{t('Datenschutzerklärung')}</a>
          <a href="#/impressum">{t('Impressum')}</a>
        </p>
        <p class="muted small">{t('Version {0}', [APP_VERSION])}</p>
      </footer>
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
