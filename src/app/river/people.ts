import * as T from 'three';
import { LIGHT, NOISE } from './light';

/** The people of the river. Their models, with bones, come from scripts/river/people.py; how they move is worked out here.
 * The walk is drawn after the one of the adventure game the scene takes its style from: a step of two fifths of the height every
 * half second and a bit, feet almost on one line, hips that turn against the shoulders, a straight standing leg, arms a little
 * away from the body, and hair and coat that arrive late. A foot on the ground never slides. */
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
  colors: { skin?: string; hair: string; top: string; inner: string; legs: string; shoes: string; trim: string; extra?: string; eyes?: string };
};

const SLOTS = 10, WIDTH = 28 * 3 + SLOTS + 3; // of the picture that holds the bones and the colours of everybody, one row each
const vertex = /* glsl */`
attribute vec4 joints, weights, data; attribute float who;
uniform highp sampler2D folk; uniform vec3 eye;
varying vec3 P, N, Q; varying float open, tone; flat varying int slot, row;
vec4 cell(int i){ return texelFetch(folk,ivec2(i,int(who+.5)),0); }
void main(){
  vec4 a=vec4(0.), b=vec4(0.), c=vec4(0.);
  for(int i=0;i<4;i++){ int j=int(joints[i]+.5)*3; float w=weights[i]; if(w>0.){ a+=cell(j)*w; b+=cell(j+1)*w; c+=cell(j+2)*w; } }
  vec4 p=vec4(position,1.); P=vec3(dot(a,p),dot(b,p),dot(c,p)); N=normalize(vec3(dot(a.xyz,normal),dot(b.xyz,normal),dot(c.xyz,normal)));
  row=int(who+.5); slot=int(data.x*255./20.+.5); open=data.y; tone=data.z*1.275; Q=position-vec3(0.,cell(95).x,0.);
  #ifdef OUTLINE
    // The line round them: their back, a little larger. The face keeps only the finest.
    P+=N*min(.02,.00075*distance(P,eye)+.0009)*(slot==9?.6:1.);
  #endif
  #ifdef SHADOW
    vec4 g=cell(96); float t=max(0.,P.y-(g.x*P.x+g.y*P.z+g.z))/max(.2,SUN.y-g.x*SUN.x-g.y*SUN.z); P-=SUN*t; P.y+=.015; if(g.w<.5) P.y=-99.;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const skinnedVertex = vertex.replace('void main(){', `const vec3 SUN=vec3(SUN_);\nvoid main(){`);
const fragment = /* glsl */`
uniform highp sampler2D folk; uniform sampler2D faces;
varying vec3 P, N, Q; varying float open, tone; flat varying int slot, row;
${NOISE}${LIGHT}
vec3 own(int i){ return texelFetch(folk,ivec2(84+i,row),0).rgb; }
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
  bool skin=slot==0||slot==9, hair=slot==1; vec3 c=own(skin?0:slot)*mix(1.,tone,hair?1.:.7); vec4 self=texelFetch(folk,ivec2(95,row),0);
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
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), AHEAD = v3(0, 0, -1), DOWN = v3(0, -1, 0);
const bx = v3(), bz = v3(), by = v3(), basis = new T.Matrix4();
/** The turn whose y looks along a direction and whose z leans towards a pole. */
function frame(out: T.Quaternion, along: T.Vector3, pole: T.Vector3) {
  by.copy(along).normalize(); bz.copy(pole).addScaledVector(by, -pole.dot(by)); if (bz.lengthSq() < 1e-6) bz.set(1, 0, 0).addScaledVector(by, -by.x); bz.normalize(); bx.crossVectors(by, bz);
  return out.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
}
/** A value along rows of (place, value), smooth between them. */
const track = (rows: number[][], t: number) => { let i = 0; while (i < rows.length - 2 && t > rows[i + 1][0]) i++; const [a, x] = rows[i], [b, y] = rows[i + 1], u = clamp((t - a) / (b - a), 0, 1); return x + (y - x) * u * u * (3 - 2 * u); };

