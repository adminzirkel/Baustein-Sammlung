// Den Laden betreten: Beim ersten Öffnen am Tag steht man vor Noppis Spielzeugladen. Das Türschild dreht sich auf
// „Geöffnet“, die Doppeltür schwingt auf und man geht hinein ins Licht. Nur im Spielzeugladen, nur mit Bewegung,
// Antippen überspringt. Jahreszeit und Feste schmücken die Ladenfront.
// Damit es auch auf schwächeren Handys flüssig läuft, ist die Szene in Ebenen geteilt (Ladenfront, zwei Türflügel,
// Schild, Schmuck über der Tür, Noppi). Bewegt werden nur ganze Ebenen, das Bild selbst wird nicht neu gezeichnet.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { chanukkaNight, feastState, now, type FeastState } from '../lib/feasts';
import { motionOn, readLook } from '../lib/look';
import { finishEntrance, startEntrance } from '../lib/entrance';
import { Noppi } from './Noppi';
import { DOOR_SIGN, DoorLeafSvg, DoorSignSvg, ShopFront, ShopFrontTop, place } from './ShopFront';

const KEY = 'bs-eingang';
const DURATION = 4300;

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
  for (const id of [
    'advent',
    'nikolaus',
    'karneval',
    'ramadan',
    'ostern',
    'zuckerfest',
    'opferfest',
    'halloween',
    'martin',
    'chanukka',
  ] as const)
    if (has(id)) cls.push('e-' + id);
  if (has('advent') || fs.season === 'winter') cls.push('e-snowy');
  // Wimpelkette über der Tür, wenn dort nicht schon Girlande oder Laternen hängen
  if (
    !has('advent') &&
    !has('ramadan') &&
    !has('zuckerfest') &&
    !has('opferfest') &&
    (has('karneval') || has('ostern') || fs.season === 'fruehling' || fs.season === 'sommer')
  )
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
  const door = useRef<HTMLDivElement>(null);
  const fs = show ? feastState() : null;
  const variant = fs ? frontVariant(fs) : '';
  const confetti = !!fs?.feasts.includes('karneval');
  const snowy = variant.includes('e-snowy');
  const moon = !!fs && (fs.feasts.includes('ramadan') || fs.feasts.includes('zuckerfest') || fs.feasts.includes('opferfest'));
  const night = fs?.feasts.includes('chanukka') ? (chanukkaNight(now()) ?? 0) : 0;

  // Hineingehen: die Szene wächst auf die Tür zu, bis der Türrahmen den ganzen Bildschirm füllt
  useLayoutEffect(() => {
    if (!show || !scene.current || !door.current) return;
    const s = scene.current.getBoundingClientRect();
    const d = door.current.getBoundingClientRect();
    const ox = d.left + d.width / 2;
    const oy = d.top + d.height * 0.55;
    const fill = Math.max(
      (ox - s.left) / (ox - d.left),
      (s.right - ox) / (d.right - ox),
      (oy - s.top) / (oy - d.top),
      (s.bottom - oy) / (d.bottom - oy),
    );
    scene.current.style.transformOrigin = `${ox - s.left}px ${oy - s.top}px`;
    if (Number.isFinite(fill) && fill > 0) scene.current.style.setProperty('--ent-zoom', String(Math.min(9, Math.max(2.5, fill * 1.1))));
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
        <div class="ent-frame">
          <ShopFront variant={variant} night={night} />
          <div class="ent-door" ref={door} style={place(130, 202, 160, 398)}>
            <div class="ent-leaf ent-leaf-l">
              <DoorLeafSvg side="l" />
            </div>
            <div class="ent-leaf ent-leaf-r">
              <DoorLeafSvg side="r" />
              <div class="ent-dsign" style={DOOR_SIGN}>
                <div class="ent-dsign-card">
                  <DoorSignSvg />
                  <DoorSignSvg open />
                </div>
              </div>
            </div>
          </div>
          <ShopFrontTop variant={variant} />
          <div class="ent-noppi" style={place(280, 532, 100, 121)}>
            <Noppi pose="wave" size={100} bob={false} />
          </div>
        </div>
        {confetti ? <span class="ent-confetti" /> : snowy && <span class="ent-snow" />}
      </div>
    </div>
  );
}
