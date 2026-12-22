import { useEffect, useRef } from 'react';
import { getGlassEngine, type GlassView } from '../liquid-glass/engine';

/** How far the glass comes in from each side, as a share of the screen: up to the card at rest. */
const WIDTH = .12;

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
 * On phones: glass along both sides of the row of cards before it, which bends each card as it
 * comes in and goes out. The row scrolls by itself; the glass only looks at where its cards are.
 */
export default function EdgeGlass() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const row = ref.current!.previousElementSibling as HTMLElement;
    const cards = [...row.querySelectorAll<HTMLElement>('.index-row')];
    const engine = getGlassEngine();
    const phone = matchMedia('(max-width: 640px)');
    if (!engine) return;

    const views = [...ref.current!.querySelectorAll('canvas')].map((canvas, side): GlassView => ({
      canvas, ctx: canvas.getContext('2d')!, dirty: true, visible: true,
      step: () => false,
      lens: () => {
        if (!phone.matches) return null;
        const { top, height } = row.getBoundingClientRect();
        const width = Math.round(innerWidth * WIDTH);
        const left = side ? innerWidth - width : 0;
        return {
          left, top, width, height, unit: width / 60,
          // Half of it is past the side of the screen, and its ends past the row's: only its edge shows.
          cx: side ? width : 0, cy: height / 2, hx: width, hy: height / 2 + width, radius: width, bodyX: 0,
          bevel: 12, shadow: 0, shadowSoftness: 1, shadowOffset: 0, strength: 0,
          color: [1, 1, 1], surface: [1, 1, 1], edgeClear: 0,
          refraction: {
            paint: (back) => {
              back.fillStyle = '#fdfdfc';
              back.fillRect(0, 0, width, height);
              for (const card of cards) {
                const box = card.getBoundingClientRect();
                if (box.right > left && box.left < left + width) drawCard(back, card, left, top);
              }
            },
            refract: 0, magnify: 0, dispersion: 0, blurCenter: 0, blurEdge: 0, frost: 0,
            bezel: { depth: width, bend: width * .8, split: .03, shine: .6 },
          },
          cursorLight: false, screenX: side ? innerWidth : 0, screenY: top + height / 2,
        };
      },
      lost: () => {},
    }));

    const look = () => {
      for (const view of views) view.repaint = true;
      engine.wake();
    };
    const listening = new AbortController();
    row.addEventListener('scroll', look, { passive: true, signal: listening.signal });
    row.addEventListener('load', look, { capture: true, signal: listening.signal });
    const resize = new ResizeObserver(() => { for (const view of views) view.dirty = true; engine.wake(); });
    resize.observe(row);
    for (const view of views) engine.add(view);
    return () => {
      listening.abort();
      resize.disconnect();
      for (const view of views) engine.remove(view);
    };
  }, []);

  return <div ref={ref} className="edge-glass" aria-hidden="true"><canvas /><canvas /></div>;
}
