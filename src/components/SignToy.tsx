// Etwas zum Antippen oben auf dem Ladenschild, je nach Jahreszeit und Fest:
// im Sommer Noppis Eiswagen (Eis zusammenstellen), im Herbst ein Laubhaufen (zusammenfegen und hineinspringen),
// am Nikolaustag ein Stiefel (darin steckt ein Sticker). Eiswagen und Laub gibt es im Spielzeugladen und in „Bunt“,
// den Stiefel in allen Designs.
import { render, type ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useFeasts } from '../lib/feasts';
import { useLook } from '../lib/look';
import { celebrate } from '../lib/celebrate';
import { countEvent, markEvent, readEarned } from '../lib/stickers';
import { replay } from './Motion';
import { Sheet, toast } from './ui';
import { t } from '../i18n';

export function SignToy() {
  const fs = useFeasts();
  const look = useLook();
  if (fs.feasts.includes('nikolaus')) return <NikolausBoot />;
  if (look === 'klar') return null;
  if (fs.season === 'sommer') return <IceCart />;
  if (fs.season === 'herbst') return <LeafPile />;
  return null;
}

/** Hängt den Inhalt direkt an die Seite: Das Schild bewegt sich (transform), darin würde ein Blatt am Schild kleben. */
function Portal({ children }: { children: ComponentChildren }) {
  const host = useMemo(() => document.createElement('div'), []);
  useEffect(() => {
    document.body.appendChild(host);
    return () => {
      render(null, host);
      host.remove();
    };
  }, [host]);
  useEffect(() => {
    render(<>{children}</>, host);
  });
  return null;
}

// --- Sommer: Noppis Eisdiele ---

const FLAVOURS = [
  { id: 'erdbeere', c: '#f48fb1', name: () => t('Erdbeere') },
  { id: 'vanille', c: '#fff0b8', name: () => t('Vanille') },
  { id: 'schoko', c: '#7b4a2a', name: () => t('Schoko') },
  { id: 'zitrone', c: '#ffe24d', name: () => t('Zitrone') },
  { id: 'minze', c: '#8fe0bd', name: () => t('Minze') },
  { id: 'blaubeere', c: '#7d8fe8', name: () => t('Blaubeere') },
];
const MAX_SCOOPS = 3;

/** „Erdbeere, Schoko und Minze“ */
function listNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? '') : names.slice(0, -1).join(', ') + ' ' + t('und') + ' ' + names[names.length - 1];
}

function IceCart() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button class="sign-toy toy-eis" onClick={() => setOpen(true)} aria-label={t('Noppis Eiswagen: Eis bestellen')}>
        <svg viewBox="0 0 64 56" aria-hidden="true">
          <path d="M32 6 V34" stroke="#8a6a4a" stroke-width="2.4" />
          <path d="M5 22 Q32 -2 59 22 Z" fill="#e3263b" stroke="#9e1324" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M18 22 Q23 8 32 4 Q27 12 25.5 22 Z M38.5 22 Q37 12 32 4 Q41 8 46 22 Z" fill="#fff" />
          <path
            d="M5 22 q4.5 5 9 0 q4.5 5 9 0 q4.5 5 9 0 q4.5 5 9 0 q4.5 5 9 0 q4.5 5 9 0"
            fill="#fff"
            stroke="#9e1324"
            stroke-width="1.2"
          />
          <rect x="29" y="1" width="6" height="4" rx="1" fill="#f5c000" />
          <rect x="9" y="31" width="44" height="17" rx="3" fill="#8fd3f4" stroke="#2c6e8f" stroke-width="1.6" />
          <path d="M9 37 H53" stroke="#fff" stroke-width="2" opacity=".7" />
          <path d="M27 41 L31 48 L35 41 Z" fill="#e8b46a" stroke="#a87443" stroke-width="1" />
          <circle cx="31" cy="38.5" r="4.2" fill="#f48fb1" stroke="#c75b84" stroke-width="1" />
          <path d="M53 35 H59 V31" fill="none" stroke="#2c6e8f" stroke-width="2" stroke-linecap="round" />
          <circle cx="18" cy="50" r="5" fill="#3b3f4a" />
          <circle cx="44" cy="50" r="5" fill="#3b3f4a" />
          <circle cx="18" cy="50" r="1.8" fill="#d9dee6" />
          <circle cx="44" cy="50" r="1.8" fill="#d9dee6" />
        </svg>
      </button>
      {open && (
        <Portal>
          <IceSheet onClose={() => setOpen(false)} />
        </Portal>
      )}
    </>
  );
}

