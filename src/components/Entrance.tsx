// Den Laden betreten: Beim ersten Öffnen am Tag dreht sich das Türschild auf „Geöffnet“, die Tür schwingt auf
// und man geht hinein ins Licht. Nur im Spielzeugladen, nur mit Bewegung, Antippen überspringt.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { feastState, now } from '../lib/feasts';
import { motionOn, readLook } from '../lib/look';
import { finishEntrance, startEntrance } from '../lib/entrance';
import { t } from '../i18n';
import { Noppi } from './Noppi';

const KEY = 'bs-eingang';
const DURATION = 2100;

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

function Box({ c, tall }: { c: string; tall?: boolean }) {
  return <i class={'ent-box' + (tall ? ' ent-box-tall' : '')} style={{ '--c': `var(--brick-${c})` } as never} />;
}

export function ShopEntrance() {
  const [show, setShow] = useState(() => {
    const go = shouldEnter();
    if (go) startEntrance();
    return go;
  });
  const [leaving, setLeaving] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const door = useRef<HTMLDivElement>(null);
  const fs = show ? feastState() : null;
  const xmas = !!fs?.feasts.includes('advent');
  const snowy = xmas || fs?.season === 'winter';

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
    <div class={'entrance' + (leaving ? ' entrance-skip' : '') + (snowy ? ' entrance-snowy' : '')} aria-hidden="true" onClick={skip}>
      <div class="ent-scene" ref={scene}>
        <div class="ent-sky">{snowy && <span class="ent-snow" />}</div>
        <div class="ent-shop">
          <div class="ent-board">
            <span class="ent-name">
              {'Noppi Bricks'.split('').map((ch, i) => (
                <span class="ent-letter" style={{ '--i': i } as never}>
                  {ch}
                </span>
              ))}
            </span>
          </div>
          <div class="ent-awning" />
          <div class="ent-front">
            <div class="ent-window">
              <div class="ent-shelf">
                <Box c="red" />
                <Box c="blue" tall />
              </div>
              <div class="ent-shelf">
                <Box c="yellow" tall />
                <Box c="green" />
              </div>
            </div>
            <div class="ent-doorway" ref={door}>
              <div class="ent-light" />
              <div class="ent-door">
                <div class="ent-glass">
                  <div class="ent-sign">
                    <span class="ent-sign-front">{t('Geschlossen')}</span>
                    <span class="ent-sign-back">{t('Geöffnet')}</span>
                  </div>
                </div>
                <i class="ent-knob" />
                {xmas && <i class="ent-wreath" />}
              </div>
            </div>
            <div class="ent-window">
              <div class="ent-shelf">
                <Box c="green" tall />
                <Box c="yellow" />
              </div>
              <div class="ent-shelf">
                <span class="ent-noppi">
                  <Noppi pose="wave" size={48} bob={false} />
                </span>
              </div>
            </div>
          </div>
          <div class="ent-street" />
        </div>
      </div>
    </div>
  );
}
