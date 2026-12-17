import * as first from './liquid-glass/glass-sweep';
// The same upstream file again, under a query: Vite loads a module once per query, so each of these
// is an instance of its own, with its own wave. glass-sweep plays one wave at a time and says no
// while it plays (about 4 s); with several, a link pressed while a wave is still out turns the
// page behind a new one at once, and the waves cross the screen together.
// @ts-expect-error: the same module as `first`, under a query TypeScript cannot resolve
import * as second from './liquid-glass/glass-sweep.ts?wave=2';
// @ts-expect-error: as above
import * as third from './liquid-glass/glass-sweep.ts?wave=3';
// @ts-expect-error: as above
import * as fourth from './liquid-glass/glass-sweep.ts?wave=4';

type Sweep = typeof first;
const pool = [first, second, third, fourth] as Sweep[];
type Options = Parameters<Sweep['sweepPage']>[0];

export const sweepFrom = first.sweepFrom;

// Each wave's canvas is a layer of its page turn of its own (view-transition-name: sweep-band, by
// its data-sweep-band). The browser refuses a turn where two have that name, so only the canvas
// of the wave turning now keeps it: one appended (a wave turning) takes it from the others, which
// go on drawing over the page, outside any turn.
const bands = new Set<Element>();
if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
  new MutationObserver((records) => {
    for (const record of records) for (const node of record.addedNodes) {
      if (!(node instanceof HTMLCanvasElement) || !(node.hasAttribute('data-sweep-band') || bands.has(node))) continue;
      bands.add(node);
      for (const other of bands) if (other !== node) other.removeAttribute('data-sweep-band');
      node.setAttribute('data-sweep-band', '');
    }
  }).observe(document.body, { childList: true });
}

/** The view transition of a wave still turning its page: the browser runs one at a time. */
const turning = () => document.documentElement.hasAttribute('data-sweep');

/**
 * Turns the page behind a wave from the first instance that is free. A wave whose page is still
 * turning is ended first (a press, a scroll or a key ends it, as glass-sweep has it: a real press
 * already has), so that its transition and this one do not overlap. False when none can play.
 */
export async function sweepPage(options: Options): Promise<boolean> {
  if (turning()) {
    dispatchEvent(new Event('wheel'));
    for (let i = 0; i < 20 && turning(); i++) await new Promise(requestAnimationFrame);
  }
  for (const sweep of pool) if (sweep.sweepPage(options)) return true;
  return false;
}
