"""Heaped clouds: hundreds of balls, their outline broken up, seen from the side. Red: sunlit. Green: near the rim. Alpha: cover."""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
W, H = 1024, 512; SUN = np.array([-.62, .66, .42]); SUN /= np.linalg.norm(SUN); out = np.zeros((H * 3, W * 2, 4))
y, x = np.meshgrid((H - np.arange(H) - .5) / H, (np.arange(W) + .5) / H, indexing='ij')
def blur(a, n):
    for _ in range(3):
        for ax in (0, 1): c = np.cumsum(np.pad(a, [(n + 1, n) if k == ax else (0, 0) for k in (0, 1)], mode='edge'), ax); m = a.shape[ax]; a = (np.take(c, range(2 * n + 1, 2 * n + 1 + m), ax) - np.take(c, range(0, m), ax)) / (2 * n + 1)
    return a
for k in range(6):
    r = np.random.default_rng(70 + k); balls = []; wide = [.80, .66, .84, .5, .74, .36][k]; tall = [.62, .74, .34, .5, .24, .30][k]
    towers = [(1 + r.uniform(-.75, .75) * wide * .8, r.uniform(.45, 1)) for _ in range([5, 4, 8, 3, 9, 3][k])]; towers[0] = (1 + r.uniform(-.2, .2), 1.)
    for cx, h in towers:
        top = tall * h * (1 - .5 * abs(cx - 1) / wide)
        for i in range(46):
            t = r.random() ** .8; w = (.36 * (1 - t) ** .7 + .07) * (.6 + .6 * h) * min(1, wide * 1.3); rad = r.uniform(.035, .10) * (1.2 - .5 * t) * (.75 + .5 * h); balls.append((cx + r.normal(0, .55) * w, .10 + t * top, r.normal(0, .5) * w, rad))
    for i in range(90): q = r.uniform(-1, 1); balls.append((1 + q * wide, .10 + r.uniform(0, .05) * (1 - abs(q)), r.normal(0, .1), r.uniform(.02, .06) * (1.15 - abs(q))))
    # The outline curls: the picture is looked up a little to the side.
    qx = x + .022 * fbm(x * 9, y * 9, 4, 5 + k) + .008 * fbm(x * 34, y * 34, 2, 3 + k); qy = y + .022 * fbm(x * 9, y * 9, 4, 50 + k) + .008 * fbm(x * 34, y * 34, 2, 30 + k)
    z = np.full((H, W), -9.); cover = np.full((H, W), -9.)
    for bx, by, bz, br in balls:
        d2 = (qx - bx) ** 2 + (qy - by) ** 2; cover = np.maximum(cover, br - np.sqrt(d2)); s = d2 < br * br; z[s] = np.maximum(z[s], bz + np.sqrt(br * br - d2[s]))
    a = smooth(-.002, .003, cover) * smooth(.055, .10, y + .012 * fbm(x * 12, y * 3, 3, 9 + k)); inside = z > -8; zz = np.where(inside, z, np.nanmin(np.where(inside, z, np.nan)))
    lit = np.zeros((H, W))
    for n, w in ((2, .30), (7, .42), (20, .45)):
        s = blur(zz, n); gx = np.gradient(s, axis=1) * H; gy = -np.gradient(s, axis=0) * H; l = np.sqrt(1 + gx * gx + gy * gy); lit += w * (-gx * SUN[0] - gy * SUN[1] + SUN[2]) / l
    lit = smooth(.18, .74, lit) * .82 + .18 * smooth(.08, .5 * tall + .2, y); rim = 1 - np.clip(blur(a, 9) * 1.0, 0, 1)
    c, q = k % 2, k // 2; out[q * H:(q + 1) * H, c * W:(c + 1) * W] = np.dstack([lit, np.clip(rim * 2, 0, 1), y, a])
os.makedirs(OUT + '/tex', exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W * 2}x{H * 3}', '-i', '-', OUT + '/tex/clouds.png'], input=(out.clip(0, 1) * 255 + .5).astype('u1').tobytes(), check=True)
