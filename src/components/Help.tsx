// Hilfe mit Noppi: Begrüßung beim ersten Start, kurze Tour durch die App, kleine Tipps an passenden Stellen.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Noppi, type NoppiPose } from './Noppi';
import { Icon } from './ui';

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
    title: 'Hallo, ich bin Noppi!',
    text: 'Ich zeige dir in ein paar kurzen Schritten, wie deine Baustein-Sammlung funktioniert. Du kannst jederzeit abbrechen.',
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
    title: 'Ein Set hinzufügen',
    text: (
      <>
        Tippe auf <b>„Neues Set“</b>. Hersteller wählen, <b>Setnummer eintippen</b> – Name, Teilezahl und Bild suche ich dir dann
        automatisch. Am Handy geht es noch schneller: <b>Strichcode vom Karton scannen</b>.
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
          <Icon name="check" size={16} /> Burg gefunden
        </span>
        <span class="ill-fab">
          <Icon name="plus" size={18} /> Neues Set
        </span>
      </div>
    ),
  },
  {
    pose: 'happy',
    title: 'Die Bauanleitung',
    text: (
      <>
        Nach dem Speichern suche ich im Netz nach der Anleitung. Bei einem <b>PDF</b>-Treffer tippst du auf <b>„Übernehmen“</b>. Eine PDF
        aus dem Browser kannst du auch einfach <b>an die App teilen</b>. Hat die Anleitung mehrere PDFs, füge alle hinzu – ich führe sie als{' '}
        <b>Teil 1, Teil 2 …</b>
      </>
    ),
    color: 'var(--brick-green)',
    ill: (
      <div class="ill-hit" aria-hidden="true">
        <span class="tag tag-pdf">PDF</span>
        <span class="ill-line" />
        <span class="ill-line short" />
        <span class="ill-btn">
          <Icon name="download" size={16} /> Übernehmen
        </span>
      </div>
    ),
  },
  {
    pose: 'point',
    title: 'Schritt für Schritt bauen',
    text: (
      <>
        Ich zerlege die Anleitung in einzelne Schritte. <b>Rechts tippen</b> = weiter, <b>links tippen</b> = zurück, mit zwei Fingern
        zoomen. Ich merke mir, wo du aufgehört hast.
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
    title: 'Deine Steine',
    text: (
      <>
        Im Tab <b>„Steine“</b> liegen alle Teile deiner Sets, sortiert nach Farbe und Art. Bei BlueBrixx &amp; Co. lese ich die Teileliste
        aus der PDF-Anleitung. Unter <b>„Bauideen“</b> findest du andere Modelle aus deinen Teilen.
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
    title: 'Auf Handy und PC',
    text: (
      <>
        Mit dem <b>Online-Konto</b> (Einstellungen) ist deine Sammlung auf allen Geräten gleich – geschützt mit Passwort und dem Code aus
        der Authenticator-App.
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
    title: 'Viel Spaß beim Bauen!',
    text: 'Wenn du Hilfe brauchst: Tippe einfach auf mich – oben auf der Startseite oder in den Einstellungen.',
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
        aria-label={`Hilfe: ${s.title}`}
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
        <button class="icon-btn help-close" onClick={close} aria-label="Hilfe schließen">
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
              Später
            </button>
          ) : (
            <button class="btn btn-ghost" onClick={prev}>
              <Icon name="prev" size={18} /> Zurück
            </button>
          )}
          <button class="btn btn-primary" onClick={next}>
            {step === 0 ? 'Zeig mir alles' : last ? 'Los geht’s!' : 'Weiter'} {!last && <Icon name="next" size={18} />}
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
          Verstanden
        </button>
      </div>
    </div>
  );
}