type Skeleton = { index: Record<string, number>; rest: T.Vector3[]; frames: T.Quaternion[]; height: number; arm: [number, number]; leg: [number, number] };
function skeleton(info: Skeletons, sex: Sex): Skeleton {
  const at = (k: string) => { const [x, y, z] = info.rest[sex][k]; return v3(x, z, -y); }, index = Object.fromEntries(info.bones.map((b, i) => [b, i])), rest = info.bones.map(at);
  const next: Record<string, string> = { uarmL: 'farmL', farmL: 'handL', handL: 'tipL', uarmR: 'farmR', farmR: 'handR', handR: 'tipR', thighL: 'shinL', shinL: 'footL', thighR: 'shinR', shinR: 'footR', hair1: 'hair2', hair2: 'hair3' };
  const frames = info.bones.map(b => { const q = new T.Quaternion(); if (next[b]) frame(q, at(next[b]).sub(at(b)), b.startsWith('hair') ? v3(0, 0, 1) : AHEAD); else if (b === 'hair3') frame(q, at('hair3').sub(at('hair2')), v3(0, 0, 1)); return q.invert(); });
  const far = (a: string, b: string) => at(a).distanceTo(at(b));
  return { index, rest, frames, height: sex === 'w' ? 1.64 : 1.80, arm: [far('uarmR', 'farmR'), far('farmR', 'handR')], leg: [far('thighR', 'shinR'), far('shinR', 'footR')] };
}

type Foot = { x: number; y: number; ahead: number; pitch: number; toe: number; turn: number };
type Arm = { swing: number; out: number; bend: number; twist: number; wrist: number; hold: T.Vector3 | null };
/** Everything a pose says about a body; angles in radians, lengths in metres, ahead is where it looks. */
type Stance = { pelvis: T.Vector3; hips: T.Euler; chest: T.Euler; head: T.Euler; feet: [Foot, Foot]; arms: [Arm, Arm]; knees: number };
const stance = (): Stance => ({
  pelvis: v3(), hips: new T.Euler(0, 0, 0, 'YXZ'), chest: new T.Euler(0, 0, 0, 'YXZ'), head: new T.Euler(0, 0, 0, 'YXZ'), knees: 0,
  feet: [0, 1].map(() => ({ x: 0, y: 0, ahead: 0, pitch: 0, toe: 0, turn: 0 })) as [Foot, Foot], arms: [0, 1].map(() => ({ swing: 0, out: 0, bend: 0, twist: 0, wrist: 0, hold: null })) as [Arm, Arm],
});

