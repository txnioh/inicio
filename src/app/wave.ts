import * as first from './liquid-glass/glass-sweep';
// glass-sweep plays one wave at a time. Each query is another instance of the same file, so a new
// wave can leave while others are still crossing the screen.
import * as second from './liquid-glass/glass-sweep.ts?wave2';
import * as third from './liquid-glass/glass-sweep.ts?wave3';
import * as fourth from './liquid-glass/glass-sweep.ts?wave4';

const waves: (typeof first)[] = [first, second, third, fourth];

/** Once `work` is done, opens a wave at a point and makes `change` behind it. Resolves when the change is made. */
export const wave = <T>(at: { x: number; y: number }, work: Promise<T>, change: (result: T) => void) =>
  new Promise<void>((resolve, reject) => {
    const turn = () => work.then(change).then(resolve, reject);
    work.catch(reject);
    document.activeViewTransition?.skipTransition();
    // (False where a wave cannot play, as under reduced motion: the change is just made.)
    if (!waves.some(({ sweepPage }) => sweepPage({ at, from: 'center', work, change: turn }))) void turn();
  });
