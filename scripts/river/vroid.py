"""The people, from pixiv's CC0 sample models for VRoid Studio: heads, hair, hands and clothes are taken apart, laid on the bones that
people.ts moves, cut to the coats and jackets of the photograph, and their paint is turned into folds that any colour can tint.
blender -b --factory-startup -P vroid.py -- [parts]. The four .vrm files are expected in out/river/vrm (see README)."""
import sys, os, json, struct, io, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people import *
from paint import SRC, place
VRM = os.path.join(ROOT, 'out/river/vrm')
HEIGHT = dict(w=1.0, m=1.0)
SKINNED, CLOTH, FACE0, MOUTH, WHITE, IRIS, SHINE, LINE, BROW, LOCKS = range(10)  # how a vertex is painted: data.w

class Vrm:
    """A model as it is in the file: x to its right, y ahead, z up, arms out."""
    def __init__(s, key):
        b = open(glob.glob(f'{VRM}/{SRC[key]}/*.vrm')[0], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); raw = b[28 + n:]; s.j = j; s.key = key; s.sex = 'w' if key in ('shino', 'wom') else 'm'; k = HEIGHT[s.sex]
        def acc(i):
            a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)[a['type']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]; st = v.get('byteStride') or c * np.dtype(t).itemsize; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
            return np.ndarray((a['count'], c), t, raw, o, (st, np.dtype(t).itemsize)).copy()
        turn = lambda p: np.c_[p[:, 0], -p[:, 2], p[:, 1]]
        up = {c: i for i, q in enumerate(j['nodes']) for c in q.get('children', [])}; where = {}
        def at(i):
            if i not in where: where[i] = np.array(j['nodes'][i].get('translation', [0, 0, 0]), float) + (at(up[i]) if i in up else 0)
            return where[i]
        s.at = {j['nodes'][i].get('name'): turn(at(i)[None])[0] * k for i in range(len(j['nodes']))}; s.parts = []
        for ni, node in enumerate(j['nodes']):
            if 'mesh' not in node or 'skin' not in node: continue
            names = [j['nodes'][i]['name'] for i in j['skins'][node['skin']]['joints']]; seen = {}
            for q in j['meshes'][node['mesh']]['primitives']:
                A = q['attributes']; key_ = A['POSITION']
                if key_ not in seen:
                    seen[key_] = dict(P=turn(acc(key_)) * k, N=turn(acc(A['NORMAL'])), U=acc(A['TEXCOORD_0']).astype(float), J=acc(A['JOINTS_0']).astype(int), W=acc(A['WEIGHTS_0']).astype(float), names=np.array(names),
                        T={n.split('Fcl_')[-1]: i for i, n in enumerate(j['meshes'][node['mesh']].get('extras', {}).get('targetNames') or q.get('extras', {}).get('targetNames') or [])}, morph=[t['POSITION'] for t in q.get('targets', [])])
                s.parts.append((j['materials'][q['material']]['name'], seen[key_], acc(q['indices']).reshape(-1, 3).astype(int)))
        s.morph = lambda g, name: turn(acc(g['morph'][g['T'][name]])) * k if name in g['T'] else None
    def pick(s, *words): return [(m, g, i) for m, g, i in s.parts if any(w in m for w in words)]

# --- Bones: theirs to ours -------------------------------------------------------------------------
OURS = dict(Hips='pelvis', Spine='spine', Chest='chest', UpperChest='chest', Neck='neck', Head='head', Shoulder='clav', UpperArm='uarm', LowerArm='farm', Hand='hand', UpperLeg='thigh', LowerLeg='shin', Foot='foot', ToeBase='toe')
FING = dict(Thumb='th', Index='f0', Middle='f1', Ring='f2', Little='f3')
def ours(name):
    q = name.split('_')
    if len(q) < 4: return 'pelvis'
    side, b = q[2], q[3]; end = side if side in 'LR' else ''
    if 'Hair' in name or 'FaceEye' in name: return 'head'
    if 'Bust' in b or 'Hood' in b: return 'chest'
    if 'Sleeve' in b: return 'farm' + end
    if 'Skirt' in b: return 'thigh' + end
    for f, o in FING.items():
        if b.startswith(f): return o + ('a' if b[len(f)] == '1' else 'b') + end
    if b in OURS: return OURS[b] + end
    for w in ('UpperArm', 'LowerArm', 'UpperLeg', 'LowerLeg'):
        if w in b: return OURS[w] + end
    return 'head' if side == 'C' else 'chest'
