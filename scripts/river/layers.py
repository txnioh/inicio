"""2. Fill what each plane hides, give every plane its distances, and write the page's files."""
import sys, ctypes, json
from common import *
DEST = os.path.join(OUT, 'layers'); os.makedirs(DEST, exist_ok=True)
lib = ctypes.CDLL(sys.argv[1])
im = read(f'{OUT}/photo.webp')
M = {k: v.astype(np.float32) / 255 for k, v in np.load(f'{OUT}/masks.npz').items()}
Y, X = np.mgrid[0:H, 0:W].astype(np.float32) / S
fg, water, land, right, raft, stand = (M[k] for k in ('fg', 'water', 'land', 'right', 'raft', 'stand'))
r, g, b = im[..., 0], im[..., 1], im[..., 2]
lum = im @ np.array([.3, .59, .11], np.float32)
fgw = grow(fg > .06, 4)

def inpaint(a, hole, src, levels, drift):
    a = np.ascontiguousarray(a, np.float32).copy(); hole = np.ascontiguousarray(hole, np.uint8); src = np.ascontiguousarray(src, np.uint8)
    p = lambda z, t: z.ctypes.data_as(ctypes.POINTER(t))
    lib.fill(p(a, ctypes.c_float), p(hole, ctypes.c_uint8), p(src, ctypes.c_uint8), a.shape[1], a.shape[0], levels, ctypes.c_float(drift))
    return a

def bleed(a, alpha):
    """Colour carried out from under the solid part, so soft edges bring no halo."""
    f = pull(a, alpha > .93)
    k = step(.5, .95, alpha)[..., None]
    return a * k + f * (1 - k)

def save(name, a, box_, q=84, scale=1, aq=90):
    x0, y0, x1, y1 = (round(v * S) for v in box_)
    a = np.clip(a[y0:y1, x0:x1], 0, 1)
    write(f'{OUT}/{name}.png', a)
    size = ['-resize', str(int((x1 - x0) * scale)), '0'] if scale != 1 else []
    subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', str(q), '-alpha_q', str(aq), '-sharp_yuv', *size, f'{OUT}/{name}.png', '-o', f'{DEST}/{name}.webp'], check=True)
    manifest[name] = dict(box=box_)
manifest = {}

# --- Sky and hills -------------------------------------------------------------------
up = round(1062 * S)
hide = grow(np.maximum.reduce([fg, land, right, water])[:up] > .04, 3)
twig = ((X < 640) & (Y < 960) | (X < 760) & (Y > 770))[:up]
hide |= twig & grow(fg[:up] > .02, 7)
sure = ~hide & (Y[:up] < 985)
for _ in range(2): # twigs too thin for the mask still differ from the sky around them
    around = blur(pull(im[:up], sure), 28)
    odd = np.abs(im[:up] - around).max(-1) > np.where(Y[:up] < 800, .028, .06)
    sure &= ~(twig & grow((around - im[:up]).mean(-1) > .075, 5))
    sure &= ~(twig & grow(odd, 4) & ((Y < 830) & (X < 560) | (X < 200))[:up])
    sure &= ~(twig & grow((im[:up, :, 1] - im[:up, :, 2]) > .015, 5) & (X > 560)[:up])
back = pull(im[:up], sure)
hills = np.zeros_like(im); hills[:up] = back
# The clouds may drift; the hills may not.
ridge = np.interp(X[0], [0, 150, 300, 380, 440, 500, 560, 600, 680, 760, 820, 880, 930, 965, 1020, 1070, 1110, 1160, 1215, 1275, 1320, 1360, 1400, 1450, 1500],
                  [820, 860, 880, 850, 830, 870, 880, 860, 800, 790, 768, 772, 745, 790, 728, 755, 742, 728, 780, 732, 760, 728, 700, 668, 650])
drift = step(0, 90, ridge[None] - Y - 12)
save('sky', np.dstack([hills, .2 + .8 * drift]), (0, 0, 1500, 1062), 86, 1, 60)

