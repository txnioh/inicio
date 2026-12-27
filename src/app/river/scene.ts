import * as T from 'three';
import { drawGrain, groundFragment, groundVertex, plantFragment, plantVertex, skyFragment, skyVertex, solidFragment, solidVertex, waterFragment, waterVertex } from './light';

/** In metres: x to the right, y up from the water, z towards the bridge. The models come from scripts/river. */
type Model = { lo: number[]; size: number[]; n: number; count: number; pos: number; nor: number; data: number; uv: number; index: number; wide: boolean };
type Info = {
  meshes: Record<string, Model>; plants: { kind: string; lod: number; n: number; at: number }[];
  near: { x: number; z: number; nx: number; nz: number; h: number; cover: number; shore: number; right: number };
  far: { rings: number; spokes: number; r0: number; r1: number; lo: number; hi: number; h: number };
};
/** Models of each plant from the most to the least detailed, and how far away each one takes over. */
const PLANTS: Record<string, { models: string[]; reach: number[]; radius: number; mirror: boolean }> = {
  bamboo: { models: ['bambooA_0', 'bamboo_1', 'bamboo_2', 'bamboo_3'], reach: [34, 105, 280, 9999], radius: 9, mirror: true },
  bambooB: { models: ['bambooB_0', 'bamboo_1', 'bamboo_2', 'bamboo_3'], reach: [34, 105, 280, 9999], radius: 9, mirror: true },
  broad: { models: ['broadA_0', 'broad_1', 'broad_2', 'broad_3'], reach: [30, 95, 260, 9999], radius: 7, mirror: true },
  broadB: { models: ['broadB_0', 'broad_1', 'broad_2', 'broad_3'], reach: [30, 95, 260, 9999], radius: 7, mirror: true },
  dry: { models: ['dry_0', 'dry_1'], reach: [50, 700], radius: 7, mirror: true },
  shrub: { models: ['shrub_0', 'shrub_1'], reach: [30, 230], radius: 2.5, mirror: true },
  flower: { models: ['flower_0'], reach: [170], radius: 1.5, mirror: false },
  grass: { models: ['grass_0'], reach: [95], radius: 1, mirror: false },
  reed: { models: ['reed_0'], reach: [190], radius: 2, mirror: true },
};
const RINGS = 6, EYE = 14.5, HOME = { x: 0, y: EYE, z: 0 };
const { clamp, smoothstep } = T.MathUtils;

async function unpack(response: Response) {
  const buffer = await new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const head = new DataView(buffer).getUint32(0, true);
  return { info: JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, head))) as Info, buffer, start: 4 + head };
}