def joints(v):
    """Where the model's own joints are, by our names."""
    g = lambda n: v.at[f'J_Bip_{n}'].copy(); J = {k: g('C_' + n) for k, n in (('pelvis', 'Hips'), ('spine', 'Spine'), ('chest', 'Chest'), ('neck', 'Neck'), ('head', 'Head'))}
    for k in 'LR':
        for o, n in (('clav', 'Shoulder'), ('uarm', 'UpperArm'), ('farm', 'LowerArm'), ('hand', 'Hand'), ('tip', 'Middle3_end'), ('thigh', 'UpperLeg'), ('shin', 'LowerLeg'), ('foot', 'Foot'), ('toe', 'ToeBase')): J[o + k] = g(f'{k}_{n}')
        for n, o in FING.items(): J[f'{o}a{k}'], J[f'{o}b{k}'], J[f'{o}c{k}'] = g(f'{k}_{n}1'), g(f'{k}_{n}2'), g(f'{k}_{n}3_end')
    return J
def turning(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); K = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]]); return np.eye(3) + K + K @ K / (1 + a @ b)
def lowered(J):
    """The same joints with the arms hanging a little away from the body."""
    J = {k: v.copy() for k, v in J.items()}; a = np.radians(71)
    for m, k in ((-1, 'L'), (1, 'R')):
        d = V(m * np.cos(a), 0, -np.sin(a)); e = d + V(0, .10, 0); e /= np.linalg.norm(e); S, F, H = (J[n + k].copy() for n in ('uarm', 'farm', 'hand')); R1, R2 = turning(V(m, 0, 0), d), turning(V(m, 0, 0), e)
        J['farm' + k] = S + R1 @ (F - S); J['hand' + k] = J['farm' + k] + R2 @ (H - F)
        for n in ['tip'] + [f + j for f in FING.values() for j in 'abc']: J[n + k] = J['hand' + k] + R2 @ (J[n + k] - H)
    return J
NEXT = dict(pelvis='spine', spine='chest', chest='neck', neck='head', clav='uarm', uarm='farm', farm='hand', hand='tip', thigh='shin', shin='foot', foot='toe')
def follows(b):
    if b[:-1] in NEXT and b[-1] in 'LR': return NEXT[b[:-1]] + b[-1]
    if b in NEXT: return NEXT[b]
    if b[:2] in FING.values(): return b[:2] + ('b' if b[2] == 'a' else 'c') + b[3]
def girths(v, J):
    """How thick the bare body is about each bone."""
    out = {}
    for m, g, I in v.pick('Body_00_SKIN'):
        i = np.unique(I); w = g['W'][i]; lead = g['names'][g['J'][i][np.arange(len(i)), w.argmax(1)]]
        for b in np.unique(lead):
            o = ours(b); e = follows(o)
            if not e or o[:2] in FING.values(): continue
            P = g['P'][i[lead == b]]; d = J[e] - J[o]; t = (P - J[o]) @ d / (d @ d); r = np.linalg.norm(P - J[o] - t[:, None] * d, axis=1); out.setdefault(o, []).append(r.mean())
    return {k: float(np.mean(x)) for k, x in out.items()}
def lay(v, g, i, J0, J1, thick):
    """Moves vertices from one set of joints to another as skin moves, and says which of our bones hold them."""
    P, N = g['P'][i], g['N'][i]; W = np.zeros((len(i), len(BONES))); A = np.zeros((len(i), 3, 3)); T = np.zeros((len(i), 3))
    names = g['names']
    for k in range(4):
        for n in np.unique(g['J'][i, k]):
            at = np.nonzero((g['J'][i, k] == n) & (g['W'][i, k] > 0))[0]
            if not len(at): continue
            o = ours(names[n]); w = g['W'][i[at], k]; W[at, B[o]] += w; M, t = carry(o, J0, J1, thick); A[at] += w[:, None, None] * M; T[at] += w[:, None] * t
    s = W.sum(1); A /= s[:, None, None]; T /= s[:, None]; W /= s[:, None]
    n = np.einsum('nij,nj->ni', np.linalg.inv(A).transpose(0, 2, 1), N); return np.einsum('nij,nj->ni', A, P) + T, n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9), W
def carry(o, J0, J1, thick):
    e = follows(o); a0, a1 = J0[o], J1[o]
    if not e: # feet's ends and the head keep their shape, and turn with what holds them
        return np.eye(3), a1 - a0
    d0, d1 = J0[e] - a0, J1[e] - a1; l0, l1 = np.linalg.norm(d0), np.linalg.norm(d1); r = thick.get(o, 1.)
    R = turning(d0, d1) if o[:-1] in ('uarm', 'farm', 'hand') or o[:2] in FING.values() else np.eye(3); u = d0 / l0; S = np.eye(3) * r + np.outer(u, u) * (l1 / l0 - r); M = R @ S; return M, a1 - M @ a0