class Body {
  turn: T.Quaternion[]; at: T.Vector3[]; hair = [v3(), v3(), v3()]; before = [v3(), v3(), v3()]; tails = [0, 0, 0, 0]; pull = [0, 0, 0, 0]; fresh = true;
  private q = new T.Quaternion(); private q2 = new T.Quaternion(); private e = new T.Euler(0, 0, 0, 'YXZ'); private a = v3(); private b = v3(); private c = v3(); private d = v3(); private pole = v3();
  constructor(readonly s: Skeleton) { this.turn = s.rest.map(() => new T.Quaternion()); this.at = s.rest.map(p => p.clone()); }
  private hang(child: string, parent: string, turn?: T.Quaternion) { const { index: i, rest } = this.s, c = i[child], p = i[parent]; this.at[c].copy(rest[c]).sub(rest[p]).applyQuaternion(this.turn[p]).add(this.at[p]); if (turn) this.turn[c].copy(turn); return c; }
  private aim(bone: string, along: T.Vector3, pole: T.Vector3) { const i = this.s.index[bone]; frame(this.turn[i], along, pole).multiply(this.s.frames[i]); }
  /** Two bones that reach for a point, bending towards the pole. */
  private reach(root: string, mid: string, goal: T.Vector3, pole: T.Vector3, [u, f]: [number, number], end: string) {
    const { index: i } = this.s, from = this.at[i[root]], to = this.d.copy(goal).sub(from), d = clamp(to.length(), .08, (u + f) * .9995); to.normalize();
    const cos = clamp((u * u + d * d - f * f) / (2 * u * d), -1, 1), side = this.c.copy(pole).addScaledVector(to, -pole.dot(to)).normalize();
    const knee = this.at[i[mid]].copy(from).addScaledVector(to, u * cos).addScaledVector(side, u * Math.sqrt(1 - cos * cos)), foot = this.at[i[end]].copy(from).addScaledVector(to, d);
    this.aim(root, this.a.copy(knee).sub(from), pole); this.aim(mid, this.a.copy(foot).sub(knee), pole);
  }
  solve(p: Stance) {
    const { index: i, rest, arm, leg } = this.s, { turn, at } = this;
    at[0].copy(p.pelvis); turn[0].setFromEuler(p.hips); const chest = this.q.setFromEuler(p.chest).clone(), head = new T.Quaternion().setFromEuler(p.head);
    this.hang('spine', 'pelvis', this.q2.slerpQuaternions(turn[0], chest, .5)); this.hang('chest', 'spine', chest); this.hang('neck', 'chest', this.q2.slerpQuaternions(chest, head, .5)); this.hang('head', 'neck', head); this.hang('hair1', 'head', head);
    for (const k of [0, 1]) {
      const s = 'LR'[k], m = k ? 1 : -1, f = p.feet[k], h = this.hang('thigh' + s, 'pelvis'); void h;
      this.pole.set(-Math.sin(f.turn) + m * p.knees, 0, -Math.cos(f.turn)).normalize(); this.b.set(f.x, f.y, -f.ahead); this.reach('thigh' + s, 'shin' + s, this.b, this.pole, leg, 'foot' + s);
      this.e.set(-f.pitch, f.turn, 0); turn[i['foot' + s]].setFromEuler(this.e); this.e.set(-f.toe, f.turn, 0); this.hang('toe' + s, 'foot' + s); turn[i['toe' + s]].setFromEuler(this.e);
      const g = p.arms[k]; this.e.set(0, 0, m * .06 * Math.abs(g.swing)); this.hang('clav' + s, 'chest', this.q.setFromEuler(this.e).premultiply(chest)); this.hang('uarm' + s, 'clav' + s);
      const elbow = i['farm' + s], hand = i['hand' + s];
      if (g.hold) { this.pole.set(m * (.35 + g.out), -1, .55); this.reach('uarm' + s, 'farm' + s, g.hold, this.pole, arm, 'hand' + s); // the elbow points down and out, the arm's own front the other way
        this.pole.negate(); const e = this.a.copy(at[elbow]).sub(at[i['uarm' + s]]).clone(), w = at[hand].clone().sub(at[elbow]); this.aim('uarm' + s, e, this.pole); this.aim('farm' + s, w, this.pole.set(-m * Math.sin(g.twist), .2, -Math.cos(g.twist)).applyQuaternion(chest)); this.aim('hand' + s, w.normalize().add(this.b.set(m * .0, g.wrist, -Math.abs(g.wrist) * .4)), this.pole);
      } else {
        const along = this.a.set(m * Math.sin(g.out), -Math.cos(g.out) * Math.cos(g.swing), -Math.cos(g.out) * Math.sin(g.swing)), front = this.pole.set(-m * Math.sin(g.twist), 0, -Math.cos(g.twist)); front.addScaledVector(along, -front.dot(along)).normalize();
        const lower = this.b.copy(along).multiplyScalar(Math.cos(g.bend)).addScaledVector(front, Math.sin(g.bend)); const U = along.clone().applyQuaternion(chest), F = front.clone().applyQuaternion(chest), W = lower.clone().applyQuaternion(chest);
        this.aim('uarm' + s, U, F); at[elbow].copy(at[i['uarm' + s]]).addScaledVector(U, arm[0]); this.aim('farm' + s, W, F); at[hand].copy(at[elbow]).addScaledVector(W, arm[1]); this.aim('hand' + s, W.addScaledVector(this.c.set(m, 0, .25).applyQuaternion(chest), g.wrist), F);
      }
      for (const [j, c] of ['F', 'B'].entries()) { const n = j * 2 + k; this.e.set(this.tails[n], p.hips.y * .6, m * .02); this.hang(`skirt${c}${s}`, 'pelvis'); turn[i[`skirt${c}${s}`]].setFromEuler(this.e); }
    }
    void rest;
  }
  /** What hangs follows late: the tails of a coat pushed by the thighs, long hair carried by the head and held back by the air. */
  hangs(dt: number, speed: number, t: number, seated: boolean) {
    const { index: i, rest } = this.s, { at } = this;
    for (const k of [0, 1]) {
      const s = 'LR'[k], hip = at[i['thigh' + s]], knee = at[i['shin' + s]], lift = Math.atan2(-(knee.z - hip.z), Math.max(.02, hip.y - knee.y));
      for (const j of [0, 1]) { const n = j * 2 + k, goal = seated ? (j ? -.1 : 1.35) : j ? Math.min(0, lift) * .85 - speed * .13 : Math.max(0, lift) * .85 - speed * .03;
        if (this.fresh) { this.tails[n] = goal; continue; }
        this.pull[n] += ((goal - this.tails[n]) * 150 - this.pull[n] * 13) * dt; this.tails[n] += this.pull[n] * dt; }
    }
    const root = at[i.hair1], head = this.turn[i.head], length = [rest[i.hair1].distanceTo(rest[i.hair2]), rest[i.hair2].distanceTo(rest[i.hair3]), .17], still = this.fresh || dt === 0;
    this.hair.forEach((p, n) => { // two joints and the tip
      const from = n ? this.hair[n - 1] : root;
      if (still) { p.copy(from).add(this.a.set(0, -length[n], .015)); this.before[n].copy(p); }
      else {
        const vx = (p.x - this.before[n].x) * .90, vy = (p.y - this.before[n].y) * .90, vz = (p.z - this.before[n].z) * .90; this.before[n].copy(p);
        p.x += vx + Math.sin(t * 1.7 + n) * .10 * dt * dt * 8; p.y += vy - 9.8 * dt * dt; p.z += vz + (speed * (3.4 + n) + .5 * Math.sin(t * 2.3 - n * .8)) * dt * dt;
      }
      p.sub(from).setLength(length[n]).add(from); const back = at[i.chest].z + .125 + n * .012; if (p.z < back) { p.z = back; p.sub(from).setLength(length[n]).add(from); }
    });
    const pole = this.pole.set(0, 0, 1).applyQuaternion(head).clone();
    this.aim('hair1', this.a.copy(this.hair[0]).sub(root), pole); at[i.hair2].copy(this.hair[0]); this.aim('hair2', this.a.copy(this.hair[1]).sub(this.hair[0]), pole); at[i.hair3].copy(this.hair[1]); this.aim('hair3', this.a.copy(this.hair[2]).sub(this.hair[1]), pole);
    this.fresh = false;
  }
}

