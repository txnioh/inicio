"""Shared by the scripts that model the river. World: x to the right, d away from the bridge, h up from the water, in metres."""
import os, json, struct
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'out/river/v2'); PUBLIC = os.path.join(ROOT, 'public/river')
os.makedirs(OUT + '/mesh', exist_ok=True); os.makedirs(PUBLIC, exist_ok=True)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def noise(x, y, seed=0):
    """Gradient noise, about -1..1."""
    x = np.asarray(x, float); y = np.asarray(y, float)
    i = np.floor(x).astype(np.int64); j = np.floor(y).astype(np.int64); fx = x - i; fy = y - j
    def g(a, b):
        n = (a * 374761393 + b * 668265263 + seed * 1274126177) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; n = (n ^ (n >> 16)) & 0xffff
        t = n / 65536 * 2 * np.pi; return np.cos(t), np.sin(t)
    u = fx ** 3 * (fx * (fx * 6 - 15) + 10); v = fy ** 3 * (fy * (fy * 6 - 15) + 10)
    def c(a, b):
        gx, gy = g(i + a, j + b); return gx * (fx - a) + gy * (fy - b)
    return ((c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v) * 1.5

def fbm(x, y, n=5, seed=0, gain=.5):
    s = 0; a = 1; t = 0
    for k in range(n): s = s + a * noise(x * 2 ** k + 17.3 * k, y * 2 ** k - 9.1 * k, seed + k); t += a; a *= gain
    return s / t

def save_mesh(name, pos, nor, data, index, uv=None):
    """pos (n,3) in x,d,h; data (n,4) bytes; written as npz and packed at the end."""
    np.savez(f'{OUT}/mesh/{name}.npz', pos=np.asarray(pos, 'f4'), nor=np.asarray(nor, 'f4'), data=np.asarray(data, 'u1'),
             index=np.asarray(index, 'u4').ravel(), uv=np.zeros((0, 2), 'f4') if uv is None else np.asarray(uv, 'f4'))
