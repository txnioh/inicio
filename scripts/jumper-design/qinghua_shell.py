"""Build the Qinghua (青花) shell for jumper-design's `assemble`: the original
upper shell, isotropically remeshed into near-equilateral triangles of about
0.9 mm and painted per triangle as Ming blue-and-white porcelain, plus the
jewel lid knob and two eyes, in original CAD millimetres, with a 4-colour AMS
3MF whose triangles match the STL exactly.

`paint` is a line-by-line port of `qinghua_paint` (paintGLSL) in
src/app/jumper/qinghua.ts, which the browser evaluates per pixel. A `.skin`
can only colour triangles, so each triangle takes the majority colour of seven
samples. The CAD shell is made of long slivers; remeshing it first is what
keeps the painted edges from turning into saw teeth.

usage: python qinghua_shell.py JUMPER_DESIGN_CHECKOUT OUTPUT_DIR
"""
import json, math, sys, zipfile
from collections import Counter
from pathlib import Path
import numpy as np
import pymeshlab
import trimesh
from scipy.spatial.transform import Rotation

root, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
profile = json.loads((root / 'robots/jumper/profile.json').read_text())
tf = profile['cad_mm_to_parent_m']
R, t = np.array(tf['rotation_matrix']), np.array(tf['translation_m'])

PALETTE = ['#F3F2EC', '#22418F', '#9FB3DD', '#14275A']  # white glaze, cobalt, pale wash, heaped cobalt
EDGE = 0.0009
PI, TAU = math.pi, math.tau
wrap = lambda v, p: v - p * math.floor(v / p + 0.5)
petal = lambda a, base, reach: base + reach * abs(math.cos(4 * a)) ** 0.7
gmod = lambda x, y: x - y * math.floor(x / y)  # GLSL mod
length = math.hypot

def paint(x, y, z):
    if z > .0415:
        if z > .0545 or abs(z - .0475) < .0011: return 1
        if z > .049 and abs(z - (.0495 + .0035 * abs(math.cos(4 * math.atan2(y, x))))) < .0006: return 3
        return 0
    r, a = math.hypot(x, y), math.atan2(y, x)
    s = a * .095
    if z > .029:
        if r < .0105: return 3
        inner, outer = petal(a, .0125, .0085), petal(a + PI / 8, .018, .0095)
        if abs(r - inner) < .0008 or (r > inner and abs(r - outer) < .0008): return 3
        if r < inner: return 2
        if r < outer: return 2 if r > outer - .0028 else 0
        if abs(r - .031) < .0008 or abs(r - .0352) < .0006: return 1
        if r < .0352: return 3 if length(abs(wrap(a, TAU / 40)) * r, r - .0331) < .0009 else 0
        c = PI / 4 + PI / 2 * math.floor((a - PI / 4) / (PI / 2) + .5)
        d = a - c
        lobe = .036 + .021 * max(0., math.cos(2.2 * d)) ** 1.6 + .0022 * math.cos(10 * d)
        if r < lobe + .0008:
            if abs(r - lobe) < .0008: return 3
            spray = length(x - math.cos(c) * .047, y - math.sin(c) * .047)
            if spray < .0048: return 3 if abs(spray - .0042) < .0006 else (0 if spray < .0013 else 1)
            if abs(r - (lobe - .0032)) < .0006 and r > .0375: return 1
            return 2
        e = PI / 2 * math.floor(a / (PI / 2) + .5)
        qx, qy = x - math.cos(e) * .055, y - math.sin(e) * .055
        m = min(length(qx - .0024, qy), length(qx + .0024, qy), length(qx, qy - .0024), length(qx, qy + .0024))
        if abs(m - .0018) < .0006: return 1
        return 2 if m < .0018 else 0
    if any(abs(z - h) < .0005 for h in (.029, .0234, .0128, .0048)): return 1
    if z > .0239:
        u = wrap(s, .013)
        lobes = min(length(u, z - .027) - .0024, length(abs(u) - .0026, z - .0262) - .0019)
        point = abs(u) - (z - .0241) * .75 if z < .0262 else 1.
        shape = min(lobes, point)
        if abs(shape) < .0006: return 3
        return 2 if shape < 0 else 0
    if z > .0133:
        wave = .0181 + .0026 * math.sin(s * TAU / .04)
        n = math.floor((s - .01) / .02 + .5)
        up = 1. if gmod(n, 2.) < .5 else -1.
        bx, by = wrap(s - .01, .02), z - (.0181 + up * .0026)
        br = length(bx, by)
        petals = .0036 + .0009 * abs(math.cos(2.5 * math.atan2(by, bx)))
        if br < petals + .0007: return 3 if abs(br - petals) < .0007 or br < .0012 else (1 if br < .0022 else 2)
        if abs(z - wave) < .0006: return 1
        k = math.floor(s / .02 + .5)
        side = 1. if gmod(k, 2.) < .5 else -1.
        tilt = .39 * side
        lx, ly = wrap(s, .02), z - .0181 - side * .0024
        lx, ly = math.cos(tilt) * lx + math.sin(tilt) * ly, -math.sin(tilt) * lx + math.cos(tilt) * ly
        leaf = length(lx / .0042, ly / .0014)
        if abs(leaf - 1) < .16: return 3
        return 2 if leaf < 1 else 0
    if z > .0053:
        u = wrap(s, .016)
        if abs(u) > .0075: return 0
        top = .0122 - .0062 * abs(u / .0075) ** 1.3
        if abs(z - top) < .0007 or (abs(abs(u) - .0072) < .0005 and z < top): return 3
        inside = .0104 - .005 * abs(u / .0052) ** 1.3
        if abs(u) < .0052 and abs(z - inside) < .0005: return 1
        return 2 if abs(u) < .0052 and z < inside else 0
    if z < .0016: return 1
    return 1 if abs(z - (.0031 + .0008 * math.sin(s * TAU / .008))) < .00045 else 0

