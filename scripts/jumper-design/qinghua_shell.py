"""Build the Qinghua (青花) shell for jumper-design's `assemble`: the original
upper shell subdivided to 1 mm edges and painted per triangle as Ming
blue-and-white porcelain, plus the jewel lid knob and two eyes, in original
CAD millimetres, with a 4-colour AMS 3MF whose triangles match the STL
exactly. `paint`, MAX_EDGE and KNOB are ports of src/app/jumper/qinghua.ts.

usage: python qinghua_shell.py JUMPER_DESIGN_CHECKOUT OUTPUT_DIR
"""
import json, math, sys, zipfile
from pathlib import Path
import numpy as np
import trimesh
from scipy.spatial.transform import Rotation

root, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
profile = json.loads((root / 'robots/jumper/profile.json').read_text())
tf = profile['cad_mm_to_parent_m']
R, t = np.array(tf['rotation_matrix']), np.array(tf['translation_m'])

PALETTE = ['#F3F2EC', '#22418F', '#9FB3DD', '#14275A']  # white glaze, cobalt, pale wash, heaped cobalt
MAX_EDGE, SMOOTH_EDGE = 0.00125, 0.006
TAU = math.tau
jround = lambda v: math.floor(v + 0.5)  # JavaScript's Math.round
around = lambda x, y: math.atan2(y, x) * 0.095
wrap = lambda v, period: v - period * jround(v / period)
petal = lambda a, base, reach: base + reach * abs(math.cos(4 * a)) ** 0.7

def paint(x, y, z):
    if z > 0.0415: return 1 if z > 0.0545 or abs(z - 0.0475) < 0.0011 else 0
    r, a, s = math.hypot(x, y), math.atan2(y, x), around(x, y)
    if z > 0.029:
        if r < 0.013: return 3
        inner, outer = petal(a, 0.013, 0.011), petal(a + math.pi / 8, 0.021, 0.011)
        if abs(r - inner) < 0.0009 or abs(r - outer) < 0.0009: return 1
        if r < inner: return 2
        if r < outer: return 1 if abs(math.sin(4 * (a + math.pi / 8))) * r < 0.0006 and r < outer - 0.003 else 0
        if abs(r - 0.0365) < 0.0009 or abs(r - 0.0405) < 0.0006: return 1
        if 0.0365 < r < 0.0405: return 3 if abs(wrap(a, TAU / 36)) * r < 0.0009 else 0
        for k in range(4):
            c = math.pi / 4 + k * math.pi / 2
            cx, cy, ux, uy = math.cos(c) * 0.066, math.sin(c) * 0.066, math.cos(c), math.sin(c)
            dx, dy = x - cx, y - cy
            along, side = dx * ux + dy * uy, -dx * uy + dy * ux
            lobes = min(math.hypot(along - 0.004, side), math.hypot(along + 0.002, side - 0.0055), math.hypot(along + 0.002, side + 0.0055))
            if abs(lobes - 0.0055) < 0.0008: return 1
            if lobes < 0.0055: return 3 if lobes < 0.002 else 2
        return 0
    if any(abs(z - h) < 0.0005 for h in (0.0285, 0.0235, 0.0125, 0.0045)): return 1
    if z > 0.024:
        row = 0 if z > 0.0262 else 1
        d = math.hypot(wrap(s + row * 0.005, 0.01), z - (0.0262 if row else 0.0285))
        return 1 if abs(d - 0.0034) < 0.0006 or abs(d - 0.0019) < 0.0005 else 0
    if z > 0.013:
        wave = 0.018 + 0.0028 * math.sin(s * TAU / 0.04)
        if abs(z - wave) < 0.0007: return 1
        cell, crest = wrap(s, 0.02), jround(s / 0.02)
        up = 1 if crest % 2 == 0 else -1
        fz = z - (0.018 + up * 0.0026)
        fr, fa = math.hypot(cell, fz), math.atan2(fz, cell)
        if fr < 0.0018: return 3
        if fr < 0.0018 + 0.0022 * abs(math.cos(2.5 * fa)): return 2
        lx, lz = wrap(s - 0.01, 0.02), z - 0.018 + up * 0.002
        return 1 if (lx / 0.0042) ** 2 + (lz / 0.0016) ** 2 < 1 else 0
    if z > 0.005:
        u = wrap(s, 0.016)
        top = 0.0118 - 0.0058 * (u / 0.0075) ** 2
        if abs(u) > 0.0075: return 0
        if abs(z - top) < 0.0007 or (abs(abs(u) - 0.0072) < 0.0005 and z < top): return 1
        inside = 0.0102 - 0.0058 * (u / 0.0052) ** 2
        return 2 if abs(u) < 0.0052 and z < inside else 0
    return 1 if z < 0.0034 else 0