export async function river(canvas: HTMLCanvasElement, still: boolean, signal: AbortSignal, onProgress: (part: number) => void, onMove: () => void) {
  const pictures = ['sprays', 'leaves', 'meadow', 'forest'] as const;
  let done = 0;
  const got = <V,>(value: V) => { onProgress(++done / (pictures.length + 2)); return value; };
  const get = async (file: string) => {
    const response = await fetch('/river/' + file, { signal });
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response;
  };
  const [{ info, buffer, start }, ...images] = await Promise.all([
    get('river.bin').then(got).then(unpack).then(got),
    ...pictures.map(name => get(`${name}.webp`).then(r => r.blob())
      .then(blob => createImageBitmap(blob, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' })).then(got)),
  ]);
  const release = () => images.forEach(image => image.close());
  if (signal.aborted) { release(); throw new DOMException('Aborted', 'AbortError'); }

  let renderer: T.WebGLRenderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (error) { release(); throw error; }
  renderer.outputColorSpace = T.LinearSRGBColorSpace; // the shaders end in the screen's colours themselves
  renderer.setClearColor(0xd3dbe1); renderer.autoClear = false; renderer.info.autoReset = false;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 1, .12, 5200), mirrorCamera = new T.PerspectiveCamera();
  scene.matrixWorldAutoUpdate = true;
  camera.layers.enable(1); mirrorCamera.layers.enable(2); // 0: seen twice, 1: only directly, 2: only in the water

  const map = Object.fromEntries(pictures.map((name, i) => {
    const texture = new T.Texture(images[i]);
    texture.flipY = false; texture.generateMipmaps = true; texture.minFilter = T.LinearMipmapLinearFilter;
    if (name === 'meadow' || name === 'forest') texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = Math.min(name === 'meadow' ? 8 : 4, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    return [name, texture];
  })) as Record<typeof pictures[number], T.Texture>;

  const shared = { eye: { value: new T.Vector3() }, time: { value: 0 }, raw: { value: 0 }, clip: { value: 0 } };
  const grain = new T.DataTexture(drawGrain(), 512, 512, T.RedFormat);
  grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.magFilter = T.LinearFilter; grain.minFilter = T.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.needsUpdate = true;
  Object.assign(shared, { grain: { value: grain } });
  const trash: { dispose(): void }[] = [renderer, grain, ...Object.values(map)];
  const keep = <D extends { dispose(): void }>(thing: D) => { trash.push(thing); return thing; };

  // --- Models -----------------------------------------------------------------------------
  function model(name: string) {
    const m = info.meshes[name], g = keep(new T.BufferGeometry()), packed = new Uint16Array(buffer, start + m.pos, m.n * 4), position = new Float32Array(m.n * 3);
    for (let i = 0; i < m.n; i++) for (let k = 0; k < 3; k++) position[i * 3 + k] = m.lo[k] + packed[i * 4 + k] / 65535 * m.size[k];
    const plain = ['raft', 'moored', 'quay', 'lawn', 'bridge'].includes(name);
    g.setAttribute('position', new T.BufferAttribute(position, 3));
    g.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Int8Array(buffer, start + m.nor, m.n * 4), 4), 3, 0, true));
    g.setAttribute('data', new T.BufferAttribute(new Uint8Array(buffer, start + m.data, m.n * 4), 4, true));
    g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(buffer, start + m.uv, m.n * 2), 2, !plain));
    g.setIndex(new T.BufferAttribute(m.wide ? new Uint32Array(buffer, start + m.index, m.count) : new Uint16Array(buffer, start + m.index, m.count), 1));
    return g;
  }
  const solid = keep(new T.ShaderMaterial({ vertexShader: solidVertex, fragmentShader: solidFragment, uniforms: shared, side: T.DoubleSide }));
  const add = (geometry: T.BufferGeometry, material: T.Material, layer = 0) => {
    const mesh = new T.Mesh(geometry, material); mesh.layers.set(layer); scene.add(mesh); return mesh;
  };
  for (const name of ['quay', 'lawn', 'bridge']) add(model(name), solid);
  const raftGeometry = model('raft'), raft = add(raftGeometry, solid), second = add(raftGeometry, solid);
  // Forward is +d in the models, that is -z.
  raft.position.set(7.2, 0, -39.2); second.position.set(.6, 0, -128); second.rotation.y = -.08;
  // What is written on the sign of the towpath and on the balloon.
  function words(lines: string[], width: number, height: number, color: string, at: [number, number, number], bend = 0) {
    const paper = document.createElement('canvas'); paper.width = 512; paper.height = Math.round(512 * height / width);
    const pen = paper.getContext('2d')!, size = Math.min(paper.height / lines.length * .72, 512 / Math.max(...lines.map(line => line.length)) * .86);
    pen.fillStyle = color; pen.font = `600 ${size}px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle';
    lines.forEach((line, i) => pen.fillText(line, 256, paper.height * (i + .5) / lines.length));
    const texture = keep(new T.CanvasTexture(paper)); texture.anisotropy = 4;
    const sheet = keep(new T.PlaneGeometry(width, height, bend ? 16 : 1, bend ? 8 : 1));
    if (bend) { const p = sheet.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, Math.sqrt(Math.max(0, bend * bend - p.getX(i) ** 2 - p.getY(i) ** 2)) - bend); }
    const mesh = add(sheet, keep(new T.MeshBasicMaterial({ map: texture, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })), 1); mesh.position.set(...at); mesh.renderOrder = 10;
  }
  words(['工作区域', '禁止垂钓'], 1.2, .64, '#c9cac6', [16.68, 2.05, -35.12]);
  words(['阳朔'], 1.7, 1, '#4a1210', [16.6, 8.05, -98.42], 1.56);
  const moored = new T.InstancedMesh(model('moored'), solid, 13); trash.push(moored);
  const put = new T.Object3D();
  for (let i = 0; i < 13; i++) {
    const t = i / 12; put.position.set(-21.6 + 9.8 * t ** 1.25 + (i % 3) * .25, 0, -106 + 44 * t); put.rotation.set(0, -1.15 + .5 * t + Math.sin(i * 7.7) * .12, 0); put.updateMatrix(); moored.setMatrixAt(i, put.matrix);
  }
  scene.add(moored);

  // --- Ground -----------------------------------------------------------------------------
  const { near, far } = info, count = near.nx * near.nz;
  const nearH = new Uint16Array(buffer, start + near.h, count), cover = new Uint8Array(buffer, start + near.cover, count), shore = new Uint8Array(buffer, start + near.shore, count), rightBank = new Uint8Array(buffer, start + near.right, count);
  const heightAt = (x: number, z: number) => {
    const u = clamp(x - near.x, 0, near.nx - 1.001), v = clamp(z - near.z, 0, near.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * near.nx + i;
    return -4 + 20 / 65535 * ((nearH[k] * (1 - a) + nearH[k + 1] * a) * (1 - b) + (nearH[k + near.nx] * (1 - a) + nearH[k + near.nx + 1] * a) * b);
  };
  const groundMaterial = keep(new T.ShaderMaterial({ vertexShader: groundVertex, fragmentShader: groundFragment, uniforms: { ...shared, meadow: { value: map.meadow }, forest: { value: map.forest } }, side: T.DoubleSide }));
  function land(columns: number, rows: number, at: (i: number, j: number) => [number, number, number], data?: (k: number) => [number, number, number]) {
    const position = new Float32Array(columns * rows * 3), extra = new Float32Array(columns * rows * 3), index = new Uint32Array((columns - 1) * (rows - 1) * 6);
    for (let j = 0, k = 0, q = 0; j < rows; j++) for (let i = 0; i < columns; i++, k++) {
      position.set(at(i, j), k * 3); extra.set(data ? data(k) : [1, 99, 0], k * 3);
      if (i < columns - 1 && j < rows - 1) { const b = k + columns; index.set([k, b, k + 1, k + 1, b, b + 1], q); q += 6; }
    }
    const g = keep(new T.BufferGeometry()); g.setAttribute('position', new T.BufferAttribute(position, 3)); g.setAttribute('data', new T.BufferAttribute(extra, 3)); g.setIndex(new T.BufferAttribute(index, 1)); g.computeVertexNormals();
    const normal = g.getAttribute('normal'); for (let i = 0; i < normal.count; i++) if (normal.getY(i) < 0) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    // Cut into squares, so that only those in view are drawn.
    const tile = 48, normals = g.getAttribute('normal'), positions = g.getAttribute('position'), extras = g.getAttribute('data');
    for (let v = 0; v < rows - 1; v += tile) for (let u = 0; u < columns - 1; u += tile) {
      const part: number[] = [], box = new T.Box3(), point = new T.Vector3();
      for (let j = v; j < Math.min(rows - 1, v + tile); j++) for (let i = u; i < Math.min(columns - 1, u + tile); i++) {
        const k = j * columns + i, b = k + columns;
        // The deepest of the river bed, and the far ground hidden under the near one, are never seen.
        if (Math.max(position[k * 3 + 1], position[k * 3 + 4], position[b * 3 + 1], position[b * 3 + 4]) < -1.2) continue;
        part.push(k, b, k + 1, k + 1, b, b + 1);
        for (const q of [k, k + 1, b, b + 1]) box.expandByPoint(point.fromArray(position, q * 3));
      }
      if (!part.length) continue;
      const piece = keep(new T.BufferGeometry()); piece.setAttribute('position', positions); piece.setAttribute('normal', normals); piece.setAttribute('data', extras); piece.setIndex(new T.BufferAttribute(new Uint32Array(part), 1));
      piece.boundingBox = box; piece.boundingSphere = box.getBoundingSphere(new T.Sphere()); add(piece, groundMaterial);
    }
  }
  land(near.nx, near.nz, (i, j) => [near.x + i, -4 + nearH[j * near.nx + i] / 65535 * 20, near.z + j], k => [cover[k] / 255, (shore[k] - 48) / 4, rightBank[k]]);
  const farH = new Uint16Array(buffer, start + far.h, far.rings * far.spokes);
  land(far.spokes, far.rings, (i, j) => {
    const a = i / (far.spokes - 1) * 2 * Math.PI, r = far.r0 * (far.r1 / far.r0) ** (j / (far.rings - 1));
    return [Math.sin(a) * r, far.lo + farH[j * far.spokes + i] / 65535 * (far.hi - far.lo), -Math.cos(a) * r];
  });
  const bedData = new Uint16Array(count * 2);
  for (let k = 0; k < count; k++) { bedData[k * 2] = T.DataUtils.toHalfFloat(-4 + nearH[k] / 65535 * 20); bedData[k * 2 + 1] = T.DataUtils.toHalfFloat(cover[k] / 255); }
  const bed = keep(new T.DataTexture(bedData, near.nx, near.nz, T.RGFormat, T.HalfFloatType)); bed.minFilter = bed.magFilter = T.LinearFilter; bed.needsUpdate = true;

  // --- Plants -----------------------------------------------------------------------------
  const leafy = (texture: T.Texture, options: { instanced?: boolean; sway: number; gain: number; veil: number }) => keep(new T.ShaderMaterial({
    vertexShader: plantVertex, fragmentShader: plantFragment, side: T.DoubleSide, alphaToCoverage: true,
    // Coverage must not reach the page behind the canvas: its alpha stays as it was cleared.
    transparent: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, defines: options.instanced ? { INSTANCED: 1 } : {},
    uniforms: { ...shared, map: { value: texture }, sway: { value: still ? 0 : options.sway }, gain: { value: options.gain }, veil: { value: options.veil } },
  }));
  const foliage = add(model('foliage'), leafy(map.leaves, { sway: .16, gain: .72, veil: .7 }), 1);
  foliage.frustumCulled = false;
  const plantMaterial = leafy(map.sprays, { instanced: true, sway: 1, gain: 1.42, veil: 2.2 });
  type Batch = { mesh: T.Mesh; spot: T.InstancedBufferAttribute; more: T.InstancedBufferAttribute; n: number };
  const geometries = new Map<string, T.BufferGeometry>();
  function batch(name: string, room: number, layer: number): Batch {
    const from = geometries.get(name) ?? model(name); geometries.set(name, from);
    const g = keep(new T.InstancedBufferGeometry()); g.index = from.index; Object.assign(g.attributes, from.attributes);
    const spot = new T.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(T.DynamicDrawUsage), more = new T.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('spot', spot); g.setAttribute('more', more); g.instanceCount = 0;
    const mesh = add(g, plantMaterial, layer); mesh.frustumCulled = false;
    return { mesh, spot: spot as T.InstancedBufferAttribute, more: more as T.InstancedBufferAttribute, n: 0 };
  }
  const flora = Object.entries(PLANTS).map(([key, plan]) => {
    const kind = key.replace(/B$/, ''), twins = `${kind}B` in PLANTS, rows: number[] = [];
    let seen = 0;
    for (const p of info.plants) if (p.kind === kind) {
      const a = new Float32Array(buffer, start + p.at, p.n * 7);
      for (let i = 0; i < p.n; i++) if (!twins || (seen++ % 2 === 1) === key.endsWith('B')) rows.push(...a.subarray(i * 7, i * 7 + 7));
    }
    const at = new Float32Array(rows), n = at.length / 7;
    // The water never needs the finest model.
    return { plan, at, n, order: Uint32Array.from({ length: n }, (_, i) => i), away: new Float32Array(n), direct: plan.models.map(name => batch(name, n, 1)), mirrored: plan.mirror ? plan.models.map((name, i) => i || plan.models.length === 1 ? batch(name, n, 2) : null) : [] };
  });
  let detail = matchMedia('(pointer: coarse)').matches ? .6 : 1; // lowered on slow machines
  const push = (b: Batch, a: Float32Array, i: number, fade: number) => {
    b.spot.array.set([a[i], a[i + 1], a[i + 2], a[i + 3]], b.n * 4); b.more.array.set([a[i + 4], a[i + 5], a[i + 6], fade], b.n * 4); b.n++;
  };
  const sorted = new T.Vector3(1e6, 0, 0);
  /** Chooses what to draw: only what is in view, each plant in the detail its distance asks for. */
  function choose() {
    const { x, z } = camera.position, fx = -Math.sin(now.yaw), fz = -Math.cos(now.yaw), spread = Math.hypot(halfX, halfY * .7), wide = Math.min(1.45, Math.atan(spread) + .06), cos = Math.cos(wide), sin = Math.sin(wide);
    const steep = Math.abs(now.pitch) > .75;
    for (const { plan, at, n, order, away, direct, mirrored } of flora) {
      for (const b of [...direct, ...mirrored]) if (b) b.n = 0;
      const last = plan.models.length - 1;
      // From the nearest to the farthest: what is hidden costs less.
      if (Math.hypot(x - sorted.x, z - sorted.z) > 6) { for (let k = 0; k < n; k++) away[k] = Math.hypot(at[k * 7] - x, at[k * 7 + 2] - z); order.sort((a, b) => away[a] - away[b]); }
      for (let o = 0; o < n; o++) {
        const i = order[o] * 7, dx = at[i] - x, dz = at[i + 2] - z, d = Math.hypot(dx, dz), r = plan.radius * at[i + 3];
        const ahead = dx * fx + dz * fz, aside = Math.abs(dx * fz - dz * fx);
        if (!steep && d > r + 2 && aside * cos - ahead * sin > r) continue;
        const dd = d / detail;
        if (dd > plan.reach[last]) continue;
        let lod = 0; while (dd > plan.reach[lod]) lod++;
        const edge = plan.reach[lod], t = clamp((dd / edge - .9) / .1, 0, 1);
        // Near the edge both models are drawn, each in the pixels the other leaves.
        if (t > .08 && t < .92 && lod < last) { push(direct[lod], at, i, 1 - t); push(direct[lod + 1], at, i, -t); } else if (t >= .92) { if (lod < last) push(direct[lod + 1], at, i, 1); } else push(direct[lod], at, i, lod === last && t > .08 ? 1 - t : 1);
        if (mirrored.length && d < 420) { const m = mirrored[Math.min(last, d > 130 ? 3 : d > 40 ? Math.max(lod, 2) : Math.max(lod, 1))]; if (m) push(m, at, i, 1); }
      }
      for (const b of [...direct, ...mirrored]) if (b) {
        (b.mesh.geometry as T.InstancedBufferGeometry).instanceCount = b.n; b.mesh.visible = b.n > 0;
        for (const a of [b.spot, b.more]) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * 4); a.needsUpdate = true; }
      }
    }
    if (Math.hypot(x - sorted.x, z - sorted.z) > 6) sorted.copy(camera.position);
  }

  // --- Sky and water ----------------------------------------------------------------------
  const dome = add(keep(new T.BoxGeometry(2, 2, 2)), keep(new T.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, uniforms: shared, side: T.BackSide, depthWrite: false, depthFunc: T.LessEqualDepth })));
  dome.frustumCulled = false; dome.renderOrder = 9;
  const target = keep(new T.WebGLRenderTarget(16, 16, { type: T.HalfFloatType, samples: 2 }));
  const rings = Array.from({ length: RINGS }, () => new T.Vector4(0, 0, -100, 0)), mirror = new T.Matrix4();
  const waterGeometry = keep(new T.BufferGeometry());
  waterGeometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-460, 0, 440, 90, 0, 440, 90, 0, -450, -460, 0, -450]), 3)); waterGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  const waterMesh = add(waterGeometry, keep(new T.ShaderMaterial({
    vertexShader: waterVertex, fragmentShader: waterFragment(RINGS), side: T.DoubleSide,
    uniforms: { ...shared, reflection: { value: target.texture }, bed: { value: bed }, rings: { value: rings }, raft: { value: raft.position }, mirror: { value: mirror } },
  })), 1);
  waterMesh.frustumCulled = false; waterMesh.renderOrder = 8;

  // --- The view ---------------------------------------------------------------------------
  let halfX = .5, halfY = .5, ratio = 2; // half the view, as tangents
  const home0 = { ...HOME, yaw: 0, pitch: -.03 }, want = { ...home0 }, now = { ...home0 };
  function limits() {
    want.pitch = clamp(want.pitch, -1.35, 1.2);
    // From the bridge to the bend, over the river and its banks.
    want.z = clamp(want.z, -185, 24); want.x = clamp(want.x, -48 , 52); want.y = clamp(want.y, Math.max(1.1, heightAt(want.x, want.z) + 1.5), 30);
    // Not through the bridge: over its parapet, or under the arch.
    if (want.z > -1.6 && want.z < 8.5 && Math.abs(want.x) < 60) {
      const roof = 11 - Math.abs(want.x) * .55;
      if (want.y > roof - 1 && want.y < 14.4) want.y = now.y > 12.6 ? 14.4 : Math.max(1.1, roof - 1);
    }
  }
  const pixels = () => Math.min(devicePixelRatio, ratio, Math.sqrt(4.2e6 / (canvas.clientWidth * canvas.clientHeight || 1)));
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const aspect = width / height, home = Math.hypot(want.x - home0.x, want.y - home0.y, want.z - home0.z) < .01 && want.yaw === home0.yaw && want.pitch === home0.pitch;
    renderer.setPixelRatio(pixels()); renderer.setSize(width, height, false);
    const small = Math.min(1, Math.sqrt(9e5 / (width * height)));
    target.setSize(Math.round(width * small), Math.round(height * small)); turn = 0;
    halfX = Math.min(.80, .62 * aspect, aspect < 1 ? .62 * aspect : .47 * aspect); halfY = halfX / aspect;
    camera.aspect = aspect; camera.fov = 2 * Math.atan(halfY) * 180 / Math.PI; camera.updateProjectionMatrix();
    home0.yaw = aspect < .75 ? -.06 : .02; home0.pitch = aspect < .75 ? -.10 : -.135;
    if (home) { Object.assign(want, home0); Object.assign(now, home0); }
    limits(); wake();
  }

  let frame = 0, last = 0, poled = 0, ring = 0, idle = false, turn = 0, late = 0, slow = 0, frames = 0, locked = false;
  const wake = () => { if (idle || !frame) { idle = false; cancelAnimationFrame(frame); last = performance.now(); frame = requestAnimationFrame(draw); } };
  const splash = (x: number, z: number, strength: number) => rings[ring++ % RINGS].set(x, z, shared.time.value, strength);
  const flip = new T.Matrix4().makeScale(1, -1, 1), half = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  function draw(ms: number) {
    const dt = Math.min(.05, Math.max(0, (ms - last) / 1000)); 
    if (!still && !locked && document.visibilityState === 'visible') {
      // Fewer pixels, then fewer leaves, on a machine that cannot keep up.
      slow += ms - last;
      if (++frames === 45) {
        const mean = slow / frames; slow = frames = 0; late = mean > 23 && mean < 400 ? late + 1 : 0;
        // Twice in a row, so that a hiccup while loading does not count.
        if (late === 2) { late = 0; if (ratio > .9) { ratio = Math.max(.85, pixels() * .8); resize(); } else detail = Math.max(.45, detail * .75); }
      }
    }
    last = ms;
    if (!still) shared.time.value += dt;
    const k = still ? 1 : 1 - Math.exp(-dt * 4), t = shared.time.value;
    steer(dt);
    for (const key of Object.keys(now) as (keyof typeof now)[]) now[key] += (want[key] - now[key]) * k;
    const breath = still ? 0 : 1;
    camera.position.set(now.x + breath * .03 * Math.sin(t * .31), Math.max(now.y, heightAt(now.x, now.z) + 1.2, .9) + breath * .015 * Math.sin(t * .47), now.z);
    camera.rotation.set(now.pitch, now.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
    // The raft slides along its own heading, there and back.
    const along = still ? 0 : 3 * Math.sin(t * .07);
    raft.position.set(7.2 + along * .48, (still ? 0 : .02 * Math.sin(t * 1.1)) + .02, -39.2 + along * .88); raft.rotation.set(.004 * Math.sin(t * .7), Math.PI + .5, .006 * Math.sin(t * .8 + 1));
    second.position.z = -128 + (still ? 0 : 5 * Math.sin(t * .05)); second.rotation.y = Math.PI + .15;
    if (!still && t - poled > 5.5) { poled = t; splash(raft.position.x - 1.9, raft.position.z - 3, .5); }
    choose();
    renderer.info.reset();
    // First the valley as the water sees it: every other frame, for the water looks it up where it was drawn.
    if (still || turn++ % 2 === 0) {
      mirrorCamera.projectionMatrix.copy(camera.projectionMatrix); mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      mirrorCamera.matrixAutoUpdate = false; mirrorCamera.matrixWorldAutoUpdate = false;
      mirrorCamera.matrixWorld.copy(flip).multiply(camera.matrixWorld).multiply(flip); mirrorCamera.matrixWorldInverse.copy(mirrorCamera.matrixWorld).invert();
      mirror.copy(half).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
      shared.eye.value.setFromMatrixPosition(mirrorCamera.matrixWorld); shared.raw.value = shared.clip.value = 1;
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, mirrorCamera);
    }
    shared.eye.value.copy(camera.position); shared.raw.value = shared.clip.value = 0;
    renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera);
    if (still && !held.size) { idle = true; return; }
    frame = requestAnimationFrame(draw);
  }

  // --- Hands ------------------------------------------------------------------------------
  const pointers = new Map<number, { x: number; y: number }>(), held = new Set<string>();
  let travelled = 0;
  const moved = () => { limits(); onMove(); wake(); };
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  function look(dx: number, dy: number) { want.yaw += dx * 2 * halfX; want.pitch += dy * 2 * halfY; moved(); }
  /** Moves by metres: ahead along the view, to the right, and up. */
  function go(ahead: number, right = 0, up = 0) {
    const c = Math.cos(want.pitch);
    want.x += -Math.sin(want.yaw) * ahead * c + Math.cos(want.yaw) * right; want.z += -Math.cos(want.yaw) * ahead * c - Math.sin(want.yaw) * right; want.y += Math.sin(want.pitch) * ahead + up;
    moved();
  }
  function steer(dt: number) {
    if (!held.size) return;
    const on = (key: string) => held.has(key) ? 1 : 0, speed = 9 * (still ? .016 : dt);
    go((on('w') - on('s')) * speed, (on('d') - on('a')) * speed, (on('e') - on('q')) * speed * .6);
  }
  function hold(key: string, down: boolean) { if (down) held.add(key); else held.delete(key); wake(); }
  function home() { want.yaw = home0.yaw + Math.round((want.yaw - home0.yaw) / (2 * Math.PI)) * 2 * Math.PI; Object.assign(want, { ...home0, yaw: want.yaw }); onMove(); wake(); }
  const listeners = new AbortController(), on = { signal: listeners.signal };
  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    travelled = pointers.size > 1 ? 99 : 0;
  }, on);
  canvas.addEventListener('pointermove', event => {
    const before = pointers.get(event.pointerId);
    if (!before) return;
    const gap = pointers.size === 2 ? spread() : 0;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const dx = event.clientX - before.x, dy = event.clientY - before.y;
    if (gap) { go((spread() - gap) * .11, -dx * .02, dy * .02); return; }
    travelled += Math.hypot(dx, dy);
    look(dx / canvas.clientWidth, dy / canvas.clientHeight);
  }, on);
  const lift = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId) || event.type !== 'pointerup' || travelled > 6 || still) return;
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(event.clientX / canvas.clientWidth * 2 - 1, 1 - event.clientY / canvas.clientHeight * 2), camera);
    const hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0)), new T.Vector3());
    if (hit) splash(hit.x, hit.z, 1.3);
  };
  canvas.addEventListener('pointerup', lift, on);
  canvas.addEventListener('pointercancel', lift, on);
  canvas.addEventListener('wheel', event => { event.preventDefault(); go(clamp(-event.deltaY * (event.deltaMode ? 16 : 1) * (event.ctrlKey ? .12 : .022), -6, 6)); }, { ...on, passive: false });
  canvas.addEventListener('blur', () => held.clear(), on);
  document.addEventListener('visibilitychange', () => { last = performance.now(); slow = frames = 0; held.clear(); }, on);
  const watch = new ResizeObserver(resize); watch.observe(canvas);
  resize();
  wake();

  return {
    look, go, hold, home,
    /** For the checks: stand somewhere at once, draw at a fixed size, and what a frame holds. */
    stand(at: Partial<typeof now>) { Object.assign(want, at); Object.assign(now, at); wake(); },
    fix(value: number) { ratio = value; locked = true; resize(); },
    get cost() { return { ...renderer.info.render, ratio: renderer.getPixelRatio(), detail }; },
    dispose() { cancelAnimationFrame(frame); watch.disconnect(); listeners.abort(); trash.reverse().forEach(thing => thing.dispose()); release(); },
  };
}
export type River = Awaited<ReturnType<typeof river>>;