# --- The two bodies ---------------------------------------------------------------------------------
MODELS, RAW, BODY = {}, {}, {}
def model(key):
    if key not in MODELS: MODELS[key] = Vrm(key); RAW[key] = joints(MODELS[key])
    return MODELS[key]
def body(sex):
    """Our skeleton, with the proportions of the artist's."""
    if sex in BODY: return BODY[sex]
    key = 'wom' if sex == 'w' else 'man'; model(key); J = lowered(RAW[key]); w = sex == 'w'; h = J['head']
    for m, k in ((-1, 'L'), (1, 'R')): J['lock' + k] = h + V(.078 * m, .035, .075); J['lockEnd' + k] = J['lock' + k] + V(0, 0, -.17)
    top, low = J['spine'][2] + (.02 if w else -.03), .47 if w else .60; rx, ry = (.125, .100) if w else (.165, .125); fx, fy = (.085, .075) if w else (.045, .040)
    for i in range(AROUND):
        a = i * 2 * np.pi / AROUND
        for n, j in enumerate('abcd'): t = n / 3; J[f'sk{i}{j}'] = V(np.sin(a) * (rx + fx * t), .005 + np.cos(a) * (ry + fy * t), top + (low - top) * t)
    c = h + V(0, -.085, .09)
    for n, x in (('A', -.075), ('C', 0), ('B', .075)):
        for j, (y, z) in zip('abcd', ((0, 0), (-.022, -.15), (-.030, -.30), (-.032, -.46))): J[f'hair{n}{j}'] = c + V(x, y + .018 * (x != 0), z)
    BODY[sex] = J; return J

class Worn(Part):
    """A part made of pieces of the models, with the place of each vertex in the picture."""
    def __init__(s, sex): super().__init__(sex, 1.); s.J = body(sex); s.U, s.K, s.X = [], [], []
    def piece(s, v, words, slot, kind, cell, keep=None, shape=None, weigh=None, morph=None, smile=()):
        """keep(P, W, U) chooses triangles by their middle; shape(P) recuts; weigh(P, W) ties to other bones; slot may be a function of (P, U)."""
        J0 = RAW[v.key]; me = girths(v, J0); mine = model('wom' if s.w else 'man'); you = girths(mine, RAW[mine.key]); thick = {k: you[k] / me[k] for k in me if k in you} if v.sex != s.sex_ else {}
        if thick: thick.update({k: thick.get(k, 1) * .90 for k in ('pelvis', 'spine', 'chest')})
        for m, g, I in v.pick(*words):
            i, inv = np.unique(I, return_inverse=True); I = inv.reshape(-1, 3); G = g
            if smile or morph:
                G = dict(g); G['P'] = g['P'].copy()
                for n, k in smile:
                    d = v.morph(g, n)
                    if d is not None: G['P'] += d * k
            P, N, W = lay(v, G, i, J0, s.J, thick); U = g['U'][i]; X = np.zeros((len(i), 3))
            if morph:
                d = v.morph(g, morph)
                if d is not None: X = d[i]
            mid = lambda x: x[I].mean(1)
            if keep is not None:
                I = I[keep(mid(P), mid(W), mid(U))]
                if not len(I): continue
            if callable(slot):  # a triangle has one colour: its corners are its own where two colours meet
                S = slot(mid(P), mid(U)); out = []
                for c in np.unique(S): out.append((I[S == c], c))
            else: out = [(I, slot)]
            for I_, c in out:
                u, inv = np.unique(I_, return_inverse=True); p, n, w = P[u], N[u], W[u]
                if shape is not None: p, n = recut(shape, p, n)
                w = weigh(p, w) if weigh is not None else s.help(p, w); k = kind
                s.P.append(p); s.T.append(False); s.N.append(n); s.W.append(w); s.I.append(inv.reshape(-1, 3) + s.k); s.k += len(p); s.C.append(np.c_[np.full(len(p), c), np.ones(len(p))]); s.U.append(place(cell, U[u])); s.K.append(np.full(len(p), k)); s.X.append(X[u])
    @property
    def sex_(s): return 'w' if s.w else 'm'
    def drop(s, out):
        """Takes away the loose pieces, such as single locks, that out(points) says."""
        P, I = np.vstack(s.P), np.vstack(s.I); _, same = np.unique(P.round(5), axis=0, return_inverse=True); lab = np.arange(same.max() + 1); T_ = same.ravel()[I]
        while True:
            m = lab[T_].min(1); new = lab.copy()
            for k in range(3): np.minimum.at(new, T_[:, k], m)
            new = new[new]
            if (new == lab).all(): break
            lab = new
        g = lab[same.ravel()]; bad = [c for c in np.unique(g) if out(P[g == c])]; s.I = [i[~np.isin(g[i[:, 0]], bad)] for i in s.I]; print('dropped', len(bad))
    def write(s, name, around=(), ratio=.28, near=1., open_=None):
        P, N, C, W, I, U, K, X = np.vstack(s.P), np.vstack(s.N), np.vstack(s.C), np.vstack(s.W), np.vstack(s.I), np.vstack(s.U), np.concatenate(s.K), np.vstack(s.X); vs, fs = [], []
        for q in (s, *around): b = len(vs); vs += [Vector(p) for p in np.vstack(q.P)]; fs += [tuple(int(k) + b for k in t) for t in np.vstack(q.I)]
        tree = BVHTree.FromPolygons(vs, fs, epsilon=0.); n = 24; u = (np.arange(n) + .5) / n; f = np.arange(n) * 2.39996; L = np.c_[np.sqrt(u) * np.cos(f), np.sqrt(u) * np.sin(f), np.sqrt(1 - u)]; A = np.ones(len(P))
        for i, (p, m) in enumerate(zip(P, N)):
            if open_ is not None: A[i] = open_; continue
            m = m if np.isfinite(m).all() and m @ m > .5 else V(0, 0, 1); a = np.cross(m, [0, 0, 1.] if abs(m[2]) < .9 else [1., 0, 0]); a /= np.linalg.norm(a); w = L @ np.array([a, np.cross(m, a), m]); o = Vector(p + m * .006)
            A[i] = 1 - sum((1 - t / .4) for t in (tree.ray_cast(o, Vector(d), .4)[3] for d in w) if t is not None) / n
        for lod, r in ((0, near), (1, ratio)): keepsake(f'{name}_{lod}', P, N, C, W, I, U, K, X, A, r)
