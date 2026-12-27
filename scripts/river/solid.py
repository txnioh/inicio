"""A small kit for hard things: boxes, tubes and cloth, coloured per vertex and shaded by the open sky each vertex sees."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector
from mathutils.bvhtree import BVHTree
PLAIN, CONCRETE, STONE, WOOD, CLOTH, ROCK, SKIN, GLOW = 0, 1, 2, 3, 4, 5, 6, 7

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
