// Den Laden betreten: Beim ersten Öffnen am Tag steht man vor Noppis Spielzeugladen. Das Türschild dreht sich auf
// „Geöffnet“, die Doppeltür schwingt auf und man geht hinein ins Licht. Nur im Spielzeugladen, nur mit Bewegung,
// Antippen überspringt. Jahreszeit und Feste schmücken die Ladenfront.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { feastState, now, type FeastState } from '../lib/feasts';
import { motionOn, readLook } from '../lib/look';
import { finishEntrance, startEntrance } from '../lib/entrance';
import { Noppi } from './Noppi';
import { ShopFront } from './ShopFront';

const KEY = 'bs-eingang';
const DURATION = 2400;

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Heute schon hereingekommen? Sonst jetzt (und dann erst morgen wieder) */
function shouldEnter(): boolean {
  if (readLook() !== 'laden' || !motionOn()) return false;
  if (document.visibilityState !== 'visible') return false;
  const path = location.hash.replace(/^#/, '') || '/';
  if (path !== '/') return false;
  try {
    const today = dayKey(now());
    if (localStorage.getItem(KEY) === today) return false;
    localStorage.setItem(KEY, today);
  } catch {
    return false;
  }
  return true;
}

/** Klassen für den Schmuck der Ladenfront */
export function frontVariant(fs: FeastState): string {
  const has = (id: string) => fs.feasts.includes(id as never);
  const cls: string[] = [];
  if (fs.season) cls.push('e-' + fs.season);
  for (const id of ['advent', 'karneval', 'ramadan', 'ostern'] as const) if (has(id)) cls.push('e-' + id);
  if (has('advent') || fs.season === 'winter') cls.push('e-snowy');
  // Wimpelkette über der Tür, wenn dort nicht schon Girlande oder Laternen hängen
  if (!has('advent') && !has('ramadan') && (has('karneval') || has('ostern') || fs.season === 'fruehling' || fs.season === 'sommer'))
    cls.push('e-flags');
  return cls.join(' ');
}

export function ShopEntrance() {
  const [show, setShow] = useState(() => {
    const go = shouldEnter();
    if (go) startEntrance();
    return go;
  });
  const [leaving, setLeaving] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const door = useRef<SVGGElement>(null);
  const fs = show ? feastState() : null;
  const variant = fs ? frontVariant(fs) : '';
  const confetti = !!fs?.feasts.includes('karneval');
  const snowy = variant.includes('e-snowy');
  const moon = !!fs?.feasts.includes('ramadan');

  // Hineingehen: die Szene wächst auf die Tür zu
  useLayoutEffect(() => {
    if (!show || !scene.current || !door.current) return;
    const d = door.current.getBoundingClientRect();
    scene.current.style.transformOrigin = `${d.left + d.width / 2}px ${d.top + d.height * 0.55}px`;
  }, [show]);

  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(close, DURATION);
    return () => clearTimeout(timer);
  }, [show]);

  function close() {
    setShow(false);
    finishEntrance();
  }
  function skip() {
    if (leaving) return;
    setLeaving(true);
    setTimeout(close, 220);
  }

  if (!show) return null;
  return (
    <div class={'entrance' + (leaving ? ' entrance-skip' : '')} aria-hidden="true" onClick={skip}>
      <div class="ent-scene" ref={scene}>
        <div class="ent-sky">{moon && <i class="ent-moon" />}</div>
        <div class="ent-stage">
          <ShopFront variant={variant} doorRef={door}>
            <g class="ent-noppi" transform="translate(280 532)">
              <Noppi pose="wave" size={100} bob={false} />
            </g>
          </ShopFront>
        </div>
        {confetti ? <span class="ent-confetti" /> : snowy && <span class="ent-snow" />}
      </div>
    </div>
  );
}
