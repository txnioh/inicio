// node --experimental-strip-types scripts/render-identity.mjs
// Draws the favicons, the touch icon and the social preview from the pixel robot.
// Rendering packages stay out of the app bundle.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modules = process.env.INK_RENDER_NODE_MODULES ||
  '/Users/txnio/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const require = createRequire(path.join(modules, '../package.json'));
const sharp = require('sharp');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
GlobalFonts.registerFromPath(path.join(root, 'public/fonts/GeistVF.woff'), 'Geist');
const publicDir = path.join(root, 'public');
const out = path.join(root, 'out/identity');
await fs.mkdir(out, { recursive: true });

// The robot wears its Santa hat by the date it is loaded on; the identity is for all year.
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(2026, 5, 15); }
};
const { drawFace, W, H } = await import('../src/app/robot/sprites.ts');
const { drawBubbleBox, layoutBubble } = await import('../src/app/robot/pixelFont.ts');
globalThis.Date = RealDate;

const paper = '#fdfdfc';
const screen = '#484846';
const shine = '#5c5c59';

// The face on a 16×16 grid, one art pixel per pixel of the smallest icon: a little taller
// than on the page, to fill the square, and with
// its eyes further apart, so they do not read as a pause button. Its light outline only shows
// on dark tabs.
const GRID = 16;
const BODY = { x: 1, y: 2, w: 14, insets: [3, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 3] };
const rects = [
  ...BODY.insets.flatMap((inset, j) => {
    const [x, y, w] = [BODY.x + inset, BODY.y + j, BODY.w - inset * 2];
    return [[x - 1, y, w + 2, 1, paper], [x, y - 1, w, 3, paper]];
  }),
  ...BODY.insets.map((inset, j) => [BODY.x + inset, BODY.y + j, BODY.w - inset * 2, 1, screen]),
  [4, 3, 3, 1, shine],
  [4, 6, 2, 4, paper],
  [10, 6, 2, 4, paper],
];

// `margin` art pixels of paper around the robot, for the touch icon.
function icon(size, margin = 0) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const scale = size / (GRID + margin * 2);
  if (margin) { ctx.fillStyle = paper; ctx.fillRect(0, 0, size, size); }
  for (const [x, y, w, h, color] of rects) {
    ctx.fillStyle = color;
    ctx.fillRect((x + margin) * scale, (y + margin) * scale, w * scale, h * scale);
  }
  return canvas.toBuffer('image/png');
}

const paths = [paper, screen, shine].map(color => {
  const d = color === paper
    ? [rects.filter(r => r[4] === paper).slice(0, -2), rects.slice(-2)]
    : [rects.filter(r => r[4] === color)];
  return d.map(list => `<path fill="${color}" d="${list.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h-${w}z`).join('')}"/>`);
});
const [[outline, eyes], [body], [gleam]] = paths;
await fs.writeFile(path.join(publicDir, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}" shape-rendering="crispEdges"><title>txnio</title>${outline}${body}${gleam}${eyes}</svg>\n`);

const sizes = [16, 32, 48];
const pngs = sizes.map(size => icon(size));
await fs.writeFile(path.join(publicDir, 'favicon-16x16.png'), pngs[0]);
await fs.writeFile(path.join(publicDir, 'favicon-32x32.png'), pngs[1]);
const header = Buffer.alloc(6 + pngs.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(pngs.length, 4);
let offset = header.length;
pngs.forEach((png, i) => {
  const entry = 6 + i * 16;
  header[entry] = header[entry + 1] = sizes[i];
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(png.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += png.length;
});
await fs.writeFile(path.join(publicDir, 'favicon.ico'), Buffer.concat([header, ...pngs]));
await fs.writeFile(path.join(publicDir, 'apple-touch-icon.png'), icon(180, 2));

// The social preview: the footer robot, large, winking hello beside the name.
const preview = createCanvas(1200, 630);
const ctx = preview.getContext('2d');
ctx.fillStyle = paper;
ctx.fillRect(0, 0, 1200, 630);
ctx.fillStyle = '#20201e';
ctx.font = '500 84px Geist';
ctx.fillText('Antonio J.', 76, 290);
ctx.fillText('Gonzalez', 76, 382);
ctx.fillStyle = '#77736e';
ctx.font = '400 30px Geist';
ctx.fillText('txnio', 80, 178);
ctx.fillText('Software, interfaces, and experiments.', 80, 452);

// One size of art pixel for the robot and its bubble, as on the page.
function pixelArt(w, h, scale, x, y, draw) {
  const art = createCanvas(w, h);
  draw(art.getContext('2d'));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, x, y, w * scale, h * scale);
}
const SCALE = 24;
// Winking, the body is 14×8, centred at 17 and standing on row 20.
const centre = 900;
const ground = 456;
pixelArt(W, H, SCALE, centre - 17 * SCALE, ground - 20 * SCALE, art => drawFace(art, 'play:wink', 10));
// The bubble sits over the head, clear of the wink's sparkle.
const bubble = layoutBubble('ey, qué pasa', 80);
const BUBBLE_SCALE = 6;
pixelArt(bubble.w, bubble.h, BUBBLE_SCALE, centre + 5 * SCALE - bubble.w * BUBBLE_SCALE, ground - 9 * SCALE - bubble.h * BUBBLE_SCALE,
  art => drawBubbleBox(art, bubble, 0, 0, Infinity));

const previewPng = preview.toBuffer('image/png');
await fs.writeFile(path.join(publicDir, 'social-preview.png'), previewPng);
await sharp(previewPng).webp({ lossless: true }).toFile(path.join(publicDir, 'social-preview.webp'));

// A proof of the icons at tab sizes on light and dark, with the touch icon.
const proof = createCanvas(800, 300);
const p = proof.getContext('2d');
p.imageSmoothingEnabled = false;
for (const [row, background] of ['#ffffff', '#202124'].entries()) {
  p.fillStyle = background;
  p.fillRect(0, row * 150, 600, 150);
  for (const [i, x] of [40, 90, 160].entries()) p.drawImage(await loadImage(pngs[i]), x, row * 150 + 75 - sizes[i] / 2);
  p.drawImage(await loadImage(await sharp(path.join(publicDir, 'favicon.svg'), { density: 576 }).resize(128, 128).png().toBuffer()), 260, row * 150 + 11);
}
p.fillStyle = '#9aa7b5';
p.fillRect(600, 0, 200, 300);
p.drawImage(await loadImage(icon(180, 2)), 610, 60);
await fs.writeFile(path.join(out, 'identity-proof.png'), proof.toBuffer('image/png'));
console.log('Generated the SVG/ICO/PNG favicons, touch icon and 1200 × 630 social preview.');
