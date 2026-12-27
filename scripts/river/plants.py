"""Trees, bamboo and shrubs built from the sprays, in several levels of detail. Crowns are a few soft cushions, and every leaf
of a cushion faces the way the cushion does, so that light falls on it in broad, clean shapes."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
CELLS = dict(bamboo=(0, 1), broad=(2, 3), dry=(4,), grass=(5,), shrub=(6,), flower=(7,))

class Plant:
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.p, s.n, s.uv, s.d, s.i, s.k = [], [], [], [], [], 0
    def card(s, at, way, size, cell, out, occ, wide=1., bend=.18, seg=2, sway=1., tint=None, loose=.55, round_=False):
        way = np.array(way, float); way /= np.linalg.norm(way) + 1e-9
        face = np.array(out, float) + s.r.normal(0, loose, 3); side = np.cross(way, face); side /= np.linalg.norm(side) + 1e-9; face = np.cross(side, way)
        c, r = cell % 4, cell // 4; flip = s.r.random() < .5; tint = s.r.integers(60, 200) if tint is None else int(tint)
        for j in range(seg + 1):
            t = j / seg; m = at + way * size * t - face * bend * size * t * t
            for q in (0, 1):
                s.p.append(m + side * (q - .5) * size * wide)
                n = np.array(out, float) if round_ else np.array(out) * 1.1 + face * .15 + side * (q - .5) * .3 + way * .1; s.n.append(n / np.linalg.norm(n))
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
        tone = r.integers(40, 216)
        if k < stems: g.tube(p[::2], np.linspace(.055, .012, 5), 255, lambda q: occ(q) * .9, 3, .7)
        n = cards // culms
        for j in range(n):
            t = .2 + .8 * ((j + r.random()) / n) ** .85; i = min(7, int(t * 8)); at = p[i] + (p[i + 1] - p[i]) * (t * 8 - i)
            a = r.random() * 6.283; o = np.array([np.cos(a), np.sin(a), 0]) * .8 + b * .7
            way = o * r.uniform(.6, 1.1) + [0, 0, r.uniform(-.55, .55)]
            if t > .93: way = (p[8] - p[6]) / 2.2 + b * .3 + r.normal(0, .35, 3) - [0, 0, .25]
            g.card(at, way, size * r.uniform(.7, 1.2) * (1.2 - .55 * t), CELLS['bamboo'][r.integers(2)], o + [0, 0, .75], occ, .85, .42, seg, tint=tone, loose=.4)
    g.save(name)

def broad(name, seed, cells, pads, cards, size, trunk=True, R=4.2, H=9., low=.36, seg=1, extra=None, flat=.52, layers=None):
    """The same seed gives the same cushions, whatever the detail."""
    g = Plant(seed); r = g.r; q = np.random.default_rng(seed * 7 + 1); B = []
    for k in range(pads):
        t = (k + .5) / pads; a = k * 2.39996 + q.normal(0, .3); z = H * (low + (1 - low) * (.1 + .78 * t)); wide = np.sin(np.pi * (.2 + .72 * t)) ** .8; rad = R * wide * q.uniform(.42, .68) * (1 if k < pads - 1 else 0)
        w = R * q.uniform(.42, .56) * (1.12 - .3 * t); B.append((np.array([np.cos(a) * rad, np.sin(a) * rad, z]), np.array([w, w, w * flat * q.uniform(.9, 1.25)]), int(q.integers(30, 226))))
    C = np.array([b[0] for b in B]); W = np.array([b[1] for b in B]); T = np.array([b[2] for b in B]); area = W[:, 0] * (W[:, 0] + W[:, 2]); area /= area.sum()
    def occ(p):
        e = np.linalg.norm((p - C) / W, axis=1); above = np.clip(1.25 - np.linalg.norm((p + [0, 0, H * .12] - C) / W, axis=1), 0, 1).max(); k = e.argmin(); side = np.clip((p[2] - C[k][2]) / W[k][2] * .5 + .5, 0, 1)
        return .28 + .72 * side ** 1.1 - .38 * above * (1 - side) + .1 * p[2] / H
    if trunk:
        lean = np.array([q.normal(0, .5), q.normal(0, .5), 0]) * R / 4.2; pts = [np.array([0, 0, -.4]), lean * .3 + [0, 0, H * .16], lean * -.2 + [0, 0, H * .33], lean * .6 + [0, 0, H * .52]]; g.tube(pts, np.array([.34, .22, .17, .1]) * R / 4.2, 128, .7, 7)
        for c, w, _ in B: s0 = pts[2] + (pts[3] - pts[2]) * q.uniform(-.2, .9); m = (s0 + c) / 2 - [0, 0, .06 * H]; g.tube([s0, m, c - [0, 0, w[2] * .3]], np.array([.12, .08, .03]) * R / 4.2, 128, .6, 5, .3)
    for k in range(cards):
        i = r.choice(pads, p=area); d = r.normal(0, 1, 3); d /= np.linalg.norm(d); d[2] = abs(d[2]) if r.random() < .55 else d[2]
        n = d / W[i]; n /= np.linalg.norm(n); at = C[i] + d * W[i] * r.uniform(.72, 1.); way = r.normal(0, 1, 3); way -= n * (way @ n) * .8; way /= np.linalg.norm(way)
        cell = extra[0] if extra and r.random() < extra[1] else cells[r.integers(len(cells))]
        # Mostly seen face on: the bunch turns towards the outside of its cushion.
        g.card(at - way * size * .5, way, size * r.uniform(.75, 1.2), cell, n + [0, 0, .25], occ, 1., .06, seg, tint=T[i] + r.integers(-14, 15), loose=.7, round_=True)
    g.save(name)

def tuft(name, seed, n, size, cell, wide=1.3, spread=.3):
    g = Plant(seed)
    for k in range(n):
        a = k * np.pi / n + g.r.normal(0, .2); o = np.array([np.cos(a), np.sin(a), 0]); g.card(o * g.r.normal(0, spread) - [0, 0, .06], [g.r.normal(0, .12), g.r.normal(0, .12), 1], size * g.r.uniform(.8, 1.2), cell, o * .3 + [0, 0, 1], lambda p: .45 + .55 * min(1, max(0, p[2] / size)), wide, .1, 2)
    g.save(name)

def lotus(name, seed, pads=9):
    """Round leaves lying on the water, a few held up, and a flower or two; petals and stems from flat pieces."""
    g = Plant(seed); r = g.r
    def disc(at, rad, tilt, cup, kind, tint, notch=.35):
        k = g.k; m = 15; n = np.array([tilt[0], tilt[1], 1.]); n /= np.linalg.norm(n); a = np.cross(n, [.3, 1, 0]); a /= np.linalg.norm(a); b = np.cross(n, a); turn = r.random() * 6.283
        for j in range(m + 1):
            q = turn + notch / 2 + (6.283 - notch) * j / m; w = rad * (1 + .05 * np.sin(j * 2.4)); v = a * np.cos(q) + b * np.sin(q)
            for t in (0., .7, 1.): g.p.append(np.array(at) + v * w * t + n * cup * rad * t * t); e = n - v * cup * t; g.n.append(e / np.linalg.norm(e)); g.uv.append((t, .5 + .5 * np.sin(j * 1.7))); g.d.append((int(255 * (.8 + .2 * t)), 40, tint, kind))
        for j in range(m):
            for t in (0, 1): c = k + j * 3 + t; g.i += [c, c + 1, c + 4, c, c + 4, c + 3]
        g.k += 3 * (m + 1)
    spots = []
    while len(spots) < pads:
        p = r.normal(0, 1.1, 2); w = r.uniform(.28, .62)
        if all(np.hypot(*(p - q)) > (w + v) * .86 for q, v in spots): spots.append((p, w))
    for i, (p, w) in enumerate(spots):
        up = i % 4 == 3; h = r.uniform(.35, .7) if up else .02 + .004 * i
        if up: g.tube([(p[0], p[1], -.3), (p[0] + .03, p[1], h)], [.018, .014], 230, .7, 4, .3)
        disc((p[0], p[1], h), w, r.normal(0, .22 if up else .02, 2), .28 if up else .03, 220, int(r.integers(30, 226)))
    for i in range(2 if seed % 2 else 1):
        p = r.normal(0, .8, 2); h = r.uniform(.5, .85); g.tube([(p[0], p[1], -.3), (p[0], p[1], h)], [.016, .014], 230, .7, 4, .3)
        for ring, (cnt, open_, ln) in enumerate(((8, 1.05, .30), (7, .62, .29), (5, .28, .24))):
            for j in range(cnt):
                a = (j + ring * .5) / cnt * 6.283; out = np.array([np.cos(a), np.sin(a), 0]); sd = np.array([-np.sin(a), np.cos(a), 0]); k = g.k
                for t, w in ((0, .02), (.35, .085), (.7, .09), (1., .006)):
                    c = np.array([p[0], p[1], h]) + out * np.sin(open_ * min(1, t * 1.3)) * ln * t + np.array([0, 0, 1]) * np.cos(open_ * t) * ln * t
                    for e in (-1, 1): g.p.append(c + sd * w * e + out * .02 * t); n = -out * np.cos(open_) * .5 + [0, 0, 1]; g.n.append(n / np.linalg.norm(n)); g.uv.append((t, .5)); g.d.append((255, 60, 128, 240))
                for q in range(3): c = k + q * 2; g.i += [c, c + 1, c + 3, c, c + 3, c + 2]
                g.k += 8
    g.save(name)

if __name__ == '__main__':
    import glob; [os.remove(f) for k in ('bamboo', 'broad', 'dry', 'shrub', 'flower', 'grass', 'reed', 'lotus', 'tall') for f in glob.glob(f'{OUT}/mesh/{k}*.npz')]
    bamboo('bambooA_0', 1, 34, 1300, 1.7, 34, 2); bamboo('bambooB_0', 2, 28, 1100, 1.75, 28, 2)
    bamboo('bamboo_1', 3, 26, 620, 2.2, 10, 1); bamboo('bamboo_2', 4, 18, 180, 3.4, 0, 1); bamboo('bamboo_3', 16, 9, 30, 6.4, 0, 1)
    for k, (seed, n, H, cells) in dict(broadA=(5, 11, 9, (2, 3)), broadB=(6, 9, 8, (3, 2))).items():
        for l, (c, z) in enumerate(((1300, 1.05), (420, 1.6), (130, 2.5), (34, 4.4))): broad(f'{k}_{l}', seed, cells, n, c, z, trunk=l < 3, H=H)
    for l, (c, z) in enumerate(((1100, .95), (330, 1.55), (110, 2.4), (30, 4.2))): broad(f'dry_{l}', 9, (4,), 10, c, z, trunk=l < 3, H=8., R=3.9, flat=.42)
    # Trees that cling to the rock: wide, flat shelves on a bent trunk.
    for l, (c, z) in enumerate(((60, 2.9), (16, 5.2))): broad(f'tall_{l}', 21, (2, 3), 5, c, z, trunk=l < 1, R=4.6, H=8., low=.3, flat=.3)
    broad('shrub_0', 11, (6, 6, 3), 6, 190, .72, trunk=False, R=1.5, H=1.9, low=-.05, flat=.8); broad('shrub_1', 11, (6, 3), 6, 44, 1.5, trunk=False, R=1.5, H=1.9, low=-.05, flat=.8)
    broad('flower_0', 13, (7,), 4, 60, .72, trunk=False, R=.85, H=1.1, low=0., flat=.8)
    tuft('grass_0', 14, 4, .62, 5, 1.7, .4); tuft('reed_0', 15, 6, 1.9, 5, .8, .6); lotus('lotus_0', 31, 9); lotus('lotusB_0', 32, 7)
