import { RebrickableGuide } from './components/RebrickableKey';
import { HelpHost, useWelcome } from './components/Help';
import { ShopEntrance } from './components/Entrance';
import { Icon, Overlays } from './components/ui';
import { BricksView } from './views/BricksView';
import { match, useRoute } from './lib/router';
import { ImportInstruction } from './views/ImportInstruction';
import { LegalView } from './views/LegalView';
import { Manufacturers } from './views/Manufacturers';
import { SetDetail } from './views/SetDetail';
import { SetForm } from './views/SetForm';
import { SetParts } from './views/SetParts';
import { SetList } from './views/SetList';
import { SettingsView } from './views/SettingsView';
import { StatsView } from './views/StatsView';
import { StickerView } from './views/StickerView';
import { StickerWatcher } from './components/Stickers';
import { ShareReceive } from './views/ShareReceive';

import { t } from './i18n';
import { useEffect, useState } from 'preact/hooks';
import type { FunctionComponent } from 'preact';

/**
 * Lädt eine Ansicht erst, wenn sie gebraucht wird. Die Ansichten zum Bauen,
 * Korrigieren und Teile-Lesen bringen den PDF-Leser mit – der muss beim
 * Start der App nicht mitgeladen werden.
 */
function lazyView<P extends object>(load: () => Promise<FunctionComponent<P>>): FunctionComponent<P> {
  let View: FunctionComponent<P> | null = null;
  let pending: Promise<FunctionComponent<P>> | null = null;
  return function LazyView(props: P) {
    // Zähler statt der Komponente selbst: useState würde eine Funktion als Startwert-Funktion aufrufen
    const [, setLoaded] = useState(0);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (View) return;
      let alive = true;
      pending ??= load();
      pending.then(
        (v) => {
          View = v;
          if (alive) setLoaded((n) => n + 1);
        },
        () => {
          pending = null;
          if (alive) setFailed(true);
        },
      );
      return () => {
        alive = false;
      };
    }, []);
    if (View) return <View {...props} />;
    if (failed)
      return (
        <div class="empty">
          <p>{t('Diese Ansicht konnte nicht geladen werden. Vielleicht gibt es gerade eine neue Version der App.')}</p>
          <button class="btn btn-primary" onClick={() => location.reload()}>
            {t('Neu laden')}
          </button>
        </div>
      );
    return <div class="loading">{t('Lade …')}</div>;
  };
}

const StepViewer = lazyView(() => import('./views/StepViewer').then((m) => m.StepViewer));
const StepEditor = lazyView(() => import('./views/StepEditor').then((m) => m.StepEditor));
const PartsReader = lazyView(() => import('./views/PartsReader').then((m) => m.PartsReader));
const ReviewView = lazyView(() => import('./views/ReviewView').then((m) => m.ReviewView));

function Page({ path }: { path: string }) {
  let p: Record<string, string> | null;
  if ((p = match('/neu', path))) return <SetForm />;
  if ((p = match('/neu/geteilt', path))) return <SetForm fromShare />;
  if (match('/neu/bild', path)) return <SetForm sharedImage key="bild" />;
  if (match('/neu/wunsch', path)) return <SetForm wish key="wunsch" />;
  if (match('/statistik', path)) return <StatsView />;
  if (match('/sticker', path)) return <StickerView />;
  if (match('/rueckblick', path)) return <ReviewView />;
  if (match('/teilen', path)) return <ShareReceive />;
  if ((p = match('/set/:id/anleitung/geteilt', path))) return <ImportInstruction setId={p.id} shared key={'g' + p.id} />;
  if ((p = match('/set/:id/bild', path))) return <SetForm id={p.id} sharedImage key={'b' + p.id} />;
  if ((p = match('/set/:id/bearbeiten', path))) return <SetForm id={p.id} key={p.id} />;
  if ((p = match('/set/:id/anleitung', path))) return <ImportInstruction setId={p.id} />;
  if ((p = match('/set/:id/teile', path))) return <SetParts id={p.id} key={p.id} />;
  if ((p = match('/set/:id/teile-lesen', path))) return <PartsReader id={p.id} key={p.id} />;
  if ((p = match('/set/:id', path))) return <SetDetail id={p.id} />;
  if ((p = match('/bauen/:id', path))) return <StepViewer id={p.id} key={p.id} />;
  if ((p = match('/korrigieren/:id', path))) return <StepEditor id={p.id} key={p.id} />;
  if (match('/steine', path)) return <BricksView />;
  if (match('/hersteller', path)) return <Manufacturers />;
  if (match('/einstellungen', path)) return <SettingsView />;
  if (match('/datenschutz', path)) return <LegalView kind="datenschutz" key="d" />;
  if (match('/impressum', path)) return <LegalView kind="impressum" key="i" />;
  if (match('/rebrickable', path)) return <RebrickableGuide />;
  return <SetList />;
}

const TABS = [
  { path: '/', label: t('Sammlung'), icon: 'grid', color: 'var(--brick-red)' },
  { path: '/steine', label: t('Steine'), icon: 'brick', color: 'var(--brick-blue)' },
  { path: '/einstellungen', label: t('Einstellungen'), icon: 'gear', color: 'var(--brick-green)' },
];

export function App() {
  const path = useRoute();
  const fullscreen = path.startsWith('/bauen/');
  const showTabs = TABS.some((t) => t.path === path) || path === '';
  useWelcome(path);
  return (
    <div class={'app' + (fullscreen ? ' app-full' : '')}>
      <main class="main">
        <Page path={path} />
      </main>
      {showTabs && (
        <nav class="tabs" aria-label={t('Hauptnavigation')}>
          {TABS.map((t) => (
            <a
              href={'#' + t.path}
              class={'tab' + (path === t.path || (t.path === '/' && path === '') ? ' tab-on' : '')}
              style={{ '--tab': t.color } as never}
              aria-current={path === t.path ? 'page' : undefined}
            >
              <Icon name={t.icon} />
              <span>{t.label}</span>
            </a>
          ))}
        </nav>
      )}
      <HelpHost />
      <Overlays />
      <ShopEntrance />
      <StickerWatcher />
    </div>
  );
}
