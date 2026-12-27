"""Clusters of leaves, modelled one by one and drawn flat, as the mask and brushwork of the trees. blender -b --factory-startup -P sprays.py -- cell
Red: how light each leaf is. Green: petals. Blue: how far up the spray. The colours are chosen in the page (light.ts)."""
import bpy, sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUT
cell = int(sys.argv[-1]); rng = np.random.default_rng(40 + cell)
V, F, C = [], [], []
def leaf(p, a, length, width, tone, petal=0., n=8, y=0., point=.8, bend=0., lobes=0):
    """In the plane of the picture (x, z), growing from p at the angle a."""
    b = len(V)
    for i in range(n + 1):
        t = i / n; w = width * .5 * (math.sin(math.pi * t ** point) ** .85 if 0 < t < 1 else .02)
        if lobes: w *= 1 + .3 * math.cos(t * math.pi * 2 * lobes)
        q = a + bend * t; d = np.array([math.sin(q), math.cos(q)]); s = np.array([d[1], -d[0]]); c = np.array(p) + d * length * t
        for k in (-1, 0, 1): V.append((c[0] + s[0] * w * k, y, c[1] + s[1] * w * k)); C.append((np.clip(tone * (.9 + .16 * t) + (.10 if k < 0 else 0), 0, 1), petal, np.clip((c[1] + 1) / 2, 0, 1)))
    for i in range(n):
        for k in (0, 1): q = b + i * 3 + k; F.append((q, q + 1, q + 4, q + 3))
def heap(count, reach, length, width, flat=1., petals=0, **o):
    """A round bunch: the leaves at the back are darker, those of the rim point outwards."""
    for i in range(count):
        t = i / count; a = rng.random() * 6.283; r = reach * (1 - .97 * t) * math.sqrt(rng.uniform(.15, 1)); p = (math.sin(a) * r, math.cos(a) * r * flat)
        leaf(p, a + rng.normal(0, .5), length * rng.uniform(.75, 1.2), width * rng.uniform(.8, 1.15), .42 + .5 * t + rng.normal(0, .05), y=-t, bend=rng.normal(0, .3), **o)
    for i in range(petals):
        a = rng.random() * 6.283; r = reach * .95 * math.sqrt(rng.random()); q = rng.random(); x, z = math.sin(a) * r, math.cos(a) * r; s = rng.uniform(.11, .17); tone = rng.uniform(.65, 1)
        for k in range(5): leaf((x, z), q + k * 1.2566, s, s * .95, tone, 1., 5, -1.2 - i * .002, .7)
        leaf((x, z - .02), 0, .05, .05, .2, 1., 3, -1.9)
def plume(count, length, width, spread):
    """Bamboo: narrow leaves in fans along a twig."""
    for i in range(count):
        t = i / count; z = -1 + 1.45 * t; s = 1 if i % 2 else -1; x = .06 * math.sin(t * 5)
        for k in range(3): leaf((x, z), s * spread * (.35 + .5 * k) * (1.1 - .75 * t) + rng.normal(0, .12), length * rng.uniform(.75, 1.15) * (1 - .25 * t), width, .5 + .4 * rng.random(), y=-rng.random(), point=.62, bend=s * rng.uniform(.1, .55))
if cell == 0: plume(15, .74, .115, 1.05)
if cell == 1: plume(13, .82, .125, 1.25)
if cell == 2: heap(120, .74, .34, .19)
if cell == 3: heap(90, .70, .40, .24, .9)
if cell == 4: heap(110, .72, .34, .22, lobes=1)
if cell == 5:
    for i in range(46):
        x = rng.normal(0, .36); leaf((x, -1), x * .75 + rng.normal(0, .2), rng.uniform(.9, 1.85), rng.uniform(.07, .11), .45 + .5 * rng.random(), y=-rng.random(), point=.45, bend=rng.normal(0, .5))
if cell == 6: heap(70, .68, .46, .26, .95)
if cell == 7: heap(60, .70, .36, .22, petals=26)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
me = bpy.data.meshes.new('m'); me.from_pydata([tuple(map(float, v)) for v in V], [], F); at = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
at.data.foreach_set('color', np.c_[np.array(C), np.ones(len(C))].astype('f4').ravel()); ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'c'; e = nt.nodes.new('ShaderNodeEmission')
nt.links.new(a.outputs['Color'], e.inputs['Color']); nt.links.new(e.outputs[0], o.inputs[0]); me.materials.append(m)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.24; co = bpy.data.objects.new('c', cam); co.location = (0, -6, .12 if cell in (0, 1, 5) else 0); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 1024; sc.view_settings.view_transform = 'Raw'; sc.display_settings.display_device = 'sRGB'; sc.render.image_settings.color_mode = 'RGBA'
sc.render.filepath = f'{OUT}/tex/cell{cell}.png'; bpy.ops.render.render(write_still=True)