# --- Ground, banks, quay ----------------------------------------------------------------
cut = slice(round(870 * S), round(2000 * S))
col = lambda x0, x1: slice(round(x0 * S), round(x1 * S))
def mend(a, hole, src, columns, levels, drift):
    a[cut, columns] = inpaint(a[cut, columns], hole[cut, columns], src[cut, columns], levels, drift)
stands = grow(stand > .6, 1)
ground = land * (1 - water)
solid = (land > .98) & ~grow(water > .5, 3)
tip = (X > 590) & (X < 760) & (Y > 900) & (Y < 1062)
cover = np.maximum(fgw, grow(right > .6, 1)) | stands | tip & grow((blur(g - b, 1) > .10) & (lum > .27), 6) | (X > 612) & (X < 712) & (Y > 930) & (Y < 1005)
hole = cover & (ground > .02)
src = solid & ~cover
mid = im.copy()
mend(mid, hole, src & (X > 340) & (Y < 1108), col(0, 700), 6, .4)
plain = ((X < 735) & (Y < 1062)) | ((X > 1170) & (Y > 962) & (Y < 1062)) | ((X > 812) & (X < 872) & (Y > 1125) & (Y < 1230))
mend(mid, hole, src & (Y > 950) & plain, col(480, 1340), 6, 2.5)
mend(mid, hole, src & (Y < 1700), col(1080, 1500), 6, .5)
# Behind the near bank there is nothing to see below its trees.
ground = ground * np.where((X < 372) & (Y > 1240) | (stand > .3) & (X < 500) & (Y > 1240), 0, 1)
ground = np.where((X > 736) & (X < 948), ground * np.maximum(step(950, 966, Y + 5 * np.sin(X * .21) + 4 * np.sin(X * .47)), 0), ground)

# The near bank is mostly hidden by the leaves in front: it is mended with its own bushes.
clear = (stand > .98) & ~fgw
own = im.copy()
unseen = ((stand > .02) & (fgw | ((X < 380) & (Y > 1255)))) & (X < 500)
mend(own, unseen, clear & (X < 366) & (Y > 965) & (Y < 1240), col(0, 640), 6, .15)
# Bigger growth lower down: the trees of the other bank, turned round, the nearest last.
x0, x1, y0, y1 = (round(v * S) for v in (1166, 1500, 985, 1338))
tree = np.dstack([bleed(im, right * (1 - fg)), right * step(1338, 1290, Y) * step(985, 1000, Y)])[y0:y1, x0:x1][:, ::-1]
for left, over, size, tone in [(-10, 1165, 1.12, .78), (-70, 1235, 1.3, .92), (-60, 1330, 1.05, .74), (-150, 1390, 1.25, .95), (-150, 1500, 1.0, .75), (-190, 1560, 1.15, .85)]:
    th, tw = int(tree.shape[0] * size), int(tree.shape[1] * size)
    ti, tj = (np.arange(th) / size).astype(int), (np.arange(tw) / size).astype(int)
    big = tree[np.ix_(ti, tj)]
    X0, Y0 = round(left * S), round(over * S)
    cx = max(0, -X0); big = big[:, cx:]; X0 = max(0, X0); big = big[:H - Y0]
    area = np.s_[Y0:Y0 + big.shape[0], X0:X0 + big.shape[1]]
    k = (big[..., 3] * step(1215, 1262, Y[area]))[..., None]
    own[area] = own[area] * (1 - k) + big[..., :3] * tone * k
