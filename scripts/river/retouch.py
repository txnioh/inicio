"""The walk of the woman in the long coat, to be gone over by hand in Blender, and the way back to the page.
make <walker.json> <out.blend>    builds her with controls, the recorded walk locked underneath and an empty layer over it
read <touch.json>                 (with the .blend open) writes only what the layer changes, for people.ts"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Matrix, Quaternion, Vector
OUT, N = 'out/river/v2', 32
C = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))  # from Blender (z up, she looks along y) to the page (y up, along -z)
NAMES = dict(uarm='brazo', farm='antebrazo', hand='mano', clav='hombro', thigh='muslo', shin='pierna', foot='pie_hueso', toe='punta')
SIDES = 'LR'; MINE, BASE = 'Mi toque', 'Andar grabado'
CONTROLS = ['cadera', 'pecho', 'cabeza'] + [f'{n}.{s}' for s in SIDES for n in ('hombro', 'brazo', 'antebrazo', 'mano', 'pie')]
def called(b): return next((f'{v}.{b[-1]}' for k, v in NAMES.items() if b[:-1] == k), b)

def make(source, target):
    if os.path.exists(target): raise SystemExit(f'{target} ya existe y puede tener retoques: no lo toco.')
    bpy.ops.wm.read_factory_settings(use_empty=False)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    walk = json.load(open(source)); bones = walk['bones']; J = {k: Vector(v) for k, v in json.load(open(OUT + '/people.json'))['rest']['w'].items()}; frames = walk['frames']; at = {b: i for i, b in enumerate(bones)}
    sc = bpy.context.scene; sc.name = 'Andar'; fps = N / walk['cycle']; sc.render.fps = round(fps); sc.render.fps_base = round(fps) / fps; sc.frame_start, sc.frame_end = 1, N; sc['cycle'] = walk['cycle']; sc['stride'] = walk['stride']; sc['planted'] = walk['planted']; sc['front'] = walk['front']
    arm = bpy.data.armatures.new('Esqueleto'); rig = bpy.data.objects.new('Mujer del abrigo', arm); sc.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; rig.show_in_front = True
    # --- Bones
    bpy.ops.object.mode_set(mode='EDIT'); eb = arm.edit_bones; up = Vector((0, 0, 1))
    home = lambda b: J.get(b)
    for p, k in ((p, k) for k in SIDES for p in ('uarmT', 'hsh')): J[p + k] = J['uarm' + k]
    for k in SIDES: J['farmT' + k] = J['hel' + k] = J['farm' + k]; J['hhp' + k] = J['thigh' + k]; J['hkn' + k] = J['shin' + k]
    def end(b):
        if b in ('pelvis', 'spine', 'chest', 'neck', 'head'): return J[b] + up * dict(pelvis=.10, spine=.09, chest=.20, neck=.06, head=.2)[b]
        s = b[-1]; nx = dict(clav='uarm', uarm='farm', farm='hand', hand='tip', thigh='shin', shin='foot', uarmT='farm', hsh='farm', farmT='hand', hel='hand', hhp='shin', hkn='foot').get(b[:-1])
        if nx: return J[nx + s]
        if b[:-1] == 'foot': return J[b] + Vector((0, .11, 0))
        if b[:-1] == 'toe': return J[b] + Vector((0, .05, 0))
        if b[:4] == 'lock': return J['lockEnd' + s]
        if b[:2] == 'sk' or b[:4] == 'hair': return J[b[:-1] + chr(ord(s) + 1)]
        j = b[-2]; return J[b[:-2] + chr(ord(j) + 1) + s]
    def new(name, a, z, face, parent=None):
        e = eb.new(name); e.head = a; e.tail = z if (z - a).length > .004 else a + up * .03; e.align_roll(Vector(face)); e.parent = parent and eb[parent]; return e
    ahead = (0, 1, 0)
    def face(b): return (0, 0, 1) if b[:-1] in ('foot', 'toe') else ahead if b in ('pelvis', 'spine', 'chest', 'neck', 'head') or b[:4] not in ('foot',) else ahead
    new('cadera', J['pelvis'], end('pelvis'), ahead); new('pecho', J['chest'], end('chest'), ahead, 'cadera'); new('cabeza', J['head'], end('head'), ahead, 'pecho')
    for s in SIDES: new(f'pie.{s}', J['foot' + s], end('foot' + s), (0, 0, 1)); new(f'rodilla.{s}', J['shin' + s] + Vector((0, .5, 0)), J['shin' + s] + Vector((0, .5, .08)), ahead)
    parent = dict(pelvis='cadera', spine='pelvis', chest='spine', neck='chest', head='neck')
    for s in SIDES:
        parent.update({'clav' + s: 'chest', 'uarm' + s: 'clav' + s, 'uarmT' + s: 'clav' + s, 'hsh' + s: 'clav' + s, 'farm' + s: 'uarm' + s, 'hel' + s: 'uarm' + s, 'farmT' + s: 'farm' + s, 'hand' + s: 'farm' + s, 'thigh' + s: 'pelvis', 'hhp' + s: 'pelvis', 'shin' + s: 'thigh' + s, 'hkn' + s: 'thigh' + s, 'foot' + s: 'shin' + s, 'toe' + s: 'foot' + s, 'lock' + s: 'head'})
        for f in ('th', 'f0', 'f1', 'f2', 'f3'): parent[f + 'a' + s] = 'hand' + s; parent[f + 'b' + s] = f + 'a' + s
    for b in bones:
        if b[:2] == 'sk' or b[:4] == 'hair': parent[b] = ('pelvis' if b[0] == 's' else 'head') if b[-1] == 'a' else b[:-1] + chr(ord(b[-1]) - 1)
    left = list(bones)
    while left:
        b = left.pop(0)
        if parent[b] != 'cadera' and called(parent[b]) not in eb: left.append(b); continue
        new(called(b), J[b], end(b), face(b), called(parent[b]))
    for e in eb: e.use_deform = e.name not in ('cadera', 'pecho', 'cabeza') and e.name[:4] != 'pie.' and e.name[:7] != 'rodilla'
    bpy.ops.object.mode_set(mode='OBJECT'); pb = rig.pose.bones
    shown = arm.collections.new('Controles'); inner = arm.collections.new('Interno (no tocar)'); inner.is_visible = False
    for b in arm.bones: (shown if b.name in CONTROLS or b.name[:7] == 'rodilla' else inner).assign(b)
    # --- What follows by itself
    def tie(bone, kind, target, **more):
        c = pb[bone].constraints.new(kind); c.target = rig; c.subtarget = target
        for k, v in more.items(): setattr(c, k, v)
        return c
    tie('spine', 'COPY_ROTATION', 'pecho', influence=.5); tie('chest', 'COPY_ROTATION', 'pecho'); tie('neck', 'COPY_ROTATION', 'cabeza', influence=.5); tie('head', 'COPY_ROTATION', 'cabeza')
    for s in SIDES:
        tie('uarmT' + s, 'DAMPED_TRACK', 'antebrazo.' + s, track_axis='TRACK_Y'); tie('hsh' + s, 'COPY_ROTATION', 'uarmT' + s, influence=.5); tie('hel' + s, 'COPY_ROTATION', 'antebrazo.' + s, influence=.5); tie('hhp' + s, 'COPY_ROTATION', 'muslo.' + s, influence=.5); tie('hkn' + s, 'COPY_ROTATION', 'pierna.' + s, influence=.5)
        tie('pie_hueso.' + s, 'COPY_ROTATION', 'pie.' + s); tie('pierna.' + s, 'IK', 'pie.' + s, chain_count=2, pole_target=rig, pole_subtarget='rodilla.' + s, use_stretch=False)
    # --- The recording, bone by bone
    rest = {b.name: b.matrix_local.copy() for b in arm.bones}; par = {b.name: b.parent and b.parent.name for b in arm.bones}
    follow = {'spine', 'chest', 'neck', 'head', 'pelvis'} | {n + s for s in SIDES for n in ('uarmT', 'hsh', 'hel', 'hhp', 'hkn')} | {f'{n}.{s}' for s in SIDES for n in ('muslo', 'pierna', 'pie_hueso')}
    alias = dict(cadera='pelvis', pecho='chest', cabeza='head', **{f'pie.{s}': 'foot' + s for s in SIDES}); back = {called(b): b for b in bones}
    def pose(frame, n):
        b = alias.get(n) or back[n]; q = Quaternion((lambda v: (v[3], *v[:3]))(frame['turn'][at[b]])).to_matrix(); m = C.transposed() @ q @ C; return Matrix.Translation(C.transposed() @ Vector(frame['at'][at[b]])) @ (m @ rest[n].to_3x3()).to_4x4()
    base = bpy.data.actions.new(BASE); rig.animation_data_create(); rig.animation_data.action = base; off = 0.
    curves = {}
    def key(n, path, values):
        for i in range(len(values[0])):
            c = base.fcurve_ensure_for_datablock(rig, f'pose.bones["{n}"].{path}', index=i, group_name=n); c.keyframe_points.add(N + 1); c.keyframe_points.foreach_set('co', np.c_[np.arange(1, N + 2), [v[i] for v in values] + [values[0][i]]].ravel()); c.update()
    for p in pb: p.rotation_mode = 'XYZ' if p.name in CONTROLS else 'QUATERNION'
    for n in rest:
        if n in follow or n[:7] == 'rodilla': continue
        local = []
        for f in frames:
            M = pose(f, n); q = par[n]; L = rest[n].inverted() if q is None else (pose(f, q) @ rest[q].inverted() @ rest[n]).inverted(); B = L @ M; local.append(B)
            if q and n in CONTROLS: off = max(off, B.to_translation().length)
        if n in ('cadera', 'pie.L', 'pie.R'): key(n, 'location', [b.to_translation() for b in local])
        if n in CONTROLS:
            e = []; [e.append(b.to_euler('XYZ', e[-1]) if e else b.to_euler('XYZ')) for b in local]; key(n, 'rotation_euler', e)
        else:
            q = []; [q.append(b.to_quaternion()) for b in local]; [q[i].negate() for i in range(1, N) if q[i].dot(q[i - 1]) < 0]; key(n, 'rotation_quaternion', q)
    print('joints that move from their place, mm', round(off * 1000, 2))
    # The knee's guide stays ahead of the leg. Its angle is found by trying.
    dg = bpy.context.evaluated_depsgraph_get()
    def miss():
        t = 0
        for i in (0, 8, 20): sc.frame_set(1 + i); t += sum((pb[f'pierna.{s}'].head - pose(frames[i], f'pierna.{s}').to_translation()).length for s in SIDES)
        return t
    for s in SIDES:
        c = pb['pierna.' + s].constraints['IK']; score = {}
        for a in range(-180, 180, 15): c.pole_angle = np.radians(a); score[a] = miss()
        a0 = min(score, key=score.get)
        for a in range(a0 - 14, a0 + 15, 2): c.pole_angle = np.radians(a); score[a] = miss()
        c.pole_angle = np.radians(min(score, key=score.get))
    print('knees, mm from the page, middle of six', round(miss() / 6 * 1000, 1))
    # --- Two layers: the recording below, locked; an empty one above
    ad = rig.animation_data; slot = ad.action_slot; ad.action = None; tr = ad.nla_tracks.new(); tr.name = BASE; st = tr.strips.new(BASE, 1, base); st.action_slot = slot; st.extrapolation = 'HOLD'; tr.lock = True
    mine = bpy.data.actions.new(MINE); mine.use_fake_user = True; ad.action = mine; ad.action_blend_type = 'COMBINE'; ad.action_extrapolation = 'HOLD'; mine.use_frame_range = True; mine.frame_start, mine.frame_end = 1, N + 1; mine.use_cyclic = True
    for n in CONTROLS:
        for path, size in (('location', 3), ('rotation_euler', 3)):
            if path == 'location' and n not in ('cadera', 'pie.L', 'pie.R'): continue
            for i in range(size):
                c = mine.fcurve_ensure_for_datablock(rig, f'pose.bones["{n}"].{path}', index=i, group_name=n)
                for f in (1, 5, 9, 13, 17, 21, 25, 29, 33): k = c.keyframe_points.insert(f, 0.); k.interpolation = 'BEZIER'; k.handle_left_type = k.handle_right_type = 'AUTO_CLAMPED'
                c.modifiers.new('CYCLES'); c.update()
    # --- Handles one can take hold of
    def ring(name, axis, r, sides=28, flat=1.):
        a = np.linspace(0, 2 * np.pi, sides, endpoint=False); v = {'y': np.c_[np.cos(a), 0 * a, np.sin(a) * flat], 'z': np.c_[np.cos(a) * flat, np.sin(a), 0 * a], 'x': np.c_[0 * a, np.cos(a), np.sin(a)]}[axis] * r; me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [(i, (i + 1) % sides) for i in range(sides)], []); o = bpy.data.objects.new(name, me); widgets.objects.link(o); return o
    widgets = bpy.data.collections.new('Formas'); sc.collection.children.link(widgets); hoop, sole = ring('aro', 'y', 1), ring('planta', 'z', 1, flat=.5)
    for n in CONTROLS + ['rodilla.L', 'rodilla.R']:
        p = pb[n]; root = n.split('.')[0]; p.custom_shape = sole if root == 'pie' else hoop; p.use_custom_shape_bone_size = False; r = dict(cadera=.24, pecho=.21, cabeza=.17, hombro=.07, brazo=.085, antebrazo=.075, mano=.075, pie=.15, rodilla=.03)[root]; p.custom_shape_scale_xyz = (r, r, r); p.custom_shape_wire_width = 2.5
        if root == 'pie': p.custom_shape_translation = (0, .05, -.06)
        if root in ('brazo', 'antebrazo'): p.custom_shape_translation = (0, .11, 0)
        if root == 'cabeza': p.custom_shape_translation = (0, .10, 0)
        p.color.palette = 'THEME09' if root in ('cadera', 'pecho', 'cabeza') else 'THEME04' if n.endswith('.L') else 'THEME01'; p.lock_scale = (True,) * 3
        if root not in ('cadera', 'pie', 'rodilla'): p.lock_location = (True,) * 3
        if root == 'rodilla': p.lock_location = p.lock_rotation = (True,) * 3; arm.collections['Controles'].unassign(arm.bones[n]); inner.assign(arm.bones[n])
    widgets.hide_viewport = widgets.hide_render = True
    # --- Her body
    img = bpy.data.images.load(os.path.abspath(OUT + '/tex/people.png')); img.pack(); tone = walk['colors']; own = [tone.get('skin', '#f4c8b0'), tone['hair'], tone['top'], tone['inner'], tone['legs'], tone['shoes'], tone['trim'], tone.get('extra', tone['top']), '#23242b', '#ffffff', '#7d5a6a']
    def linear(h): c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    own = np.array([linear(h) for h in own]); grey = own @ [.3, .6, .1]; own[2:9] = (grey[2:9, None] * .16 + own[2:9] * .84) * .86
    mat = bpy.data.materials.new('Dibujo'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); add = lambda t, **k: (lambda n: [setattr(n, a, b) for a, b in k.items()] and n or n)(nt.nodes.new(t)); link = nt.links.new
    tex, col, mul, dif, rgb, ramp, lit, emi, clear, mixs, res = add('ShaderNodeTexImage', image=img), add('ShaderNodeVertexColor', layer_name='tinte'), add('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'), add('ShaderNodeBsdfDiffuse'), add('ShaderNodeShaderToRGB'), add('ShaderNodeValToRGB'), add('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'), add('ShaderNodeEmission'), add('ShaderNodeBsdfTransparent'), add('ShaderNodeMixShader'), add('ShaderNodeOutputMaterial')
    mul.inputs[0].default_value = lit.inputs[0].default_value = 1; ramp.color_ramp.interpolation = 'CONSTANT'; ramp.color_ramp.elements[0].color = (.60, .58, .68, 1); ramp.color_ramp.elements[1].position = .12; ramp.color_ramp.elements[1].color = (1, .98, .95, 1)
    link(tex.outputs[0], mul.inputs[6]); link(col.outputs[0], mul.inputs[7]); link(dif.outputs[0], rgb.inputs[0]); link(rgb.outputs[0], ramp.inputs[0]); link(mul.outputs[2], lit.inputs[6]); link(ramp.outputs[0], lit.inputs[7]); link(lit.outputs[2], emi.inputs[0]); link(tex.outputs[1], mixs.inputs[0]); link(clear.outputs[0], mixs.inputs[1]); link(emi.outputs[0], mixs.inputs[2]); link(mixs.outputs[0], res.inputs[0])
    for part in ('wCoat', 'wLongHead', 'wLong'):
        z = np.load(f'{OUT}/mesh/{part}_0.npz'); kind = np.round(z['data'][:, 3] / 25).astype(int); slot = np.round(z['data'][:, 0] / 20).astype(int); P = z['pos'] + z['nor'] * np.where((kind > 2) & (kind < 9), .0006 * (kind - 1), 0)[:, None]; I = z['index'].reshape(-1, 3)
        me = bpy.data.meshes.new(part); me.from_pydata(P.tolist(), [], I.tolist()); me.uv_layers.new(name='uv').data.foreach_set('uv', (z['uv'][I.ravel()] * [1, -1] + [0, 1]).astype('f4').ravel())
        t = own[slot].copy(); t[(kind == 1) | (kind == 9)] *= 1.5; t[np.isin(kind, (2, 3, 4, 5, 6)) | ((slot == 0) & (kind == 0))] = 1; t[kind == 7] = (.03, .014, .018); t[kind == 8] = own[1] * .55
        me.color_attributes.new('tinte', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[t, np.ones(len(t))].astype('f4').ravel()); me.materials.append(mat); me.polygons.foreach_set('use_smooth', np.ones(len(I), bool)); me.normals_split_custom_set_from_vertices(z['nor'].tolist()); me.update()
        o = bpy.data.objects.new({'wCoat': 'Ropa', 'wLongHead': 'Cara', 'wLong': 'Pelo'}[part], me); sc.collection.objects.link(o); o.parent = rig; o.hide_select = True; m = o.modifiers.new('Esqueleto', 'ARMATURE'); m.object = rig; g = {}
        for j in range(4):
            for v, (b, w) in enumerate(zip(z['skin'][:, j], z['skin'][:, 4 + j])):
                if w: g.setdefault(int(b), []).append((v, w / 255))
        for b, vs in g.items():
            q = o.vertex_groups.new(name=called(bones[b])); [q.add([v], w, 'ADD') for v, w in vs]
    # --- A floor that runs by at her pace: a foot that does not go with it, slides
    step = walk['stride']; me = bpy.data.meshes.new('Suelo'); v, f, m_ = [], [], []
    for i in range(-10, 11): y = i * step / 2; v += [(-.7, y, 0), (.7, y, 0), (.7, y + step / 2, 0), (-.7, y + step / 2, 0)]; f.append(tuple(range(len(v) - 4, len(v)))); m_.append(i % 2)
    me.from_pydata(v, [], f); [me.materials.append(x) for x in (lambda a: [(setattr(b, 'use_nodes', True), b.node_tree.nodes['Principled BSDF'].inputs[0].__setattr__('default_value', c), b.node_tree.nodes['Principled BSDF'].inputs['Roughness'].__setattr__('default_value', 1.), b)[-1] for b, c in a])([(bpy.data.materials.new('Suelo claro'), (.50, .46, .38, 1)), (bpy.data.materials.new('Suelo oscuro'), (.40, .37, .31, 1))])]; me.polygons.foreach_set('material_index', m_); floor = bpy.data.objects.new('Suelo', me); sc.collection.objects.link(floor); floor.hide_select = True
    floor.location.y = 0; floor.keyframe_insert('location', index=1, frame=1); floor.location.y = -2 * step; floor.keyframe_insert('location', index=1, frame=N + 1)
    for c in floor.animation_data.action.layers[0].strips[0].channelbag(floor.animation_data.action_slot).fcurves: [setattr(k, 'interpolation', 'LINEAR') for k in c.keyframe_points]
    sun = bpy.data.objects.new('Sol', bpy.data.lights.new('Sol', 'SUN')); sc.collection.objects.link(sun); sun.rotation_euler = (.75, .25, 2.5); sun.data.energy = 3; sun.hide_select = True; sc.world = sc.world or bpy.data.worlds.new('Cielo'); sc.world.use_nodes = True; next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.55, .62, .70, 1); sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('Cámara', bpy.data.cameras.new('Cámara')); sc.collection.objects.link(cam); cam.location = (4.4, 2.2, 1.25); cam.rotation_euler = (Vector((0, 0, .84)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 70; sc.camera = cam; cam.hide_select = True; sc.render.resolution_x, sc.render.resolution_y = 720, 900
    for f, n in ((1, 'Contacto D'), (5, 'Bajada'), (9, 'Paso'), (13, 'Subida'), (17, 'Contacto I'), (21, 'Bajada'), (25, 'Paso'), (29, 'Subida')): sc.timeline_markers.new(n, frame=f)
    ts = sc.tool_settings; ts.use_keyframe_insert_auto = True; ts.use_keyframe_cycle_aware = True; ts.use_keyframe_insert_keyingset = False
    text = bpy.data.texts.new('LÉEME'); text.write(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'retouch.txt')).read())
    # --- What one sees on opening it
    for screen in bpy.data.screens:
        for area in screen.areas:
            for sp in area.spaces:
                if sp.type == 'VIEW_3D': sp.shading.type = 'MATERIAL'; sp.shading.use_scene_lights = True; sp.shading.use_scene_world = True; sp.overlay.show_floor = sp.overlay.show_axis_x = sp.overlay.show_axis_y = sp.overlay.show_cursor = False; sp.overlay.show_relationship_lines = False; r = sp.region_3d; r.view_perspective = 'PERSP'; r.view_location = (0, 0, .85); r.view_distance = 3.6; r.view_rotation = cam.rotation_euler.to_quaternion()
    for o in bpy.context.selected_objects: o.select_set(False)
    rig.select_set(True); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE'); sc.frame_set(1); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(target), compress=True); print('saved', target)

def euler(m): return np.array([np.arcsin(np.clip(-m[1][2], -1, 1)), np.arctan2(m[0][2], m[2][2]), np.arctan2(m[1][0], m[1][1])])
def near(a, b): return b + (a - b + np.pi) % (2 * np.pi) - np.pi
def read(target):
    sc = bpy.data.scenes['Andar']; rig = bpy.data.objects['Mujer del abrigo']; ad = rig.animation_data; pb = rig.pose.bones; rest = {b.name: b.matrix_local.copy() for b in rig.data.bones}
    if not ad.action or ad.action.name.split('.')[0] != MINE: raise SystemExit(f'La capa activa no es «{MINE}»: elígela en el Action Editor y guarda.')
    if bpy.context.object and bpy.context.object.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
    def sample(k):
        ad.action_influence = k; body, hands, feet = [], [], []
        for n in range(N):
            sc.frame_set(1 + n); g = {b: pb[b].matrix.copy() for b in CONTROLS}; turn = {b: np.array(C @ (g[b].to_3x3().normalized() @ rest[b].to_3x3().inverted()) @ C.transposed()) for b in CONTROLS}; at = {b: np.array(C @ g[b].to_translation()) for b in CONTROLS}; home = {b: np.array(C @ rest[b].to_translation()) for b in CONTROLS}
            row = [at['cadera'], euler(turn['cadera']), euler(turn['pecho']), euler(turn['cabeza'])]; chest = turn['pecho'].T; h = []
            for m, s in ((-1, 'L'), (1, 'R')):
                unit = lambda v: v / np.linalg.norm(v); U = chest @ turn['brazo.' + s] @ unit(home['antebrazo.' + s] - home['brazo.' + s]); W = chest @ turn['antebrazo.' + s] @ unit(home['mano.' + s] - home['antebrazo.' + s]); K = chest @ turn['hombro.' + s] @ unit(home['brazo.' + s] - home['hombro.' + s]); d = U @ W; f = unit(W - U * d); b = f[1] * U - U[1] * f
                row.append([np.arctan2(-U[2], -U[1]), np.arcsin(np.clip(m * U[0], -1, 1)), np.arccos(np.clip(d, -1, 1)), np.arctan2(-m * b[0], -b[2]), np.arcsin(np.clip(K[1], -1, 1))]); h.append(turn['antebrazo.' + s].T @ turn['mano.' + s])
            body.append(np.concatenate(row)); hands.append(h); fr = []
            for s in SIDES:
                t = turn['pie.' + s]; f = t @ [0, 0, -1.]; pitch = -np.arcsin(np.clip(f[1], -1, 1)); yaw = np.arctan2(-f[0], -f[2]); y, z = (-.045 if pitch < 0 else .105), -home['pie.' + s][1] + (0 if pitch < 0 else .012); c, q = np.cos(pitch), np.sin(pitch); roll, rise = y - (y * c + z * q), z - (z * c - y * q); a = at['pie.' + s]
                fr.append([pitch, -a[2] - np.cos(yaw) * roll, a[0] + np.sin(yaw) * roll, a[1] - rise, yaw])
            feet.append(fr)
        return np.array(body), np.array(hands), np.array(feet)
    B0, H0, F0 = sample(0.); B1, H1, F1 = sample(1.); ad.action_influence = 1.; dB = B1 - B0; dB[:, 3:] = near(dB[:, 3:], 0); dF = F1 - F0; dF[..., [0, 4]] = near(dF[..., [0, 4]], 0); clean = lambda a, e: np.where(np.abs(a) < e, 0, a)
    hands = [[list(Matrix(H0[n, k].T @ H1[n, k]).to_quaternion())[1:] + [Matrix(H0[n, k].T @ H1[n, k]).to_quaternion()[0]] for k in (0, 1)] for n in range(N)]
    # A foot on the ground goes with it: its line says how long the step is and where it lands.
    planted, stride, front = sc['planted'], sc['stride'], sc['front']; u = np.array([[(n / N + (.0 if k else .5)) % 1 for k in (0, 1)] for n in range(N)]); down = u < planted - .02; fit = [np.polyfit(u[down[:, k], k], dF[down[:, k], k, 1], 1) for k in (0, 1)]; slope, start = np.mean(fit, 0); new = stride - slope / 2; slides = max(np.abs(dF[down[:, k], k, 1] - np.polyval(fit[k], u[down[:, k], k])).max() for k in (0, 1)); lifts = np.abs(dF[..., 3][down]).max()
    lands = (front * stride + start) / new - front; wide = [float(np.mean(dF[down[:, k], k, 2])) for k in (0, 1)]; turn = [float(np.mean(dF[down[:, k], k, 4])) for k in (0, 1)]; feet = np.zeros((N, 8))
    for k in (0, 1):
        feet[:, k * 4] = dF[:, k, 0]
        for n in range(N):
            if u[n, k] < planted: continue
            v = (u[n, k] - planted) / (1 - planted); feet[n, k * 4 + 1] = dF[n, k, 1] - ((1 - v) * (start + slope * planted) + v * start); feet[n, k * 4 + 2] = dF[n, k, 2] - wide[k]; feet[n, k * 4 + 3] = dF[n, k, 3]
    fps = sc.render.fps / sc.render.fps_base; cycle = N / fps / sc['cycle']; r = lambda a, e=5e-5: (np.round(clean(np.asarray(a, float), e), 5) + 0.).tolist()
    touch = dict(stride=round(new / stride, 5) if abs(new / stride - 1) > 2e-4 else 1, cycle=round(cycle, 5) if abs(cycle - 1) > 2e-4 else 1, front=round(lands, 5) if abs(lands) > 2e-4 else 0, wide=r(wide), turn=r(turn), body=r(dB), hands=r(np.array(hands).reshape(N, 8)), feet=r(feet))
    names = dict(cadera=dB[:, :6], pecho=dB[:, 6:9], cabeza=dB[:, 9:12], brazos=dB[:, 12:], manos=np.array(hands)[..., :3], pies=dF); changed = [k for k, v in names.items() if np.abs(v).max() > 5e-4]
    json.dump({'abrigo': touch} if changed or touch['cycle'] != 1 else {}, open(target, 'w'), separators=(',', ':')); print('RETOQUE:', ', '.join(changed) or 'sin cambios', f'| paso {new * 100:.0f} cm | ciclo {cycle * sc["cycle"]:.2f} s')
    if slides > .015: print(f'AVISO: un pie apoyado resbala {slides * 100:.1f} cm sobre el suelo; en el río lo dejaré quieto.')
    if lifts > .012: print(f'AVISO: un pie apoyado sube o baja {lifts * 100:.1f} cm; en el río seguirá en el suelo.')
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; make(*a[1:]) if a[0] == 'make' else read(*a[1:])
