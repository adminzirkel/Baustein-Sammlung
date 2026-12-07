// Hilfe mit Noppi: Begrüßung beim ersten Start, kurze Tour durch die App, kleine Tipps an passenden Stellen.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Noppi, type NoppiPose } from './Noppi';
import { Icon } from './ui';

import { t, tx } from '../i18n';

const WELCOME_KEY = 'bs-noppi-welcome';
const TIPS_KEY = 'bs-noppi-tips';

interface Step {
  pose: NoppiPose;
  title: string;
  text: ComponentChildren;
  color: string;
  ill: ComponentChildren;
}

const STEPS: Step[] = [
  {
    pose: 'wave',
    title: t('Hallo, ich bin Noppi!'),
    text: t('Ich zeige dir in ein paar kurzen Schritten, wie Noppi Bricks funktioniert. Du kannst jederzeit abbrechen.'),
    color: 'var(--brick-yellow)',
    ill: (
      <div class="ill-bricks" aria-hidden="true">
        {['var(--brick-red)', 'var(--brick-blue)', 'var(--brick-green)', 'var(--brick-orange)'].map((c) => (
          <span style={{ '--c': c } as never} />
        ))}
      </div>
    ),
  },
  {
    pose: 'point',
    title: t('Ein Set hinzufügen'),
    text: (
      <>
        {tx(
          'Tippe auf {0}. Hersteller wählen, {1} – Name, Teilezahl und Bild suche ich dir dann automatisch. Am Handy geht es noch schneller: {2}.',
          <b>{t('„Neues Set“')}</b>,
          <b>{t('Setnummer eintippen')}</b>,
          <b>{t('Strichcode vom Karton scannen')}</b>,
        )}
      </>
    ),
    color: 'var(--toy-teal)',
    ill: (
      <div class="ill-form" aria-hidden="true">
        <span class="ill-field">
          104000
          <i class="ill-cursor" />
        </span>
        <span class="ill-found">
          <Icon name="check" size={16} /> {t('Burg gefunden')}
        </span>
        <span class="ill-fab">
          <Icon name="plus" size={18} /> {t('Neues Set')}
        </span>
      </div>
    ),
  },
  {
    pose: 'happy',
    title: t('Die Bauanleitung'),
    text: (
      <>
        {tx(
          'Nach dem Speichern suche ich im Netz nach der Anleitung. Bei einem {0}-Treffer tippst du auf {1}. Eine PDF aus dem Browser kannst du auch einfach {2}. Hat die Anleitung mehrere PDFs, füge alle hinzu – ich führe sie als {3}.',
          <b>PDF</b>,
          <b>{t('„Übernehmen“')}</b>,
          <b>{t('an die App teilen')}</b>,
          <b>{t('Teil 1, Teil 2 …')}</b>,
        )}
      </>
    ),
    color: 'var(--brick-green)',
    ill: (
      <div class="ill-hit" aria-hidden="true">
        <span class="tag tag-pdf">PDF</span>
        <span class="ill-line" />
        <span class="ill-line short" />
        <span class="ill-btn">
          <Icon name="download" size={16} /> {t('Übernehmen')}
        </span>
      </div>
    ),
  },
  {
    pose: 'point',
    title: t('Schritt für Schritt bauen'),
    text: (
      <>
        {tx(
          'Ich zerlege die Anleitung in einzelne Schritte. {0} = weiter, {1} = zurück, mit zwei Fingern zoomen. Ich merke mir, wo du aufgehört hast.',
          <b>{t('Rechts tippen')}</b>,
          <b>{t('links tippen')}</b>,
        )}
      </>
    ),
    color: 'var(--brick-blue)',
    ill: (
      <div class="ill-phone" aria-hidden="true">
        <span class="ill-zone left">
          <Icon name="prev" size={20} />
        </span>
        <span class="ill-step">12</span>
        <span class="ill-zone right">
          <Icon name="next" size={20} />
        </span>
      </div>
    ),
  },
  {
    pose: 'think',
    title: t('Deine Steine'),
    text: (
      <>
        {tx(
          'Im Tab {0} liegen alle Teile deiner Sets, sortiert nach Farbe und Art. Bei BlueBrixx & Co. lese ich die Teileliste aus der PDF-Anleitung. Unter {1} findest du andere Modelle aus deinen Teilen.',
          <b>{t('„Steine“')}</b>,
          <b>{t('„Bauideen“')}</b>,
        )}
      </>
    ),
    color: 'var(--brick-orange)',
    ill: (
      <div class="ill-parts" aria-hidden="true">
        {['#c91a09', '#0055bf', '#f2cd37', '#237841', '#a0a5a9', '#05131d', '#fe8a18', '#ffffff'].map((c) => (
          <span style={{ '--c': c } as never} />
        ))}
      </div>
    ),
  },
  {
    pose: 'happy',
    title: t('Auf Handy und PC'),
    text: (
      <>
        {tx(
          'Mit dem {0} (Einstellungen) ist deine Sammlung auf allen Geräten gleich – geschützt mit Passwort und dem Code aus der Authenticator-App.',
          <b>{t('Online-Konto')}</b>,
        )}
      </>
    ),
    color: 'var(--toy-purple)',
    ill: (
      <div class="ill-sync" aria-hidden="true">
        <span class="ill-dev phone" />
        <Icon name="refresh" size={22} />
        <span class="ill-dev pc" />
      </div>
    ),
  },
  {
    pose: 'wave',
    title: t('Viel Spaß beim Bauen!'),
    text: t('Wenn du Hilfe brauchst: Tippe einfach auf mich – oben auf der Startseite oder in den Einstellungen.'),
    color: 'var(--brick-yellow)',
    ill: (
      <div class="ill-bricks stacked" aria-hidden="true">
        {['var(--brick-blue)', 'var(--brick-green)', 'var(--brick-red)'].map((c) => (
          <span style={{ '--c': c } as never} />
        ))}
      </div>
    ),
  },
];

