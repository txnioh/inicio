import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { sweepFrom, sweepPage } from './liquid-glass/glass-sweep';
import { preloadRoute, routeOf } from './routes';

const pathname = (url: URL) => url.pathname.replace(/\/+$/, '') || '/';
/** The arrival plays once, also under StrictMode's second effect run. */
let arrival = false;
const middle = () => ({ at: { x: innerWidth / 2, y: innerHeight / 2 }, from: 'center' as const });
/**
 * One ring and nothing else: no colour left on the screen's edges (a second halo) and no
 * hairline, and nothing left lingering after them, so the turn is over in about 2.3 s instead of
 * 4.2 s (a link pressed while a wave is still playing changes the page without one).
 */
const tune = { wave: { rimStrength: 0, rimFade: 0, hairlineOpacity: 0, hairlineLinger: 0, hairlineFade: 0, particleLife: 1.6 } };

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
      const work = Promise.all([document.fonts?.ready, preloadRoute(currentPath.current)]);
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

    document.addEventListener('click', onClick);
    window.addEventListener('popstate', onPopState);
    return () => {
      request++;
      history.scrollRestoration = previousRestoration;
      document.removeEventListener('click', onClick);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);
  return page;
}