def keepsake(name, P, N, C, W, I, U, K, X, A, ratio):
    """Writes a part, thinned out if asked; pictures, bones and folds stay with it."""
    if ratio < 1:
        me = bpy.data.meshes.new('m'); me.from_pydata([tuple(p) for p in P], [], [tuple(int(k) for k in t) for t in I]); ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob)
        # Nearest vertex of the finer model lends the thinner one everything else; the picture's seams are kept by thinning each island apart.
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True; layer = me.uv_layers.new(name='u'); layer.data.foreach_set('uv', U[I.ravel()].astype('f4').ravel()); g = ob.vertex_groups.new(name='i')
        e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); Q = np.array([v.co for v in e.vertices]); T_ = np.array([t.vertices for t in e.loop_triangles]); L_ = np.array([t.loops for t in e.loop_triangles]); uv = np.zeros(len(e.loops) * 2, 'f4'); e.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        from mathutils.kdtree import KDTree
        t = KDTree(len(P)); [t.insert(p, i) for i, p in enumerate(P)]; t.balance(); near = np.array([min(t.find_n(q, 6), key=lambda h: h[2])[1] for q in Q])
        bpy.data.objects.remove(ob); u2 = np.zeros((len(Q), 2)); u2[T_.ravel()] = uv[L_.ravel()]; P, U, I, N, C, W, K, X, A = Q, u2, T_, N[near], C[near], W[near], K[near], X[near], A[near]
    order = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, order, 1); w /= w.sum(1, keepdims=True); w = np.round(w * 255).astype(int); w[:, 0] += 255 - w.sum(1); more = dict(wink=X.astype('f4')) if np.abs(X).max() > 0 else {}
    np.savez(f'{OUT}/mesh/{name}.npz', pos=P.astype('f4'), nor=N.astype('f4'), data=np.c_[C[:, 0] * 20, np.clip(A * 255, 0, 255), np.clip(C[:, 1] * 200, 0, 255), K * 25].astype('u1'), index=I.astype('u4').ravel(), uv=np.clip(U, 0, 1).astype('f4'), skin=np.c_[order, w].astype('u1'), **more)
    print(name, len(P), len(I), 'open', A.mean().round(2), P.min(0).round(3), P.max(0).round(3), flush=True)
def recut(f, P, N):
    """A new shape, and the normals that go with it."""
    h = .002; D = np.stack([(f(P + np.eye(3)[j] * h) - f(P - np.eye(3)[j] * h)) / (2 * h) for j in range(3)], 2); n = np.einsum('nij,nj->ni', np.linalg.inv(D).transpose(0, 2, 1), N); return f(P), n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)

