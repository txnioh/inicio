import * as first from './liquid-glass/glass-sweep';
import { goLight, isLight } from './light';

const waves: (typeof first)[] = [first];

/**
 * glass-sweep plays one wave at a time. Each query is another instance of the same file, so a new
 * wave can leave while others are still crossing the screen. (Loaded once the first has arrived.)
 */
export const loadMoreWaves = async () => {
  waves.push(...await Promise.all([
    import('./liquid-glass/glass-sweep.ts?wave2'), import('./liquid-glass/glass-sweep.ts?wave3'), import('./liquid-glass/glass-sweep.ts?wave4'),
  ]));
};

/** Once a wave has crossed: if half its frames came later than 25 a second would, the site goes light. */
function watch() {
  const start = performance.now();
  let last = start, count = 0, late = 0;
  requestAnimationFrame(function next() {
    const now = performance.now();
    count++;
    if (now - last > 40) late++;
    last = now;
    if (now - start < 1400) requestAnimationFrame(next);
    else if (late > count / 2 && !document.hidden) goLight();
  });
}

/** In light mode: the browser opens the new page in a circle from the same point. */
function open(at: { x: number; y: number }, turn: () => Promise<void>) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return void turn();
  document.documentElement.style.setProperty('--at', `${at.x}px ${at.y}px`);
  document.startViewTransition(turn).ready.catch(() => {});
}

/** How the waves look: numbers over liquid-glass's own, and four colours or its palette. /wave edits it live. */
export const look: { wave: first.SweepWave; colors: string[] | null } = {
  wave: {
    travel: 1.4, anticipation: .5, pull: 60,
    amplitude: 90, lensWidth: 95, swell: 4, aberration: .15, blur: 30, blurBehind: 145,
    strength: 0, lead: 170, tail: 70,
    rimStrength: .95, rimFade: .3, hairlineOpacity: .2,
    particleCount: 41, particleSize: 1.4, particleReach: 75, particleLife: 3.9,
  },
  colors: null,
};

/** Once `work` is done, opens a wave at a point and makes `change` behind it. Resolves when the change is made. */
export const wave = <T>(at: { x: number; y: number }, work: Promise<T>, change: (result: T) => void) =>
  new Promise<void>((resolve, reject) => {
    const turn = () => work.then(change).then(resolve, reject);
    work.catch(reject);
    document.activeViewTransition?.skipTransition();
    if (isLight()) return open(at, turn);
    // (False where a wave cannot play, as under reduced motion: the change is just made.)
    if (!waves.some(({ sweepPage }) => sweepPage({ at, from: 'center', colors: look.colors, tune: { wave: look.wave }, work, change: turn }))) void turn();
    else void work.then(watch, () => {});
  });
