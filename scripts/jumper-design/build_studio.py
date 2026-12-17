"""Package the ink studio as a jumper-design `.map` (kk-scene-package/2).

The studio at crab scale: Jumper walks on the scholar's desk. A sheet of xuan
paper with a 米字格 grid and 永 in ink, the four treasures of the study (文房四宝)
around it, and a loose brush Jumper can push. The official simulator has no
ink, so 永 is drawn from the site's model strokes (brush.ts `example('yong')`),
not from a copy painted by the simulated brush.

usage: python build_studio.py JUMPER_DESIGN SKIN OUTPUT_DIR
"""
import io, json, sys
import xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np

root, skin, out = map(Path, sys.argv[1:4])
sys.path.insert(0, str(root / 'src'))
from shellflow.map_package import export_environment, compose_default
from shellflow.package_io import read_archive, file_records
from shellflow.packages import verify_package
from shellflow.web_appearance import appearance_document

PROFILE = root / 'robots/jumper/profile.json'
ID, TITLE = 'jumper-ink-studio', 'Jumper Ink Studio'
DESCRIPTION = ('The calligraphy studio at crab scale: Jumper stands on the scholar\'s desk before a sheet of xuan paper '
               'with a mizige grid and yong (eternity), the character of the eight principles. Around it, the four treasures of the study: '
               'an ink stone with its ink stick, a five-peak celadon brush rest, a blue-and-white brush pot and a seal set. '
               'Walk onto the paper and push the loose brush.')
SPAWN = dict(position=[-2.7, 0.0, 0.0], yaw=0)
SHEET, GRID, DRAWING = 3.0, 2.7, 2.5  # paper, 米字格 square and character extent (m)
COLOURS = {
    'floor': '#efeee9', 'desk': '#5b2c20', 'felt': '#2a2a29', 'paper': '#f3efe4', 'grid': '#c23b2e', 'ink': '#1a1c1b',
    'seal': '#a8241c', 'zitan': '#3b2018', 'inlay': '#9fb59b', 'stone': '#4a3940', 'stone_floor': '#3c2e34', 'pool': '#070808',
    'stick': '#121212', 'gilt': '#d2ac5c', 'celadon': '#97b394', 'porcelain': '#f3f1ea', 'cobalt': '#1f3f8f', 'wash': '#7f9bcf',
    'lacquer': '#6b1f1a', 'hair': '#ede4d2', 'paste': '#8c1812', 'seal_stone': '#c8955a', 'bamboo': '#c9a86a', 'ferrule': '#1c1310',
    'wet_tip': '#1a1a1a', 'platform': '#d9d6cf',
}
GLOSSY = {'pool': .05, 'porcelain': .15, 'celadon': .15, 'cobalt': .15, 'wash': .15, 'lacquer': .3, 'gilt': .3, 'seal_stone': .3, 'stick': .35}

def hex_rgba(hex_):
    return ' '.join(f'{int(hex_[i:i + 2], 16) / 255:.4f}' for i in (1, 3, 5)) + ' 1'

# --- meshes ---------------------------------------------------------------
def disc(cx, cy, r, z, n=20):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    v = np.column_stack([np.r_[cx, cx + r * np.cos(a)], np.r_[cy, cy + r * np.sin(a)], np.full(n + 1, z)])
    f = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
    return v, f

def quad(a, b, c, d, z):
    return np.array([[*a, z], [*b, z], [*c, z], [*d, z]]), np.array([[0, 1, 2], [0, 2, 3]])

