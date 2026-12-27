"""The climber and the bare branches beside the bridge, leaf by leaf, following the branches of the photograph."""
import sys, os, struct, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
r = np.random.default_rng(11); F, TILT, EYE = 1387., np.arctan(45 / 1387), 14.5
def at(px, py, z):
    x = (px - 750) / F * z; y = -(py - 1000) / F * z; c, s = np.cos(TILT), np.sin(TILT); return np.array([x, s * y + c * z, EYE + c * y - s * z])

# --- Leaf pictures: four of them, drawn from an outline, veins, blotches and insect holes ------
N = 512; v, u = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N, indexing='ij'); v = 1 - v; X = (u - .5) * 2; atlas = np.zeros((N * 2, N * 2, 4))
def lin(h): return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
def draw(k, wide, base, vein, blotch, edge, spots, holes, heart):
    t = (v - .04) / .92; rag = .02 * fbm(u * 7 + k, v * 7, 3, k)
    if heart:
        a = np.arctan2(X, (t - .36) * 1.3); rr = np.hypot(X, (t - .36) * 1.3); f = np.abs(a)
        lobe = (.70 + .055 * np.cos(a * 5) * smooth(2.8, .5, f) + .14 * np.exp(-(a / .22) ** 2) + .02 * np.cos(a * 19)) * (1 - .3 * smooth(1.5, 3., f)) - .34 * np.exp(-((f - np.pi) / .28) ** 2)
        d = lobe + rag * 2 - rr; ribs = [0, .62, -.62, 1.25, -1.25, 1.9, -1.9]; vd = np.min([np.where(np.cos(a - q) > 0, np.abs(np.sin(a - q)) * rr, 9) + .004 for q in ribs], 0); side = np.abs(np.sin((rr * 11 - np.abs(a) * 1.5) * np.pi))
    else:
        w = wide * np.clip(np.sin(np.pi * np.clip(t, 0, 1) ** .85), 0, 1) ** .75; d = np.where((t > 0) & (t < 1), w + rag - np.abs(X), -1); vd = np.abs(X) + .003; side = np.abs(np.sin((t * 11 - np.abs(X) * 5) * np.pi))
    n1 = fbm(u * 3 + k * 9, v * 3, 5, 60 + k); n2 = fbm(u * 24, v * 24, 3, 70 + k); c = lin(base)[None, None] * (1 + .22 * n1 + .12 * n2)[..., None]
    mixin = lambda c, q, m: c * (1 - m[..., None]) + lin(q) * m[..., None]
    c = mixin(c, vein, .75 * np.exp(-(vd / .012) ** 2)); c = mixin(c, vein, .32 * np.exp(-(side / .16) ** 2) * smooth(0, .05, d)); c = mixin(c, blotch, .8 * smooth(.12, .5, n1 + spots)); c = mixin(c, edge, smooth(.07, .0, d + .05 * n1) * .7)
    s = fbm(u * 13, v * 13, 2, 80 + k); c = mixin(c, '4a2f1c', smooth(.42, .56, s + spots * .5) * .9); al = smooth(-.004, .006, d) * (1 - (smooth(.40, .44, fbm(u * 8 + 5, v * 8, 3, 90 + k)) if holes else 0))
    y, x = divmod(k, 2); atlas[y * N:(y + 1) * N, x * N:(x + 1) * N] = np.dstack([np.clip(c, 0, 1), al])
draw(0, .8, '5f7f33', '9dae66', '8aa040', '7d8a3a', -.25, 1, 1); draw(1, .8, '93993a', 'c0bb70', '8a6a30', '7a5228', .02, 1, 1); draw(2, .52, '51432a', '857248', '4c3420', '3d2a1c', -.05, 0, 0); draw(3, .42, '4c6641', '8c9c70', '5d7148', '5a5f38', -.4, 0, 0)
im = (atlas * 255 + .5).astype('u1'); raw = b''.join(b'\0' + row.tobytes() for row in im); ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d)); os.makedirs(OUT + '/tex', exist_ok=True)
open(OUT + '/tex/leaf.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', N * 2, N * 2, 8, 6, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 6)) + ch(b'IEND', b''))

