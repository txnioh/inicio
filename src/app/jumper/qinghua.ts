import * as THREE from 'three';
import { PixelFace } from './pixelFace';

// 青花 (Qīnghuā): Jumper as Ming blue-and-white porcelain. The decoration follows
// the zones of Yuan and Ming jars: on the lid (crown) a double-lotus medallion
// ringed with pearls inside a four-lobed cloud collar (云肩) of ruyi lappets,
// with cross-shaped clouds between them; a band of hanging ruyi heads on the
// shoulder; a scrolling lotus (缠枝莲) on the belly; pointed lotus-petal panels
// (莲瓣) below; a classic scroll at the foot. Outlines are dark cobalt, fills a
// pale wash (分水), as the painters did.
//
// In the browser the paint is evaluated per pixel in the shader on the
// original, smooth CAD shell, so no triangle ever shows. The official `.skin`
// can only colour triangles: scripts/jumper-design/qinghua_shell.py ports the
// same `qinghua_paint` to Python and paints an isotropically remeshed shell.

/** White glaze, cobalt line, pale wash and heaped deep cobalt (the four AMS colours of the `.skin`). */
export const palette = ['#f3f2ec', '#22418f', '#9fb3dd', '#14275a'] as const;

/** Colour slot (0–3) at a point of the shell body frame (metres, +X forward, +Z up). Ported line by line in Python. */
export const paintGLSL = /* glsl */ `
const float Q_TAU = 6.28318530718, Q_PI = 3.14159265359;
float qWrap(float v, float p) { return v - p * floor(v / p + .5); }
float qPetal(float a, float base, float reach) { return base + reach * pow(abs(cos(4. * a)), .7); }
int qinghua_paint(vec3 p) {
  float x = p.x, y = p.y, z = p.z;
  // 宝珠钮, the jewel knob: cobalt cap, a band, eight petals on the dome.
  if (z > .0415) {
    if (z > .0545 || abs(z - .0475) < .0011) return 1;
    if (z > .049 && abs(z - (.0495 + .0035 * abs(cos(4. * atan(y, x))))) < .0006) return 3;
    return 0;
  }
  float r = length(p.xy), a = atan(y, x), s = a * .095;
  if (z > .029) {
    if (r < .0105) return 3;
    // Double lotus medallion.
    float inner = qPetal(a, .0125, .0085), outer = qPetal(a + Q_PI / 8., .018, .0095);
    if (abs(r - inner) < .0008 || (r > inner && abs(r - outer) < .0008)) return 3;
    if (r < inner) return 2;
    if (r < outer) return r > outer - .0028 ? 2 : 0;
    // Pearl ring between two lines.
    if (abs(r - .031) < .0008 || abs(r - .0352) < .0006) return 1;
    if (r < .0352) return length(vec2(abs(qWrap(a, Q_TAU / 40.)) * r, r - .0331)) < .0009 ? 3 : 0;
    // 云肩: four ruyi lappets towards the corners, each holding a lotus spray.
    float c = Q_PI / 4. + Q_PI / 2. * floor((a - Q_PI / 4.) / (Q_PI / 2.) + .5), d = a - c;
    float lobe = .036 + .021 * pow(max(0., cos(2.2 * d)), 1.6) + .0022 * cos(10. * d);
    if (r < lobe + .0008) {
      if (abs(r - lobe) < .0008) return 3;
      float spray = length(p.xy - vec2(cos(c), sin(c)) * .047);
      if (spray < .0048) return abs(spray - .0042) < .0006 ? 3 : spray < .0013 ? 0 : 1;
      if (abs(r - (lobe - .0032)) < .0006 && r > .0375) return 1;
      return 2;
    }
    // Cross-shaped clouds between the lappets.
    float e = Q_PI / 2. * floor(a / (Q_PI / 2.) + .5);
    vec2 q = p.xy - vec2(cos(e), sin(e)) * .055;
    float m = min(min(length(q - vec2(.0024, 0.)), length(q + vec2(.0024, 0.))), min(length(q - vec2(0., .0024)), length(q + vec2(0., .0024))));
    if (abs(m - .0018) < .0006) return 1;
    return m < .0018 ? 2 : 0;
  }
  // Cobalt fillets between the girth bands.
  if (abs(z - .029) < .0005 || abs(z - .0234) < .0005 || abs(z - .0128) < .0005 || abs(z - .0048) < .0005) return 1;
  if (z > .0239) {
    // Ruyi heads hanging from the shoulder: two lobes and a crown over a downward point.
    float u = qWrap(s, .013);
    float lobes = min(length(vec2(u, z - .027)) - .0024, length(vec2(abs(u) - .0026, z - .0262)) - .0019);
    float point = z < .0262 ? abs(u) - (z - .0241) * .75 : 1.;
    float shape = min(lobes, point);
    if (abs(shape) < .0006) return 3;
    return shape < 0. ? 2 : 0;
  }
  if (z > .0133) {
    // 缠枝莲: the vine, a blossom on each crest, a leaf at each crossing.
    float wave = .0181 + .0026 * sin(s * Q_TAU / .04);
    float n = floor((s - .01) / .02 + .5), up = mod(n, 2.) < .5 ? 1. : -1.;
    vec2 b = vec2(qWrap(s - .01, .02), z - (.0181 + up * .0026));
    float br = length(b), petals = .0036 + .0009 * abs(cos(2.5 * atan(b.y, b.x)));
    if (br < petals + .0007) return abs(br - petals) < .0007 || br < .0012 ? 3 : br < .0022 ? 1 : 2;
    if (abs(z - wave) < .0006) return 1;
    float k = floor(s / .02 + .5), side = mod(k, 2.) < .5 ? 1. : -1., tilt = .39 * side;
    vec2 l = vec2(qWrap(s, .02), z - .0181 - side * .0024);
    l = vec2(cos(tilt) * l.x + sin(tilt) * l.y, -sin(tilt) * l.x + cos(tilt) * l.y);
    float leaf = length(vec2(l.x / .0042, l.y / .0014));
    if (abs(leaf - 1.) < .16) return 3;
    return leaf < 1. ? 2 : 0;
  }
  if (z > .0053) {
    // 莲瓣: pointed lotus-petal panels, outlined, with a washed inner petal.
    float u = qWrap(s, .016);
    if (abs(u) > .0075) return 0;
    float top = .0122 - .0062 * pow(abs(u / .0075), 1.3);
    if (abs(z - top) < .0007 || (abs(abs(u) - .0072) < .0005 && z < top)) return 3;
    float inside = .0104 - .005 * pow(abs(u / .0052), 1.3);
    if (abs(u) < .0052 && abs(z - inside) < .0005) return 1;
    return abs(u) < .0052 && z < inside ? 2 : 0;
  }
  // Foot: a classic scroll over a cobalt base.
  if (z < .0016) return 1;
  return abs(z - (.0031 + .0008 * sin(s * Q_TAU / .008))) < .00045 ? 1 : 0;
}`;

