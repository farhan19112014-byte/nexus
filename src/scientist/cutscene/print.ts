/** How a picture of a film is finished: as a print of a comic (ink), or with light that spills over its edges (bloom). */
import type * as T3 from 'three';
import type { View } from './director';

type Three = typeof T3; type Cam = T3.PerspectiveCamera;
export function makeInk(THREE: Three, r: T3.WebGLRenderer, scene: T3.Scene, cam: Cam, plain: boolean) {
  let rt: T3.WebGLRenderTarget | null = null; const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null }, z: { value: null }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, grain: { value: 5 } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `
    varying vec2 q; const vec3 K = vec3(.299, .587, .114); uniform sampler2D map, z; uniform vec2 px, nf; uniform float grain;
    float dist(vec2 p){ float d = texture2D(z, p).x; return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
    float lum(vec2 p){ vec3 c = texture2D(map, p).rgb; c = c / (c + .8); return dot(c, K); }
    void main(){
      vec3 c = texture2D(map, q).rgb; c = 1.65 * c / (c + .62); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); float l = dot(c, K); c = mix(vec3(l), c, 1.28);
      float s = floor(l * 5. + .35) / 5.; c *= mix(1., (s + .1) / (l + .1), .85);
      vec2 g = gl_FragCoord.xy / grain; g = mat2(.707, -.707, .707, .707) * g; float r = length(fract(g) - .5); float shade = smoothstep(.5, .12, l); c *= 1. - .5 * step(r, .46 * shade);
      float d0 = dist(q); float e = 0., f = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec2 o = vec2(cos(a), sin(a)) * px; e = max(e, dist(q + o * 1.7) - d0); f += abs(lum(q + o) - lum(q - o)); }
      float line = max(smoothstep(.035, .11, e / d0), smoothstep(.55, 1.05, f)); c = mix(c, vec3(.035, .03, .07), line); gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    }` })); quad.frustumCulled = false; const flat = new THREE.Scene(), eye = new THREE.Camera(); flat.add(quad); const qu = (quad.material as T3.ShaderMaterial).uniforms; quad.material.toneMapped = false;
  return {
    draw(v: View) { if (!rt || rt.width !== v.w || rt.height !== v.h) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(v.w, v.h, { type: THREE.HalfFloatType, samples: plain ? 0 : 4 }); rt.depthTexture = new THREE.DepthTexture(v.w, v.h); } r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); qu.map.value = rt.texture; qu.z.value = rt.depthTexture; qu.px.value.set(1 / v.w, 1 / v.h).multiplyScalar(Math.max(1, v.h / 420)); qu.nf.value.set(cam.near, cam.far); qu.grain.value = Math.max(4, v.h / 95); r.setViewport(0, 0, v.w, v.h); r.render(flat, eye); },
    dispose() { quad.geometry.dispose(); quad.material.dispose(); rt?.dispose(); },
  };
}
/** `without` = something that must not shine */
export function makeBloom(THREE: Three, r: T3.WebGLRenderer, scene: T3.Scene, cam: Cam, without: T3.Object3D | null = null, /** how bright light must be to spill, and how much of it */ from = 1.3, much = 0.42) {
  const eye = new THREE.Camera();
  const small = { w: 0, h: 0 }; const pass = (frag: string, u: Record<string, T3.IUniform>, add = false) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: add, blending: add ? THREE.AdditiveBlending : THREE.NoBlending, uniforms: u, toneMapped: false, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 q; ${frag}` })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return { s, u, m }; };
  const blur = pass('uniform sampler2D map; uniform vec2 d; uniform float cut; vec3 g(vec2 p){ vec3 c = min(texture2D(map, p).rgb, vec3(6.)); return cut > 0. ? c * smoothstep(cut, cut + .9, max(c.r, max(c.g, c.b))) : c; } void main(){ vec3 c = g(q) * .2; for (int i = 1; i < 6; i++) { float f = float(i), w = .16 * exp(-f * f * .09); c += (g(q + d * f) + g(q - d * f)) * w; } gl_FragColor = vec4(c, 1.); }', { map: { value: null }, d: { value: new THREE.Vector2() }, cut: { value: 0 } }), spill = pass(`uniform sampler2D map; void main(){ vec3 c = texture2D(map, q).rgb; gl_FragColor = vec4(pow(c / (1. + c), vec3(.8)) * ${much.toFixed(3)}, 1.); }`, { map: { value: null } }, true); let gl: T3.WebGLRenderTarget[] = [];
  const draw = (v: View) => { const w = Math.max(2, v.w >> 2), h = Math.max(2, v.h >> 2); if (small.w !== w || small.h !== h) { gl.forEach((x) => x.dispose()); small.w = w; small.h = h; gl = [0, 1].map((i) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: !i })); } r.shadowMap.autoUpdate = false; const desk = without?.visible; if (without) without.visible = false; r.setRenderTarget(gl[0]); r.render(scene, cam); if (without) without.visible = !!desk; blur.u.map.value = gl[0].texture; blur.u.d.value.set(1.3 / w, 0); blur.u.cut.value = from; r.setRenderTarget(gl[1]); r.render(blur.s, eye); blur.u.cut.value = 0; for (const [a, b, x, y] of [[1, 0, 0, 1.3], [0, 1, 2.6, 0], [1, 0, 0, 2.6]]) { blur.u.map.value = gl[a].texture; blur.u.d.value.set(x / w, y / h); r.setRenderTarget(gl[b]); r.render(blur.s, eye); } r.setRenderTarget(null); r.autoClear = false; r.setViewport(0, 0, v.w, v.h); spill.u.map.value = gl[0].texture; r.render(spill.s, eye); r.autoClear = true; r.shadowMap.autoUpdate = true; };
  return { draw, dispose() { gl.forEach((x) => x.dispose()); for (const x of [blur, spill]) { x.m.geometry.dispose(); x.m.material.dispose(); } } };
}
