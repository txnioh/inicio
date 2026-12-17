import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { sweepFrom, sweepPage } from './liquid-glass/glass-sweep';
import { preloadRoute, routeOf } from './routes';

const pathname = (url: URL) => url.pathname.replace(/\/+$/, '') || '/';
/** The arrival plays once, also under StrictMode's second effect run. */
let arrival = false;
const middle = () => ({ at: { x: innerWidth / 2, y: innerHeight / 2 }, from: 'center' as const });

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
      if (!sweepPage({ ...middle(), work, change: uncover })) uncover();
      void work.catch(uncover);
    }

    function navigate(url: URL, fromHistory = false, link?: Element) {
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
      const from = link?.isConnected ? { ...sweepFrom(link, 'center'), under: null } : middle();
      if (sweepPage({ ...from, work: load, change: update })) return;
      void load.then(update, () => {});
    }

    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || !routeOf(pathname(url)) || pathname(url) === currentPath.current) return;
      event.preventDefault();
      navigate(url, false, link);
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
