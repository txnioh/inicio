"""Leaves modelled one by one and rendered in Cycles, as sprays for the trees. blender -b --factory-startup -P sprays.py -- cell"""
import bpy, sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUT
cell = int(sys.argv[-1]); rng = np.random.default_rng(40 + cell)
V, F, C = [], [], []
def leaf(p, way, up, length, width, color, fold=.25, droop=.35, n=5, lobes=0):
    way = way / np.linalg.norm(way); side = np.cross(way, up); side /= np.linalg.norm(side) + 1e-9; up = np.cross(side, way)
    b = len(V)
    for i in range(n + 1):
        t = i / n; w = width * (math.sin(math.pi * min(1, t ** .8)) ** .8 if 0 < t < 1 else .02) * .5
        if lobes: w *= 1 + .18 * math.sin(t * 14)
        c = p + way * length * t - np.array([0, 0, 1]) * droop * length * t * t
        for s, l in ((-1, fold), (0, 0), (1, fold)): V.append(c + side * s * w + up * abs(s) * l * w); C.append(color * (1.12 if s == 0 else 1))
    for i in range(n):
        a = b + i * 3
        for k in (0, 1): F.append((a + k, a + k + 1, a + k + 4, a + k + 3))
def stick(a, b, r0, r1, color):
    a = np.array(a, float); b = np.array(b, float); w = b - a; w /= np.linalg.norm(w) + 1e-9
    s = np.cross(w, [0.1, 1, .2]); s /= np.linalg.norm(s); u = np.cross(s, w); k0 = len(V)
    for p, r in ((a, r0), (b, r1)):
        for k in range(5): V.append(p + (s * math.cos(k * 1.2566) + u * math.sin(k * 1.2566)) * r); C.append(np.array(color))
    for k in range(5): F.append((k0 + k, k0 + (k + 1) % 5, k0 + 5 + (k + 1) % 5, k0 + 5 + k))
def col(*rgb): return (np.array(rgb) / 255) ** 2.2
def rnd(s=1): return rng.normal(0, s, 3)
def vary(c, a=.16): return np.clip(c * (1 + rng.normal(0, a)) * (1 + rng.normal(0, a * .35, 3)), 0, 1)
up = np.array([0, 0, 1.])
# The picture is the x-z plane, 2 wide, seen from -y; the spray grows from the bottom centre.
def twigs(greens, L, W, nb, nl, wood, spread=1., droop=.3, dead=0., lobes=0, fold=.25, thick=.012, thin=1.):
    main = [np.array([0, 0, -.98])]; way = np.array([rng.normal(0, .12), 0, 1.])
    for i in range(9): way = way + rnd(.11) * [1, 1, .3]; way /= np.linalg.norm(way); main.append(main[-1] + way * .19)
    for i in range(9): stick(main[i], main[i + 1], thick * (1 - i / 10), thick * (1 - (i + 1) / 10), wood)
    for b in range(nb):
        t = .05 + .95 * (b + rng.random()) / nb; k = min(8, int(t * 9)); p = main[k] + (main[k + 1] - main[k]) * (t * 9 - k)
        s = 1 if b % 2 else -1; w = np.array([s * spread * (1 - .55 * t) * rng.uniform(.6, 1.1), rng.normal(0, .5), rng.uniform(.25, .85)]); w /= np.linalg.norm(w)
        ln = rng.uniform(.45, .8) * (1.05 - .55 * abs(t - .4)); q = p
        for i in range(6):
            n = q + w * ln / 6; stick(q, n, thick * .5, thick * .35, wood)
            for j in range(nl):
                if rng.random() > thin: continue
                at = q + (n - q) * rng.random(); lw = w * .8 + rnd(.55) + [0, -.15, -droop * .6]
                g = greens[rng.integers(len(greens))]
                if rng.random() < dead: g = col(118, 84, 46)
                leaf(at, lw, up + rnd(.5) + [0, -.8, 0], L * rng.uniform(.65, 1.2), W * rng.uniform(.7, 1.15), vary(g), fold, droop, lobes=lobes)
            q = n; w = w + rnd(.12) + [0, 0, -.04]; w /= np.linalg.norm(w)
