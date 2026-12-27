"""The valley: river, banks and plain, where the karst towers of peaks.py stand, and every plant and boulder. Summits are placed from the photograph."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
rng = np.random.default_rng(7)
LEFT = np.array([(-60, -420), (-30, -300), (-15, -180), (-12, -90), (-11.5, -40), (-11.5, -8), (-10.5, 12), (-10.2, 30), (-10.6, 50), (-13, 64), (-20, 84), (-24, 108), (-24, 134), (-20, 160), (-18.5, 190), (-20, 225), (-28, 265), (-52, 310), (-100, 350), (-180, 385), (-300, 400), (-430, 380)], float)
RIGHT = np.array([(-32, -430), (-4, -300), (10, -180), (13, -90), (13.2, -40), (13.2, -8), (13.2, 12), (13.4, 25), (14.6, 42), (16, 57), (15.6, 61), (9.5, 63), (6.4, 66), (5.4, 71), (3.8, 86), (4.8, 104), (4.6, 122), (.5, 150), (-4.5, 180), (-7.5, 214), (-13, 262), (-34, 322), (-86, 376), (-170, 412), (-300, 428), (-430, 410)], float)
def curve(p, n=9):
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=False): a, b, c, d = p[i - 1:i + 3]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(o + [p[-2]])
L, R = curve(LEFT), curve(RIGHT)
def dist(c, x, y):
    s = np.full(np.shape(x), 1e9)
    for a, b in zip(c[:-1], c[1:]):
        e = b - a; t = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (e @ e), 0, 1); s = np.minimum(s, np.hypot(x - a[0] - t * e[0], y - a[1] - t * e[1]))
    return s
poly = np.vstack([L, R[::-1]])
def inside(x, y):
    r = np.zeros(np.shape(x), bool)
    for (x0, y0), (x1, y1) in zip(poly, np.roll(poly, -1, 0)):
        if y0 != y1: r ^= ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return r
def shore(x, y):
    """Metres inland (positive) or into the river (negative), and which bank is nearer."""
    a, b = dist(L, x, y), dist(R, x, y); return np.where(inside(x, y), -1, 1) * np.minimum(a, b), b < a

F, HORIZON, EYE = 1387., 955., 14.5
# px, py of each summit in the photograph, then its distance, foot radius and how pointed it is
PEAKS = [(1560, 640, 640, 205, .9), (1385, 742, 760, 150, .8), (1040, 750, 800, 118, 1.15), (1022, 737, 1150, 120, 1.2), (1162, 735, 1180, 150, 1.1), (1108, 752, 1240, 160, .8), (1278, 740, 1020, 130, 1.), (1352, 735, 1500, 130, 1.1),
         (930, 755, 1260, 170, 1.1), (832, 778, 1350, 230, .8), (740, 835, 1450, 200, .8), (790, 836, 900, 150, .85), (868, 868, 760, 110, .8), (600, 880, 980, 130, 1.), (532, 914, 1300, 70, 1.), (432, 850, 1950, 210, 1.), (548, 893, 2400, 260, .9), (390, 938, 1050, 90, .9), (90, 826, 2500, 420, .8), (250, 880, 2100, 260, .9), (680, 880, 1800, 260, .9), (1180, 880, 820, 170, .7)]
hills = [((px - 750) / F * d, d, EYE + (HORIZON - py) / F * d, r, k) for px, py, d, r, k in PEAKS]
r2 = np.random.default_rng(3)
while len(hills) < 74:  # the rest of the valley, out of the picture
    a = r2.uniform(.62, 5.75); d = r2.uniform(480, 2500); x, y = np.sin(a) * d, np.cos(a) * d
    if y > 0 and abs(x) < y * .62: continue
    if abs(x + 30) < 230 and -520 < y < 0: continue
    h = r2.uniform(70, 190) * (.8 + d / 5000); hills.append((x, y, h, h * r2.uniform(.75, 1.25) + 25, r2.uniform(.8, 1.2)))

def peaks(x, y):
    """The swell of the plain towards the foot of each tower."""
    wx = x + 26 * fbm(x / 140, y / 140, 3, 5) ; wy = y + 26 * fbm(x / 140, y / 140, 3, 9); h = np.zeros(np.shape(x))
    for i, (hx, hy, H, r, k) in enumerate(hills):
        # Bending the ground must not move the summit off its place in the picture.
        ox = wx - hx - (26 * fbm(np.array(hx / 140), np.array(hy / 140), 3, 5)); oy = wy - hy - (26 * fbm(np.array(hx / 140), np.array(hy / 140), 3, 9))
        t = np.hypot(ox, oy) / r; m = t < 1.7
        if not m.any(): continue
        tt = t[m]; ang = np.arctan2(oy[m], ox[m]); a = .09
        tt = tt * (1 + .16 * noise(np.cos(ang) * 1.6 + i * 7, np.sin(ang) * 1.6) * smooth(.05, .5, tt))
        s = (np.sqrt(tt * tt + a * a) - a) / (np.sqrt(1 + a * a) - a)
        v = H * np.clip(1 - s, 0, None) ** (1.1 + .35 * (k - .8)) * (1 - .12 * smooth(.2, .6, tt) * smooth(1., .6, tt))
        v = np.where(tt < 1, v, 0) + H * .05 * np.exp(-((tt - .9) / .3) ** 2)
        g = h[m]; w = 10.; q = np.clip(.5 + .5 * (v - g) / w, 0, 1); h[m] = np.where((g < .5) | (v < .5), np.maximum(g, v), g * (1 - q) + v * q + w * q * (1 - q) * .5)
    # Only the foothills: the rock itself is modelled apart.
    return h * .14

QUAY = 17.9
def ground(x, y, far=True):
    s, right = shore(x, y)
    soft = 1 + .35 * fbm(x / 9, y / 9, 3, 2)
    left_bank = 3.2 * smooth(0, 7, s * soft) + 1.6 * smooth(6, 34, s)
    right_bank = 2.0 * smooth(0, 6.5, s * soft) + 1.1 * smooth(5, 22, s) + .6 * smooth(20, 80, s)
    h = np.where(right, right_bank, left_bank) + .3 * fbm(x / 13, y / 13, 4, 4) * smooth(2, 14, s) + (.8 * fbm(x / 60, y / 60, 3, 8)) * smooth(15, 60, s)
    # The concrete towpath on the right, and the paved landing beyond it, are flat.
    path = right & (y > 3) & (y < 60); inland = s
    h = np.where(path, np.where(s < 4.9, .12, .12 + 3.0 * smooth(4.9, 11, s * (1 + .06 * noise(x / 3, y / 3)))) , h)
    k = smooth(1.5, 6, y) * smooth(65, 58, y) * right; h = np.where(right & (y >= 58) & (y < 65), h, h)
    quay = right & (y >= 60.5) & (y < 150); lane = np.clip(s, 0, None)
    flat = smooth(60.5, 63, y) * smooth(112, 96, y) * smooth(34, 26, x) * quay
    level = 1.75 + 1.0 * smooth(74, 95, y) + .9 * smooth(11, 15, s)
    h = np.where(quay, h * (1 - flat) + np.where(s < .5, -.6, level) * flat, h)
    h = np.where(s < 0, -.25 - 2.6 * smooth(0, 7, -s) - .25 * fbm(x / 5, y / 5, 3, 6) - .15, h)
    # The bridge stands on two rising banks.
    up = smooth(-16, -7, y) * smooth(11, 3, y) * smooth(1, 9, s); h = np.where(s > 0, h + (8.6 - h) * up * smooth(60, 18, np.abs(x)), h)
    if far: h = np.where(s > 0, np.maximum(h, peaks(x, y)), h)
    return h

if __name__ == '__main__':
    # Near ground: a square grid. Far ground: rings around the bridge.
    nx, ny = 281, 501; X, Y = np.meshgrid(np.linspace(-140, 140, nx), np.linspace(-130, 370, ny)); near = ground(X, Y)
    inland, bank = shore(X, Y)
    ang = np.linspace(0, 2 * np.pi, 721); rad = 120 * (3600 / 120) ** np.linspace(0, 1, 150); A, D = np.meshgrid(ang, rad); FX, FY = np.sin(A) * D, np.cos(A) * D
    fs, fr = shore(FX, FY); far = ground(FX, FY); far[:, -1] = far[:, 0]
    hole = (np.abs(FX) < 138) & (FY > -128) & (FY < 368); far = np.where(hole & (far < 30), np.minimum(far, 0) - 4., far)
    # --- plants -----------------------------------------------------------------------------
    P = []; cover = np.ones_like(near)
    def put(kind, x, y, scale, tint=None, dh=0., shade=1.):
        dq = max(0, np.hypot(max(abs(x - 1) - 14, 0), max(-12 - y, 0, y - 105))) ; lod = 0 if dq < 34 else 1 if dq < 150 else 2
        P.append((kind, lod, x, y, dh, scale, rng.random() * 6.283, rng.uniform(.0, 1.) if tint is None else tint, shade))
    paved = lambda x, y, s, r: r and ((3 < y < 61 and s < 6.5) or (60 <= y < 112 and s < 16) or (98 < y < 135 and s < 9))
    # What the photograph shows, one by one: x, d, height
    for x, y, h in ((8.6, 111, 18), (5.5, 116, 16), (11.5, 118, 15.5), (3.5, 124, 13)): put('bamboo', x + 1, y + 2, h / 13)
    for x, y, h in ((21.5, 47, 8.5), (24, 40, 13.5), (26, 47, 15), (23, 33, 13), (28, 53, 14), (31, 43, 16), (25, 26, 14), (29, 33, 15)): put('bamboo' if h > 10 else 'broad', x, y, h / (13 if h > 10 else 9))
    for x, y, h in ((20.5, 50, 6.5), (20.8, 38, 6.5), (21, 30, 6), (21.5, 21, 7), (23, 14, 8), (22.5, 56, 7), (31, 72, 7.5), (26, 94, 8), (34, 100, 9), (23.5, 99, 8.5)): put('broad', x, y, h / 9)
    for y in np.arange(8, 60, 2.2): put('shrub', 19.6 + rng.normal(0, .5) + smooth(20, 55, y) * 1.6, y, rng.uniform(.6, 1.05))
    for k in range(64):
        x, y = rng.uniform(19, 34), rng.uniform(80, 104); put('flower' if k % 3 else 'shrub', x, y, rng.uniform(.5, .9) if k % 3 else rng.uniform(.3, .6))
    for y in np.arange(66, 112, 1.6):
        s0 = np.interp(y, R[:, 1][(R[:, 1] > 60) & (R[:, 1] < 150)], R[:, 0][(R[:, 1] > 60) & (R[:, 1] < 150)]); put('shrub', s0 + rng.uniform(.2, 1.8), y, rng.uniform(.4, .95)); put('reed', s0 + rng.uniform(-.1, .8), y, rng.uniform(.5, 1))
    for k in range(90):
        x, y = rng.uniform(18.5, 44) * rng.choice([1, 1, -1]), rng.uniform(.6, 14); put('shrub' if k % 6 else 'broad', x, y, rng.uniform(.5, 1.2) if k % 6 else rng.uniform(.35, .6))
    # Everything else, by chance: thick along the water, orchards and scrub on the plain.
    cells = {}
    def free(x, y, r):
        a, b = int(x // 6), int(y // 6)
        for i in range(a - 1, a + 2):
            for j in range(b - 1, b + 2):
                for u, v, q in cells.get((i, j), ()):
                    if np.hypot(u - x, v - y) < (r + q): return False
        cells.setdefault((a, b), []).append((x, y, r)); return True
    HX, HY, HR = (np.array([q[i] for q in hills]) for i in (0, 1, 3)); N = 26000; tx = np.r_[rng.uniform(-75, 90, N // 2), rng.uniform(-620, 620, N // 2)]; ty = np.r_[rng.uniform(-120, 420, N // 2), rng.uniform(-620, 900, N // 2)]
    ts, tr = shore(tx, ty); clump = fbm(tx / 38, ty / 38, 3, 50); th = ground(tx, ty)
    for x, y, s, r, c, h in zip(tx, ty, ts, tr, clump, th):
        if np.min(np.hypot(HX - x, HY - y) / HR) < .5: continue
        if s < 1.2 or paved(x, y, s, r) or (abs(y + 3) < 5.5 and s > 0 and abs(x) < 70): continue
        plaza = r and 60 < y < 118 and x < 44
        if plaza: continue
        belt = np.exp(-s / 13); dens = .42 * belt * (c > -.04) + .20 * (c > .16) + .008
        if r and 60 < y < 240 and s > 18: dens *= .55
        if rng.random() > dens: continue
        near_water = s < 16
        if near_water and c > -.35 and rng.random() < .5:
            if free(x, y, 1.9): put('bamboo', x, y, rng.uniform(.62, 1.12) * (.6 if not r and -8 < y < 62 else 1 if not (r and 118 < y < 200) else .8))
        elif rng.random() < .88:
            if free(x, y, 1.6): put('broad', x, y, rng.uniform(.5, 1.05))
        elif free(x, y, 1.4): put('dry', x, y, rng.uniform(.6, 1.05))
    # Undergrowth down to the water
    N = 9000; ux = rng.uniform(-45, 45, N); uy = rng.uniform(-60, 260, N); us, ur = shore(ux, uy)
    for x, y, s, r in zip(ux, uy, us, ur):
        if s < .1 or paved(x, y, s, r) or (abs(y + 3) < 4.5): continue
        if r and 60 < y < 118: continue
        if rng.random() < .95 * np.exp(-s / 5) + .05: put('shrub', x, y, rng.uniform(.45, 1.25), dh=-.1)
        elif rng.random() < .3 * np.exp(-s / 3): put('reed', x, y, rng.uniform(.6, 1.2))
    # A few trees in the colours of autumn and of spring, where the eye rests.
    for x, y, sc, t in ((23.5, 96, .95, .92), (29, 84, .8, .97), (18.6, 64.5, .55, .1), (33, 66, 1.05, .62), (-17, 58, .95, .2), (-23.5, 82, 1.1, .7), (-20, 118, 1., .15), (9, 131, .9, .3), (-16, 34, .8, .5), (24.5, 17, .8, .25), (15, 108, .8, .95)): put('dry', x, y, sc, t)
    N = 42000; gx = rng.uniform(-32, 46, N); gy = rng.uniform(-22, 135, N); gs, gr = shore(gx, gy)
    for x, y, s, r in zip(gx, gy, gs, gr):
        if s < .3 or (paved(x, y, s, r) and not (r and 60 < y < 135 and s > 9)) or (abs(y + 3) < 3.6): continue
        if rng.random() < .42: put('grass', x, y, rng.uniform(.45, 1.05))
    # Lotus in the still water by the banks.
    N = 5000; lx = rng.uniform(-40, 30, N); ly = rng.uniform(-60, 230, N); ls, lr = shore(lx, ly); lc = fbm(lx / 14, ly / 14, 2, 77); n = 0
    for x, y, s, r, c in zip(lx, ly, ls, lr, lc):
        if not -4.6 < s < -.9 or c < .12 or (r and 0 < y < 66) or (not r and 56 < y < 112) or abs(y + 3) < 7: continue
        if free(x, y, 1.0): put('lotus', x, y, rng.uniform(.8, 1.35)); n += 1
    print('lotus', n); floating = {i for i, q in enumerate(P) if q[0] == 'lotus'}
    G = ground(np.array([p[2] for p in P], float), np.array([p[3] for p in P], float)); P = [(*p[:4], 0. if i in floating else p[4] + g, *p[5:]) for i, (p, g) in enumerate(zip(P, G))]
    # --- rock: model, x, d, height, width, tallness, turn
    S = []
    for i, (hx, hy, H, hr, k) in enumerate(hills): S.append((i * 5 % 6, hx, hy, -4., min(hr * 1.08, H * 1.3), (H + 4) / 1.0, r2.random() * 6.283))
    # Trees that cling to the shelves of the towers.
    for m, hx, hy, h0, w, t, a in S:
        if hy < 250 and abs(hx) > 900: continue
        z = np.load(f'{OUT}/mesh/peak{m}_0.npz'); v, nn = z['pos'], z['nor'] / [w, w, t]; nn /= np.linalg.norm(nn, axis=1, keepdims=True); fit = np.where((nn[:, 2] > .52) & (v[:, 2] > .10))[0]
        for i in rng.choice(fit, min(len(fit), int(34 if hy > 250 else 14)), replace=False):
            x, y = v[i, 0] * w, v[i, 1] * w; c, q = np.cos(a), np.sin(a); P.append(('tall', 1, hx + x * c - y * q, hy + x * q + y * c, h0 + v[i, 2] * t - .8, rng.uniform(.9, 1.9), rng.random() * 6.283, rng.uniform(0, 1), 1.))
    N = 2400; bx = rng.uniform(-42, 42, N); by = rng.uniform(-70, 235, N); bs, br = shore(bx, by); bc = fbm(bx / 9, by / 9, 3, 91); n = 0
    for x, y, s, rr, c in zip(bx, by, bs, br, bc):
        if not -1.1 < s < 5 or c < .05 or paved(x, y, s, rr) or (rr and 0 < y < 118) or abs(y + 3) < 7 or (not rr and 58 < y < 112 and s < 1.5): continue
        w = rng.uniform(.5, 1.5) * (1.7 if rng.random() < .18 else 1)
        if free(x, y, w * .55): S.append((6 + n % 3, x, y, float(ground(np.array([x]), np.array([y]))[0]) - .1 * w if s > 0 else -.35, w, w * rng.uniform(.7, 1.25), rng.random() * 6.283)); n += 1
    print('boulders', n)
    # Shade that the plants cast on the ground, as part of the open sky they hide.
    for k, lod, x, y, h, sc, *_ in P:
        rr = {'bamboo': 4.6, 'broad': 4.0, 'dry': 3, 'shrub': 1.5}.get(k, 0) * sc
        if not rr or abs(x) > 138 or not -128 < y < 368: continue
        i0, i1 = int((x - rr * 1.6 + 140)), int((x + rr * 1.6 + 141)); j0, j1 = int(y - rr * 1.6 + 130), int(y + rr * 1.6 + 131); i0 = max(i0, 0); j0 = max(j0, 0)
        d = np.hypot(X[j0:j1, i0:i1] - x, Y[j0:j1, i0:i1] - y) / rr; cover[j0:j1, i0:i1] *= 1 - (.55 if k != 'shrub' else .4) * np.exp(-d * d * 1.3)
    kinds = ['bamboo', 'broad', 'dry', 'shrub', 'flower', 'grass', 'reed', 'lotus', 'tall']
    # Woods on the far slopes hide in the haze; what stands on the plain does not.
    rows = [(kinds.index(k), lod, x, y, h, sc, yaw, tint, float(np.clip(cover[int(np.clip(y + 130, 0, 500)), int(np.clip(x + 140, 0, 280))] ** .35, .55, 1)) if k in ('shrub', 'grass', 'flower', 'reed') else 1.) for k, lod, x, y, h, sc, yaw, tint, _ in P]
    np.savez(f'{OUT}/world.npz', near=near, cover=cover, shore=inland, right=bank, far=far, rad=rad, ang=ang, stones=np.array(S), plants=np.array(rows), kinds=kinds, L=L, R=R)
    a = np.array(rows); print('plants', len(a)); [print(k, [int(((a[:, 0] == i) & (a[:, 1] == l)).sum()) for l in range(3)]) for i, k in enumerate(kinds)]; print('near', near.min(), near.max(), 'far', far.max())
