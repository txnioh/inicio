"""1. Which plane each pixel of the photo belongs to."""
from common import *
im = read(f'{OUT}/photo.webp')
Y, X = np.mgrid[0:H, 0:W].astype(np.float32) / S
r, g, b = im[..., 0], im[..., 1], im[..., 2]
lum = im @ np.array([.3, .59, .11], np.float32)

# --- Foreground: leaves and branches a couple of metres away -------------------------------
d = read(f'{OUT}/depth.png', 'gray', (W // 2, H // 2))
hg = lum[::2, ::2]
fine = guided(hg, d, 6, 2e-4)
fine = np.repeat(np.repeat(fine, 2, 0), 2, 1)
deep = step(.17, .30, fine)
# Against sky and hazy hills they are simply darker, or greener, than what is behind.
reach = poly([(0, 0), (200, 0), (300, 200), (520, 300), (600, 420), (660, 560), (730, 790), (745, 1165), (690, 1165), (668, 960), (612, 905), (420, 905), (330, 905), (0, 905)])
clean = reach & (np.repeat(np.repeat(d, 2, 0), 2, 1) < .02)
seed = (~reach & (Y < 900)) | (reach & (lum > blur(lum, 40) + .03) & (lum > .5) & (abs(g - b) < .06) & (Y < 860))
back = pull(im, seed & (Y < 905))
diff = np.sqrt(((im - back) ** 2).sum(-1))
warm = (g - b) - (back[..., 1] - back[..., 2])
key = step(np.interp(Y, [760, 830], [.045, .11]), np.interp(Y, [760, 830], [.22, .27]), diff) * reach
key = np.maximum(key, step(.03, .12, warm) * reach)
# The last shoot hangs over hills, trees and river: there, only its lit leaves and its stem.
tip = (X > 545) & (Y > 780) & (Y < 1165)
leaf = step(.10, .17, blur(g - b, 1)) * step(.27, .40, lum)
leaf = np.where((X > 545) & (Y < 940), np.maximum(leaf, step(-.005, .045, blur(g - b, 1))), leaf)
stem = step(.05, .12, blur(lum, 9) - lum) * step(.0, .03, blur(r - b, 1) + .02)
line = lambda pts, wide: sum(poly([(x0 - wide, y0), (x0 + wide, y0), (x1 + wide, y1), (x1 - wide, y1)]) for (x0, y0), (x1, y1) in zip(pts, pts[1:])) > 0
trail = line([(630, 760), (634, 840), (632, 900), (640, 950), (690, 985), (700, 1010), (706, 1060), (712, 1110)], 9)
key = np.where(tip, np.maximum(leaf * reach, np.maximum(stem * trail, step(.05, .13, blur(lum, 9) - lum) * step(660, 600, X) * (Y < 905) * reach)), key)
over = poly([(330, 1240), (480, 1330), (560, 1400), (570, 1500), (590, 1700), (690, 1790), (700, 2000), (0, 2000), (0, 1240)])
# Over the river: the river is teal, and nothing on the plant is.
teal = blur(np.minimum(b, g) - r, 2)
wet = step(.03, .06, teal) * step(-.09, -.03, blur(b - g, 2)) * step(.13, .2, blur(lum, 1))
wet = np.maximum(wet, step(.05, .08, teal) * step(-.09, -.04, blur(b - g, 2)))
plant = step(.3, .9, 1 - wet)
hang = leaf * (X < 350) * (Y > 880)
arc = (X > 484) & (Y > 1318)
low = np.where(arc, plant, deep * (1 - wet * step(140, 230, X) * (Y > 1440)))
fg = np.where(Y < 905, np.where(reach, key, 0), np.where(Y < 1240, np.where(X < 545, np.maximum(deep, hang), key * tip * reach), np.where(over, np.maximum(low, hang * (Y < 1400)), 0)))
fg = np.where((Y < 905) & (Y > 840) & (X < 260), np.minimum(fg, np.maximum(deep, step(.10, .2, fine))), fg)
fg = np.maximum(fg, step(1215, 1262, Y) * step(345, 322, X) * (Y < 1400))

# --- Planes ----------------------------------------------------------------------------
shore = [(1500, 1741), (1471, 1723), (1437, 1690), (1411, 1654), (1379, 1607), (1335, 1551), (1304, 1513), (1270, 1478), (1259, 1451), (1221, 1411), (1194, 1377), (1165, 1341), (1136, 1308),
         (1012, 1311), (951, 1307), (953, 1298), (980, 1291), (1020, 1272), (1007, 1267), (972, 1267), (943, 1265), (896, 1270), (861, 1250), (832, 1233), (812, 1186), (812, 1150), (826, 1122), (792, 1099), (751, 1067), (722, 1048),
         (700, 1040), (640, 1040), (612, 1046), (607, 1067), (565, 1072), (520, 1099), (471, 1109), (427, 1119), (430, 1140), (459, 1138), (437, 1163), (422, 1207), (457, 1234), (459, 1244), (518, 1276), (479, 1286), (479, 1310), (467, 1359), (450, 1350), (432, 1406), (423, 1420),
         (343, 1510), (236, 1655), (182, 1725), (64, 1795), (0, 1848), (0, 2000), (1500, 2000)]
water = poly(shore)
band = poly([(0, 900), (60, 888), (170, 895), (280, 940), (340, 962), (400, 960), (440, 948), (480, 944), (510, 950), (560, 965), (620, 965), (700, 962), (735, 955), (760, 925), (800, 903), (855, 892), (930, 918), (948, 945), (925, 962), (1100, 957), (1200, 960), (1330, 960), (1500, 960), (1500, 2000), (0, 2000)])
near = blur(band.astype(np.float32), 9)
green = step(-.035, .015, blur(g - b, 1)) # hills are blue with haze, trees are not
land = np.where(near > .97, 1, np.where(near < .03, 0, green * (1 - step(.5, .6, lum)) * step(.03, .5, near)))
airy = (Y < 945) & (X < 365)
land = np.where(airy, land * green * (1 - step(.42, .52, blur(lum, 1))), land)
land = np.where(Y < 968, land * step(.25, .6, blur(land, 4)), land) # no loose specks over the hills
far = step(12, 0, np.hypot((X - 712) / 3.2, Y - 1045) - 8)
land = land * (1 - far) + blur(land * (1 - water), 9) * far
ferry = blur(poly([(745, 1080), (769, 1080), (770, 1108), (747, 1108)]).astype(np.float32), 2)
water = water & (ferry < .02)
land = np.where(ferry > .02, ferry, land)
right = poly([(1332, 942), (1350, 950), (1384, 948), (1405, 905), (1430, 908), (1470, 925), (1500, 938), (1500, 1500), (1470, 1466), (1431, 1437), (1362, 1428), (1317, 1402), (1277, 1366), (1245, 1335), (1256, 1302), (1245, 1250), (1181, 1227), (1160, 1192), (1198, 1122), (1268, 1082), (1314, 1093), (1332, 1041), (1378, 1012), (1337, 977)])
soft = blur(right.astype(np.float32), 5)
dark = 1 - step(.30, .46, blur(lum, 1))
right = np.where(soft > .93, 1, np.where(soft < .05, 0, np.where(Y < 960, green, dark) * step(.05, .6, soft)))

# The near bank on the left, and the great bamboo on the point, each stand clear of what is behind.
stand = poly([(0, 860), (300, 915), (345, 985), (365, 1060), (374, 1110), (369, 1180), (376, 1235), (420, 1222), (455, 1250), (480, 1296), (482, 1345), (468, 1385), (452, 1420), (343, 1510), (236, 1655), (182, 1725), (64, 1795), (0, 1848)])
stand |= poly([(738, 1060), (736, 955), (758, 922), (800, 898), (855, 885), (932, 912), (952, 945), (942, 985), (918, 1012), (906, 1050), (892, 1072), (884, 1108), (858, 1108), (826, 1124), (792, 1101), (751, 1069)])
near = blur(stand.astype(np.float32), 5)
leafy = np.maximum(dark, step(.0, .05, g - b)) * step(.62, .5, lum)
leafy = np.where((X > 380) & (X < 500), step(-.01, .03, blur(g - b, 1)), leafy)
stand = np.where(near > .94, 1, np.where(near < .04, 0, leafy * step(.04, .6, near)))
shore_grass = (X > 425) & (X < 500) & (Y > 1215)
stand = np.where(shore_grass, stand * step(.005, .035, blur(g - b, 1)) * step(.5, .42, blur(lum, 1)), stand)
stand = np.where(Y < 950, np.minimum(stand, land), stand)
raft = poly([(917, 1420), (928, 1415), (936, 1413), (935, 1390), (942, 1379), (953, 1380), (960, 1386), (990, 1374), (1030, 1376), (1076, 1414), (1057, 1420), (1055, 1458), (1072, 1462), (1086, 1498), (1112, 1514), (1112, 1524), (1065, 1529), (1030, 1529), (1009, 1513), (975, 1482), (942, 1453), (923, 1433), (916, 1424)])
hull = np.stack([b - r, g - r], -1)
rf = blur(raft.astype(np.float32), 4)
notwater = 1 - step(.03, .07, np.minimum(b, g) - r)
notwater = np.maximum(notwater, 1 - step(.12, .2, lum))
solid = poly([(925, 1428), (944, 1425), (960, 1392), (1000, 1382), (1062, 1416), (1056, 1462), (1070, 1500), (1098, 1516), (1034, 1524), (1012, 1509), (978, 1478), (946, 1449)])
raft = np.where(solid, 1, notwater * step(.3, .8, rf))
np.savez(f'{OUT}/masks.npz', **{k: (np.clip(v, 0, 1) * 255).astype(np.uint8) for k, v in dict(fg=fg, water=water.astype(np.float32), land=land, right=right, raft=raft, stand=stand).items()})
chk = np.array([.9, .1, .9], np.float32)
show = lambda a: im * a[..., None] + chk * (1 - a[..., None])
write(f'{OUT}/m-fg.jpg', show(fg)[:, :1200], 1100)
write(f'{OUT}/m-land.jpg', show(land * (1 - water) * (1 - right) * (1 - fg))[1350:2900], 1500)
write(f'{OUT}/m-right.jpg', np.concatenate([show(right)[1400:2450, 1800:], show(raft)[2150:2500, 1400:1850].repeat(3, 0).repeat(3, 1)[:1050, :1200]], 1), 1400)
