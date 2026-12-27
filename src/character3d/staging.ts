/**
 * Where NEXUS stands on the robot page. The page says which part of the stage is free (insets in px) and where across it
 * he should be (0 = left edge … 1 = right edge); the 3D view turns that into camera framing and a spot on the floor, and
 * the body walks there. No three.js here: the page itself uses this file.
 */
export interface Staging { x: number; top: number; bottom: number }
export interface Spot { x: number; face: number }
let now: Staging = { x: 0.5, top: 0, bottom: 0 }; let spot: Spot | null = null;
const views = new Set<() => void>(), bodies = new Set<(s: Spot) => void>();
let covered = false;
export const staging = {
  /** a film plays over the whole stage: the robot under it is not drawn */
  cover(on: boolean) { covered = on; }, covered: () => covered,
  get: () => now,
  set(s: Staging) { if (s.x === now.x && Math.abs(s.top - now.top) < 1 && Math.abs(s.bottom - now.bottom) < 1) return; now = s; views.forEach((f) => f()); },
  onChange(f: () => void) { views.add(f); return () => { views.delete(f); }; },
  spot: () => spot,
  /** from the 3D view: the place on the floor (stage units) and the heading that faces the viewer from there */
  stand(s: Spot) { if (spot && Math.abs(spot.x - s.x) < 0.02) return; spot = s; bodies.forEach((f) => f(s)); },
  onSpot(f: (s: Spot) => void) { bodies.add(f); return () => { bodies.delete(f); }; },
};
/** what the camera must show: the visible height (stage units) and how far the picture is shifted (px) so that he fills the free part */
export function framing(w: number, h: number, s: Staging, tall = 4.9, wide = 3.5): { visible: number; shift: number } {
  const free = Math.max(Math.min(130, h), h - s.top - s.bottom); const top = Math.min(s.top, h - free);
  return { visible: Math.max((tall * 1.04 * h) / free, (wide * 1.05 * h) / w), shift: h / 2 - (top + free / 2) };
}
