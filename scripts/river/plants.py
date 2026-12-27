"""Trees, bamboo and shrubs built from the sprays, in three levels of detail."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
CELLS = dict(bamboo=(0, 1), broad=(2, 3), dry=(4,), grass=(5,), shrub=(6,), flower=(7,))

class Plant:
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.p, s.n, s.uv, s.d, s.i, s.k = [], [], [], [], [], 0
    def card(s, at, way, size, cell, out, occ, wide=1., bend=.18, seg=2, sway=1.):
        way = np.array(way, float); way /= np.linalg.norm(way) + 1e-9
        face = np.array(out, float) + s.r.normal(0, .55, 3); side = np.cross(way, face); side /= np.linalg.norm(side) + 1e-9; face = np.cross(side, way)
        c, r = cell % 4, cell // 4; flip = s.r.random() < .5; tint = s.r.integers(60, 200)
        for j in range(seg + 1):
            t = j / seg; m = at + way * size * t - face * bend * size * t * t
            for q in (0, 1):
                s.p.append(m + side * (q - .5) * size * wide)
                n = np.array(out) * 1.1 + face * .35 + side * (q - .5) * .7 + way * .25; s.n.append(n / np.linalg.norm(n))
                u = 1 - q if flip else q; s.uv.append(((c + .012 + u * .976) / 4, (r + .012 + (1 - t) * .976) / 2))
                o = occ(s.p[-1]) if callable(occ) else occ
                s.d.append((int(np.clip(o, 0, 1) * 255), int(255 * sway * (.35 + .65 * t)), tint, 0))
        for j in range(seg):
            a = s.k + j * 2; s.i += [a, a + 1, a + 2, a + 1, a + 3, a + 2]
        s.k += 2 * (seg + 1)
    def tube(s, pts, radii, kind, occ, sides=5, sway=0.):
        pts = np.array(pts, float); n = len(pts)
        for j in range(n):
            w = pts[min(j + 1, n - 1)] - pts[max(j - 1, 0)]; w /= np.linalg.norm(w) + 1e-9
            a = np.cross(w, [.3, .9, .1]); a /= np.linalg.norm(a); b = np.cross(w, a)
            for q in range(sides + 1):
                v = a * np.cos(q * 2 * np.pi / sides) + b * np.sin(q * 2 * np.pi / sides)
                s.p.append(pts[j] + v * radii[j]); s.n.append(v); s.uv.append((q / sides, j / n)); o = occ(s.p[-1]) if callable(occ) else occ
                s.d.append((int(np.clip(o, 0, 1) * 255), int(255 * sway * j / n), 128, kind))
        m = sides + 1
        for j in range(n - 1):
            for q in range(sides):
                a = s.k + j * m + q; s.i += [a, a + 1, a + m, a + 1, a + m + 1, a + m]
        s.k += n * m
    def save(s, name): save_mesh(name, s.p, s.n, s.d, s.i, s.uv); print(name, s.k, len(s.i) // 3)

def bamboo(name, seed, culms, cards, size, stems, seg=2):
    g = Plant(seed); r = g.r; H = 13.; paths = []
    for c in range(culms):
        a = r.random() * 6.283; lean = r.uniform(.12, 1.) ** .8; h = H * r.uniform(.68, 1.05) * (1 - .22 * lean); b = np.array([np.cos(a), np.sin(a), 0]) ; base = b * r.uniform(.1, 1.3)
        t = np.linspace(0, 1, 9)[:, None]; reach = lean * h * .5
        paths.append((base + b * reach * t ** 2.1 + np.array([0, 0, 1]) * h * (t - .17 * lean * t ** 4), b))
    def occ(p):
        rad = np.hypot(p[0], p[1]); edge = .9 + 5.2 * (max(p[2], 0) / H) ** 1.1 * (1.1 if p[2] < H * .8 else .9)
        return .06 + .50 * np.clip(rad / edge, 0, 1.15) ** 2.2 + .5 * np.clip(p[2] / H - .3, 0, 1) ** 1.2
    for k, (p, b) in enumerate(paths):
        if k < stems: g.tube(p[::2], np.linspace(.055, .012, 5), 255, lambda q: occ(q) * .9, 3, .7)
        n = cards // culms
        for j in range(n):
            t = .2 + .8 * ((j + r.random()) / n) ** .85; i = min(7, int(t * 8)); at = p[i] + (p[i + 1] - p[i]) * (t * 8 - i)
            a = r.random() * 6.283; o = np.array([np.cos(a), np.sin(a), 0]) * .8 + b * .7
            way = o * r.uniform(.6, 1.1) + [0, 0, r.uniform(-.55, .55)]
            if t > .93: way = (p[8] - p[6]) / 2.2 + b * .3 + r.normal(0, .35, 3) - [0, 0, .25]
            g.card(at, way, size * r.uniform(.7, 1.2) * (1.2 - .55 * t), CELLS['bamboo'][r.integers(2)], o + [0, 0, .75], occ, .85, .42, seg)
    g.save(name)

def broad(name, seed, cells, blobs, cards, size, trunk=True, R=4.2, H=9., low=.32, seg=2, open_=1., extra=None):
    g = Plant(seed); r = g.r; B = []
    while len(B) < blobs:
        d = r.normal(0, 1, 3); d /= np.linalg.norm(d); q = d * r.uniform(.45, .8) ** .6 * [R, R, H * (1 - low) / 2]; q[2] += H * (1 + low) / 2 - .4
        q *= [1, 1, 1]; B.append((q, R * r.uniform(.26, .44)))
    Q = np.array([b[0] for b in B]); W = np.array([b[1] for b in B])
    def occ(p):
        s = (W - np.linalg.norm(Q - p, axis=1)); inside = np.clip(s, 0, None); depth = (inside / W).max(); crowd = np.sort(inside / W)[-3:].sum()
        up = np.clip((p[2] - H * low) / (H * (1 - low)), 0, 1); rad = np.hypot(p[0], p[1]) / R
        return .2 + .42 * up + .4 * np.clip(rad, 0, 1) ** 2 - .16 * depth - .1 * crowd * open_ + .1
    if trunk:
        top = np.array([r.normal(0, .4), r.normal(0, .4), H * .55]); g.tube([[0, 0, -.4], top * .3 + r.normal(0, .1, 3), top * .65 + r.normal(0, .15, 3), top], np.array([.26, .19, .15, .09]) * R / 4.2, 128, .5, 7)
        for q, w in B[:min(12, blobs)]:
            a = top * r.uniform(.45, .95); m = (a + q) / 2 + r.normal(0, .25, 3) - [0, 0, .2]; g.tube([a, m, q], np.array([.085, .05, .02]) * R / 4.2, 128, .4, 5, .3)
    for k in range(cards):
        q, w = B[r.integers(blobs)]; d = r.normal(0, 1, 3); d[2] += .25; d /= np.linalg.norm(d)
        gl = (q - [0, 0, H * .55]); gl = gl / (np.linalg.norm(gl) + 1e-6); o = d * .7 + gl * .6 + [0, 0, .35]
        cell = cells[r.integers(len(cells))]
        if extra and r.random() < extra[1]: cell = extra[0]
        g.card(q + d * w * r.uniform(.25, .8), d * .8 + r.normal(0, .35, 3), size * r.uniform(.7, 1.25), cell, o, occ, 1., .15, seg)
    g.save(name)

def tuft(name, seed, n, size, cell, wide=1.3, spread=.3):
    g = Plant(seed)
    for k in range(n):
        a = k * np.pi / n + g.r.normal(0, .2); o = np.array([np.cos(a), np.sin(a), 0]); g.card(o * g.r.normal(0, spread) - [0, 0, .06], [g.r.normal(0, .12), g.r.normal(0, .12), 1], size * g.r.uniform(.8, 1.2), cell, o * .3 + [0, 0, 1], lambda p: .45 + .55 * min(1, max(0, p[2] / size)), wide, .1, 2)
    g.save(name)

if __name__ == '__main__':
    bamboo('bambooA_0', 1, 70, 1900, 1.5, 34, 2); bamboo('bambooB_0', 2, 54, 1500, 1.55, 28, 2)
    bamboo('bamboo_1', 3, 34, 900, 1.8, 8, 1); bamboo('bamboo_2', 4, 20, 200, 3., 0, 1); bamboo('bamboo_3', 16, 9, 26, 6.6, 0, 1)
    broad('broadA_0', 5, (2, 3), 38, 2300, .92, seg=1); broad('broadB_0', 6, (3, 3, 6), 32, 2100, .95, low=.2, H=8, seg=1)
    broad('broad_1', 7, (2, 3), 26, 720, 1.4, seg=1); broad('broad_2', 8, (2, 3), 16, 130, 2.6, trunk=False, seg=1); broad('broad_3', 17, (2, 3), 8, 18, 5.4, trunk=False, seg=1)
    broad('dry_0', 9, (4, 4, 4, 6), 22, 620, 1.35, open_=.3); broad('dry_1', 10, (4,), 14, 60, 3.3, trunk=False, seg=1)
    broad('shrub_0', 11, (6, 6, 3), 13, 300, .75, trunk=False, R=1.6, H=2.2, low=0.); broad('shrub_1', 12, (6, 3), 8, 60, 1.7, trunk=False, R=1.6, H=2.2, low=0., seg=1)
    broad('flower_0', 13, (7,), 7, 80, .8, trunk=False, R=.9, H=1.3, low=0.)
    tuft('grass_0', 14, 5, .75, 5); tuft('reed_0', 15, 6, 1.9, 5, .8, .6)
