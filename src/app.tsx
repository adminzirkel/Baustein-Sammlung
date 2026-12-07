import { RebrickableGuide } from './components/RebrickableKey';
import { HelpHost, useWelcome } from './components/Help';
import { Icon, Overlays } from './components/ui';
import { BricksView } from './views/BricksView';
import { match, useRoute } from './lib/router';
import { ImportInstruction } from './views/ImportInstruction';
import { LegalView } from './views/LegalView';
import { Manufacturers } from './views/Manufacturers';
import { SetDetail } from './views/SetDetail';
import { SetForm } from './views/SetForm';
import { PartsReader } from './views/PartsReader';
import { SetParts } from './views/SetParts';
import { SetList } from './views/SetList';
import { SettingsView } from './views/SettingsView';
import { StatsView } from './views/StatsView';
import { ShareReceive } from './views/ShareReceive';
import { StepEditor } from './views/StepEditor';
import { StepViewer } from './views/StepViewer';

import { t } from './i18n';

function Page({ path }: { path: string }) {
  let p: Record<string, string> | null;
  if ((p = match('/neu', path))) return <SetForm />;
  if ((p = match('/neu/geteilt', path))) return <SetForm fromShare />;
  if (match('/neu/wunsch', path)) return <SetForm wish key="wunsch" />;
  if (match('/statistik', path)) return <StatsView />;
  if (match('/teilen', path)) return <ShareReceive />;
  if ((p = match('/set/:id/anleitung/geteilt', path))) return <ImportInstruction setId={p.id} shared key={'g' + p.id} />;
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
    </div>
  );
}