# Its foot is bushes over the water, not a line.
rng = np.random.default_rng(4)
lumps = sum(blur(rng.random((H // n + 2, W // n + 2), np.float32), 1).repeat(n, 0).repeat(n, 1)[:H, :W] * k for n, k in ((56, 26), (24, 14), (9, 6)))
lumps = blur(lumps - 23, 4) * 2.6
foot = np.interp(X, [0, 182, 236, 343, 423, 452, 470], [1795, 1725, 1655, 1510, 1420, 1405, 1360])
frill = np.where((X < 455) & (Y > 1330), step(3, -3, Y - foot + 14 - lumps + 26 * (blur(own @ np.array([.3, .59, .11], np.float32), 1) - .2)), 1)
shadow = np.where(X < 455, 1 - .55 * step(70, 0, foot - Y), 1)
stand = stand * frill
low = (step(385, 372, X) * step(1105, 1140, Y))[..., None]
mid = mid * (1 - low) + own * low * .8
save('land', np.dstack([bleed(mid, np.minimum(ground, 1)), ground]), (0, 870, 1500, 2000), 86)
save('stand', np.dstack([bleed(own * shadow[..., None], stand), stand]), (0, 870, 960, 1860), 86)

save('right', np.dstack([bleed(im, right * (1 - fg)), right]), (1150, 890, 1500, 1510), 86)
save('front', np.dstack([bleed(im, fg), fg]), (0, 0, 770, 2000), 86)

# --- River: its colour and large reflections, without the ripples frozen in the photo --------------
wake = poly([(900, 1375), (930, 1360), (1090, 1360), (1135, 1500), (1140, 1560), (1110, 1650), (1060, 1700), (980, 1680), (930, 1600), (900, 1480)])
ok = (water > .5) & ~fgw & ~wake & ~grow(water < .5, 3) & ~grow(right > .1, 2)
ok &= ~((X < 330) & (Y > 1400)) & ~((X > 690) & (X < 752) & (Y > 1045) & (Y < 1175) & grow(blur(lum, 2) < blur(lum, 20) - .03, 6))
calm = pull(im, ok)
soft = [calm, blur(calm, 2), blur(calm, 5), blur(calm, 11)]
quay = np.interp(Y[:, 0], [1300, 1341, 1411, 1478, 1551, 1654, 1741, 2000], [1130, 1165, 1221, 1270, 1335, 1411, 1500, 1700])[:, None]
bed = step(330, 140, quay - X) * step(1400, 1500, Y) # stones under shallow water stay sharp
level = np.interp(Y, [1040, 1120, 1300, 1600, 2000], [0, .8, 1.7, 2.5, 3]) * (1 - .55 * bed)
river = sum(s * np.clip(1 - abs(level - i), 0, 1)[..., None] for i, s in enumerate(soft))
# The near bank throws its own dark reflection, which the photo hides behind the leaves.
gap = Y - np.interp(X, [0, 182, 236, 343, 423, 480], [1795, 1725, 1655, 1510, 1420, 1330])
under = step(270, -10, gap) * step(520, 400, X) * step(1330, 1420, Y)
river = river * (1 - .8 * under[..., None]) + np.array([.115, .19, .155], np.float32) * .8 * under[..., None]
save('water', river, (0, 1000, 1500, 2000), 88, .5)

# --- Raft, and the shade it throws on the river, as a ratio --------------------------------------
save('raft', np.dstack([bleed(im, raft), raft]), (905, 1360, 1125, 1545), 92, 2)
inside = blur(wake.astype(np.float32), 24)
ratio = blur(im, 1) / np.maximum(pull(im, ok), .02)
ratio = pull(ratio, wake & ~grow(raft > .03, 3))
ratio = 1 + (np.clip(ratio, 0, 1.6) - 1) * step(.35, .95, inside)[..., None]
save('shade', ratio / 2, (890, 1350, 1150, 1710), 90)

# --- Distances, along the camera's axis, on a coarse grid ----------------------------------------
tilt = np.arctan((1000 - HORIZON) / F)
def plane(y, height):
    v = -(y - 1000) / F
    fall = np.sin(tilt) - v * np.cos(tilt)
    return (EYE - height) / np.maximum(fall, 1e-3)
files = bytearray()
def relief(name, z, box_, nx, ny):
    x0, y0, x1, y1 = box_
    gx = np.clip(np.linspace(x0, x1, nx + 1) * S, 0, W - 1).astype(int); gy = np.clip(np.linspace(y0, y1, ny + 1) * S, 0, H - 1).astype(int)
    a = z[np.ix_(gy, gx)].astype('<f4')
    manifest[name].update(nx=nx, ny=ny, at=len(files)); files.extend(a.tobytes())
    print(name, a.min().round(2), a.max().round(2))
# Ground: quay by the water, plaza above, fields to the hills. Trees stand up from their foot.
high = np.interp(Y, [1000, 1060, 1150, 1230, 1300, 1330], [3.5, 3, 2.6, 2, .7, .6])
z = np.minimum(plane(Y, high), 420)
z = np.where(Y < 1000, np.interp(Y, [940, 1000], [700, 420]), z)
foot = np.interp(X, [0, 400, 480, 520, 607, 640, 700, 735], [1135, 1125, 1109, 1099, 1067, 1046, 1040, 1040])
z = np.where((X < 735) & (Y < foot), np.minimum(plane(np.maximum(foot, 1000), 0), 420), z)
z = np.where((X > 365) & (X < 520) & (Y > 1105) & (Y < 1290), plane(Y, .5), z)
# Things that stand on the ground: x0, x1, top, foot.
for x0, x1, y0, y1 in [(945, 1005, 1005, 1098), (955, 1020, 1070, 1118), (908, 942, 1100, 1132), (912, 992, 1140, 1205), (952, 978, 1190, 1238), (1140, 1168, 1180, 1222), (1055, 1088, 1240, 1276), (1030, 1106, 1196, 1240), (1376, 1434, 1435, 1492), (884, 906, 1055, 1135)]:
    inside = (X >= x0) & (X <= x1) & (Y >= y0) & (Y <= y1)
    z = np.where(inside, plane(y1, np.interp(y1, [1000, 1060, 1150, 1230, 1300, 1330], [3.5, 3, 2.6, 2, .7, .6])), z)
relief('land', np.exp(blur(np.log(z), 8)), manifest['land']['box'], 250, 190)
near = np.interp(X, [0, 182, 236, 343, 423, 470], [1795, 1725, 1655, 1510, 1420, 1345])
zs = plane(near, 0) * (1 + .8 * np.clip((near - Y) / np.maximum(near - 890, 1), 0, 1) ** 1.3) - 1.2 * (blur(lum, 10) - .2) * 8
clump = plane(np.interp(X, [735, 751, 792, 826, 880, 945], [1060, 1067, 1099, 1122, 1125, 1110]), 1)
zs = np.where(X > 600, clump * (1 - .05 * np.cos(np.clip((X - 845) / 110, -1, 1) * np.pi / 2)), zs)
relief('stand', np.exp(blur(np.log(zs), 8)), manifest['stand']['box'], 160, 165)
rf = np.interp(X, [1160, 1250, 1317, 1431, 1500], [1240, 1335, 1402, 1440, 1500])
zr = plane(rf, .6) * (1 - .06 * np.sin(np.clip((rf - Y) / 450, 0, 1) * np.pi)) + 2.5 * (blur(lum, 12) < .16)
relief('right', blur(zr, 12), manifest['right']['box'], 40, 60)
edge = np.interp(X, [905, 923, 975, 1029, 1112], [1420, 1433, 1482, 1529, 1524])
relief('raft', blur(plane(edge, .15), 3), manifest['raft']['box'], 24, 20)
d = read(f'{OUT}/depth.png', 'gray', (W, H))
nd = pull(d[..., None], (fg > .6) & (d > .2))[..., 0]
nd = blur(blur(nd, 40), 40) # a curtain of branches: steps between leaves would tear them
relief('front', 1 / (.12 + .3 * nd + .3 * nd * nd), manifest['front']['box'], 190, 500)
relief_bytes = bytes(files)
open(f'{DEST}/relief.bin', 'wb').write(relief_bytes)
json.dump(dict(f=F, tilt=float(tilt), eye=EYE, layers=manifest), open(f'{DEST}/scene.json', 'w'))
chk = np.array([.9, .1, .9], np.float32)
prev = lambda n, a: write(f'{OUT}/v-{n}.jpg', a, 1200)
prev('back', back)
on = lambda a, m: (a * m[..., None] + chk * (1 - m[..., None]))
prev('land', np.concatenate([on(mid, ground)[cut], on(own * shadow[..., None], stand)[cut]], 1))
prev('river', np.concatenate([river[1600:], calm[1600:]], 1))
prev('front', np.concatenate([im[:, :1200] * fg[:, :1200, None] + chk * (1 - fg[:, :1200, None]), im[:, :1200] * (1 - fg[:, :1200, None])], 1)[1200:])
