import * as T from 'three';
import { LIGHT, NOISE } from './light';

/** The people of the river. Their models, with bones, come from scripts/river/people.py; how they move is worked out here.
 * The motion is drawn after the adventure game the scene takes its style from: feet almost on one line, hips that lead and turn
 * against the shoulders, arms away from the body, hair and coat that arrive late. A foot on the ground is fixed to the world, so it
 * never slides, whether its owner walks, turns, sets off or stops. */
export type Rest = Record<string, number[]>;
export type Skeletons = { bones: string[]; rest: { w: Rest; m: Rest } };
type Sex = 'w' | 'm';
type Pose = 'walk' | 'stand' | 'talk' | 'phone' | 'hip' | 'sit' | 'crouch' | 'pole';
export type Person = {
  sex: Sex; pose: Pose; wear: string; hair: string; more?: string[]; size?: number;
  /** Where: on the ground in metres, or on a raft; and where to, for who stays. */
  at?: [number, number, number]; turn?: number; aboard?: T.Object3D; seat?: number;
  /** A closed path and the place on it, for who walks. */
  path?: T.Curve<T.Vector3>; start?: number; aside?: number; pace?: number;
  /** Where on the path to stop, as a part of it; which way to look there; and for how many seconds. */
  rests?: [number, number, number][];
  colors: { skin?: string; hair: string; top: string; inner: string; legs: string; shoes: string; trim: string; extra?: string; eyes?: string };
};

