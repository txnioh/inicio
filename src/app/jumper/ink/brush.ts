/** Reduced-order wet brush: inertial filaments, compliant contact and Coulomb friction.
 * Not a fluid solver: ink absorption is a phenomenological paper model. Units are metres/N/s. */
export type Vec = [number, number, number];
export type Sample = { x: number; y: number; p: number; t: number };
export type Stroke = Sample[];
export type BrushSettings = { pressure: number; stiffness: number; ink: number; speed: number };
export const defaults: BrushSettings = { pressure: 1, stiffness: .4, ink: .85, speed: 1.8 };
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const hairCount = 61;
export type Paper = { x: number; y: number; z: number; size: number; angle: number };
/** World XY to sheet coordinates (metres from the centre, +v towards the top of the drawing). */
export function onPaper(paper: Paper, x: number, y: number): [number, number] {
  const c = Math.cos(paper.angle), s = Math.sin(paper.angle), dx = x - paper.x, dy = y - paper.y;
  return [c * dx + s * dy, -s * dx + c * dy];
}
const within = (paper: Paper, x: number, y: number) => { const [u, v] = onPaper(paper, x, y); return Math.abs(u) <= paper.size / 2 && Math.abs(v) <= paper.size / 2; };
export type Hair = { u: number; v: number; length: number; x: number; y: number; z: number; vx: number; vy: number; wet: number; contact: boolean; oldX: number; oldY: number; normal: number; idealZ: number };
export class Brush {
  hairs: Hair[] = [];
  force: Vec = [0, 0, 0];
  center: Vec = [0, 0, 0];
  moment: Vec = [0, 0, 0];
  contacts = 0;
  speed = 0;
  constructor() {
    for (let i = 0; i < hairCount; i++) {
      const r = Math.sqrt(i / (hairCount - 1)), a = i * 2.399963229728653;
      this.hairs.push({ u: r * Math.cos(a), v: r * Math.sin(a), length: .026 - .0045 * r ** 1.8,
        x: 0, y: 0, z: 1, vx: 0, vy: 0, wet: 1, contact: false, oldX: 0, oldY: 0, normal: 0, idealZ: 1 });
    }
  }
  refill() { for (const h of this.hairs) h.wet = 1; }
  reset() { for (const h of this.hairs) { h.z = 1; h.vx = h.vy = 0; h.contact = false; h.normal = 0; h.idealZ = 1; h.wet = 1; } }
  step(root: Vec, basis: number[], paper: Paper, dt: number, settings: BrushSettings) {
    this.force = [0, 0, 0]; this.center = [0, 0, paper.z]; this.moment = [0, 0, 0]; this.contacts = 0; this.speed = 0;
    for (const h of this.hairs) {
      // The tuft fans out under compression; a pointed tip becomes a broad belly.
      const compression = Math.max(0, paper.z - root[2] + basis[8] * h.length);
      const spread = .00065 + Math.min(.007, compression * .8);
      const ix = root[0] - basis[2] * h.length + spread * (basis[0] * h.u + basis[1] * h.v);
      const iy = root[1] - basis[5] * h.length + spread * (basis[3] * h.u + basis[4] * h.v);
      const iz = root[2] - basis[8] * h.length + spread * (basis[6] * h.u + basis[7] * h.v);
      const inside = within(paper, ix, iy);
      const penetration = inside ? Math.max(0, paper.z - iz) : 0;
      const verticalSpeed = h.idealZ === 1 ? 0 : (iz - h.idealZ) / dt;
      h.idealZ = iz;
      const normal = penetration > 0 ? clamp(penetration * 2.4 * settings.stiffness - verticalSpeed * .003, 0, .035) : 0;
      h.normal = normal;
      const k = 1.3 * settings.stiffness, mass = .000003, damping = .0018;
      if (h.z === 1) { h.x = ix; h.y = iy; }
      const wasContact = h.contact;
      h.oldX = h.x; h.oldY = h.y;
      const fx = k * (ix - h.x), fy = k * (iy - h.y), pull = Math.hypot(fx, fy);
      const friction = .18 * normal;
      if (wasContact && normal > 0 && pull < friction && Math.hypot(h.vx, h.vy) < .001) {
        h.vx = h.vy = 0;
      } else {
        const resistance = Math.min(.95, friction / Math.max(pull, 1e-9));
        const denominator = 1 + dt * damping / mass + dt * dt * k / mass;
        h.vx = (h.vx + dt * fx * (1 - resistance) / mass) / denominator;
        h.vy = (h.vy + dt * fy * (1 - resistance) / mass) / denominator;
        h.x += h.vx * dt; h.y += h.vy * dt;
      }
      h.z = penetration > 0 ? paper.z : iz;
      h.contact = normal > .00015 && within(paper, h.x, h.y);
      if (!wasContact) { h.oldX = h.x; h.oldY = h.y; }
      if (h.contact) {
        const speed = Math.hypot(h.vx, h.vy);
        const mu = .2 * normal;
        this.force[0] -= mu * h.vx / Math.max(speed, .002);
        this.force[1] -= mu * h.vy / Math.max(speed, .002);
        this.force[2] += normal;
        this.center[0] += h.x * normal; this.center[1] += h.y * normal;
        this.contacts++; this.speed += speed;
        h.wet = Math.max(.03, h.wet - speed * dt * .85);
      }
    }
    this.speed /= Math.max(1, this.contacts);
    if (this.force[2] > 0) {
      this.center[0] /= this.force[2]; this.center[1] /= this.force[2];
      for (const h of this.hairs) if (h.contact) {
        const dx = h.x - this.center[0], dy = h.y - this.center[1];
        this.moment[0] += dy * h.normal; this.moment[1] -= dx * h.normal;
        const speed = Math.max(.002, Math.hypot(h.vx, h.vy));
        this.moment[2] += (dy * h.vx - dx * h.vy) * .2 * h.normal / speed;
      }
    }
  }
}