/** Paints the material per pixel from its object-space position, four samples per pixel against aliasing. */
function porcelain(material: THREE.MeshStandardMaterial) {
  const colours = palette.map(c => new THREE.Color(c));
  material.onBeforeCompile = shader => {
    shader.uniforms.qinghuaPalette = { value: colours };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vQinghua;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvQinghua = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vQinghua;\nuniform vec3 qinghuaPalette[4];\n${paintGLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 qx = dFdx(vQinghua) * .25, qy = dFdy(vQinghua) * .25;
        diffuseColor.rgb *= (qinghuaPalette[qinghua_paint(vQinghua + qx + qy * 2.)] + qinghuaPalette[qinghua_paint(vQinghua - qx - qy * 2.)]
          + qinghuaPalette[qinghua_paint(vQinghua + qx * 2. - qy)] + qinghuaPalette[qinghua_paint(vQinghua - qx * 2. + qy)]) * .25;`);
  };
  material.customProgramCacheKey = () => 'qinghua';
  material.needsUpdate = true;
}
/** Undo `porcelain` when another skin is chosen. */
export function plainMaterial(material: THREE.Material) {
  delete (material as Partial<THREE.Material>).onBeforeCompile; delete (material as Partial<THREE.Material>).customProgramCacheKey;
  material.needsUpdate = true;
}

const pad = /foot_tip|palm_pad|finger_tip/, dark = /base_link|camera_link|tof_sensor|grip_insert|thigh_link/;
/** Limbs and body: recoloured only. Porcelain white limbs, cobalt pads, deep cobalt joints. */
export const limbColour = (name: string) => pad.test(name) ? palette[1] : dark.test(name) ? palette[3] : /hip_link|upper_arm/.test(name) ? palette[2] : palette[0];

/** 宝珠钮: a jewel on a short neck, centred on the crown (shell frame). Same profile as the Python. */
export const knobProfile: [number, number][] = [[0, .0395], [.0105, .0395], [.0105, .0425], [.0068, .0435], [.0062, .0445], [.0085, .0465], [.0092, .049], [.0078, .0525], [.0048, .0555], [.0018, .0575], [0, .058]];

export function dressQinghua(name: string, mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) {
  const material = mesh.material;
  material.vertexColors = false; material.roughness = .18; material.metalness = 0;
  if (material instanceof THREE.MeshPhysicalMaterial) { material.clearcoat = 1; material.clearcoatRoughness = .06; material.sheen = 0; }
  if (name === 'display_module_link_visual') { material.color.set('#0d0f14'); eyes(mesh); return; }
  if (name !== 'upper_shell_link_visual') { material.color.set(limbColour(name)); return; }
  material.color.set('#ffffff'); porcelain(material);
  const knob = new THREE.Mesh(new THREE.LatheGeometry(knobProfile.map(([r, z]) => new THREE.Vector2(r, z)), 96).rotateX(Math.PI / 2), material);
  knob.castShadow = knob.receiveShadow = true; knob.userData.dress = true; mesh.add(knob);
}

/** The face: pixel-art eyes on the display's LED matrix (pixelFace.ts), in the costume's pale cobalt. The display
 * plane is +X normal, +Y up, +Z across, as in marea.ts; `userData.face` lets a page drive the expressions. */
function eyes(mesh: THREE.Mesh) {
  const display = new THREE.Group();
  display.position.set(-0.001748549, 0.000016063, -0.000652644);
  display.quaternion.set(0.674767937, -0.211454873, 0.211535150, 0.674705823).normalize();
  const face = new PixelFace({ eye: '#a9bff0', glint: '#ffffff', off: 'rgba(120,150,220,.07)' });
  face.mesh.position.x = .0024;
  display.userData.dress = true; display.userData.face = face; display.add(face.mesh); mesh.add(display);
}
