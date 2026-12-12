// St. Martin (11. November): Laternen über dem Laden und eine Karte mit Laternenumzug. Ein Tipp auf
// „Laternen an!“ lässt die Laternen leuchten und über die Karte ziehen.
import { useState } from 'preact/hooks';
import { useFeasts } from '../lib/feasts';
import { t } from '../i18n';

/** Laternen für den Umzug: Sonne, Mond, Stern und zwei runde */
const LANTERNS: { shape: 'sonne' | 'mond' | 'stern' | 'rund'; c: string }[] = [
  { shape: 'sonne', c: '#ffb52e' },
  { shape: 'rund', c: '#e3263b' },
  { shape: 'mond', c: '#ffe066' },
  { shape: 'rund', c: '#1a62c2' },
  { shape: 'stern', c: '#23883f' },
];

function Lantern({ shape, c }: { shape: string; c: string }) {
  return (
    <svg viewBox="0 0 40 70" width="40" height="70" aria-hidden="true">
      <path d="M4 4 Q20 0 34 8 M20 6 V18" fill="none" stroke="#7a5532" stroke-width="2" stroke-linecap="round" />
      <g class="ml-glow">
        <circle cx="20" cy="38" r="17" fill="url(#ml-glow)" />
      </g>
      {shape === 'sonne' && (
        <g>
          <path
            d="M20 22 l3 5 5.5-2 .5 5.8 5.6 1.4-3.3 4.8 3.3 4.8-5.6 1.4-.5 5.8-5.5-2-3 5-3-5-5.5 2-.5-5.8-5.6-1.4 3.3-4.8-3.3-4.8 5.6-1.4.5-5.8 5.5 2z"
            fill={c}
            stroke="#a8742a"
            stroke-width="1.2"
            stroke-linejoin="round"
          />
          <circle cx="20" cy="38" r="7" fill="#fff3c4" opacity=".7" />
        </g>
      )}
      {shape === 'mond' && <path d="M24 22 a16 16 0 1 0 6 28 a13 13 0 0 1 -6 -28 z" fill={c} stroke="#a8862a" stroke-width="1.2" />}
      {shape === 'stern' && (
        <path
          d="M20 21 l5 10.5 11.5 1.6-8.4 8 2 11.4L20 47l-10.1 5.5 2-11.4-8.4-8 11.5-1.6z"
          fill={c}
          stroke="#17652d"
          stroke-width="1.2"
          stroke-linejoin="round"
        />
      )}
      {shape === 'rund' && (
        <g>
          <rect x="8" y="22" width="24" height="32" rx="12" fill={c} />
          <path d="M8 30 H32 M8 46 H32" stroke="#fff" stroke-width="1.6" opacity=".5" />
          <rect x="11" y="19" width="18" height="4" rx="1" fill="#3b3f4a" />
          <rect x="11" y="53" width="18" height="4" rx="1" fill="#3b3f4a" />
        </g>
      )}
    </svg>
  );
}

/** Karte auf der Startseite */
export function MartinCard() {
  const on = useFeasts().feasts.includes('martin');
  const [lit, setLit] = useState(false);
  if (!on) return null;
  return (
    <div class={'fest-card fc-martin' + (lit ? ' lit' : '')}>
      <svg width="0" height="0" class="svg-defs" aria-hidden="true">
        <radialGradient id="ml-glow">
          <stop offset="0" stop-color="#ffe7a0" stop-opacity=".9" />
          <stop offset="1" stop-color="#ffb84a" stop-opacity="0" />
        </radialGradient>
      </svg>
      <div class="martin-top">
        <span class="fest-text">
          <b>{t('Laterne, Laterne!')}</b>
          <span>
            <span class="fest-label">{t('Bau-Idee für heute:')}</span>{' '}
            {t('Bau eine Laterne aus durchsichtigen Steinen und leuchte mit einer Taschenlampe hinein.')}
          </span>
        </span>
        <button class="btn fest-btn" aria-pressed={lit} onClick={() => setLit(!lit)}>
          {lit ? t('Laternen aus') : t('Laternen an!')}
        </button>
      </div>
      <div class="martin-parade" aria-hidden="true">
        <div class="martin-walk">
          {LANTERNS.map((l, i) => (
            <span key={i} class="martin-lantern" style={{ '--i': i } as never}>
              <Lantern shape={l.shape} c={l.c} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
