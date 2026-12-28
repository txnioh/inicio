"""Joins the models into one file for the page: whole numbers, gzipped."""
import sys, os, gzip, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
out = bytearray(); info = {'meshes': {}, 'plants': []}
PROPS = ('raft', 'moored', 'quay', 'lawn', 'bridge')
def put(a):
    while len(out) % 4: out.append(0)
    o = len(out); out.extend(a.tobytes()); return o
def i16(a, lo, hi): return np.round((a - lo) / (hi - lo) * 65535).clip(0, 65535).astype('<u2')
for f in sorted(os.listdir(OUT + '/mesh')):
    z = np.load(f'{OUT}/mesh/{f}'); p = z['pos'][:, [0, 2, 1]] * [1, 1, -1]; n = z['nor'][:, [0, 2, 1]] * [1, 1, -1]; lo, hi = p.min(0), p.max(0) + 1e-6; d = z['data']; idx = z['index']
    # In order of first use, so that the numbers compress and the graphics card reads them in a row.
    seen = np.full(len(p), -1, 'i8'); u, first = np.unique(idx, return_index=True); order = u[np.argsort(first)]; seen[order] = np.arange(len(order)); idx = seen[idx]; p, n, d, uv = p[order], n[order], d[order], z['uv'][order]
    m = dict(lo=lo.round(4).tolist(), size=(hi - lo).round(4).tolist(), n=len(p), count=len(idx), pos=put(np.c_[i16(p, lo, hi), np.zeros(len(p), '<u2')]), nor=put(np.c_[np.round(n * 127).clip(-127, 127).astype('i1'), np.zeros(len(p), 'i1')]), data=put(d), wide=len(p) > 65535)
    m['uv'] = put(np.round(uv * (65535 if uv.max() <= 1.001 and f[:-4] not in PROPS else 1)).astype('<u2'))
    m['index'] = put(idx.astype('<u4' if m['wide'] else '<u2')); info['meshes'][f[:-4]] = m
    if 'skin' in z: m['skin'] = put(z['skin'][order])
    if 'wink' in z: m['wink'] = put(np.c_[np.round((z['wink'][order][:, [0, 2, 1]] * [1, 1, -1]) / .03 * 32767).clip(-32767, 32767).astype('<i2'), np.zeros(len(p), '<i2')])
info['people'] = json.load(open(OUT + '/people.json'))
moves = np.load(OUT + '/moves.npz'); info['moves'] = {}
for k in sorted({k.split('_')[0] for k in moves}):
    if f'{k}_walk' not in moves: continue
    i16s = lambda a: put(np.round(a * 8192).clip(-32767, 32767).astype('<i2')); v = moves[f'{k}_info'].round(4).tolist()
    info['moves'][k] = dict(zip(('cycle', 'step', 'planted', 'front', 'wide', 'turn'), v), foot=moves[f'{k}_foot'].round(4).tolist(), walk=i16s(moves[f'{k}_walk']), rows=len(moves[f'{k}_walk']), still=i16s(moves[f'{k}_still']), stills=len(moves[f'{k}_still']))
w = np.load(OUT + '/world.npz'); a = w['plants']; kinds = list(w['kinds'])
info['near'] = dict(x=-140, z=-370, nx=281, nz=501, h=put(i16(w['near'][::-1], -4, 16)), cover=put((w['cover'][::-1] * 255).astype('u1')), shore=put((w['shore'][::-1].clip(-12, 51.5) * 4 + 48).astype('u1')), right=put(w['right'][::-1].astype('u1')))
far = w['far']; lo, hi = float(far.min()), float(far.max()); info['far'] = dict(rings=far.shape[0], spokes=far.shape[1], r0=120, r1=3600, lo=lo, hi=hi, h=put(i16(far, lo, hi)))
for i, k in enumerate(kinds):
    for l in range(3):
        q = a[(a[:, 0] == i) & (a[:, 1] == l)]
        if len(q): info['plants'].append(dict(kind=str(k), lod=l, n=len(q), at=put(np.c_[q[:, 2], q[:, 4], -q[:, 3], q[:, 5:9]].astype('<f4'))))
s = w['stones']; info['stones'] = dict(n=len(s), at=put(np.c_[s[:, 0], s[:, 1], s[:, 3], -s[:, 2], s[:, 4:]].astype('<f4')))
head = json.dumps(info, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4); raw = len(head).to_bytes(4, 'little') + head + bytes(out)
with open(PUBLIC + '/river.bin', 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
print('raw', len(raw) // 1024, 'KB, sent', os.path.getsize(PUBLIC + '/river.bin') // 1024, 'KB', {k: v['n'] for k, v in info['meshes'].items()})
