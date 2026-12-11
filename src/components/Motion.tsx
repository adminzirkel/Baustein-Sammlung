// Kleine Bewegungen: hochzählende Zahlen und der „Auftritt“ beim ersten Öffnen der Sammlung.
import { useEffect, useState } from 'preact/hooks';
import { afterEntrance } from '../lib/entrance';
import { motionOn } from '../lib/look';
import { nf } from '../lib/util';

let counted = false;

/** Zahl, die beim ersten Anzeigen nach dem Start kurz von 0 hochzählt */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(() => (counted || !motionOn() ? value : 0));
  useEffect(() => {
    if (counted || !motionOn()) {
      setShown(value);
      return;
    }
    let raf = 0;
    let alive = true;
    // erst zählen, wenn man im Laden steht (nach der Tür)
    void afterEntrance().then(() => {
      if (!alive) return;
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / 900);
        setShown(Math.round(value * (1 - (1 - p) ** 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
        else counted = true;
      };
      raf = requestAnimationFrame(tick);
    });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      setShown(value);
    };
  }, [value]);
  return <>{nf.format(shown)}</>;
}

let introPlayed = false;

/** true nur beim ersten Öffnen der Sammlung nach dem Start: Schachteln fallen ins Regal, Lichter gehen an */
export function useIntro(ready: boolean): boolean {
  const [intro] = useState(() => !introPlayed && motionOn());
  useEffect(() => {
    if (ready) introPlayed = true;
  }, [ready]);
  return intro;
}

/** Eine CSS-Animation noch einmal abspielen (z. B. das Ladenschild anstupsen) */
export function replay(el: Element | null, cls: string) {
  if (!el || !motionOn()) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}
