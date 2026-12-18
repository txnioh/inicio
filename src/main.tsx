import { Fragment, StrictMode, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { LazyMotion } from 'framer-motion';
import { GlobalAudioPlayerProvider } from './app/components/GlobalAudioPlayer';
import TabBar from './app/components/TabBar';
import { notFound, pageAt } from './app/pages';
import { warmGlass } from './app/warmGlass';
import { wave } from './app/wave';
import './app/globals.css';

const loadMotionFeatures = () => import('./app/motionFeatures').then(module => module.default);

const container = document.getElementById('root')!;
let root: Root | undefined;

function show(url: string, page: ReactElement) {
  const app = (
    <StrictMode>
      <LazyMotion features={loadMotionFeatures} strict>
        <GlobalAudioPlayerProvider>
          <Fragment key={url}>{page}</Fragment>
          <TabBar path={new URL(url).pathname} />
        </GlobalAudioPlayerProvider>
      </LazyMotion>
    </StrictMode>
  );
  flushSync(() => {
    if (root) root.render(app);
    else if (container.hasChildNodes()) root = hydrateRoot(container, app);
    else (root = createRoot(container)).render(app);
  });
}

const middle = () => ({ x: innerWidth / 2, y: innerHeight / 2 });

// The site arrives behind a wave: index.html keeps it covered until then. The page is made ready
// under that cover, so the wave has only to uncover it; what comes next is made ready once it has crossed.
void (pageAt(location.href) ?? notFound)()
  .then(page => show(location.href, page))
  .then(() => wave(middle(), Promise.resolve(), () => { delete document.documentElement.dataset.arriving; }))
  .then(() => document.activeViewTransition?.finished)
  .then(() => {
    // (The wave's last light is on the edges of the page for three seconds more.)
    setTimeout(warmGlass, 3000);
    return pageAt(new URL('/projects', location.href).href)?.();
  })
  .catch(() => {});

// So does every page after it: links, back and forward, and navigations from code. The browser
// keeps the history, scroll and focus; where it has no Navigation API, pages load as usual.
let pressed: { x: number; y: number } | null = null;
addEventListener('click', (event) => {
  // (A key press on a link is a click with no position.)
  pressed = event.detail ? { x: event.clientX, y: event.clientY } : null;
}, true);

window.navigation?.addEventListener('navigate', (event) => {
  const { url } = event.destination;
  const load = pageAt(url);
  if (!load || !event.canIntercept || event.hashChange || event.downloadRequest !== null || event.navigationType === 'reload') return;
  const at = (event.navigationType !== 'traverse' && pressed) || middle();
  event.intercept({
    scroll: 'manual',
    handler: () => wave(at, load(), (page) => {
      if (event.signal.aborted) return;
      show(url, page);
      event.scroll();
    }).catch(() => location.reload()),
  });
});

// A page's code starts loading when its link is pointed at, so the wave leaves as soon as it is pressed.
addEventListener('pointerover', ({ target }) => {
  const link = target instanceof Element && target.closest<HTMLAnchorElement>('a[href]');
  if (link) pageAt(link.href)?.().catch(() => {});
});
