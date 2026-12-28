"""Shared by night.py and day.py: the same mountains and lake at two times of day. Nothing here uses an outside picture."""
import os
import numpy as np
from PIL import Image
W, H = 2560, 1440; HZ = 0.665; y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = x / W, y / H
def lerp(a, b, t): return a + (b - a) * t
def smooth(a, b, t): t = np.clip((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise1(n, freq, seed, octaves=5, fall=.5):
    r = np.random.default_rng(seed); t = np.linspace(0, 1, n); out = np.zeros(n); a = 1; f = freq
    for _ in range(octaves):
        k = r.uniform(-1, 1, int(f) + 3); p = t * f; i = p.astype(int); q = p - i; q = q * q * (3 - 2 * q); out += a * (k[i] * (1 - q) + k[i + 1] * q); a *= fall; f *= 2
    return out
def ridge(n, freq, seed, octaves=8):
    r = np.random.default_rng(seed); t = np.linspace(0, 1, n); out = np.zeros(n); a = 1; f = freq
    for _ in range(octaves):
        k = r.uniform(-1, 1, int(f) + 3); p = t * f; i = p.astype(int); q = p - i; out += a * (1 - 2 * np.abs(k[i] * (1 - q) + k[i + 1] * q)); a *= .47; f *= 2.03
    return out / 2
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
RIDGES = ((.60, .10, 6, 31), (.625, .085, 9, 44), (.655, .05, 14, 58))
def mountains(img, looks, valley, sun=0):
    """looks: (rock, snow, haze) per ridge, far to near. sun: how strongly light from the left models the slopes. Returns the picture and where the sky is still open."""
    open_sky = np.ones((H, W), np.float32)
    for (lvl, hgt, fr, seed), (base, snow, haze) in zip(RIDGES, looks):
        r = ridge(W, fr, seed); r = (r - r.min()) / (r.max() - r.min()); mid = np.abs(X / W - .5) * 2; r = r * (.42 + .58 * mid ** 1.1); top = (lvl - hgt * 1.5 * r) * H; inside = np.clip(y - top[None, :], 0, 1); depth = np.clip((y - top[None, :]) / (hgt * H), 0, 1)
        # broken snow: a tilted noise field that thins out downwards
        s = np.zeros((H, W), np.float32)
        for o, a in ((1, .5), (2, .3), (4, .2)): n = noise1(W * 2, 60 * o, seed + 7 * o, 3); s += a * n[(x + (y - top[None, :]) * (1.1 if o != 2 else -1.4)).astype(int) % (W * 2)]
        snowy = smooth(-.05, .45, s + (.55 if not sun else .95) - depth * 1.5)[..., None]; body = lerp(rgb(base), rgb(snow), snowy * (.75 if not sun else .95))
        if sun:   # slopes that fall to the right lie in blue shade; the edge between light and shade wanders down from each peak
            g = np.gradient(np.convolve(np.pad(top, 20, mode='edge'), np.ones(41) / 41, 'valid')); lean = g[np.clip(x + (y - top[None, :]) * .55 + 26 * s, 0, W - 1).astype(int)]; shade = smooth(-.05, .22, lean + .10 * s)[..., None]; body = lerp(body, body * rgb('#7fa6d8'), shade * sun)
        body = lerp(body, rgb(valley), (haze * depth ** 1.4)[..., None]); img = lerp(img, body, inside[..., None]); open_sky *= 1 - inside
    return img, open_sky
X = np.arange(W)
def mirror(img):
    """the picture above the shore, upside down, stretched and broken by ripples; also the depth into the lake (0 to 1) and the wave pattern"""
    hy = int(H * HZ); n = H - hy; yy = np.arange(n); src = hy - 1 - (yy * .82).astype(int); refl = img[np.clip(src, 0, hy - 1)]
    for j in range(n):
        k = 1 + j * .022; w = int(max(1, k * 3)); row = refl[j]; row = np.stack([np.convolve(np.pad(row[:, c], w, mode='edge'), np.ones(2 * w + 1) / (2 * w + 1), 'valid') for c in range(3)], 1); sh = int(3 * np.sin(j * .9 + 5 * np.sin(j * .05)) * k); refl[j] = np.roll(row, sh, 0)
    return hy, refl, (yy / n)[:, None, None], (.5 + .5 * np.sin(yy * 1.7 + 3 * np.sin(yy * .11)))[:, None, None]
os.makedirs('public/scenery', exist_ok=True)
def save(a, name, q, mode='RGB'):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8), mode); im.save(f'public/scenery/{name}.webp', quality=q, method=6)
    im.crop((W // 2 - 480, 0, W // 2 + 480, H)).resize((800, 1200), Image.LANCZOS).save(f'public/scenery/{name}-m.webp', quality=q, method=6); return im
def save_layer(col, alpha, name, q=70):
    """a see-through layer at half size"""
    im = Image.fromarray((np.dstack([col, alpha]).clip(0, 1) * 255).round().astype(np.uint8), 'RGBA'); im.resize((1280, 720), Image.LANCZOS).save(f'public/scenery/{name}.webp', quality=q, method=6)
    im.crop((W // 2 - 480, 0, W // 2 + 480, H)).resize((400, 600), Image.LANCZOS).save(f'public/scenery/{name}-m.webp', quality=q, method=6)
