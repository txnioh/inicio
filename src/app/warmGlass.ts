import { getGlassEngine, type GlassView } from './liquid-glass/engine';

const SIZE = 48;

/**
 * Draws a lens that is not on the page for half a second, over surroundings that change. A GPU
 * compiles a shader the first time it is drawn with, which on a first visit stopped the first
 * lens of the page for some 400 ms: here it happens while nothing moves.
 */
export function warmGlass() {
  const engine = getGlassEngine();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!engine || !ctx) return;
  let time = 0;
  const fill = (to: CanvasRenderingContext2D) => {
    to.fillStyle = time < .2 ? '#fff' : '#000';
    to.fillRect(-SIZE, -SIZE, 3 * SIZE, 3 * SIZE);
  };
  const view: GlassView = {
    canvas, ctx, dirty: true, visible: true,
    step: (dt) => {
      time += dt;
      view.dirty = true;
      if (time > .5) engine.remove(view);
      return time <= .5;
    },
    lens: () => ({
      left: 0, top: 0, width: SIZE, height: SIZE, unit: .3,
      cx: SIZE / 2, cy: SIZE / 2, hx: 16, hy: 16, radius: 16, bodyX: 0,
      bevel: 12, shadow: .1, shadowSoftness: 8, shadowOffset: 2, strength: 1,
      color: [1, 1, 1], surface: [1, 1, 1], edgeClear: 0,
      refraction: { paint: fill, refract: 20, magnify: .1, dispersion: .1, blurCenter: .3, blurEdge: 2, frost: 0 },
      reflection: { paint: fill, height: 32, live: true },
      cursorLight: false, screenX: 0, screenY: 0,
    }),
    lost: () => {},
  };
  engine.add(view);
  engine.wake();
}
