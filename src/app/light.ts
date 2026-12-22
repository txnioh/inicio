import { useSyncExternalStore } from 'react';

/**
 * Light mode: for a device that cannot keep up, the site without what is drawn frame by frame (the
 * waves, the glass) and with the browser's own motion instead. It turns itself on, for the visit.
 * `?light` in the address shows it anywhere.
 */
const KEY = 'light';
const listeners = new Set<() => void>();
let on = false;

export const isLight = () => on;

export function goLight() {
  if (on) return;
  on = true;
  try { sessionStorage.setItem(KEY, '1'); } catch { /* Only not remembered. */ }
  document.documentElement.dataset.light = '';
  listeners.forEach(listener => listener());
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useLight = () => useSyncExternalStore(subscribe, isLight, () => false);

/**
 * Counts frames while something is drawn: call it on each. Half of them under 25 a second, and the
 * site goes light. (Not under 60: a good phone saving battery draws 30.)
 */
export function frameWatch() {
  let last = 0, count = 0, late = 0;
  return () => {
    const now = performance.now();
    // (A longer gap is a pause, not a frame.)
    if (now - last < 400) { count++; if (now - last > 40) late++; }
    last = now;
    if (count < 12) return;
    if (late > count / 2) goLight();
    count = late = 0;
  };
}

if (typeof document !== 'undefined') {
  const { deviceMemory = 8, connection } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  let saved = false;
  try { saved = sessionStorage.getItem(KEY) === '1'; } catch { /* Not remembered. */ }
  if (saved || deviceMemory <= 4 || connection?.saveData || new URLSearchParams(location.search).has(KEY)) goLight();
}