let openFn: ((start: number) => void) | null = null;

/** Hilfe-Tour öffnen (von überall). */
export function openHelp(start = 0) {
  openFn?.(start);
}

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storageSet(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* kein Speicher */
  }
}

/** Beim ersten Start einmal begrüßen (nur auf der Startseite). */
export function useWelcome(path: string) {
  useEffect(() => {
    if (path !== '/' && path !== '') return;
    if (storageGet(WELCOME_KEY)) return;
    const t = setTimeout(() => openHelp(0), 700);
    return () => clearTimeout(t);
  }, [path]);
}

export function HelpHost() {
  const [step, setStep] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  useEffect(() => {
    openFn = (s) => setStep(Math.max(0, Math.min(STEPS.length - 1, s)));
    return () => {
      openFn = null;
    };
  }, []);
  useEffect(() => {
    if (step === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (step === null) return null;

  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  function close() {
    storageSet(WELCOME_KEY, '1');
    setStep(null);
  }
  function next() {
    if (step === null) return;
    if (step >= STEPS.length - 1) close();
    else setStep(step + 1);
  }
  function prev() {
    if (step) setStep(step - 1);
  }

  return (
    <div class="scrim help-scrim" onClick={close}>
      <div
        class="help-card"
        role="dialog"
        aria-modal="true"
        aria-label={t('Hilfe: {0}', [s.title])}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (dx < -50) next();
          if (dx > 50) prev();
        }}
      >
        <button class="icon-btn help-close" onClick={close} aria-label={t('Hilfe schließen')}>
          <Icon name="close" />
        </button>
        <div class="help-stage" style={{ '--hc': s.color } as never}>
          <div class="help-ill">{s.ill}</div>
          <div class="help-noppi">
            <Noppi pose={s.pose} size={step === 0 || last ? 104 : 88} />
          </div>
        </div>
        <div class="help-bubble" key={step}>
          <h2>{s.title}</h2>
          <p>{s.text}</p>
        </div>
        <div class="help-dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span class={i === step ? 'on' : ''} />
          ))}
        </div>
        <div class="help-actions">
          {step === 0 ? (
            <button class="btn btn-ghost" onClick={close}>
              {t('Später')}
            </button>
          ) : (
            <button class="btn btn-ghost" onClick={prev}>
              <Icon name="prev" size={18} /> {t('Zurück')}
            </button>
          )}
          <button class="btn btn-primary" onClick={next}>
            {step === 0 ? t('Zeig mir alles') : last ? t('Los geht’s!') : t('Weiter')} {!last && <Icon name="next" size={18} />}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Kleine Tipps an passenden Stellen ---
function seenTips(): string[] {
  try {
    return JSON.parse(storageGet(TIPS_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** Alle Tipps wieder anzeigen (Einstellungen). */
export function resetTips() {
  storageSet(TIPS_KEY, '[]');
}

/** Ein Tipp von Noppi, der sich wegtippen lässt und danach nicht wiederkommt. */
export function NoppiTip({ id, pose = 'point', children }: { id: string; pose?: NoppiPose; children: ComponentChildren }) {
  const [hidden, setHidden] = useState(() => seenTips().includes(id));
  if (hidden) return null;
  const dismiss = () => {
    storageSet(TIPS_KEY, JSON.stringify([...new Set([...seenTips(), id])]));
    setHidden(true);
  };
  return (
    <div class="noppi-tip" role="note">
      <Noppi pose={pose} size={56} bob={false} />
      <div class="bubble">
        <p>{children}</p>
        <button class="btn btn-ghost btn-small" onClick={dismiss}>
          {t('Verstanden')}
        </button>
      </div>
    </div>
  );
}
