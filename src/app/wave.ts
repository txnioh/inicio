import * as first from './liquid-glass/glass-sweep';
// glass-sweep plays one wave at a time. Each query is another instance of the same file, so a new
// wave can leave while others are still crossing the screen.
import * as second from './liquid-glass/glass-sweep.ts?wave2';
import * as third from './liquid-glass/glass-sweep.ts?wave3';
import * as fourth from './liquid-glass/glass-sweep.ts?wave4';

const waves: (typeof first)[] = [first, second, third, fourth];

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
    // (False where a wave cannot play, as under reduced motion: the change is just made.)
    if (!waves.some(({ sweepPage }) => sweepPage({ at, from: 'center', colors: look.colors, tune: { wave: look.wave }, work, change: turn }))) void turn();
  });