P, Nn, U, D, I = [], [], [], [], []
def tube(pts, rad, sides=6, shade=.75, kind=128):
    pts = np.array(pts); n = len(pts); k = len(P)
    for j in range(n):
        w = pts[min(j + 1, n - 1)] - pts[max(j - 1, 0)]; w /= np.linalg.norm(w) + 1e-9; a = np.cross(w, [.2, .1, .95]); a /= np.linalg.norm(a) + 1e-9; b = np.cross(w, a)
        for q in range(sides + 1): c = a * np.cos(q * 2 * np.pi / sides) + b * np.sin(q * 2 * np.pi / sides); P.append(pts[j] + c * rad[j]); Nn.append(c); U.append((q / sides, j / n)); D.append((int(255 * shade * (.75 + .25 * c[2])), int(min(1, .004 / rad[j]) * 160), 128, kind))
    for j in range(n - 1):
        for q in range(sides): a = k + j * (sides + 1) + q; I.extend([a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1])
def leaf(p, way, up, size, kind, shade=1.):
    way = way / np.linalg.norm(way); side = np.cross(way, up); side /= np.linalg.norm(side) + 1e-9; up = np.cross(side, way); k = len(P); cup = r.uniform(-.05, .3); dr = r.uniform(.0, .45); tw = r.normal(0, .25); y0, x0 = divmod(kind, 2); wide = 1. if kind < 2 else .95; tint = int(r.integers(40, 216))
    if kind == 2: cup = r.uniform(.3, .9); dr = r.uniform(.2, .9)
    for j in range(5):
        t = j / 4
        for q in range(3):
            s = (q - 1) * .5; ss = side * np.cos(tw * t) + up * np.sin(tw * t); p1 = p + way * size * t + ss * s * size * wide - np.array([0, 0, 1]) * dr * size * t * t * .6 + up * abs(s) * cup * size * (1 + .3 * np.sin(j * 2.1 + q))
            P.append(p1); n = up + side * -s * cup * 1.6 + way * dr * t * .7; Nn.append(n / np.linalg.norm(n)); U.append(((x0 + .008 + q * .492) / 2, (y0 + .008 + (1 - t) * .984) / 2)); D.append((int(255 * shade), int(90 + 160 * t), tint, 0))
    for j in range(4):
        for q in range(2): a = k + j * 3 + q; I.extend([a, a + 1, a + 3, a + 1, a + 4, a + 3])
def spline(pts, n=10, wob=.0):
    p = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]]); o = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=False): a, b, c, d = p[i - 1:i + 3]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    o = np.array(o + [p[-2]]); return o + np.stack([fbm(np.arange(len(o)) / 5 + q * 40 + len(P), np.zeros(len(o)), 3, 13) for q in range(3)], 1) * wob
def grow(p, w, length, rad, depth, leaves, tone, droop):
    n = max(3, int(length / .07)); pts = [p]; w = w / np.linalg.norm(w)
    for i in range(n): w = w + r.normal(0, .17, 3) - np.array([0, 0, droop]) * .05; w /= np.linalg.norm(w); pts.append(pts[-1] + w * length / n)
    pts = np.array(pts); tube(pts, np.linspace(rad, max(.0016, rad * .35), n + 1), 4 if rad > .004 else 3)
    for i in range(1, n):
        if depth and r.random() < 2.1 / n: s = r.normal(0, 1, 3) * [1, .8, .8] + w * .9; grow(pts[i], s, length * r.uniform(.35, .65), rad * .55, depth - 1, leaves, tone, droop)
        if r.random() < leaves * length / n * 16: hang(pts[i], tone)
    if r.random() < leaves * 1.2: hang(pts[-1], tone)