// --- How they move --------------------------------------------------------------------------
const PLANTED = .62; // part of the cycle that a foot spends on the ground
const PITCH = [[0, -.36], [.075, 0], [.28, .02], [.50, .58], [PLANTED, .95]], SWING = [[0, .95], [.16, 1.02], [.62, .02], [1, -.36]];
/** One foot of the walk: u is its place in the cycle from the moment the heel lands; step, the length of a step. */
function tread(f: Foot, u: number, step: number, ankle: number) {
  const rock = (pitch: number): [number, number] => { const y = pitch < 0 ? -.045 : .105, z = -ankle + (pitch < 0 ? 0 : .012), c = Math.cos(pitch), s = Math.sin(pitch); return [y - (y * c + z * s), z - (z * c - y * s)]; };
  const front = .505 * step;
  if (u < PLANTED) { f.pitch = track(PITCH, u); const [a, h] = rock(f.pitch); f.ahead = front - 2 * step * u + a; f.y = ankle + h; f.toe = Math.min(f.pitch, 0); return; }
  const v = (u - PLANTED) / (1 - PLANTED), [a0, h0] = rock(.95), [a1, h1] = rock(-.36), from = front - 2 * step * PLANTED + a0, to = front + a1, drift = -2 * step * (1 - PLANTED);
  const v2 = v * v, v3_ = v2 * v; f.pitch = track(SWING, v);
  f.ahead = (2 * v3_ - 3 * v2 + 1) * from + (v3_ - 2 * v2 + v) * drift * -.6 + (3 * v2 - 2 * v3_) * to + (v3_ - v2) * drift * .9;
  f.y = ankle + lerp(h0, h1, smoothstep(v, 0, .8)) + .034 * Math.sin(Math.PI * Math.min(1, v * 1.15)) ** 2; f.toe = f.pitch * smoothstep(v, 0, .3);
}

const shape = (color: string) => { const c = new T.Color(color); return [c.r, c.g, c.b]; };
/** Two waves that do not repeat together, -1 to 1. */
const drift = (t: number, seed: number) => .6 * Math.sin(t + seed * 6.1) + .4 * Math.sin(t * 1.73 + seed * 11.7);