SAMPLES = [(1 / 3, 1 / 3, 1 / 3), (1, 0, 0), (0, 1, 0), (0, 0, 1), (.5, .5, 0), (0, .5, .5), (.5, 0, .5)]
def refine(mesh):
    """Split each triangle in four while it is longer than SMOOTH_EDGE, or than MAX_EDGE where its corners, edge
    midpoints and centroid don't share one colour: the same rule as `subdivide` in qinghua.ts."""
    out, inner, stack = [], [], [tri for tri in np.asarray(mesh.vertices)[mesh.faces]]
    while stack:
        a, b, c = tri = stack.pop()
        # The shell's inner face is never seen: left as cast, in white glaze.
        if np.dot(np.cross(b - a, c - a), a + b + c) <= 0:
            out.append(tri); inner.append(True); continue
        longest = max(np.linalg.norm(a - b), np.linalg.norm(b - c), np.linalg.norm(c - a))
        if longest <= MAX_EDGE or (longest <= SMOOTH_EDGE and len({paint(*(u * a + v * b + w * c)) for u, v, w in SAMPLES}) == 1):
            out.append(tri); inner.append(False); continue
        ab, bc, ca = (a + b) / 2, (b + c) / 2, (c + a) / 2
        stack += [np.array(x) for x in ([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca])]
    tris = np.array(out)
    result = trimesh.Trimesh(tris.reshape(-1, 3), np.arange(len(tris) * 3).reshape(-1, 3), process=False)
    result.metadata['inner'] = inner
    return result
soup = refine

def painted(mesh):
    centroids = mesh.vertices[mesh.faces].mean(axis=1)
    return [0 if hidden else paint(*c) for c, hidden in zip(centroids, mesh.metadata['inner'])]

# Shell body frame (metres), as in src/app/jumper/qinghua.ts.
shell = soup(trimesh.load_mesh(root / 'robots/jumper/meshes/visual/upper_shell_link.stl', process=True))
parts = [(shell, painted(shell))]

KNOB = [(0, .0395), (.0105, .0395), (.0105, .0425), (.0068, .0435), (.0062, .0445), (.0085, .0465), (.0092, .049), (.0078, .0525), (.0048, .0555), (.0018, .0575), (0, .058)]
knob = soup(trimesh.creation.revolve(np.array(KNOB), sections=32))
parts.append((knob, painted(knob)))

# Eyes: pale-cobalt discs with a white glint on the display, from its group transform (as marea_shell.py).
display_in_shell = np.array([0.0802718281911144, 1.01590834547417e-05, 0.0495237801316613]) - np.array([-0.00731370227756162, 0, 0.031499999999999])
group_pos = np.array([-0.001748549, 0.000016063, -0.000652644])
q = np.array([0.674767937, -0.211454873, 0.211535150, 0.674705823])
group_rot = Rotation.from_quat(q / np.linalg.norm(q)).as_matrix()  # scipy: x, y, z, w
def disc(radius, at, slot):
    d = trimesh.creation.cylinder(radius=radius, height=0.0008, sections=40)
    d.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], [1, 0, 0]))  # face +X, the display normal
    d.apply_translation(at)
    d.vertices = d.vertices @ group_rot.T + group_pos + display_in_shell
    parts.append((d, [slot] * len(d.faces)))
for side in (-1, 1):
    disc(0.0078, [0.0023, 0, side * 0.022], 2)
    disc(0.0022, [0.0029, 0.0028, side * 0.022 - 0.0024], 0)

meshes, codes = [], []
code = ['4', '8', '0C', '1C']
for mesh, slots in parts:
    m = mesh.copy()
    m.vertices = ((np.asarray(m.vertices) - t) @ R) / tf['scale']  # metres -> CAD mm (R orthonormal)
    meshes.append(m)
    codes += [code[s] for s in slots]
combined = trimesh.util.concatenate(meshes)
stl = out / 'shell.stl'
combined.export(stl)

# Read back exactly as assemble does, then write the matching 3MF.
check = trimesh.load_mesh(stl, process=True)
assert len(check.faces) == len(codes), (len(check.faces), len(codes))
v = np.asarray(check.vertices, dtype=np.float32)
fmt = lambda x: repr(float(x))
obj = ['<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>']
obj += [f'<vertex x="{fmt(a)}" y="{fmt(b)}" z="{fmt(c)}"/>' for a, b, c in v]
obj.append('</vertices><triangles>')
obj += [f'<triangle v1="{a}" v2="{b}" v3="{c}" paint_color="{p}"/>' for (a, b, c), p in zip(check.faces, codes)]
obj.append('</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')
main = ('<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" '
        'xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06"><resources><object id="2" type="model"><components>'
        '<component p:path="/3D/Objects/object_1.model" objectid="1"/></components></object></resources><build><item objectid="2"/></build></model>')
with zipfile.ZipFile(out / 'ams.3mf', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('3D/3dmodel.model', main)
    z.writestr('3D/Objects/object_1.model', ''.join(obj))
    z.writestr('Metadata/project_settings.config', json.dumps({'filament_colour': PALETTE}))
print(json.dumps({'faces': len(codes), 'extent_mm': check.extents.round(1).tolist(), 'slots': {c: codes.count(c) for c in code}, 'palette': PALETTE}))
