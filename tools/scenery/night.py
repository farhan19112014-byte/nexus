"""Paints public/scenery/night.webp: the night behind NEXUS in dark mode (northern lights, mountains, a still lake).
Everything is computed here; no outside picture is used. Run: python3 tools/scenery/night.py"""
import numpy as np
from common import *
rng = np.random.default_rng(12)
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
img, open_sky = mountains(sky.copy(), (('#173a63', '#7fb0d6', .5), ('#0f2949', '#5f93c0', .28), ('#081a33', '#33608c', .1)), '#1b4a78')
# the lake
hy, refl, q, wave = mirror(img); lake = refl * (.5 - .4 * q) * (.86 + .14 * wave) + rgb('#04102a') * .55; img[hy:] = lerp(lake, rgb('#030713'), smooth(.45, 1, q))
line = np.exp(-((y - hy) / 3.2) ** 2)[..., None]; img += line * rgb('#8fd8ff') * .05; mist = np.exp(-((v - HZ) / .035) ** 2)[..., None]; img = 1 - (1 - np.clip(img, 0, 1)) * (1 - mist * rgb('#4f9fd0') * .2)
# calm in the middle, where he stands and speaks; a little grain so that nothing shows bands
calm = np.exp(-(((u - .5) / .3) ** 2 + ((v - .45) / .5) ** 2))[..., None]; img = lerp(img, img * .72, calm * .55); img += rng.normal(0, .0085, (H, W, 1)).astype(np.float32)
save(img, 'night', 80)
# the second set of lights alone, see-through, only where there is sky (never over a mountain)
m = 1 - np.exp(-more * 1.05); alpha = m.max(2) * open_sky * (v < HZ); save_layer(m / np.maximum(m.max(2), 1e-3)[..., None], alpha, 'lights')
