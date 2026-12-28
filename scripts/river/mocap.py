"""How the people of the river walk and stand: takes of a real person, from the 100STYLE dataset by Ian Mason (CC BY 4.0),
said again in the angles our skeleton is posed with. Reads the .bvh files in out/river/mocap, writes moves.npz for pack.py."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SRC = 'out/river/mocap/'; FPS = 60
CUTS = {r.split(',')[0]: r.split(',') for r in open(SRC + 'Frame_Cuts.csv').read().split()}
PHASES, CYCLES, SLOW = 40, 8, 4  # samples in a cycle, cycles in a take, and frames to a sample of someone who stands
CH = 22                          # pelvis, hips, chest, head; then for each arm swing, out, bend, twist and shoulder

def load(name, kind):
    """The joints of a take in metres, y up, looking along -z as we do: places and turns."""
    L = open(f'{SRC}{name}_{kind}.bvh').read().split('\n'); names, par, off, st, i = [], [], [], [], 0
    while not L[i].startswith('MOTION'):
        w = L[i].split()
        if w and w[0] in ('ROOT', 'JOINT', 'End'): names.append(w[1] if w[0] != 'End' else names[st[-1]] + '_end'); par.append(st[-1] if st else -1); cur = len(names) - 1
        elif w and w[0] == '{': st.append(cur)
        elif w and w[0] == '}': st.pop()
        elif w and w[0] == 'OFFSET': off.append([float(x) for x in w[1:]])
        i += 1
    D = np.array([l.split() for l in L[i + 3:] if l.strip()], float); k0 = {'FW': 7, 'ID': 9, 'TR1': 13}[kind]; D = D[int(CUTS[name][k0]):int(CUTS[name][k0 + 1])]
    def R(ax, a):
        c, s = np.cos(a), np.sin(a); o = np.zeros_like(a); l = o + 1
        return np.stack({'y': [c, o, s, o, l, o, -s, o, c], 'x': [l, o, o, o, c, -s, o, s, c], 'z': [c, -s, o, s, c, o, o, o, l]}[ax], -1).reshape(-1, 3, 3)
    P, Q, k = [], [], 3
    for j, n in enumerate(names):
        p = par[j]; at = D[:, :3] if p < 0 else P[p] + np.einsum('nij,j->ni', Q[p], off[j]); q = None if p < 0 else Q[p]
        if not n.endswith('_end'): r = np.radians(D[:, k:k + 3]); k += 3; t = R('y', r[:, 0]) @ R('x', r[:, 1]) @ R('z', r[:, 2]); q = t if q is None else q @ t
        P.append(at); Q.append(q)
    F = np.diag([-1., 1, -1]); return {n: p @ F / 100 for n, p in zip(names, P)}, {n: F @ q @ F for n, q in zip(names, Q)}
def smooth(x, s):
    k = np.exp(-.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2); k /= k.sum(); y = x.reshape(len(x), -1); return np.stack([np.convolve(np.pad(c, 3 * s, 'edge'), k, 'valid') for c in y.T], 1).reshape(x.shape)
def euler(m): return np.stack([np.arcsin(np.clip(-m[:, 1, 2], -1, 1)), np.arctan2(m[:, 0, 2], m[:, 2, 2]), np.arctan2(m[:, 1, 0], m[:, 1, 1])], 1)
def about(yaw): c, s = np.cos(yaw), np.sin(yaw); o = np.zeros_like(yaw); return np.stack([c, o, s, o, o + 1, o, -s, o, c], -1).reshape(-1, 3, 3)
def unit(v): return v / np.linalg.norm(v, axis=-1, keepdims=True)
def heading(Q): f = -Q[:, :, 2]; return np.unwrap(np.arctan2(-f[:, 0], -f[:, 2]))
def near(a, b): return b + (a - b + np.pi) % (2 * np.pi) - np.pi
def turned(m, v): return np.einsum('nji,nj->ni', m, v)  # into a frame

def body(P, Q, yaw, root):
    """What each frame says about the body, seen from who walks."""
    H = about(yaw); inside = lambda n: np.einsum('nji,njk->nik', H, Q[n]); p = turned(H, P['Hips'] - root); out = [p, euler(inside('Hips')), euler(inside('Chest4')), euler(inside('Head'))]
    for S, m in (('Left', -1), ('Right', 1)):
        C = Q['Chest4']; U = turned(C, unit(P[S + 'Elbow'] - P[S + 'Shoulder'])); W = turned(C, unit(P[S + 'Wrist'] - P[S + 'Elbow'])); K = turned(C, unit(P[S + 'Shoulder'] - P[S + 'Collar']))
        d = (U * W).sum(1); f = W - U * d[:, None]; front = np.array([-m * .12, 0, -1.]); f = unit(f + .16 * (front - U * (U @ front)[:, None])) # an arm almost straight closes forwards
        b = f[:, 1:2] * U - U[:, 1:2] * f
        out.append(np.stack([np.arctan2(-U[:, 2], -U[:, 1]), np.arcsin(np.clip(m * U[:, 0], -1, 1)), np.arccos(np.clip(d, -1, 1)), np.arctan2(-m * b[:, 0], -b[:, 2]), np.arcsin(K[:, 1])], 1))
    return np.concatenate(out, 1)
def posture(X):
    """The sensors on head and chest sat a little askew: keeps how they move, and holds them as people do."""
    X[:, 9] += -.06 - X[:, 9].mean(); X[:, 6] -= X[:, 6].mean() * .6; X[:, 3] -= X[:, 3].mean() * .5; return X
SIDEWAYS = [0, 4, 5, 7, 8, 10, 11]  # what changes its sign in a mirror
def even(mean):
    """The middle of each value for a body without a better side."""
    m = mean.copy(); m[SIDEWAYS] = 0; a = (m[12:17] + m[17:22]) / 2; m[12:17] = m[17:22] = a; return m
def base(P, Q, S, yaw):
    """The foot as a sole that stays level: where it is, how high its lowest part is, and how far the foot is rolled over it."""
    fwd = unit((-Q[S + 'Ankle'][:, :, 2]) * [1, 0, 1]); a, t = P[S + 'Ankle'], P[S + 'Toe']; d = unit(t - a); return a, t, fwd, -np.arcsin(d[:, 1])

def walk(name, best=60):
    P, Q = load(name, 'FW'); n = len(P['Hips']); facing = heading(Q['Hips']); yaw = smooth((facing + near(heading(Q['Chest4']), facing)) / 2, 34); root = smooth(P['Hips'], 30); root[:, 1] = 0; feet, on, off = {}, {}, {}
    speed = lambda p: np.linalg.norm(np.gradient(smooth(p, 2), axis=0) * FPS, axis=1)
    for S in ('Left', 'Right'):
        down = np.minimum(speed(P[S + 'Ankle']), speed(P[S + 'Toe'])) < .32; e = np.diff(down.astype(int)); on[S] = np.where(e == 1)[0] - 6; off[S] = np.where(e == -1)[0] + 3
        a, t, fwd, roll = base(P, Q, S, yaw); still = [r for x in on[S] for r in roll[x + 18:x + 30]]; roll = roll - np.median(still); floor = np.median([r for x in on[S] for r in t[x + 18:x + 30, 1]]), np.median([r for x in on[S] for r in a[x + 18:x + 30, 1]])
        heel = a + fwd * (floor[1] * np.sin(-roll) - .05 * np.cos(roll))[:, None] - np.array([0, 1, 0]) * (floor[1] * np.cos(roll) + .05 * np.sin(-roll))[:, None]; k = 1 / (1 + np.exp(-roll / .03))[:, None]
        sole = (t - fwd * .192) * k + (heel + fwd * .05) * (1 - k); high = np.minimum(t[:, 1] - floor[0], heel[:, 1]); feet[S] = sole, high, roll, heading(Q[S + 'Ankle'])
    X = body(P, Q, yaw, root); cycles = []
    for x, y in zip(on['Right'], on['Right'][1:]):
        ev = [q[(q > x) & (q < y)] for q in (off['Left'], on['Left'], off['Right'])]
        if 60 < y - x < 100 and all(len(q) == 1 for q in ev): cycles.append((x, ev[0][0], ev[1][0], ev[2][0], y, np.linalg.norm(root[y] - root[x]) / (y - x) * FPS, abs(yaw[y] - yaw[x])))
    runs = [i for i in range(1, len(cycles) - CYCLES) if all(cycles[j][4] == cycles[j + 1][0] for j in range(i - 1, i + CYCLES - 1))]
    i = max(runs, key=lambda i: sum(c[5] - .15 * c[6] for c in cycles[i:i + CYCLES])); chosen = cycles[i - 1:i + CYCLES]
    good = sorted(cycles, key=lambda c: c[6] - c[5])[:14]; T = np.mean([c[4] - c[0] for c in good]) / FPS; step = np.mean([c[5] for c in good]) * T / 2
    planted = np.mean([[(c[3] - c[0]) / (c[4] - c[0]), .5 + (c[1] - c[0]) / (c[4] - c[0])] for c in good])
    # Each cycle is drawn or pressed a little, so that feet land and leave at the same places in all.
    def frames(c, u): return np.interp(u, [0, planted - .5, .5, planted, 1], c[:5])
    def at(x, f): return np.stack([np.interp(f, np.arange(len(x)), q) for q in x.reshape(len(x), -1).T], 1)
    U = np.arange(PHASES) / PHASES; low = smooth(X, 34); level = even(np.concatenate([at(X, frames(c, U)) for c in good]).mean(0))
    take = np.concatenate([at(X - low, frames(c, U)) for c in chosen]) + level; half = PHASES // 2; k = np.linspace(0, 1, half + 1)[1:, None]; k = k * k * (3 - 2 * k); take[-half:] = take[-half:] * (1 - k) + take[half:PHASES] * k; take = posture(take[PHASES:])
    # The feet: one curve for both, over the good cycles.
    V = np.linspace(0, 1, 21); rows = []; front = []; wide = []
    for c in good + [c for c in chosen]:
        for S, m, a, b, d in (('Right', 1, c[0], c[3], c[4]), ('Left', -1, c[2], None, None)):
            if b is None:
                b = off['Left'][off['Left'] > a][0]; d = on['Left'][on['Left'] > b]
                if not len(d) or not 60 < d[0] - a < 100: continue
                d = d[0]
            sole, high, roll, turn = feet[S]; H = about(yaw[[a, b, d]]); rel = [turned(H[j:j + 1], (sole - root)[[f]])[0] for j, f in enumerate((a, b, d))]; front.append(-rel[0][2]); wide.append(m * (rel[0][0] + rel[1][0]) / 2)
            g = sole[d] - sole[b]; g[1] = 0; far = g @ g; fly = lambda x: at(x, np.interp(V, [0, 1], [b, d]))[:, 0]; side = np.array([-g[2], 0, g[0]]) / np.sqrt(far)
            rows.append([at(roll, np.interp(V, [0, 1], [a, b]))[:, 0], fly(roll), fly(high), fly((sole - sole[b]) @ g / far), m * fly((sole - sole[b]) @ side), np.full(21, -m * near(np.interp(a + 18, np.arange(n), turn - yaw), 0))])
    rows = np.array(rows); ok = np.abs(rows[:, 3] - np.median(rows[:, 3], 0)).max(1) < .15; foot = np.median(rows[ok], 0); foot[3] = np.maximum.accumulate((foot[3] - foot[3][0]) / (foot[3][-1] - foot[3][0])); foot[2] = np.maximum(foot[2] - np.linspace(foot[2][0], foot[2][-1], 21), 0)
    leg = np.linalg.norm(P['RightHip'][0] - P['RightKnee'][0]) + np.linalg.norm(P['RightKnee'][0] - P['RightAnkle'][0]); info = dict(cycle=T, step=step / leg, planted=planted, front=float(np.median(front)) / step, wide=float(np.median(wide)) / leg, turn=float(foot[5][0]))
    take[:, :3] /= leg; hip = (P['RightHip'] + P['LeftHip'])[:, 1].mean() / 2; print(name, {k: round(float(v), 3) for k, v in info.items()}, 'speed', round(step * 2 / T, 2), 'good', len(good), 'ok', ok.sum(), 'leg', round(leg, 3))
    print('  roll down', foot[0][::3].round(2), '\n  roll up', foot[1][::3].round(2), '\n  high', foot[2][::3].round(3), '\n  go', foot[3][::3].round(2), '\n  aside', foot[4][::4].round(3)); m = take.reshape(CYCLES, PHASES, CH); print('  middle', m.mean((0, 1)).round(2), '\n  span', np.ptp(m.mean(0), axis=0).round(3), '\n  between cycles', m.std(0).mean(0).round(3))
    foot[2] /= leg; foot[4] /= leg; return take, foot[:5], info

def still(name):
    P, Q = load(name, 'ID'); n = len(P['Hips']); mid = (P['LeftAnkle'] + P['RightAnkle']) / 2; mid = np.repeat(np.median(mid, 0)[None], n, 0); mid[:, 1] = 0; yaw = np.full(n, np.median(heading(Q['LeftAnkle']) + near(heading(Q['RightAnkle']), heading(Q['LeftAnkle']))) / 2); X = smooth(body(P, Q, yaw, mid), 3)
    d = np.linalg.norm(P['RightAnkle'] - P['LeftAnkle'], axis=1); X = X[20:-20][::SLOW]; k = 22; w = np.linspace(0, 1, k)[:, None]; w = w * w * (3 - 2 * w); X[:k] = X[-k:] * (1 - w) + X[:k] * w; X = posture(X[:-k]); X[:, :3] /= .869
    print(name, 'still', len(X) * SLOW / FPS, 's; feet apart', d.mean().round(3), 'moved', np.ptp(P['RightAnkle'], axis=0).round(3), '\n  middle', X.mean(0).round(2), '\n  span', np.ptp(X, axis=0).round(2)); return X
if __name__ == '__main__':
    out = {}
    for s in ('Neutral', 'HandsInPockets', 'Proud', 'ArmsBySide', 'OnPhoneRight'):
        take, foot, info = walk(s); out[f'{s}_walk'] = take; out[f'{s}_foot'] = foot; out[f'{s}_info'] = np.array([info[k] for k in ('cycle', 'step', 'planted', 'front', 'wide', 'turn')])
    for s in ('Neutral', 'HandsInPockets', 'Proud', 'ArmsBySide', 'OnPhoneRight', 'StartStop'): out[f'{s}_still'] = still(s)
    np.savez(OUT + '/moves.npz', **out)
