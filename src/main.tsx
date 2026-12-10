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
import { applyLook, readLook } from './lib/look';

// Aussehen vor dem ersten Zeichnen setzen, damit nichts aufblitzt
applyLook(readLook());

const root = document.getElementById('app')!;
root.textContent = '';
render(<App />, root);
initCloud();
initPlus();

// Offline-Fähigkeit und Installation (nicht in der Artefakt-Vorschau)
if (!__PREVIEW_BUILD__ && 'serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => undefined);
}