def remesh(mesh, edge=EDGE):
    """Isotropic remeshing: near-equilateral triangles, no slivers, no T-junctions, within 0.03 mm of the surface."""
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(np.asarray(mesh.vertices, dtype=np.float64), np.asarray(mesh.faces, dtype=np.int32)))
    ms.meshing_isotropic_explicit_remeshing(iterations=8, targetlen=pymeshlab.PureValue(edge), featuredeg=35,
                                            checksurfdist=True, maxsurfdist=pymeshlab.PureValue(.00003))
    m = ms.current_mesh()
    return trimesh.Trimesh(m.vertex_matrix(), m.face_matrix(), process=False)

SAMPLES = [(1 / 3, 1 / 3, 1 / 3), (2 / 3, 1 / 6, 1 / 6), (1 / 6, 2 / 3, 1 / 6), (1 / 6, 1 / 6, 2 / 3), (.5, .5, 0), (0, .5, .5), (.5, 0, .5)]
def painted(mesh):
    """Each triangle takes the majority colour of seven samples; ties go to the centroid."""
    slots = []
    for a, b, c in np.asarray(mesh.vertices)[mesh.faces]:
        votes = [paint(*(u * a + v * b + w * c)) for u, v, w in SAMPLES]
        best = Counter(votes).most_common()
        slots.append(votes[0] if len(best) > 1 and best[0][1] == best[1][1] else best[0][0])
    return slots

# Shell body frame (metres), as in src/app/jumper/qinghua.ts.
shell = remesh(trimesh.load_mesh(root / 'robots/jumper/meshes/visual/upper_shell_link.stl', process=True))
parts = [(shell, painted(shell))]

KNOB = [(0, .0395), (.0105, .0395), (.0105, .0425), (.0068, .0435), (.0062, .0445), (.0085, .0465), (.0092, .049), (.0078, .0525), (.0048, .0555), (.0018, .0575), (0, .058)]
knob = remesh(trimesh.creation.revolve(np.array(KNOB), sections=96), .0006)
parts.append((knob, painted(knob)))

# Eyes: pale-cobalt discs with a white glint on the display, from its group transform (as marea_shell.py).
# The browser draws an animated pixel face there instead; a .skin cannot animate.
display_in_shell = np.array([0.0802718281911144, 1.01590834547417e-05, 0.0495237801316613]) - np.array([-0.00731370227756162, 0, 0.031499999999999])
group_pos = np.array([-0.001748549, 0.000016063, -0.000652644])
q = np.array([0.674767937, -0.211454873, 0.211535150, 0.674705823])
group_rot = Rotation.from_quat(q / np.linalg.norm(q)).as_matrix()  # scipy: x, y, z, w
def disc(radius, at, slot):
    d = trimesh.creation.cylinder(radius=radius, height=0.0008, sections=48)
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
edges = check.edges_unique_length
print(json.dumps({'faces': len(codes), 'edge_mm_p5_p50_p95': np.percentile(edges, [5, 50, 95]).round(2).tolist(),
                  'extent_mm': check.extents.round(1).tolist(), 'slots': {c: codes.count(c) for c in code}, 'palette': PALETTE}))
