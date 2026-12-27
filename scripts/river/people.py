"""The people: two bodies with bones, five heads of hair, clothes and things to carry. blender -b --factory-startup -P people.py
Proportions measured on the adventure game they are drawn after: six and a half heads tall, more than half of it legs, narrow
waist, small hands and feet, a face with a pointed chin. Forward is +y; the arms hang a little away from the body, as the bones expect them."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import bpy, openvdb
from mathutils import Vector
from mathutils.bvhtree import BVHTree
SKIN, HAIR, TOP, INNER, LEGS, SHOES, TRIM, EXTRA, DARK, FACE = range(10)  # which of a person's colours
V = lambda *a: np.array(a, float)
# Beside the bones that a pose moves there are helpers, as in the rigs of such games: half joints that turn half as far as the limb
# (shoulder, elbow, hip, knee), so that a bend keeps its volume; twists that spread the roll of an arm along it; two bones a finger;
# and chains for what hangs: eight round the waist for a coat, three down the back and one before each ear for hair.
AROUND = 8
BONES = ('pelvis spine chest neck head uarmL farmL handL uarmR farmR handR thighL shinL footL toeL thighR shinR footR toeR clavL clavR '
         'uarmTL farmTL uarmTR farmTR hshL helL hhpL hknL hshR helR hhpR hknR ' + ' '.join(f'{f}{j}{k}' for k in 'LR' for f in ('th', 'f0', 'f1', 'f2', 'f3') for j in 'ab') + ' '
         + ' '.join(f'sk{i}{j}' for i in range(AROUND) for j in 'abc') + ' ' + ' '.join(f'hair{c}{j}' for c in 'ACB' for j in 'abc') + ' lockL lockR').split()
B = {k: i for i, k in enumerate(BONES)}

def fingers(a, t, side, w):
    """The joints of a hand: thumb and four fingers, a little bent, the palm towards the body."""
    g = 1. if w else 1.2; d = (t - a) / np.linalg.norm(t - a); y = V(0, 1, 0) - d * d[1]; y /= np.linalg.norm(y); n = np.cross(d, y) * side; n = n if n[0] * side < 0 else -n
    at = lambda u, v, z: a + (d * u + y * v + n * z) * g; out = {'th': [at(.016, .018, .004), at(.040, .038, .012), at(.066, .046, .018)]}
    for i, L in enumerate((.90, 1., .95, .76)): v = .0235 - i * .0155; c = .30 + .14 * i; out[f'f{i}'] = [at(.058, v * .92, .001), at(.090 * (.93 + .07 * L), v * 1.05, .001 + .012 * c), at(.090 + .024 * L, v * 1.08, .008 + .036 * c), at(.090 + .044 * L, v * 1.06, .016 + .066 * c)]
    return out

def skeleton(sex):
    w = sex == 'w'; J = {}
    J['pelvis'] = V(0, 0, .93) if w else V(0, 0, 1.01)
    J['spine'] = V(0, -.005, 1.03) if w else V(0, -.005, 1.12)
    J['chest'] = V(0, -.012, 1.14) if w else V(0, -.012, 1.25)
    J['neck'] = V(0, -.018, 1.335) if w else V(0, -.02, 1.475)
    J['head'] = V(0, .0, 1.405) if w else V(0, .0, 1.555)
    a = np.radians(71); d = V(np.cos(a), 0, -np.sin(a)); e = d + V(0, .10, 0); e /= np.linalg.norm(e)
    for s, k in ((-1, 'L'), (1, 'R')):
        m = V(s, 1, 1); sh = V(.137, -.018, 1.272) if w else V(.173, -.02, 1.398); u, f = (.245, .222) if w else (.285, .258)
        J['clav' + k] = V(.02, -.01, sh[2] + .01) * m; J['uarm' + k] = sh * m; J['farm' + k] = (sh + d * u) * m; J['hand' + k] = (sh + d * u + e * f) * m; J['tip' + k] = (sh + d * u + e * (f + (.15 if w else .175))) * m
        h = V(.080, 0, .895) if w else V(.092, 0, .975); kn = V(.076, .012, .485) if w else V(.092, .012, .525); an = V(.070, -.012, .085) if w else V(.090, -.012, .092)
        J['thigh' + k] = h * m; J['shin' + k] = kn * m; J['foot' + k] = an * m; J['toe' + k] = V(an[0], .098 if w else .118, .022) * m
        a_, t_ = J['hand' + k], J['tip' + k]
        for f, pts in fingers(a_, t_, s, w).items(): J[f + 'a' + k], J[f + 'b' + k], J[f + 'c' + k] = pts[0], pts[1], pts[-1]
        J['lock' + k] = J['head'] + V(.080 * s, .030, .125); J['lockEnd' + k] = J['lock' + k] + V(0, 0, -.19)
    top, low, flare, off = (1.03, .50, .088, .022) if w else (1.115, .58, .060, .020)
    for i in range(AROUND):
        an = i * 2 * np.pi / AROUND; x, y = np.sin(an), np.cos(an); m = (abs(x) ** 2.25 + abs(y) ** 2.25) ** (-1 / 2.25); rx, ry, cy = (.104 + off, .069 + off, .003) if w else (.129 + off, .082 + off, .004)
        for n, j in enumerate('abcd'): v = n / 3; J[f'sk{i}{j}'] = V(x * m * (rx + flare * v), cy + y * m * (ry + flare * v * .8) - .012 * v, top + (low - top) * v)
    c = J['head'] + V(0, -.105, .10)
    for n, x in (('A', -.075), ('C', 0), ('B', .075)):
        for j, (y, z) in zip('abcd', ((0, 0), (-.022, -.16), (-.030, -.33), (-.032, -.50))): J[f'hair{n}{j}'] = c + V(x * (1 - .15 * (z < -.2)), y + .018 * (x != 0), z)
    return J

class Part:
    """One thing worn, or one body: smooth surfaces and strips, each vertex tied to its bones."""
    def __init__(s, sex, q): s.J = skeleton(sex); s.w = sex == 'w'; s.q = q; s.P, s.N, s.C, s.W, s.I, s.k = [], [], [], [], [], 0
    def seg(s, bone):
        J = s.J; k = bone[-1]; w = s.w
        ends = {'pelvis': ('pelvis', 'spine', .115), 'spine': ('spine', 'chest', .10), 'chest': ('chest', 'neck', .12), 'neck': ('neck', 'head', .05), 'clav' + k: ('clav' + k, 'uarm' + k, .055), 'uarm' + k: ('uarm' + k, 'farm' + k, .045), 'farm' + k: ('farm' + k, 'hand' + k, .036),
                'hand' + k: ('hand' + k, 'tip' + k, .03), 'thigh' + k: ('thigh' + k, 'shin' + k, .075), 'shin' + k: ('shin' + k, 'foot' + k, .05), 'foot' + k: ('foot' + k, 'toe' + k, .04)}
        if bone == 'head': return J['head'], J['head'] + V(0, 0, .2), .1
        if bone.startswith('toe'): return J[bone], J[bone] + V(0, .07, 0), .035
        if bone[:2] in ('th', 'f0', 'f1', 'f2', 'f3') and len(bone) == 4: return J[bone], J[bone[:2] + ('b' if bone[2] == 'a' else 'c') + k], .010
        a, b, r = ends[bone]; return J[a], J[a] + (J[b] - J[a]) * (.40 if bone[:4] == 'hand' else 1), r
    def bind(s, P, bones, sharp=5.):
        """Each vertex follows the bones it is nearest to, four at the most."""
        if isinstance(bones, str): bones = [bones]
        D = np.zeros((len(P), len(BONES)))
        for b in bones:
            a, e, r = s.seg(b); t = np.clip(((P - a) @ (e - a)) / ((e - a) @ (e - a)), 0, 1)[:, None]; d = np.linalg.norm(P - a - t * (e - a), axis=1) / r
            v = 1 / (d + .12) ** sharp
            if b[:-1] in ('thigh', 'shin', 'foot', 'toe'): v *= smooth(-.022, .022, P[:, 0] * (1 if b[-1] == 'R' else -1))
            if b[:-1] in ('uarm', 'farm', 'hand', 'clav'): v *= P[:, 0] * (1 if b[-1] == 'R' else -1) > 0
            D[:, B[b]] = v
        cut = np.sort(D, 1)[:, -4][:, None]; D[D < cut] = 0; return s.help(P, D / (D.sum(1, keepdims=True) + 1e-12))
    def help(s, P, D):
        """Hands part of each limb's hold to its helpers."""
        J = s.J; D = D.copy()
        for k in 'LR':
            def half(over, under, h):
                o = sum(D[:, B[b]] for b in over); u = D[:, B[under]].copy(); m = 2 * np.minimum(o, u); D[:, B[h]] += m; D[:, B[under]] = u - m / 2; f = np.where(o > 0, (o - m / 2) / np.maximum(o, 1e-9), 1)
                for b in over: D[:, B[b]] *= f
            half(['uarm' + k], 'farm' + k, 'hel' + k); half(['chest', 'clav' + k], 'uarm' + k, 'hsh' + k); half(['pelvis', 'spine'], 'thigh' + k, 'hhp' + k); half(['thigh' + k], 'shin' + k, 'hkn' + k)
            for a, b, t0, t1, up in (('uarm', 'farm', .10, .85, True), ('farm', 'hand', .20, .95, False)):
                e = J[b + k] - J[a + k]; t = smooth(t0, t1, ((P - J[a + k]) @ e) / (e @ e)); w = D[:, B[a + k]].copy(); roll = 1 - t if up else t; D[:, B[a + 'T' + k]] += w * roll; D[:, B[a + k]] = w * (1 - roll)
        return D
    def add(s, P, N, slot, W, I, tone=1.):
        P = np.asarray(P, float); N = np.asarray(N, float); N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9); I = np.asarray(I, int).reshape(-1, 3)
        f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); wrong = (f * N[I].sum(1)).sum(1) < 0; I[wrong] = I[wrong][:, ::-1]
        if not isinstance(W, np.ndarray): W = s.bind(P, W)
        s.P.append(P); s.N.append(N); s.W.append(W); s.I.append(I + s.k); s.k += len(P); s.C.append(np.c_[np.broadcast_to(slot, len(P)), np.broadcast_to(tone, len(P))])
    def solid(s, f, lo, hi, cell, tris, slot, bones, sharp=5.):
        """The surface where f(points) is zero, in about so many triangles; slot may be a function of the points."""
        lo, hi = V(*lo), V(*hi); n = np.ceil((hi - lo) / cell).astype(int) + 1; X = np.stack(np.meshgrid(*[lo[i] + cell * np.arange(n[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        D = np.concatenate([f(x) for x in np.array_split(X, max(1, len(X) // 200000))]).reshape(n); g = openvdb.FloatGrid(1.); g.copyFromArray(np.clip(D, -.05, .05).astype('f4')); p, q = g.convertToQuads(isovalue=0.); p = p * cell + lo
        me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in p], [], [tuple(int(i) for i in f_) for f_ in q]); ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob)
        want = max(24, tris * s.q); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, want / (2 * len(q))); m.use_collapse_triangulate = True
        e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); P = np.array([v.co for v in e.vertices]); e.calc_loop_triangles(); I = np.array([t.vertices for t in e.loop_triangles]); bpy.data.objects.remove(ob)
        h = .0015; N = np.stack([f(P + np.eye(3)[j] * h) - f(P - np.eye(3)[j] * h) for j in range(3)], 1); P = P - N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9) * np.clip(f(P), -.004, .004)[:, None] * .7
        s.add(P, N, slot(P) if callable(slot) else slot, s.bind(P, bones, sharp), I)
    def loft(s, f, nu, nv, slot, W, closed=True, tone=1., out=None):
        """A strip or tube over f(u, v); W may be a function of (points, u, v)."""
        nu = max(4 if closed else 1, round(nu * (s.q ** .5))); nv = max(1, round(nv * (s.q ** .5))); u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); P = f(u.ravel(), v.ravel()); g = P.reshape(nv + 1, nu + 1, 3)
        du = np.gradient(g, axis=1); dv = np.gradient(g, axis=0)
        if closed: du[:, 0] = du[:, -1] = (g[:, 1] - g[:, -2])
        N = np.cross(du, dv).reshape(-1, 3); c = g.mean(1, keepdims=True).repeat(nu + 1, 1).reshape(-1, 3) if out is None else out; N *= np.where(((P - c) * N).sum(1) < 0, -1, 1)[:, None]
        I = [t for y in range(nv) for x in range(nu) for i in [y * (nu + 1) + x] for t in ((i, i + 1, i + nu + 2), (i, i + nu + 2, i + nu + 1))]
        s.add(P, N, slot, W(P, u.ravel(), v.ravel()) if callable(W) else W, I, tone)
    def cord(s, pts, r, slot, W, sides=7, flat=1.):
        """A round or flat band along points."""
        pts = np.array(pts, float); r = np.broadcast_to(np.array(r, float), len(pts)); T_ = np.gradient(pts, axis=0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True); mid = pts.mean(0); o = pts - mid; a = np.cross(T_, o); a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9; b = np.cross(a, T_); t = np.linspace(0, len(pts) - 1, len(pts))
        def f(u, v): i = v * (len(pts) - 1); L = lambda x: np.stack([np.interp(i, t, x[:, j]) for j in range(3)], 1); k = np.interp(i, t, r)[:, None]; return L(pts) + (L(a) * np.cos(u * 6.2832)[:, None] * flat + L(b) * np.sin(u * 6.2832)[:, None]) * k
        s.loft(f, sides, len(pts) - 1, slot, W)
    def one(s, bone, n): W = np.zeros((n, len(BONES))); W[:, B[bone]] = 1; return W
    def save(s, name, around=(), face=False):
        """Bakes how open each vertex is, then writes the model."""
        P, N, C, W, I = np.vstack(s.P), np.vstack(s.N), np.vstack(s.C), np.vstack(s.W), np.vstack(s.I); vs, fs = [], []
        for q in (s, *around): b = len(vs); vs += [Vector(p) for p in np.vstack(q.P)]; fs += [tuple(int(k) + b for k in t) for t in np.vstack(q.I)]
        tree = BVHTree.FromPolygons(vs, fs, epsilon=0.); n = 40; u = (np.arange(n) + .5) / n; f = np.arange(n) * 2.39996; L = np.c_[np.sqrt(u) * np.cos(f), np.sqrt(u) * np.sin(f), np.sqrt(1 - u)]; A = np.ones(len(P))
        for i, (p, m) in enumerate(zip(P, N)):
            a = np.cross(m, [0, 0, 1.] if abs(m[2]) < .9 else [1., 0, 0]); a /= np.linalg.norm(a); w = L @ np.array([a, np.cross(m, a), m]); o = Vector(p + m * .006)
            A[i] = 1 - sum((1 - t / .5) for t in (tree.ray_cast(o, Vector(d), .5)[3] for d in w) if t is not None) / n
        order = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, order, 1); w /= w.sum(1, keepdims=True); w = np.round(w * 255).astype(int); w[:, 0] += 255 - w.sum(1)
        np.savez(f'{OUT}/mesh/{name}.npz', pos=P.astype('f4'), nor=N.astype('f4'), data=np.c_[C[:, 0] * 20, np.clip(A * 255, 0, 255), np.clip(C[:, 1] * 200, 0, 255), np.zeros(len(P))].astype('u1'), index=I.astype('u4').ravel(), uv=np.zeros((len(P), 2), 'f4'), skin=np.c_[order, w].astype('u1'))
        print(name, len(P), len(I), 'open', A.mean().round(2), flush=True)

# --- Shapes ---------------------------------------------------------------------------------------
def smin(k, *d):
    r = d[0]
    for x in d[1:]: h = np.clip(k - np.abs(r - x), 0, k) / k; r = np.minimum(r, x) - h * h * k * .25
    return r
def curve(keys, t):
    """A smooth line through (place, value, ...) rows."""
    K = np.array(keys, float); i = np.clip(np.searchsorted(K[:, 0], t) - 1, 0, len(K) - 2); h = K[i + 1, 0] - K[i, 0]; u = np.clip((t - K[i, 0]) / h, 0, 1)[:, None]; M = np.gradient(K[:, 1:], K[:, 0], axis=0)
    return (2 * u ** 3 - 3 * u ** 2 + 1) * K[i, 1:] + (u ** 3 - 2 * u ** 2 + u) * h[:, None] * M[i] + (3 * u ** 2 - 2 * u ** 3) * K[i + 1, 1:] + (u ** 3 - u ** 2) * h[:, None] * M[i + 1]
def stack(keys, up=0., lo=None, hi=None):
    """An upright shape: rows of height, half width, front, back. Cut flat at lo and hi."""
    a, b = keys[0][0], keys[-1][0]
    def f(X):
        v = curve(keys, X[:, 2]) ; rx, fr, bk = np.maximum(v[:, 0], .004) + up, v[:, 1] + up, v[:, 2] - up; c = np.where(True, (fr + bk) / 2, 0); ry = np.maximum((fr - bk) / 2, .004)
        x, y = np.abs(X[:, 0]) / rx, np.abs(X[:, 1] - c) / ry; d = ((x ** 2.25 + y ** 2.25 + 1e-9) ** (1 / 2.25) - 1) * np.minimum(rx, ry); return np.maximum(d, np.maximum((a if lo is None else lo) - X[:, 2], X[:, 2] - (b if hi is None else hi)))
    return f
def limb(pts, r, flat=1., axis=(1., 0, 0)):
    """A limb through points, each with a radius; flat squeezes it along the axis."""
    pts = np.array(pts, float); r = np.array(r, float); ax = V(*axis)
    def f(X):
        out = np.full(len(X), 9.)
        for a, b, p, q in zip(pts[:-1], pts[1:], r[:-1], r[1:]):
            e = b - a; t = np.clip((X - a) @ e / (e @ e), 0, 1); v = X - a - t[:, None] * e
            if flat != 1: v = v + (v @ ax)[:, None] * ax * (1 / flat - 1)
            out = np.minimum(out, np.linalg.norm(v, axis=1) - (p + (q - p) * t))
        return out
    return f
def egg(c, r):
    c, r = V(*c), V(*r); return lambda X: (np.linalg.norm((X - c) / r, axis=1) - 1) * r.min()
def fine(pts, r, n=9):
    t = np.linspace(0, len(pts) - 1, n); K = np.c_[np.arange(len(pts)), np.array(pts), r]; q = curve(K, t); return q[:, :3], q[:, 3]

def torso(s):
    """Rows of height, half width, front, back, for the bare body."""
    if s.w: return [(.80, .110, .070, -.095), (.87, .135, .074, -.112), (.93, .138, .077, -.108), (.99, .120, .078, -.080), (1.05, .099, .072, -.064), (1.10, .098, .074, -.066), (1.16, .112, .082, -.080), (1.22, .120, .082, -.090), (1.265, .118, .064, -.088), (1.300, .092, .040, -.074), (1.328, .056, .026, -.056), (1.36, .036, .022, -.046)]
    return [(.88, .118, .076, -.092), (.95, .144, .084, -.112), (1.01, .146, .086, -.106), (1.08, .132, .084, -.084), (1.15, .126, .084, -.074), (1.22, .138, .092, -.086), (1.30, .158, .102, -.104), (1.37, .164, .098, -.110), (1.41, .150, .074, -.104), (1.445, .112, .046, -.086), (1.478, .064, .032, -.066), (1.51, .046, .028, -.056)]
def bust(s, up=0.): return [egg((x * .052, .058, 1.205), (.054 + up, .038 + up, .054 + up)) for x in (-1, 1)] if s.w else [egg((x * .070, .066, 1.345), (.078 + up, .036 + up, .058 + up)) for x in (-1, 1)]
ARMS = ['clavL', 'uarmL', 'farmL', 'handL', 'clavR', 'uarmR', 'farmR', 'handR']; TRUNK = ['pelvis', 'spine', 'chest']; LEG = ['thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']

def head(s):
    """The face is almost flat from the front and all chin from the side; only the tip of a nose."""
    c = s.J['head']; k = 1.0 if s.w else 1.03; jaw = 1. if s.w else 1.12; long = 1. if s.w else 1.045
    rows = [(0, .010, .076, .052), (.006, .024 * jaw, .082, .030), (.018, .040 * jaw, .085, .006), (.036, .056 * jaw, .085, -.022), (.058, .0695 * (1 + (jaw - 1) * .5), .084, -.055), (.085, .079, .082, -.080), (.115, .0835, .083, -.096), (.150, .083, .080, -.101), (.180, .073, .068, -.092), (.205, .052, .043, -.066), (.222, .022, .012, -.030), (.226, .006, -.004, -.014)]
    f0 = stack([(c[2] + (z - .008) * long, a * k, b * k, d * k) for z, a, b, d in rows]); nose = limb([(0, .078 * k, c[2] + .076 * long), (0, .0905 * k, c[2] + .0605 * long)], [.004, .0052])
    def f(X):
        X = X - V(0, c[1], 0); z = (X[:, 2] - c[2]) / long; ax = np.abs(X[:, 0]); d = f0(X); front = smooth(.03, .06, X[:, 1])
        d = d + front * (.0035 * np.exp(-((ax - .036) / .020) ** 2 - ((z - .092) / .017) ** 2) - .0014 * np.exp(-(ax / .012) ** 2 - ((z - .030) / .006) ** 2) + .0012 * np.exp(-(ax / .016) ** 2 - ((z - .040) / .003) ** 2))
        return smin(.012, d, nose(X))
    hi = c + V(.12, .13, .25); s.solid(f, c - V(.12, .12, .02), hi, .0045, 2600, lambda P: np.where((P[:, 1] > .028) & (P[:, 2] < c[2] + .19), FACE, SKIN), 'head')
    for x in (-1, 1): s.solid(smin and (lambda X, x=x: smin(.006, egg((x * .086 * k, -.012, c[2] + .083), (.0085, .019, .029))(X), egg((x * .084 * k, -.002, c[2] + .060), (.007, .010, .013))(X))), c + V(x * .086 - .03, -.05, .03), c + V(x * .086 + .03, .03, .13), .004, 200, SKIN, 'head')
    n = s.J['neck']; r = .036 if s.w else .050; s.solid(limb([n + V(0, -.012, -.055), n + V(0, -.004, 0), c + V(0, .008, .03)], [r * 1.22, r * 1.05, r]), n - V(.1, .12, .13), c + V(.1, .1, .10), .007, 420, SKIN, ['chest', 'neck', 'head'], 3.)
def hands(s):
    for k, x in (('L', -1), ('R', 1)):
        a, t = s.J['hand' + k], s.J['tip' + k]; d = (t - a) / np.linalg.norm(t - a); y = V(0, 1, 0) - d * d[1]; y /= np.linalg.norm(y); n = np.cross(d, y) * x; n = n if n[0] * x < 0 else -n; g = 1. if s.w else 1.2
        at = lambda u, v, w: a + (d * u + y * v + n * w) * g
        fs = [limb([at(-.03, 0, 0), at(.006, 0, 0), at(.035, .002, .002), at(.066, .002, .002)], [.0215 * g, .019 * g, .0255 * g, .0245 * g], .52, n), limb([at(.016, .018, .004), at(.040, .038, .012), at(.066, .046, .018)], [.0115 * g, .0092 * g, .0066 * g])]
        for i, L in enumerate((.90, 1., .95, .76)): v = .0235 - i * .0155; c = .30 + .14 * i; fs.append(limb([at(.058, v * .92, .001), at(.090 * (.93 + .07 * L), v * 1.05, .001 + .012 * c), at(.090 + .024 * L, v * 1.08, .008 + .036 * c), at(.090 + .044 * L, v * 1.06, .016 + .066 * c)], [.0088 * g, .0078 * g, .0070 * g, .0054 * g]))
        s.solid(lambda X: smin(.007, *[f(X) for f in fs]), np.minimum(a, t) - .055, np.maximum(a, t) + .055, .0036, 1150, SKIN, ['farm' + k, 'hand' + k] + [f + j + k for f in ('th', 'f0', 'f1', 'f2', 'f3') for j in 'ab'], 6.)
def sleeves(s, up, r=None, end=1., cuff=TRIM):
    r = r or ((.040, .040, .036, .033) if s.w else (.047, .049, .044, .040)); out = []
    for k in 'LR':
        a, e, h = s.J['uarm' + k], s.J['farm' + k], s.J['hand' + k]; b = e + (h - e) * end; p, q = fine([a, (a + e) / 2, e, (e + b) / 2, b], [r[0] + up, r[1] + up, r[2] + up, r[2] + up * 1.5, r[3] + up * 1.6]); w = (h - e) / np.linalg.norm(h - e); f = limb(p, q); out.append(lambda X, f=f, b=b, w=w: np.maximum(f(X), (X - b) @ w))
        if cuff is not None: o = np.cross(w, V(0, 1, 0)); o /= np.linalg.norm(o); y = np.cross(o, w); R_ = q[-1] + .003; s.loft(lambda u, v, b=b, w=w, o=o, y=y, R_=R_: b + (v[:, None] * .034 - .030) * w + (o * np.cos(u * 6.2832)[:, None] + y * np.sin(u * 6.2832)[:, None]) * (R_ * (1 - .55 * (v > .99)))[:, None], 16, 4, cuff, ['farm' + k])
    return out
def ring(s, z, up, tall, slot, bones=TRUNK, turn=1., start=0., rows=None, n=36, tone=1.):
    """A band round the body at a height."""
    rows = rows or torso(s)
    def f(u, v):
        a = start + u * 6.2832 * turn; zz = z + (v - .5) * tall; q = curve(rows, zz); rx, ry, c = q[:, 0] + up, (q[:, 1] - q[:, 2]) / 2 + up, (q[:, 1] + q[:, 2]) / 2; x, y = np.sin(a), np.cos(a); m = (np.abs(x) ** 2.25 + np.abs(y) ** 2.25) ** (-1 / 2.25); return np.c_[x * m * rx, c + y * m * ry, zz]
    s.loft(f, n, 3, slot, bones, tone=tone)
def trousers(s, up=.006, r=None, end=.10):
    r = r or ((.075, .061, .049, .050, .042, .041) if s.w else (.090, .078, .064, .064, .060, .060)); fs = [stack(torso(s), up, hi=s.J['spine'][2] + .02)]
    for k in 'LR':
        a, b, c = s.J['thigh' + k], s.J['shin' + k], s.J['foot' + k].copy(); c[2] = end; m = 1 if k == 'R' else -1
        p, q = fine([a + V(0, -.012, 0), (a + b) / 2 + V(.004 * m, .008, 0), b, b * .62 + c * .38 + V(0, -.014, 0), b * .2 + c * .8, c], [x + up for x in r], 14); f = limb(p, q); fs.append(lambda X, f=f: np.maximum(f(X), end - X[:, 2]))
    s.solid(lambda X: smin(.03, fs[0](X), np.minimum(fs[1](X), fs[2](X))), (-.24, -.20, end - .02), (.24, .18, s.J['spine'][2] + .05), .0095, 2700, LEGS, ['pelvis', 'spine', 'thighL', 'shinL', 'thighR', 'shinR'])
def shoes(s, tall=.0, slot=SHOES, heel=.0):
    for k in 'LR':
        a = s.J['foot' + k]; x = a[0]; m = 1 if k == 'R' else -1; g = 1. if s.w else 1.17; q = lambda y, z, dx=0.: V(x + dx * m, a[1] + y * g, z)
        up_ = [limb([q(-.028, .042), q(.030, .046, .002), q(.090, .034, .004), q(.128, .026, .002)], [.034 * g, .035 * g, .031 * g, .022 * g]), limb([q(-.006, .05), q(-.004, .10 + tall * .5), q(-.006 * (tall > 0), .11 + tall)], [.036 * g, .037 * g if not tall else .044 * g, .040 * g if not tall else .055 * g])]
        s.solid(lambda X: np.maximum(np.maximum(smin(.022, up_[0](X), up_[1](X)), .014 - X[:, 2]), X[:, 2] - .11 - tall), q(-.09, 0) - V(.08, 0, .01), q(.17, .13 + tall) + V(.08, 0, 0), .0065, 900, slot, ['shin' + k, 'foot' + k, 'toe' + k], 6.)
        sole = limb([q(-.034, .012), q(.03, .012, .001), q(.092, .012, .004), q(.126, .013, .002)], [.036 * g, .034 * g, .035 * g, .026 * g]); s.solid(lambda X: np.maximum(np.maximum(sole(X), X[:, 2] - .021), .001 - X[:, 2]), q(-.09, -.01) - V(.08, 0, 0), q(.18, .04) + V(.08, 0, 0), .0065, 420, TRIM if not tall else DARK, ['foot' + k, 'toe' + k], 6.)
def open_front(s, wide, top, low): return lambda X: np.where(X[:, 1] > 0, np.abs(X[:, 0]) - wide * smooth(low, top, X[:, 2]) - .0, .2)
def edges(s, f, wide, top, low, slot, r=.0065):
    """The two edges of an open jacket: a band laid on the cloth f."""
    z = np.linspace(low, top, 12); x = wide * smooth(low, top, z)
    for m in (-1, 1):
        pts = []
        for a, b in zip(x, z):
            y = np.linspace(.2, -.05, 200); d = f(np.c_[np.full(200, a * m), y, np.full(200, b)]); i = np.argmax(d < 0); pts.append((a * m, y[i] - .002, b))
        s.cord(pts, r, slot, TRUNK, 6)
def collar(s, up, slot, r=None, tall=.05, lean=.012, gap=.55):
    n = s.J['neck']; r = r or (.052 if s.w else .071)
    f = lambda u, v: np.c_[np.sin(gap + u * (6.2832 - 2 * gap)) * (r + up + lean * v), n[1] + .002 + np.cos(gap + u * (6.2832 - 2 * gap)) * (r * 1.02 + up + lean * v) - .010 * v, n[2] - .022 + tall * v + .028 * (1 - np.cos(gap + u * (6.2832 - 2 * gap))) * .5]
    s.loft(f, 26, 4, slot, ['chest', 'neck'], closed=False, out=np.array([0, n[1], n[2]])); s.loft(lambda u, v: f(u, v) * V(.93, 1, 1) + V(0, .001, -.001), 26, 4, slot, ['chest', 'neck'], closed=False, tone=.8, out=np.array([0, n[1] - .0, n[2]]))
def fall(s, top, low, flare, slot, gap=0., pleats=0, deep=.0, n=60, off=.024, tone=1.):
    """Cloth that hangs from the waist: a skirt, or the tails of a coat; it follows the two nearest chains by its angle and their links by its height."""
    rows = torso(s); q = curve(rows, np.array([top]))[0]; rx, ry, cy = q[0] + off, (q[1] - q[2]) / 2 + off, (q[1] + q[2]) / 2
    def f(u, v):
        a = gap * (1 + .5 * v) + u * (6.2832 - 2 * gap * (1 + .5 * v)); z = top + (low - top) * v; b = curve(rows, np.maximum(z, rows[0][0])); hug = np.maximum(b[:, 0] + off, rx) ; k = flare * v ** .9 + deep * v * (np.abs(((u * pleats) % 1) - .5) * 2 - .5 if pleats else .5 * np.sin(a * 5 + .6))
        return np.c_[np.sin(a) * (np.maximum(rx + flare * v, hug) + k * .4), cy + np.cos(a) * (np.maximum(ry + flare * v * .8, (b[:, 1] - b[:, 2]) / 2 + off) + k * .5) - .012 * v, z]
    def W(P, u, v):
        w = np.zeros((len(P), len(BONES))); z0, z1 = s.J['sk0a'][2], s.J['sk0d'][2]; h = np.clip((z0 - P[:, 2]) / (z0 - z1) * 3, 0, 3); a = np.arctan2(P[:, 0] / rx, (P[:, 1] - cy) / ry) / (2 * np.pi) * AROUND % AROUND; i = np.floor(a).astype(int); f_ = a - i; r_ = np.arange(len(P))
        link = [np.clip(1.5 - h, 0, 1) * smooth(.05, .5, h), np.clip(1 - np.abs(h - 1.5), 0, 1), np.clip(h - 1.5, 0, 1)]
        for n, l in enumerate(link):
            for c, q in ((i % AROUND, 1 - f_), ((i + 1) % AROUND, f_)): w[r_, B['sk0a'] + c * 3 + n] += l * q
        w[:, B['pelvis']] = np.clip(1 - w.sum(1), 0, 1); cut = np.sort(w, 1)[:, -4][:, None]; w[w < cut] = 0; return w / w.sum(1, keepdims=True)
    s.loft(f, n, 12, slot, W, closed=gap == 0, tone=tone, out=None if gap == 0 else np.array([0, cy, low - .3]) * 0 + np.array([0, cy, (top + low) / 2]))

# --- What they wear -------------------------------------------------------------------------------
def tops(s, up, low, slot, V_=None, blouse=0., tris=3000):
    fs = [stack([(z, a + (blouse * np.exp(-((z - low - .05) / .05) ** 2)), b + blouse * np.exp(-((z - low - .05) / .05) ** 2), c - blouse * np.exp(-((z - low - .05) / .05) ** 2)) for z, a, b, c in torso(s)], up, lo=low, hi=s.J['neck'][2] + .012), *bust(s, up)]; arm = sleeves(s, up)
    top = s.J['uarmR'][2]
    def base2(X): return smin(.012 + .030 * smooth(top - .10, top - .02, X[:, 2]), smin(.03, *[f(X) for f in fs]), np.minimum(arm[0](X), arm[1](X)))
    f = base2
    if V_: g = open_front(s, *V_); f = lambda X: np.maximum(base2(X), -g(X))
    h = s.J['handR']; s.solid(f, (-h[0] - .06, -.20, min(low, h[2]) - .03), (h[0] + .06, .20, s.J['neck'][2] + .05), .0085, tris, slot, TRUNK + ['neck'] + ARMS[:3] + ARMS[4:7]); return base2
def shirt(s, slot=INNER, up=.004, low=-.06): fs = [stack(torso(s), up, lo=s.J['spine'][2] + low), *bust(s, up)]; s.solid(lambda X: smin(.03, *[f(X) for f in fs]), (-.21, -.16, s.J['spine'][2] - .08), (.21, .16, s.J['neck'][2] + .04), .010, 1100, slot, TRUNK + ['neck'])
def outfit(name, q):
    s = Part('w' if name[0] == 'w' else 'm', q); hands(s)
    if name == 'wJacket':   # a short jacket, high trousers, trainers
        shirt(s); low = .985; f = tops(s, .012, low, TOP, (.040, 1.33, 1.08), .012); ring(s, low + .012, .020, .034, TRIM); edges(s, f, .040, 1.315, low + .03, TRIM); collar(s, .012, TOP); trousers(s); ring(s, .975, .012, .03, DARK); shoes(s)
    if name == 'wCoat':     # a long coat over a pleated skirt, tights and boots
        shirt(s, low=.01); low = .99; f = tops(s, .011, low, TOP, (.046, 1.33, 1.02)); edges(s, f, .046, 1.315, low + .01, TRIM); collar(s, .014, TOP, tall=.058, lean=.020); ring(s, 1.035, .016, .036, DARK)
        trousers(s, -.006, (.074, .060, .047, .047, .036, .034)); fall(s, 1.03, .70, .040, EXTRA, 0., 20, .010, 80, .008); fall(s, 1.035, .50, .088, TOP, .38, 0, .022, 56); fall(s, 1.034, .503, .081, TRIM, .385, 0, .022, 40, .018, tone=.85); shoes(s, .20)
    if name == 'mJacket':   # an open jacket, straight trousers
        shirt(s); low = 1.00; f = tops(s, .014, low, TOP, (.050, 1.47, 1.12), .010); ring(s, low + .014, .021, .038, TRIM); edges(s, f, .050, 1.455, low + .03, TRIM, .008); collar(s, .014, TOP, tall=.055); trousers(s); shoes(s)
    if name == 'mCoat':     # a coat to the knee, tapered trousers, boots
        shirt(s, low=.0); low = 1.08; f = tops(s, .014, low, TOP, (.056, 1.47, 1.06)); edges(s, f, .056, 1.455, low + .01, TRIM, .008); collar(s, .016, TOP, tall=.066, lean=.022); ring(s, 1.115, .019, .036, DARK)
        trousers(s, -.006, (.086, .074, .058, .056, .046, .044)); fall(s, 1.115, .58, .060, TOP, .32, 0, .020, 56, .030); fall(s, 1.114, .583, .053, TRIM, .325, 0, .020, 40, .024, tone=.85); shoes(s, .16)
    return s
def vest(sex, q):
    """A life jacket: three puffed rows with two belts."""
    s = Part(sex, q); lo, hi = (1.00, 1.30) if s.w else (1.09, 1.43); fs = [stack(torso(s), .042, lo=lo, hi=hi), *bust(s, .038)]; a = s.J['uarmR']
    def f(X):
        d = smin(.03, *[g(X) for g in fs]) + .007 * np.abs(np.sin((X[:, 2] - lo) / (hi - lo) * np.pi * 3.)) ** .4 * -1 + .007; Y = np.abs(X[:, 0]); hole = np.hypot((Y - a[0] - .035) , (X[:, 2] - a[2] + .03) * .8) - (.082 if s.w else .10); neck = np.hypot(Y, (X[:, 1] - .03) * .8) - (.070 if s.w else .088) - .25 * np.maximum(0, X[:, 2] - hi + .05); slit = np.where(X[:, 1] > 0, Y - .004, .2)
        return np.maximum(np.maximum(d, -hole), np.maximum(-neck - 9 * np.maximum(0, hi - .10 - X[:, 2]), np.maximum(-slit, np.maximum(lo - X[:, 2], X[:, 2] - hi))))
    s.solid(f, (-.26, -.20, lo - .02), (.26, .20, hi + .03), .0085, 2200, EXTRA, TRUNK); [ring(s, z, .049, .024, DARK) for z in np.linspace(lo, hi, 7)[[2, 4]] - .0]; return s
def pack(sex, q):
    s = Part(sex, q); z = 1.17 if s.w else 1.29; y = -.165 if s.w else -.19
    def f(X): v = np.abs(X - V(0, y, z)) - V(.105, .036, .145); return np.linalg.norm(np.maximum(v, 0), axis=1) + np.minimum(v.max(1), 0) - .035
    def g(X): v = np.abs(X - V(0, y - .065, z - .055)) - V(.075, .012, .060); return np.linalg.norm(np.maximum(v, 0), axis=1) + np.minimum(v.max(1), 0) - .022
    s.solid(lambda X: smin(.012, f(X), g(X)), (-.18, y - .14, z - .22), (.18, y + .10, z + .22), .0095, 900, EXTRA, ['chest'])
    fs = [stack(torso(s), .014), *bust(s, .014)]; arm = [limb([s.J['uarm' + k], s.J['farm' + k]], [.055 if s.w else .068] * 2) for k in 'LR']; top = s.J['uarmR'][2]; body = lambda X: smin(.05, smin(.03, *[h(X) for h in fs]), np.minimum(arm[0](X), arm[1](X)))
    for m in (-1, 1):  # each strap lies on the coat, from the back over the shoulder to under the arm
        pts = []; c = V(0, -.015, top - .10)
        for t in np.linspace(0, 1, 20):
            a = np.pi * (1.12 - 1.40 * t); x = m * ((.078 if s.w else .102) + .030 * smooth(.6, 1, t)); d = V(0, np.cos(a), np.sin(a)); u = np.linspace(.34, .02, 160); X = c + V(x, 0, 0) + u[:, None] * d; i = np.argmax(body(X) < 0); pts.append(X[i] + d * .003)
        s.cord(pts, .013, DARK, ['chest', 'spine', 'clavL', 'clavR'], 6)
    return s
def phone(sex, q):
    s = Part(sex, q); a, t = s.J['handR'], s.J['tipR']; d = (t - a) / np.linalg.norm(t - a); y = V(0, 1, 0) - d * d[1]; y /= np.linalg.norm(y); n = np.cross(d, y); n = n if n[0] < 0 else -n; c = a + d * .092 + n * .026 + y * .006
    def f(X): v = np.abs(np.c_[(X - c) @ d, (X - c) @ y, (X - c) @ n]) - V(.070, .032, .001); return np.linalg.norm(np.maximum(v, 0), axis=1) - .004
    s.solid(f, c - .1, c + .1, .004, 200, DARK, 'handR'); return s
def hat(sex, q):
    s = Part(sex, q); c = s.J['head'] + V(0, -.010, .150); prof = np.array([(.0, .108), (.06, .104), (.098, .088), (.112, .045), (.113, .0), (.0, -.022), (.0, -.040)][::1])
    rows = np.array([(.002, .112), (.055, .107), (.090, .092), (.108, .050), (.111, .0)]); s.loft(lambda u, v: c + np.c_[np.sin(u * 6.2832) * np.interp(v, np.linspace(0, 1, 5), rows[:, 1]) * .98, np.cos(u * 6.2832) * np.interp(v, np.linspace(0, 1, 5), rows[:, 1]) * 1.10, np.interp(v, np.linspace(0, 1, 5), rows[:, 0])], 30, 12, INNER, 'head', out=c)
    s.loft(lambda u, v: c + np.c_[np.sin(u * 6.2832) * (.110 + .058 * v), np.cos(u * 6.2832) * (.122 + .058 * v), .004 - .052 * v ** 1.2], 34, 4, INNER, 'head', out=c - V(0, 0, .3)); return s

# --- Hair: broad locks that end in a point ---------------------------------------------------------
class Hair(Part):
    def chains(s, P, up, down, only=None):
        """Long hair follows the chains down the back, between two of them by where it hangs."""
        w = np.zeros((len(P), len(BONES))); J = s.J; z = P[:, 2]; j = [J['hairC' + i][2] for i in 'abc']; a0 = smooth(j[0] + up, j[0] + down, z); a1 = smooth(j[1] + .06, j[1] - .06, z); a2 = smooth(j[2] + .06, j[2] - .06, z); x = np.clip(P[:, 0] / .075, -1, 1)
        for c, q in (('A', np.maximum(0, -x)), ('C', 1 - np.abs(x)), ('B', np.maximum(0, x))):
            if only: q = np.full(len(P), float(c == only))
            for i, l in zip('abc', (a0 * (1 - a1), a0 * a1 * (1 - a2), a0 * a1 * a2)): w[:, B[f'hair{c}{i}']] = l * q
        w[:, B['head']] = 1 - a0; return w
    def cap(s, up=.011, brow=.168, nape=.045):
        c = s.J['head']; k = 1. if s.w else 1.03
        def f(X):
            X = X - c; z = X[:, 2]; d = egg((0, -.010, .118), ((.0835 + up) * k, (.094 + up) * k, .112 + up))(X); edge = brow - .105 * smooth(.055, -.01, X[:, 1]) - (.105 - nape) * 0; edge = np.where(X[:, 1] < -.02, nape, edge); return np.maximum(d, (edge - z) * .8)
        s.solid(f, c - V(.13, .13, .02), c + V(.13, .13, .26), .006, 900, HAIR, 'head')
    def lock(s, at, to, wide, thick=.011, end=0., lift=.010, curl=0., follow=False, n=9, twist=0.):
        """From one place on the skull (turn from the front, height) to another, lying on it, then end metres down past it."""
        c = s.J['head'] + V(0, -.010, .118); k = 1. if s.w else 1.03; t = np.linspace(0, 1, n); a = np.radians(at[0]) + (np.radians(to[0] - at[0])) * t ** 1.1; h = np.radians(at[1] + (to[1] - at[1]) * t); R_ = V(.0835, .094, .112) * k + .010 + lift
        p = c + np.c_[np.sin(a) * np.cos(h), np.cos(a) * np.cos(h), np.sin(h)] * (R_ + .006 * np.sin(np.pi * t)[:, None])
        if end:
            m = max(1, round(end / .045)); e = np.linspace(0, 1, m + 1)[1:]; o = V(np.sin(a[-1]), np.cos(a[-1]), 0); down = p[-1] + np.c_[np.outer(e, o * curl)][:, :3] + np.outer(np.sin(e * 3.0) * .012 * min(1, end / .12), o) - np.outer(e * end, V(0, 0, 1)); p = np.vstack([p, down])
        T_ = np.gradient(p, axis=0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True); O = p - (c - V(0, 0, 0)); O[:, 2] *= .35; O -= (O * T_).sum(1, keepdims=True) * T_; O /= np.linalg.norm(O, axis=1, keepdims=True); S_ = np.cross(T_, O); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; L /= L[-1]
        def f(u, v):
            I_ = lambda x: np.stack([np.interp(v, L, x[:, j]) for j in range(3)], 1); w = wide * (np.minimum(1, .55 + 1.6 * v) * (1 - np.clip((v - .42) / .58, 0, 1) ** 1.9)) + .0006; q = u * 6.2832; h_ = thick * (.35 + .65 * np.sin(np.pi * np.clip(v * .9 + .1, 0, 1)) ** .7); return I_(p) + I_(S_) * (np.cos(q) * w)[:, None] + I_(O) * (np.sin(q) * h_ - .25 * (np.cos(q) ** 2) * wide * .35)[:, None]
        def W(P, u, v):
            w = np.zeros((len(P), len(BONES)))
            if not follow:
                side = 'R' if p[-1][0] > 0 else 'L'; hold = smooth(.0, -.09, P[:, 2] - s.J['lock' + side][2]) * (end > .07); w[:, B['lock' + side]] = hold; w[:, B['head']] = 1 - hold; return w
            return s.chains(P, .02, -.08)
        b = len(s.P); s.loft(f, 8, len(p) + 1, HAIR, W); o = s.P[b] - c; o[:, 2] *= .5; o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-9; s.N[b] = s.N[b] * .55 + o * .45; s.N[b] /= np.linalg.norm(s.N[b], axis=1, keepdims=True); s.C[b][:, 1] = np.random.default_rng(int(abs(at[0] * 7 + to[0] * 3 + to[1]) * 10)).uniform(.92, 1.08) 
def hair(name, q):
    s = Hair('w' if name[0] == 'w' else 'm', q); s.cap(); L = s.lock; r = np.random.default_rng(len(name) * 7 + ord(name[1])); g = lambda a: r.uniform(-a, a)
    if name[0] == 'w':  # a fringe in five points that lets the eyes free, and a lock before each ear
        for a, b, h, w in ((-6, -46, 3, .019), (-2, -27, -3, .019), (3, -8, -7, .018), (8, 13, -4, .018), (13, 33, 1, .019), (18, 50, 5, .018)): L((a, 80), (b, h), w, .010, lift=.006)
    if name == 'wLong':
        for m in (-1, 1): L((m * 30, 74), (m * 66, 0), .021, .011, .13, curl=.004); L((m * 40, 74), (m * 84, 0), .024, .012, .20, lift=.012, curl=.012)
        for a in np.linspace(100, 260, 9): L((a, 78), (a + g(4), -8 + g(4)), .031, .014, .40 + .10 * np.sin(np.radians(a - 90)) + g(.03), .010, .020, True, 8)
        for a in np.linspace(120, 240, 5): L((a, 82), (a + g(6), 0), .034, .016, .46 + g(.03), .016, .030, True, 8)
        L((-4, 88), (-52, 66), .006, .004, lift=.040, n=7)
    if name == 'wBob':
        for m in (-1, 1): L((m * 30, 74), (m * 64, -4), .024, .012, .075, curl=-.004); L((m * 40, 74), (m * 84, -6), .028, .014, .085, lift=.014, curl=-.012)
        for a in np.linspace(100, 260, 9): L((a, 80), (a + g(5), -14 + g(5)), .031, .015, .065 + g(.012), .014, -.010)
        for a in np.linspace(90, 270, 7): L((a, 84), (a + g(8), -2 + g(8)), .032, .015, .03, .021, .010)
    if name == 'wTail':
        for m in (-1, 1): L((m * 30, 74), (m * 66, -2), .017, .010, .12, curl=.006); L((m * 50, 66), (m * 150, 28), .030, .012, lift=.009)
        for a in np.linspace(112, 248, 7): L((a, -20), (a * .55 + 81, 40), .028, .012, lift=.008)
        for a in (-60, -30, 0, 30, 60): L((a, 82), (180 + a * .35, 48), .032, .012, lift=.010)
        c = s.J['head'] + V(0, -.112, .195); s.cord([c + V(np.cos(t) * .020, 0, np.sin(t) * .020) for t in np.linspace(0, 6.2832, 9)], .009, TRIM, 'head', 6)
        for k in range(7):
            a = k * .9; o = V(np.cos(a) * .024, -.018 + np.sin(a) * .018, 0); t = np.linspace(0, 1, 13)[:, None]; p = c + o * np.sin(np.pi * np.clip(t * 1.05, 0, 1)) ** .6 * 1.6 + V(0, -.075, 0) * np.sin(t * 1.9) + V(0, 0, .035) * np.sin(t * 5.) * (1 - t) - V(0, 0, .50 + g(.05)) * t ** 1.25; rr = .021 * np.sin(np.pi * (t[:, 0] * .93 + .06)) ** .6 + .001
            s.cord(p, rr, HAIR, lambda P, u, v: s.chains(P, .09, -.02, 'C'), 7)
    if name == 'mShort':  # layered and tousled, short at the nape
        for a, b, h, w in ((14, -58, -2, .017), (10, -42, 0, .018), (6, -26, 6, .017), (4, -9, 0, .017), (4, 9, 7, .016), (8, 25, 0, .017), (12, 41, 4, .017), (18, 56, 0, .016)): L((a, 80), (b, h), w, .011, lift=.007 + .005 * (abs(b) % 3))
        for a, b, h in ((20, -34, 8), (16, 2, 12), (24, 34, 6)): L((a, 86), (b, h), .021, .013, lift=.019)
        for m in (-1, 1): L((m * 40, 72), (m * 70, -16), .015, .009, .012, lift=.006); L((m * 50, 76), (m * 84, -4), .022, .013, lift=.016, curl=.02, end=.012); L((m * 60, 80), (m * 104, 2), .024, .014, lift=.024, curl=.03, end=.012)
        for a in np.linspace(108, 252, 8): L((a, 78), (a + g(8), -30 + g(6)), .025, .012, .018, .007, .022)
        for a in np.linspace(80, 280, 9): L((a, 84), (a + g(12), -2 + g(10)), .025, .014, .016, .018, .034)
        for a in (-75, -30, 25, 80, 130, 180, 230): L((a * .3, 87), (a, 34 + g(10)), .022, .013, .008, .025, .03)
        L((0, 88), (40, 72), .006, .005, lift=.040, n=6); L((10, 88), (-50, 70), .005, .005, lift=.036, n=6)
    if name == 'mPart':   # parted at the side, longer behind
        for a, b, h, w in ((-16, -60, -4, .018), (-15, -46, 0, .018), (-14, -32, 9, .017), (-8, 4, 10, .020), (-6, 20, 2, .020), (-2, 36, -3, .019), (4, 52, -6, .018)): L((a, 78), (b, h), w, .012, lift=.010 + .004 * (abs(b) % 3))
        L((-12, 84), (30, 18), .026, .014, lift=.021); L((-16, 84), (-48, 16), .022, .013, lift=.018)
        for m in (-1, 1): L((m * 40, 72), (m * 70, -18), .015, .009, .020, lift=.007); L((m * 50, 76), (m * 88, -14), .024, .013, .022, lift=.015, curl=.016)
        for a in np.linspace(104, 256, 8): L((a, 80), (a + g(6), -32 + g(4)), .026, .013, .055, .008, .022)
        for a in np.linspace(80, 280, 8): L((a, 84), (a + g(9), -10 + g(6)), .029, .014, .026, .018, .026)
    return s

if __name__ == '__main__':
    only = [n for a in sys.argv[sys.argv.index('--') + 1:] for n in a.split(',')] if '--' in sys.argv else []
    for l, q in ((0, 1.), (1, .22)):
        faces = {}
        for x in 'wm': h = Part(x, q); head(h); faces[x] = h
        def want(n): return not only or any(n.startswith(o) for o in only)
        for x in 'wm':
            if want(x + 'Head'): faces[x].save(f'{x}Head_{l}')
        for n in ('wJacket', 'wCoat', 'mJacket', 'mCoat'):
            if want(n): outfit(n, q).save(f'{n}_{l}', (faces[n[0]],))
        for n in ('wLong', 'wBob', 'wTail', 'mShort', 'mPart'):
            if want(n): hair(n, q).save(f'{n}_{l}', (faces[n[0]],))
        for n, f in (('Vest', vest), ('Pack', pack), ('Phone', phone), ('Hat', hat)):
            for x in 'wm':
                if want(x + n): f(x, q).save(f'{x}{n}_{l}')
    json.dump(dict(bones=BONES, rest={x: {k: np.round(v, 4).tolist() for k, v in skeleton(x).items()} for x in 'wm'}), open(OUT + '/people.json', 'w'))