/** Eistüte mit bis zu drei Kugeln; die oberste trägt eine Noppe */
function Cone({ scoops }: { scoops: string[] }) {
  return (
    <svg class="ice-cone" viewBox="0 0 80 124" aria-hidden="true">
      <path d="M20 66 H60 L40 120 Z" fill="#e8b46a" stroke="#a87443" stroke-width="2" stroke-linejoin="round" />
      <path d="M26 74 L48 96 M34 70 L53 88 M24 84 L44 106 M54 74 L32 96 M46 70 L27 88 M56 84 L36 106" stroke="#c48a45" stroke-width="1.4" />
      {scoops.map((id, i) => {
        const f = FLAVOURS.find((x) => x.id === id) ?? FLAVOURS[0];
        const cy = 58 - i * 22;
        return (
          <g key={i} class="ice-scoop">
            <circle cx="40" cy={cy} r="19" fill={f.c} stroke="rgb(0 0 0 / .22)" stroke-width="1.5" />
            <path d={`M22 ${cy + 4} q4 9 8 2 q4 8 9 1 q5 8 9 0 q4 7 9 -2`} fill={f.c} stroke="rgb(0 0 0 / .12)" stroke-width="1" />
            <ellipse cx="33" cy={cy - 7} rx="6" ry="3.6" fill="#fff" opacity=".4" />
          </g>
        );
      })}
      {scoops.length > 0 && (
        <g>
          <rect x="33" y={58 - (scoops.length - 1) * 22 - 25} width="14" height="7" fill="rgb(0 0 0 / .18)" />
          <ellipse
            cx="40"
            cy={58 - (scoops.length - 1) * 22 - 25}
            rx="7"
            ry="2.8"
            fill={(FLAVOURS.find((x) => x.id === scoops[scoops.length - 1]) ?? FLAVOURS[0]).c}
            stroke="rgb(0 0 0 / .2)"
          />
        </g>
      )}
    </svg>
  );
}

