import * as THREE from 'three';

// 青花 (Qīnghuā): Jumper as Ming blue-and-white porcelain, made the way
// jumper-design's `.skin` route allows. The upper shell is painted per
// triangle with four colours (the AMS 3MF that `assemble` reads), every other
// part is only recoloured, and the lid knob belongs to the shell visual.
// Nothing physical changes. scripts/jumper-design/qinghua_shell.py ports
// `paint`, `maxEdge` and the knob exactly.

/** White glaze, cobalt line, pale wash (分水) and heaped deep cobalt. */
export const palette = ['#f3f2ec', '#22418f', '#9fb3dd', '#14275a'] as const;
/** Triangles are split until no edge exceeds `maxEdge` wherever the paint changes across them, and `smoothEdge` elsewhere. */
export const maxEdge = .00125, smoothEdge = .006;
const TAU = Math.PI * 2;
const around = (x: number, y: number) => Math.atan2(y, x) * .095;           // ≈ metres along the shell's girth
const wrap = (v: number, period: number) => v - period * Math.round(v / period);  // centred in its cell
const petal = (a: number, base: number, reach: number) => base + reach * Math.abs(Math.cos(4 * a)) ** .7;

/** Colour slot of a shell triangle from its centroid, in the shell body frame (metres, +X forward, +Z up). */
export function paint(x: number, y: number, z: number): number {
  // 宝珠钮: the jewel knob — cobalt cap, a band, white glaze.
  if (z > .0415) return z > .0545 || Math.abs(z - .0475) < .0011 ? 1 : 0;
  const r = Math.hypot(x, y), a = Math.atan2(y, x), s = around(x, y);
  if (z > .029) {
    // Crown medallion: a double lotus around the knob, framed by two rings.
    if (r < .013) return 3;
    const inner = petal(a, .013, .011), outer = petal(a + Math.PI / 8, .021, .011);
    if (Math.abs(r - inner) < .0009 || Math.abs(r - outer) < .0009) return 1;
    if (r < inner) return 2;
    if (r < outer) return Math.abs(Math.sin(4 * (a + Math.PI / 8))) * r < .0006 && r < outer - .003 ? 1 : 0;
    if (Math.abs(r - .0365) < .0009 || Math.abs(r - .0405) < .0006) return 1;
    if (r > .0365 && r < .0405) return Math.abs(wrap(a, TAU / 36)) * r < .0009 ? 3 : 0;
    // 如意云头: a ruyi cloud head on each corner, outlined and washed.
    for (let k = 0; k < 4; k++) {
      const c = Math.PI / 4 + k * Math.PI / 2, cx = Math.cos(c) * .066, cy = Math.sin(c) * .066;
      const ux = Math.cos(c), uy = Math.sin(c), dx = x - cx, dy = y - cy, along = dx * ux + dy * uy, side = -dx * uy + dy * ux;
      const lobes = Math.min(Math.hypot(along - .004, side), Math.hypot(along + .002, side - .0055), Math.hypot(along + .002, side + .0055));
      if (Math.abs(lobes - .0055) < .0008) return 1;
      if (lobes < .0055) return lobes < .002 ? 3 : 2;
    }
    return 0;
  }
  // Girth bands, top to bottom, each between cobalt fillets.
  if (Math.abs(z - .0285) < .0005 || Math.abs(z - .0235) < .0005 || Math.abs(z - .0125) < .0005 || Math.abs(z - .0045) < .0005) return 1;
  if (z > .024) {
    // 海水: overlapping wave scales.
    const row = z > .0262 ? 0 : 1, u = wrap(s + row * .005, .01), d = Math.hypot(u, z - (row ? .0262 : .0285));
    return Math.abs(d - .0034) < .0006 || Math.abs(d - .0019) < .0005 ? 1 : 0;
  }
  if (z > .013) {
    // 缠枝莲: a scrolling lotus vine with leaves and blossoms on alternate crests.
    const wave = .018 + .0028 * Math.sin(s * TAU / .04);
    if (Math.abs(z - wave) < .0007) return 1;
    const cell = wrap(s, .02), crest = Math.round(s / .02), up = crest % 2 === 0 ? 1 : -1;
    const fx = cell, fz = z - (.018 + up * .0026);
    const fr = Math.hypot(fx, fz), fa = Math.atan2(fz, fx);
    if (fr < .0018) return 3;
    if (fr < .0018 + .0022 * Math.abs(Math.cos(2.5 * fa))) return 2;
    const lx = wrap(s - .01, .02), lz = z - .018 + up * .002;
    if ((lx / .0042) ** 2 + (lz / .0016) ** 2 < 1) return 1;
    return 0;
  }
  if (z > .005) {
    // 莲瓣: upright lotus-petal panels around the foot.
    const u = wrap(s, .016), top = .0118 - .0058 * (u / .0075) ** 2;
    if (Math.abs(u) > .0075) return 0;
    if (Math.abs(z - top) < .0007 || (Math.abs(Math.abs(u) - .0072) < .0005 && z < top)) return 1;
    const inside = .0102 - .0058 * (u / .0052) ** 2;
    return Math.abs(u) < .0052 && z < inside ? 2 : 0;
  }
  return z < .0034 ? 1 : 0;
}

