import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/nunito/800.css';
import './components/styles.css';
import './site/site.css';
import './components/workspace.css';
import './components/app-theme.css';
import './theme/palette.css';
import './theme/studio.css';
import './components/depth.css';
import './holobuild/holobuild.css';
import './space/space.css';
import './visual/visual.css';
import './studios/studios.css';
import './create/create.css';
import './components/chat.css';
import './space/night.css';
import { routeFor, useLocation } from './router';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initTheme } from './theme';
import { finishBoot } from './boot';

initTheme();

// After an update the files of the page before it are gone: a page that is still open (or cached) then loads itself anew, once.
window.addEventListener('vite:preloadError', (e) => {
  try { const k = 'nexus:reloaded', last = Number(sessionStorage.getItem(k) ?? 0); if (!navigator.onLine || Date.now() - last < 60_000) return; sessionStorage.setItem(k, String(Date.now())); } catch { return; }
  e.preventDefault(); location.reload();
});

// Each destination is its own chunk: the landing page loads without the workspace runtime.
const Landing = lazy(() => import('./site/Landing'));
const App = lazy(() => import('./components/App'));
const HoloBuild = lazy(() => import('./holobuild/HoloBuild'));
const LearningPage = lazy(() => import('./learning/LearningPage'));
const About = lazy(() => import('./site/Pages').then((m) => ({ default: m.About })));
const ColourStudio = lazy(() => import('./site/ColourStudio'));
const MotionLab = lazy(() => import('./site/MotionLab'));
const Creator = lazy(() => import('./site/Pages').then((m) => ({ default: m.Creator })));
const Privacy = lazy(() => import('./site/Pages').then((m) => ({ default: m.Privacy })));
const StudiosPage = lazy(() => import('./studios/StudiosPage'));
const CreatePage = lazy(() => import('./create/CreatePage'));
const NotFound = lazy(() => import('./site/Pages').then((m) => ({ default: m.NotFound })));

function Root() {
  const loc = useLocation();
  const [path] = loc.split('#')[0].split('?');
  const route = routeFor(path);
  const Page = { home: Landing, app: App, holobuild: HoloBuild, learning: LearningPage, about: About, creator: Creator, studio: ColourStudio, motions: MotionLab, privacy: Privacy, studios: StudiosPage, create: CreatePage, notfound: NotFound }[route];
  // keyed by route: each destination fades in (CSS .route, nothing under reduced motion); history and refresh are unaffected
  return <ErrorBoundary area="page"><Suspense fallback={<div className="boot" role="status">Starting NEXUS…</div>}><div className={`route route-${route}`} key={route}><Page /></div></Suspense></ErrorBoundary>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
finishBoot();