type World = {
  info: Skeletons; model: (name: string) => T.BufferGeometry; scene: T.Scene; shared: Record<string, T.IUniform>; sun: readonly number[]; still: boolean;
  ground: (x: number, z: number) => number; keep: <D extends { dispose(): void }>(thing: D) => D; pole: (geometry: T.BufferGeometry) => T.Mesh;
};
export function crowd(people: Person[], { info, model, scene, shared, sun, still, ground, keep, pole }: World) {
  const kinds = { w: skeleton(info, 'w'), m: skeleton(info, 'm') }, data = new Float32Array(WIDTH * 4 * people.length), folk = keep(new T.DataTexture(data, WIDTH, people.length, T.RGBAFormat, T.FloatType));
  folk.minFilter = folk.magFilter = T.NearestFilter; folk.needsUpdate = true;
  const uniforms = { ...shared, folk: { value: folk }, faces: { value: keep(drawFaces()) } }, code = skinnedVertex.replace('SUN_', sun.map(x => x.toFixed(5)).join(','));
  const paint = (defines: Record<string, number>, options: T.ShaderMaterialParameters) => keep(new T.ShaderMaterial({ vertexShader: code, fragmentShader: fragment, uniforms, defines, ...options }));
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
    const kind = kinds[p.sex], cell = (k: number, v: number[]) => data.set(v, (i * WIDTH + k) * 4), c = p.colors;
    [c.skin ?? '#f4c8b0', c.hair, c.top, c.inner, c.legs, c.shoes, c.trim, c.extra ?? c.top, '#23242b', '#ffffff', c.eyes ?? (p.sex === 'w' ? '#8a5a3c' : '#6b4a35')].forEach((color, k) => cell(84 + k, [...shape(color), 1]));
    cell(95, [kind.rest[kind.index.head].y - .008, p.sex === 'm' ? 1 : 0, 0, 0]);
    const length = p.path?.getLength() ?? 0;
    return { p, i, kind, body: new Body(kind), pose: stance(), seed: (i * .6180339) % 1, scale: p.size ?? 1, length, along: (p.start ?? 0) * length, phase: (i * .377) % 1, look: [0, 0], seen: false, root: new T.Matrix4(), old: v3(1e9), dodge: 0, yaw: p.turn ?? 0, spot: v3(...(p.at ?? [1e9, 0, 0])), rod: p.pose === 'pole' && stick ? pole(stick) : null };
  });
  type Someone = typeof folks[number];

  function walk({ pose: o, kind, phase, p, seed }: Someone) {
    const w = p.sex === 'w', step = kind.height * (w ? .41 : .415), ankle = kind.rest[kind.index.footR].y, hip = kind.rest[kind.index.thighR], beat = phase * TAU, reach = (kind.leg[0] + kind.leg[1]) * .998, stand = kind.rest[0].y - hip.y;
    // The right heel lands at 0, the left one half a cycle later.
    let high = kind.rest[0].y - .004;
    const sway = (w ? .020 : .014) * Math.sin(beat);
    for (const k of [0, 1]) {
      const f = o.feet[k], m = k ? 1 : -1; tread(f, (phase + (k ? 0 : .5)) % 1, step, ankle); f.x = m * (w ? .022 : .062); f.turn = -m * (w ? .03 : .10);
      const dx = f.x - sway - m * hip.x, h = f.y + Math.sqrt(Math.max(.01, reach * reach - f.ahead * f.ahead - dx * dx)) + stand, d = high - h; high = Math.min(high, h) - .006 * Math.exp(-Math.abs(d) / .012);
    }
    const c = Math.cos(beat), s = Math.sin(beat);
    o.pelvis.set(sway, high, -.012); o.hips.set(w ? -.05 : -.03, (w ? .16 : .11) * c, (w ? -.075 : -.035) * s); // the hip of the swinging leg drops
    o.chest.set(w ? .035 : -.01, (w ? -.10 : -.12) * c, (w ? .040 : .018) * s); o.head.set(-.02 - .012 * Math.cos(beat * 2 + .6), .02 * c, -.010 * s);
    for (const k of [0, 1]) {
      const m = k ? -1 : 1, late = Math.cos(beat - .30), a = o.arms[k], fore = Math.max(0, m * Math.cos(beat - .55)); // each arm goes with the other leg
      a.hold = null; a.swing = m * late * (w ? .40 : .42) - (w ? .10 : .02); a.out = (w ? .23 : .17) + .03 * Math.abs(late); a.bend = (w ? .20 : .26) + fore * (w ? .34 : .30); a.twist = w ? .25 : .30; a.wrist = w ? .26 - .22 * m * Math.cos(beat - 1.0) : .05;
    }
    void seed;
  }
  const HANDS = [v3(), v3()];
  function stay({ pose: o, kind, p, seed, rod, scale }: Someone, t: number) {
    const w = p.sex === 'w', rest = kind.rest, i = kind.index, ankle = rest[i.footR].y, breath = Math.sin(t * 1.5 + seed * 9);
    const [L, R] = o.arms, both = (f: (a: Arm, m: number) => void) => { f(L, -1); f(R, 1); };
    if (p.pose === 'sit' || p.pose === 'crouch') {
      const sit = p.pose === 'sit', seat = sit ? (p.seat ?? .43) / scale : .17; o.pelvis.set(0, seat + (w ? .105 : .115), sit ? 0 : .06); o.hips.set(sit ? .10 : -.35, 0, 0); o.chest.set((sit ? -.04 : -.50) + .012 * breath, .04 * drift(t * .3, seed), 0); o.head.set(sit ? -.03 : -.06, .3 * drift(t * .22, seed), 0); o.knees = sit ? (w ? -.05 : .22) : .38;
      for (const k of [0, 1]) { const m = k ? 1 : -1; Object.assign(o.feet[k], { x: m * (w && sit ? .055 : .12), y: ankle, ahead: sit ? kind.leg[0] * .98 + (k ? .05 : -.04) : .15 + k * .05, pitch: 0, toe: 0, turn: -m * (w ? .02 : .2) }); }
      both((a, m) => { const h = HANDS[m > 0 ? 1 : 0]; if (sit) h.set(m * (w ? .055 : .10), seat + (w ? .165 : .19), -kind.leg[0] * (w ? .52 : .74)); else h.set(m * .05, .50, -.40); a.hold = h; a.out = .2; a.twist = 1.0; a.wrist = sit ? -.1 : -.5; }); return;
    }
    if (p.pose === 'pole') { // plants the pole ahead, walks his weight against it, and lifts it again
      const c = (t / 5.5 + seed * 0) % 1, push = smoothstep(c, .26, .80) * (1 - smoothstep(c, .88, 1)), lift = c > .8 ? smoothstep(c, .80, .92) * (1 - smoothstep(c, .97, 1)) : 1 - smoothstep(c, .02, .20), tilt = lerp(.26, -.52, push);
      o.pelvis.set(-.02, rest[0].y - .05 - .03 * push, -.05 + -.09 * push); o.hips.set(-.10 - .10 * push, .28, 0); o.chest.set(-.12 - .22 * push, .42 - .22 * push, 0); o.head.set(-.05, .1, 0); o.knees = .1;
      Object.assign(o.feet[0], { x: -.13, y: ankle, ahead: .19, pitch: 0, toe: 0, turn: .1 }); Object.assign(o.feet[1], { x: .13, y: ankle + .03 * push, ahead: -.24, pitch: .30 * push, toe: 0, turn: -.45 });
      const y = 1.13 + .20 * lift, ahead = .36 - .06 * push, dx = -.10, dy = Math.cos(tilt), dz = -Math.sin(tilt); HANDS[0].set(-.27, y, -ahead); HANDS[1].set(-.27 - dx * .32, y + dy * .32, -ahead + dz * .32);
      both((a, m) => { a.hold = HANDS[m > 0 ? 1 : 0]; a.out = .35; a.twist = .5; a.wrist = 0; });
      if (rod) { const n = v3(-dx, dy, dz).normalize(); rod.position.copy(HANDS[0]).addScaledVector(n, -.45).add(v3(-.02, 0, -.06)); rod.quaternion.setFromUnitVectors(v3(0, 1, 0), n); rod.scale.set(1, 3.9, 1); }
      return;
    }
    // The weight rests on one leg; now and then it goes over to the other.
    const lean = clamp(2.6 * drift(t * .16, seed), -1, 1), m0 = lean;
    o.knees = .06; o.pelvis.set(.030 * m0, rest[0].y - .014 - .004 * (1 - Math.abs(m0)), 0); o.hips.set(-.03, .07 * m0, .075 * m0); o.chest.set((w ? .03 : 0) + .010 * breath, -.05 * m0, -.045 * m0); o.head.set(-.01, .24 * drift(t * .21, seed + .4), .03 * m0);
    for (const k of [0, 1]) { const m = k ? 1 : -1, free = Math.max(0, -m * m0); Object.assign(o.feet[k], { x: m * (w ? .078 : .125), y: ankle, ahead: free * .075 - (1 - free) * .015, pitch: 0, toe: 0, turn: -m * (.16 + .16 * free) }); }
    both((a, m) => { a.hold = null; a.swing = .02 + .02 * breath + (w ? -.05 : 0); a.out = (w ? .19 : .16) + .02 * m * m0; a.bend = w ? .26 : .22; a.twist = .3; a.wrist = w ? .16 : .03; });
    if (p.pose === 'phone') { o.head.x = -.32; o.head.y *= .2; R.hold = HANDS[1].set(.075, rest[i.chest].y + .015 + .004 * breath, -.30); R.out = .1; R.twist = -1.3; R.wrist = .5; if (seed > .5) { L.hold = HANDS[0].set(-.03, rest[i.chest].y - .075, -.25); L.out = .1; L.twist = -1.3; L.wrist = .25; } }
    if (p.pose === 'hip') { const a = w ? R : L, m = w ? 1 : -1; a.hold = HANDS[w ? 1 : 0].set(m * .165 + o.pelvis.x, rest[0].y + .085, .0); a.out = 1.5; a.twist = -.2; a.wrist = -.4; }
    if (p.pose === 'talk') both((a, m) => { const g = smoothstep(drift(t * .9 + m, seed + m * .2), .0, .7); a.swing += .30 * g; a.bend += 1.15 * g + .12 * g * Math.sin(t * 3.1 + m); a.twist += .15 * g; a.wrist += .25 * g * Math.sin(t * 2.3 + seed * 5); });
  }

  const here = v3(), next = v3(), rot = new T.Quaternion(), up = v3(0, 1, 0), size = v3(), m = new T.Matrix4(), bone = new T.Matrix4(), away = v3(), eyes = v3(), place = new T.Matrix4();
  function put(f: Someone, t: number, dt: number, eye: T.Vector3) {
    const { p, body, pose, kind, scale } = f;
    if (p.path) {
      const u = (f.along / f.length % 1 + 1) % 1; p.path.getPointAt(u, here); p.path.getPointAt((u + .45 / f.length) % 1, next); const yaw = Math.atan2(-(next.x - here.x), -(next.z - here.z)), aside = (p.aside ?? 0) + f.dodge;
      let d = yaw - f.yaw; d -= Math.round(d / TAU) * TAU; f.yaw = f.old.x > 1e8 ? yaw : f.yaw + d * Math.min(1, dt * 7);
      here.x += Math.cos(yaw) * aside; here.z -= Math.sin(yaw) * aside; here.y = ground(here.x, here.z);
      // Gives way, to the right, to whoever is ahead or beside.
      let give = 0; const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
      for (const g of folks) if (g !== f && !g.p.aboard && !(g.p.path === p.path && g.p.start === p.start)) { const at = g.p.path ? g.old : g.spot; if (at.x > 1e8) continue; const dx = at.x - here.x, dz = at.z - here.z, side = dx * c - dz * s, front = -dx * s - dz * c; if (front > -.6 && front < 2.6 && Math.abs(side) < .85) give += (side > -.12 ? -1 : 1) * (.85 - Math.abs(side)) * smoothstep(-front, -2.6, -1.2); }
      f.dodge += (clamp(f.dodge + give, -.95, .95) - f.dodge) * Math.min(1, dt * 2) - f.dodge * Math.min(1, dt * .5);
      // The legs go as far as the body does: that is what keeps the feet from sliding.
      if (f.old.x < 1e8) f.phase = (f.phase + Math.hypot(here.x - f.old.x, here.z - f.old.z) / (2 * scale * kind.height * (p.sex === 'w' ? .41 : .415))) % 1; f.old.copy(here); f.along += dt * (p.pace ?? 1.2);
    } else here.set(...p.at!);
    f.root.compose(here, rot.setFromAxisAngle(up, f.yaw), size.setScalar(scale)); if (p.aboard) f.root.premultiply(p.aboard.matrixWorld);
    if (p.path) walk(f); else stay(f, t);
    if (p.path) { const c = Math.cos(f.yaw), s = Math.sin(f.yaw); for (const q of pose.feet) { const x = q.x * scale, z = -q.ahead * scale; q.y += clamp((ground(here.x + x * c + z * s, here.z - x * s + z * c) - here.y) / scale, -.12, .12); } }
    // Who comes close is looked at.
    eyes.copy(eye).applyMatrix4(m.copy(f.root).invert()); const h = kind.rest[kind.index.head].y + .1, far = Math.hypot(eyes.x, eyes.z), yaw = Math.atan2(-eyes.x, -eyes.z), near = still || p.pose === 'phone' || p.pose === 'pole' ? 0 : smoothstep(6.5, far, 4.) * (far < 6.5 ? 1 : 0) * smoothstep(-Math.abs(yaw), -1.9, -1.4), k = 1 - Math.exp(-dt * 3.2);
    f.look[0] += (near * clamp(yaw, -1.05, 1.05) - f.look[0]) * k; f.look[1] += (near * clamp(Math.atan2(eyes.y - h, far), -.35, .4) - f.look[1]) * k; pose.head.y = pose.head.y * (1 - near) + f.look[0]; pose.head.x += f.look[1]; pose.chest.y += f.look[0] * .18;
    body.solve(pose); body.hangs(dt, p.path ? p.pace ?? 1.2 : 0, t + f.seed * 9, p.pose === 'sit' || p.pose === 'crouch');
    const row = f.i * WIDTH * 4, set = (k: number, v: ArrayLike<number>) => data.set(v, row + k * 4);
    for (let b = 0; b < 28; b++) {
      bone.makeRotationFromQuaternion(body.turn[b]); const r = kind.rest[b], e = bone.elements, a = body.at[b]; e[12] = a.x - (e[0] * r.x + e[4] * r.y + e[8] * r.z); e[13] = a.y - (e[1] * r.x + e[5] * r.y + e[9] * r.z); e[14] = a.z - (e[2] * r.x + e[6] * r.y + e[10] * r.z);
      const q = bone.premultiply(f.root).elements; for (let j = 0; j < 3; j++) { const o = row + (b * 3 + j) * 4; data[o] = q[j]; data[o + 1] = q[4 + j]; data[o + 2] = q[8 + j]; data[o + 3] = q[12 + j]; }
    }
    const wink = (t * .27 + f.seed * 7) % 1; data[row + 95 * 4 + 2] = !still && wink > .966 ? 1 : 0;
    // The ground under them, as a plane for their shade.
    if (p.aboard) { place.copy(f.root); set(96, [0, 0, place.elements[13], 1]); } else { const x = here.x, z = here.z, y = p.path ? here.y : here.y, gx = p.path || y > 1.7 ? (ground(x + .6, z) - ground(x - .6, z)) / 1.2 : 0, gz = p.path || y > 1.7 ? (ground(x, z + .6) - ground(x, z - .6)) / 1.2 : 0; set(96, [gx, gz, y - gx * x - gz * z, 1]); }
    if (f.rod) { f.rod.updateMatrix(); f.rod.matrixWorld.copy(f.root).multiply(f.rod.matrix); }
  }
  return {
    folks,
    /** Moves everybody, and chooses who is drawn and how finely. */
    move(t: number, dt: number, camera: T.PerspectiveCamera, wide: number) {
      for (const b of batches.values()) b.g.instanceCount = 0;
      const ahead = away.set(0, 0, -1).applyQuaternion(camera.quaternion).clone();
      for (const f of folks) {
        if (f.p.aboard) here.setFromMatrixPosition(f.p.aboard.matrixWorld); else if (f.p.path) here.copy(f.old.x > 1e8 ? f.p.path.getPointAt(f.along / f.length % 1) : f.old); else here.set(...f.p.at!);
        const d = here.sub(camera.position).length(), seen = d < 9 || (d < 190 && here.dot(ahead) / d > Math.cos(Math.min(1.5, wide + .12)));
        if (!seen) { if (f.p.path) { f.along += dt * (f.p.pace ?? 1.2); f.old.x = 1e9; f.dodge = 0; } f.body.fresh = true; if (f.rod) f.rod.visible = false; continue; }
        if (f.rod) f.rod.visible = true;
        put(f, t, dt, camera.position); const lod = d > 20 ? 1 : 0;
        for (const name of partsOf(f.p)) { const b = batches.get(`${name}_${lod}`)!; b.who.array[b.g.instanceCount++] = f.i; }
      }
      for (const b of batches.values()) { for (const mesh of b.meshes) mesh.visible = b.g.instanceCount > 0; b.who.needsUpdate = true; }
      folk.needsUpdate = true;
    },
  };
}
