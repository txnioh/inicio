import * as THREE from 'three';

// Jumper's face as pixel art on its display: a 40 × 14 LED matrix, redrawn at
// 24 steps a second so every move lands on whole pixels. Expressions change
// frame by frame (lids close, the shape swaps while closed, lids open), never
// by fading. The face animates itself on render (idle blinks and glances), so
// any page that draws the robot gets it; a page can also drive it with
// look(), focus(), wake() and celebrate().

const W = 40, H = 14, LED = 6, STEP = 1 / 24;
const EYES = [8.5, 31.5], MID = 7;
const HAPPY = ['..####..', '.##..##.', '##....##', '#......#'];
type Shape = 'round' | 'happy';
type Frame = { lid: number; shape?: Shape };
const BLINK: Frame[] = [{ lid: .55 }, { lid: .15 }, { lid: 0 }, { lid: 0 }, { lid: .3 }, { lid: .7 }, { lid: 1 }];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class PixelFace {
  readonly mesh: THREE.Mesh;
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private grid = new Uint8Array(W * H);
  private drawn = '';
  private clock = 0;
  private steps = 0;
  private lid = 1;
  private shape: Shape = 'round';
  private queue: Frame[] = [];
  private gaze = new THREE.Vector2();
  private target = new THREE.Vector2();
  private lookedAt = -9;
  private wanderAt = 0;
  private focusing = false;
  private squint = 0;
  private nextBlink = 0;
  private happyUntil = 0;
  private sparkleFrom = 0;

  constructor(private colours: { eye: string; glint: string; off: string }) {
    this.canvas.width = W * LED; this.canvas.height = H * LED;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    // Crisp LEDs up close; from afar the mipmaps average the gaps away instead of shimmering in moiré.
    this.texture.magFilter = THREE.NearestFilter; this.texture.minFilter = THREE.LinearMipmapLinearFilter; this.texture.anisotropy = 4;
    const material = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, toneMapped: false, depthWrite: false });
    material.addEventListener('dispose', () => this.texture.dispose());
    // The display plane: +X out of the glass, +Y up, +Z across (texture u runs towards -Z).
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(W * .00185, H * .00185).rotateY(Math.PI / 2), material);
    this.mesh.onBeforeRender = () => this.update(performance.now() / 1000);
    this.draw();
  }

  /** Where to look, -1…1 on each axis of the display (+x towards +Z, +y up). */
  look(x: number, y: number) { this.target.set(clamp(x, -1, 1), clamp(y, -1, 1)); this.lookedAt = this.clock; }
  focus(on: boolean) { this.focusing = on; }
  /** A double blink, as it starts a task. */
  wake() { if (this.shape === 'round') this.queue = [...BLINK, { lid: 1 }, { lid: 1 }, ...BLINK]; }
  /** Close, open as happy arcs (^ ^) with sparkles for `seconds`, then back. */
  celebrate(seconds: number) {
    this.happyUntil = this.clock + seconds; this.sparkleFrom = this.steps + 6;
    this.queue = [{ lid: .55 }, { lid: .15 }, { lid: 0 }, { lid: 0, shape: 'happy' }, { lid: .35 }, { lid: .75 }, { lid: 1.15 }, { lid: 1 }];
  }

  update(now: number) {
    if (!this.clock) this.clock = now;
    // Fixed steps; after a stall, skip ahead rather than replaying it.
    if (now - this.clock > .5) this.clock = now - STEP;
    while (now - this.clock >= STEP) { this.clock += STEP; this.step(); }
    this.draw();
  }

  private step() {
    this.steps++;
    if (this.queue.length) {
      const frame = this.queue.shift()!;
      this.lid = frame.lid; if (frame.shape) this.shape = frame.shape;
    } else if (this.shape === 'happy' && this.clock > this.happyUntil) {
      this.queue = [{ lid: .6 }, { lid: .2 }, { lid: 0, shape: 'round' }, { lid: 0 }, { lid: .4 }, { lid: .8 }, { lid: 1 }];
    } else if (this.shape === 'round' && this.clock > this.nextBlink) {
      if (this.nextBlink) this.queue = [...BLINK];
      this.nextBlink = this.clock + 2.6 + Math.random() * 3.4;
    }
    // Nobody is steering the gaze: small glances, held for a while.
    if (this.clock - this.lookedAt > 1.2 && this.clock > this.wanderAt) {
      this.target.set((Math.random() - .5) * .9, (Math.random() - .5) * .6);
      this.wanderAt = this.clock + 1.4 + Math.random() * 2.2;
    }
    // Eyes travel at most a quarter of their range per step: two or three frames per glance.
    const delta = this.target.clone().sub(this.gaze);
    if (delta.length() > .25) delta.setLength(.25);
    this.gaze.add(delta);
    this.squint = clamp(this.squint + (this.focusing && this.shape === 'round' ? .12 : -.12), 0, 1);
  }

  private draw() {
    const grid = this.grid; grid.fill(0);
    // The 10-row eye has two free rows above and one below inside the 14-row matrix.
    const dx = -Math.round(this.gaze.x * 3), dy = clamp(-Math.round(this.gaze.y * 2), -2, 1);
    const set = (x: number, y: number, v: number) => { if (x >= 0 && x < W && y >= 0 && y < H) grid[y * W + x] = Math.max(grid[y * W + x], v); };
    for (const [n, base] of EYES.entries()) {
      const left = Math.round(base - 4) + dx, outer = n === 0 ? 0 : 1;  // 8 px wide; outer = which side faces away
      if (this.shape === 'happy') {
        // ^ arcs: from the closed line, the arc rises row by row, overshoots a pixel and settles.
        const rows = this.lid < .2 ? 0 : this.lid < .5 ? 2 : this.lid < .9 ? 3 : 4, lift = this.lid > 1.05 || (this.lid >= 1 && this.steps % 18 < 9) ? 1 : 0;
        if (!rows) { for (let x = 0; x < 8; x++) set(left + x, MID + dy, 1); continue; }
        HAPPY.slice(4 - rows).forEach((row, r) => [...row].forEach((c, x) => { if (c === '#') set(left + x, MID + 1 + dy - lift - (rows - 1) + r, 1); }));
        continue;
      }
      // Lids close row by row to a single line; the corners stay cut while the eye is tall enough.
      const h = Math.max(1, Math.round(10 * clamp(this.lid, 0, 1))), top = Math.round(MID + .5 - h / 2) + dy;
      const cut = Math.round(this.squint * 3);
      for (let r = cut; r < h; r++) for (let x = 0; x < 8; x++) {
        const edge = x === 0 || x === 7;
        if (h >= 4 && edge && (r === 0 || r === h - 1)) continue;
        // Focus: a flat upper lid, a pixel lower towards the nose.
        if (this.squint > .5 && r === cut && (outer ? x < 3 : x > 4)) continue;
        set(left + x, top + r, 1);
      }
      // Glint: 2 × 2 in the upper outer corner while the eye is wide open.
      if (h >= 9 && this.squint < .3) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(left + (outer ? 5 : 1) + ox, top + 1 + oy, 2);
    }
    // Sparkles beside happy eyes: a four-point star that pulses 1 → 3 → 1 px, staggered.
    if (this.shape === 'happy' && this.lid >= 1) for (const [k, [sx, sy]] of [[2, 2], [37, 3]].entries()) {
      const phase = (this.steps - this.sparkleFrom + k * 7) % 16, r = [0, 1, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0][phase] ?? 0;
      if (r) { set(sx, sy, 3); for (let i = 1; i < r; i++) { set(sx + i, sy, 3); set(sx - i, sy, 3); set(sx, sy + i, 3); set(sx, sy - i, 3); } }
    }
    const key = grid.join('');
    if (key === this.drawn) return;
    this.drawn = key;
    const ctx = this.ctx, colours = [this.colours.off, this.colours.eye, this.colours.glint, this.colours.glint];
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      ctx.fillStyle = colours[grid[y * W + x]];
      ctx.fillRect(x * LED, y * LED, LED - 1, LED - 1);
    }
    this.texture.needsUpdate = true;
  }

  /** Debug and review: the matrix as text rows (. off, # eye, o glint, * sparkle). */
  rows() { return Array.from({ length: H }, (_, y) => Array.from(this.grid.slice(y * W, y * W + W), v => '.#o*'[v]).join('')); }
  /** Drive the face by hand at a given time (review sheets); returns the drawn canvas. */
  render(now: number) { this.update(now); return this.canvas; }
}
