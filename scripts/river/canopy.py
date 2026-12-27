"""A square of forest seen from above, for the slopes far away: the same trees, repeated on every side."""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SIDE = 100; rng = np.random.default_rng(3); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
im = [bpy.data.images.load(f'{OUT}/tex/atlas.png')]
def material(tint):
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); L = t.links.new; o = t.nodes.new('ShaderNodeOutputMaterial'); d = t.nodes.new('ShaderNodeBsdfDiffuse'); x = t.nodes.new('ShaderNodeTexImage'); x.image = im[0]; tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .4
    k = t.nodes.new('ShaderNodeVectorMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = tint; L(x.outputs[0], k.inputs[0]); L(k.outputs[0], d.inputs[0]); L(x.outputs[1], g.inputs[0]); L(g.outputs[0], mx.inputs[0]); L(tr.outputs[0], mx.inputs[1]); L(d.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0]); return m
mats = [material(c) for c in ((2.2, 2.1, 2.), (2.7, 2.4, 1.9), (1.8, 1.9, 1.9), (2.3, 2.2, 1.9))]; kinds = []
for n in ('broad_1', 'dry_1', 'bamboo_1', 'shrub_1'):
    z = np.load(f'{OUT}/mesh/{n}.npz'); keep = [t for t in z['index'].reshape(-1, 3).tolist() if z['data'][t[0], 3] == 0]
    for m in mats[:3] if n == 'broad_1' else mats[3:] if n == 'dry_1' else mats[1:2]:
        me = bpy.data.meshes.new(n); me.from_pydata(z['pos'].tolist(), [], keep); uv = me.uv_layers.new(); idx = np.zeros(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', idx); q = z['uv'][idx].copy(); q[:, 1] = 1 - q[:, 1]; uv.data.foreach_set('uv', q.ravel()); me.materials.append(m); kinds.append(me)
pts = []
while len(pts) < 330:
    p = rng.uniform(-SIDE / 2, SIDE / 2, 2)
    if all(np.hypot(*((p - q + SIDE / 2) % SIDE - SIDE / 2)) > 3.6 for q, *_ in pts): pts.append((p, rng.choice(len(kinds), p=[.27, .26, .25, .06, .1, .06]), rng.uniform(.6, 1.15), rng.random() * 6.28))
for p, k, s, a in pts:
    for ox in (-SIDE, 0, SIDE):
        for oy in (-SIDE, 0, SIDE):
            if abs(p[0] + ox) < 57 and abs(p[1] + oy) < 57: o = bpy.data.objects.new('t', kinds[k]); o.location = (p[0] + ox, p[1] + oy, 0); o.scale = (s * (4 if k == 5 else 1),) * 3; o.rotation_euler = (0, 0, a); sc.collection.objects.link(o)
bpy.ops.mesh.primitive_plane_add(size=130); g = material((1, 1, 1)); g.node_tree.nodes.clear(); d = g.node_tree.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (.05, .06, .025, 1); o = g.node_tree.nodes.new('ShaderNodeOutputMaterial'); g.node_tree.links.new(d.outputs[0], o.inputs[0]); bpy.context.object.data.materials.append(g)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = SIDE; co = bpy.data.objects.new('c', c); co.location = (0, 0, 60); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = 14; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 3; sc.cycles.transparent_max_bounces = 24; sc.render.resolution_x = sc.render.resolution_y = 1024; sc.view_settings.view_transform = 'Standard'
sc.render.filepath = f'{OUT}/tex/canopy.png'; bpy.ops.render.render(write_still=True)
