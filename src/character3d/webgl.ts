/**
 * Whether this browser can draw the 3D NEXUS. Probed once, without loading three.js.
 * NEXUS is 3D only: without WebGL the robot's place shows a short note instead. On a software renderer (SwiftShader, llvmpipe… — no graphics hardware) the 3D view draws fewer pixels.
 */
let cached: { ok: boolean; software: boolean; small: boolean } | null = null;
function probe() {
  if (cached) return cached;
  cached = { ok: false, software: false, small: false };
  try {
    if (typeof document === 'undefined') return cached;
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      cached = { ok: true, software: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer), small: /intel|\buhd\b|\biris\b|mali|adreno|powervr|videocore|vega \d|radeon\(tm\) graphics/i.test(renderer) && !/\barc\b/i.test(renderer) };
      gl.getExtension('WEBGL_lose_context')?.loseContext(); // give the probe context back straight away
    }
  } catch { /* no WebGL */ }
  // for CSS: without graphics hardware every animated or blurred layer is composited in software (see space.css)
  if (typeof document !== 'undefined') document.documentElement.dataset.gpu = !cached.ok ? 'none' : cached.software ? 'software' : 'hardware';
  return cached;
}
export const webglAvailable = () => probe().ok;
export const softwareRenderer = () => probe().software;
/** a chip built into the processor or a phone: it can draw everything, but not everything at once */
export const smallGpu = () => probe().small;
/** for tests */
export const _resetWebglProbe = () => { cached = null; };