def hang(p, tone, size=None, shade=None):
    a = r.random() * 6.283; k = r.choice(4, p=tone); out = np.array([np.cos(a), np.sin(a), r.uniform(-1.1, .15)])
    if k == 2: out[2] -= 1.2
    s = size or {0: .098, 1: .088, 2: .125, 3: .1}[k] * r.uniform(.6, 1.25); stem = p + out * .035 + r.normal(0, .008, 3); tube([p, (p + stem) / 2 - [0, 0, .004], stem], [.0014] * 3, 3, .8, 100)
    # Climber leaves turn their faces to the light: up, and towards the open river.
    leaf(stem, out + [0, 0, -.25], np.array([.35, -.55, .8]) + r.normal(0, .45, 3), s, k, shade or r.uniform(.72, 1.))
UP, LOW = (.58, .10, .26, .06), (.56, .17, .04, .23)
def limb(points, r0, r1, kids, length, leaves, tone, droop=.4, wob=.02):
    p = spline(np.array([at(*q) for q in points]), 10, wob); tube(p, np.linspace(r0, r1, len(p)), 8)
    for k in range(kids):
        i = int(len(p) * r.uniform(.12, .99)); w = p[min(i + 1, len(p) - 1)] - p[i - 1]; w /= np.linalg.norm(w); grow(p[i], w * .7 + r.normal(0, .75, 3) * [1, .8, 1], length * r.uniform(.5, 1.2), max(.003, (r0 + (r1 - r0) * i / len(p)) * .4), 2, leaves, tone, droop)
    return p
# Pixels of the photograph, and how far away the branch is.
limb([(-420, 640, 3.2), (0, 515, 3.1), (150, 482, 3.1), (270, 466, 3.0), (370, 440, 3.0), (470, 462, 2.9), (560, 500, 2.9)], .022, .004, 15, .55, .55, UP)
limb([(-420, 560, 2.9), (0, 662, 2.8), (130, 706, 2.8), (245, 738, 2.8), (340, 745, 2.8), (470, 768, 2.8), (600, 762, 2.8)], .03, .003, 16, .5, .34, UP)
limb([(-420, 760, 3.1), (0, 735, 3.1), (90, 768, 3.1), (190, 800, 3.0), (300, 828, 3.0), (430, 832, 3.0), (590, 846, 3.0)], .02, .003, 15, .42, .22, UP)
limb([(-420, 120, 3.4), (0, 240, 3.2), (90, 300, 3.1), (190, 322, 3.0), (270, 352, 3.0), (370, 372, 2.9), (460, 372, 2.9), (545, 425, 2.9)], .017, .003, 17, .45, .75, UP)
limb([(-420, 60, 3.0), (0, 70, 2.9), (70, 120, 2.9), (150, 200, 2.9), (215, 225, 2.9), (290, 285, 2.9)], .012, .003, 11, .36, .7, UP); limb([(-420, -120, 2.9), (0, -10, 2.8), (80, 10, 2.8), (150, 40, 2.8)], .01, .003, 8, .28, .8, UP)
v0 = limb([(545, 425, 2.9), (590, 520, 2.85), (618, 640, 2.8), (634, 760, 2.8), (632, 880, 2.8), (690, 965, 2.8), (712, 1060, 2.8), (722, 1130, 2.8)], .0035, .0018, 4, .1, .3, (.85, .15, 0, 0), .8, .006)
for p in v0[18::3]: hang(p, (.85, .15, 0, 0))
for a, b, c, d, z in ((240, 740, 225, 1010, 2.8), (330, 830, 330, 960, 3.), (120, 800, 95, 1130, 3.), (300, 960, 330, 1420, 3.)): 
    p = limb([(a, b, z), ((a + c) / 2 + 12, (b + d) / 2, z), (c, d, z)], .0035, .002, 3, .15, .5, (.75, .25, 0, 0), .8)
    for q in p[2::2]: hang(q, (.75, .25, 0, 0))
