"""The picture that all the people share: skin and faces as pixiv's artists painted them (CC0), and their cloth and hair turned into folds
that any colour can tint. Needs numpy and ffmpeg. The pictures of
the four models are expected in out/river/vrm/tex."""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
VRM = os.path.join(ROOT, 'out/river/vrm')
SRC = dict(shino='sendagaya_shino', fumi='sakurada_fumiriya', wom='hairsample_female', man='hairsample_male')
# --- The picture: one sheet for everybody, 4096 x 3072 -----------------------------------------------
CELLS_ = dict(hoodie=(0, 0, 1024, 1024), dress=(1024, 0, 1024, 1024), trousers=(2048, 0, 1024, 1024), skin=(3072, 0, 1024, 1024), faceW=(0, 1024, 1024, 1024), faceM=(1024, 1024, 1024, 1024),
    hairW=(0, 2048, 512, 1024), hairM=(512, 2048, 512, 1024), hairT=(1024, 2048, 512, 1024), hairS=(1536, 2048, 512, 1024), backW=(2048, 2048, 1024, 1024), backM=(3072, 2048, 1024, 1024), boots=(3328, 1024, 384, 384), shoes=(3712, 1024, 384, 384), mouth=(2048, 1792, 256, 256), white=(2304, 1792, 512, 256),
    irisW=(3328, 1408, 384, 192), irisM=(3712, 1408, 384, 192), shine=(3328, 1600, 384, 192), lash=(3328, 1792, 768, 128), lineW=(3328, 1920, 384, 128), lineM=(3712, 1920, 384, 128), brow=(3712, 1600, 384, 128))
PAD = 3
def place(cell, U):
    x, y, w, h = CELLS_[cell]; u = U[:, 0], U[:, 1]; return np.c_[(x + PAD + np.clip(u[0], 0, 1) * (w - 2 * PAD)) / 4096, (y + PAD + np.clip(u[1], 0, 1) * (h - 2 * PAD)) / 3072]
def sheet():
    def run(args, data=None): return subprocess.run(['ffmpeg', '-v', 'error', *args], input=data, stdout=subprocess.PIPE, check=True).stdout
    def t(key, name):
        f = f'{VRM}/tex/{SRC[key]}/{name}.png'; w, h = struct.unpack('>II', open(f, 'rb').read(24)[16:]); return np.frombuffer(run(['-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']), 'u1').reshape(h, w, 4)
    def sized(a, w, h): return np.frombuffer(run(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{a.shape[1]}x{a.shape[0]}', '-i', '-', '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], np.ascontiguousarray(a).tobytes()), 'u1').reshape(h, w, 4)
    S = np.zeros((3072, 4096, 4), 'u1')
    def put(cell, im):
        x, y, w, h = CELLS_[cell]; a = sized(im, w - 2 * PAD, h - 2 * PAD); S[y:y + h, x:x + w] = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), 'edge')
    def folds(im, soft=1., hue=.55, full=True, at=None, top=4):
        """Paint to folds: 1/1.25 is the cloth's own colour, more is light, less is shade."""
        a = np.array(im).astype(float) / 255; rgb = a[..., :3]; l = rgb @ [.3, .55, .15]; m = np.percentile(l[(a[..., 3] > .5) & (l > .03)], at or 62); base = np.median(rgb[np.abs(l - m) < .03], axis=0); r = (rgb + .01) / (base + .01); g = ((l + .01) / (m + .01))[..., None]; r = (g + (r - g) * hue).clip(.02, top) ** soft
        a[..., :3] = (r / 1.25).clip(0, 1); a[..., 3] = 1 if full else a[..., 3]; return (a * 255).astype('u1')
    h = t('man', 'M00_006_01_Tops_01'); a = np.array(h).astype(float); H, L = a.shape[:2]; x = (np.arange(L) + .5) / L - .5
    # A zip down the front makes a jacket of it.
    zone = slice(int(H * .47), int(H * .955)); line = np.exp(-(x / .0032) ** 8)[None, :, None]; seam = np.exp(-((np.abs(x) - .017) / .0016) ** 2)[None, :, None]; teeth = (.35 + .3 * (np.arange(H)[zone] // 5 % 2))[:, None, None]
    a[zone, :, :3] = a[zone, :, :3] * (1 - line * (1 - teeth)) * (1 - .22 * seam); h = a.clip(0, 255).astype('u1')
    # The dress becomes a coat that closes to one side, with two rows of buttons.
    d = t('wom', 'F00_002_01_Tops_01').astype(float); H, L = d.shape[:2]; y, x = np.mgrid[0:H, 0:L]; x = (x + .5) / L; y = (y + .5) / H; low = ((y > .285) & (y < .485)) | ((y > .537) & (y < .945)); edge = .536; d[..., :3] *= (1 - .62 * np.exp(-((x - edge) / .0011) ** 2) * low - .20 * np.exp(-((x - edge - .004) / .004) ** 2) * low * (x > edge))[..., None]
    for v, tall in ((.335, 1), (.385, 1), (.435, 1), (.60, .74), (.665, .74), (.73, .74)):
        for u in (.476, .524): q = np.hypot((x - u) / .0068, (y - v) / (.0068 * tall)); d[..., :3] *= (1 - .72 * (q < 1) + .25 * (np.hypot((x - u + .002) / .003, (y - v + .002 * tall) / (.003 * tall)) < 1) - .25 * np.exp(-((q - 1.15) / .2) ** 2))[..., None]
    put('hoodie', folds(h, 1., .9)); put('dress', folds(d.clip(0, 255), 1., .9)); put('trousers', folds(t('man', 'M00_001_01_Bottoms_01'), .55, .2, at=55)); put('boots', folds(t('wom', 'F00_002_01_Shoes_01'), .9)); put('shoes', folds(t('man', 'M00_001_01_Shoes_01'), .6, .2, at=50))
    put('skin', t('wom', 'F00_002_02_Body_00')); put('faceW', t('wom', 'F00_000_00_Face_00')); put('faceM', t('man', 'M00_000_00_Face_00'))
    put('hairW', folds(t('shino', 'F00_000_Hair_00_01'), .9, 0)); put('hairM', folds(t('fumi', 'F00_000_Hair_00_01'), .9, 0)); put('backW', folds(t('shino', 'F00_000_HairBack_00'), .9, 0, False)); put('backM', folds(t('fumi', 'M00_000_HairBack_00'), .9, 0, False))
    put('hairT', folds(t('wom', 'F00_000_Hair_00_01'), .8, .4)); put('hairS', folds(t('man', 'F00_000_Hair_00'), .8, .4))
    put('mouth', t('wom', 'F00_000_00_FaceMouth_00')); put('white', t('wom', 'F00_000_00_EyeWhite_00')); put('irisW', t('wom', 'F00_000_00_EyeIris_00')); put('irisM', t('man', 'M00_000_00_EyeIris_00')); put('shine', t('wom', 'F00_000_00_EyeHighlight_00')); put('lash', t('wom', 'F00_000_00_FaceEyelash_00')); put('lineW', t('wom', 'F00_000_00_FaceEyeline_00')); put('lineM', t('man', 'M00_000_00_FaceEyeline_00')); put('brow', t('wom', 'F00_000_00_FaceBrow_00'))
    run(['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '4096x3072', '-i', '-', '-frames:v', '1', f'{OUT}/tex/people.png'], S.tobytes())

if __name__ == '__main__': sheet()