def bar(p, q, half, z):
    """A flat strip from p to q, counter-clockwise from above."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    t = (q - p) / np.linalg.norm(q - p); n = np.array([-t[1], t[0]]) * half
    return quad(p - n, q - n, q + n, p + n, z)

def merge(parts):
    verts, faces, offset = [], [], 0
    for v, f in parts:
        verts.append(v); faces.append(f + offset); offset += len(v)
    return np.vstack(verts), np.vstack(faces)

def chaikin(run, passes=3):
    points = np.asarray(run, float)
    for _ in range(passes):
        a, b = points[:-1], points[1:]
        points = np.vstack([points[:1], np.column_stack([a * .75 + b * .25, a * .25 + b * .75]).reshape(-1, 3), points[-1:]])
    return points

# 永 in brush order, as brush.ts example('yong'): runs of (x, y, pressure) on the drawing, y down.
YONG = [
    [[[.47, .1, .35], [.51, .13, .7], [.54, .17, .85], [.52, .19, .5]]],
    [[[.33, .28, .55], [.43, .27, .5], [.53, .255, .55], [.57, .26, .9]], [[.57, .26, .9], [.565, .42, .65], [.56, .62, .65], [.56, .82, .75], [.55, .88, .8]], [[.55, .88, .8], [.5, .85, .4], [.46, .81, .1]]],
    [[[.2, .44, .5], [.3, .43, .5], [.4, .42, .85]], [[.4, .42, .85], [.36, .5, .6], [.28, .6, .4], [.16, .7, .1]]],
    [[[.8, .33, .75], [.74, .4, .6], [.67, .47, .4], [.61, .51, .15]]],
    [[[.62, .46, .3], [.68, .55, .45], [.75, .65, .7], [.82, .75, .95], [.87, .8, .8], [.94, .82, .15]]],
]

def sheet(u, v, size=DRAWING, centre=(0, 0)):
    """Drawing coordinates to the world: Jumper starts at -X, so the top of the character is far (+X) and its left is +Y."""
    return centre[0] + (.5 - v) * size, centre[1] + (.5 - u) * size

def ink(z, size=DRAWING, centre=(0, 0), weight=1.0):
    """Each stroke as discs swept along its smoothed path; the width follows the brush pressure."""
    parts, scale = [], size / DRAWING * weight
    for stroke in YONG:
        points = np.vstack([chaikin(run)[(1 if i else 0):] for i, run in enumerate(stroke)])
        world = np.array([[*sheet(u, v, size, centre), p] for u, v, p in points])
        # Resample every 2 cm so the swept discs join smoothly.
        seg = np.linalg.norm(np.diff(world[:, :2], axis=0), axis=1); s = np.r_[0, np.cumsum(seg)]
        t = np.linspace(0, s[-1], max(2, int(s[-1] / (.02 * size / DRAWING))))
        path = np.column_stack([np.interp(t, s, world[:, k]) for k in range(3)])
        width = (.022 + .085 * path[:, 2]) * scale
        for i, (x, y, _) in enumerate(path):
            parts.append(disc(x, y, width[i], z))
            if i:
                (x0, y0, _), w0 = path[i - 1], width[i - 1]
                d = np.array([x - x0, y - y0]); n = np.array([-d[1], d[0]]) / max(np.linalg.norm(d), 1e-9)
                parts.append(quad((x0, y0) - n * w0, (x, y) - n * width[i], (x, y) + n * width[i], (x0, y0) + n * w0, z))
    return merge(parts)

def grid(z):
    """米字格: a solid border, a dashed cross and dashed diagonals."""
    h = GRID / 2
    corners = [(-h, -h), (h, -h), (h, h), (-h, h)]
    parts = [bar(corners[i], corners[(i + 1) % 4], .014, z) for i in range(4)]
    for a, b in [((-h, 0), (h, 0)), ((0, -h), (0, h)), ((-h, -h), (h, h)), ((-h, h), (h, -h))]:
        a, b = np.array(a), np.array(b); length = np.linalg.norm(b - a); t = (b - a) / length
        for s in np.arange(.03, length - .03, .14):
            parts.append(bar(a + t * s, a + t * min(s + .08, length - .03), .006, z))
    return merge(parts)

def seal_mark(z):
    """A 白文 seal impression in the empty lower-left cell: a red square with a pale frame and 永 cut into it."""
    x, y = sheet(.06, .8); s = .11; i = s * .82
    red = quad((x - s, y - s), (x + s, y - s), (x + s, y + s), (x - s, y + s), z)
    corners = [(x - i, y - i), (x + i, y - i), (x + i, y + i), (x - i, y + i)]
    cut = merge([bar(corners[k], corners[(k + 1) % 4], .004, z + .0005) for k in range(4)] + [ink(z + .0005, .15, (x, y), 1.6)])
    return red, cut

def brush_rest(x0, half_thick, base_z):
    """笔山: one five-peak silhouette across Y, extruded along X."""
    y = np.linspace(-.65, .65, 131)
    peaks = [(0, .55, .12), (-.3, .42, .1), (.3, .42, .1), (-.55, .3, .08), (.55, .3, .08)]
    top = base_z + .08 + np.max([h * np.exp(-((y - c) / w) ** 2) for c, h, w in peaks], axis=0)
    top[0] = top[-1] = base_z + .05
    n = len(y); verts = []
    for x in (x0 - half_thick, x0 + half_thick):
        verts += [[x, yi, base_z] for yi in y] + [[x, yi, zi] for yi, zi in zip(y, top)]
    v = np.array(verts); faces = []
    B0, T0, B1, T1 = 0, n, 2 * n, 3 * n
    for i in range(n - 1):
        faces += [[B0 + i, T0 + i, T0 + i + 1], [B0 + i, T0 + i + 1, B0 + i + 1]]          # -X face
        faces += [[B1 + i, B1 + i + 1, T1 + i + 1], [B1 + i, T1 + i + 1, T1 + i]]          # +X face
        faces += [[T0 + i, T1 + i, T1 + i + 1], [T0 + i, T1 + i + 1, T0 + i + 1]]          # ridge
    faces += [[B0, B1, T1], [B0, T1, T0], [B0 + n - 1, T0 + n - 1, T1 + n - 1], [B0 + n - 1, T1 + n - 1, B1 + n - 1]]
    return v, np.array(faces), y, top

def obj_bytes(vertices, faces):
    out = io.StringIO()
    np.savetxt(out, vertices, fmt='v %.4f %.4f %.4f')
    np.savetxt(out, faces + 1, fmt='f %d %d %d')
    return out.getvalue().encode()

# --- scene ----------------------------------------------------------------
def build():
    files, materials = {}, {}
    asset, world = ET.Element('asset'), ET.Element('worldbody')
    def material(key):
        mid = f'studio_{key}'
        if mid not in materials:
            roughness = GLOSSY.get(key, .85)
            asset.append(ET.Element('material', name=mid, rgba=hex_rgba(COLOURS[key]), roughness=f'{roughness:g}', metallic='0'))
            materials[mid] = dict(color=COLOURS[key], opacity=1.0, roughness=roughness, metalness=0.0, emissive='#000000',
                                  emissiveIntensity=0.0, unlit=False, side='front', flatShading=False)
        return mid
    def geom(parent, name, solid=True, **kw):
        kw = {k: (' '.join(f'{x:g}' for x in v) if isinstance(v, (list, tuple)) else str(v)) for k, v in kw.items()}
        if not solid:
            kw.update(contype='0', conaffinity='0', mass='0') if parent is world else kw.update(contype='0', conaffinity='0', density='0')
        return ET.SubElement(parent, 'geom', name=name, **kw)
    def mesh(name, key, v, f):
        path = f'assets/{name}.obj'; files[path] = obj_bytes(v, f)
        asset.append(ET.Element('mesh', name=name, file=path, inertia='shell'))
        geom(world, f'visual_{name}', False, type='mesh', mesh=name, material=material(key))

    ET.SubElement(world, 'light', name='sun', pos='0 0 30', dir='-0.4 0.3 -1', directional='true', diffuse='0.6 0.6 0.6', castshadow='true')
    geom(world, 'studio_floor', type='plane', size=[80, 80, .1], contype=1, conaffinity=129, friction=[1, .01, .01], rgba='0 0 0 0', group=3)
    # The room floor and the desk top are flush with the collision plane, so Jumper can walk off the desk.
    mesh('studio_room', 'floor', *quad((-40, -40), (40, -40), (40, 40), (-40, 40), -.0008))
    mesh('studio_desk', 'desk', *quad((-4, -3.5), (4, -3.5), (4, 3.5), (-4, 3.5), 0))
    mesh('studio_felt', 'felt', *quad((-1.6, -1.6), (1.6, -1.6), (1.6, 1.6), (-1.6, 1.6), .002))
    mesh('studio_paper', 'paper', *quad((-SHEET / 2,) * 2, (SHEET / 2, -SHEET / 2), (SHEET / 2,) * 2, (-SHEET / 2, SHEET / 2), .004))
    mesh('studio_grid', 'grid', *grid(.005))
    mesh('studio_yong', 'ink', *ink(.006))
    red, frame = seal_mark(.006)
    mesh('studio_seal_mark', 'seal', *red); mesh('studio_seal_frame', 'paper', *frame)

    # 镇纸: two zitan paper weights along the sides, low enough to step over, with a pale inlay.
    for side in (-1, 1):
        y = side * 1.43
        geom(world, f'weight_{"left" if side > 0 else "right"}', type='box', pos=[0, y, .029], size=[1.3, .065, .025], material=material('zitan'))
        geom(world, f'weight_inlay_{"left" if side > 0 else "right"}', False, type='box', pos=[.2, y, .0545], size=[.55, .02, .0005], material=material('inlay'))

    # 端砚 and 徽墨: the ink stone, its pool towards the paper, the stick resting on it.
    sx, sy = 2.55, 1.0
    geom(world, 'ink_stone', type='box', pos=[sx, sy, .08], size=[.45, .32, .08], material=material('stone'))
    geom(world, 'ink_stone_floor', False, type='box', pos=[sx + .08, sy, .1605], size=[.3, .22, .001], material=material('stone_floor'))
    geom(world, 'ink_pool', False, type='box', pos=[sx - .33, sy, .1605], size=[.07, .22, .0015], material=material('pool'))
    geom(world, 'ink_stick', type='box', pos=[sx + .12, sy + .02, .205], size=[.07, .3, .045], euler=[0, 0, .2], material=material('stick'))
    geom(world, 'ink_stick_gilt', False, type='box', pos=[sx + .12, sy + .02, .2505], size=[.02, .14, .0005], euler=[0, 0, .2], material=material('gilt'))

    # 笔山: the celadon rest with a brush laid across its valleys; stepped boxes collide, the silhouette is drawn.
    rx, half = 2.55, .08
    v, f, ys, top = brush_rest(rx, half, 0)
    mesh('studio_brush_rest', 'celadon', v, f)
    for i in range(0, len(ys) - 10, 10):
        geom(world, f'brush_rest_{i // 10}', type='box', pos=[rx, ys[i:i + 11].mean(), top[i:i + 11].min() / 2], size=[half, .05, top[i:i + 11].min() / 2], rgba='0 0 0 0', group=3)
    valley = np.interp(.15, ys, top)
    geom(world, 'rest_brush_handle', False, type='capsule', fromto=[rx - .02, -.85, valley + .03, rx - .02, .55, valley + .03], size=[.032], material=material('lacquer'))
    geom(world, 'rest_brush_tuft', False, type='ellipsoid', pos=[rx - .02, .66, valley + .03], size=[.04, .12, .04], material=material('wet_tip'))

    # 笔筒: a blue-and-white brush pot with three spare brushes, tufts up.
    px, py = 2.3, -2.3
    geom(world, 'brush_pot', type='cylinder', pos=[px, py, .5], size=[.36, .5], material=material('porcelain'))
    for z, key, h in [(.06, 'cobalt', .03), (.2, 'wash', .02), (.5, 'cobalt', .1), (.8, 'wash', .02), (.95, 'cobalt', .03)]:
        geom(world, f'brush_pot_band_{z:g}', False, type='cylinder', pos=[px, py, z], size=[.364, h / 2], material=material(key))
    for k, (dx, dy, lean, turn) in enumerate([(-.1, .08, .18, 2.4), (.12, .06, .12, .6), (0, -.12, .22, -1.7)]):
        a = np.array([px + dx, py + dy, .3]); d = np.array([np.sin(lean) * np.cos(turn), np.sin(lean) * np.sin(turn), np.cos(lean)])
        b = a + d * 1.1
        geom(world, f'spare_brush_{k}', False, type='capsule', fromto=[*a, *b], size=[.03], material=material('lacquer'))
        geom(world, f'spare_tuft_{k}', False, type='capsule', fromto=[*b, *(b + d * .16)], size=[.042], material=material('hair'))

    # The seal set: a porcelain paste box and a shoushan stone seal with a round knob.
    gx, gy = 1.9, 2.55
    geom(world, 'seal_box', type='cylinder', pos=[gx, gy, .05], size=[.25, .05], material=material('porcelain'))
    geom(world, 'seal_box_band', False, type='cylinder', pos=[gx, gy, .05], size=[.253, .012], material=material('cobalt'))
    geom(world, 'seal_paste', False, type='cylinder', pos=[gx, gy, .1005], size=[.21, .0005], material=material('paste'))
    geom(world, 'seal_stone', type='box', pos=[gx + .48, gy + .05, .24], size=[.09, .09, .24], material=material('seal_stone'))
    geom(world, 'seal_knob', type='ellipsoid', pos=[gx + .48, gy + .05, .53], size=[.08, .08, .065], material=material('seal_stone'))

    # The loose brush: a free body lying near the start, light enough to roll when Jumper pushes it.
    body = ET.SubElement(world, 'body', name='loose_brush', pos='-1.4 -2.15 0.075')
    ET.SubElement(body, 'freejoint', name='loose_brush')
    geom(body, 'loose_brush_handle', type='capsule', fromto=[-.9, 0, 0, .55, 0, 0], size=[.07], mass=.45, friction=[.8, .01, .01], material=material('bamboo'))
    geom(body, 'loose_brush_node_0', False, type='cylinder', fromto=[-.42, 0, 0, -.4, 0, 0], size=[.074], material=material('ferrule'))
    geom(body, 'loose_brush_node_1', False, type='cylinder', fromto=[.08, 0, 0, .1, 0, 0], size=[.074], material=material('ferrule'))
    geom(body, 'loose_brush_ferrule', type='cylinder', fromto=[.55, 0, 0, .66, 0, 0], size=[.075], mass=.05, material=material('ferrule'))
    geom(body, 'loose_brush_tuft', type='ellipsoid', pos=[.82, 0, 0], size=[.2, .07, .07], mass=.05, material=material('hair'))
    geom(body, 'loose_brush_tip', False, type='ellipsoid', pos=[.95, 0, 0], size=[.09, .045, .045], material=material('wet_tip'))
    # The cord loop at the end of the handle.
    geom(body, 'loose_brush_cord', False, type='capsule', fromto=[-.98, -.04, 0, -1.08, 0, 0], size=[.012], material=material('seal'))
    geom(body, 'loose_brush_cord_b', False, type='capsule', fromto=[-1.08, 0, 0, -.98, .04, 0], size=[.012], material=material('seal'))

    scene = ET.Element('mujoco', model=ID)
    ET.SubElement(scene, 'compiler', angle='radian')
    scene.append(asset); scene.append(world)
    ET.indent(scene)
    files['scene.xml'] = ET.tostring(scene, encoding='utf-8', xml_declaration=True) + b'\n'
    appearance = appearance_document({}); appearance['materials'] = materials
    files['visual-appearance.json'] = (json.dumps(appearance, indent=2) + '\n').encode()
    files['README.md'] = (f'# {TITLE}\n\n{DESCRIPTION}\n\nBuilt by scripts/jumper-design/build_studio.py in github.com/txnioh/inicio, '
                          'after the site\'s ink studio (/jumper/ink). The objects are about eight times their real size, so Jumper '
                          'walks on the desk. 永 follows the model strokes the site gives Jumper to copy; the official simulator has no '
                          'ink or brush physics, so nothing is written here. The paper, grid, ink and seal mark are flat and display-only. '
                          'The paper weights (5 cm), ink stone, brush rest, brush pot and seal set collide; the loose brush is a free '
                          'body of 0.55 kg.\n').encode()
    props = [dict(name='loose_brush', body='loose_brush', freeJoint=True, freeJointName='loose_brush', position=[-1.4, -2.15, .075])]
    manifest = {
        'schema': 'kk-scene-package/1', 'id': ID, 'title': TITLE, 'description': DESCRIPTION, 'version': '1.0.0', 'use': 'watching',
        'exportedBy': {'repo': 'txnioh/inicio', 'tool': 'scripts/jumper-design/build_studio.py'},
        'source': {'repository': 'https://github.com/txnioh/inicio', 'authoredGround': True},
        'requiredCapabilities': ['rigid'],
        'world': {'file': 'scene.xml', 'assetDir': '', 'terrainType': 'plane', 'ground': {'geom': 'studio_floor'},
                  'counts': {'geoms': sum(1 for _ in world.iter('geom')), 'bodies': sum(1 for _ in world.iter('body')), 'lights': 1,
                             'textures': 0, 'materials': len(asset.findall('material')), 'meshes': len(asset.findall('mesh'))},
                  'attach': {'prefix': 'scn_'}},
        'props': props, 'flex': [], 'lights': [{'name': 'sun'}], 'cameras': [], 'spawn': SPAWN,
    }
    manifest['files'] = file_records({n: b for n, b in files.items() if n != 'README.md'})
    files['scene-package.json'] = (json.dumps(manifest, indent=2) + '\n').encode()
    return files

def render(model, data, path, lookat, azimuth, elevation, distance):
    import mujoco
    from PIL import Image
    model.vis.global_.offwidth, model.vis.global_.offheight = 1000, 750
    model.vis.headlight.ambient[:] = [.25, .25, .25]; model.vis.headlight.diffuse[:] = [.3, .3, .3]; model.vis.headlight.specular[:] = 0
    camera = mujoco.MjvCamera(); camera.lookat[:] = lookat
    camera.azimuth, camera.elevation, camera.distance = azimuth, elevation, distance
    with mujoco.Renderer(model, height=750, width=1000) as renderer:
        renderer.update_scene(data, camera)
        Image.fromarray(renderer.render()).save(path)

if __name__ == '__main__':
    import mujoco
    out.mkdir(parents=True, exist_ok=True)
    files = build()
    # Robot-free thumbnail, from behind the start, looking over the paper.
    model = mujoco.MjModel.from_xml_string(files['scene.xml'].decode(), assets={n: b for n, b in files.items() if n.endswith('.obj')})
    data = mujoco.MjData(model); mujoco.mj_forward(model, data)
    preview = out / f'{ID}.png'
    render(model, data, preview, [.6, 0, 0], 0, -42, 6.5)
    target = out / f'{ID}.map'
    if target.exists():
        target.unlink()
    result = export_environment(files, target, skin, PROFILE, preview=preview)
    report = verify_package(target, platform_profile=PROFILE, mujoco=True)
    model, data, composition = compose_default(read_archive(target), profile=PROFILE)
    render(model, data, out / f'{ID}-with-robot.png', [-1.6, 0, .1], 20, -28, 3.2)
    print(json.dumps({'map': target.name, 'bytes': target.stat().st_size, 'sha256': result['sha256'],
                      'verified': report.get('ok', report.get('valid')), 'composed': composition.get('passed'),
                      'spawn': composition.get('spawn_support', {}).get('passed'), 'severe_spawn_contacts': composition.get('severe_spawn_contacts')}, default=str))