wood = col(92, 80, 62)
if cell == 0: twigs([col(98, 122, 52), col(80, 108, 44), col(122, 138, 66)], .24, .030, 26, 6, col(126, 132, 72), .95, .55, .006, fold=.15, thick=.007)
if cell == 1: twigs([col(88, 112, 48), col(108, 128, 58), col(66, 94, 40)], .22, .028, 30, 7, col(120, 126, 70), .8, .75, .008, fold=.15, thick=.007)
if cell == 2: twigs([col(62, 88, 40), col(78, 102, 48), col(50, 74, 36)], .17, .075, 22, 6, wood, 1., .25, .01)
if cell == 3: twigs([col(72, 92, 46), col(56, 80, 38), col(94, 112, 54)], .14, .07, 26, 7, wood, 1.05, .3, .03)
if cell == 4: twigs([col(118, 96, 62), col(108, 98, 58), col(98, 80, 58), col(94, 100, 56)], .15, .06, 20, 4, col(104, 88, 74), 1., .3, .1, thin=.6)
if cell == 5:
    for i in range(300):
        x = rng.normal(0, .3); g = [col(112, 122, 62), col(92, 110, 52), col(142, 134, 84)][rng.integers(3)]
        leaf(np.array([x, rng.normal(0, .2), -1.]), np.array([x * .9 + rng.normal(0, .28), rng.normal(0, .3), 1.]), np.array([rng.normal(), -1, .2]), rng.uniform(.7, 1.75), .03, vary(g), .2, .35, 7)
if cell == 6: twigs([col(84, 104, 48), col(104, 118, 52), col(66, 86, 42), col(128, 128, 62)], .2, .11, 18, 5, wood, 1.1, .3, .07, lobes=1)
if cell == 7:
    twigs([col(70, 96, 44), col(84, 108, 50)], .13, .07, 20, 3, wood, 1.1, .3)
    twigs([col(190, 60, 128), col(206, 84, 150), col(168, 44, 110)], .1, .085, 20, 4, wood, 1.1, .1)
if cell == 8:  # a square of meadow seen from above, repeated on all sides
    pts = rng.uniform(-1, 1, (9000, 2))
    for x, z in pts:
        g = [col(122, 134, 70), col(104, 122, 60), col(156, 146, 98), col(138, 120, 84)][rng.choice(4, p=[.35, .3, .2, .15])]; ln = rng.uniform(.08, .26); g = vary(g); a = rng.random() * 6.28; tl = rng.uniform(1.2, 5); w = rng.uniform(.03, .062)
        for ox in (-2, 0, 2):
            for oz in (-2, 0, 2):
                if abs(x + ox) < 1.25 and abs(z + oz) < 1.25: leaf(np.array([x + ox, .1, z + oz]), np.array([math.cos(a) * tl, -1., math.sin(a) * tl]), np.array([math.cos(a + 1.5), 0, math.sin(a + 1.5)]), ln, w, g, .2, 0, 3)
    b = len(V); V += [np.array(p) for p in ((-2, .1, -2), (2, .1, -2), (2, .1, 2), (-2, .1, 2))]; C += [col(96, 88, 60)] * 4; F.append((b, b + 1, b + 2, b + 3))

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in V], [], F); at = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
at.data.foreach_set('color', np.c_[np.array(C), np.ones(len(C))].astype('f4').ravel()); ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
o = nt.nodes.new('ShaderNodeOutputMaterial'); a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'c'
d = nt.nodes.new('ShaderNodeBsdfDiffuse'); t = nt.nodes.new('ShaderNodeBsdfTranslucent'); mx = nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .35
for s in (d, t): nt.links.new(a.outputs['Color'], s.inputs['Color'])
nt.links.new(d.outputs[0], mx.inputs[1]); nt.links.new(t.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs[0]); me.materials.append(m)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2 if cell == 8 else 2.24; co = bpy.data.objects.new('c', cam); co.location = (0, -6, 0 if cell == 8 else .12); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.render.film_transparent = cell != 8
sc.render.resolution_x = sc.render.resolution_y = 1024; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'
sc.render.filepath = f'{OUT}/tex/cell{cell}.png'; bpy.ops.render.render(write_still=True)
