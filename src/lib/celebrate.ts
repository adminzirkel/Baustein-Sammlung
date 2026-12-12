// Kleine Feier: bunte Steine fliegen aus einem Knopf (oder der Bildschirmmitte) und fallen wieder herunter.
// Nur wenn Bewegung erlaubt ist; Bildschirmleser bekommen davon nichts mit.
import { motionOn, readLook } from './look';
import { currentFeasts } from './feasts';

const STARS = ['#f5c000', '#ffe58a', '#d9e2ec'];
const COLORS = ['#e3263b', '#f5c000', '#1a62c2', '#23883f', '#ff8a00', '#7b4fc9', '#12a1a6'];
const SWEETS = ['#e3263b', '#f6a5c0', '#f5c000', '#23883f', '#1a62c2', '#ff8a00', '#c84bd6'];
const LEAVES = ['#d9622b', '#e8a23a', '#b8402a', '#f2c14e', '#8f5a2a', '#c7782e'];

/** `suesses`: statt Steinen fliegen eingewickelte Bonbons und Lutscher (Zuckerfest, Halloween);
 *  `laub`: bunte Blätter, die langsamer zu Boden segeln (Laubhaufen im Herbst) */
export function celebrate(from?: Element | null, kind: 'steine' | 'suesses' | 'laub' = 'steine') {
  if (!motionOn() || typeof Element.prototype.animate !== 'function') return;
  try {
    // nur nach einem Tipp (sonst meldet der Browser einen Fehler, z. B. wenn ein Sticker beim Start kommt)
    const act = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (!act || act.hasBeenActive) navigator.vibrate?.(18);
  } catch {
    /* ohne Vibration */
  }
  const r = from?.getBoundingClientRect();
  const ox = r && r.width ? r.left + r.width / 2 : innerWidth / 2;
  const oy = r && r.height ? r.top + r.height / 2 : innerHeight * 0.42;
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const n = innerWidth < 500 ? 30 : 40;
  const leaves = kind === 'laub';
  const gravity = leaves ? 620 : 1500;
  // im Advent, im Ramadan und zum Zuckerfest fliegen zwischen den Steinen goldene und silberne Sterne
  // (nicht im schlichten Design „Klar“)
  const fs = currentFeasts().feasts;
  const stars = readLook() !== 'klar' && (fs.includes('advent') || fs.includes('ramadan') || fs.includes('zuckerfest'));
  const sweets = kind === 'suesses';
  for (let i = 0; i < n; i++) {
    const b = document.createElement('i');
    const star = !sweets && stars && i % 2 === 0;
    b.className = leaves
      ? 'confetti-leaf' + (i % 3 === 0 ? ' small' : '')
      : sweets
        ? 'confetti-sweet' + (i % 4 === 0 ? ' round' : '')
        : star
          ? 'confetti-star'
          : 'confetti-brick' + (i % 3 === 0 ? ' wide' : '');
    b.style.setProperty(
      '--c',
      leaves
        ? LEAVES[i % LEAVES.length]
        : sweets
          ? SWEETS[i % SWEETS.length]
          : star
            ? STARS[(i / 2) % STARS.length]
            : COLORS[i % COLORS.length],
    );
    layer.appendChild(b);
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
    const speed = leaves ? 260 + Math.random() * 300 : 420 + Math.random() * 460;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const time = leaves ? 1.6 + Math.random() * 0.8 : 1.05 + Math.random() * 0.55;
    const spin = (Math.random() - 0.5) * 900;
    const frames: Keyframe[] = [];
    for (let k = 0; k <= 10; k++) {
      const s = (time * k) / 10;
      frames.push({
        transform: `translate(${ox + vx * s}px, ${oy + vy * s + 0.5 * gravity * s * s}px) rotate(${(spin * k) / 10}deg)`,
        opacity: k >= 9 ? 0 : 1,
      });
    }
    b.animate(frames, { duration: time * 1000, easing: 'linear', fill: 'forwards' });
  }
  setTimeout(() => layer.remove(), leaves ? 2600 : 1900);
}
