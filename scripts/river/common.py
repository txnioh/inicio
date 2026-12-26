"""Shared pieces. All coordinates written by hand are in a 1500 x 2000 frame of the photo."""
import subprocess, os
import numpy as np
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'out', 'river')
W, H, S = 2400, 3200, 1.6
# The camera: a phone's wide lens, upright, on a bridge. Metres.
F, HORIZON, EYE = 1387., 955., 14.5

def read(path, fmt='rgb24', size=None):
    vf = ['-vf', f'scale={size[0]}:{size[1]}:flags=bicubic'] if size else []
    n = {'rgb24': 3, 'gray': 1}[fmt]
    w, h = size or map(int, subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', path]).decode().strip().split('x'))
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, *vf, '-f', 'rawvideo', '-pix_fmt', fmt, '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8).astype(np.float32) / 255
    return a.reshape(h, w, 3) if n == 3 else a.reshape(h, w)

def write(path, a, scale=None):
    a = np.clip(a, 0, 1)
    fmt = 'gray' if a.ndim == 2 else {3: 'rgb24', 4: 'rgba'}[a.shape[2]]
    vf = ['-vf', f'scale={scale}:-1:flags=area'] if scale else []
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', f'{a.shape[1]}x{a.shape[0]}', '-i', '-', *vf, '-frames:v', '1', path],
                   input=(a * 255 + .5).astype(np.uint8).tobytes(), check=True)

def box(a, r):
    """Mean over a (2r+1) square, edges repeated."""
    for ax in (0, 1):
        p = [(0, 0)] * a.ndim; p[ax] = (r + 1, r)
        c = np.cumsum(np.pad(a, p, mode='edge'), axis=ax, dtype=np.float64)
        n = a.shape[ax]
        a = ((np.take(c, range(2 * r + 1, n + 2 * r + 1), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)).astype(np.float32)
    return a

def blur(a, r):
    return box(box(a, r), r) if r else a

def grow(m, r):
    return box(m.astype(np.float32), r) > 1e-4

def poly(points, w=W, h=H):
    """A filled polygon as a boolean mask (even-odd scanlines)."""
    p = np.array(points, np.float32) * (w / 1500)
    m = np.zeros((h, w), bool)
    q = np.roll(p, -1, 0)
    for y in range(max(0, int(p[:, 1].min())), min(h, int(p[:, 1].max()) + 1)):
        yy = y + .5
        k = (p[:, 1] <= yy) != (q[:, 1] <= yy)
        xs = np.sort(p[k, 0] + (yy - p[k, 1]) / (q[k, 1] - p[k, 1]) * (q[k, 0] - p[k, 0]))
        for a, b in zip(xs[::2], xs[1::2]):
            m[y, max(0, int(np.ceil(a - .5))):max(0, int(np.ceil(b - .5)))] = True
    return m

def pull(a, ok):
    """Fill the pixels that are not ok, smoothly, from those that are (push-pull)."""
    ok = ok.astype(np.float32)
    lv = [(a * ok[..., None], ok)]
    while min(lv[-1][1].shape) > 4:
        c, k = lv[-1]
        c = np.pad(c, ((0, c.shape[0] % 2), (0, c.shape[1] % 2), (0, 0)), mode='edge')
        k = np.pad(k, ((0, k.shape[0] % 2), (0, k.shape[1] % 2)), mode='edge')
        s = lambda z: z[::2, ::2] + z[1::2, ::2] + z[::2, 1::2] + z[1::2, 1::2]
        cc, kk = s(c), s(k)
        n = np.minimum(kk, 1)
        lv.append((cc / np.maximum(kk, 1e-6)[..., None] * n[..., None], n))
    c, k = lv[-1]
    cur = c / np.maximum(k, 1e-6)[..., None]
    for c, k in lv[-2::-1]:
        up = np.repeat(np.repeat(cur, 2, 0), 2, 1)
        up = box(np.pad(up, ((0, 2), (0, 2), (0, 0)), mode='edge')[:k.shape[0], :k.shape[1]], 1)
        cur = c + up * (1 - k)[..., None]
    return cur

def guided(g, p, r, eps):
    """Guided filter with a grey guide: gives p the edges of g."""
    mg, mp = box(g, r), box(p, r)
    a = (box(g * p, r) - mg * mp) / (box(g * g, r) - mg * mg + eps)
    b = mp - a * mg
    return box(a, r) * g + box(b, r)

def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
