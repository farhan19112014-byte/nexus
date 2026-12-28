"""Paints public/scenery/night.webp: the night behind NEXUS in dark mode (northern lights, mountains, a still lake).
Everything is computed here; no outside picture is used. Run: python3 tools/scenery/night.py"""
import numpy as np
from PIL import Image
W, H = 2560, 1440; HZ = 0.665; rng = np.random.default_rng(12); y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = x / W, y / H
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
# sky: near black overhead, blue towards the horizon
sky = np.zeros((H, W, 3), np.float32); t = np.clip(v / HZ, 0, 1)[..., None]; sky[:] = lerp(rgb('#030817'), rgb('#0a2147'), t ** 1.5); sky += rgb('#1c5d8f') * (np.clip(t, 0, 1) ** 7) * .55
# stars
for n, s0, s1 in ((2600, .10, .45), (420, .5, .95), (46, 1, 1)):
    for _ in range(n):
        sx, sy = rng.integers(3, W - 4), int(rng.beta(1, 1.5) * H * HZ); a = rng.uniform(s0, s1) * (1 - .7 * sy / (H * HZ)); c = np.array([[.78, .88, 1], [1, .94, .85], [1, 1, 1]][rng.integers(3)], np.float32) * a
        if n < 100:
            for dy in range(-3, 4):
                for dx in range(-3, 4): sky[min(H - 1, max(0, sy + dy)), sx + dx] += c * np.exp(-(dx * dx + dy * dy) / 1.8)
        else: sky[sy, sx] += c; sky[min(H - 1, sy + 1), sx] += c * .35; sky[sy, sx + 1] += c * .35
# northern lights: curtains that hang from a wavy lower edge, with fine rays, green below and violet above
X = np.arange(W)
def curtains(specs, gain):
  aur = np.zeros_like(sky)
  for k, (base, amp, height, power, seed, hue) in enumerate(specs):
      edge = (base + amp * noise1(W, 3, seed, 3, .45) + .012 * noise1(W, 26, seed + 1, 2)) * H; rays = .7 + .22 * noise1(W, 60, seed + 2, 4, .55); body = np.clip(.55 + .75 * noise1(W, 5, seed + 3, 3), .02, 1.4); d = (edge[None, :] - y) / H   # above the edge = positive
      fade = np.where(d > 0, np.exp(-d / (height * (.42 + .2 * rays[None, :]))) , np.exp(d / .012)); f = fade * body[None, :] * lerp(1, rays[None, :], np.clip(d * 9, 0, 1)) * power
      q = np.clip(d / height + hue, 0, 1)[..., None]; col = np.where(q < .4, lerp(rgb('#27e6a2'), rgb('#22b7e8'), q / .4), lerp(rgb('#22b7e8'), rgb('#7a4df0'), (q - .4) / .6)); aur += f[..., None] * col * gain
  return aur
aur = curtains(((.47, .085, .34, 1.0, 5, 0), (.36, .07, .28, .72, 9, .25), (.56, .05, .2, .55, 21, -.1)), .72)
more = curtains(((.42, .09, .36, 1.0, 71, .05), (.53, .06, .3, .7, 83, 0)), .8)   # a second set, which the page fades in and out over the first
sky = 1 - (1 - np.clip(sky, 0, 1)) * np.exp(-aur * 1.05)
# mountains: far ones pale with haze, near ones dark; snow where the slope faces the light
img = sky.copy(); open_sky = np.ones((H, W), np.float32)
for i, (lvl, hgt, fr, seed, base, snow, haze) in enumerate(((.60, .10, 6, 31, '#173a63', '#7fb0d6', .5), (.625, .085, 9, 44, '#0f2949', '#5f93c0', .28), (.655, .05, 14, 58, '#081a33', '#33608c', .1))):
    r = ridge(W, fr, seed); r = (r - r.min()) / (r.max() - r.min()); mid = np.abs(X / W - .5) * 2; r = r * (.42 + .58 * mid ** 1.1); top = (lvl - hgt * 1.5 * r) * H; inside = np.clip(y - top[None, :], 0, 1); depth = np.clip((y - top[None, :]) / (hgt * H), 0, 1)
    # broken snow: a tilted noise field that thins out downwards
    s = np.zeros((H, W), np.float32); 
    for o, a in ((1, .5), (2, .3), (4, .2)): n = noise1(W * 2, 60 * o, seed + 7 * o, 3); s += a * n[(x + (y - top[None, :]) * (1.1 if o != 2 else -1.4)).astype(int) % (W * 2)]
    snowy = smooth(-.05, .45, s + .55 - depth * 1.5)[..., None]; body = lerp(rgb(base), rgb(snow), snowy * .75); body = lerp(body, rgb('#1b4a78'), (haze * depth ** 1.4)[..., None]); img = lerp(img, body, inside[..., None]); open_sky *= 1 - inside
# the lake: the picture above it upside down, stretched, darker, broken by ripples
hy = int(H * HZ); n = H - hy; yy = np.arange(n); src = hy - 1 - (yy * .82).astype(int); refl = img[np.clip(src, 0, hy - 1)]
for j in range(n):
    k = 1 + j * .022; w = int(max(1, k * 3)); row = refl[j]; row = np.stack([np.convolve(np.pad(row[:, c], w, mode='edge'), np.ones(2 * w + 1) / (2 * w + 1), 'valid') for c in range(3)], 1); sh = int(3 * np.sin(j * .9 + 5 * np.sin(j * .05)) * k); refl[j] = np.roll(row, sh, 0)
q = (yy / n)[:, None, None]; wave = (.5 + .5 * np.sin(yy * 1.7 + 3 * np.sin(yy * .11)))[:, None, None]; lake = refl * (.5 - .4 * q) * (.86 + .14 * wave) + rgb('#04102a') * .55; img[hy:] = lerp(lake, rgb('#030713'), smooth(.45, 1, q))
line = np.exp(-((y - hy) / 3.2) ** 2)[..., None]; img += line * rgb('#8fd8ff') * .05; mist = np.exp(-((v - HZ) / .035) ** 2)[..., None]; img = 1 - (1 - np.clip(img, 0, 1)) * (1 - mist * rgb('#4f9fd0') * .2)
# calm in the middle, where he stands and speaks; a little grain so that nothing shows bands
calm = np.exp(-(((u - .5) / .3) ** 2 + ((v - .45) / .5) ** 2))[..., None]; img = lerp(img, img * .72, calm * .55); img += rng.normal(0, .0085, (H, W, 1)).astype(np.float32)
import os; os.makedirs('public/scenery', exist_ok=True)
def save(a, name, q, mode='RGB'):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8), mode); im.save(f'public/scenery/{name}.webp', quality=q, method=6)
    im.crop((W // 2 - 480, 0, W // 2 + 480, H)).resize((800, 1200), Image.LANCZOS).save(f'public/scenery/{name}-m.webp', quality=q, method=6); return im
save(img, 'night', 80).save('/tmp/night.png')
# the second set of lights alone, see-through, only where there is sky (never over a mountain)
m = 1 - np.exp(-more * 1.05); alpha = m.max(2) * open_sky * (v < HZ); small = Image.fromarray((np.dstack([m / np.maximum(m.max(2), 1e-3)[..., None], alpha]).clip(0, 1) * 255).round().astype(np.uint8), 'RGBA')
small.resize((1280, 720), Image.LANCZOS).save('public/scenery/lights.webp', quality=70, method=6); small.crop((W // 2 - 480, 0, W // 2 + 480, H)).resize((400, 600), Image.LANCZOS).save('public/scenery/lights-m.webp', quality=70, method=6)