# --- Heads, hair and clothes -------------------------------------------------------------------------
def head_of(key):
    v = model(key); s = Worn(v.sex); W = v.sex.upper(); smile = (('MTH_Fun', .30), ('MTH_Up', .12)) if s.w else (('MTH_Fun', .22),); q = dict(morph='EYE_Close', smile=smile)
    # From the skin outwards: each layer is drawn over the last.
    s.piece(v, ['Face_00_SKIN'], SKIN, FACE0, 'face' + W, **q); s.piece(v, ['FaceMouth'], FACE, MOUTH, 'mouth', **q); s.piece(v, ['EyeWhite'], FACE, WHITE, 'white', **q); s.piece(v, ['EyeIris'], FACE, IRIS, 'iris' + W, **q); s.piece(v, ['EyeHighlight'], FACE, SHINE, 'shine', **q)
    s.piece(v, ['FaceEyeline'], FACE, LINE, 'line' + W, **q); s.piece(v, ['FaceEyelash'], FACE, LINE, 'lash', **q); s.piece(v, ['FaceBrow'], FACE, BROW, 'brow', **q); return s
def tied(s, long, tails=False):
    """Hair on the skull goes with it; what hangs behind follows the chains, and before the ears the locks."""
    J = s.J; h = J['head']
    def f(P, _):
        w = np.zeros((len(P), len(BONES))); z = P[:, 2]; j = [J['hairC' + i][2] for i in 'abc']; x = np.clip(P[:, 0] / .075, -1, 1); front = smooth(-.005, .03, P[:, 1] - h[1])
        if tails: hold = smooth(.105, .15, np.abs(P[:, 0])) * smooth(h[2] + .14, h[2] + .02, z); split = (('A', (x < 0) * 1.), ('B', (x > 0) * 1.))
        else: hold = smooth(j[0] - .02, j[0] - .12, z) * (1 - front) * long; split = (('A', np.maximum(0, -x)), ('C', 1 - np.abs(x)), ('B', np.maximum(0, x)))
        a1 = smooth(j[1] + .06, j[1] - .06, z); a2 = smooth(j[2] + .06, j[2] - .06, z)
        for c, q in split:
            for i, l in zip('abc', (1 - a1, a1 * (1 - a2), a1 * a2)): w[:, B[f'hair{c}{i}']] = hold * l * q
        side = smooth(J['lockR'][2], J['lockR'][2] - .10, z) * front * smooth(.045, .065, np.abs(P[:, 0])) * (0 if tails else 1) * (1 if s.w else 0)
        w[:, B['lockL']] = side * (P[:, 0] < 0); w[:, B['lockR']] = side * (P[:, 0] > 0); w[:, B['head']] = 1 - hold - side; return w
    return f
def hair_of(name):
    s = Worn(name[0]); h = s.J['head']
    if name == 'wLong': v = model('shino'); q = dict(weigh=tied(s, 1.)); s.piece(v, ['HairBack'], HAIR, LOCKS, 'backW', **q); s.piece(v, ['Hair_00_HAIR_01'], HAIR, LOCKS, 'hairW', **q)
    if name == 'wBob':  # the long hair, cut at the jaw and turned in a little
        v = model('shino'); z0 = h[2] + .06
        def cut(P): d = np.maximum(0, z0 - P[:, 2]); e = .125 * (1 - np.exp(-d / .125)) ; t = e / .125; o = P - V(0, h[1] - .01, 0); r = 1 + .10 * np.sin(np.pi * np.minimum(1, t)) - .10 * t ** 3; return np.c_[P[:, 0] * r, h[1] - .01 + (P[:, 1] - h[1] + .01) * np.where(P[:, 1] < h[1], r - .10 * t, 1), np.where(d > 0, z0 - e, P[:, 2])]
        q = dict(weigh=tied(s, 0.), shape=cut); s.piece(v, ['HairBack'], HAIR, LOCKS, 'backW', **q); s.piece(v, ['Hair_00_HAIR_01'], HAIR, LOCKS, 'hairW', **q)
    if name == 'wTail': v = model('wom'); s.piece(v, ['Hair_00_HAIR_01'], HAIR, LOCKS, 'hairT', weigh=tied(s, 0., True)); s.drop(lambda P: ((P[:, 2] > h[2] + .222) & (np.abs(P[:, 0]) > .04)).any())  # without the cat's ears
    if name == 'mShort': v = model('man'); s.piece(v, ['Hair_00_HAIR'], HAIR, LOCKS, 'hairS', weigh=tied(s, 0.))
    if name == 'mPart': v = model('fumi'); q = dict(weigh=tied(s, 0.)); s.piece(v, ['HairBack'], HAIR, LOCKS, 'backM', **q); s.piece(v, ['Hair_00_HAIR'], HAIR, LOCKS, 'hairM', **q)
    return s