/** Fixed distance samples retain stroke order and pen pressure; never join separate strokes. */
export function resample(stroke: Stroke, spacing = .004): Stroke {
  if (!stroke.length) return [];
  const result: Stroke = [{ ...stroke[0] }];
  for (let i = 1; i < stroke.length; i++) {
    const a = stroke[i - 1], b = stroke[i];
    const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / spacing));
    for (let j = 1; j <= count; j++) {
      if (j === count) { result.push({ ...b }); continue; }
      const t = j / count;
      result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, p: a.p + (b.p - a.p) * t, t: a.t + (b.t - a.t) * t });
    }
  }
  return result;
}

/** Draw only physical filament contacts, never the requested path. */
export function deposit(ctx: CanvasRenderingContext2D, brush: Brush, paper: Paper, settings: BrushSettings, dt: number) {
  const scale = ctx.canvas.width / paper.size;
  ctx.lineCap = 'round';
  for (let i = 0; i < brush.hairs.length; i++) {
    const h = brush.hairs[i];
    if (!h.contact) continue;
    const [u, v] = onPaper(paper, h.x, h.y), [oldU, oldV] = onPaper(paper, h.oldX, h.oldY);
    const x = u * scale + ctx.canvas.width / 2, y = -v * scale + ctx.canvas.height / 2;
    const oldX = oldU * scale + ctx.canvas.width / 2, oldY = -oldV * scale + ctx.canvas.height / 2;
    const grain = .65 + .35 * Math.sin(Math.floor(x * 1.7) * 12.9898 + Math.floor(y * 1.7) * 78.233 + i);
    ctx.strokeStyle = `rgba(24,27,25,${clamp(settings.ink * h.wet * grain * dt * 190, .01, .6)})`;
    ctx.lineWidth = (.00016 + settings.ink * .00018) * scale;
    ctx.beginPath(); ctx.moveTo(oldX, oldY); ctx.lineTo(x, y); ctx.stroke();
    // Small wet footprints accumulate while stationary; slower marks darken naturally.
    if (Math.hypot(x - oldX, y - oldY) < .05) {
      ctx.fillStyle = `rgba(24,27,25,${settings.ink * h.wet * dt * 12})`;
      ctx.beginPath(); ctx.ellipse(x, y, .6 + settings.ink, .45 + settings.ink, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export type Example = 'yong' | 'shan' | 'bamboo';
/** Chinese model characters in brush order. Each stroke is a list of runs that meet at sharp turns
 * (折, 钩); runs are Chaikin-smoothed separately so turns stay crisp. Pressure follows 起笔, 行笔, 收笔. */
export function example(kind: Example): Stroke[] {
  const smooth = (run: number[][]) => {
    let points = run;
    for (let n = 0; n < 3; n++) points = [points[0], ...points.slice(0, -1).flatMap((a, i) => { const b = points[i + 1]; return [a.map((v, k) => v * .75 + b[k] * .25), a.map((v, k) => v * .25 + b[k] * .75)]; }), points[points.length - 1]];
    return points;
  };
  const stroke = (...runs: number[][][]): Stroke => runs.flatMap((run, r) => smooth(run).slice(r ? 1 : 0)).map(([x, y, p], i) => ({ x, y, p, t: i * 24 }));
  // 永: the eight principles of Yong, the classic exercise containing every basic stroke.
  if (kind === 'yong') return [
    stroke([[.47,.1,.35],[.51,.13,.7],[.54,.17,.85],[.52,.19,.5]]),
    stroke([[.33,.28,.55],[.43,.27,.5],[.53,.255,.55],[.57,.26,.9]], [[.57,.26,.9],[.565,.42,.65],[.56,.62,.65],[.56,.82,.75],[.55,.88,.8]], [[.55,.88,.8],[.5,.85,.4],[.46,.81,.1]]),
    stroke([[.2,.44,.5],[.3,.43,.5],[.4,.42,.85]], [[.4,.42,.85],[.36,.5,.6],[.28,.6,.4],[.16,.7,.1]]),
    stroke([[.8,.33,.75],[.74,.4,.6],[.67,.47,.4],[.61,.51,.15]]),
    stroke([[.62,.46,.3],[.68,.55,.45],[.75,.65,.7],[.82,.75,.95],[.87,.8,.8],[.94,.82,.15]]),
  ];
  if (kind === 'shan') return [
    stroke([[.5,.14,.6],[.5,.3,.55],[.5,.55,.6],[.5,.77,.7]]),
    stroke([[.22,.36,.65],[.22,.55,.55],[.22,.8,.85]], [[.22,.8,.85],[.5,.8,.55],[.79,.795,.6]]),
    stroke([[.79,.33,.65],[.79,.55,.55],[.79,.84,.75],[.79,.88,.25]]),
  ];
  // 墨竹: stalk painted node by node, then tapering leaves.
  return [
    stroke([[.45,.92,.75],[.455,.81,.6],[.46,.71,.8]]), stroke([[.46,.69,.75],[.465,.57,.6],[.47,.46,.8]]),
    stroke([[.47,.44,.75],[.475,.33,.6],[.48,.24,.8]]), stroke([[.48,.22,.7],[.485,.14,.55],[.49,.07,.3]]),
    stroke([[.49,.45,.4],[.58,.4,.9],[.68,.36,.6],[.77,.33,.1]]), stroke([[.49,.47,.4],[.58,.5,.85],[.66,.53,.5],[.72,.56,.1]]),
    stroke([[.47,.25,.4],[.39,.21,.85],[.31,.19,.5],[.24,.18,.1]]), stroke([[.47,.27,.4],[.39,.31,.8],[.33,.34,.45],[.27,.37,.1]]),
  ];
}
