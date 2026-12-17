import { render } from 'preact';
import { App } from './app';
import { initCloud } from './lib/cloud';
import { initPlus } from './lib/plus';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import './fonts.css';
import './styles.css';
import './look-klar.css';
import './look-bunt.css';
import './look-laden.css';
import './motion.css';
import './feasts.css';
import './entrance.css';
import './stickers.css';
import './review.css';
import './karneval.css';
import './ramadan.css';
import './fruehling.css';
import './jahreslauf.css';
import './bilder.css';
import { applyLook, readLook } from './lib/look';
import { applyFeasts } from './lib/feasts';
import { runFixups } from './lib/fixups';

// Aussehen vor dem ersten Zeichnen setzen, damit nichts aufblitzt
applyLook(readLook());
applyFeasts(true);

const root = document.getElementById('app')!;
root.textContent = '';
render(<App />, root);
initCloud();
initPlus();
setTimeout(() => void runFixups(), 1500);

// Offline-Fähigkeit und Installation (nicht in der Artefakt-Vorschau)
if (!__PREVIEW_BUILD__ && 'serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => undefined);
}
