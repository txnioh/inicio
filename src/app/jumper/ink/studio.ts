import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { mujocoModule, type AssetManifest } from '../assets';
import { deposit, type BrushSettings, type Paper, type Stroke } from './brush';
import { InkPhysics, brushGeometry } from './physics';

export type StudioStats = { ready: boolean; running: boolean; done: boolean; progress: number; force: number; contacts: number; speed: number; error: number; ink: number; stroke: number; total: number; torque: number; warning: string };
export const initialStats: StudioStats = { ready: false, running: false, done: false, progress: 0, force: 0, contacts: 0, speed: 0, error: 0, ink: 1, stroke: 0, total: 0, torque: 0, warning: '' };
export type View = 'studio' | 'paper' | 'brush';

const background = '#efeee9';
// Tuft skin: rings along the filaments, each the convex outline of the physical hairs.
const rings = 10, sides = 16, tuftRoot = .0045;

function lathe(profile: [number, number][], segments = 28) {
  const geometry = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), segments);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}
/** Bamboo handle: slightly irregular culm with raised nodes, along the tool's +Z. */
function bambooHandle() {
  const bottom = brushGeometry.ferrule + .007, top = brushGeometry.shaftCenter + brushGeometry.shaftLength / 2, r = brushGeometry.shaftRadius;
  const nodes = [bottom + .046, bottom + .105];
  const profile: [number, number][] = [[0, bottom], [r * .98, bottom]];
  for (let z = bottom + .002; z < top - .003; z += .0012) {
    const bump = nodes.reduce((sum, n) => sum + .00045 * Math.exp(-(((z - n) / .0013) ** 2)) - .00012 * Math.exp(-(((z - n - .003) / .002) ** 2)), 0);
    profile.push([r + bump, z]);
  }
  profile.push([r * .97, top - .0015], [r * .82, top - .0002], [r * .3, top], [0, top]);
  const geometry = lathe(profile, 32);
  const color = new THREE.Color(), colors: number[] = [], position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i), angle = Math.atan2(position.getY(i), position.getX(i));
    const node = nodes.reduce((sum, n) => sum + Math.exp(-(((z - n) / .0016) ** 2)), 0);
    const grain = .5 + .5 * Math.sin(angle * 23 + Math.sin(z * 900) * 2);
    color.set('#c19a5b').lerp(new THREE.Color('#a47a42'), grain * .35).lerp(new THREE.Color('#5d4123'), Math.min(1, node * .85 + (z > top - .004 ? .5 : 0)));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}
function physical(color: THREE.ColorRepresentation, options: THREE.MeshPhysicalMaterialParameters = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: .6, ...options });
}

