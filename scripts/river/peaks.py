"""Karst towers and boulders: bundles of leaning slabs of rock with worn edges, standing on a skirt of earth."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
def rock(name, seed, nt, ne, columns, lean=.2, skirt=True, rough=1., top=.35):
    """One surface seen from a point at its foot: in each direction, the farthest slab that is met."""
    r = np.random.default_rng(seed); th = np.linspace(0, 2 * np.pi, nt + 1); e0 = -.12 if skirt else -.9; el = np.r_[np.linspace(e0, 1.28, ne - 6), np.linspace(1.33, np.pi / 2, 6)]
    A, E = np.meshgrid(th, el); D = np.stack([np.cos(E) * np.cos(A), np.cos(E) * np.sin(A), np.sin(E)], -1); best = np.full(A.shape, .05)
    def slab(planes, power=26):
        """Where a ray from the foot leaves a block bounded by planes n.x <= d; the power wears the edges down."""
        near = np.zeros(A.shape); inv = np.zeros(A.shape)
        for n, d in planes:
            k = D @ n; far = np.where(k > 1e-4, d / np.where(k > 1e-4, k, 1), np.inf)
            if d >= 0: inv += np.where(np.isfinite(far), np.clip(far, 1e-3, 1e3), 1e3) ** -power
            else: near = np.maximum(near, np.where(k < -1e-4, d / np.where(k < -1e-4, k, -1), 1e3))  # the foot is outside this side
        t = inv ** (-1 / power); return np.where(t > near, t, 0)
    for i in range(columns):
        main = i == 0; a = r.random() * 6.283 if i % 2 else r.random() * 6.283; off = 0 if main else r.uniform(.22, .62); c = np.array([np.cos(a) * off, np.sin(a) * off, 0]); h = 1. if main else r.uniform(.42, .94) * (1.12 - .5 * off); w = r.uniform(.34, .42) if main else r.uniform(.15, .27); P = []
        for k in range(9):
            q = (k + r.uniform(-.3, .3)) / 9 * 6.283; n = np.array([np.cos(q), np.sin(q), r.uniform(.02, lean * 1.6)]); n /= np.linalg.norm(n); d = w * r.uniform(.86, 1.18) * np.hypot(n[0], n[1]) + n @ (c + [0, 0, h * .45]); P.append((n, d))
        for k in range(5): q = r.random() * 6.283; s = r.uniform(.6, 1.) if k else top * .3; n = np.array([np.cos(q) * s, np.sin(q) * s, 1.]); n /= np.linalg.norm(n); P.append((n, n @ (c + [0, 0, h]) + (0 if not k else w * r.uniform(.12, .3) * s)))
        if not skirt: P.append((np.array([0, 0, -1.]), .3))
        best = np.maximum(best, slab(P))
    x, y = np.cos(A), np.sin(A)
    # Cracks and shelves.
    crack = fbm(x * 5 + seed * 9, y * 5 + E * 1.2, 4, seed); shelf = np.abs(noise(E * 9 + 2 * noise(x * 2, y * 2, seed + 7), x * 1.5 + y, seed + 3)); amp = smooth(1.5, 1.1, E)
    best = best * (1 + rough * amp * (.075 * crack - .012 * smooth(.2, .0, shelf)))
    if skirt:
        P = [(np.array([np.cos(q) * .50, np.sin(q) * .50, .866]), .15) for q in np.arange(11) / 11 * 6.283]; foot = slab(P, 9) * (1 + .22 * fbm(x * 2.2 + seed, y * 2.2, 4, seed + 5)); k = 14; best = np.log(np.exp(best * k) + np.exp(foot * k) - 1) / k
    best[:, -1] = best[:, 0]; best[-1] = best[-1].mean(); p = D * best[..., None]
    du = np.gradient(p, axis=1); du[:, 0] = du[:, -1] = (p[:, 1] - p[:, -2]) / 2; dv = np.gradient(p, axis=0); n = np.cross(du, dv); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9; n[-1] = [0, 0, 1]; n *= np.where((n * D).sum(-1, keepdims=True) < 0, -1, 1)
    def mean(a, m):
        o = np.zeros_like(a); w = a[:, :-1]
        for i in range(-m, m + 1):
            for j in (-m, 0, m): o[:, :-1] += np.roll(w, i, 1)[np.clip(np.arange(len(a)) + j, 0, len(a) - 1)]
        o[:, -1] = o[:, 0]; return o / (3 * (2 * m + 1))
    bump = best - mean(best, 2); hollow = best - mean(best, 7); edge = np.clip(.5 + bump / best * 9, 0, 1); open_ = np.clip(.78 + hollow / best * 2.6, .25, 1) * (.8 + .2 * smooth(0, .25, p[..., 2]))
    i, j = np.meshgrid(np.arange(nt), np.arange(ne - 1)); a = (j * (nt + 1) + i).ravel(); b = a + nt + 1; I = np.c_[a, a + 1, b + 1, a, b + 1, b]
    d = np.stack([open_ * 255, edge * 255, np.clip(p[..., 2], 0, 1) * 255, np.zeros_like(best)], -1); save_mesh(name + ('_0' if skirt else ''), p.reshape(-1, 3), n.reshape(-1, 3), d.reshape(-1, 4), I, np.zeros((p.size // 3, 2)))
    if skirt:  # for the farthest: every other point
        v = np.unique(np.r_[np.arange(0, ne, 2), ne - 1]); q = np.ix_(v, np.arange(0, nt + 1, 2)); m, w = len(v), nt // 2 + 1; i, j = np.meshgrid(np.arange(w - 1), np.arange(m - 1)); a = (j * w + i).ravel(); save_mesh(name + '_1', p[q].reshape(-1, 3), n[q].reshape(-1, 3), d[q].reshape(-1, 4), np.c_[a, a + 1, a + w + 1, a, a + w + 1, a + w], np.zeros((m * w, 2)))
    print(name, p.size // 3, 'reach', np.hypot(p[..., 0], p[..., 1]).max().round(2), 'top', p[..., 2].max().round(2))
if __name__ == '__main__':
    import glob; [os.remove(f) for f in glob.glob(f'{OUT}/mesh/peak*.npz') + glob.glob(f'{OUT}/mesh/rock*.npz')]
    for k, (n, top) in enumerate(((7, 1.4), (9, .9), (6, 2.2), (10, 1.1), (8, 1.7), (5, 1.2))): rock(f'peak{k}', 20 + k, 144, 72, n, .2, True, 1., top)
    for k in range(3): rock(f'rock{k}', 60 + k, 30, 18, 2 + k, .5, False, 1., .6)
