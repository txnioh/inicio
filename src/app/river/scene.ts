import * as T from 'three';

/** Everything is in metres, from the spot where the photo was taken: x to the right, y up from the water, z towards the viewer. */
type Layer = { box: [number, number, number, number]; nx?: number; ny?: number; at?: number };
type Survey = { f: number; tilt: number; eye: number; layers: Record<'sky' | 'land' | 'stand' | 'right' | 'front' | 'water' | 'raft' | 'shade', Layer> };

const FRAME = [1500, 2000]; // the photo, in the units of the survey
const FAR = 2200;
/** How far the walk goes, down from the bridge and out over the river. */
const REACH = { z: -11.5, y: -3.2, x: .5 };
const RINGS = 6;

const NOISE = /* glsl */`
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// Value noise with its slope: x = value, yz = derivatives.
vec3 noised(vec2 p){
  vec2 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.);
  float a=hash(i), b=hash(i+vec2(1,0)), c=hash(i+vec2(0,1)), d=hash(i+1.);
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));
}`;

const layerVertex = /* glsl */`
uniform float time, sway; uniform vec3 shift; uniform float roll;
varying vec2 at; varying float away;
${NOISE}
void main(){
  at=uv;
  vec3 p=position;
  if(sway>0.){
    // Air moves the whole branch slowly and each spray of leaves a little faster.
    float loose=smoothstep(.0,.55,uv.x)*.8+.2;
    vec3 slow=noised(p.xy*.45+vec2(time*.16,p.z*.3)), quick=noised(p.xy*3.2+vec2(time*.55,-time*.31)+p.z);
    p.xy+=sway*loose*((slow.x-.5)*vec2(.09,.045)+(quick.x-.5)*vec2(.018,.022));
  }
  if(roll!=0.) p.y+=roll*(p.x-6.);
  vec4 v=modelViewMatrix*vec4(p+shift,1.);
  away=-v.z;
  gl_Position=projectionMatrix*v;
}`;
const layerFragment = /* glsl */`
uniform sampler2D map; uniform float time, breeze, near, clouds, fade;
varying vec2 at; varying float away;
${NOISE}
void main(){
  vec2 q=at;
  vec4 c=texture2D(map,q);
  if(clouds>0.){
    // Two copies of the sky drift in turn and cross-fade, so it never runs out.
    float k=time*.011; vec2 way=vec2(.05,.006)*max(0.,c.a*1.25-.25);
    float a=fract(k), b=fract(k+.5);
    c.rgb=mix(texture2D(map,q-way*(a-.5)).rgb,texture2D(map,q-way*(b-.5)).rgb,abs(2.*a-1.));
    c.a=1.;
  }else if(breeze>0.){
    float leaf=smoothstep(-.02,.05,c.g-c.b)*smoothstep(.62,.4,c.g);
    vec2 n=noised(q*70.+vec2(time*.5,0.)).yz*.6+noised(q*vec2(190.,170.)-vec2(time*.9,time*.4)).yz*.4;
    c=texture2D(map,q+n*breeze*leaf);
  }
  c.a*=smoothstep(near,near*2.4+.0001,away);
  c.a*=fade;
  if(c.a<.004) discard;
  gl_FragColor=c;
}`;