export class InkStudio {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, .003, 10);
  private orbit: OrbitControls;
  private resize: ResizeObserver;
  private abort = new AbortController();
  private disposed = false;
  private frame = 0;
  private previous = 0;
  private accumulator = 0;
  private reportAt = 0;
  private current: View = 'studio';
  private physics!: InkPhysics;
  private visuals: { mesh: THREE.Object3D; body: number; p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  // Painting arm and handle: see-through in the top view, which they would otherwise hide.
  private ghosts: THREE.Material[] = [];
  private inkCanvas = document.createElement('canvas');
  private inkContext: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private hairGeometry = new THREE.BufferGeometry();
  private hairPositions = new Float32Array(61 * 6 * 2 * 3);
  private tuftGeometry = new THREE.BufferGeometry();
  private tuftPositions = new Float32Array((rings * sides + 1) * 3);
  private tuftColors = new Float32Array((rings * sides + 1) * 3);
  private get paper(): Paper { return this.physics?.paper ?? { x: .15, y: .15, z: .026, size: .105, angle: -Math.PI / 4 }; }
  private get data() { return this.physics.data; }
  private get brush() { return this.physics.brush; }

  constructor(private host: HTMLElement, private output: HTMLCanvasElement, public settings: BrushSettings, private onStats: (stats: StudioStats) => void, private onError: (error: string) => void) {
    this.inkCanvas.width = this.inkCanvas.height = 1200;
    this.inkContext = this.inkCanvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.inkCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    this.renderer.setClearColor(background);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.setAttribute('aria-label', 'Jumper pintando en una simulación 3D. Arrastra para girar la cámara.');
    host.append(this.renderer.domElement);
    this.scene.fog = new THREE.Fog(background, 1.4, 3.2);
    this.camera.up.set(0, 0, 1);
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = true; this.orbit.dampingFactor = .08; this.orbit.minDistance = .08; this.orbit.maxDistance = 1.6;
    this.orbit.maxPolarAngle = Math.PI * .48;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    this.scene.environmentIntensity = .55; pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#cfc6b8', 1.6));
    const sun = new THREE.DirectionalLight('#fff3df', 3.1); sun.position.set(-.35, .45, 1.1);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = sun.shadow.camera.bottom = -.45;
    sun.shadow.camera.right = sun.shadow.camera.top = .45; sun.shadow.camera.near = .1; sun.shadow.camera.far = 3;
    sun.shadow.bias = -.0002; sun.shadow.normalBias = .0008; sun.shadow.radius = 4; this.scene.add(sun);
    const rim = new THREE.DirectionalLight('#dfe8ff', .9); rim.position.set(.8, -.6, .5); this.scene.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: '#ebe9e2', roughness: 1 }));
    floor.position.z = -.001; floor.receiveShadow = true; this.scene.add(floor);
    this.hairGeometry.setAttribute('position', new THREE.BufferAttribute(this.hairPositions, 3));
    const hairs = new THREE.LineSegments(this.hairGeometry, new THREE.LineBasicMaterial({ color: '#18130f', transparent: true, opacity: .32 }));
    hairs.frustumCulled = false; this.scene.add(hairs);
    this.buildTuft();
    this.resize = new ResizeObserver(() => {
      const { width, height } = host.getBoundingClientRect();
      this.renderer.setSize(width, height); this.camera.aspect = width / Math.max(height, 1);
      // On wide screens the drawing card covers the left; frame the scene in the remaining space.
      const shift = width > 760 ? Math.min(190, width * .12) : 0;
      if (shift) this.camera.setViewOffset(width, height, -shift, 0, width, height); else this.camera.clearViewOffset();
      this.camera.updateProjectionMatrix();
      this.view(this.current);
    });
    this.resize.observe(host); this.view('studio'); this.clear();
  }

  async load() {
    const signal = this.abort.signal;
    const read = async (path: string) => { const response = await fetch(`/jumper/${path}`, { signal }); if (!response.ok) throw new Error(`No se pudo cargar ${path}`); return response; };
    const [mj, manifest, contract, physicalConfig] = await Promise.all([mujocoModule(), read('manifest.json').then(r => r.json()) as Promise<AssetManifest>, read('app/locomotion.json').then(r => r.json()), read('physics.json').then(r => r.json())]);
    if (this.disposed) return;
    const [xml, binary] = await Promise.all([read(manifest.runtime.model).then(r => r.text()), read(manifest.runtime.geometry).then(async r => {
      const bytes = await r.arrayBuffer(); const head = new Uint8Array(bytes, 0, 2);
      return head[0] === 31 && head[1] === 139 ? new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : bytes;
    })]);
    if (!mj.FS.analyzePath('/jumper', false).exists) mj.FS.mkdir('/jumper');
    const queue = [...manifest.runtime.meshes];
    await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) { const path = queue.shift()!; const bytes = new Uint8Array(await (await read(path)).arrayBuffer()); if (this.disposed) return; let dir = '/jumper'; for (const part of path.split('/').slice(0, -1)) { dir += `/${part}`; if (!mj.FS.analyzePath(dir, false).exists) mj.FS.mkdir(dir); } mj.FS.writeFile(`/jumper/${path}`, bytes); } }));
    if (this.disposed) return;
    this.physics = new InkPhysics(mj, xml, contract, physicalConfig, this.settings);
    this.buildRobot(manifest, binary, mj);
    this.buildBrush();
    this.buildDesk();
    this.view(this.current); this.frame = requestAnimationFrame(this.tick);
    this.report();
  }

  private attach(mesh: THREE.Object3D, body: number, p = new THREE.Vector3(), q = new THREE.Quaternion()) {
    mesh.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true; });
    this.scene.add(mesh); this.visuals.push({ mesh, body, p, q });
  }

  private buildRobot(manifest: AssetManifest, binary: ArrayBuffer, mj: Awaited<ReturnType<typeof mujocoModule>>) {
    const geometries = manifest.runtime.geometries.map(g => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(binary, g.vertices, g.vertexCount), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(binary, g.normals, g.vertexCount), 3)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(binary, g.faces, g.faceCount), 1)); return geo; });
    const materials = new Map<string, THREE.Material>();
    for (const v of manifest.runtime.visuals) {
      const color = new THREE.Color().setRGB(v.color[0], v.color[1], v.color[2], THREE.SRGBColorSpace), key = color.getHexString();
      if (!materials.has(key)) {
        const hsl = color.getHSL({ h: 0, s: 0, l: 0 });
        // Painted shell: satin lacquer. Dark visor: glossy. Pale parts: soft-touch rubber.
        materials.set(key, hsl.s > .35 ? physical(color, { roughness: .36, clearcoat: .55, clearcoatRoughness: .3 })
          : hsl.l < .2 ? physical(color, { roughness: .22, clearcoat: 1, clearcoatRoughness: .08 })
          : physical(color, { roughness: .7, sheen: .4, sheenRoughness: .8, sheenColor: '#ffffff' }));
      }
      const material = v.body.startsWith('LF_') && !v.body.startsWith('LF_shoulder') ? this.ghost(materials.get(key)!.clone()) : materials.get(key)!;
      this.attach(new THREE.Mesh(geometries[v.geometry], material), mj.mj_name2id(this.physics.model, 1, v.body), new THREE.Vector3(...v.position), new THREE.Quaternion(v.quaternion[1], v.quaternion[2], v.quaternion[3], v.quaternion[0]));
    }
  }

  private buildBrush() {
    const body = this.physics.toolBody, brush = new THREE.Group();
    brush.add(new THREE.Mesh(bambooHandle(), physical('#ffffff', { vertexColors: true, roughness: .42, clearcoat: .6, clearcoatRoughness: .35 })));
    const ferruleTop = brushGeometry.ferrule + .007, ferruleBottom = brushGeometry.root + .0005, r = brushGeometry.shaftRadius;
    const ferrule = lathe([[0, ferruleTop], [r * 1.01, ferruleTop], [r * 1.02, ferruleTop - .002], [r * .9, ferruleTop - .007], [tuftRoot * 1.3, ferruleBottom + .0015], [tuftRoot * 1.08, ferruleBottom], [0, ferruleBottom]], 32);
    brush.add(new THREE.Mesh(ferrule, physical('#1c1310', { roughness: .25, clearcoat: 1, clearcoatRoughness: .1 })));
    const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, .00055, 8, 40), physical('#c2a15f', { metalness: 1, roughness: .3 }));
    band.position.z = ferruleTop - .0016; brush.add(band);
    // Hanging cord through the end of the handle.
    const top = brushGeometry.shaftCenter + brushGeometry.shaftLength / 2;
    const cord = new THREE.Mesh(new THREE.TorusGeometry(.0045, .0006, 8, 32), physical('#a8322a', { roughness: .8, sheen: 1, sheenColor: '#ff8f7a' }));
    cord.rotation.x = Math.PI / 2; cord.position.z = top + .0035; brush.add(cord);
    brush.traverse(o => { if (o instanceof THREE.Mesh) this.ghost(o.material as THREE.Material); });
    this.attach(brush, body);
  }
  private ghost(material: THREE.Material) { this.ghosts.push(material); return material; }

  private buildTuft() {
    const index: number[] = [];
    for (let k = 0; k < rings - 1; k++) for (let m = 0; m < sides; m++) {
      const a = k * sides + m, b = k * sides + (m + 1) % sides, c = a + sides, d = b + sides;
      index.push(a, c, b, b, c, d);
    }
    const tip = rings * sides;
    for (let m = 0; m < sides; m++) index.push((rings - 1) * sides + m, tip, (rings - 1) * sides + (m + 1) % sides);
    this.tuftGeometry.setIndex(index);
    this.tuftGeometry.setAttribute('position', new THREE.BufferAttribute(this.tuftPositions, 3));
    this.tuftGeometry.setAttribute('color', new THREE.BufferAttribute(this.tuftColors, 3));
    const tuft = new THREE.Mesh(this.tuftGeometry, physical('#ffffff', { vertexColors: true, roughness: .5, sheen: .6, sheenRoughness: .5, sheenColor: '#3a3430', side: THREE.DoubleSide }));
    tuft.castShadow = true; tuft.frustumCulled = false; this.scene.add(tuft);
  }

  private buildDesk() {
    const p = this.paper, desk = new THREE.Group();
    desk.position.set(p.x, p.y, 0); desk.rotation.z = p.angle; this.scene.add(desk);
    const felt = .0022, top = p.z - felt, table = p.size + .05;
    const wood = new THREE.Mesh(new RoundedBoxGeometry(table, table, top, 4, .004), physical('#6b4a33', { roughness: .55, clearcoat: .35, clearcoatRoughness: .4 }));
    wood.position.z = top / 2; desk.add(wood);
    const mat = new THREE.Mesh(new RoundedBoxGeometry(p.size + .014, p.size + .014, felt, 2, .0009), physical('#3c3d3a', { roughness: 1, sheen: .6, sheenColor: '#6c706a' }));
    mat.position.z = top + felt / 2 - .0001; desk.add(mat);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(p.size, p.size), new THREE.MeshStandardMaterial({ map: this.texture, roughness: .95 }));
    sheet.position.z = p.z + .00004; desk.add(sheet);
    // Paperweights rest on the margins, outside the 54 mm drawing area and the tuft's spread.
    const bronze = physical('#3d352b', { metalness: .55, roughness: .42 });
    for (const side of [-1, 1]) {
      const weight = new THREE.Mesh(new RoundedBoxGeometry(p.size * .86, .009, .0065, 3, .0018), bronze);
      weight.position.set(0, side * (p.size / 2 - .007), p.z + .00325); desk.add(weight);
    }
    // Inkstone, ink stick and a brush rest beyond the far edge of the sheet.
    const stone = new THREE.Mesh(new RoundedBoxGeometry(.074, .05, .013, 4, .003), physical('#2b2c2c', { roughness: .62 }));
    stone.position.set(.03, table / 2 + .045, .0065); desk.add(stone);
    const well = new THREE.Mesh(new RoundedBoxGeometry(.03, .04, .002, 3, .0009), physical('#0d0f0e', { roughness: .06, clearcoat: 1, clearcoatRoughness: .03 }));
    well.position.set(.03 - .019, table / 2 + .045, .0126); desk.add(well);
    const stick = new THREE.Mesh(new RoundedBoxGeometry(.012, .046, .007, 2, .0012), physical('#151514', { roughness: .4 }));
    stick.position.set(.03 + .019, table / 2 + .045, .0165); stick.rotation.z = .25; desk.add(stick);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.008, .02), physical('#b9974f', { metalness: .9, roughness: .35 }));
    label.position.set(0, 0, .0036); stick.add(label);
    const rest = new THREE.Group(), celadon = physical('#a3b59d', { roughness: .16, clearcoat: 1, clearcoatRoughness: .05 });
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(.0035, .03, 6, 16), celadon); bar.rotation.z = Math.PI / 2; bar.scale.set(1, 1, .7); bar.position.z = .0025; rest.add(bar);
    for (const x of [-.017, .017]) { const peak = new THREE.Mesh(new THREE.SphereGeometry(.0052, 20, 14), celadon); peak.scale.set(.8, .8, 1.2); peak.position.set(x, 0, .005); rest.add(peak); }
    rest.position.set(-.055, table / 2 + .04, 0); desk.add(rest);
    desk.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = o !== sheet; o.receiveShadow = true; } });
  }

  clear() { this.inkContext.fillStyle = '#f8f5ec'; this.inkContext.fillRect(0, 0, 1200, 1200); const ctx = this.inkContext; for (let i = 0; i < 14000; i++) { const x = (i * 173.137) % 1200, y = (i * 317.731) % 1200; ctx.fillStyle = i % 2 ? 'rgba(110,95,66,.035)' : 'rgba(255,255,255,.15)'; ctx.fillRect(x, y, .6 + (i % 3) * .4, .5); } this.texture.needsUpdate = true; this.drawOutput(); }
  private drawOutput() { const ctx = this.output.getContext('2d')!; ctx.clearRect(0, 0, this.output.width, this.output.height); ctx.drawImage(this.inkCanvas, 0, 0, this.output.width, this.output.height); }
  refill() { this.brush.refill(); this.report(); }
  copy(strokes: Stroke[]) { if (!this.physics) return; this.clear(); this.physics.settings = this.settings; this.physics.copy(strokes); this.report(); }
  toggle() { this.physics?.toggle(); this.report(); }
  stop() { this.physics?.stop(); this.report(); }
  view(view: View) {
    this.current = view;
    for (const m of this.ghosts) { m.transparent = view === 'paper'; m.opacity = view === 'paper' ? .09 : 1; m.depthWrite = view !== 'paper'; m.needsUpdate = true; }
    const p = this.paper, c = Math.cos(p.angle), s = Math.sin(p.angle), far = this.camera.aspect < 1 ? 1.45 : this.camera.aspect < 1.4 ? 1.2 : 1;
    // Sheet axes: u to the drawing's right, v to its top.
    const u = new THREE.Vector3(c, s, 0), v = new THREE.Vector3(-s, c, 0), centre = new THREE.Vector3(p.x, p.y, p.z);
    if (view === 'paper') { this.camera.position.copy(centre).addScaledVector(v, -.001).add(new THREE.Vector3(0, 0, .3 * far)); this.orbit.target.copy(centre); }
    else if (view === 'brush') {
      // Jaws, handle and tuft in one frame, seen from the open side of the gripper.
      const tip = this.physics ? new THREE.Vector3(...this.physics.tip()) : centre;
      this.orbit.target.set(tip.x, tip.y, tip.z + .05);
      this.camera.position.copy(this.orbit.target).addScaledVector(new THREE.Vector3(.75, -1, .32).normalize(), .36 * far);
    }
    else { this.orbit.target.set(p.x * .55, p.y * .5, .055); this.camera.position.copy(this.orbit.target).addScaledVector(new THREE.Vector3(1, .32, .72).normalize(), .95 * far); }
    this.orbit.update();
  }
  export() { const a = document.createElement('a'); a.download = 'jumper-tinta.png'; a.href = this.inkCanvas.toDataURL('image/png'); a.click(); }

  private tick = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = this.previous ? Math.min(.04, (now - this.previous) / 1000) : 0; this.previous = now;
    if (!document.hidden) {
      this.accumulator += elapsed; const start = performance.now();
      try { while (this.accumulator >= .002 && performance.now() - start < 14) { this.physics.settings = this.settings; this.physics.step(.002, (brush, dt) => deposit(this.inkContext, brush, this.paper, this.settings, dt)); this.accumulator -= .002; } } catch (error) { this.physics.running = false; this.physics.warning = error instanceof Error ? error.message : 'Error de simulación'; this.onError(this.physics.warning); cancelAnimationFrame(this.frame); }
      this.accumulator = Math.min(this.accumulator, .05);
    } else this.accumulator = 0;
    this.draw();
    if (now - this.reportAt > 100) { this.reportAt = now; this.drawOutput(); this.report(); }
  };

  private draw() {
    const d = this.data, position = new THREE.Vector3(), q = new THREE.Quaternion();
    for (const v of this.visuals) { const b = v.body; q.set(d.xquat[b * 4 + 1], d.xquat[b * 4 + 2], d.xquat[b * 4 + 3], d.xquat[b * 4]); v.mesh.position.copy(v.p).applyQuaternion(q).add(position.set(d.xpos[b * 3], d.xpos[b * 3 + 1], d.xpos[b * 3 + 2])); v.mesh.quaternion.copy(q).multiply(v.q); }
    this.drawTuft();
    if (this.physics.painted) { this.texture.needsUpdate = true; this.physics.painted = false; }
    this.orbit.update(); this.renderer.render(this.scene, this.camera);
  }

  /** Filament curves from the physical roots and tips; the skin is their per-ring convex outline. */
  private drawTuft() {
    const root = this.physics.root(), r = this.physics.basis(), floor = this.paper.z + .00012;
    const U = new THREE.Vector3(r[0], r[3], r[6]), V = new THREE.Vector3(r[1], r[4], r[7]), axis = new THREE.Vector3(r[2], r[5], r[8]);
    const hairs = this.brush.hairs, curves: THREE.Vector3[][] = [];
    for (const h of hairs) {
      const start = new THREE.Vector3(...root).addScaledVector(U, tuftRoot * h.u).addScaledVector(V, tuftRoot * h.v);
      // Before the first physics step a hair has no tip yet (z = 1 is the brush's unset marker): draw it at rest.
      const tip = h.z === 1 ? new THREE.Vector3(...root).addScaledVector(axis, -h.length) : new THREE.Vector3(h.x, h.y, h.z);
      const c1 = start.clone().addScaledVector(axis, -h.length * .48), c2 = tip.clone().addScaledVector(axis, h.length * .18);
      curves.push(Array.from({ length: rings }, (_, k) => {
        const t = k / (rings - 1), w = 1 - t, p = start.clone().multiplyScalar(w * w * w).addScaledVector(c1, 3 * w * w * t).addScaledVector(c2, 3 * w * t * t).addScaledVector(tip, t * t * t);
        if (h.contact || p.z < floor) p.z = Math.max(floor, p.z);
        return p;
      }));
    }
    let n = 0;
    for (const curve of curves) for (let k = 0; k < 6; k++) for (const t of [k, k + 1]) {
      const p = curve[Math.round(t * (rings - 1) / 6)];
      this.hairPositions[n++] = p.x; this.hairPositions[n++] = p.y; this.hairPositions[n++] = p.z;
    }
    this.hairGeometry.attributes.position.needsUpdate = true;
    const wet = hairs.reduce((sum, h) => sum + h.wet, 0) / hairs.length, dry = new THREE.Color('#e9dfcc'), ink = new THREE.Color('#14110e'), color = new THREE.Color();
    const centre = new THREE.Vector3(), dir = new THREE.Vector3(), tip = new THREE.Vector3();
    for (let k = 0; k < rings; k++) {
      const t = k / (rings - 1);
      centre.set(0, 0, 0); for (const curve of curves) centre.add(curve[k]); centre.divideScalar(curves.length);
      // Ink wicks up from the tip; the root near the ferrule stays pale.
      color.copy(dry).lerp(ink, Math.min(1, wet * 1.15 * THREE.MathUtils.smoothstep(t, .05, .55)));
      for (let m = 0; m < sides; m++) {
        const a = m / sides * Math.PI * 2;
        dir.copy(U).multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a));
        let reach = 0; for (const curve of curves) reach = Math.max(reach, dir.dot(tip.copy(curve[k]).sub(centre)));
        const vertex = tip.copy(centre).addScaledVector(dir, reach + .0004 * (1 - t * .7)), i = (k * sides + m) * 3;
        this.tuftPositions[i] = vertex.x; this.tuftPositions[i + 1] = vertex.y; this.tuftPositions[i + 2] = Math.max(vertex.z, k ? floor : -1);
        this.tuftColors[i] = color.r; this.tuftColors[i + 1] = color.g; this.tuftColors[i + 2] = color.b;
      }
      if (k === rings - 1) { const i = rings * sides * 3; this.tuftPositions[i] = centre.x; this.tuftPositions[i + 1] = centre.y; this.tuftPositions[i + 2] = Math.max(centre.z - .0003, floor); this.tuftColors.set([color.r, color.g, color.b], i); }
    }
    this.tuftGeometry.attributes.position.needsUpdate = true; this.tuftGeometry.attributes.color.needsUpdate = true;
    this.tuftGeometry.computeVertexNormals();
  }

  private report() {
    const p = this.physics; if (!p) return;
    this.host.dataset.physics = JSON.stringify(p.snapshot());
    this.onStats({ ready: true, running: p.running, done: p.done, progress: p.progress, force: p.brush.force[2], contacts: p.brush.contacts, speed: p.brush.speed * 1000, error: p.error, ink: p.brush.hairs.reduce((sum, h) => sum + h.wet, 0) / 61, stroke: Math.min(p.total, p.stroke + 1), total: p.total, torque: p.peakTorque, warning: p.warning });
  }
  dispose() { this.disposed = true; this.abort.abort(); cancelAnimationFrame(this.frame); this.resize.disconnect(); this.orbit.dispose(); this.scene.environment?.dispose(); this.scene.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); } }); this.texture.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); this.physics?.dispose(); }
}