def coat_hold(s, top=None):
    """Cloth below the waist hangs on the chains round it."""
    J = s.J; z0, z1 = top or J['sk0a'][2], J['sk0d'][2]
    def f(P, W):
        D = s.help(P, W); w = np.zeros_like(D); h = np.clip((z0 - P[:, 2]) / (z0 - z1) * 3, 0, 3); a = np.arctan2(P[:, 0], P[:, 1] - .005) / (2 * np.pi) * AROUND % AROUND; i = np.floor(a).astype(int); t = a - i; r = np.arange(len(P)); arm = D[:, [B[b + k] for b in ('uarm', 'farm', 'hand', 'uarmT', 'farmT', 'hel', 'hsh', 'clav') for k in 'LR']].sum(1) + D[:, [B[x] for x in BONES if x[:2] in FING.values()]].sum(1)
        for e, share in ((i % AROUND, 1 - t), ((i + 1) % AROUND, t)):
            for n, j in enumerate('abc'): q = np.clip(h - n + .5, 0, 1) * (np.clip(n + 1.5 - h, 0, 1) if n < 2 else 1); w[r, [B[f'sk{int(x)}{j}'] for x in e]] += share * q
        w /= w.sum(1, keepdims=True) + 1e-9; k = (smooth(0, .8, h) * (arm < .3))[:, None]; return D * (1 - k) + w * k
    return f
def hands_and_neck(s, sleeve=.80, neck=.05):
    v = model('wom' if s.w else 'man'); J = s.J; arm = [B[b + k] for b in ['hand'] + [f + j for f in FING.values() for j in 'ab'] for k in 'LR']
    def keep(P, W, U):
        out = W[:, arm].sum(1) > .5
        for k in 'LR': e = J['hand' + k] - J['farm' + k]; out |= (W[:, B['farm' + k]] > .4) & ((P - J['farm' + k]) @ e / (e @ e) > sleeve)
        return out | ((P[:, 2] > J['neck'][2] - neck) & (np.abs(P[:, 0]) < .075) & (P[:, 2] < J['head'][2] + .05))
    s.piece(v, ['Body_00_SKIN'], SKIN, SKINNED, 'skin', keep=keep)
def slim(P, J, top):
    """Under a coat the leg ends a little above the hem: there it is drawn in, so that its edge never comes through the cloth."""
    P = P.copy(); z = top - .02; k = 1 - .45 * np.clip((P[:, 2] - z + .11) / .10, 0, 1); t = np.clip((P[:, 2] - J['shinR'][2]) / (J['thighR'][2] - J['shinR'][2]), 0, 1); mid = np.c_[np.where(P[:, 0] > 0, 1, -1) * (J['shinR'][0] + (J['thighR'][0] - J['shinR'][0]) * t), J['shinR'][1] + (J['thighR'][1] - J['shinR'][1]) * t]; P[:, :2] = mid + (P[:, :2] - mid) * k[:, None]; return P
def outfit_of(name):
    s = Worn(name[0]); J = s.J; man, wom = model('man'), model('wom'); hands_and_neck(s); w = s.w
    rib = lambda P, U: np.where((U[:, 1] > .905) | ((U[:, 1] > .385) & (U[:, 1] < .47) & (np.abs(U[:, 0] - .5) > .19)), TRIM, TOP); cuff = lambda P, U: np.where((U[:, 1] > .385) & (U[:, 1] < .47) & (np.abs(U[:, 0] - .5) > .19), TRIM, TOP)
    if name == 'wCoat':
        z0 = J['spine'][2] + .03; leg = .70
        def long(P): d = np.maximum(0, z0 - P[:, 2]); near = np.abs(P[:, 0]) < .40; k = smooth(0, .35, d); r = 1 - .08 * k; return np.where(near[:, None], np.c_[P[:, 0] * r, P[:, 1] * r, np.where(d > 0, z0 - d * 1.12, P[:, 2])], P)
        body_ = lambda P: P[:, 2]; arms = lambda P, W: W[:, [B[b + k] for b in ('uarm', 'farm', 'hand') for k in 'LR']].sum(1) > .35
        s.piece(wom, ['Tops_01'], lambda P, U: np.where((U[:, 1] > .495) & (U[:, 1] < .535) | (U[:, 1] < .245) & (U[:, 0] > .3) & (U[:, 0] < .7), TRIM, TOP), CLOTH, 'dress', keep=lambda P, W, U: ~arms(P, W), shape=long, weigh=coat_hold(s)); s.piece(wom, ['Tops_01'], TOP, CLOTH, 'dress', keep=lambda P, W, U: arms(P, W))
        legs = [B[b + k] for b in ('thigh', 'shin') for k in 'LR']; s.piece(wom, ['Body_00_SKIN'], LEGS, SKINNED, 'skin', shape=lambda P: slim(P, J, leg), keep=lambda P, W, U: (W[:, legs].sum(1) > .5) & (P[:, 2] < leg)); s.piece(wom, ['Shoes_01'], SHOES, CLOTH, 'boots'); return s
    if name == 'mCoat':  # a parka: the same cut, down to the thigh
        z0 = J['spine'][2] - .02
        def long(P): d = np.maximum(0, z0 - P[:, 2]); k = 1 + .16 * smooth(0, .20, d); return np.c_[P[:, 0] * k, P[:, 1] * (k + .08 * smooth(0, .2, d)), np.where(d > 0, z0 - d * 1.5, P[:, 2])]
        arms = lambda P, W: W[:, [B[b + k] for b in ('uarm', 'farm', 'hand') for k in 'LR']].sum(1) > .35
        s.piece(man, ['Tops_01'], cuff, CLOTH, 'hoodie', keep=lambda P, W, U: ~arms(P, W), shape=long, weigh=coat_hold(s)); s.piece(man, ['Tops_01'], cuff, CLOTH, 'hoodie', keep=lambda P, W, U: arms(P, W))
    else: s.piece(man, ['Tops_01'], rib, CLOTH, 'hoodie')
    s.piece(man, ['Bottoms_01'], LEGS, CLOTH, 'trousers', shape=(lambda P: slim(P, J, .80)) if name == 'mCoat' else None, keep=lambda P, W, U: P[:, 2] < (.80 if name == 'mCoat' else J['thighR'][2] + .09)); s.piece(wom if w else man, ['Shoes_01'], SHOES, CLOTH, 'boots' if w else 'shoes'); return s
