"""A small kit for hard things: boxes, tubes, cloth and people, coloured per vertex and shaded by the open sky each vertex sees."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector
from mathutils.bvhtree import BVHTree
PLAIN, CONCRETE, STONE, WOOD, CLOTH, ROCK, SKIN = 0, 1, 2, 3, 4, 5, 6

def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)
class Solid:
    def __init__(s, seed=1): s.r = np.random.default_rng(seed); s.P, s.N, s.C, s.M, s.I, s.k = [], [], [], [], [], 0
    def add(s, p, n, c, m, i):
        p = np.asarray(p, float); n = np.asarray(n, float); c = np.broadcast_to(np.asarray(c, float), p.shape)
        s.P.append(p); s.N.append(n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)); s.C.append(c); s.M.append(np.full(len(p), m)); s.I.append(np.asarray(i, int).reshape(-1, 3) + s.k); s.k += len(p)
    def patch(s, a, b, c, d, col, mat, cell=.7, vary=0.):
        """A flat piece from its four corners, in order round the edge."""
        a, b, c, d = (np.array(v, float) for v in (a, b, c, d)); nu = max(1, min(80, int(np.ceil(np.linalg.norm(b - a) / cell)))); nv = max(1, min(80, int(np.ceil(np.linalg.norm(d - a) / cell))))
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); u = u.ravel()[:, None]; v = v.ravel()[:, None]
        p = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v; n = np.cross(b - a, d - a); 
        if np.linalg.norm(n) < 1e-9: n = np.cross(b - a, c - a)
        i = []
        for y in range(nv):
            for x in range(nu): q = y * (nu + 1) + x; i += [(q, q + 1, q + nu + 2), (q, q + nu + 2, q + nu + 1)]
        s.add(p, np.tile(n, (len(p), 1)), np.array(col) * (1 + s.r.normal(0, vary)), mat, i)
    def box(s, at, size, col, mat=PLAIN, turn=0., cell=.7, tilt=0., vary=0.):
        x, y, z = np.array(size) / 2; q = np.array([(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)])
        if tilt: c, n = np.cos(tilt), np.sin(tilt); q = np.c_[q[:, 0], q[:, 1] * c - q[:, 2] * n, q[:, 1] * n + q[:, 2] * c]
        c, n = np.cos(turn), np.sin(turn); q = np.c_[q[:, 0] * c - q[:, 1] * n, q[:, 0] * n + q[:, 1] * c, q[:, 2]] + np.array(at)
        k = np.array(col) * (1 + s.r.normal(0, vary))
        for f in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0)): s.patch(*[q[i] for i in f], k, mat, cell)
    def tube(s, pts, r, col, mat=PLAIN, sides=8, cap=True, nodes=0., vary=0.):
        pts = np.array(pts, float); n = len(pts); r = np.broadcast_to(np.array(r, float), (n,)).copy(); k = np.array(col) * (1 + s.r.normal(0, vary)); cs = np.tile(k, (n, 1))
        if nodes:  # bamboo: a ring at every joint
            L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; cut = np.arange(s.r.random() * nodes, L[-1], nodes); t = np.sort(np.r_[L, cut - .02, cut, cut + .02]); t = t[(t >= 0) & (t <= L[-1])]
            pts = np.stack([np.interp(t, L, pts[:, j]) for j in range(3)], 1); r = np.interp(t, L, r); hit = np.min(np.abs(t[:, None] - cut[None]), 1) < .004 if len(cut) else np.zeros(len(t), bool); r = r * np.where(hit, 1.12, 1); cs = np.where(hit[:, None], k * .62, k); n = len(pts)
        P, N, C, I = [], [], [], []
        for j in range(n):
            w = pts[min(j + 1, n - 1)] - pts[max(j - 1, 0)]; w /= np.linalg.norm(w) + 1e-9; a = np.cross(w, [0, 0, 1.] if abs(w[2]) < .9 else [1., 0, 0]); a /= np.linalg.norm(a); b = np.cross(w, a)
            for q in range(sides): t = q * 2 * np.pi / sides; v = a * np.cos(t) + b * np.sin(t); P.append(pts[j] + v * r[j]); N.append(v); C.append(cs[j])
        for j in range(n - 1):
            for q in range(sides): a, b = j * sides + q, j * sides + (q + 1) % sides; I += [(a, b, b + sides), (a, b + sides, a + sides)]
        s.add(P, N, C, mat, I)
        if cap:
            for e, g in ((0, 1), (n - 1, -1)):
                w = (pts[1] - pts[0]) if e == 0 else (pts[-1] - pts[-2]); ring = np.array(P[e * sides:(e + 1) * sides]); s.add(np.vstack([ring, pts[e]]), np.tile(-w * g, (sides + 1, 1)), k * .8, mat, [(q, (q + 1) % sides, sides) for q in range(sides)])
    def ball(s, at, r, col, mat=PLAIN, n=14):
        r = np.broadcast_to(np.array(r, float), (3,)); a, b = np.meshgrid(np.linspace(0, np.pi, n), np.linspace(0, 2 * np.pi, n * 2)); v = np.c_[(np.sin(a) * np.cos(b)).ravel(), (np.sin(a) * np.sin(b)).ravel(), np.cos(a).ravel()]; I = []
        for y in range(2 * n - 1):
            for x in range(n - 1): q = y * n + x; I += [(q, q + 1, q + n + 1), (q, q + n + 1, q + n)]
        s.add(v * r + np.array(at), v / r, col, mat, I)
    def sheet(s, f, nu, nv, col, mat=CLOTH):
        """Cloth over a function of (u, v) giving points; col may be a function too."""
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); p = np.array([f(a, b) for a, b in zip(u.ravel(), v.ravel())]); g = p.reshape(nv + 1, nu + 1, 3); du = np.gradient(g, axis=1); dv = np.gradient(g, axis=0); n = np.cross(du, dv).reshape(-1, 3); n *= np.where(n[:, 2:] < 0, -1, 1)
        c = np.array([col(a, b) for a, b in zip(u.ravel(), v.ravel())]) if callable(col) else col; I = []
        for y in range(nv):
            for x in range(nu): q = y * (nu + 1) + x; I += [(q, q + 1, q + nu + 2), (q, q + nu + 2, q + nu + 1)]
        s.add(p, n, c, mat, I)
    def person(s, at, turn, pose='stand', top='30343c', legs='23262e', hair='15120f', skin='c79a78', vest=None, hat=None, size=1.68, cell=.024, shoes='1a1a1c', skirt=False):
        import openvdb
        r = s.r; g = lambda a=.02: r.normal(0, a)
        J = dict(pel=(0, 0, .95), che=(0, .01, 1.32), nec=(0, .01, 1.48), hea=(0, .03, 1.63), sl=(-.19, 0, 1.42), sr=(.19, 0, 1.42), el=(-.25, -.01, 1.14), er=(.25, -.01, 1.14), hl=(-.24, .1, .9), hr=(.24, .1, .9), tl=(-.09, 0, .93), tr=(.09, 0, .93), kl=(-.1, .02, .5), kr=(.1, .02, .5), fl=(-.11, 0, .07), fr=(.11, 0, .07))
        if pose == 'walk': J |= dict(kl=(-.1, .17, .52), fl=(-.1, .2, .08), kr=(.1, -.02, .5), fr=(.1, -.27, .11), el=(-.25, -.12, 1.15), hl=(-.24, -.1, .92), er=(.25, .06, 1.15), hr=(.2, .25, 1.02))
        if pose == 'phone': J |= dict(er=(.24, .06, 1.17), hr=(.08, .3, 1.36), el=(-.24, .05, 1.16), hl=(-.05, .3, 1.33), hea=(0, .06, 1.62))
        if pose == 'pole': J |= dict(er=(.3, .12, 1.22), hr=(.2, .36, 1.3), el=(-.22, .14, 1.12), hl=(.12, .38, 1.0), fl=(-.15, -.12, .07), fr=(.14, .16, .07))
        if pose == 'sit': J = {k: (v[0], v[1], v[2] - .48) for k, v in J.items()} | dict(kl=(-.11, .43, .5), kr=(.12, .43, .5), fl=(-.11, .45, .07), fr=(.13, .5, .07), hl=(-.1, .33, .6), hr=(.1, .33, .6), el=(-.25, .08, .68), er=(.25, .08, .68))
        if pose == 'crouch': J = {k: (v[0], v[1], v[2] - .66) for k, v in J.items()} | dict(che=(0, .16, .62), nec=(0, .24, .76), hea=(0, .32, .89), sl=(-.18, .2, .7), sr=(.18, .2, .7), kl=(-.17, .36, .46), kr=(.17, .36, .46), fl=(-.13, .1, .07), fr=(.13, .1, .07), el=(-.22, .34, .5), er=(.22, .36, .5), hl=(-.06, .5, .46), hr=(.1, .54, .48), pel=(0, 0, .27), tl=(-.1, .02, .28), tr=(.1, .02, .28))
        J = {k: np.array(v) + [g(.008), g(.012), 0] for k, v in J.items()}; T, G, S, H, B = rgb(top), rgb(legs), rgb(skin), rgb(hair), rgb(shoes)
        cone = lambda a, b, ra, rb, c, sq=1.: (J[a] if isinstance(a, str) else np.array(a), J[b] if isinstance(b, str) else np.array(b), ra, rb, c, sq)
        W = [cone('pel', 'che', .145, .155, T, .74), cone('che', 'nec', .15, .07, T, .8), cone('nec', 'hea', .05, .055, S), cone('sl', 'sr', .068, .068, T), cone('sl', 'el', .062, .052, T), cone('sr', 'er', .062, .052, T), cone('el', 'hl', .05, .04, T), cone('er', 'hr', .05, .04, T),
             cone('tl', 'kl', .092, .066, G), cone('tr', 'kr', .092, .066, G), cone('kl', 'fl', .064, .048, G), cone('kr', 'fr', .064, .048, G), cone('hl', J['hl'] + [0, .05, -.02], .036, .03, S), cone('hr', J['hr'] + [0, .05, -.02], .036, .03, S), cone(J['fl'] + [0, -.03, -.02], J['fl'] + [0, .15, -.03], .046, .038, B), cone(J['fr'] + [0, -.03, -.02], J['fr'] + [0, .15, -.03], .046, .038, B),
             cone('hea', J['hea'] + [0, .012, .05], .083, .088, S), cone(J['hea'] + [0, -.035, .055], J['hea'] + [0, -.012, .085], .092, .092, H), cone(J['hea'] + [0, -.05, .02], J['hea'] + [0, -.05, -.06], .08, .06, H), cone(J['hea'] + [0, .085, -.005], J['hea'] + [0, .092, -.012], .014, .016, S)]
        if vest: W += [cone(J['pel'] * .7 + J['che'] * .3 + [0, 0, .02], J['che'] + [0, .012, .07], .172, .178, rgb(vest), .8)]
        if hat: W += [cone(J['hea'] + [0, 0, .1], J['hea'] + [0, 0, .13], .1, .08, rgb(hat)), cone(J['hea'] + [0, .1, .085], J['hea'] + [0, .15, .075], .03, .02, rgb(hat))]
        lo = np.min([np.minimum(a, b) - max(p, q) for a, b, p, q, *_ in W], 0) - .06; hi = np.max([np.maximum(a, b) + max(p, q) for a, b, p, q, *_ in W], 0) + .06
        n = np.ceil((hi - lo) / cell).astype(int); X = np.stack(np.meshgrid(*[lo[i] + cell * np.arange(n[i]) for i in range(3)], indexing='ij'), -1)
        def sd(X, w):
            a, b, ra, rb, _, sq = w; e = b - a; q = X - a; t = np.clip((q @ e) / (e @ e + 1e-9), 0, 1); v = q - t[..., None] * e; v = v * [1, 1 / sq, 1] if sq != 1 else v; return np.linalg.norm(v, axis=-1) - (ra + (rb - ra) * t)
        D = np.full(X.shape[:3], 1e3); kk = 38.
        acc = np.zeros(X.shape[:3])
        for w in W: acc += np.exp(-kk * np.clip(sd(X, w), -.5, 2))
        D = -np.log(acc + 1e-30) / kk + .004 * fbm(X[..., 0] * 9 + X[..., 1] * 5, X[..., 2] * 9, 2, 3)
        vg = openvdb.FloatGrid(1.); vg.copyFromArray(D.astype('f4')); p, q = vg.convertToQuads(isovalue=-.014); p = p * cell + lo; tri = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]).astype(int)
        e = 1e-3; al = np.stack([sd(p, w) for w in W], 0); idx = al.argmin(0); C = np.array([w[4] for w in W])[idx]
        if pose not in ('sit', 'crouch'):  # the hem of the coat is level
            hem = J['pel'][2] - .1 + .012 * np.sin(p[:, 0] * 30); body = np.isin(idx, (0, 1, 8, 9)); C[body & (p[:, 2] < hem)] = G; C[body & (p[:, 2] >= hem)] = np.where(np.isin(idx, (0, 1, 8, 9))[body & (p[:, 2] >= hem)][:, None], T, G)
        fn = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]); N = np.zeros_like(p); [np.add.at(N, tri[:, j], fn) for j in range(3)]
        ctr = np.array([(p - .5 * (w[0] + w[1])) for w in [W[0]]])[0]; mean = np.stack([X_ for X_ in [sum((np.exp(-kk * np.clip(sd(p + np.eye(3)[j] * .01, w), -.5, 2)) for w in W)) for j in range(3)]], 1); base = sum(np.exp(-kk * np.clip(sd(p, w), -.5, 2)) for w in W)[:, None]
        grad = -(mean - base); N = np.where(((N * grad).sum(1) < 0)[:, None], -N, N)
        k = size / 1.72; c, z = np.cos(turn), np.sin(turn); rot = lambda v: np.c_[v[:, 0] * c - v[:, 1] * z, v[:, 0] * z + v[:, 1] * c, v[:, 2]]
        s.add(rot(p * k) + np.array(at), rot(N), C * (1 + .10 * fbm(p[:, 0] * 14, p[:, 2] * 14, 2, 5))[:, None], CLOTH, tri)
        for ex, ez, es, ec in ((-.032, .012, (.0105, .006, .0065), '17120f'), (.032, .012, (.0105, .006, .0065), '17120f'), (-.033, .032, (.018, .006, .004), '2a1f18'), (.033, .032, (.018, .006, .004), '2a1f18'), (0, -.045, (.021, .006, .0055), '96574c')):
            y = J['hea'][1] + .012 + np.sqrt(max(0, 0.0945 ** 2 - ex * ex - max(0, abs(ez - .025) - .025) ** 2)); at_ = rot((np.array([J['hea'][0] + ex, y, J['hea'][2] + ez]) * k)[None])[0] + np.array(at); s.ball(at_, es, rgb(ec), CLOTH, 5)
        hand = rot((J['hr'] * k)[None])[0] + np.array(at); return hand
    def arrays(s): return np.vstack(s.P), np.vstack(s.N), np.vstack(s.C), np.concatenate(s.M), np.vstack(s.I)
    def save(s, name, floor=None, rays=48, reach=14., skip_ao=False):
        """Two-sided triangles; the alpha of the colour is how much sky the vertex sees."""
        P, N, C, M, I = s.arrays(); fl = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); wrong = (fl * N[I[:, 0]]).sum(1) < 0; I[wrong] = I[wrong][:, ::-1]
        A = np.ones(len(P))
        if not skip_ao:
            vs, fs = [Vector(p) for p in P], [tuple(map(int, t)) for t in I]
            if floor is not None: b = len(vs); vs += [Vector((x, y, floor)) for x, y in ((-300, -300), (300, -300), (300, 300), (-300, 300))]; fs += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
            tree = BVHTree.FromPolygons(vs, fs, epsilon=0.); q = np.random.default_rng(2); u = (np.arange(rays) + .5) / rays; f = np.arange(rays) * 2.39996; L = np.c_[np.sqrt(u) * np.cos(f), np.sqrt(u) * np.sin(f), np.sqrt(1 - u)]
            for i, (p, n) in enumerate(zip(P, N)):
                a = np.cross(n, [0, 0, 1.] if abs(n[2]) < .9 else [1., 0, 0]); a /= np.linalg.norm(a); b = np.cross(n, a); w = L @ np.array([a, b, n]); o = Vector(p + n * .012); hit = 0.
                for d in w:
                    t = tree.ray_cast(o, Vector(d), reach)[3]
                    if t is not None: hit += 1 - .35 * t / reach
                A[i] = 1 - hit / rays
        save_mesh(name, P, N, np.c_[np.clip(C, 0, 255), np.clip(A * 255, 0, 255)], I, np.c_[M, np.zeros(len(M))]); print(name, len(P), len(I), 'ao', A.mean().round(2), flush=True)
