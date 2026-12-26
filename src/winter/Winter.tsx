/**
 * Snow for the robot page. Plain CSS layers that the graphics card moves by itself: they stay smooth while NEXUS moves
 * and cost no script time. Decorative: hidden from screen readers, never takes the pointer, still under reduced motion.
 */
import './winter.css';

/** falling snow; `near` = the few big soft flakes in front of NEXUS */
export function Snow({ near = false }: { near?: boolean }) {
  return near ? <div className="snow snow-near" aria-hidden data-testid="snow-near"><i /></div> : <div className="snow snow-far" aria-hidden data-testid="snow-far"><i /><i /></div>;
}
/** the outline of settled snow: a soft top edge and a few drips below, thinning out at both ends */
function capPath(top: number, base: number, drip: number): string {
  const W = 720, n = 48; const thin = (x: number) => Math.min(1, x / 46, (W - x) / 46) ** 0.6; const up: string[] = [], low: string[] = [];
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * W, k = Math.max(0, thin(x)); const hump = Math.sin(i * 0.55) * 1.3 + Math.sin(i * 0.23 + 1) * 1.6;
    up.push(`${x.toFixed(0)} ${(13 - (13 - top + hump) * k).toFixed(1)}`);
    const d = Math.max(0, Math.sin(i * 0.9) * 0.6 + Math.sin(i * 0.37 + 2) * 0.6) * drip; low.unshift(`${x.toFixed(0)} ${(13 + (base - 13 + d) * k).toFixed(1)}`);
  }
  // through the midpoints with quadratic curves: no corners
  const curve = (p: string[]) => { const q = p.map((v) => v.split(' ').map(Number)); let d = ''; for (let i = 1; i < q.length - 1; i++) d += `Q${q[i][0]} ${q[i][1]} ${(q[i][0] + q[i + 1][0]) / 2} ${((q[i][1] + q[i + 1][1]) / 2).toFixed(1)}`; const e = q[q.length - 1]; return `${d}L${e[0]} ${e[1]}`; };
  return `M0 13${curve(up)}${curve(low)}Z`;
}
const CAP = capPath(6, 13.5, 4.5);
/** snow that has settled along the top of the input bar */
export function SnowCap() {
  return <svg className="snowcap" viewBox="0 0 720 26" preserveAspectRatio="none" aria-hidden><defs><linearGradient id="nx-snowcap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--cap-top)" /><stop offset=".45" stopColor="var(--cap-top)" /><stop offset="1" stopColor="var(--cap-low)" /></linearGradient></defs><path d={CAP} fill="url(#nx-snowcap)" /></svg>;
}
