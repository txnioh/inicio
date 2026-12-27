"""Everything built by hand on the river. blender -b --factory-startup -P props.py -- raft|moored|quay|lawn|bridge"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from solid import *
from world import L, R, ground
what = sys.argv[-1]; g = Solid(5); r = g.r
BAMBOO, CANE, DARK = rgb('c9b48a'), rgb('a8703c'), rgb('1c1d1f')
def deck(g, n=13, length=8.4, wide=2.35, col=BAMBOO, up=.5, sides=8, k=12, nodes=.42):
    for i in range(n):
        x = (i - (n - 1) / 2) * wide / (n - 1); y = np.linspace(-length / 2, length / 2, k) + r.normal(0, .04); t = y / length * 2
        z = .06 + up * np.clip(-t - .72, 0, 1) ** 1.4 + .25 * np.clip(t - .8, 0, 1) ** 1.3
        g.tube(np.c_[np.full(k, x) + r.normal(0, .008, k), y, z], .092 * r.uniform(.93, 1.05), col, WOOD, sides, nodes=nodes, vary=.07)
    for y in (-3.3, -1.6, 0, 1.6, 3.3): g.tube([(-wide / 2 - .08, y, .18), (wide / 2 + .08, y, .18)], .035, CANE * .8, WOOD, 6)
def chair(g, x, y, c=CANE):
    w = .5
    for sx in (-1, 1):
        for sy in (0, 1): g.tube([(x + sx * w / 2, y + sy * .48, .2), (x + sx * w / 2, y + sy * .48 - (.06 if not sy else 0), .2 + (.95 if not sy else .64))], .024, c, WOOD, 6)
        g.tube([(x + sx * w / 2, y - .03, .84), (x + sx * w / 2, y + .5, .84)], .024, c, WOOD, 6)
        g.tube([(x + sx * w / 2, y, .6), (x + sx * w / 2, y + .48, .6)], .02, c, WOOD, 6)
    for k in range(9): g.tube([(x - w / 2 + k * w / 8, y, .63), (x - w / 2 + k * w / 8, y + .48, .63)], .02, c * 1.12, WOOD, 5, vary=.06)
    for z in (.75, .92, 1.13): g.tube([(x - w / 2, y - .04, z), (x + w / 2, y - .04, z)], .02, c, WOOD, 6)
    for k in range(7): g.tube([(x - w / 2 + k * w / 6, y - .02, .63), (x - w / 2 + k * w / 6, y - .055, 1.13)], .012, c * 1.1, WOOD, 5)
if what == 'raft':
    # Forward is +y; the bow is the end nearer the bridge.
    deck(g)
    for x in np.linspace(-.95, .95, 11): g.box((x, .25, .225), (.17, 6.3, .03), CANE * 1.05, WOOD, cell=.5, vary=.08)
    for x in (-.86, .86): g.tube([(x - .42, 4.12, .13), (x + .42, 4.12, .13)], .16, DARK, PLAIN, 12)
    for x in np.linspace(-.38, .38, 5): g.tube([(x, 3.9, .2), (x, 4.3, .22)], .085, BAMBOO * 1.05, WOOD, 9)
    posts = [(-.98, -1.7), (.98, -1.7), (-.98, 1.45), (.98, 1.45)]
    for x, y in posts: g.tube([(x, y, .2), (x, y, 2.28)], .035, CANE, WOOD, 7, nodes=.5)
    for x in (-.98, .98): g.tube([(x, -1.9, 2.26), (x, 1.7, 2.26)], .03, CANE, WOOD, 6); g.tube([(x, -1.7, .85), (x, .1, .85)], .026, CANE, WOOD, 6); [g.tube([(x, y, .22), (x, y, .85)], .016, CANE, WOOD, 5) for y in np.linspace(-1.5, 0, 6)]
    for y in (-1.7, -.1, 1.45): g.tube([(-1.08, y, 2.28), (-.5, y, 2.42), (0, y, 2.47), (.5, y, 2.42), (1.08, y, 2.28)], .022, CANE, WOOD, 5)
    roof = lambda e: (lambda u, v: ((u - .5) * 2.5, -2.1 + v * 4.05, 2.52 + e - .22 * (2 * u - 1) ** 2 - .05 * max(0, abs(2 * v - 1) - .75) * 4 - .012 * np.sin(v * 25) * (2 * u - 1) ** 2))
    g.sheet(roof(0), 14, 20, rgb('cdb592')); g.sheet(roof(-.02), 14, 20, rgb('a58d6c'))
    for x in (-1.25, 1.25): g.sheet(lambda u, v, x=x: (x + .004 * np.sin(v * 60), -2.1 + v * 4.05, 2.3 - u * .13 - .012 * np.sin(v * 44)), 2, 40, rgb('b99f7a'))
    g.box((.1, -.75, 2.565), (.95, .62, .03), rgb('232b3d'), PLAIN, .06); [g.box((.1 + dx, -.75, 2.583), (.012, .6, .004), rgb('8f98a8'), PLAIN, .06) for dx in (-.32, -.16, 0, .16, .32)]
    chair(g, -.45, .2); chair(g, .42, .15)
    g.person((-.45, .42, .13), .05, 'sit', '4a3f52', '2c2a33', hair='2a201a', vest='c4452f', shoes='8c2f28', cell=.023)
    g.person((.42, .37, .13), -.12, 'sit', '3a3140', '3b3b46', vest='2c2f3a', shoes='b03a2e', cell=.023)
    h = g.person((-.45, -3.05, .22), .1, 'pole', '1d1f24', '17181c', vest='9c2f22', cell=.023)
    g.tube([h + [-.25, -.5, -2.1], h, h + [.14, .28, 1.6]], .021, BAMBOO * .9, WOOD, 7, nodes=.5)
    g.person((.35, 3.1, .22), -.35, 'crouch', 'd9d4ca', 'cfcabd', hair='241a14', vest='d3302a', hat='e8e2d6', shoes='e4e0d8', cell=.023)
    for x in (-.3, .1): g.ball((x, -2.45, .4), (.2, .16, .18), rgb('c8402c'), CLOTH, 8)
    g.save('raft', floor=0.)
if what == 'moored':
    deck(g, 11, 8.2, 2., rgb('c2b795'), .9, 5, 8, 0.); g.save('moored', floor=0., rays=32)
def along(curve, y0, y1, step=1.):
    """Points of a bank between two distances, with the direction inland."""
    c = curve[(curve[:, 1] > y0 - 12) & (curve[:, 1] < y1 + 12)]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]; t = np.arange(0, s[-1], step); p = np.c_[np.interp(t, s, c[:, 0]), np.interp(t, s, c[:, 1])]; d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); m = (p[:, 1] >= y0) & (p[:, 1] <= y1); return p[m], np.c_[d[:, 1], -d[:, 0]][m]
def strip(g, p, n, s0, z0, s1, z1, col, mat, vary=0.):
    a = np.c_[p + n * s0, np.full(len(p), z0)]; b = np.c_[p + n * s1, np.full(len(p), z1)]
    for i in range(len(p) - 1): g.patch(a[i], b[i], b[i + 1], a[i + 1], col * (1 + (r.normal(0, vary) if i % 3 == 0 else 0)), mat, .75)
def hgt(x, y): return float(ground(np.array([float(x)]), np.array([float(y)]), False)[0])
CON, YEL = rgb('8c857a'), rgb('c29a35')
if what == 'quay':
    p, n = along(R, 2, 59.6, .9)
    strip(g, p, n, 0, -1.6, 0, .5, CON * .8, CONCRETE); strip(g, p, n, 0, .5, 1.95, .52, CON, CONCRETE, .03)
    for s0, z in ((1.95, .52), (3.35, .72)):
        strip(g, p, n, s0, z, s0, z + .1, CON * .85, CONCRETE); strip(g, p, n, s0, z + .1, s0 - .001, z + .2, YEL * .85, CONCRETE); strip(g, p, n, s0, z + .2, s0 + .13, z + .2, YEL, CONCRETE); strip(g, p, n, s0 + .13, z + .2, s0 + (1.4 if z < .6 else 2.3), z + .2, CON * (1.03 if z < .6 else .74), CONCRETE, .03)
    # Steps from the towpath up to the landing.
    for k in range(9): g.box((19.2, 58.7 + k * .55, .35 + k * .15), (5.6, .62, .5), CON * (1.05 if k % 2 else .97), CONCRETE, cell=.6)
    for x in (16.3, 22.1): g.box((x, 61.2, 1.1), (.35, 5.6, 2.9), rgb('77746c'), STONE, cell=.6)
    # The old stone wall of the landing, and the paving behind it.
    q, m = along(R, 61, 84, .8); W = rgb('6f6d66')
    strip(g, q, m, -.15, -1.4, 0, 1.78, W, STONE); strip(g, q, m, -.12, 1.78, .55, 1.86, rgb('8d897f'), CONCRETE, .05); strip(g, q, m, -.12, 1.7, -.12, 1.86, rgb('8d897f'), CONCRETE)
    strip(g, q, m, .55, 1.86, .55, 1.6, W, STONE)
    for x, y, a, b in ((12.4, 60.8, 5.6, 2.2), (8.6, 63.4, 3.2, 1.7)): g.box((x, y, .32), (a, b, .55), rgb('87827a'), CONCRETE, .06, .6)
    for k in range(14): g.box((9.6 + k * .46, 59.4, .4), (.4, 1.7, .05), rgb('8a7a62'), WOOD, .05, .5, vary=.09)
    # Rocks at the foot of the wall.
    for k in range(60):
        i = r.integers(len(q)); c = q[i] - m[i] * r.uniform(-.1, .9); s = r.uniform(.25, .8); b = len(g.P); g.ball((c[0], c[1], r.uniform(-.25, .15)), (s, s * r.uniform(.6, 1), s * r.uniform(.4, .7)), rgb('6b675c') * r.uniform(.8, 1.15), ROCK, 7); P = g.P[b]; P += g.N[b] * (fbm(P[:, 0] * 2.1, P[:, 1] * 2.1 + P[:, 2] * 1.7, 3, k) * .3 * s)[:, None]
    # Sign, folded umbrella, parasol, fence of the towpath.
    for x in (16.0, 17.35): g.box((x, 35.2, 1.55), (.05, .05, 1.5), DARK, PLAIN)
    g.box((16.68, 35.15, 2.05), (1.32, .05, .72), rgb('17181a'), PLAIN); g.box((17.6, 38.6, 1.05), (.5, .5, .35), rgb('3f8fb0'), PLAIN); g.tube([(17.6, 38.6, 1), (17.6, 38.6, 3.3)], .025, rgb('d8d8d8'), PLAIN, 6)
    for k in range(8):
        a = k * np.pi / 4; c = [rgb('2c5fa5'), rgb('2f8f66'), rgb('c23b46'), rgb('e0ddd2')][k % 4]; g.sheet(lambda u, v, a=a: (17.6 + np.cos(a + u * .785) * (.03 + .27 * v), 38.6 + np.sin(a + u * .785) * (.03 + .27 * v), 3.35 - 1.5 * v + .05 * np.sin(u * 3.14) * v), 3, 6, c)
    def parasol(x, y, z, R_, h, c):
        g.tube([(x, y, z), (x, y, z + h)], .03, rgb('c8c8c8'), PLAIN, 6); g.sheet(lambda u, v: (x + np.cos(u * 6.2832) * R_ * v, y + np.sin(u * 6.2832) * R_ * v, z + h - .42 * v ** 1.5 * R_ / 1.5 - .05 * abs(np.sin(u * 4 * 3.1416)) * v), 32, 6, c)
    parasol(16.6, 72, hgt(16.6, 72), 1.7, 2.35, rgb('d9d8d2'))
    for x, y, t, l, po, tu, ex in ((13.2, 60.7, 'dcd7cf', '222222', 'sit', 2.6, {}), (9.4, 67.5, '1f242e', '1b1d24', 'stand', 2.4, {}), (10.1, 67.9, '26313f', '20222a', 'phone', 2.9, {}), (9.9, 69.0, '2b2b30', '30343f', 'stand', .4, {}), (7.4, 73.4, 'c9a227', '1f2126', 'phone', 2.5, {}), (9.2, 74.6, '2a2a2e', '8b8577', 'walk', 3.0, {}), (10.4, 75.0, 'c4a02c', '20222a', 'stand', 1.4, {}), (11.2, 76.2, 'b9d7dc', '23252c', 'stand', 3.6, {}), (11.9, 77.5, '30303a', '1d1e22', 'walk', .5, {}), (21.6, 70.4, '1b1c20', '1b1c20', 'walk', 2.2, {}), (8.4, 92, 'd9d2c8', '30343c', 'walk', .3, {}), (9.6, 94, '7c8791', '23252c', 'walk', 3.1, {})):
        z = .62 if y < 62 else max(hgt(x, y), 1.8); g.person((x, y, z - (.02 if po != 'sit' else 0)), tu, po, t, l, cell=.025, hair=['15120f', '2a1d15', '1c1613'][r.integers(3)], size=r.uniform(1.58, 1.78))
    g.box((13.2, 60.55, .82), (.42, .42, .42), rgb('b08a5a'), WOOD)
    g.person((17.3, 36.6, .9), 1.2, 'stand', '3b4a63', '24262c', cell=.024) if False else None
    for x, y in ((9.2, 88), (8.3, 101)): z = hgt(x, y); g.tube([(x, y, z), (x, y, z + 5.2)], .06, rgb('b9bcbb'), PLAIN, 8); g.box((x + .3, y, z + 5), (.7, .12, .1), rgb('d5d6d3')); g.box((x, y - .1, z + 3.4), (.3, .2, .45), rgb('dcdcd8'))
    g.box((8.9, 85.5, hgt(8.9, 85.5) + .6), (.9, .5, 1.2), rgb('e2e3df'), PLAIN); g.save('quay', floor=0., rays=40)
if what == 'lawn':
    z = lambda x, y: hgt(x, y)
    def tent(x, y, w, h, c, turn=0.):
        b = z(x, y)
        for sx in (-1, 1):
            for sy in (-1, 1): g.tube([(x + sx * w / 2, y + sy * w / 2, b - .3), (x + sx * w / 2, y + sy * w / 2, b + h)], .045, rgb('dedad2'), PLAIN, 6)
        def f(u, v): a = u * 6.2832; k = 1 / max(abs(np.cos(a)), abs(np.sin(a))); q = v ** .8; return (x + np.cos(a) * k * w * .54 * q, y + np.sin(a) * k * w * .54 * q, b + h + 1.15 * (1 - v) ** 1.7 - .06 * np.sin(a * 2) ** 2 * v)
        g.sheet(f, 40, 8, c); g.sheet(lambda u, v: (*f(u, 1)[:2], f(u, 1)[2] - .3 * v - .05 * abs(np.sin(u * 50)) * v), 80, 2, c * .96)
        g.box((x, y, b + .72), (1.2, .7, .05), rgb('8a6a48'), WOOD); [g.box((x + dx, y + dy, b + .35), (.05, .05, .72), rgb('6a5238'), WOOD) for dx in (-.5, .5) for dy in (-.3, .3)]; [g.box((x + dx, y, b + .42), (.4, .4, .06), rgb('8a6a48'), WOOD) for dx in (-1, 1)]
    for a in ((18.2, 100, 3.4, 2.3, rgb('dcd4c8')), (25.0, 104, 3.6, 2.4, rgb('c9a9a4')), (29.6, 102, 3.6, 2.4, rgb('c4a29c'))): tent(*a)
    bx, by, bz = 16.6, 100., 8.0; g.ball((bx, by, bz), (1.55, 1.55, 1.6), rgb('d0252a'), CLOTH, 22); g.tube([(bx, by, bz - 1.6), (bx + .1, by, z(bx, by))], .02, rgb('dddddd'), PLAIN, 5)
    for x, y, h in ((13.6, 99, 8.2), (18.9, 97, 5.2), (12.9, 95.5, 5.6)):
        b = z(x, y); g.tube([(x, y, b), (x, y, b + h)], .03, rgb('d0d0cc'), PLAIN, 6); g.sheet(lambda u, v: (x + .03 + .4 * u, y + .12 * np.sin(u * 5 + v * 4) * u, b + h - .1 - 2.7 * v - .1 * u), 8, 16, rgb('c41f26'))
    # Green fence along the edge of the lawn.
    f = np.array([(17.5, 90), (20, 85.5), (23, 81.5), (26.5, 78), (30.5, 75.5)]); t = np.linspace(0, 4, 21); fx = np.interp(t, range(5), f[:, 0]); fy = np.interp(t, range(5), f[:, 1]); top = [(x, y, z(x, y) + 1.05) for x, y in zip(fx, fy)]
    g.tube(top, .035, rgb('4d8469'), PLAIN, 6); g.tube([(x, y, h - .45) for x, y, h in top], .025, rgb('4d8469'), PLAIN, 6); [g.tube([(x, y, h - 1.3), (x, y, h + .06)], .04, rgb('4d8469'), PLAIN, 6) for x, y, h in top]
    # The long white slide of a marquee, right of the tents.
    for x, y, t, l, po, tu in ((17.8, 98.3, '3a4a3c', '22242a', 'stand', 1), (18.9, 98.0, 'a83a34', '22242a', 'stand', 2.4), (24.3, 98.4, 'd9d4c6', '3a3f4a', 'walk', 1.5), (25.2, 97.6, '31343c', '23252c', 'stand', 3), (26.0, 101.3, '8a2f3c', '23252c', 'phone', 2), (28.3, 99.6, 'c9c4bb', '2c2e36', 'stand', 4), (24.2, 86.6, 'd8d8d4', '2c2e36', 'walk', 1.8), (22.6, 88.2, '2b2d34', '2c2e36', 'sit', 3.2), (25.0, 87.5, '8496a2', '2c2e36', 'phone', 2.6)): g.person((x, y, z(x, y)), tu, po, t, l, cell=.03, size=r.uniform(1.55, 1.78))
    # Landing on the left bank: a long shed on posts, life jackets hanging from it.
    for k in range(5):
        x, y = -25.6 + k * .55, 104 - k * 3.4
        for d in (-1.3, 1.3): g.tube([(x + d, y, -.8), (x + d, y, 3.5 if d < 0 else 3.1)], .06, rgb('6d5a44'), WOOD, 6)
        if k < 4:
            g.box((x + .27, y - 1.7, 3.42), (3.6, 3.6, .07), rgb('8d8478'), WOOD, .16, .6); g.box((x + .27, y - 1.7, .55), (3.2, 3.6, .09), rgb('8b7a60'), WOOD, .16, .6)
            for j in range(7): g.ball((x + 1.62 + .08 * j, y - .4 - j * .45, 1.75 + r.normal(0, .06)), (.12, .19, .3), rgb('c23a22') * r.uniform(.8, 1.12), CLOTH, 8)
    for k in range(3): g.person((-23.6 + k * .7, 98 - k * 2.6, .62), 1.2 + k, ['stand', 'phone', 'sit'][k], ['2d3038', 'b5402e', '3a4152'][k], '22242a', cell=.046)
    g.save('lawn', floor=None, rays=40)
if what == 'bridge':
    # A single stone arch; whoever looks stands behind its parapet.
    ST = rgb('8b877c'); top = lambda x: 12.9 - 7.2 * smooth(13, 62, abs(x)); xs = np.r_[np.linspace(-62, -12, 26), np.linspace(-11.6, 11.6, 40), np.linspace(12, 62, 26)]
    under = lambda x: np.sqrt(max(0, 11.6 ** 2 - x * x)) * .96 if abs(x) < 11.6 else -1.5
    for d, o in ((-.55, 1), (-6.2, -1)):
        for a, b in zip(xs[:-1], xs[1:]):
            n = 9; za = np.linspace(under(a), top(a), n); zb = np.linspace(under(b), top(b), n); P = np.vstack([np.c_[np.full(n, a), np.full(n, d), za], np.c_[np.full(n, b), np.full(n, d), zb]]); g.add(P, np.tile([0, o, 0], (2 * n, 1)), ST * r.uniform(.93, 1.05), STONE, [t for i in range(n - 1) for t in ((i, i + n, i + n + 1), (i, i + n + 1, i + 1))])
        for a, b in zip(xs[:-1], xs[1:]):  # parapet with a coping
            q = d - .12 * o
            g.box(((a + b) / 2, q, (top(a) + top(b)) / 2 + .4), (b - a + .01, .3, .9), ST * r.uniform(.94, 1.06), STONE, cell=1.); g.box(((a + b) / 2, q, (top(a) + top(b)) / 2 + .9), (b - a + .01, .42, .12), ST * 1.12, CONCRETE, cell=1.)
        t = np.linspace(0, np.pi, 30)
        for a, b in zip(t[:-1], t[1:]):  # ring of cut stones
            f = lambda q, R_: (np.cos(q) * R_, d + .05 * o, np.sin(q) * R_ * .96); g.patch(f(a + .006, 11.55), f(b - .006, 11.55), f(b - .006, 12.35), f(a + .006, 12.35), ST * r.uniform(1., 1.18), CONCRETE, .5)
            if d == -.55: g.patch(*[(np.cos(q) * 11.6, w, np.sin(q) * 11.6 * .96) for q, w in ((a, -.55), (b, -.55), (b, -6.2), (a, -6.2))], ST * .9, STONE, .9); 
    k = g.k
    for a, b in zip(xs[:-1], xs[1:]): g.patch((a, -.85, top(a)), (b, -.85, top(b)), (b, -5.9, top(b)), (a, -5.9, top(a)), rgb('97938a') * r.uniform(.95, 1.05), STONE, 1.)
    P = np.vstack(g.P); I = 0
    for i in range(len(g.N)):  # the vault faces the water
        c = g.P[i].mean(0); 
        if g.M[i][0] == STONE and abs(c[1] + 3.375) < .3 and abs(c[0]) < 11.7 and c[2] < 11.4: g.N[i] = np.tile(-np.r_[c[0], 0, c[2]] / np.hypot(c[0], c[2]), (len(g.N[i]), 1))
    g.save('bridge', floor=0., rays=40, reach=20.)