const SLOTS = 10;
const vertex = /* glsl */`
attribute vec4 joints, weights, data; attribute float who;
uniform highp sampler2D folk; uniform vec3 eye;
varying vec3 P, N, Q; varying float open, tone; flat varying int slot, row;
vec4 cell(int i){ return texelFetch(folk,ivec2(i,int(who+.5)),0); }
void main(){
  vec4 a=vec4(0.), b=vec4(0.), c=vec4(0.);
  for(int i=0;i<4;i++){ int j=int(joints[i]+.5)*3; float w=weights[i]; if(w>0.){ a+=cell(j)*w; b+=cell(j+1)*w; c+=cell(j+2)*w; } }
  vec4 p=vec4(position,1.); P=vec3(dot(a,p),dot(b,p),dot(c,p)); N=normalize(vec3(dot(a.xyz,normal),dot(b.xyz,normal),dot(c.xyz,normal)));
  row=int(who+.5); slot=int(data.x*255./20.+.5); open=data.y; tone=data.z*1.275; Q=position-vec3(0.,cell(CELLS+11).x,0.);
  #ifdef OUTLINE
    // The line round them: their back, a little larger. The face keeps only the finest.
    P+=N*min(.02,.00075*distance(P,eye)+.0009)*(slot==9?.6:1.);
  #endif
  #ifdef SHADOW
    vec4 g=cell(CELLS+12); float t=max(0.,P.y-(g.x*P.x+g.y*P.z+g.z))/max(.2,SUN.y-g.x*SUN.x-g.y*SUN.z); P-=SUN*t; P.y+=.015; if(g.w<.5) P.y=-99.;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const skinnedVertex = vertex.replace('void main(){', `const vec3 SUN=vec3(SUN_);\nvoid main(){`);
const fragment = /* glsl */`
uniform highp sampler2D folk; uniform sampler2D faces;
varying vec3 P, N, Q; varying float open, tone; flat varying int slot, row;
${NOISE}${LIGHT}
vec3 own(int i){ return texelFetch(folk,ivec2(CELLS+i,row),0).rgb; }
void main(){
  CUT(P)
  #ifdef OUTLINE
    vec3 c0=own(slot==9?0:slot); gl_FragColor=show(hazed(slot==0||slot==9?c0*vec3(.42,.20,.18):c0*c0*.4+vec3(.012,.009,.016),P),1.); return;
  #endif
  #ifdef SHADOW
    float dark=.50*sunny(P+vec3(0.,.12,0.),1.6)*smoothstep(150.,90.,distance(P,eye)); gl_FragColor=vec4(vec3(.05,.075,.10),dark); return;
  #endif
  SHADOWS_ONLY
  vec3 n=normalize(N), v=normalize(eye-P); if(!gl_FrontFacing&&slot!=1) n=-n;
  bool skin=slot==0||slot==9, hair=slot==1; vec3 c=own(skin?0:slot)*mix(1.,tone,hair?1.:.7); vec4 self=texelFetch(folk,ivec2(CELLS+11,row),0);
  float nv=max(0.,dot(n,v)), nl=dot(n,SUN), cast_=sunny(P+n*.05+SUN*.12,1.);
  // Two tones with a narrow step between them, as on a painted cel; folds and hollows fall into the shade first.
  float lit=smoothstep(-.02,.07,nl-.30*(1.-smoothstep(.30,.75,open)))*cast_;
  if(slot==9){
    // The face is lit as a whole: less by its bumps than by where it looks.
    vec2 q=vec2(Q.x/.18+.5,Q.y/.225); vec4 f=texture2D(faces,vec2((clamp(q.x,.01,.99)+self.y*2.+self.z)*.25,clamp(q.y,.01,.99)));
    float cheek=exp(-pow((abs(Q.x)-.046)/.016,2.)-pow((Q.y-.062)/.010,2.)); c=mix(c,c*vec3(1.,.70,.66),cheek*.42);
    vec3 iris=own(10); c=mix(c,vec3(.90,.88,.90),f.b); c=mix(c,mix(iris*.18,iris*1.5+.05,smoothstep(.35,1.,f.g)),smoothstep(.12,.30,f.g)); c=mix(c,mix(vec3(.035,.018,.025),own(1)*.35,.35),f.r);
  }
  float hollow=mix(1.,smoothstep(.0,.55,open),skin?.30:.55);
  vec3 shade=skin?vec3(.86,.62,.60):hair?vec3(.50,.47,.64):mix(vec3(.50,.51,.63),vec3(.62,.60,.70),.5+.5*n.y);
  vec3 glow=mix(shade*(.80+.20*hollow)*(.85+.15*cast_),skin?vec3(1.0,.955,.90):vec3(1.08,1.02,.93),lit); 
  if(hair){ // a bright ring that follows the crown as one walks round it
    float s=dot(n,normalize(v+vec3(0.,.75,0.))), ring=smoothstep(.90,.95,s)*smoothstep(1.005,.965,s); c+=(c*1.4+.03)*ring*(.35+.65*lit)*smoothstep(.45,.75,.5+.5*sin(atan(Q.x,Q.z)*46.)+.2)*.55;
    c*=mix(.80,1.06,smoothstep(.10,.6,open));
  }
  c*=glow;
  // Light that creeps round the edge, strongest against the sun.
  float edge=smoothstep(.62,.80,1.-nv)*(.25+.75*smoothstep(-.4,.6,nl+.35))*cast_*(.4+.6*max(0.,-dot(v,SUN)+.4)); c+=(c*1.1+.035)*edge*vec3(1.05,.95,.78)*(slot==9?.35:.8);
  gl_FragColor=show(hazed(c,P),1.);
}`;

/** Four faces side by side: a woman's and a man's, eyes open and closed. Red holds lines, green the iris, blue what is white. */
function drawFaces() {
  const S = 512, sheet = () => { const c = document.createElement('canvas'); c.width = S * 4; c.height = S; const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#000'; g.fillRect(0, 0, S * 4, S); g.lineCap = g.lineJoin = 'round'; return g; };
  const line = sheet(), iris = sheet(), white = sheet(), all = [line, iris, white];
  // In metres: x from the middle of the face, y up from the chin.
  const X = 1 / .18 * S, Y = 1 / .225 * S;
  for (let k = 0; k < 4; k++) for (const side of [-1, 1]) {
    const man = k > 1, closed = k % 2 === 1, px = (x: number) => (k + .5) * S + side * x * X, py = (y: number) => S - y * Y;
    const [a, b, low, top] = man ? [.0205, .0525, .0835, .1035] : [.0190, .0545, .0775, .1065], mid = (a + b) / 2, eye = (g: CanvasRenderingContext2D) => {
      g.beginPath(); g.moveTo(px(a), py(low + (top - low) * .42)); g.bezierCurveTo(px(a + .003), py(top - .001), px(mid - .002), py(top + .0025), px(mid + .006), py(top + .0005)); g.quadraticCurveTo(px(b - .002), py(top - .003), px(b), py(low + (top - low) * .52));
      g.quadraticCurveTo(px(b - .003), py(low + .003), px(mid + .005), py(low)); g.quadraticCurveTo(px(a + .006), py(low - .0005), px(a), py(low + (top - low) * .42)); g.closePath();
    };
    if (!closed) {
      white.fillStyle = '#d8d8d8'; eye(white); white.fill();
      for (const g of all) { g.save(); eye(g); g.clip(); }
      // The iris is tall and a little hidden above: dark on top, bright below, with a pupil and two lights.
      const cx = mid + .0005, cy = (low + top) / 2 - .0005, rx = man ? .0092 : .0112, ry = man ? .0118 : .0152, fill = iris.createLinearGradient(0, py(cy + ry), 0, py(cy - ry)); fill.addColorStop(0, '#5c5c5c'); fill.addColorStop(.45, '#828282'); fill.addColorStop(1, '#ffffff');
      iris.fillStyle = fill; iris.beginPath(); iris.ellipse(px(cx), py(cy), rx * X, ry * Y, 0, 0, 7); iris.fill(); iris.strokeStyle = '#4a4a4a'; iris.lineWidth = 7; iris.stroke();
      white.fillStyle = 'rgba(0,0,0,.35)'; white.fillRect(px(mid) - 80, py(top + .002), 160, .0065 * Y);
      line.fillStyle = 'rgba(255,0,0,.88)'; line.beginPath(); line.ellipse(px(cx), py(cy + .001), rx * .42 * X, ry * .48 * Y, 0, 0, 7); line.fill();
      for (const [dx, dy, r] of [[-.0042, .0062, .0034], [.0042, -.0066, .0019]]) for (const [g, style] of [[line, '#000'], [iris, '#000'], [white, '#fff']] as const) { g.fillStyle = style; g.beginPath(); g.ellipse(px(cx) + dx * X, py(cy + dy * (man ? .75 : 1)), r * X, r * 1.25 * Y * (man ? .8 : 1), 0, 0, 7); g.fill(); }
      for (const g of all) g.restore();
    }
    // The upper lashes: a stroke that swells outwards and ends in a flick.
    const pen = (points: number[][], width: number, alpha = 1) => { line.strokeStyle = `rgba(255,0,0,${alpha})`; line.lineWidth = width * X; line.beginPath(); line.moveTo(px(points[0][0]), py(points[0][1])); if (points.length === 3) line.quadraticCurveTo(px(points[1][0]), py(points[1][1]), px(points[2][0]), py(points[2][1])); else line.bezierCurveTo(px(points[1][0]), py(points[1][1]), px(points[2][0]), py(points[2][1]), px(points[3][0]), py(points[3][1])); line.stroke(); };
    if (closed) { const y = low + .006; pen([[a + .001, y + .003], [mid, y - .0045], [b + .001, y + .003]], .0021); pen([[b - .007, y], [b, y + .001], [b + .004, y + .0045]], .0015); }
    else {
      line.fillStyle = 'rgb(255,0,0)'; line.beginPath(); line.moveTo(px(a - .0008), py(low + (top - low) * .40)); line.bezierCurveTo(px(a + .002), py(top + .002), px(mid - .003), py(top + .005), px(mid + .007), py(top + .003)); line.quadraticCurveTo(px(b), py(top - .001), px(b + (man ? .0035 : .0060)), py(top - (man ? .008 : .0045)));
      line.quadraticCurveTo(px(b + .001), py(top - .010), px(b - .0005), py(low + (top - low) * .50)); line.quadraticCurveTo(px(b - .003), py(top - .0035), px(mid + .006), py(top - .0005)); line.bezierCurveTo(px(mid - .003), py(top + .0008), px(a + .004), py(top - .003), px(a - .0008), py(low + (top - low) * .40)); line.fill();
      pen([[mid - .002, low - .0002], [mid + .006, low - .0004], [b - .003, low + .0045]], .0008, .6); if (!man) pen([[a + .005, top + .0055], [mid, top + .0085], [b - .004, top + .0035]], .0007, .45);
    }
    const brow = man ? .1165 : .1235; pen([[a - .001, brow - (man ? .0015 : .0005)], [mid - .002, brow + .0045], [b - .008, brow + .0055], [b + .003, brow + .0002]], man ? .0027 : .0016, .85);
    if (side > 0) {
      const mouth = man ? .0385 : .0375, w = man ? .0125 : .0095; line.strokeStyle = 'rgba(255,0,0,.62)'; line.lineWidth = .0011 * X; line.beginPath(); line.moveTo(px(-w), py(mouth + .0016)); line.quadraticCurveTo(px(0), py(mouth - .0016), px(w), py(mouth + .0016)); line.stroke();
      line.strokeStyle = 'rgba(255,0,0,.14)'; line.lineWidth = .0014 * X; line.beginPath(); line.moveTo(px(-.004), py(mouth - .0062)); line.lineTo(px(.004), py(mouth - .0062)); line.stroke();
      line.strokeStyle = 'rgba(255,0,0,.26)'; line.lineWidth = .0011 * X; line.beginPath(); line.moveTo(px(-.0012), py(.0570)); line.quadraticCurveTo(px(.0015), py(.0560), px(.0032), py(.0585)); line.stroke();
    }
  }
  const [r, g, b] = all.map(c => c.getImageData(0, 0, S * 4, S).data), out = new Uint8Array(S * S * 16);
  for (let y = 0; y < S; y++) for (let x = 0; x < S * 4; x++) { const i = (y * S * 4 + x) * 4, o = ((S - 1 - y) * S * 4 + x) * 4; out[o] = r[i]; out[o + 1] = g[i]; out[o + 2] = b[i]; out[o + 3] = 255; }
  const map = new T.DataTexture(out, S * 4, S); map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter; map.magFilter = T.LinearFilter; map.anisotropy = 8; map.needsUpdate = true; return map;
}

// --- Bones ----------------------------------------------------------------------------------
const { clamp, lerp, smoothstep } = T.MathUtils, TAU = Math.PI * 2;
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), AHEAD = v3(0, 0, -1), UP = v3(0, 1, 0);
const bx = v3(), bz = v3(), by = v3(), basis = new T.Matrix4();
/** The turn whose y looks along a direction and whose z leans towards a pole. */
function frame(out: T.Quaternion, along: T.Vector3, pole: T.Vector3) {
  by.copy(along).normalize(); bz.copy(pole).addScaledVector(by, -pole.dot(by)); if (bz.lengthSq() < 1e-6) bz.set(1, 0, 0).addScaledVector(by, -by.x); bz.normalize(); bx.crossVectors(by, bz);
  return out.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
}
/** A value along rows of (place, value), smooth between them. */
const track = (rows: number[][], t: number) => { let i = 0; while (i < rows.length - 2 && t > rows[i + 1][0]) i++; const [a, x] = rows[i], [b, y] = rows[i + 1], u = clamp((t - a) / (b - a), 0, 1); return x + (y - x) * u * u * (3 - 2 * u); };
const around = (a: number) => a - Math.round(a / TAU) * TAU;

/** What hangs: a row of links from a place on the body. */
type Strand = { bones: number[]; from: number; rest: T.Vector3[]; length: number[]; out: T.Vector3; frames: T.Quaternion[]; kind: 'coat' | 'hair' | 'lock' };
type Skeleton = { index: Record<string, number>; rest: T.Vector3[]; frames: T.Quaternion[]; height: number; arm: [number, number]; leg: [number, number]; hands: { curl: T.Vector3 }[]; strands: Strand[] };
const FINGERS = ['th', 'f0', 'f1', 'f2', 'f3'];
function skeleton(info: Skeletons, sex: Sex): Skeleton {
  const at = (k: string) => { const [x, y, z] = info.rest[sex][k]; return v3(x, z, -y); }, index = Object.fromEntries(info.bones.map((b, i) => [b, i])), of: Record<string, string> = {};
  for (const k of 'LR') { of[`uarmT${k}`] = of[`hsh${k}`] = `uarm${k}`; of[`farmT${k}`] = of[`hel${k}`] = `farm${k}`; of[`hhp${k}`] = `thigh${k}`; of[`hkn${k}`] = `shin${k}`; }
  const rest = info.bones.map(b => at(of[b] ?? b)), next: Record<string, string> = {};
  for (const k of 'LR') Object.assign(next, { [`uarm${k}`]: `farm${k}`, [`farm${k}`]: `hand${k}`, [`farmT${k}`]: `hand${k}`, [`hand${k}`]: `tip${k}`, [`thigh${k}`]: `shin${k}`, [`shin${k}`]: `foot${k}` });
  const frames = info.bones.map((b, i) => { const q = new T.Quaternion(); if (next[b]) frame(q, at(next[b]).sub(rest[i]), AHEAD); return q.invert(); });
  const far = (a: string, b: string) => at(a).distanceTo(at(b));
  const strand = (names: string[], end: string, from: string, kind: Strand['kind']): Strand => {
    const points = [...names, end].map(at), out = points[0].clone().sub(at(from)).setY(0).normalize(); if (kind !== 'coat') out.set(0, 0, 1);
    return { bones: names.map(n => index[n]), from: index[from], rest: points, length: names.map((_, i) => points[i].distanceTo(points[i + 1])), out, kind, frames: names.map((_, i) => frame(new T.Quaternion(), points[i + 1].clone().sub(points[i]), out).invert()) };
  };
  const strands = Array.from({ length: 8 }, (_, i) => strand([...'abc'].map(j => `sk${i}${j}`), `sk${i}d`, 'pelvis', 'coat'));
  for (const c of 'ACB') strands.push(strand([...'abc'].map(j => `hair${c}${j}`), `hair${c}d`, 'head', 'hair')); for (const k of 'LR') strands.push(strand([`lock${k}`], `lockEnd${k}`, 'head', 'lock'));
  // A finger closes about the line across the palm.
  const hands = ['L', 'R'].map((k, i) => { const d = at(`tip${k}`).sub(at(`hand${k}`)).normalize(), side = AHEAD.clone().addScaledVector(d, -AHEAD.dot(d)).normalize(), palm = v3().crossVectors(d, side); if (palm.x * (i ? 1 : -1) > 0) palm.negate(); return { curl: v3().crossVectors(d, palm).normalize() }; });
  return { index, rest, frames, height: sex === 'w' ? 1.64 : 1.80, arm: [far('uarmR', 'farmR'), far('farmR', 'handR')], leg: [far('thighR', 'shinR'), far('shinR', 'footR')], hands, strands };
}

type Foot = { x: number; y: number; ahead: number; pitch: number; toe: number; turn: number };
/** An arm hangs from the shoulder by its angles; and as far as grip says, its hand goes to hold, facing by palm, the elbow towards elbow. */
type Arm = { swing: number; out: number; bend: number; twist: number; wrist: number; grip: number; hold: T.Vector3; palm: number; elbow: T.Vector3; fingers: number[]; shrug: number };
/** Everything a pose says about a body; angles in radians, lengths in metres, ahead is where it looks. */
type Stance = { pelvis: T.Vector3; hips: T.Euler; chest: T.Euler; head: T.Euler; feet: [Foot, Foot]; arms: [Arm, Arm]; knees: number };
const stance = (): Stance => ({
  pelvis: v3(), hips: new T.Euler(0, 0, 0, 'YXZ'), chest: new T.Euler(0, 0, 0, 'YXZ'), head: new T.Euler(0, 0, 0, 'YXZ'), knees: 0,
  feet: [0, 1].map(() => ({ x: 0, y: 0, ahead: 0, pitch: 0, toe: 0, turn: 0 })) as [Foot, Foot],
  arms: [0, 1].map(() => ({ swing: 0, out: 0, bend: 0, twist: 0, wrist: 0, grip: 0, hold: v3(), palm: 0, elbow: v3(), fingers: [0, 0, 0, 0, 0], shrug: 0 })) as [Arm, Arm],
});
/** One pose on the way to another; the feet are left alone. */
function mix(o: Stance, a: Stance, b: Stance, k: number) {
  o.pelvis.lerpVectors(a.pelvis, b.pelvis, k); o.knees = lerp(a.knees, b.knees, k);
  for (const e of ['hips', 'chest', 'head'] as const) o[e].set(lerp(a[e].x, b[e].x, k), lerp(a[e].y, b[e].y, k), lerp(a[e].z, b[e].z, k));
  o.arms.forEach((c, i) => { const p = a.arms[i], q = b.arms[i]; for (const n of ['swing', 'out', 'bend', 'twist', 'wrist', 'grip', 'palm', 'shrug'] as const) c[n] = lerp(p[n], q[n], k); const g = p.grip > q.grip ? p : q; c.hold.copy(g.hold); c.elbow.copy(g.elbow); c.palm = g.palm; c.fingers.forEach((_, j) => { c.fingers[j] = lerp(p.fingers[j], q.fingers[j], k); }); });
}

class Body {
  turn: T.Quaternion[]; at: T.Vector3[]; fresh = true;
  /** Where each link of what hangs is, and was, in the world. */
  now: T.Vector3[][]; was: T.Vector3[][]; hung: Strand[];
  private pace = 0;
  private q = new T.Quaternion(); private q2 = new T.Quaternion(); private e = new T.Euler(0, 0, 0, 'YXZ'); private a = v3(); private b = v3(); private c = v3(); private d = v3(); private pole = v3();
  private chest = new T.Quaternion(); private head = new T.Quaternion(); private inverse = new T.Matrix4(); private ends = Array.from({ length: 6 }, () => v3());
  constructor(readonly s: Skeleton, kinds: Set<string>) {
    this.turn = s.rest.map(() => new T.Quaternion()); this.at = s.rest.map(p => p.clone()); this.hung = s.strands.filter((c, i) => kinds.has(c.kind) || (i === 9 && kinds.has('tail')));
    this.now = this.hung.map(c => c.bones.map(() => v3())); this.was = this.hung.map(c => c.bones.map(() => v3()));
  }
  private hang(child: string, parent: string, turn?: T.Quaternion) { const { index: i, rest } = this.s, c = i[child], p = i[parent]; this.at[c].copy(rest[c]).sub(rest[p]).applyQuaternion(this.turn[p]).add(this.at[p]); this.turn[c].copy(turn ?? this.turn[p]); return c; }
  private aim(bone: string, along: T.Vector3, pole: T.Vector3) { const i = this.s.index[bone]; frame(this.turn[i], along, pole).multiply(this.s.frames[i]); }
  private half(helper: string, over: string, under: string) { const { index: i } = this.s; this.at[i[helper]].copy(this.at[i[under]]); this.turn[i[helper]].slerpQuaternions(this.turn[i[over]], this.turn[i[under]], .5); }
  /** Two bones that reach for a point, the joint between them going towards the pole. */
  private reach(root: string, mid: string, goal: T.Vector3, pole: T.Vector3, [u, f]: [number, number], end: string) {
    const { index: i } = this.s, from = this.at[i[root]], to = this.d.copy(goal).sub(from), d = clamp(to.length(), .08, (u + f) * .9995); to.normalize();
    const cos = clamp((u * u + d * d - f * f) / (2 * u * d), -1, 1), side = this.c.copy(pole).addScaledVector(to, -pole.dot(to)).normalize();
    this.at[i[mid]].copy(from).addScaledVector(to, u * cos).addScaledVector(side, u * Math.sqrt(1 - cos * cos)); this.at[i[end]].copy(from).addScaledVector(to, d);
  }
  /** Lowers or lifts the hips to where both legs reach, the straighter one deciding. */
  settle(p: Stance, slack: number) {
    const { rest, index: i, leg } = this.s, reach = (leg[0] + leg[1]) * slack; let high = 9; this.q.setFromEuler(p.hips);
    for (const k of [0, 1]) {
      const f = p.feet[k], hip = this.a.copy(rest[i[k ? 'thighR' : 'thighL']]).sub(rest[0]).applyQuaternion(this.q), dx = f.x - p.pelvis.x - hip.x, dz = -f.ahead - p.pelvis.z - hip.z, h = f.y + Math.sqrt(Math.max(.05, reach * reach - dx * dx - dz * dz)) - hip.y + .055 * smoothstep(f.pitch, .30, .95); // a foot about to leave gives way before the hips do
      high = high > 8 ? h : Math.min(high, h) - .012 * Math.exp(-Math.abs(high - h) / .022);
    }
    p.pelvis.y = Math.max(high, rest[0].y * .90);
  }
  solve(p: Stance) {
    const { index: i, arm, leg, frames, rest } = this.s, { turn, at, chest, head } = this;
    at[0].copy(p.pelvis); turn[0].setFromEuler(p.hips); chest.setFromEuler(p.chest); head.setFromEuler(p.head);
    this.hang('spine', 'pelvis', this.q2.slerpQuaternions(turn[0], chest, .5)); this.hang('chest', 'spine', chest); this.hang('neck', 'chest', this.q2.slerpQuaternions(chest, head, .5)); this.hang('head', 'neck', head);
    for (const k of [0, 1]) {
      const s = 'LR'[k], m = k ? 1 : -1, f = p.feet[k], thigh = `thigh${s}`, shin = `shin${s}`, foot = `foot${s}`; this.hang(thigh, 'pelvis');
      this.pole.set(-Math.sin(f.turn * .7) + m * p.knees, 0, -Math.cos(f.turn * .7)).normalize(); this.b.set(f.x, f.y, -f.ahead); this.reach(thigh, shin, this.b, this.pole, leg, foot);
      this.aim(thigh, this.a.copy(at[i[shin]]).sub(at[i[thigh]]), this.pole); this.aim(shin, this.a.copy(at[i[foot]]).sub(at[i[shin]]), this.pole);
      this.half(`hhp${s}`, 'pelvis', thigh); this.half(`hkn${s}`, thigh, shin);
      this.e.set(-f.pitch, f.turn, 0); turn[i[foot]].setFromEuler(this.e); this.e.set(-f.toe, f.turn, 0); this.hang(`toe${s}`, foot); turn[i[`toe${s}`]].setFromEuler(this.e);

      const g = p.arms[k], clav = `clav${s}`, uarm = `uarm${s}`, farm = `farm${s}`, hand = `hand${s}`, S = at[i[uarm]];
      // The arm as it hangs: along the upper bone, the way its elbow closes, and the forearm.
      const along = this.a.set(m * Math.sin(g.out), -Math.cos(g.out) * Math.cos(g.swing), -Math.cos(g.out) * Math.sin(g.swing)), front = v3(-m * Math.sin(g.twist), 0, -Math.cos(g.twist)); front.addScaledVector(along, -front.dot(along)).normalize();
      const goal = v3().copy(along).multiplyScalar(arm[0] + arm[1] * Math.cos(g.bend)).addScaledVector(front, arm[1] * Math.sin(g.bend)).applyQuaternion(chest); front.applyQuaternion(chest);
      this.hang(clav, 'chest'); this.hang(uarm, clav); goal.add(S); if (g.grip > 0) goal.lerp(g.hold, g.grip);
      // The collar bone gives way to an arm that rises.
      this.e.set(0, -m * .10 * Math.sin(g.swing), m * (g.shrug + .42 * smoothstep(goal.y - S.y, -.35, .45))); this.hang(clav, 'chest', this.q.setFromEuler(this.e).premultiply(chest)); this.hang(uarm, clav);
      const pole = this.pole.copy(front).negate(); if (g.grip > 0) pole.lerp(this.b.copy(g.elbow).normalize(), g.grip).normalize();
      this.reach(uarm, farm, goal, pole, arm, hand); const hinge = v3().copy(pole).negate(), U = v3().copy(at[i[farm]]).sub(S).normalize(), W = v3().copy(at[i[hand]]).sub(at[i[farm]]).normalize();
      // The hinge as the elbow really bends: from the upper bone towards the forearm.
      const bent = this.c.copy(W).addScaledVector(U, -W.dot(U)); if (bent.lengthSq() > .004) hinge.lerp(bent.normalize(), Math.min(1, bent.lengthSq() * 40)).normalize();
      this.aim(uarm, U, hinge); this.aim(farm, W, hinge);
      const thumb = this.b.copy(hinge); if (g.grip > 0) thumb.lerp(this.c.set(-m * Math.sin(g.palm), .2, -Math.cos(g.palm)).applyQuaternion(chest).normalize(), g.grip).normalize(); this.aim(`farmT${s}`, W, thumb);
      // At the shoulder the upper arm only swings; its roll comes in on the way to the elbow.
      const T_ = i[`uarmT${s}`]; at[T_].copy(S); this.c.copy(rest[i[farm]]).sub(rest[i[uarm]]).normalize().applyQuaternion(turn[i[clav]]); turn[T_].setFromUnitVectors(this.c, U).multiply(turn[i[clav]]);
      at[i[`farmT${s}`]].copy(at[i[farm]]); this.half(`hsh${s}`, clav, `uarmT${s}`); at[i[`hsh${s}`]].copy(S); this.half(`hel${s}`, uarm, farm);
      this.aim(hand, W.addScaledVector(this.c.set(m, 0, .25).applyQuaternion(chest), g.wrist), thumb);
      FINGERS.forEach((name, n) => { const c = g.fingers[n]; this.hang(`${name}a${s}`, hand, this.q.setFromAxisAngle(this.s.hands[k].curl, c).premultiply(turn[i[hand]])); this.hang(`${name}b${s}`, `${name}a${s}`, this.q.setFromAxisAngle(this.s.hands[k].curl, c * 2.05).premultiply(turn[i[hand]])); });
    }
    void frames;
  }
  /** What hangs is simulated in the world: it has weight, meets the air, keeps something of its cut and never enters the legs or the back. */
  hangs(root: T.Matrix4, scale: number, dt: number, speed: number, yaw: number, t: number) {
    if (!this.hung.length) return;
    const { index: i, rest } = this.s, { at, turn, now, was, hung, a, b, c, ends } = this, steps = dt > 0 ? Math.min(4, Math.ceil(dt * 75)) : 0, h = steps ? dt / steps : 0, first = h / (this.pace || h || 1), w = rest[0].y < .97;
    const place = (o: T.Vector3, s: Strand, n: number) => o.copy(s.rest[n]).sub(rest[s.from]).applyQuaternion(turn[s.from]).add(at[s.from]).applyMatrix4(root);
    if (this.fresh) hung.forEach((s, j) => s.bones.forEach((_, n) => { place(now[j][n], s, n + 1); was[j][n].copy(now[j][n]); }));
    const legs = [['thighL', 'shinL'], ['shinL', 'footL'], ['thighR', 'shinR'], ['shinR', 'footR']], points = ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']; points.forEach((n, j) => ends[j].copy(at[i[n]]).applyMatrix4(root)); void legs;
    if (h) this.pace = h;
    const thick = (w ? [.098, .090, .066] : [.112, .100, .076]).map(r => r * scale), neck = v3().copy(at[i.neck]).applyMatrix4(root), low = v3().copy(at[0]).applyMatrix4(root);
    const push = (p: T.Vector3, from: T.Vector3, to: T.Vector3, r0: number, r1: number) => { c.copy(to).sub(from); const u = clamp(a.copy(p).sub(from).dot(c) / c.lengthSq(), 0, 1), r = lerp(r0, r1, u); a.copy(from).addScaledVector(c, u); b.copy(p).sub(a); const d = b.length(); if (d < r) p.addScaledVector(b, (r - d) / Math.max(d, 1e-4)); };
    const gust = .5 + .5 * Math.sin(t * 1.3) * Math.sin(t * .47 + 1), bz_ = Math.cos(yaw), bx_ = Math.sin(yaw), anchor = v3();
    for (let k = 0; k < steps; k++) {
      const same = k ? 1 : first;
      hung.forEach((s, j) => {
        const coat = s.kind === 'coat', keep = (coat ? Math.exp(-h * 3.2) : Math.exp(-h * 3)) * same, shape = 1 - Math.exp(-h * (coat ? 1.5 : s.kind === 'lock' ? 16 : 1.4)), wind = coat ? 3.6 : s.kind === 'lock' ? 1.6 : 1.5; place(anchor, s, 0);
        for (let n = 0; n < s.bones.length; n++) {
          const p = now[j][n], o = was[j][n], vx = (p.x - o.x) * keep, vy = (p.y - o.y) * keep, vz = (p.z - o.z) * keep, blow = speed * wind * (.7 + .3 * n) * (.86 + .28 * gust), flap = (.25 + speed * .45) * Math.sin(t * 5.2 - n * 1.1 + j * 1.7); o.copy(p);
          p.x += vx + (bx_ * blow + bz_ * flap * .6 + .5 * gust) * h * h; p.y += vy - 9.8 * h * h; p.z += vz + (bz_ * blow - bx_ * flap * .6) * h * h;
          p.lerp(place(a, s, n + 1), shape / (1 + n * .5));
          if (coat) { push(p, ends[0], ends[1], thick[0], thick[1]); push(p, ends[1], ends[2], thick[1], thick[2]); push(p, ends[3], ends[4], thick[0], thick[1]); push(p, ends[4], ends[5], thick[1], thick[2]); }
          else if (s.kind === 'hair') push(p, low, neck, (w ? .135 : .16) * scale, (w ? .118 : .14) * scale);
          const from = n ? now[j][n - 1] : anchor; p.sub(from).setLength(s.length[n] * scale).add(from);
        }
      });
      // Neighbours in a coat are sewn together: they neither part nor cross.
      if (hung[0].kind === 'coat') for (let n = 0; n < 3; n++) for (let j = 0; j < 8; j++) { const p = now[j][n], q = now[(j + 1) % 8][n], full = hung[j].rest[n + 1].distanceTo(hung[(j + 1) % 8].rest[n + 1]) * scale, d = p.distanceTo(q), want = clamp(d, full * .72, full * (j === 0 || j === 7 ? 1.6 : 1.22)); if (d !== want && d > 1e-4) { a.copy(q).sub(p).multiplyScalar((d - want) / d * .5); p.add(a); q.sub(a); } }
    }
    const inverse = this.inverse.copy(root).invert(), side = v3(), from = v3(), to = v3();
    hung.forEach((s, j) => { from.copy(s.rest[0]).sub(rest[s.from]).applyQuaternion(turn[s.from]).add(at[s.from]); side.copy(s.out).applyQuaternion(turn[s.from]);
      s.bones.forEach((bone, n) => { to.copy(now[j][n]).applyMatrix4(inverse); at[bone].copy(from); frame(turn[bone], a.copy(to).sub(from), side).multiply(s.frames[n]); from.copy(to); }); });
    this.fresh = false;
  }
}

// --- How they move --------------------------------------------------------------------------
/* Read off the game, frame by frame. A cycle lasts 1.1 s and a foot stays down for .6 of it. It lands on its heel, the leg already
 * straight; the heel leaves the ground before the other foot lands; then the shin folds, the foot kicks up behind and whips past
 * the standing leg. Who stops takes one more step that closes beside the other foot; the weight sinks into one leg, and cloth and
 * hair go on for half a second. */
const PLANTED = .60, FRONT = .535, STEP = { w: .455, m: .44 }, HOME = { w: .072, m: .118 };
const PITCH = { w: [[0, -.30], [.09, 0], [.32, .02], [.50, .46], [PLANTED, 1.0]], m: [[0, -.34], [.10, 0], [.40, .02], [.52, .34], [PLANTED, .95]] };
const SWING = [[0, 1], [.20, 1.14], [.52, .34], [.78, -.24], [1, -.32]];
/** How far a foot that rolls over its heel or its ball carries the ankle, ahead and up. */
const rock = (pitch: number, ankle: number): [number, number] => { const y = pitch < 0 ? -.045 : .105, z = -ankle + (pitch < 0 ? 0 : .012), c = Math.cos(pitch), s = Math.sin(pitch); return [y - (y * c + z * s), z - (z * c - y * s)]; };
const CURLS = { easeW: [.08, .08, .20, .27, .22], easeM: [.2, .34, .42, .48, .52], walkW: [.05, .02, .14, .20, .10], fist: [.75, 1.12, 1.18, 1.22, 1.26], phone: [.25, .42, .46, .52, .58], tap: [.1, .12, .55, .7, .75], rest: [.1, .24, .28, .32, .36], comb: [.1, .22, .28, .36, .46] };

const shape = (color: string) => { const c = new T.Color(color); return [c.r, c.g, c.b]; };
/** Two waves that do not repeat together, -1 to 1. */
const drift = (t: number, seed: number) => .6 * Math.sin(t + seed * 6.1) + .4 * Math.sin(t * 1.73 + seed * 11.7);
/** A value that follows another like a weight on a spring: [value, speed]. */
function spring(s: number[], goal: number, quick: number, damping: number, dt: number) { const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n; for (let k = 0; k < n; k++) { s[1] += ((goal - s[0]) * quick * quick - 2 * damping * quick * s[1]) * h; s[0] += s[1] * h; } return s[0]; }
/** A foot on the ground, or on its way: where it is and where it left from. */
type Print = { x: number; z: number; yaw: number; fx: number; fz: number; fyaw: number; air: boolean; clock: number; pitch: number; left: number };
type Gesture = 'look' | 'hair' | 'neck' | 'stretch' | 'watch';
const LASTS: Record<Gesture, number> = { look: 4.6, hair: 2.9, neck: 3.2, stretch: 4.2, watch: 2.8 };

type World = {
  info: Skeletons; model: (name: string) => T.BufferGeometry; scene: T.Scene; shared: Record<string, T.IUniform>; sun: readonly number[]; still: boolean;
  ground: (x: number, z: number) => number; keep: <D extends { dispose(): void }>(thing: D) => D; pole: (geometry: T.BufferGeometry) => T.Mesh;
};
export function crowd(people: Person[], { info, model, scene, shared, sun, still, ground, keep, pole }: World) {
  const cells = info.bones.length * 3, WIDTH = cells + SLOTS + 3; // of the picture that holds the bones and the colours of everybody, one row each
  const kinds = { w: skeleton(info, 'w'), m: skeleton(info, 'm') }, data = new Float32Array(WIDTH * 4 * people.length), folk = keep(new T.DataTexture(data, WIDTH, people.length, T.RGBAFormat, T.FloatType));
  folk.minFilter = folk.magFilter = T.NearestFilter; folk.needsUpdate = true;
  const uniforms = { ...shared, folk: { value: folk }, faces: { value: keep(drawFaces()) } }, code = skinnedVertex.replace('SUN_', sun.map(x => x.toFixed(5)).join(','));
  const paint = (defines: Record<string, number>, options: T.ShaderMaterialParameters) => keep(new T.ShaderMaterial({ vertexShader: code, fragmentShader: fragment, uniforms, defines: { ...defines, CELLS: cells }, ...options }));
  const flesh = paint({}, { side: T.DoubleSide }), outline = paint({ OUTLINE: 1 }, { side: T.BackSide });
  // Their shade is themselves laid flat on the ground, each pixel darkened only once.
  const shade = paint({ SHADOW: 1 }, { side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    stencilWrite: true, stencilRef: 0, stencilFunc: T.EqualStencilFunc, stencilZPass: T.IncrementStencilOp });
  type Batch = { who: T.InstancedBufferAttribute; g: T.InstancedBufferGeometry; meshes: T.Mesh[] };
  const batches = new Map<string, Batch>(), partsOf = (p: Person) => [`${p.sex}Head`, p.wear, ...(p.hair ? [p.hair] : []), ...(p.more ?? []).map(m => p.sex + m)];
  for (const name of new Set(people.flatMap(partsOf))) for (const lod of [0, 1]) {
    const from = model(`${name}_${lod}`), g = keep(new T.InstancedBufferGeometry()); g.index = from.index; Object.assign(g.attributes, from.attributes);
    const who = new T.InstancedBufferAttribute(new Float32Array(people.length), 1).setUsage(T.DynamicDrawUsage); g.setAttribute('who', who); g.instanceCount = 0;
    const meshes = [flesh, outline, shade].map((material, i) => { const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; mesh.layers.set(i ? 1 : 0); if (i === 2) mesh.renderOrder = 8.5; scene.add(mesh); return mesh; });
    batches.set(`${name}_${lod}`, { who: who as T.InstancedBufferAttribute, g, meshes });
  }
  const stick = people.some(p => p.pose === 'pole') ? keep(new T.CylinderGeometry(.018, .022, 1, 7)) : null;
  const folks = people.map((p, i) => {
    const kind = kinds[p.sex], cell = (k: number, v: number[]) => data.set(v, (i * WIDTH + k) * 4), c = p.colors, hangs = new Set<string>();
    if (p.wear.endsWith('Coat')) hangs.add('coat'); if (p.hair === 'wLong') hangs.add('hair'); if (p.hair === 'wTail') hangs.add('tail'); if (p.hair.startsWith('w')) hangs.add('lock');
    [c.skin ?? '#f4c8b0', c.hair, c.top, c.inner, c.legs, c.shoes, c.trim, c.extra ?? c.top, '#23242b', '#ffffff', c.eyes ?? (p.sex === 'w' ? '#8a5a3c' : '#6b4a35')].forEach((color, k) => cell(cells + k, [...shape(color), 1]));
    cell(cells + 11, [kind.rest[kind.index.head].y - .008, p.sex === 'm' ? 1 : 0, 0, 0]);
    const length = p.path?.getLength() ?? 0, seed = (i * .6180339) % 1, scale = p.size ?? 1, stride = STEP[p.sex] * kind.height * scale;
    const print = (): Print => ({ x: 0, z: 0, yaw: 0, fx: 0, fz: 0, fyaw: 0, air: false, clock: 0, pitch: 0, left: 0 });
    return {
      p, i, kind, body: new Body(kind, hangs), pose: stance(), going: stance(), staying: stance(), seed, scale, length, stride, along: (p.start ?? 0) * length, phase: (i * .377) % 1, look: [0, 0], root: new T.Matrix4(), old: v3(1e9), dodge: 0, yaw: p.turn ?? 0, spin: [p.turn ?? 0, 0], spot: v3(...(p.at ?? [1e9, 0, 0])), rod: p.pose === 'pole' && stick ? pole(stick) : null,
      mode: (p.path ? 'go' : 'stay') as 'go' | 'halt' | 'stay' | 'ready', speed: 0, brake: 0, wait: 0, face: p.turn ?? 0, asked: false, next: 0, prints: [print(), print()], go: [p.path ? 1 : 0, 0], lean: [seed > .5 ? 1 : -1, 0], leg: seed > .5 ? 1 : -1, shift: 3 + seed * 5, act: null as Gesture | null, clock: 0, high: 0, side: 1, pause: 4 + seed * 9, noticed: 0,
      /** Who walks beside another stops and goes with them. */
      mate: p.path ? people.findIndex(q => q.path === p.path && q.start === p.start) : i,
    };
  });
  type Someone = typeof folks[number];
  const here = v3(), next = v3(), rot = new T.Quaternion(), size = v3(), m4 = new T.Matrix4(), bone = new T.Matrix4(), away = v3(), eyes = v3(), place = new T.Matrix4(), spot = v3();

  /** The place on the path, and the way it runs there. */
  function onPath(f: Someone, along: number, out: T.Vector3) {
    const path = f.p.path!, u = (along / f.length % 1 + 1) % 1; path.getPointAt(u, out); path.getPointAt((u + .45 / f.length) % 1, next); const yaw = Math.atan2(-(next.x - out.x), -(next.z - out.z)), aside = (f.p.aside ?? 0) + f.dodge;
    out.x += Math.cos(yaw) * aside; out.z -= Math.sin(yaw) * aside; return yaw;
  }
  /** How far someone gets in a time, with the pace picking up or dying away. */
  function travel(f: Someone, time: number, goal: number, change: number): [number, number] { const t1 = Math.min(time, Math.abs(goal - f.speed) / change), v = f.speed + Math.sign(goal - f.speed) * change * t1; return [f.speed * t1 + (v - f.speed) * t1 / 2 + v * (time - t1), v]; }
  const ease = (v: number) => { const q = v ** .8; return q * q * (3 - 2 * q); };
  function fly(q: Print, v: number, x: number, z: number, yaw: number) { const k = ease(v); q.x = lerp(q.fx, x, k); q.z = lerp(q.fz, z, k); q.yaw = q.fyaw + around(yaw - q.fyaw) * smoothstep(v, .1, .9); }
  const lift = (q: Print) => { q.air = true; q.fx = q.x; q.fz = q.z; q.fyaw = q.yaw; q.left = q.pitch; q.clock = 0; };

  /** Moves the body along and sets the feet: a foot on the ground stays where it is in the world. */
  function travelOn(f: Someone, dt: number) {
    const { p, prints, stride } = f, pace = p.pace ?? 1.2, rate = pace / (2 * stride), mate = folks[f.mate], w = p.sex === 'w', width = w ? .020 : .055;
    if (f.old.x > 1e8) { // seen again: in the middle of a walk
      f.mode = 'go'; f.speed = pace; f.go = [1, 0]; const yaw = onPath(f, f.along, here); f.yaw = yaw; f.spin = [yaw, 0];
      prints.forEach((q, k) => { const u = (f.phase + (k ? 0 : .5)) % 1, m = k ? 1 : -1, at = (ahead: number, side: number) => { q.x = here.x - Math.sin(yaw) * ahead + Math.cos(yaw) * side; q.z = here.z - Math.cos(yaw) * ahead - Math.sin(yaw) * side; }; q.yaw = yaw; q.air = false; q.pitch = 0; at((FRONT - 2 * Math.min(u, PLANTED)) * stride, m * width * f.scale); if (u >= PLANTED) { q.pitch = 1; lift(q); } });
    }
    const lead = f.mate !== f.i, ahead = lead ? mate.along - f.along : 0;
    if (f.mode === 'go' || f.mode === 'halt') {
      const halting = f.mode === 'halt', goal = halting ? 0 : pace * (1 + (lead ? clamp(ahead * .6, -.15, .25) : 0)), change = halting ? f.brake : pace / .5, [d, v] = travel(f, dt, goal, change); f.along += d; f.speed = v;
      const before = f.phase; f.phase = (f.phase + rate * dt) % 1; let landed = -1;
      prints.forEach((q, k) => {
        const off = k ? 0 : .5, u0 = (before + off) % 1, u = (f.phase + off) % 1, m = k ? 1 : -1;
        if (u >= PLANTED || (q.air && u < u0)) {
          if (!q.air) lift(q); const time = u >= PLANTED ? (1 - u) / rate : 0, [far, then] = travel(f, time, goal, change), yaw = onPath(f, f.along + far, spot), front = halting ? -.010 : FRONT * then / (2 * rate), side = m * (halting ? HOME[p.sex] : width) * f.scale;
          fly(q, u >= PLANTED ? (u - PLANTED) / (1 - PLANTED) : 1, spot.x - Math.sin(yaw) * front + Math.cos(yaw) * side, spot.z - Math.cos(yaw) * front - Math.sin(yaw) * side, yaw - m * (halting ? .12 : w ? .02 : .09));
          if (u < PLANTED) { q.air = false; landed = k; }
        }
        q.clock = u;
      });
      if (landed >= 0 && halting) { f.mode = 'stay'; f.speed = 0; f.leg = landed ? -1 : 1; f.shift = 3 + 4 * f.seed; f.pause = 1.6 + f.seed * 2; prints.forEach(q => { q.air = false; q.pitch = 0; }); }
      else if (landed >= 0 && f.mode === 'go') {
        // Time to stop? The last step is the one that has just begun.
        const rests = p.rests ?? [], at = f.along / f.length % 1; let stop = f.asked; f.asked = false;
        if (lead) stop ||= mate.mode !== 'go' && Math.abs(ahead) < 1.2; else if (rests.length) { const r = rests[f.next % rests.length], past = at - r[0]; if (past > 0 && past < .06) { stop = true; f.face = r[1]; f.wait = r[2]; f.next++; } else if (past >= .06 && past < .12) f.next++; }
        if (stop && f.speed > .5 * pace) { f.mode = 'halt'; f.brake = f.speed * f.speed / (2 * ((FRONT - .005) * stride)); if (lead) f.face = mate.face; else if (!f.wait) { f.wait = 6; f.face = f.yaw + 1.2; } }
      }
      const yaw = onPath(f, f.along, here); f.yaw = spring(f.spin, f.spin[0] + around(yaw - f.spin[0]), 9, 1, dt);
      // Gives way, to the right, to whoever is ahead or beside.
      if (!halting) {
        let give = 0; const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
        for (const g of folks) if (g !== f && !g.p.aboard && !(g.mate === f.mate && g.p.path)) { const at = g.p.path ? g.old : g.spot; if (at.x > 1e8) continue; const dx = at.x - here.x, dz = at.z - here.z, side = dx * c - dz * s, front = -dx * s - dz * c; if (front > -.6 && front < 2.8 && Math.abs(side) < .85) give += (side > -.12 ? -1 : 1) * (.85 - Math.abs(side)) * smoothstep(-front, -2.8, -1.2); }
        f.dodge += clamp(((clamp(f.dodge + give, -.95, .95) - f.dodge) * 1.8 - f.dodge * .45), -.30, .30) * dt; // no faster than a sidestep
      }
    } else {
      onPath(f, f.along, here); f.wait -= dt; const path = f.mode === 'ready' || (lead ? mate.mode === 'go' || mate.mode === 'ready' : f.wait < 0);
      if (path) { f.face = onPath(f, f.along + .2, spot); f.act = null; }
      stand(f, dt);
      if (path && Math.abs(around(f.face - f.yaw)) < .22 && !prints[0].air && !prints[1].air) {
        if (f.mode === 'stay') { f.mode = 'ready'; f.clock = 0; f.leg = around(f.phase * TAU) > 0 ? 1 : -1; f.wait = -1; }
        else if ((f.clock += dt) > .30) { f.mode = 'go'; f.wait = 0; f.speed = .05; f.phase = PLANTED - (f.leg > 0 ? .5 : 0) + 1e-4; f.phase = (f.phase + 1) % 1; const k = f.leg > 0 ? 0 : 1; prints[k].pitch = .02; prints.forEach((q, n) => { q.clock = (f.phase + (n ? 0 : .5)) % 1; }); lift(prints[k]); prints[k].clock = PLANTED; } // the leg without weight goes first
      }
    }
    here.y = ground(here.x, here.z); f.old.copy(here);
  }
  /** Turns on the spot as people do: the body leads and the feet follow, one and then the other. */
  function stand(f: Someone, dt: number) {
    const { p, prints, scale } = f; f.yaw = spring(f.spin, f.spin[0] + around(f.face - f.spin[0]), 3.4, 1, dt);
    prints.forEach((q, k) => {
      const m = k ? 1 : -1, first = m > 0 === f.seed > .5, side = m * HOME[p.sex] * scale, ahead = (first ? .035 : -.03) * scale, turn = f.face - m * (first ? .30 : .14), x = here.x + Math.cos(f.face) * side - Math.sin(f.face) * ahead, z = here.z - Math.sin(f.face) * side - Math.cos(f.face) * ahead;
      if (f.old.x > 1e8 && !p.path) { q.x = x; q.z = z; q.yaw = turn; q.air = false; q.pitch = 0; return; }
      if (!q.air) { if (!prints[1 - k].air && (Math.abs(around(turn - q.yaw)) > .42 || Math.hypot(x - q.x, z - q.z) > .13 * scale)) { lift(q); f.leg = -m; f.shift = 2.5; } q.pitch = 0; }
      if (q.air) { q.clock = Math.min(1, q.clock + dt / .44); fly(q, q.clock, x, z, turn); if (q.clock >= 1) { q.air = false; q.pitch = 0; } }
    });
  }
  /** From the prints on the ground to the feet of the pose. */
  function feet(f: Someone) {
    const { pose: o, prints, kind, scale, p } = f, ankle = kind.rest[kind.index.footR].y, c = Math.cos(f.yaw), s = Math.sin(f.yaw), moving = f.mode === 'go' || f.mode === 'halt';
    prints.forEach((q, k) => {
      const a = o.feet[k]; let high = 0, v = 0;
      if (moving) {
        const u = q.clock; if (!q.air) { q.pitch = track(PITCH[p.sex], f.mode === 'halt' && u < .5 && !prints[1 - k].air ? Math.min(u, .25) : f.mode === 'halt' && prints[1 - k].air ? .2 : u); if (f.speed < .6 && u < .3) q.pitch = Math.max(q.pitch, -.05); a.toe = Math.min(q.pitch, 0); }
        else { v = clamp((u - PLANTED) / (1 - PLANTED), 0, 1); q.pitch = lerp(q.left, track(SWING, v) * (f.mode === 'halt' && v > .5 ? 1 - .85 * smoothstep(v, .5, .9) : 1), smoothstep(v, 0, .22)); high = .078 * Math.sin(Math.PI * Math.min(1, v / .62)) ** 2 + .020 * Math.sin(Math.PI * v); a.toe = q.pitch * smoothstep(v, 0, .3); }
      } else if (q.air) { v = q.clock; q.pitch = .42 * Math.sin(Math.PI * Math.min(1, v * 1.25)) ** 2; high = .052 * Math.sin(Math.PI * v); a.toe = q.pitch * .5; } else { q.pitch = 0; a.toe = 0; }
      const [roll, rise] = rock(q.pitch, ankle), turn = around(q.yaw - f.yaw), dx = q.x - here.x, dz = q.z - here.z; a.pitch = q.pitch; a.turn = turn;
      a.x = (dx * c - dz * s) / scale - Math.sin(turn) * roll; a.ahead = (-dx * s - dz * c) / scale + Math.cos(turn) * roll; a.y = ankle + rise + high + clamp((ground(q.x, q.z) - here.y) / scale, -.12, .12);
    });
  }

  function walk({ going: o, phase, p, seed }: Someone) {
    const w = p.sex === 'w', beat = phase * TAU, c = Math.cos(beat), s = Math.sin(beat), own = .9 + .2 * seed;
    // The hips lead and the chest stays behind them; the hip over the standing leg rises, the other drops.
    o.pelvis.set((w ? .024 : .014) * s, 0, w ? -.046 : -.026); o.hips.set(w ? .03 : 0, (w ? .19 : .12) * c, (w ? .095 : .045) * Math.sin(beat - .1)); o.knees = 0;
    o.chest.set((w ? .125 : .055) + .018 * Math.cos(beat * 2 - .5), -(w ? .12 : .13) * Math.cos(beat - .15), -(w ? .050 : .024) * Math.sin(beat - .3)); o.head.set((w ? -.015 : -.06) - .014 * Math.cos(beat * 2 + .5), .02 * c, .016 * s);
    for (const k of [0, 1]) {
      const m = k ? -1 : 1, late = Math.cos(beat - .28), a = o.arms[k], fore = Math.max(0, m * Math.cos(beat - .6)); // each arm goes with the other leg
      a.grip = 0; a.shrug = 0; a.swing = m * late * (w ? .36 : .37) * own - (w ? .09 : -.02); a.out = (w ? .36 : .20) + .03 * Math.abs(late); a.bend = (w ? .17 : .30) + fore * (w ? .26 : .30); a.twist = w ? -.42 : .22; a.wrist = w ? .34 - .20 * m * Math.cos(beat - 1.1) : .06 - .10 * m * Math.cos(beat - 1.1);
      const from = w ? CURLS.walkW : CURLS.easeM; from.forEach((x, n) => { a.fingers[n] = x + .05 * m * Math.cos(beat - 1.3 - n * .12); });
    }
  }
  /** On their feet but going nowhere: the weight on one leg, breath, and now and then something to do. */
  function idle(f: Someone, t: number, dt: number) {
    const { staying: o, kind, p, seed, body } = f, w = p.sex === 'w', rest = kind.rest, i = kind.index, breath = Math.sin(t * 1.55 + seed * 9), [L, R] = o.arms, both = (g: (a: Arm, m: number) => void) => { g(L, -1); g(R, 1); };
    if (!f.act && (f.shift -= dt) < 0) { f.leg = -f.leg; f.shift = 5 + 5 * Math.abs(drift(t, seed)); }
    const l = spring(f.lean, f.leg, 3.6, .72, dt), sway = drift(t * .45, seed);
    o.knees = w ? -.03 : .07; o.pelvis.set((w ? .046 : .032) * l + .004 * sway, 0, w ? -.020 : -.008); o.hips.set(w ? .03 : 0, .08 * l, (w ? .115 : .055) * l);
    o.chest.set((w ? .085 : .035) + .013 * breath, -.05 * l + .02 * sway, -(w ? .085 : .045) * l + .008 * sway); o.head.set(-.02 - .008 * breath, .10 * drift(t * .27, seed + .4), (w ? .045 : .02) * l);
    both((a, m) => { a.grip = 0; a.shrug = .012 * breath; a.swing = (w ? -.07 : .03) + .018 * breath + .02 * sway * m; a.out = (w ? .33 : .19) + .035 * m * l + .012 * breath; a.bend = w ? .24 : .30; a.twist = w ? -.30 : .22; a.wrist = w ? .30 : .05; a.elbow.set(m * .55, -1, .55); (w ? CURLS.easeW : CURLS.easeM).forEach((x, n) => { a.fingers[n] = x + .03 * Math.sin(t * 1.1 + n * .7 + seed * 5); }); });
    const curl = (a: Arm, to: number[], k = 1) => to.forEach((x, n) => { a.fingers[n] = lerp(a.fingers[n], x, k); }), chest = rest[i.chest].y;
    if (p.pose === 'phone' || p.pose === 'hip' || p.pose === 'talk') f.pause = Math.max(f.pause, 1);
    if (p.pose === 'phone') { o.head.x = -.34; o.head.y *= .3; R.grip = 1; R.hold.set(.075, chest + .015 + .004 * breath, -.30); R.elbow.set(.45, -1, .55); R.palm = -1.3; R.wrist = .5; curl(R, CURLS.phone); if (seed > .5) { L.grip = 1; L.hold.set(-.03, chest - .075, -.25); L.elbow.set(-.45, -1, .55); L.palm = -1.3; L.wrist = .25; curl(L, CURLS.tap); L.fingers[1] += .18 * Math.max(0, Math.sin(t * 7)) * (Math.sin(t * .9) > 0 ? 1 : 0); } }
    if (p.pose === 'hip') { const a = w ? R : L, m = w ? 1 : -1; a.grip = 1; a.hold.set(m * .172 + o.pelvis.x, body.at[0].y + .075 + .03 * m * l, .0); a.elbow.set(m * 1.85, -1, .55); a.palm = -.2; a.wrist = -.4; curl(a, CURLS.rest); }
    if (p.pose === 'talk') { // takes turns: speaks with the hands, or nods
      const turn = smoothstep(Math.sin(t * .55 + (f.i % 2) * Math.PI), -.15, .25); o.head.x += -.03 * turn * Math.sin(t * 3.4) - .05 * (1 - turn) * Math.max(0, Math.sin(t * 2.6)) * smoothstep(Math.sin(t * .8), .2, .6); o.head.z += .05 * turn * Math.sin(t * 1.3); o.chest.y += .07 * turn * Math.sin(t * 1.1 + seed);
      both((a, m) => { const g = turn * smoothstep(drift(t * .9 + m, seed + m * .2), -.1, .6); a.swing += .26 * g; a.bend += (1.15 + .16 * Math.sin(t * 3.1 + m)) * g; a.out -= .06 * g; a.twist = lerp(a.twist, .1, g); a.wrist += .25 * g * Math.sin(t * 2.3 + seed * 5); curl(a, [.05, .10, .16, .22, .28], g); });
    }
    if (f.act) {
      const long = LASTS[f.act], c = (f.clock += dt), k = smoothstep(c, 0, .62) * (1 - smoothstep(c, long - .8, long)), u = c / long, m = f.side, a = m > 0 ? R : L, top = body.at[i.head]; // the free side does it
      if (f.act === 'look') { const y = track([[0, 0], [.16, -.06], [.36, .80], [.50, .74], [.72, -.72], [.84, -.66], [1, 0]], u) * -m; o.head.y += y; o.chest.y += .38 * track([[0, 0], [.22, -.04], [.44, .80], [.52, .74], [.80, -.70], [.86, -.6], [1, 0]], u) * -m; o.hips.y += .10 * y; o.head.x += .05 * k; }
      if (f.act === 'hair') { const s = smoothstep(u, .30, .72); a.grip = k; a.hold.copy(top).add(spot.set(m * lerp(.115, .165, s), lerp(.115, -.045, s), lerp(-.055, .060, s))); a.elbow.set(m * 1.2, -.75, .1); a.palm = lerp(.5, 1.0, s); a.wrist = -.12; curl(a, CURLS.comb, k); o.head.z += -m * .17 * k; o.head.y += m * .16 * k; o.head.x -= .05 * k; o.chest.z += -m * .05 * k; o.hips.y -= m * .05 * k; }
      if (f.act === 'neck') { a.grip = k; a.hold.copy(top).add(spot.set(m * .058, .012 + .012 * Math.sin(c * 6.5), .085)); a.elbow.set(m * 1.6, -.1, -.35); a.palm = 1.5; a.wrist = -.2; curl(a, CURLS.rest, k); o.head.x -= .16 * k; o.head.z += m * .12 * k; o.head.y -= m * .10 * k; o.chest.z += m * .03 * k; }
      if (f.act === 'stretch') { const up = smoothstep(u, .02, .34) * (1 - smoothstep(u, .74, 1)), arc = Math.sin(Math.PI * up); both((q, n) => { q.grip = Math.min(1, up * 1.6); q.hold.set(n * lerp(.24, .045, up) + n * .16 * arc, lerp(rest[0].y, rest[i.head].y + (w ? .37 : .42), up), -.05 - .26 * arc); q.elbow.set(n, -.55, .15); q.palm = .2; q.wrist = 0; q.shrug += .10 * up; curl(q, [.1, .3, .35, .4, .45], up); }); o.chest.x += .16 * up; o.head.x += .12 * up; o.pelvis.z -= .022 * up; o.chest.z += .08 * up * Math.sin((u - .3) * 7); }
      if (f.act === 'watch') { const q = L; q.grip = k; q.hold.set(.01, chest + .045, -.255); q.elbow.set(-.9, -.9, .2); q.palm = .75; q.wrist = 0; curl(q, CURLS.rest, k); o.head.x -= .26 * k; o.head.y += .16 * k; }
      if (c > long) { f.act = null; f.pause = 6 + 9 * Math.abs(drift(t * 1.3, seed)); }
    } else if (dt && f.mode === 'stay' && (f.pause -= dt) < 0) { const r = Math.floor((Math.abs(drift(t * 3.1, seed)) * 97) % 4), pack = p.more?.includes('Pack'); f.act = p.pose === 'talk' || p.pose === 'phone' || p.pose === 'hip' ? 'look' : (w ? ['hair', 'look', 'stretch', 'hair'] : ['neck', 'look', pack ? 'watch' : 'stretch', 'watch'])[r] as Gesture; if (p.pose === 'talk' || p.pose === 'phone') { f.act = null; f.pause = 9; } f.clock = 0; f.side = f.leg > 0 ? -1 : 1; }
  }
  const HANDS = [v3(), v3()];
  /** On a seat, on the heels, or at the pole of a raft. */
  function busy({ pose: o, kind, p, seed, rod, scale }: Someone, t: number) {
    const w = p.sex === 'w', rest = kind.rest, ankle = rest[kind.index.footR].y, breath = Math.sin(t * 1.5 + seed * 9), both = (f: (a: Arm, m: number) => void) => { f(o.arms[0], -1); f(o.arms[1], 1); };
    if (p.pose !== 'pole') {
      const sit = p.pose === 'sit', seat = sit ? (p.seat ?? .43) / scale : .17; o.pelvis.set(0, seat + (w ? .105 : .115), sit ? 0 : .06); o.hips.set(sit ? .10 : -.35, 0, 0); o.chest.set((sit ? -.04 : -.50) + .014 * breath, .06 * drift(t * .3, seed), .03 * drift(t * .24, seed + .3)); o.head.set(sit ? -.03 : -.06, .42 * drift(t * .22, seed), .04 * drift(t * .3, seed)); o.knees = sit ? (w ? -.05 : .22) : .38;
      for (const k of [0, 1]) { const m = k ? 1 : -1; Object.assign(o.feet[k], { x: m * (w && sit ? .055 : .12), y: ankle, ahead: sit ? kind.leg[0] * .98 + (k ? .05 : -.04) : .15 + k * .05, pitch: 0, toe: 0, turn: -m * (w ? .02 : .2) }); }
      both((a, m) => { if (sit) a.hold.set(m * (w ? .055 : .10), seat + (w ? .165 : .19), -kind.leg[0] * (w ? .52 : .74)); else a.hold.set(m * .05, .50, -.40); a.grip = 1; a.shrug = .012 * breath; a.elbow.set(m * .55, -1, .55); a.palm = 1.0; a.wrist = sit ? -.1 : -.5; a.fingers.forEach((_, n) => { a.fingers[n] = CURLS.rest[n]; }); }); return;
    }
    // Plants the pole ahead, walks his weight against it, and lifts it again.
    const c = (t / 5.5) % 1, push = smoothstep(c, .26, .80) * (1 - smoothstep(c, .88, 1)), high = c > .8 ? smoothstep(c, .80, .92) * (1 - smoothstep(c, .97, 1)) : 1 - smoothstep(c, .02, .20), tilt = lerp(.26, -.52, push);
    o.pelvis.set(-.02, rest[0].y - .05 - .03 * push, -.05 + -.09 * push); o.hips.set(-.10 - .10 * push, .28, 0); o.chest.set(-.12 - .22 * push, .42 - .22 * push, 0); o.head.set(-.05, .1, 0); o.knees = .1;
    Object.assign(o.feet[0], { x: -.13, y: ankle, ahead: .19, pitch: 0, toe: 0, turn: .1 }); Object.assign(o.feet[1], { x: .13, y: ankle + .03 * push, ahead: -.24, pitch: .30 * push, toe: 0, turn: -.45 });
    const y = 1.13 + .20 * high, ahead = .36 - .06 * push, dx = -.10, dy = Math.cos(tilt), dz = -Math.sin(tilt); HANDS[0].set(-.27, y, -ahead); HANDS[1].set(-.27 - dx * .32, y + dy * .32, -ahead + dz * .32);
    both((a, m) => { a.grip = 1; a.hold.copy(HANDS[m > 0 ? 1 : 0]); a.elbow.set(m * .70, -1, .55); a.palm = .5; a.wrist = 0; a.shrug = 0; a.fingers.forEach((_, n) => { a.fingers[n] = CURLS.fist[n]; }); });
    if (rod) { const n = v3(-dx, dy, dz).normalize(); rod.position.copy(HANDS[0]).addScaledVector(n, -.45).add(v3(-.02, 0, -.06)); rod.quaternion.setFromUnitVectors(UP, n); rod.scale.set(1, 3.9, 1); }
  }

  function put(f: Someone, t: number, dt: number, eye: T.Vector3) {
    const { p, body, pose, kind, scale } = f, seated = p.pose === 'sit' || p.pose === 'crouch' || p.pose === 'pole';
    if (p.path) travelOn(f, dt); else { here.set(...p.at!); if (!seated) { stand(f, dt); f.old.copy(here); } }
    f.root.compose(here, rot.setFromAxisAngle(UP, f.yaw), size.setScalar(scale)); if (p.aboard) f.root.premultiply(p.aboard.matrixWorld);
    if (seated) busy(f, t); else {
      feet(f); const k = p.path ? spring(f.go, f.mode === 'go' || (f.mode === 'halt' && f.speed > .55 * (p.pace ?? 1.2)) ? 1 : 0, 7.5, .74, dt) : 0;
      if (k > .001) walk(f); idle(f, t, dt); if (k > .001) mix(pose, f.staying, f.going, k); else mix(pose, f.staying, f.staying, 0); body.settle(pose, lerp(.9965, .999, clamp(k, 0, 1))); f.high = body.fresh || !dt ? pose.pelvis.y : f.high + (pose.pelvis.y - f.high) * (1 - Math.exp(-dt * 24)); pose.pelvis.y = Math.min(f.high, pose.pelvis.y + .02);
    }
    // Who comes close is looked at, first with the head and, if that is not enough, by turning round.
    eyes.copy(eye).applyMatrix4(m4.copy(f.root).invert()); const h = kind.rest[kind.index.head].y + .1, far = Math.hypot(eyes.x, eyes.z), yaw = Math.atan2(-eyes.x, -eyes.z), near = still || f.act || p.pose === 'phone' || p.pose === 'pole' ? 0 : smoothstep(6.5, far, 4.) * (far < 6.5 ? 1 : 0) * smoothstep(-Math.abs(yaw), -1.9, -1.4), k = 1 - Math.exp(-dt * 3.2);
    if (!p.path && (p.pose === 'stand' || p.pose === 'hip')) { f.noticed = far < 4.2 && Math.abs(yaw) > .9 ? f.noticed + dt : Math.max(0, f.noticed - dt); if (f.noticed > .8 && !still) { f.face = f.yaw + yaw * .85; f.noticed = 0; } else if (far > 9) f.face = p.turn ?? 0; }
    f.look[0] += (near * clamp(yaw, -1.05, 1.05) - f.look[0]) * k; f.look[1] += (near * clamp(Math.atan2(eyes.y - h, far), -.35, .4) - f.look[1]) * k; pose.head.y = pose.head.y * (1 - near) + f.look[0]; pose.head.x += f.look[1]; pose.chest.y += f.look[0] * .18;
    body.solve(pose); body.hangs(f.root, scale, dt, p.path ? f.speed : 0, f.yaw, t + f.seed * 9); body.fresh = false;
    const row = f.i * WIDTH * 4, set = (k: number, v: ArrayLike<number>) => data.set(v, row + k * 4);
    for (let b = 0; b < kind.rest.length; b++) {
      bone.makeRotationFromQuaternion(body.turn[b]); const r = kind.rest[b], e = bone.elements, a = body.at[b]; e[12] = a.x - (e[0] * r.x + e[4] * r.y + e[8] * r.z); e[13] = a.y - (e[1] * r.x + e[5] * r.y + e[9] * r.z); e[14] = a.z - (e[2] * r.x + e[6] * r.y + e[10] * r.z);
      const q = bone.premultiply(f.root).elements; for (let j = 0; j < 3; j++) { const o = row + (b * 3 + j) * 4; data[o] = q[j]; data[o + 1] = q[4 + j]; data[o + 2] = q[8 + j]; data[o + 3] = q[12 + j]; }
    }
    const wink = (t * .27 + f.seed * 7) % 1; data[row + (cells + 11) * 4 + 2] = !still && wink > .966 ? 1 : 0;
    // The ground under them, as a plane for their shade.
    if (p.aboard) { place.copy(f.root); set(cells + 12, [0, 0, place.elements[13], 1]); } else { const x = here.x, z = here.z, y = here.y, gx = p.path || y > 1.7 ? (ground(x + .6, z) - ground(x - .6, z)) / 1.2 : 0, gz = p.path || y > 1.7 ? (ground(x, z + .6) - ground(x, z - .6)) / 1.2 : 0; set(cells + 12, [gx, gz, y - gx * x - gz * z, 1]); }
    if (f.rod) { f.rod.updateMatrix(); f.rod.matrixWorld.copy(f.root).multiply(f.rod.matrix); }
  }
  return {
    /** Only this one is drawn, to look at them alone. */
    alone: -1,
    folks,
    /** Moves everybody, and chooses who is drawn and how finely. */
    move(t: number, dt: number, camera: T.PerspectiveCamera, wide: number) {
      for (const b of batches.values()) b.g.instanceCount = 0;
      const ahead = away.set(0, 0, -1).applyQuaternion(camera.quaternion).clone();
      for (const f of folks) {
        if (f.p.aboard) here.setFromMatrixPosition(f.p.aboard.matrixWorld); else if (f.p.path) here.copy(f.old.x > 1e8 ? f.p.path.getPointAt(f.along / f.length % 1) : f.old); else here.set(...f.p.at!);
        const d = here.sub(camera.position).length(), seen = d < 9 || (d < 190 && here.dot(ahead) / d > Math.cos(Math.min(1.5, wide + .12)));
        if (this.alone >= 0 && f.i !== this.alone) { f.old.x = 1e9; f.body.fresh = true; continue; }
        if (!seen) { if (f.p.path) { f.along += dt * (f.p.pace ?? 1.2); f.dodge = 0; } f.old.x = 1e9; f.body.fresh = true; if (f.rod) f.rod.visible = false; continue; }
        if (f.rod) f.rod.visible = true;
        put(f, t, dt, camera.position); const lod = d > 20 ? 1 : 0;
        for (const name of partsOf(f.p)) { const b = batches.get(`${name}_${lod}`)!; b.who.array[b.g.instanceCount++] = f.i; }
      }
      for (const b of batches.values()) { for (const mesh of b.meshes) mesh.visible = b.g.instanceCount > 0; b.who.needsUpdate = true; }
      folk.needsUpdate = true;
    },
  };
}
