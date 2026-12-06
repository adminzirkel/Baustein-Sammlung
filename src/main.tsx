import { render } from 'preact';
import { App } from './app';
import './styles.css';

const root = document.getElementById('app')!;
root.textContent = '';
render(<App />, root);

// Offline-Fähigkeit und Installation (nicht in der Artefakt-Vorschau)
if (!__PREVIEW_BUILD__ && 'serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register')
    .then(({ registerSW }) => registerSW({ immediate: true }))
    .catch(() => undefined);
}
