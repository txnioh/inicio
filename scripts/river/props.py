"""Everything built by hand on the river. blender -b --factory-startup -P props.py -- raft|moored|quay|lawn|bridge"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from solid import *
from world import L, R, ground
what = sys.argv[-1]; g = Solid(5); r = g.r
BAMBOO, CANE, DARK = rgb('e2c98c'), rgb('b8713f'), rgb('3a2f33')
TILE, GOLD, RED, POST, CREAM = rgb('2f7f7d'), rgb('e3b04b'), rgb('d8402f'), rgb('8a3b30'), rgb('f6ecd2')
def lantern(g, x, y, z, k=1., cord=.25):
    g.tube([(x, y, z + .2 * k), (x, y, z + .2 * k + cord)], .008, DARK, PLAIN, 4); g.ball((x, y, z), (.17 * k, .17 * k, .15 * k), RED, GLOW, 9)
    for d in (-.14, .14): g.tube([(x, y, z + d * k - .025 * k), (x, y, z + d * k + .025 * k)], .075 * k, GOLD, PLAIN, 10)
    g.tube([(x, y, z - .16 * k), (x, y, z - .4 * k)], [.02 * k, .035 * k], GOLD, PLAIN, 6)
def pavilion(g, x, y, b, w, h, tile=TILE):
    """Four red posts and a roof whose corners turn up."""
    g.box((x, y, b + .02), (w * 1.12, w * 1.12, .5), rgb('cfc6b2'), CONCRETE, cell=.8); b += .27
    for sx in (-1, 1):
        for sy in (-1, 1): g.tube([(x + sx * w * .44, y + sy * w * .44, b), (x + sx * w * .44, y + sy * w * .44, b + h)], .085, POST, WOOD, 9); g.ball((x + sx * w * .44, y + sy * w * .44, b + .04), (.15, .15, .1), rgb('b9b1a0'), CONCRETE, 7); lantern(g, x + sx * w * .44, y + sy * w * .66, b + h - .55, .9)
    for s0 in (-1, 1): g.box((x, y + s0 * w * .44, b + h - .1), (w, .12, .22), POST, WOOD); g.box((x + s0 * w * .44, y, b + h - .1), (.12, w, .22), POST, WOOD); g.box((x, y + s0 * w * .44, b + h - .32), (w * .84, .05, .1), GOLD, PLAIN); g.box((x + s0 * w * .38, y, b + .42), (.36, w * .8, .07), POST * 1.1, WOOD)
    def f(u, v, e=0.):
        a = u * 6.2832; k = 1 / max(abs(np.cos(a)), abs(np.sin(a))); c = (k - 1) / .4142; q = .04 + .96 * v; r_ = w * .74 * q * (1 + .07 * c ** 3 * v); return (x + np.cos(a) * k * r_, y + np.sin(a) * k * r_, b + h + e + w * .5 * (1 - v) ** 1.75 + .42 * c ** 3 * v ** 4)
    ribs = lambda u, v: tile * (.86 + .22 * (int(u * 64) % 2)) if v < .95 else GOLD
    g.sheet(f, 64, 12, ribs, WOOD); g.sheet(lambda u, v: f(u, v, -.09), 64, 8, POST * .8, WOOD); g.sheet(lambda u, v: (*f(u, 1)[:2], f(u, 1)[2] - .1 * v), 64, 1, GOLD, PLAIN)
    for c in range(4): a = (c + .5) / 4; g.tube([np.array(f(a, v)) + [0, 0, .04] for v in np.linspace(0, 1, 9)], .05, tile * .8, WOOD, 6); lantern(g, *(np.array(f(a, 1.)) - [0, 0, .5]), .7)
    g.ball((x, y, b + h + w * .5 + .12), (.16, .16, .26), GOLD, PLAIN, 9)
def post(g, x, y, b, h=2.5):
    """A lamp of wood and paper."""
    g.box((x, y, b + .1), (.42, .42, .3), rgb('b9b1a0'), CONCRETE); g.tube([(x, y, b), (x, y, b + h)], .06, POST, WOOD, 8); g.box((x, y, b + h + .28), (.36, .36, .5), rgb('ffe6a8'), GLOW)
    for sx in (-1, 1):
        for sy in (-1, 1): g.box((x + sx * .18, y + sy * .18, b + h + .28), (.04, .04, .54), POST, WOOD)
    g.sheet(lambda u, v: (x + np.cos(u * 6.2832 + .785) * .42 * v, y + np.sin(u * 6.2832 + .785) * .42 * v, b + h + .56 + .24 * (1 - v) ** 1.5), 4, 5, TILE, WOOD)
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
    for x, y in ((-1.02, 1.62), (1.02, 1.62), (-1.02, -1.95), (1.02, -1.95)): lantern(g, x, y, 1.98, .85, .12)
    for x in np.linspace(-.38, .38, 5): g.tube([(x, 3.9, .2), (x, 4.3, .22)], .085, BAMBOO * 1.05, WOOD, 9)
    posts = [(-.98, -1.7), (.98, -1.7), (-.98, 1.45), (.98, 1.45)]
    for x, y in posts: g.tube([(x, y, .2), (x, y, 2.28)], .035, CANE, WOOD, 7, nodes=.5)
    for x in (-.98, .98): g.tube([(x, -1.9, 2.26), (x, 1.7, 2.26)], .03, CANE, WOOD, 6); g.tube([(x, -1.7, .85), (x, .1, .85)], .026, CANE, WOOD, 6); [g.tube([(x, y, .22), (x, y, .85)], .016, CANE, WOOD, 5) for y in np.linspace(-1.5, 0, 6)]
    for y in (-1.7, -.1, 1.45): g.tube([(-1.08, y, 2.28), (-.5, y, 2.42), (0, y, 2.47), (.5, y, 2.42), (1.08, y, 2.28)], .022, CANE, WOOD, 5)
    roof = lambda e: (lambda u, v: ((u - .5) * 2.5, -2.1 + v * 4.05, 2.52 + e - .22 * (2 * u - 1) ** 2 - .05 * max(0, abs(2 * v - 1) - .75) * 4 - .012 * np.sin(v * 25) * (2 * u - 1) ** 2))
    g.sheet(roof(0), 40, 60, lambda u, v: TILE * 1.1 if min(v, 1 - v) < .06 or min(u, 1 - u) < .07 else GOLD if min(v, 1 - v) < .085 or min(u, 1 - u) < .1 else CREAM); g.sheet(roof(-.02), 14, 20, rgb('d9c49a'))
    for x in (-1.25, 1.25): g.sheet(lambda u, v, x=x: (x + .004 * np.sin(v * 60), -2.1 + v * 4.05, 2.3 - u * .13 - .012 * np.sin(v * 44)), 2, 40, lambda u, v: GOLD if u > .6 else TILE)
    chair(g, -.45, .2); chair(g, .42, .15)
    g.person((-.45, .42, .13), .05, 'sit', 'fbf3e6', '3b5f8f', hair='4a2f3a', vest='d8503f', sash='e3b04b', eyes='b0702f', cell=.024)
    g.person((.42, .37, .13), -.12, 'sit', 'e9f2ee', '2f5f66', hair='25364f', vest='2f8f8a', sash='f0d9a0', cell=.024)
    h = g.person((-.45, -3.05, .22), .1, 'pole', 'efe2c4', '6a5140', hair='2f2a33', vest='3f7f74', sash='c9713a', hat='d9b565', cell=.024)
    g.tube([h + [-.25, -.5, -2.1], h, h + [.14, .28, 1.6]], .021, BAMBOO * .9, WOOD, 7, nodes=.5)
    g.person((.35, 3.1, .22), -.35, 'crouch', 'fdf6ea', 'c8dcd8', hair='6a3f35', vest='e08a9a', sash='8fc7c0', eyes='8a5fb0', cell=.024)
    for x in (-.3, .1): g.ball((x, -2.45, .4), (.2, .16, .18), rgb('c8402c'), CLOTH, 8)
    g.save('raft', floor=0.)
if what == 'moored':
    deck(g, 11, 8.2, 2., rgb('e0cb95'), .9, 5, 8, 0.); g.save('moored', floor=0., rays=32)
def along(curve, y0, y1, step=1.):
    """Points of a bank between two distances, with the direction inland."""
    c = curve[(curve[:, 1] > y0 - 12) & (curve[:, 1] < y1 + 12)]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]; t = np.arange(0, s[-1], step); p = np.c_[np.interp(t, s, c[:, 0]), np.interp(t, s, c[:, 1])]; d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); m = (p[:, 1] >= y0) & (p[:, 1] <= y1); return p[m], np.c_[d[:, 1], -d[:, 0]][m]
def strip(g, p, n, s0, z0, s1, z1, col, mat, vary=0.):
    a = np.c_[p + n * s0, np.full(len(p), z0)]; b = np.c_[p + n * s1, np.full(len(p), z1)]
    for i in range(len(p) - 1): g.patch(a[i], b[i], b[i + 1], a[i + 1], col * (1 + (r.normal(0, vary) if i % 3 == 0 else 0)), mat, .75)
def hgt(x, y): return float(ground(np.array([float(x)]), np.array([float(y)]), False)[0])
CON, YEL = rgb('d6ccb6'), rgb('b08a55')
if what == 'quay':
    p, n = along(R, 2, 59.6, .9)
    strip(g, p, n, 0, -1.6, 0, .5, CON * .8, CONCRETE); strip(g, p, n, 0, .5, 1.95, .52, CON, CONCRETE, .03)
    for s0, z in ((1.95, .52), (3.35, .72)):
        strip(g, p, n, s0, z, s0, z + .1, CON * .85, CONCRETE); strip(g, p, n, s0, z + .1, s0 - .001, z + .2, YEL * .85, CONCRETE); strip(g, p, n, s0, z + .2, s0 + .13, z + .2, YEL, CONCRETE); strip(g, p, n, s0 + .13, z + .2, s0 + (1.4 if z < .6 else 2.3), z + .2, CON * (1.03 if z < .6 else .74), CONCRETE, .03)
    # Steps from the towpath up to the landing.
    for k in range(9): g.box((19.2, 58.7 + k * .55, .35 + k * .15), (5.6, .62, .5), CON * (1.05 if k % 2 else .97), CONCRETE, cell=.6)
    for x in (16.3, 22.1): g.box((x, 61.2, 1.1), (.35, 5.6, 2.9), rgb('b4b2a6'), STONE, cell=.6)
    # The old stone wall of the landing, and the paving behind it.
    q, m = along(R, 61, 84, .8); W = rgb('b4b2a6')
    strip(g, q, m, -.15, -1.4, 0, 1.78, W, STONE); strip(g, q, m, -.12, 1.78, .55, 1.86, rgb('d8cfba'), CONCRETE, .05); strip(g, q, m, -.12, 1.7, -.12, 1.86, rgb('d8cfba'), CONCRETE)
    strip(g, q, m, .55, 1.86, .55, 1.6, W, STONE)
    for x, y, a, b in ((12.4, 60.8, 5.6, 2.2), (8.6, 63.4, 3.2, 1.7)): g.box((x, y, .32), (a, b, .55), rgb('cfc6b2'), CONCRETE, .06, .6)
    for k in range(14): g.box((9.6 + k * .46, 59.4, .4), (.4, 1.7, .05), rgb('b8895a'), WOOD, .05, .5, vary=.09)
    # Rocks at the foot of the wall.
    for k in range(60):
        i = r.integers(len(q)); c = q[i] - m[i] * r.uniform(-.1, .9); s = r.uniform(.25, .8); b = len(g.P); g.ball((c[0], c[1], r.uniform(-.25, .15)), (s, s * r.uniform(.6, 1), s * r.uniform(.4, .7)), rgb('a9b4ba') * r.uniform(.8, 1.15), ROCK, 7); P = g.P[b]; P += g.N[b] * (fbm(P[:, 0] * 2.1, P[:, 1] * 2.1 + P[:, 2] * 1.7, 3, k) * .3 * s)[:, None]
    # Sign, folded umbrella, parasol, fence of the towpath.
    for x in (16.0, 17.35): g.box((x, 35.2, 1.55), (.05, .05, 1.5), DARK, PLAIN)
    g.box((16.68, 35.15, 2.05), (1.32, .05, .72), rgb('7a4a35'), WOOD); g.box((16.68, 35.15, 2.45), (1.6, .3, .06), TILE, WOOD); g.box((17.6, 38.6, 1.05), (.5, .5, .35), rgb('9a6a45'), WOOD); g.tube([(17.6, 38.6, 1), (17.6, 38.6, 3.3)], .025, rgb('d8d8d8'), PLAIN, 6)
    for k in range(8):
        a = k * np.pi / 4; c = [rgb('e8734a'), rgb('f6e3bd')][k % 2]; g.sheet(lambda u, v, a=a: (17.6 + np.cos(a + u * .785) * (.03 + .27 * v), 38.6 + np.sin(a + u * .785) * (.03 + .27 * v), 3.35 - 1.5 * v + .05 * np.sin(u * 3.14) * v), 3, 6, c)
    def parasol(x, y, z, R_, h, c):
        g.tube([(x, y, z), (x, y, z + h)], .03, rgb('c8c8c8'), PLAIN, 6); g.sheet(lambda u, v: (x + np.cos(u * 6.2832) * R_ * v, y + np.sin(u * 6.2832) * R_ * v, z + h - .5 * v ** 1.2 * R_ / 1.5), 32, 8, lambda u, v: c if .3 < v < .84 or v > .93 else CREAM)
    parasol(16.6, 72, hgt(16.6, 72), 1.7, 2.35, rgb('e8734a'))
    CLOTHES = (('f7efe0', '2f8f8a', 'e3b04b'), ('d8503f', 'fbf3e6', 'e3b04b'), ('3f6fa8', 'e6eef2', 'f0d9a0'), ('f2c6cf', 'fdf6ea', 'c9566a'), ('6f9f5f', 'f3ead2', '8a5a3a'), ('584a7a', 'e9e3f0', 'e3b04b'), ('f0c45f', '8a4a35', 'fbf3e6'), ('fdf6ea', '7fb7c9', '2f5f8f'))
    for i, (x, y, po, tu) in enumerate(((13.2, 60.7, 'sit', 2.6), (9.4, 67.5, 'stand', 2.4), (10.1, 67.9, 'phone', 2.9), (9.9, 69.0, 'stand', .4), (7.4, 73.4, 'phone', 2.5), (9.2, 74.6, 'walk', 3.0), (10.4, 75.0, 'stand', 1.4), (11.2, 76.2, 'stand', 3.6), (11.9, 77.5, 'walk', .5), (21.6, 70.4, 'walk', 2.2), (8.4, 92, 'walk', .3), (9.6, 94, 'walk', 3.1))):
        z = .62 if y < 62 else max(hgt(x, y), 1.8); t, l, b = CLOTHES[i * 5 % 8]; g.person((x, y, z), tu, po, t, l, cell=.026, hair=['2f2a33', '6a4030', '25364f', 'b98a5a', '8a3a35'][i % 5], robe=l if po != 'sit' and i % 4 else None, sash=b, hat='d9b565' if i % 4 == 1 else None, size=r.uniform(1.6, 1.78))
    g.box((13.2, 60.55, .82), (.42, .42, .42), rgb('b08a5a'), WOOD)
    for x, y in ((9.2, 88), (8.3, 101), (7.2, 79), (12.6, 84)): post(g, x, y, hgt(x, y))
    for y in (12, 24, 48): post(g, 17.5, y, .9, 1.9)
    g.box((8.9, 85.5, hgt(8.9, 85.5) + .6), (.9, .7, .8), rgb('b8895a'), WOOD, vary=.06); g.save('quay', floor=0., rays=40)
if what == 'lawn':
    z = lambda x, y: hgt(x, y)
    pavilion(g, 18.2, 100, z(18.2, 100), 3.6, 2.5); pavilion(g, 27.5, 105, z(27.5, 105), 4.6, 2.9)
    # A lantern as large as a balloon, tied to the ground.
    bx, by, bz = 16.6, 91., 8.2; g.sheet(lambda u, v: (bx + np.cos(u * 6.2832) * np.sin(.35 + v * 2.44) * (1.62 + .07 * abs(np.sin(u * 12 * 3.1416))), by + np.sin(u * 6.2832) * np.sin(.35 + v * 2.44) * (1.62 + .07 * abs(np.sin(u * 12 * 3.1416))), bz + 1.5 * np.cos(.35 + v * 2.44)), 96, 16, RED, GLOW)
    for d in (-1.45, 1.45): g.tube([(bx, by, bz + d - .1), (bx, by, bz + d + .1)], .62, GOLD, PLAIN, 24)
    g.tube([(bx, by, bz - 1.5), (bx, by, bz - 2.6)], [.10, .2], GOLD, CLOTH, 12); g.tube([(bx, by, bz - 1.6), (bx + .1, by, z(bx, by))], .02, rgb('8a5a3a'), PLAIN, 5)
    for x, y, h in ((13.6, 99, 7.2), (20.9, 94, 5.2), (12.9, 95.5, 5.6)):
        b = z(x, y); g.tube([(x, y, b), (x, y, b + h)], .05, POST, WOOD, 6); g.ball((x, y, b + h), (.09, .09, .14), GOLD, PLAIN, 6); g.sheet(lambda u, v: (x + .03 + (.55 - .18 * v) * u, y + .12 * np.sin(u * 5 + v * 4) * u, b + h - .1 - 2.9 * v - .1 * u), 8, 16, lambda u, v: GOLD if u > .86 or v > .94 else RED)
    # Green fence along the edge of the lawn.
    f = np.array([(17.5, 90), (20, 85.5), (23, 81.5), (26.5, 78), (30.5, 75.5)]); t = np.linspace(0, 4, 21); fx = np.interp(t, range(5), f[:, 0]); fy = np.interp(t, range(5), f[:, 1]); top = [(x, y, z(x, y) + 1.05) for x, y in zip(fx, fy)]
    g.tube(top, .035, POST * 1.1, WOOD, 6); g.tube([(x, y, h - .45) for x, y, h in top], .025, POST * 1.1, WOOD, 6); [g.tube([(x, y, h - 1.3), (x, y, h + .06)], .04, POST * 1.1, WOOD, 6) for x, y, h in top]
    for i, (x, y, po, tu) in enumerate(((17.8, 98.3, 'stand', 1), (18.9, 97.2, 'stand', 2.4), (24.3, 98.4, 'walk', 1.5), (25.2, 97.6, 'stand', 3), (28.3, 99.6, 'stand', 4), (24.2, 86.6, 'walk', 1.8), (25.0, 87.5, 'phone', 2.6))):
        t, l, b = (('d8503f', 'fbf3e6', 'e3b04b'), ('3f6fa8', 'e6eef2', 'f0d9a0'), ('f2c6cf', 'fdf6ea', 'c9566a'), ('f7efe0', '2f8f8a', 'e3b04b'))[i % 4]; g.person((x, y, z(x, y)), tu, po, t, l, cell=.036, robe=l, sash=b, hair=['2f2a33', '6a4030', '25364f'][i % 3], size=r.uniform(1.58, 1.78))
    # Landing on the left bank: a long shed on posts, life jackets hanging from it.
    for k in range(5):
        x, y = -25.6 + k * .55, 104 - k * 3.4
        for d in (-1.3, 1.3): g.tube([(x + d, y, -.8), (x + d, y, 3.5 if d < 0 else 3.1)], .06, rgb('6d5a44'), WOOD, 6)
        if k < 4:
            g.box((x + .27, y - 1.7, 3.42), (3.6, 3.6, .07), rgb('3a8583'), WOOD, .16, .6); g.box((x + .27, y - 1.7, .55), (3.2, 3.6, .09), rgb('8b7a60'), WOOD, .16, .6)
            lantern(g, x + 1.75, y - 1.7, 2.75, 1.5, .2)
    for k in range(3): g.person((-23.6 + k * .7, 98 - k * 2.6, .62), 1.2 + k, ['stand', 'phone', 'sit'][k], ['f7efe0', 'd8503f', '3f6fa8'][k], '2f5f66', sash='e3b04b', cell=.04)
    g.save('lawn', floor=None, rays=40)
if what == 'bridge':
    # A single stone arch; whoever looks stands behind its parapet.
    ST = rgb('bdbbae'); top = lambda x: 12.9 - 7.2 * smooth(13, 62, abs(x)); xs = np.r_[np.linspace(-62, -12, 26), np.linspace(-11.6, 11.6, 40), np.linspace(12, 62, 26)]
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
    for a, b in zip(xs[:-1], xs[1:]): g.patch((a, -.85, top(a)), (b, -.85, top(b)), (b, -5.9, top(b)), (a, -5.9, top(a)), rgb('cfc6b2') * r.uniform(.95, 1.05), STONE, 1.)
    P = np.vstack(g.P); I = 0
    for i in range(len(g.N)):  # the vault faces the water
        c = g.P[i].mean(0); 
        if g.M[i][0] == STONE and abs(c[1] + 3.375) < .3 and abs(c[0]) < 11.7 and c[2] < 11.4: g.N[i] = np.tile(-np.r_[c[0], 0, c[2]] / np.hypot(c[0], c[2]), (len(g.N[i]), 1))
    g.save('bridge', floor=0., rays=40, reach=20.)
