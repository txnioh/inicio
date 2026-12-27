"""Carries the colour of the leaves out into the empty part of a picture, so that their edges keep it when it is shrunk or compressed."""
import sys, subprocess
import numpy as np
file, size = sys.argv[1], tuple(map(int, sys.argv[2].split('x')))
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], capture_output=True, check=True).stdout
a = np.frombuffer(raw, 'u1').reshape(size[1], size[0], 4).astype('f4') / 255
tall = a.shape[0]; full = 2 ** int(np.ceil(np.log2(tall))); a = np.pad(a, ((0, full - tall), (0, 0), (0, 0)))  # halves need powers of two
levels = [np.dstack([a[..., :3] * a[..., 3:], a[..., 3:]])]
while min(levels[-1].shape[:2]) > 1: q = levels[-1]; levels.append((q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4)
c = levels[-1][..., :3] / np.maximum(levels[-1][..., 3:], 1e-4)
for q in levels[-2::-1]: c = c.repeat(2, 0).repeat(2, 1); w = np.clip(q[..., 3:] * 3, 0, 1); c = c * (1 - w) + q[..., :3] / np.maximum(q[..., 3:], 1e-4) * w
out = (np.dstack([c, a[..., 3:]])[:tall].clip(0, 1) * 255 + .5).astype('u1')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', sys.argv[2], '-i', '-', sys.argv[3]], input=out.tobytes(), check=True)
