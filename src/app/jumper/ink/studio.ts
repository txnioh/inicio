import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { mujocoModule, type AssetManifest } from '../assets';
import { dressQinghua } from '../qinghua';
import { deposit, type BrushSettings, type Paper, type Stroke } from './brush';
import { InkPhysics, brushGeometry } from './physics';
import { Mood } from './mood';

export type StudioStats = { ready: boolean; running: boolean; done: boolean; progress: number; force: number; contacts: number; speed: number; error: number; ink: number; stroke: number; total: number; torque: number; warning: string };
export const initialStats: StudioStats = { ready: false, running: false, done: false, progress: 0, force: 0, contacts: 0, speed: 0, error: 0, ink: 1, stroke: 0, total: 0, torque: 0, warning: '' };
export type View = 'studio' | 'paper' | 'brush' | 'portrait';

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
  const geometry = lathe(profile, 64);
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
const hanFont = '"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif';
/** Characters as a transparent texture: carved inscriptions and gilt lettering. */
function label(text: string, color: string, width: number, height: number, direction: 'horizontal' | 'vertical') {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!, step = (direction === 'vertical' ? height : width) / text.length;
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.min(step, direction === 'vertical' ? width : height) * .78}px ${hanFont}`;
  [...text].forEach((c, i) => direction === 'vertical' ? ctx.fillText(c, width / 2, step * (i + .5)) : ctx.fillText(c, step * (i + .5), height / 2));
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}
/** 青花: cobalt bands, a wave border and lotus scrolls on white porcelain. */
function blueAndWhite() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d')!, cobalt = '#26458f';
  ctx.fillStyle = '#f5f4ef'; ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = cobalt; ctx.fillRect(0, 10, 1024, 7); ctx.fillRect(0, 239, 1024, 7);
  ctx.strokeStyle = cobalt; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); for (let x = 0; x <= 1024; x += 4) ctx.lineTo(x, 34 + 7 * Math.sin(x / 1024 * Math.PI * 32)); ctx.stroke();
  ctx.beginPath(); for (let x = 0; x <= 1024; x += 4) ctx.lineTo(x, 136 + 38 * Math.sin(x / 1024 * Math.PI * 8)); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const x = (i + .5) * 128, y = 136 + 38 * Math.sin((i + .5) * Math.PI) * -1;
    ctx.fillStyle = cobalt;
    for (let k = 0; k < 5; k++) { ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 2 + (k - 2) * .45); ctx.beginPath(); ctx.ellipse(0, -15, 7, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    ctx.globalAlpha = .55; ctx.beginPath(); ctx.ellipse(x + 34, y + (i % 2 ? -26 : 26), 12, 6, .6, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = .7; for (let x = 8; x < 1024; x += 32) { ctx.beginPath(); ctx.moveTo(x, 218); ctx.lineTo(x + 16, 200); ctx.lineTo(x + 32, 218); ctx.stroke(); } ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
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
  private sealed = false;
  private mood?: Mood;
  /** Seconds: when the arm may move after Jumper looks at the drawing, and when the finish gesture began. */
  private pendingStart = 0;
  private finishedAt = 0;
  private finishGoal: [number, number] = [0, 0];
  private get drawingSize() { return this.physics?.drawingSize ?? .054; }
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
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    this.renderer.setClearColor(background);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.setAttribute('aria-label', 'Jumper painting in a 3D simulation. Drag to orbit the camera.');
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
    sun.shadow.bias = -.0002; sun.shadow.normalBias = .0015; sun.shadow.radius = 4; this.scene.add(sun);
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
      // The card scales with the screen (ink.css --u), so the shift is a share of the width, not a fixed amount.
      const shift = width > 760 ? width * .12 : 0;
      if (shift) this.camera.setViewOffset(width, height, -shift, 0, width, height); else this.camera.clearViewOffset();
      this.camera.updateProjectionMatrix();
      this.view(this.current);
    });
    this.resize.observe(host); this.view('studio'); this.clear();
  }

  async load() {
    const signal = this.abort.signal;
    const read = async (path: string) => { const response = await fetch(`/jumper/${path}`, { signal }); if (!response.ok) throw new Error(`Could not load ${path}`); return response; };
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
    this.mood = new Mood(this.scene);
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
      // The calligrapher wears 青花, Jumper's blue-and-white porcelain costume.
      const mesh = new THREE.Mesh(geometries[v.geometry], this.ghosts.includes(material) ? material : material.clone());
      dressQinghua(v.name, mesh as unknown as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>);
      this.attach(mesh, mj.mj_name2id(this.physics.model, 1, v.body), new THREE.Vector3(...v.position), new THREE.Quaternion(v.quaternion[1], v.quaternion[2], v.quaternion[3], v.quaternion[0]));
    }
  }

  private buildBrush() {
    const body = this.physics.toolBody, brush = new THREE.Group();
    brush.add(new THREE.Mesh(bambooHandle(), physical('#ffffff', { vertexColors: true, roughness: .42, clearcoat: .6, clearcoatRoughness: .35 })));
    const ferruleTop = brushGeometry.ferrule + .007, ferruleBottom = brushGeometry.root + .0005, r = brushGeometry.shaftRadius;
    const ferrule = lathe([[0, ferruleTop], [r * 1.01, ferruleTop], [r * 1.02, ferruleTop - .002], [r * .9, ferruleTop - .007], [tuftRoot * 1.3, ferruleBottom + .0015], [tuftRoot * 1.08, ferruleBottom], [0, ferruleBottom]], 64);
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

  // 文房四宝 — brush, ink, paper and inkstone — on a rosewood writing table.
  private buildDesk() {
    const p = this.paper, desk = new THREE.Group();
    desk.position.set(p.x, p.y, 0); desk.rotation.z = p.angle; this.scene.add(desk);
    const felt = .0022, top = p.z - felt, table = p.size + .05, far = table / 2 + .042;
    const wood = new THREE.Mesh(new RoundedBoxGeometry(table, table, top, 4, .004), physical('#5b2c20', { roughness: .45, clearcoat: .5, clearcoatRoughness: .3 }));
    wood.position.z = top / 2; desk.add(wood);
    // 毛毡: the black felt under the paper.
    const mat = new THREE.Mesh(new RoundedBoxGeometry(p.size + .014, p.size + .014, felt, 2, .0009), physical('#2a2a29', { roughness: 1, sheen: .6, sheenColor: '#5d5f5b' }));
    mat.position.z = top + felt / 2 - .0001; desk.add(mat);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(p.size, p.size), new THREE.MeshStandardMaterial({ map: this.texture, roughness: .95 }));
    sheet.position.z = p.z + .00004; desk.add(sheet);
    // 镇纸: zitan paperweights with a carved inscription, on the margins outside the 54 mm cell.
    const zitan = physical('#3a1c15', { roughness: .4, clearcoat: .7, clearcoatRoughness: .25 });
    for (const [side, text] of [[-1, '宁静致远'], [1, '笔墨精神']] as const) {
      const weight = new THREE.Mesh(new RoundedBoxGeometry(p.size * .86, .01, .0065, 3, .0018), zitan);
      weight.position.set(0, side * (p.size / 2 - .007), p.z + .00325);
      const carving = new THREE.Mesh(new THREE.PlaneGeometry(p.size * .5, .0065), new THREE.MeshStandardMaterial({ map: label(text, '#9fb59b', 512, 64, 'horizontal'), transparent: true, roughness: .6 }));
      carving.position.z = .00326; weight.add(carving); desk.add(weight);
    }
    // 端砚: a purple Duan inkstone, grinding floor and ink pool, with a gold-lettered 徽墨 stick.
    const stone = new THREE.Group(); stone.position.set(.03, far, 0); desk.add(stone);
    const duan = new THREE.Mesh(new RoundedBoxGeometry(.074, .052, .013, 4, .003), physical('#4a3940', { roughness: .7 }));
    duan.position.z = .0065; stone.add(duan);
    const floor = new THREE.Mesh(new RoundedBoxGeometry(.05, .034, .001, 3, .0006), physical('#3c2e34', { roughness: .45, clearcoat: .4 }));
    floor.position.set(.006, 0, .0131); stone.add(floor);
    const pool = new THREE.Mesh(new RoundedBoxGeometry(.012, .034, .0012, 3, .0005), physical('#070808', { roughness: .04, clearcoat: 1, clearcoatRoughness: .02 }));
    pool.position.set(-.027, 0, .0129); stone.add(pool);
    const stick = new THREE.Mesh(new RoundedBoxGeometry(.012, .05, .007, 2, .0012), physical('#121212', { roughness: .35 }));
    stick.position.set(.012, .002, .0172); stick.rotation.z = .2; stone.add(stick);
    const gilt = new THREE.Mesh(new THREE.PlaneGeometry(.008, .032), new THREE.MeshStandardMaterial({ map: label('徽墨', '#d2ac5c', 64, 256, 'vertical'), transparent: true, metalness: .8, roughness: .3 }));
    gilt.position.z = .0036; stick.add(gilt);
    // 笔山: a five-peak celadon brush rest, one smooth mountain silhouette extruded and rounded.
    const rest = new THREE.Group(), celadon = physical('#97b394', { roughness: .14, clearcoat: 1, clearcoatRoughness: .05 });
    const peaks = [[-.018, .0062], [-.009, .0092], [0, .0128], [.009, .0092], [.018, .0062]], ridge = new THREE.Shape();
    ridge.moveTo(-.024, 0);
    for (let i = 0; i <= 96; i++) {
      const x = -.024 + .048 * i / 96, h = Math.max(.0022, ...peaks.map(([px, ph]) => ph * Math.max(0, 1 - ((x - px) / .0068) ** 2) ** 1.4));
      ridge.lineTo(x, h);
    }
    ridge.lineTo(.024, 0); ridge.closePath();
    const mountain = new THREE.ExtrudeGeometry(ridge, { depth: .0066, bevelEnabled: true, bevelSize: .0011, bevelThickness: .0013, bevelSegments: 6, curveSegments: 24 });
    mountain.rotateX(Math.PI / 2); mountain.translate(0, .0033, .0011);
    // Extrusions come unwelded, so they shade in flat strips: weld, then smooth.
    mountain.deleteAttribute('normal'); mountain.deleteAttribute('uv');
    const smooth = mergeVertices(mountain, 1e-7); smooth.computeVertexNormals();
    rest.add(new THREE.Mesh(smooth, celadon));
    rest.position.set(-.045, far, 0); desk.add(rest);
    // 笔筒: blue-and-white porcelain brush pot holding two spare brushes.
    const pot = new THREE.Group(); pot.position.set(.105, far - .004, 0); desk.add(pot);
    const porcelain = new THREE.Mesh(new THREE.CylinderGeometry(.02, .019, .055, 128, 1, true), physical('#ffffff', { map: blueAndWhite(), roughness: .12, clearcoat: 1, clearcoatRoughness: .04, side: THREE.DoubleSide }));
    porcelain.rotation.x = Math.PI / 2; porcelain.position.z = .0275; pot.add(porcelain);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(.019, 40), physical('#f2f0ea', { roughness: .2 })); bottom.position.z = .004; pot.add(bottom);
    // A dry goat-hair tuft: a smooth teardrop that ends in a point.
    const spareTuft = lathe([[.0045, 0], [.0051, -.004], [.0048, -.01], [.0034, -.017], [.0016, -.023], [0, -.0265]], 48);
    const handle = bambooHandle(), lacquer = physical('#ffffff', { vertexColors: true, roughness: .42, clearcoat: .6 });
    for (const [x, y, tilt, turn] of [[.004, .003, .2, .4], [-.005, -.002, .26, 2.6]] as const) {
      const spare = new THREE.Group(); spare.add(new THREE.Mesh(handle, lacquer));
      const tuft = new THREE.Mesh(spareTuft, physical('#ede4d2', { roughness: .8, sheen: .5, sheenColor: '#ffffff' })); tuft.position.z = brushGeometry.root; spare.add(tuft);
      spare.rotation.set(Math.PI, 0, 0); spare.scale.setScalar(.6); spare.position.set(x, y, .006 + .101 * .6); const lean = new THREE.Group(); lean.rotation.set(tilt * Math.cos(turn), tilt * Math.sin(turn), 0); lean.add(spare); pot.add(lean);
    }
    // 印章 and 印泥: a Shoushan-stone seal beside its cinnabar paste.
    const seal = new THREE.Group(); seal.position.set(-.1, far - .006, 0); desk.add(seal);
    const box = new THREE.Mesh(new THREE.CylinderGeometry(.014, .013, .008, 96), physical('#f3f1ea', { map: blueAndWhite(), roughness: .12, clearcoat: 1 })); box.rotation.x = Math.PI / 2; box.position.z = .004; seal.add(box);
    const paste = new THREE.Mesh(new THREE.CircleGeometry(.012, 96), physical('#8c1812', { roughness: .92 })); paste.position.z = .00801; seal.add(paste);
    const stoneSeal = new THREE.Mesh(new RoundedBoxGeometry(.011, .011, .03, 3, .0015), physical('#c8955a', { roughness: .25, clearcoat: .8, transmission: .15, thickness: .01 }));
    stoneSeal.position.set(.024, .004, .015); seal.add(stoneSeal);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.0048, 40, 28), stoneSeal.material); knob.scale.set(1, 1, .8); knob.position.set(.024, .004, .031); seal.add(knob);
    desk.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = o !== sheet; o.receiveShadow = true; } });
  }

  /** 宣纸: warm xuan paper with long fibres, and the red 米字格 cell around the 54 mm drawing area. */
  clear() {
    const ctx = this.inkContext, size = 1200;
    this.sealed = false;
    ctx.fillStyle = '#f6f1e3'; ctx.fillRect(0, 0, size, size);
    let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const x = random() * size, y = random() * size, a = random() * Math.PI, l = 6 + random() * 26;
      ctx.strokeStyle = random() < .5 ? 'rgba(150,128,90,.07)' : 'rgba(255,255,255,.22)'; ctx.lineWidth = .4 + random() * .7;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * .5 + (random() - .5) * 6, y + Math.sin(a) * l * .5 + (random() - .5) * 6, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    const cell = size * this.drawingSize / this.paper.size, o = (size - cell) / 2;
    ctx.strokeStyle = 'rgba(188,62,44,.42)'; ctx.lineWidth = 2.4; ctx.strokeRect(o, o, cell, cell);
    ctx.setLineDash([9, 8]); ctx.lineWidth = 1.2; ctx.beginPath();
    for (const [a, b, c, d] of [[.5, 0, .5, 1], [0, .5, 1, .5], [0, 0, 1, 1], [1, 0, 0, 1]]) { ctx.moveTo(o + a * cell, o + b * cell); ctx.lineTo(o + c * cell, o + d * cell); }
    ctx.stroke(); ctx.setLineDash([]);
    this.texture.needsUpdate = true; this.drawOutput();
  }
  /** 白文印: a white-on-red seal pressed beside the finished character. */
  private stamp() {
    const ctx = this.inkContext, size = 1200, cell = size * this.drawingSize / this.paper.size, x = (size + cell) / 2 + 40, y = (size + cell) / 2 - 92, w = 76;
    ctx.save(); ctx.translate(x + w / 2, y + w / 2); ctx.rotate(-.03);
    ctx.fillStyle = 'rgba(176,34,26,.9)'; ctx.fillRect(-w / 2, -w / 2, w, w);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.font = `64px ${hanFont}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText('墨', 0, 3);
    ctx.restore();
    // Uneven pressure leaves the paper showing through the cinnabar.
    let seed = 3; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.fillStyle = 'rgba(246,241,227,.55)'; for (let i = 0; i < 90; i++) ctx.fillRect(x + random() * w, y + random() * w, 1 + random() * 3, 1 + random() * 2);
    this.texture.needsUpdate = true; this.drawOutput();
  }
  private drawOutput() { const ctx = this.output.getContext('2d')!; ctx.clearRect(0, 0, this.output.width, this.output.height); ctx.drawImage(this.inkCanvas, 0, 0, this.output.width, this.output.height); }
  refill() { this.brush.refill(); this.report(); }
  copy(strokes: Stroke[]) {
    if (!this.physics) return;
    this.clear(); this.physics.settings = this.settings; this.physics.copy(strokes); this.finishedAt = 0;
    // Jumper first blinks and looks at the sheet; the arm starts 0.7 s later.
    const now = performance.now() / 1000;
    if (this.physics.running) { this.physics.running = false; this.pendingStart = now + .7; this.mood?.start(); }
    this.report();
  }
  toggle() { if (this.pendingStart) this.pendingStart = 0; else this.physics?.toggle(); this.report(); }
  stop() { this.pendingStart = this.finishedAt = 0; this.physics?.stop(); this.report(); }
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
    // A portrait of the costume, from the front and above (?portrait in the address).
    else if (view === 'portrait') { this.orbit.target.set(.01, .02, .08); this.camera.position.copy(this.orbit.target).addScaledVector(new THREE.Vector3(1, -.35, .9).normalize(), .62 * far); }
    else { this.orbit.target.set(p.x * .55, p.y * .5, .055); this.camera.position.copy(this.orbit.target).addScaledVector(new THREE.Vector3(1, .32, .72).normalize(), .95 * far); }
    this.orbit.update();
  }
  export() { const a = document.createElement('a'); a.download = 'jumper-calligraphy.png'; a.href = this.inkCanvas.toDataURL('image/png'); a.click(); }

  private tick = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = this.previous ? Math.min(.04, (now - this.previous) / 1000) : 0; this.previous = now;
    this.gesture(now / 1000);
    if (!document.hidden) {
      this.accumulator += elapsed; const start = performance.now();
      try { while (this.accumulator >= .002 && performance.now() - start < 14) { this.physics.settings = this.settings; this.physics.step(.002, (brush, dt) => deposit(this.inkContext, brush, this.paper, this.settings, dt)); this.accumulator -= .002; } } catch (error) { this.physics.running = false; this.physics.warning = error instanceof Error ? error.message : 'Simulation error'; this.onError(this.physics.warning); cancelAnimationFrame(this.frame); }
      this.accumulator = Math.min(this.accumulator, .05);
    } else this.accumulator = 0;
    this.mood?.update(new THREE.Vector3(...this.physics.tip()), this.physics.running && this.brush.contacts > 0);
    this.draw();
    if (this.physics.done && !this.sealed) {
      this.sealed = true; this.stamp(); this.mood?.finish();
      this.finishedAt = now / 1000; this.finishGoal = [this.physics.goal[0], this.physics.goal[1]];
    }
    if (now - this.reportAt > 100) { this.reportAt = now; this.drawOutput(); this.report(); }
  };

  /** The start delay, and the finish: the brush rises 2 cm, is held a moment and comes back, all through the arm's IK. */
  private gesture(now: number) {
    const p = this.physics;
    if (this.pendingStart && now >= this.pendingStart) { this.pendingStart = 0; p.running = true; }
    if (!this.finishedAt || !p.done || p.running) return;
    const k = now - this.finishedAt, ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
    p.goal = [this.finishGoal[0], this.finishGoal[1], this.paper.z + .014 + .02 * ease((k - .4) / 1) * (1 - ease((k - 2.8) / 1.1))];
    if (k > 4) this.finishedAt = 0;
  }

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
    this.onStats({ ready: true, running: p.running || !!this.pendingStart, done: p.done, progress: p.progress, force: p.brush.force[2], contacts: p.brush.contacts, speed: p.brush.speed * 1000, error: p.error, ink: p.brush.hairs.reduce((sum, h) => sum + h.wet, 0) / 61, stroke: Math.min(p.total, p.stroke + 1), total: p.total, torque: p.peakTorque, warning: p.warning });
  }
  dispose() { this.disposed = true; this.abort.abort(); cancelAnimationFrame(this.frame); this.resize.disconnect(); this.orbit.dispose(); this.scene.environment?.dispose(); this.scene.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); } }); this.texture.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); this.physics?.dispose(); }
}