def carried(name):
    """Things to carry, fitted over the jacket."""
    import people
    sex, what = name[0], name[1:]; s = Worn(sex); J = s.J; keepold = people.skeleton
    if what in ('Vest', 'Pack'):
        coat = outfit_of(sex + 'Jacket'); CP, CW, CI = np.vstack(coat.P), np.vstack(coat.W), np.vstack(coat.I); arm = CW[:, [B[b + k] for b in ('uarm', 'farm', 'hand', 'uarmT', 'farmT', 'hel') for k in 'LR']].sum(1); CI = CI[(arm[CI].max(1) < .55)]; tree = BVHTree.FromPolygons([Vector(p) for p in CP], [tuple(int(k) for k in t) for t in CI])
        def skin(o, d):
            h = tree.ray_cast(Vector(o), Vector(d), 1.5); return None if h[0] is None else np.array(h[0])
    if what == 'Vest':
        # The body of the jacket itself, puffed up, between the waist and the collar; its rim lies on the cloth.
        z0 = J['spine'][2] + .005; s.piece(model('man'), ['Tops_01'], EXTRA, CLOTH, 'hoodie', keep=lambda P, W, U: (U[:, 1] > .475) & (U[:, 1] < .895) & (np.abs(U[:, 0] - .5) < .41) & (P[:, 2] > z0 - .02))
        s.drop(lambda P: len(P) < 150)  # no cords or pockets
        P, N, I = np.vstack(s.P), np.vstack(s.N), np.vstack(s.I); _, same = np.unique(P.round(5), axis=0, return_inverse=True); same = same.ravel(); E = np.sort(np.vstack([same[I][:, q] for q in ((0, 1), (1, 2), (2, 0))]), 1); e, n = np.unique(E, axis=0, return_counts=True); rim = np.isin(same, e[n == 1])
        M = np.zeros((same.max() + 1, 3)); np.add.at(M, same, N); N = M[same]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; P = P + N * np.where(rim, .005, .024 + .006 * np.sin((P[:, 2] - z0) * 78))[:, None]; P[:, 2] = np.maximum(P[:, 2], z0); s.P, s.N = [P], [N]; s.C, s.W, s.U, s.K, s.X, s.I = [np.vstack(s.C)], [np.vstack(s.W)], [np.vstack(s.U)], [np.concatenate(s.K)], [np.vstack(s.X)], [I]; s.T = [False]
        puffed = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(int(k) for k in t) for t in I])
        for z in (z0 + .055, z0 + .155):
            pts = []
            for t in np.linspace(0, 2 * np.pi, 49):
                d = V(np.sin(t), np.cos(t), 0); h = puffed.ray_cast(Vector(V(0, .005, z) + d * .8), Vector(-d), .8)[0]; pts.append(np.array(h) + d * .001 if h is not None else V(0, .005, z) + d * .16)
            k = s.k; s.cord(pts, .013, DARK, TRUNK, 6, .35); n = len(s.P[-1]); s.U.append(np.zeros((n, 2))); s.K.append(np.full(n, 10)); s.X.append(np.zeros((n, 3)))
        return s
    if what == 'Pack':
        p = Part(sex, 1.); p.J = J; z = J['chest'][2] + (.045 if s.w else .07); back = min(skin(V(x, -1, z + dz), V(0, 1, 0))[1] for x in (-.06, 0, .06) for dz in (-.08, 0, .06)); y = back - .050; k = .84 if s.w else .95
        def f(X): v = np.abs(X - V(0, y, z)) - V(.100, .030, .135) * k; return np.linalg.norm(np.maximum(v, 0), axis=1) + np.minimum(v.max(1), 0) - .032
        def g(X): v = np.abs(X - V(0, y - .058, z - .050)) - V(.070, .010, .055) * k; return np.linalg.norm(np.maximum(v, 0), axis=1) + np.minimum(v.max(1), 0) - .020
        p.solid(lambda X: smin(.012, f(X), g(X)), (-.18, y - .13, z - .22), (.18, y + .09, z + .22), .0095, 900, EXTRA, ['chest'])
        for m in (-1, 1):
            c = V(0, .005, J['uarmR'][2] - .11); pts = []
            for t in np.linspace(0, 1, 22):
                a = np.pi * (1.02 - 1.16 * t); x = m * (J['uarmR'][0] * .66 + .022 * smooth(.55, 1, t)); d = V(0, np.cos(a), np.sin(a)); h = skin(c + V(x, 0, 0) + d * .6, -d); pts.append((h if h is not None else c + V(x, 0, 0) + d * .12) + d * .007)
            pts = np.array(pts); pts[1:-1] = (pts[:-2] + pts[1:-1] * 2 + pts[2:]) / 4 + 0; p.cord(pts, .013, DARK, ['chest', 'spine', 'clavL', 'clavR'], 6, .9)
        Q, N, W, C, I = np.vstack(p.P), np.vstack(p.N), np.vstack(p.W), np.vstack(p.C), np.vstack(p.I)
    else:
        people.skeleton = body; old = dict(Phone=phone, Hat=hat)[what](sex, 1.); people.skeleton = keepold; Q, N, W, C, I = np.vstack(old.P), np.vstack(old.N), np.vstack(old.W), np.vstack(old.C), np.vstack(old.I)
        if what == 'Hat': c = J['head'] + V(0, -.010, .150); Q = c + (Q - c) * 1.06 + V(0, .012, -.012); up = Q - c; bad = ~np.isfinite(N).all(1) | (np.linalg.norm(Q[:, :2] - c[:2], axis=1) < .03) & (Q[:, 2] > c[2]); N[bad] = V(0, 0, 1); top = Q[:, 2] > c[2] + .02; N[top & ((N * up).sum(1) < 0)] *= -1; m = Q[I].mean(1); f = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]]); wrong = (m[:, 2] > c[2] + .02) & ((f * (m - c)).sum(1) < 0); I[wrong] = I[wrong][:, ::-1]
    n = len(Q); s.P, s.N, s.C, s.W, s.I, s.U, s.K, s.X, s.k = [Q], [N], [C], [W], [I], [np.zeros((n, 2))], [np.full(n, 10)], [np.zeros((n, 3))], n; return s

