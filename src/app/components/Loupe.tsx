import { useEffect, useRef, type ReactNode } from 'react';
import { SPRINGS, clamp, getGlassEngine, stepSpring, type GlassView, type Spring } from '../liquid-glass/engine';

const RADIUS = 150;
/** Around the glass, for its shadow and its overshoot as it opens. */
const ROOM = 90;
const HALF = RADIUS + ROOM;
/** The shorter side of a picture, in lens widths: what is past 1 is there to move over. */
const ZOOM = 1.12;

const pictures = new Map<string, ImageBitmap | undefined>();

/** Fetches and decodes pictures off the main thread, once each, so a loupe opens on them at once. */
export function loadPictures(sources: string[]) {
  for (const source of sources) {
    if (pictures.has(source)) continue;
    pictures.set(source, undefined);
    fetch(source, { priority: 'low' }).then(response => response.blob()).then(createImageBitmap)
      .then(picture => pictures.set(source, picture), () => pictures.delete(source));
  }
}

const still = (x = 0): Spring => ({ x, v: 0 });

/**
 * A glass loupe over its children: pointing at (or focusing) an element with `data-loupe` opens it
 * on that picture, and moving across the element moves over the picture. It stands beside the
 * pointer with `beside`, on it without, and above a finger (not with `beside`, which leaves touch alone). Without WebGL2 there is no loupe.
 */
export default function Loupe({ beside = false, children }: { beside?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const root = canvas.parentElement!;
    const engine = getGlassEngine();
    const ctx = canvas.getContext('2d');
    if (!engine || !ctx) return;

    if (!beside || matchMedia('(hover: hover)').matches) loadPictures([...root.querySelectorAll<HTMLElement>('[data-loupe]')].map(({ dataset }) => dataset.loupe!));
    let picture: ImageBitmap | undefined;
    let last: ImageBitmap | undefined;
    /** 0 to 1, from the last picture to this one. */
    let turned = 1;
    const open = still();
    const x = still(), y = still(), panX = still(.5), panY = still(.5);
    const goal = { open: 0, x: 0, y: 0, panX: .5, panY: .5 };

    const draw = (to: CanvasRenderingContext2D, image: ImageBitmap | undefined, alpha: number) => {
      if (!image) return;
      const scale = (2 * RADIUS * ZOOM) / Math.min(image.width, image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      to.globalAlpha = alpha;
      to.drawImage(image, ROOM - clamp(panX.x) * (width - 2 * RADIUS), ROOM - clamp(panY.x) * (height - 2 * RADIUS), width, height);
    };

    const view: GlassView = {
      canvas, ctx, dirty: false, visible: true,
      step: (dt, reduced) => {
        turned = reduced ? 1 : Math.min(1, turned + dt * 6);
        const springs = [[open, goal.open, SPRINGS.press], [x, goal.x, SPRINGS.slide], [y, goal.y, SPRINGS.slide], [panX, goal.panX, SPRINGS.slide], [panY, goal.panY, SPRINGS.slide]] as const;
        let moving = turned < 1;
        for (const [spring, target, how] of springs) {
          if (reduced) Object.assign(spring, still(target));
          else if (stepSpring(spring, target, how, dt)) moving = true;
        }
        return moving;
      },
      lens: () => {
        if (open.x < .02) return null;
        const radius = RADIUS * Math.min(open.x, 1.15);
        return {
          left: x.x - HALF, top: y.x - HALF, width: 2 * HALF, height: 2 * HALF, unit: (2 * radius) / 120,
          cx: HALF, cy: HALF, hx: radius, hy: radius, radius, bodyX: 0,
          bevel: 12, shadow: .16, shadowSoftness: 18, shadowOffset: 8, strength: 1,
          color: [1, 1, 1], surface: [1, 1, 1], edgeClear: 0,
          refraction: {
            paint: (back) => {
              back.fillStyle = '#fdfdfc';
              back.fillRect(0, 0, 2 * HALF, 2 * HALF);
              draw(back, last, 1);
              draw(back, picture, turned);
            },
            refract: 0, magnify: 0, dispersion: 0, blurCenter: 0, blurEdge: 0, frost: 0,
            bezel: { depth: radius * .3, bend: radius * .22, split: .06, shine: 1 },
          },
          cursorLight: false, screenX: x.x, screenY: y.x,
        };
      },
      lost: () => {},
    };

    const close = () => { goal.open = 0; engine.wake(); };
    const look = (target: Element | null, px: number, py: number, finger = false) => {
      const element = target?.closest<HTMLElement>('[data-loupe]');
      if (!element) return close();
      const next = pictures.get(element.dataset.loupe!);
      if (next !== picture) { last = picture; picture = next; turned = 0; }
      const box = element.getBoundingClientRect();
      goal.panX = clamp((px - box.left) / box.width);
      goal.panY = clamp((py - box.top) / box.height);
      goal.x = clamp(px + (beside && !finger ? RADIUS + 36 : 0), RADIUS + 12, innerWidth - RADIUS - 12);
      goal.y = clamp(py - (finger ? RADIUS + 40 : 0), RADIUS + 12, innerHeight - RADIUS - 12);
      // Opening, it is there at once: only an open loupe travels.
      if (open.x < .02) { last = undefined; Object.assign(x, still(goal.x)); Object.assign(y, still(goal.y)); Object.assign(panX, still(goal.panX)); Object.assign(panY, still(goal.panY)); }
      goal.open = 1;
      engine.wake();
    };

    const listening = new AbortController();
    const on = <K extends keyof HTMLElementEventMap>(type: K, listener: (event: HTMLElementEventMap[K]) => void) => root.addEventListener(type, listener, { signal: listening.signal });
    // (A finger stays with the element it landed on: what is under it is asked for.)
    const point = (event: PointerEvent) => (beside && event.pointerType === 'touch') || look(document.elementFromPoint(event.clientX, event.clientY), event.clientX, event.clientY, event.pointerType === 'touch');
    on('pointerdown', point);
    on('pointermove', point);
    on('pointerleave', close);
    on('pointercancel', close);
    on('focusin', ({ target }) => {
      if (!(target instanceof Element) || !target.matches(':focus-visible')) return;
      const box = target.getBoundingClientRect();
      look(target, box.left + box.width / 2, box.top + box.height / 2);
    });
    on('focusout', close);
    engine.add(view);
    return () => { listening.abort(); engine.remove(view); };
  }, [beside]);

  return <div className="loupe">{children}<canvas ref={ref} aria-hidden="true" /></div>;
}
