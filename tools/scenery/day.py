"""Paints public/scenery/day.webp: the place of night.py in the morning sun (light mode), and clouds.webp, which drifts over it.
Everything is computed here; no outside picture is used. Run: python3 tools/scenery/day.py"""
import numpy as np
from PIL import Image
from common import *
rng = np.random.default_rng(7); SX, SY = .15, .16   # the sun, upper left: the side from which NEXUS is lit too
t = np.clip(v / HZ, 0, 1)[..., None]
sky = np.where(t < .55, lerp(rgb('#3d8fe6'), rgb('#83c1f7'), smooth(0, .55, t)), lerp(rgb('#83c1f7'), rgb('#dcf0ff'), smooth(.55, 1, t)))
d = np.sqrt(((u - SX) * W / H) ** 2 + (v - SY) ** 2)[..., None]
sky = 1 - (1 - sky) * (1 - rgb('#fff0c8') * (.62 * np.exp(-(d / .2) ** 1.3) + .3 * np.exp(-d / .5))); sky = lerp(sky, rgb('#fffdf4'), smooth(.052, .036, d))
def fbm(seed, w0, h0, octaves=6, fall=.52):
    r = np.random.default_rng(seed); out = np.zeros((H // 2, W // 2), np.float32); a = 1; tot = 0
    for o in range(octaves): out += a * np.asarray(Image.fromarray(r.random((h0 * 2 ** o, w0 * 2 ** o), np.float32)).resize((W // 2, H // 2), Image.BICUBIC)); tot += a; a *= fall
    return np.asarray(Image.fromarray(out / tot).resize((W, H), Image.BICUBIC))
def clouds(seed, lo, hi, cover, band):
    n = fbm(seed, 5, 7); a = smooth(lo, hi, n + cover) * band; lit = np.pad(n, ((18, 0), (26, 0)), mode='edge')[:H, :W]; shade = np.clip((n - lit) * 5 + .62, 0, 1)[..., None]
    return lerp(rgb('#b9d3ee'), rgb('#ffffff'), shade), a
far_c, far_a = clouds(3, .5, .74, .0, smooth(.02, .16, v) * smooth(.52, .36, v)); clear = 1 - np.exp(-(d[..., 0] / .2) ** 4); sky = lerp(sky, far_c, (far_a * clear)[..., None] * .5)   # the sun itself stays free
img, open_sky = mountains(sky.copy(), (('#8fb2d6', '#f4faff', .55), ('#6f97c4', '#fbfdff', .4), ('#5b86b4', '#ffffff', .25)), '#cfe6fa', sun=.8)
hy, refl, q, wave = mirror(img); lake = lerp(refl * rgb('#cfe6fb'), rgb('#e9f4ff'), .18 + .5 * q) * (.965 + .035 * wave); img[hy:] = lerp(lake, rgb('#f4f8ff'), smooth(.2, .75, q))
glit = np.exp(-(((u - SX) / .07) ** 2))[..., None] * np.where(v[..., None] > HZ, 1, 0) * (rng.random((H, W, 1)) > .985); img = lerp(img, rgb('#ffffff'), np.clip(glit, 0, 1) * .8)
mist = np.exp(-((v - HZ) / .03) ** 2)[..., None]; img = lerp(img, rgb('#f2f9ff'), mist * .45)
img += rng.normal(0, .005, (H, W, 1)).astype(np.float32); save(img, 'day', 82)
near_c, near_a = clouds(11, .52, .7, .0, smooth(.0, .1, v) * smooth(.46, .3, v)); edge = smooth(0, .06, u) * smooth(1, .94, u); save_layer(near_c, near_a * edge * (1 - np.exp(-((((u - SX) / 1.25) * W / H) ** 2 + ((v - SY) * 1.1) ** 2) / .19 ** 2)) * .92, 'clouds', 74)