# The tangle at the lower left, thicker towards the corner.
for q in ([(-400, 1330, 3.6), (0, 1392, 3.5), (120, 1404, 3.5), (240, 1420, 3.4), (330, 1500, 3.4)], [(-400, 1480, 3.2), (0, 1545, 3.2), (80, 1600, 3.2), (170, 1662, 3.1), (240, 1770, 3.1), (330, 1850, 3.), (420, 1960, 3.)], [(-400, 1750, 3.), (0, 1715, 3.1), (60, 1770, 3.1), (190, 1748, 3.1), (330, 1760, 3.)],
          [(-400, 1180, 3.8), (0, 1240, 3.7), (150, 1215, 3.7), (270, 1290, 3.6), (380, 1330, 3.6), (470, 1350, 3.5), (520, 1420, 3.5), (515, 1520, 3.5)], [(-400, 2050, 2.8), (0, 1980, 2.8), (180, 1930, 2.8), (350, 1960, 2.8), (520, 1900, 2.8)], [(60, 1000, 3.6), (90, 1200, 3.6), (70, 1400, 3.5), (90, 1640, 3.4), (60, 1800, 3.3)]):
    limb(q, .016, .004, 17, .42, .75, LOW, .5)
edge = lambda y: np.interp(y, [900, 1000, 1150, 1300, 1420, 1500, 1650, 1800, 1900, 2000, 2150], [60, 250, 330, 380, 440, 520, 545, 570, 640, 600, 620])
k = 0
while k < 1050:
    y = 2220 - 1280 * r.random() ** 1.5; x = r.uniform(-420, edge(y) + 20); dn = fbm(np.array(x / 130), np.array(y / 130), 3, 4)
    if dn < -.12 or r.random() > .35 + .65 * smooth(1000, 1700, y): continue
    z = r.uniform(2.7, 4.6); p = at(x, y, z); hang(p, LOW, shade=float(np.clip(1.08 - (z - 2.7) * .33 - .18 * smooth(0, -.3, dn) + r.normal(0, .06), .3, 1))); k += 1
    if k % 6 == 0: grow(p, r.normal(0, 1, 3) + [0, 0, .4], r.uniform(.2, .5), .004, 1, .5, LOW, .5)
# Where it comes from: a stem as thick as an arm that creeps along the parapet from the left bank.
for a in ([(-15.5, -1.2, 9.4), (-14.2, -.35, 11.6), (-12.8, -.42, 13.35), (-10, -.35, 13.8), (-7, -.45, 13.86), (-4.6, -.3, 13.95), (-3.3, .4, 14.5), (-2.9, 1.6, 15.1), (-2.7, 2.9, 15.6)], [(-6.2, -.4, 13.9), (-4.2, -.1, 13.9), (-3.4, 1.2, 13.7), (-2.6, 2.7, 13.6)], [(-8, -.3, 13.8), (-5.4, .2, 13.3), (-3.6, 1.6, 12.9), (-2.9, 2.9, 12.8)]):
    p = spline(np.array(a, float), 8, .07); tube(p, np.linspace(.07, .024, len(p)), 7)
    for q in p[4::3]: grow(q, r.normal(0, 1, 3) * [1, .7, .6] + [0, .3, .25], r.uniform(.4, 1.), .007, 1, .55, LOW, .6)
for k in range(1900):
    t = r.random(); x = -16 + 13.4 * t; h = 13.95 - abs(r.normal(0, 1)) * (1.9 - .9 * t) + .25 * r.random(); hang(np.array([x, -.5 + r.random() ** 2 * .45, h]), LOW, shade=float(r.uniform(.4, .95)))
save_mesh('foliage', P, Nn, D, I, U); print('foliage', len(P), len(I) // 3)
