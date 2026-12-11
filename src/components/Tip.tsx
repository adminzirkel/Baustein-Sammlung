// Hinweise von Noppi. Es spricht immer nur ein Noppi: Wo er schon zu sehen ist (Startseite, am Schild),
// erscheint der Hinweis als Sprechblase ohne zweite Figur. Und es steht immer nur ein Hinweis da;
// der nächste kommt, wenn der erste weggetippt ist.
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useLayoutEffect, useState } from 'preact/hooks';
import { Noppi, type NoppiPose } from './Noppi';

/** true, wo Noppi schon zu sehen ist: Hinweise zeigen dann keine eigene Figur */
export const NoppiNearby = createContext(false);

const waiting = new Map<string, number>();
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

/** Wer ist dran? Kleinere Zahl = wichtiger; bei Gleichstand entscheidet die Kennung */
function winner(): string | null {
  let best: string | null = null;
  let rank = Infinity;
  for (const [id, r] of waiting) {
    if (r < rank || (r === rank && best !== null && id < best)) {
      best = id;
      rank = r;
    }
  }
  return best;
}

/** Darf dieser Hinweis jetzt erscheinen? */
export function useTipTurn(id: string, rank: number): boolean {
  const [, force] = useState(0);
  useLayoutEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    waiting.set(id, rank);
    notify();
    return () => {
      subs.delete(f);
      waiting.delete(id);
      notify();
    };
  }, [id, rank]);
  const w = winner();
  return w === null || w === id;
}

/** Sprechblase von Noppi; `rank` legt fest, welcher Hinweis zuerst kommt */
export function TipBubble({
  id,
  rank,
  pose = 'point',
  extra = '',
  children,
}: {
  id: string;
  rank: number;
  pose?: NoppiPose;
  extra?: string;
  children: ComponentChildren;
}) {
  const nearby = useContext(NoppiNearby);
  const turn = useTipTurn(id, rank);
  if (!turn) return null;
  return (
    <div class={'noppi-tip' + (extra ? ' ' + extra : '') + (nearby ? ' tip-from-sign' : '')} role="note">
      {!nearby && <Noppi pose={pose} size={56} bob={false} />}
      <div class="bubble">{children}</div>
    </div>
  );
}
