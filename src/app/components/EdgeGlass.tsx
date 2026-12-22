import { useEffect, useRef } from 'react';
import { frameWatch } from '../light';
import { getGlassEngine, type GlassView } from '../liquid-glass/engine';

/** How far in from each side the glass bends, as a share of the screen: a little over the card at rest, where it hardly does. */
const DEPTH = .14;

/** Draws a card as it is on the page now: its picture, and its two lines below. */
function drawCard(to: CanvasRenderingContext2D, card: HTMLElement, left: number, top: number) {
  const box = card.getBoundingClientRect();
  const scale = box.width / card.offsetWidth;
  const picture = card.querySelector('img')!;
  const frame = picture.getBoundingClientRect();
  to.save();
  to.translate(frame.left - left, frame.top - top);
  to.beginPath();
  to.roundRect(0, 0, frame.width, frame.height, 28 * scale);
  to.fillStyle = '#ececea';
  to.fill();
  to.clip();
  if (picture.complete && picture.naturalWidth) {
    // As `object-fit: cover` from the top.
    const fit = Math.max(frame.width / picture.naturalWidth, frame.height / picture.naturalHeight);
    const width = picture.naturalWidth * fit;
    to.drawImage(picture, (frame.width - width) / 2, 0, width, picture.naturalHeight * fit);
  }
  // (The half of the line outside the picture is clipped.)
  to.strokeStyle = '#ececea';
  to.lineWidth = 2 * scale;
  to.stroke();
  to.restore();
  to.textBaseline = 'middle';
  for (const line of card.querySelectorAll<HTMLElement>('strong, strong ~ span:last-child')) {
    const at = line.getBoundingClientRect();
    const { color, fontWeight, fontSize, fontFamily } = getComputedStyle(line);
    to.fillStyle = color;
    to.font = `${fontWeight} ${parseFloat(fontSize) * scale}px ${fontFamily}`;
    to.fillText(line.textContent!, at.left - left, at.top - top + at.height / 2);
  }
}

/**
 * On phones: one sheet of glass over the row of cards before it. It bends most at the sides of the
 * screen and less and less inwards, so a card curves as it comes in and goes out. The row scrolls
 * by itself; the glass draws all of it, as strips at the sides would lag behind the cards they cut.
 */
export default function EdgeGlass() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const row = canvas.previousElementSibling as HTMLElement;
    const cards = [...row.querySelectorAll<HTMLElement>('.index-row')];
    const engine = getGlassEngine();
    const ctx = canvas.getContext('2d');
    const phone = matchMedia('(max-width: 640px)');
    if (!engine || !ctx) return;

    const view: GlassView = {
      canvas, ctx, dirty: true, visible: true,
      step: () => false,
      lens: () => {
        if (!phone.matches) return null;
        const { top, width, height } = row.getBoundingClientRect();
        const depth = width * DEPTH;
        return {
          left: 0, top, width, height, unit: 1,
          // (Its ends are past the row's: it bends at the sides only.)
          cx: width / 2, cy: height / 2, hx: width / 2, hy: height / 2 + depth, radius: depth, bodyX: 0,
          bevel: 12, shadow: 0, shadowSoftness: 1, shadowOffset: 0, strength: 0,
          color: [1, 1, 1], surface: [1, 1, 1], edgeClear: 0,
          refraction: {
            paint: (back) => {
              back.fillStyle = '#fdfdfc';
              back.fillRect(0, 0, width, height);
              for (const card of cards) {
                const box = card.getBoundingClientRect();
                if (box.right > 0 && box.left < width) drawCard(back, card, 0, top);
              }
            },
            refract: 0, magnify: 0, dispersion: 0, blurCenter: 0, blurEdge: 0, frost: 0,
            bezel: { depth, bend: depth * .55, split: .04 },
          },
          cursorLight: false, screenX: width / 2, screenY: top + height / 2,
        };
      },
      lost: () => {},
    };

    const listening = new AbortController();
    const look = () => { view.repaint = true; engine.wake(); };
    const frame = frameWatch();
    row.addEventListener('scroll', () => { frame(); look(); }, { passive: true, signal: listening.signal });
    row.addEventListener('load', look, { capture: true, signal: listening.signal });
    const resize = new ResizeObserver(() => { view.dirty = true; engine.wake(); });
    resize.observe(row);
    engine.add(view);
    return () => {
      listening.abort();
      resize.disconnect();
      engine.remove(view);
    };
  }, []);

  return <canvas ref={ref} className="edge-glass" aria-hidden="true" />;
}