const pad = /foot_tip|palm_pad|finger_tip/, dark = /base_link|camera_link|tof_sensor|grip_insert|thigh_link/;
/** Limbs and body: recoloured only. Porcelain white limbs, cobalt pads, deep cobalt joints. */
export const limbColour = (name: string) => pad.test(name) ? palette[1] : dark.test(name) ? palette[3] : /hip_link|upper_arm/.test(name) ? palette[2] : palette[0];

/** Split each triangle in four while it is longer than `smoothEdge`, or than `maxEdge` where its corners, edge midpoints
 * and centroid don't share one colour. Normals are interpolated. qinghua_shell.py's `refine` is the same rule. */
function subdivide(source: THREE.BufferGeometry) {
  const p = source.attributes.position.array, n = source.attributes.normal.array, positions: number[] = [], normals: number[] = [], inner: boolean[] = [];
  const stack: number[][] = [];
  for (let i = 0; i < p.length; i += 9) stack.push([...Array.from(p.slice(i, i + 9)), ...Array.from(n.slice(i, i + 9))]);
  const corner = (t: number[], i: number) => [t[i * 3], t[i * 3 + 1], t[i * 3 + 2], t[9 + i * 3], t[10 + i * 3], t[11 + i * 3]];
  const mid = (t: number[], a: number, b: number) => { const A = corner(t, a), B = corner(t, b), m = A.map((v, k) => (v + B[k]) / 2), l = Math.hypot(m[3], m[4], m[5]) || 1; return [m[0], m[1], m[2], m[3] / l, m[4] / l, m[5] / l]; };
  const tri = (a: number[], b: number[], c: number[]) => [...a.slice(0, 3), ...b.slice(0, 3), ...c.slice(0, 3), ...a.slice(3), ...b.slice(3), ...c.slice(3)];
  while (stack.length) {
    const t = stack.pop()!, edge = (a: number, b: number) => Math.hypot(t[a * 3] - t[b * 3], t[a * 3 + 1] - t[b * 3 + 1], t[a * 3 + 2] - t[b * 3 + 2]);
    // The shell's inner face is never seen: left as cast, in white glaze.
    const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
    const facing = (e1[1] * e2[2] - e1[2] * e2[1]) * (t[0] + t[3] + t[6]) + (e1[2] * e2[0] - e1[0] * e2[2]) * (t[1] + t[4] + t[7]) + (e1[0] * e2[1] - e1[1] * e2[0]) * (t[2] + t[5] + t[8]);
    if (facing <= 0) { for (let k = 0; k < 9; k++) { positions.push(t[k]); normals.push(t[9 + k]); } inner.push(true); continue; }
    const longest = Math.max(edge(0, 1), edge(1, 2), edge(2, 0)), at = (u: number, v: number, w: number) => paint(u * t[0] + v * t[3] + w * t[6], u * t[1] + v * t[4] + w * t[7], u * t[2] + v * t[5] + w * t[8]);
    const uniform = () => { const c = at(1 / 3, 1 / 3, 1 / 3); return [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5]].every(([u, v, w]) => at(u, v, w) === c); };
    if (longest <= maxEdge || (longest <= smoothEdge && uniform())) { for (let k = 0; k < 9; k++) { positions.push(t[k]); normals.push(t[9 + k]); } inner.push(false); continue; }
    const ab = mid(t, 0, 1), bc = mid(t, 1, 2), ca = mid(t, 2, 0);
    stack.push(tri(corner(t, 0), ab, ca), tri(ab, corner(t, 1), bc), tri(ca, bc, corner(t, 2)), tri(ab, bc, ca));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.userData.inner = inner;
  return geometry;
}
/** Per-triangle colours from `paint`, as the AMS 3MF assigns them. */
function painted(geometry: THREE.BufferGeometry) {
  const position = geometry.attributes.position, colors = new Float32Array(position.count * 3), rgb = palette.map(c => new THREE.Color(c));
  for (let i = 0; i < position.count; i += 3) {
    const c = rgb[geometry.userData.inner?.[i / 3] ? 0 : paint((position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3, (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3, (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3)];
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}
/** 宝珠钮: a jewel on a short neck, centred on the crown (shell frame). Same profile as the Python. */
export const knobProfile: [number, number][] = [[0, .0395], [.0105, .0395], [.0105, .0425], [.0068, .0435], [.0062, .0445], [.0085, .0465], [.0092, .049], [.0078, .0525], [.0048, .0555], [.0018, .0575], [0, .058]];

export function dressQinghua(name: string, mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) {
  const material = mesh.material;
  material.vertexColors = false; material.roughness = .18; material.metalness = 0;
  if (material instanceof THREE.MeshPhysicalMaterial) { material.clearcoat = 1; material.clearcoatRoughness = .06; material.sheen = 0; }
  if (name === 'display_module_link_visual') { material.color.set('#0d0f14'); eyes(mesh); return; }
  if (name !== 'upper_shell_link_visual') { material.color.set(limbColour(name)); return; }
  mesh.userData.plain ??= mesh.geometry;
  mesh.geometry = painted(subdivide((mesh.userData.plain as THREE.BufferGeometry).toNonIndexed())); material.vertexColors = true; material.color.set('#ffffff'); material.needsUpdate = true;
  const knob = new THREE.Mesh(painted(subdivide(new THREE.LatheGeometry(knobProfile.map(([r, z]) => new THREE.Vector2(r, z)), 32).rotateX(Math.PI / 2).toNonIndexed())), material);
  knob.castShadow = knob.receiveShadow = true; knob.userData.dress = true; mesh.add(knob);
}

/** Round, pale-cobalt eyes on the display (its plane: +X normal, +Y up, +Z across, as in marea.ts). Each part is
 * tagged `userData.eye` (iris, glint, happy) so a page can animate them; the happy arcs (^ ^) start hidden. */
function eyes(mesh: THREE.Mesh) {
  const display = new THREE.Group();
  display.position.set(-0.001748549, 0.000016063, -0.000652644);
  display.quaternion.set(0.674767937, -0.211454873, 0.211535150, 0.674705823).normalize();
  display.userData.dress = true; display.userData.eyes = true; mesh.add(display);
  const basic = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity });
  const eye = basic(palette[2]), glint = basic('#ffffff'), happy = basic(palette[2], 0);
  for (const side of [-1, 1]) {
    const iris = new THREE.Mesh(new THREE.CircleGeometry(.0078, 32).rotateY(Math.PI / 2), eye); iris.position.set(.0023, 0, side * .022);
    const spark = new THREE.Mesh(new THREE.CircleGeometry(.0022, 16).rotateY(Math.PI / 2), glint); spark.position.set(.0026, .0028, side * .022 - .0024);
    const arc = new THREE.Mesh(new THREE.RingGeometry(.0052, .0076, 32, 1, Math.PI * .14, Math.PI * .72).rotateY(Math.PI / 2), happy); arc.position.set(.0024, -.002, side * .022); arc.visible = false;
    iris.userData.eye = 'iris'; spark.userData.eye = 'glint'; arc.userData.eye = 'happy';
    for (const part of [iris, spark, arc]) part.userData.rest = part.position.clone();
    display.add(iris, spark, arc);
  }
}
