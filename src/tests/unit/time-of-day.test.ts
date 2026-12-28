import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { timeOfDay } from '../../character3d/skins3d';
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
describe('[A202] light mode is day, dark mode is night', () => {
  it('a warm sun by day, a cool moon with the green of the northern lights by night', () => {
    const [r, , b] = rgb(timeOfDay('light', false, false, null).Light_Key!.color); expect(r).toBeGreaterThan(b);
    const night = timeOfDay('dark', false, false, null); const [nr, , nb] = rgb(night.Light_Key!.color); expect(nb).toBeGreaterThan(nr);
    const [er, eg, eb] = rgb(night.Light_Rim2!.color); expect(eg).toBeGreaterThan(Math.max(er, eb));
  });
  it('no northern lights indoors or on the armour', () => { for (const l of [timeOfDay('dark', true, false, null), timeOfDay('dark', false, true, null)]) { const [, g, b] = rgb(l.Light_Rim2!.color); expect(b).toBeGreaterThan(g); } });
  it('every picture the stylesheet asks for is there', () => { const urls = [...readFileSync('src/space/night.css', 'utf8').matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]!); expect(urls.length).toBeGreaterThan(7); for (const u of urls) expect(existsSync(`public${u}`), u).toBe(true); });
});
