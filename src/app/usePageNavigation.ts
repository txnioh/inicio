import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { sweepFrom, sweepPage } from './liquid-glass/glass-sweep';
import { preloadRoute, routeOf } from './routes';

const pathname = (url: URL) => url.pathname.replace(/\/+$/, '') || '/';
/** Resolves once no loading screen is left (React shows a page that was loading up to 300 ms after its code is there). */
const pageShown = () => new Promise<void>((done) => {
  const end = performance.now() + 2500;
  const check = () => (!document.querySelector('[data-route-loading]') || performance.now() > end ? done() : requestAnimationFrame(check));
  check();
});

/** The arrival plays once, also under StrictMode's second effect run. */
let arrival = false;
const middle = () => ({ at: { x: innerWidth / 2, y: innerHeight / 2 }, from: 'center' as const });
/**
 * One ring of colour and nothing else, over the browser's own pictures of the two pages:
 * - it leaves at once (no run-up, which drew a small first circle where it was pressed);
 * - the new page shows right behind the ring: the old one is cut 12 points behind its front and
 *   the colour trails 40 points, not 60 and 180 (the page came in later, behind a second circle);
 * - no colour left on the screen's edges (a second halo), no hairline, nothing lingering after them;
 * - no pull, lens, split or blur, and no picture of the new page: each of those makes the wave
 *   paint a picture of the page drawn from the DOM, which has no WebGL, video or Carrete's lens,
 *   so those pages went white under it.
 */
const tune = {
  pictures: false,
  cut: 12,
  wave: {
    anticipation: 0, lead: 70, tail: 40,
    rimStrength: 0, rimFade: 0, hairlineOpacity: 0, hairlineLinger: 0, hairlineFade: 0, particleLife: 1.6,
    pull: 0, inhale: 0, amplitude: 0, swell: 0, aberration: 0, blur: 0,
  },
};

// Every page turns behind the liquid-glass wave (glass-sweep): on arrival at the site, on a
// pressed link (the ring opens from the link) and on back/forward (from the middle). Where the
// wave cannot play (reduced motion, no WebGL2 or view transitions, a hidden tab) the page just
// changes. Its code is loaded first, so the wave never uncovers a loading screen.
export default function usePageNavigation() {
  const [page, setPage] = useState<{ path: string; arrived: boolean }>(() => ({
    path: pathname(new URL(location.href)), arrived: false,
  }));
  const currentPath = useRef(page.path);

  useEffect(() => {
    const scrollPositions = new Map<string, number>();
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    let request = 0;

    // The arrival: index.html keeps the page covered (html[data-entering]) until the wave uncovers it.
    const root = document.documentElement;
    if (root.dataset.entering !== undefined && !arrival) {
      arrival = true;
      const uncover = () => { delete root.dataset.entering; };
      const work = Promise.all([document.fonts?.ready, preloadRoute(currentPath.current)]).then(pageShown);
      if (!sweepPage({ ...middle(), tune, work, change: uncover })) uncover();
      void work.catch(uncover);
    }

    function navigate(url: URL, fromHistory = false, link?: Element, point?: { x: number; y: number }) {
      const nextPath = pathname(url);
      const navigation = ++request;
      scrollPositions.set(currentPath.current, scrollY);
      const update = () => {
        if (navigation !== request) return;
        if (!fromHistory) history.pushState(null, '', url);
        currentPath.current = nextPath;
        flushSync(() => setPage({ path: nextPath, arrived: true }));
        const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (target) target.scrollIntoView({ behavior: 'instant' });
        else window.scrollTo({ top: nextPath === '/' || fromHistory ? scrollPositions.get(nextPath) ?? 0 : 0, behavior: 'instant' });
        document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
      };
      const load = preloadRoute(nextPath).catch((error) => {
        if (navigation === request) location.assign(url.href);
        throw error;
      });
      // The ring opens where the link was clicked (its middle for a keyboard press).
      // The link stays in the page's picture (keep, under: none), so the ring crosses it like the rest.
      const from = link?.isConnected ? { ...sweepFrom(link, 'center'), keep: undefined, under: null, ...(point && { at: point }) } : middle();
      if (sweepPage({ ...from, tune, work: load, change: update })) return;
      void load.then(update, () => {});
    }

    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || !routeOf(pathname(url)) || pathname(url) === currentPath.current) return;
      event.preventDefault();
      // (detail 0: a keyboard press, which has no pointer position.)
      navigate(url, false, link, event.detail > 0 ? { x: event.clientX, y: event.clientY } : undefined);
    }

    function onPopState() {
      const url = new URL(location.href);
      if (pathname(url) === currentPath.current) {
        const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (target) target.scrollIntoView({ behavior: 'instant' });
        else window.scrollTo({ top: 0, behavior: 'instant' });
        return;
      }
      navigate(url, true);
    }

    // A page's code starts loading as soon as its link is pointed at, touched or focused, so the
    // wave leaves the moment the link is pressed instead of waiting on the download.
    function onIntent(event: Event) {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link) return;
      const url = new URL(link.href, location.href);
      if (url.origin === location.origin && routeOf(pathname(url))) void preloadRoute(pathname(url)).catch(() => {});
    }

    document.addEventListener('pointerover', onIntent, { passive: true });
    document.addEventListener('touchstart', onIntent, { passive: true });
    document.addEventListener('focusin', onIntent);
    document.addEventListener('click', onClick);
    window.addEventListener('popstate', onPopState);
    return () => {
      request++;
      history.scrollRestoration = previousRestoration;
      document.removeEventListener('pointerover', onIntent);
      document.removeEventListener('touchstart', onIntent);
      document.removeEventListener('focusin', onIntent);
      document.removeEventListener('click', onClick);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);
  return page;
}