const waterVertex = /* glsl */`varying vec3 P; void main(){ P=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const waterFragment = /* glsl */`
uniform sampler2D map, shade; uniform vec4 mapBox, shadeBox; uniform vec3 eye, raft; uniform vec4 rings[${RINGS}];
uniform float time, f, tilt, height;
varying vec3 P;
${NOISE}
// Where a point of the river was in the photograph.
vec2 seen(vec3 p){
  p.y-=height; float c=cos(tilt), s=sin(tilt);
  float y=c*p.y-s*p.z, z=max(.5,-(s*p.y+c*p.z));
  return vec2(750.+f*p.x/z, 1000.-f*y/z);
}
vec2 waves(vec2 p,float away){
  // Ripples run across the river; each size fades before it would shimmer.
  float px=away*away/(height*1400.);
  vec2 s=vec2(0.);
  vec2 bend=noised(p*.11+time*.03).yz*1.4;
  s+=noised(p*vec2(.35,.62)+bend+vec2(time*.10,time*.34)).yz*.42;
  s+=noised(p*vec2(1.3,2.1)+bend+vec2(-time*.22,time*.62)).yz*.46*smoothstep(1.1,.2,px);
  s+=noised(mat2(.96,.28,-.28,.96)*p*vec2(3.6,5.4)-bend+vec2(time*.45,time*1.05)).yz*.62*smoothstep(.45,.08,px);
  s+=noised(mat2(.97,-.24,.24,.97)*p*vec2(8.1,11.5)+vec2(-time*.8,time*1.7)).yz*.55*smoothstep(.22,.05,px);
  float gust=noised(p*vec2(.045,.028)+vec2(time*.02,time*.035)).x;
  return s*(.45+.95*gust);
}
void main(){
  float away=distance(P,eye);
  vec2 s=waves(P.xz,away);
  for(int i=0;i<${RINGS};i++){
    float age=time-rings[i].z; if(age<0.||age>9.) continue;
    vec2 d=P.xz-rings[i].xy; float r=length(d), front=r-age*.85;
    float a=rings[i].w*exp(-front*front*2.6)*exp(-age*.42)*smoothstep(0.,.25,age);
    s+=d/max(r,.05)*sin(front*9.)*a;
  }
  vec2 p=seen(P);
  float shallow=smoothstep(330.,120.,mix(1130.,1700.,clamp((p.y-1300.)/700.,0.,1.))-p.x)*smoothstep(1380.,1480.,p.y);
  // A ripple tilts the mirror: what it reflects comes from further up or down.
  vec2 bent=s*vec2(9.,26.)*(1.-.72*shallow)*smoothstep(1035.,1140.,p.y);
  vec2 q=p+bent;
  vec3 c=texture2D(map,vec2((q.x-mapBox.x)/(mapBox.z-mapBox.x),1.-(q.y-mapBox.y)/(mapBox.w-mapBox.y))).rgb;
  vec2 t=seen(P-raft)+bent*.8;
  vec2 u=vec2((t.x-shadeBox.x)/(shadeBox.z-shadeBox.x),1.-(t.y-shadeBox.y)/(shadeBox.w-shadeBox.y));
  if(u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.) c*=texture2D(shade,u).rgb*2.;
  // Slopes facing away hold more sky, those facing the viewer let the green of the river through.
  float lean=s.y*.75+s.x*.3, bright=dot(c,vec3(.3,.6,.1));
  c=mix(c,vec3(.71,.79,.80),clamp(-lean,0.,1.)*.24*(1.-.5*shallow));
  c=mix(c,vec3(.10,.27,.24)*(.45+bright),clamp(lean,0.,1.)*.36);
  gl_FragColor=vec4(c,1.);
}`;

const clamp = T.MathUtils.clamp;

export async function river(canvas: HTMLCanvasElement, still: boolean, signal: AbortSignal, onProgress: (part: number) => void, onMove: () => void) {
  const base = '/river/';
  const names = ['sky', 'land', 'stand', 'right', 'front', 'water', 'raft', 'shade'] as const;
  let done = 0;
  const got = <V,>(value: V) => { onProgress(++done / (names.length + 2)); return value; };
  const get = async (file: string) => {
    const response = await fetch(base + file, { signal });
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response;
  };
  const [survey, relief, ...images] = await Promise.all([
    get('scene.json').then(r => r.json() as Promise<Survey>).then(got),
    get('relief.bin').then(r => r.arrayBuffer()).then(got),
    ...names.map(name => get(`${name}.webp`).then(r => r.blob())
      .then(blob => createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(got)),
  ]);
  const release = () => images.forEach(image => image.close());
  if (signal.aborted) { release(); throw new DOMException('Aborted', 'AbortError'); }

  let renderer: T.WebGLRenderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (error) { release(); throw error; }
  renderer.outputColorSpace = T.LinearSRGBColorSpace; // colours go from the photo to the screen untouched
  renderer.setClearColor(0xdfe6ea);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 1, .08, FAR * 2);
  const { f, tilt, eye, layers } = survey;
  const time = { value: 0 }, raftAt = new T.Vector3();
  const map = Object.fromEntries(names.map((name, i) => {
    const texture = new T.Texture(images[i]);
    // Past the edge of the photo each plane carries on as its own reflection.
    texture.wrapS = texture.wrapT = name === 'water' || name === 'shade' || name === 'raft' ? T.ClampToEdgeWrapping : T.MirroredRepeatWrapping;
    if (name === 'sky') texture.wrapT = T.ClampToEdgeWrapping;
    texture.flipY = false;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    return [name, texture];
  })) as Record<typeof names[number], T.Texture>;

  /** The point at a depth along the photo's axis, behind one of its pixels. */
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const place = (px: number, py: number, depth: number) => {
    const x = (px - FRAME[0] / 2) / f * depth, y = -(py - FRAME[1] / 2) / f * depth;
    return [x, eye + cos * y - sin * depth, -sin * y - cos * depth] as const;
  };
  const numbers = new Float32Array(relief);

  function sheet(name: 'sky' | 'land' | 'stand' | 'right' | 'front' | 'raft', order: number, options: { sway?: number; breeze?: number; near?: number; margin?: [number, number, number, number] } = {}) {
    const { box: [x0, y0, x1, y1], nx = 24, ny = 16, at } = layers[name];
    const [left, above, below, beside] = options.margin ?? [0, 0, 0, 0]; // extra cells: left, top, bottom, right
    const columns = nx + left + beside, rows = ny + above + below;
    const position = new Float32Array((columns + 1) * (rows + 1) * 3), uv = new Float32Array((columns + 1) * (rows + 1) * 2), index: number[] = [];
    const inside = (i: number, n: number) => i < 0 ? -i : i > n ? 2 * n - i : i;
    for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= columns; i++, k++) {
      const u = (i - left) / nx, v = (j - above) / ny;
      const depth = at === undefined ? FAR : numbers[at / 4 + clamp(inside(j - above, ny), 0, ny) * (nx + 1) + clamp(inside(i - left, nx), 0, nx)];
      position.set(place(x0 + u * (x1 - x0), y0 + v * (y1 - y0), depth), k * 3);
      uv.set([u, 1 - v], k * 2);
      if (i < columns && j < rows) { const a = k, b = k + columns + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(position, 3));
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const uniforms = {
      map: { value: map[name] }, time, sway: { value: options.sway ?? 0 }, breeze: { value: options.breeze ?? 0 }, near: { value: options.near ?? 0 }, fade: { value: 1 },
      clouds: { value: name === 'sky' ? 1 : 0 }, shift: { value: name === 'raft' ? raftAt : new T.Vector3() }, roll: { value: 0 },
    };
    const mesh = new T.Mesh(geometry, new T.ShaderMaterial({ vertexShader: layerVertex, fragmentShader: layerFragment, uniforms, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide }));
    mesh.frustumCulled = false; mesh.renderOrder = order;
    scene.add(mesh);
    return uniforms;
  }
  // Painted from the back to the front.
  sheet('sky', 0, { margin: [6, 8, 0, 6] });
  sheet('land', 2, { breeze: .00035, margin: [40, 0, 0, 40] });
  sheet('stand', 3, { breeze: .0006, margin: [40, 0, 0, 0] });
  sheet('right', 3, { breeze: .0011, margin: [0, 0, 0, 24] });
  const hull = sheet('raft', 4);
  const leaves = sheet('front', 5, { sway: still ? 0 : 1, near: .3, margin: [50, 0, 60, 0] });

  const rings = Array.from({ length: RINGS }, () => new T.Vector4(0, 0, -100, 0));
  const waterGeometry = new T.BufferGeometry();
  waterGeometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-400, 0, 6, 400, 0, 6, 400, 0, -900, -400, 0, -900]), 3));
  waterGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  const waterMesh = new T.Mesh(waterGeometry, new T.ShaderMaterial({
    vertexShader: waterVertex, fragmentShader: waterFragment, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide,
    uniforms: {
      map: { value: map.water }, shade: { value: map.shade }, mapBox: { value: new T.Vector4(...layers.water.box) }, shadeBox: { value: new T.Vector4(...layers.shade.box) },
      eye: { value: camera.position }, raft: { value: raftAt }, rings: { value: rings }, time, f: { value: f }, tilt: { value: tilt }, height: { value: eye },
    },
  }));
  waterMesh.frustumCulled = false; waterMesh.renderOrder = 1;
  scene.add(waterMesh);

  // --- The view ---------------------------------------------------------------------------
  let halfX = .5, halfY = .5; // half the view, as tangents
  const want = { yaw: 0, pitch: 0, walk: 0, x: 0, y: 0 }, now = { ...want };
  const edgeX = Math.atan(FRAME[0] / 2 / f * 1.02), up = Math.atan(FRAME[1] / 2 / f) - tilt, down = Math.atan(FRAME[1] / 2 / f) + tilt;
  let yaw0 = 0, pitch0 = 0;
  function limits() {
    const x = Math.max(0, edgeX - Math.atan(halfX)), y = Math.atan(halfY);
    want.yaw = clamp(want.yaw, -x, x);
    want.pitch = clamp(want.pitch, Math.min(0, -down * 1.03 + y), Math.max(0, up * 1.05 - y));
  }
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(4.2e6 / (width * height))));
    renderer.setSize(width, height, false);
    const aspect = width / height, home = want.yaw === yaw0 && want.pitch === pitch0;
    // As much of the photo as fits: its width on a desktop, its height on a phone.
    halfX = Math.min(FRAME[0] / 2 / f * .93, FRAME[1] / 2 / f * .9 * aspect); halfY = halfX / aspect;
    camera.aspect = aspect; camera.fov = 2 * Math.atan(halfY) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    // Seen whole, the photo needs no aiming. Cropped, look at the peaks and the raft together.
    yaw0 = aspect < .75 ? -.055 : 0;
    pitch0 = -Math.atan((lerp(1000, 1135, clamp((aspect - .75) / .7, 0, 1)) - 1000) / f) - tilt;
    if (home) { want.yaw = yaw0; want.pitch = pitch0; }
    limits();
    if (home) { now.yaw = want.yaw; now.pitch = want.pitch; }
    wake();
  }
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  let frame = 0, last = 0, poled = 0, ring = 0, idle = false;
  const wake = () => { if (idle || !frame) { idle = false; cancelAnimationFrame(frame); last = performance.now(); frame = requestAnimationFrame(draw); } };
  const splash = (x: number, z: number, strength: number) => rings[ring++ % RINGS].set(x, z, time.value, strength);
  function draw(ms: number) {
    const dt = Math.min(.05, Math.max(0, (ms - last) / 1000)); last = ms;
    if (!still) time.value += dt;
    const k = still ? 1 : 1 - Math.exp(-dt * 4.5), t = time.value;
    for (const key of Object.keys(now) as (keyof typeof now)[]) now[key] += (want[key] - now[key]) * k;
    // Someone standing on a bridge is never quite still.
    const breath = still ? 0 : 1;
    camera.position.set(
      now.x + REACH.x * now.walk + breath * .035 * Math.sin(t * .31),
      eye + now.y + REACH.y * now.walk + breath * .018 * Math.sin(t * .47),
      REACH.z * now.walk);
    // Keep the raft roughly where it is as the viewer steps aside.
    camera.rotation.set(now.pitch + now.y / 55 - .06 * now.walk, now.yaw + camera.position.x / 60, 0, 'YXZ');
    // The raft slides along its own heading, there and back.
    const along = still ? 0 : 2.6 * Math.sin(t * .075);
    raftAt.set(along * .26, still ? 0 : .025 * Math.sin(t * 1.1), along * .965);
    leaves.fade.value = 1 - T.MathUtils.smoothstep(now.walk, .06, .26); // leaves brushed aside on the way down
    hull.roll.value = still ? 0 : .004 * Math.sin(t * .8);
    if (!still && t - poled > 5.5) { poled = t; splash(4.95 + raftAt.x, -40.2 + raftAt.z, .55); }
    renderer.render(scene, camera);
    if (still) { idle = true; return; }
    frame = requestAnimationFrame(draw);
  }

  // --- Hands ------------------------------------------------------------------------------
  const pointers = new Map<number, { x: number; y: number }>();
  let travelled = 0;
  const moved = () => { limits(); onMove(); wake(); };
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  function look(dx: number, dy: number) {
    want.yaw -= dx * 2 * halfX; want.pitch += dy * 2 * halfY;
    want.x = clamp(want.x - dx * 1.1, -.5, .5); want.y = clamp(want.y + dy * .6, -.35, .3);
    moved();
  }
  function walk(by: number) { want.walk = clamp(want.walk + by, 0, 1); moved(); }
  function home() { Object.assign(want, { yaw: yaw0, pitch: pitch0, walk: 0, x: 0, y: 0 }); moved(); }
  const listeners = new AbortController(), on = { signal: listeners.signal };
  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    travelled = pointers.size > 1 ? 99 : 0;
  }, on);
  canvas.addEventListener('pointermove', event => {
    const before = pointers.get(event.pointerId);
    if (!before) {
      if (still || event.pointerType !== 'mouse') return;
      // Leaning with the mouse: near leaves slide over the river.
      want.x = (event.clientX / innerWidth - .5) * .55; want.y = (.5 - event.clientY / innerHeight) * .22;
      return;
    }
    const gap = pointers.size === 2 ? spread() : 0;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gap) { walk((spread() - gap) / 420); return; }
    const dx = event.clientX - before.x, dy = event.clientY - before.y;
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
  canvas.addEventListener('wheel', event => { event.preventDefault(); walk(-event.deltaY * (event.deltaMode ? 16 : 1) * (event.ctrlKey ? .006 : .0007)); }, { ...on, passive: false });
  document.addEventListener('visibilitychange', () => { last = performance.now(); }, on);
  const watch = new ResizeObserver(resize); watch.observe(canvas);
  resize();
  Object.assign(now, want);
  wake();

  return {
    look, walk, home,
    dispose() {
      cancelAnimationFrame(frame); watch.disconnect(); listeners.abort();
      scene.traverse(object => { if (object instanceof T.Mesh) { object.geometry.dispose(); (object.material as T.Material).dispose(); } });
      Object.values(map).forEach(texture => texture.dispose());
      renderer.dispose(); release();
    },
  };
}
export type River = Awaited<ReturnType<typeof river>>;