function IceSheet({ onClose }: { onClose: () => void }) {
  const [scoops, setScoops] = useState<string[]>([]);
  const full = scoops.length >= MAX_SCOOPS;
  return (
    <Sheet open onClose={onClose} title={t('Noppis Eisdiele')}>
      <div class="sheet-body ice-sheet">
        <p class="ice-hint">
          {full ? t('Die Tüte ist voll!') : scoops.length ? t('Noch eine Kugel?') : t('Such dir bis zu drei Kugeln aus.')}
        </p>
        <div class="ice-row">
          <Cone scoops={scoops} />
          <div class="ice-flavours">
            {FLAVOURS.map((f) => (
              <button key={f.id} class="ice-flavour" disabled={full} onClick={() => setScoops([...scoops, f.id])}>
                <i style={{ background: f.c }} aria-hidden="true" />
                {f.name()}
              </button>
            ))}
          </div>
        </div>
        <div class="ice-actions">
          <button class="btn btn-ghost" disabled={!scoops.length} onClick={() => setScoops([])}>
            {t('Neu anfangen')}
          </button>
          <button
            class="btn btn-primary"
            disabled={!scoops.length}
            onClick={(e) => {
              const names = scoops.map((id) => (FLAVOURS.find((x) => x.id === id) ?? FLAVOURS[0]).name());
              celebrate(e.currentTarget, 'suesses');
              countEvent('eis');
              toast(t('Ein Eis mit {0}. Lass es dir schmecken!', [listNames(names)]));
              onClose();
            }}
          >
            {t('Bitte schön!')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

// --- Herbst: Laub zusammenfegen und hineinspringen ---

const LEAF_DOTS: [number, number, number, string][] = [
  [14, 42, -20, '#d9622b'],
  [24, 36, 30, '#e8a23a'],
  [34, 40, -50, '#b8402a'],
  [44, 42, 15, '#f2c14e'],
  [19, 32, 70, '#c7782e'],
  [30, 28, -10, '#d9622b'],
  [40, 32, 45, '#8f5a2a'],
  [26, 22, 20, '#f2c14e'],
  [36, 22, -35, '#b8402a'],
  [31, 16, 60, '#e8a23a'],
];

function LeafPile() {
  const [size, setSize] = useState(0);
  return (
    <button
      class={'sign-toy toy-laub size-' + size}
      aria-label={size < 2 ? t('Laub zusammenfegen') : t('In den Laubhaufen springen')}
      onClick={(e) => {
        const el = e.currentTarget;
        if (size < 2) {
          setSize(size + 1);
          replay(el, 'toy-wiggle');
          toast(size === 0 ? t('Fleißig gefegt! Der Haufen wird größer.') : t('Noch einmal antippen – und hinein in den Laubhaufen!'));
        } else {
          setSize(0);
          celebrate(el, 'laub');
          countEvent('laub');
          toast(t('Hui! Mitten hinein in den Laubhaufen!'));
        }
      }}
    >
      <svg viewBox="0 0 64 52" aria-hidden="true">
        <path d="M54 4 L44 40" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round" />
        <path d="M39 38 L51 41 L49 50 L35 47 Z" fill="#e0b060" stroke="#a87443" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M38 44 L50 47 M40 41 L37 48 M44 42 L41 49 M48 43 L45 50" stroke="#a87443" stroke-width="1" />
        <g class="toy-laub-pile">
          <ellipse cx="29" cy="46" rx="24" ry="5" fill="#8f5a2a" opacity=".35" />
          {LEAF_DOTS.map(([x, y, r, c], i) => (
            <path
              key={i}
              d={`M${x - 7} ${y} Q${x} ${y - 6} ${x + 7} ${y} Q${x} ${y + 6} ${x - 7} ${y} Z`}
              fill={c}
              stroke="rgb(0 0 0 / .2)"
              stroke-width=".8"
              transform={`rotate(${r} ${x} ${y})`}
            />
          ))}
        </g>
      </svg>
    </button>
  );
}

// --- Nikolaus: ein Stiefel vor dem Laden ---

function NikolausBoot() {
  return (
    <button
      class="sign-toy toy-stiefel"
      aria-label={t('Nikolausstiefel antippen')}
      onClick={(e) => {
        const had = !!readEarned()?.['tag-nikolaus'];
        replay(e.currentTarget, 'toy-wiggle');
        celebrate(e.currentTarget, 'suesses');
        markEvent('stiefel');
        // beim ersten Mal meldet sich der neue Sticker selbst
        if (had) toast(t('Im Stiefel stecken Nüsse, eine Mandarine und ein Schoko-Stein.'));
      }}
    >
      <svg viewBox="0 0 56 56" aria-hidden="true">
        <BootArt />
      </svg>
    </button>
  );
}

/** Nikolausstiefel mit Mandarine und Schoko-Stein, gezeichnet in 56 x 56 (auch vor der Ladentür) */
export function BootArt() {
  return (
    <>
      <circle cx="17" cy="11" r="6.5" fill="#ff9f1c" stroke="#c46a00" stroke-width="1.2" />
      <path d="M17 4.6 q3 -3 6 -1" fill="none" stroke="#2f7a3f" stroke-width="1.6" stroke-linecap="round" />
      <rect x="23" y="4" width="13" height="9" rx="1.5" fill="#7b4a2a" stroke="#4e2c17" stroke-width="1" />
      <rect x="24.5" y="1.6" width="4" height="3" rx="1" fill="#8f5a35" />
      <rect x="30.5" y="1.6" width="4" height="3" rx="1" fill="#8f5a35" />
      <path d="M14 15 H35 V35 L48 37.5 Q55 39 55 46 V50 H14 Z" fill="#d81e34" stroke="#9e1324" stroke-width="1.8" stroke-linejoin="round" />
      <path d="M18 20 V44" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".22" />
      <rect x="11" y="11" width="27" height="9" rx="4.5" fill="#fff" stroke="#d9dee6" stroke-width="1.4" />
      <rect x="13" y="49" width="43" height="5" rx="2" fill="#5a3324" />
      <circle cx="45" cy="44" r="2" fill="#f5c000" />
    </>
  );
}