if __name__ == '__main__':
    only = [n for a in sys.argv[sys.argv.index('--') + 1:] for n in a.split(',')] if '--' in sys.argv else []; want = lambda n: not only or n in only
    keys = dict(wLong='shino', wBob='shino', wTail='wom', mShort='man', mPart='fumi')
    for n, k in keys.items():
        if want(n): h = head_of(k); q = hair_of(n); q.write(n, (h,), .16, 1.); h.write(n + 'Head', (q,), 1., open_=1.)
    for n in ('wJacket', 'wCoat', 'mJacket', 'mCoat'):
        if want(n): outfit_of(n).write(n, (head_of('wom' if n[0] == 'w' else 'man'),), .35)
    for n in ('Vest', 'Pack', 'Phone', 'Hat'):
        for x in 'wm':
            if want(x + n): carried(x + n).write(x + n, (), .4)
    if want('bones'): json.dump(dict(bones=BONES, rest={x: {k: np.round(v, 4).tolist() for k, v in body(x).items()} for x in 'wm'}), open(OUT + '/people.json', 'w')); print({x: {k: body(x)[k].round(3).tolist() for k in ('pelvis', 'spine', 'chest', 'neck', 'head', 'uarmR', 'farmR', 'handR', 'thighR', 'shinR', 'footR', 'toeR')} for x in 'wm'})
