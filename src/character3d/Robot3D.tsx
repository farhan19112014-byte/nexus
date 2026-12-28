/**
 * NEXUS in 3D: renders public/models/nexus.glb with three.js and drives it with the SAME animation channels as the
 * 2D robot, through the same RigHandle — so expressions, gestures, gaze, lip movement and states work unchanged.
 * three.js is loaded only when this view is used. If WebGL or the model is unavailable, `onFail` is called and the
 * caller shows the 2D robot instead (never a blank stage).
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { Channel } from '../../shared/channels';
import type { Indicator, RigHandle, RobotProps } from '../character/Robot';
import { COLORS } from '../character/tokens';
import { useResolvedTheme } from '../themeHook';
import { withBase } from '../webDemo';
import { applyChannels, RIG_NODES, type Glow, type Rig, type Rest } from './rig3d';
import { robotColour } from '../theme/robotSkin';
import { skin3d, timeOfDay } from './skins3d';
import { applyBody, applyThumb, type ThumbNode, type ThumbRest } from './body/apply';
import { attention } from './attention';
import type { BodyOutput } from './body/controller';
import { usePalette } from '../theme/usePalette';
import { applyMotion, gesturingFrom, Motion3D, type MotionState } from './motion3d';
import { framing, staging } from './staging';
import { softwareRenderer, webglAvailable } from './webgl';

type Three = typeof import('three');
interface Ctx {
  THREE: Three; renderer: import('three').WebGLRenderer; scene: import('three').Scene; camera: import('three').PerspectiveCamera;
  rig: Rig; rest: Rest; mats: Record<string, import('three').MeshStandardMaterial>; base: Record<string, number>;
  env: import('three').Object3D[]; dirty: boolean; raf: number; ro: ResizeObserver | null; dispose: () => void; lastT: number; dist: number; yaw: number; orbitRaf: number; place?: () => void;
  thumbs: Partial<Record<'L' | 'R', { node: ThumbNode; rest: ThumbRest }>>; frame: number;
}

export interface Robot3DProps extends RobotProps { onFail?: (reason: string) => void; onReady?: () => void; /** the robot page: he stands where the page has room (staging.ts) */ staged?: boolean; /** in a room: lamps light him, not the sky */ indoors?: boolean; /** the winter look: hat, scarf, snow on the ground */ winter?: boolean; /** Snowman NEXUS (light mode only) */ snowman?: boolean; /** Obsidian NEXUS: black shell, violet eyes and lights (dark mode only) */ obsidian?: boolean; /** viewing angle around the robot, radians (0 = front) */ orbit?: number }

/**
 * The model file is downloaded ONCE per page (shared by every 3D robot on it), with real byte progress for the loading
 * indicator. A failed download is not cached, so "Retry" really retries.
 */
let modelBytes: Promise<ArrayBuffer> | null = null;
const progressListeners = new Set<(f: number | null) => void>();
export function loadModelBytes(): Promise<ArrayBuffer> {
  modelBytes ??= (async () => {
    const r = await fetch(MODEL_URL());
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const total = Number(r.headers.get('content-length')) || 0;
    if (!r.body || !total) { progressListeners.forEach((f) => f(null)); return r.arrayBuffer(); }   // size unknown: indeterminate
    const reader = r.body.getReader(); const parts: Uint8Array[] = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; const f = Math.min(1, got / total); progressListeners.forEach((l) => l(f)); }
    const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out.buffer;
  })().catch((e) => { modelBytes = null; throw e; });
  return modelBytes;
}

// VITE_MODEL_PATH lets a static host that refuses .glb serve the same bytes under another name (used by the hosted preview build)
export const MODEL_URL = () => withBase(import.meta.env.VITE_MODEL_PATH || '/models/nexus.glb');
const sameChannels = (a: Record<string, number>, b: Record<string, number>) => { for (const k in b) if (Math.abs((a[k] ?? 0) - b[k]) > 1e-4) return false; return true; };

export const Robot3D = forwardRef<RigHandle, Robot3DProps>(function Robot3D(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const ctx = useRef<Ctx | null>(null);
  const pending = useRef<{ v: Record<Channel, number> | null; ind: Indicator }>({ v: null, ind: 'idle' });
  // the 3D robot's own body language (src/character3d/motion3d.ts) — one per renderer, created once
  const motion = useRef(new Motion3D());
  // full-body layers for the current frame (from the shared BodyController in the character runtime)
  const body = useRef<{ out: BodyOutput | null; was: boolean }>({ out: null, was: false });
  const scratch = useRef<Record<string, number>>({});
  const theme = useResolvedTheme();
  const skin = props.skin ?? theme;
  const pal = usePalette(); const palKey = pal ? `${pal.a}${pal.b}` : '';
  const skinRef = useRef(skin); skinRef.current = skin;
  const palRef = useRef(pal); palRef.current = pal;
  const env = props.environment ?? 'lab';
  const effects = props.effects ?? true;
  const { onFail, onReady, staged } = props; const ring = useRef({ x: 0, k: 1 }); const winterLook = useRef<import('../winter/winter3d').WinterLook | null>(null);
  const orbitRef = useRef(props.orbit ?? 0); orbitRef.current = props.orbit ?? 0;

  const request = () => { const c = ctx.current; if (!c || c.raf) return; c.raf = requestAnimationFrame(() => { c.raf = 0; if (!staging.covered()) c.renderer.render(c.scene, c.camera); }); };
  const glowTo = (g: Glow) => {
    const c = ctx.current; if (!c) return;
    const boost = skin3d(skinRef.current, palRef.current).glow;
    const set = (name: string, k: number) => { const m = c.mats[name]; if (m) m.emissiveIntensity = (c.base[name] ?? 1) * k * (boost[name] ?? 1); };
    for (const n of ['NX_Eye', 'NX_Pupil', 'NX_Mouth', 'NX_Brow', 'NX_Spark']) set(n, g.face);
    set('NX_Core', g.chest); set('NX_Antenna', g.antenna);
    const ch = c.mats.NX_Cheek; if (ch) ch.opacity = g.cheeks;
  };
  /** "happy" eyes: a screen-coloured lid rises over the lower part of each eye, clipped to the eye so it never spills */
  const clipLids = () => {
    const c = ctx.current; if (!c) return;
    for (const s of ['L', 'R'] as const) {
      const eye = c.rig[`Eye_${s}`] as unknown as import('three').Object3D; const lid = c.rig[`EyeLid_${s}`] as unknown as import('three').Mesh;
      if (!lid.visible) continue;
      eye.updateWorldMatrix(true, false);
      const planes = (lid.material as import('three').Material).clippingPlanes ?? [];
      const up = new c.THREE.Vector3(0, 1, 0).transformDirection(eye.matrixWorld), side = new c.THREE.Vector3(1, 0, 0).transformDirection(eye.matrixWorld);
      const [ex, ey] = (lid.userData.edge as [number, number] | undefined) ?? [0.165, 0.215];   // the snowman's lids cover the whole eye
      const at = (x: number, y: number) => new c.THREE.Vector3(x, y, 0).applyMatrix4(eye.matrixWorld);
      planes[0]?.setFromNormalAndCoplanarPoint(up, at(0, -ey));                    // nothing below the eye
      planes[1]?.setFromNormalAndCoplanarPoint(side, at(-ex, 0));                  // nor left of it
      planes[2]?.setFromNormalAndCoplanarPoint(side.clone().negate(), at(ex, 0));  // nor right of it
    }
  };
  const indicate = (i: Indicator) => {
    const c = ctx.current; if (!c) return;
    const k = skin3d(skin, pal);
    const col: Record<Indicator, string> = { idle: k.indicator, listening: COLORS.success, processing: COLORS.warning, responding: k.indicator, speaking: k.core, acting: k.brow, success: COLORS.success, error: COLORS.danger, offline: '#9fb3cc' };
    c.mats.NX_Forehead?.color.set(col[i]); c.mats.NX_Forehead?.emissive.set(col[i]);
    const core = i === 'idle' || i === 'responding' ? k.core : col[i];
    c.mats.NX_Core?.color.set(core); c.mats.NX_Core?.emissive.set(core);
    host.current?.setAttribute('data-core', i);
    request();
  };

  useImperativeHandle(ref, () => ({
    svg: () => null,
    setSeat() { /* the 3D robot has no stool yet; sitting poses still bend the legs */ },
    setIndicator(i) { pending.current.ind = i; indicate(i); },
    setMotion(state: MotionState, reduced: boolean) { motion.current.amplitude = reduced ? 0 : 1; motion.current.setState(state); host.current?.setAttribute('data-motion', state); },
    attentionTargets() {
      // real positions: the camera is the user; a page target (IVES panel, HOLOBUILD part) is the point where the
      // camera ray through it meets a plane just in front of the robot, facing the camera
      const c = ctx.current; const el = host.current; if (!c || !el) return null;
      const T = c.THREE; const cam = c.camera; const r = el.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return null;
      const n = new T.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw)); const p0 = n.clone().multiplyScalar(0.7);
      const out: Partial<Record<'user' | 'visual' | 'holo', [number, number, number]>> = { user: [cam.position.x, 2.3, cam.position.z] };
      for (const id of attention.ids()) {
        const pt = attention.get(id)?.point(); if (!pt) continue;
        const ndc = new T.Vector3(((pt.x - r.left) / r.width) * 2 - 1, -(((pt.y - r.top) / r.height) * 2 - 1), 0.5).unproject(cam);
        const dir = ndc.sub(cam.position).normalize(); const den = dir.dot(n); if (Math.abs(den) < 1e-4) continue;
        const k = p0.clone().sub(cam.position).dot(n) / den; if (k <= 0) continue;
        const w = cam.position.clone().add(dir.multiplyScalar(k));
        // keep it within the room: a target far off to the side is still "over there", not kilometres away
        out[id] = [Math.max(-4, Math.min(4, w.x)), Math.max(0.3, Math.min(4.5, w.y)), Math.max(-4, Math.min(4, w.z))];
      }
      return out;
    },
    busy: () => motion.current.busy() || !!body.current.out?.active,
    setBody(o) { body.current.out = o; },
    apply(v) {
      const prev = pending.current.v; pending.current.v = { ...v };
      const c = ctx.current; if (!c) return;
      const now = performance.now(); const dt = c.lastT ? (now - c.lastT) / 1000 : 0; c.lastT = now;
      const M = motion.current;
      const B = body.current; const bodyOn = !!B.out?.active;
      if (prev && !c.dirty && !M.busy() && !bodyOn && !B.was && sameChannels(prev, v) && M.active() === null && dt < 0.5) { M.update(dt, false); return; } // nothing moved: no GPU work
      c.dirty = false;
      const P = B.out?.presence ?? null; M.sequences = !P;          // the presence layer owns idle life and gestures when attached
      const m = M.update(dt, gesturingFrom(v));
      const s = Object.assign(scratch.current, v); s['pupil.x'] = v['pupil.x'] + m.gazeX; s['pupil.y'] = v['pupil.y'] + m.gazeY;
      if (P) {
        // eyes lead the head toward the attention target; brows lift on questions, emphasis and reactions
        const k = P.gaze.own; s['pupil.x'] += (P.gaze.x - s['pupil.x']) * k; s['pupil.y'] += (P.gaze.y - s['pupil.y']) * k;
        s['browL.y'] += P.brow; s['browR.y'] += P.brow;
        // a real walk replaces the 2D walk's slide and leg lifts (the feet step instead)
        if (P.suppressWalkChannels) { s['body.x'] = 0; s['body.y'] = 0; s['body.facing'] = 0; s['legL.lift'] = 0; s['legR.lift'] = 0; s['armL.raise'] = 8; s['armR.raise'] = 8; }
      }
      glowTo(applyChannels(c.rig, c.rest, s as Record<Channel, number>)); applyMotion(c.rig as unknown as Parameters<typeof applyMotion>[0], m);
      applyBody(c.rig, c.rest, B.out); B.was = bodyOn;
      for (const side of ['L', 'R'] as const) { const th = c.thumbs[side]; if (th) applyThumb(th.node, th.rest, side, P ? P.thumb[side] : 0.5); }
      if (P && host.current && ++c.frame % 6 === 0) {
        const fl = P.feet.L, fr = P.feet.R;
        host.current.dataset.presence = JSON.stringify({ gesture: P.info.gesture, attention: P.info.attention, reaction: P.info.reaction, walking: P.info.walking, steps: P.info.steps, root: P.root.pos.map((x) => +x.toFixed(3)), yaw: +P.root.yaw.toFixed(3), feet: [+fl.x.toFixed(3), +fl.z.toFixed(3), +fr.x.toFixed(3), +fr.z.toFixed(3)], lift: +Math.max(fl.lift, fr.lift).toFixed(3), armW: +Math.max(P.arms.L.w, P.arms.R.w).toFixed(2), breath: +P.info.breath.toFixed(2), gaze: [+P.gaze.x.toFixed(2), +P.gaze.y.toFixed(2)] });
      }
      if (P && staged) {
        // his shadow goes with him; the ring of light fades out where he left and comes up where he stops
        const rx = P.root.pos[0], rz = P.root.pos[2]; c.env[0].position.x = rx; c.env[0].position.z = rz;
        const g = ring.current; const away = Math.abs(rx - g.x) > 0.5; g.k += ((away ? 0 : 1) - g.k) * Math.min(1, dt * 5);
        if (away && g.k < 0.04 && !P.info.walking) g.x = rx;
        for (const o of c.env.slice(1)) { const m = (o as import('three').Mesh).material as import('three').Material; o.userData.full ??= m.opacity; o.position.x = g.x; m.opacity = (o.userData.full as number) * g.k; }
      }
      winterLook.current?.step(dt, P ? { root: P.root.pos, yaw: P.root.yaw, roll: P.info.roll, steps: P.info.steps, feet: P.feet } : null);
      clipLids(); request();
      // live measurements of the real scene for tests and the motion lab: palm distance, root rotation, lowest sole
      if (bodyOn && host.current && (B.out!.layers.length || c.frame % 6 === 0)) {
        const T = c.THREE; const w = (n: string) => (c.rig[n as keyof typeof c.rig] as unknown as import('three').Object3D).getWorldPosition(new T.Vector3());
        const hl = w('Hand_L'), hr = w('Hand_R'); const fl = w('Foot_L'), fr = w('Foot_R');
        const palm = (h: import('three').Vector3, n: string) => h.add(new T.Vector3(0, -0.03, 0).applyQuaternion((c.rig[n as keyof typeof c.rig] as unknown as import('three').Object3D).getWorldQuaternion(new T.Quaternion())));
        const e = c.rig.Body_Root.rotation;
        host.current.dataset.bodyMetrics = JSON.stringify({ action: B.out!.action, state: B.out!.state, palms: +palm(hl, 'Hand_L').distanceTo(palm(hr, 'Hand_R')).toFixed(3), up: +new T.Vector3(0, 1, 0).applyQuaternion((c.rig.Body_Root as unknown as import('three').Object3D).getWorldQuaternion(new T.Quaternion())).y.toFixed(2), pitch: +((e.x * 180) / Math.PI).toFixed(1), yaw: +((e.y * 180) / Math.PI).toFixed(1), foot: +Math.min(fl.y, fr.y).toFixed(3) });
      } else if (host.current?.dataset.bodyMetrics) delete host.current.dataset.bodyMetrics;
      const pose = `${c.rig.Arm_R.rotation.z.toFixed(3)} ${c.rig.Head.rotation.z.toFixed(3)} ${c.rig.Body.rotation.y.toFixed(3)}`;
      if (host.current && host.current.dataset.pose !== pose) host.current.dataset.pose = pose;   // for tests / debugging
    },
  }), [skin, palKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // create the renderer and load the model once
  useEffect(() => {
    let dead = false;
    (async () => {
      const el = host.current; if (!el) return;
      // the cached probe (webgl.ts) gives its test context back; creating a new one on every mount would use up the
      // browser's limited number of WebGL contexts and get the live robot's context taken away
      if (!webglAvailable()) { onFail?.('WebGL is not available in this browser'); return; }
      const [THREE, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/environments/RoomEnvironment.js')]);
      if (dead) return;
      let gltf;
      const onProg = (f: number | null) => { if (!dead) el.dataset.progress = f === null ? '' : `${Math.round(f * 100)}%`; };
      progressListeners.add(onProg);
      try { const buf = await loadModelBytes(); gltf = await new GLTFLoader().parseAsync(buf.slice(0), withBase('/models/')); }
      catch (e) { onFail?.(`The 3D model could not be loaded (${(e as Error).message})`); return; }
      finally { progressListeners.delete(onProg); }
      if (dead) return;
      // without graphics hardware (software WebGL) draw fewer pixels so the page stays responsive
      const soft = softwareRenderer();
      const renderer = new THREE.WebGLRenderer({ antialias: !soft, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(soft ? Math.min(0.8, (window.devicePixelRatio || 1) * 0.65) : Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.setAttribute('role', 'presentation');
      el.append(renderer.domElement);
      const scene = new THREE.Scene();
      const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
      const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(-3, 6, 5);
      // strong neon-blue rim lights from behind on both sides: the glowing blue edges of the NEXUS look
      const rim = new THREE.DirectionalLight(0x2a9dff, 3.2); rim.position.set(4, 2.5, -4);
      const rim2 = new THREE.DirectionalLight(0x00c8ff, 2.2); rim2.position.set(-4.5, 1.5, -3);
      const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x0a1f44, 0.45);
      key.name = 'Light_Key'; rim.name = 'Light_Rim'; rim2.name = 'Light_Rim2'; hemi.name = 'Light_Sky'; scene.add(key, rim, hemi, gltf.scene); if (!soft) scene.add(rim2);   // one light fewer without graphics hardware
      const camera = new THREE.PerspectiveCamera(26, 1, 2, 60);
      // nodes, rest pivots, materials (cloned where one part must glow independently)
      const rig = {} as Rig; const rest: Rest = {}; const missing: string[] = [];
      for (const n of RIG_NODES) { const o = gltf.scene.getObjectByName(n); if (!o) missing.push(n); else { rig[n] = o as unknown as Rig[typeof n]; rest[n] = { x: o.position.x, y: o.position.y, z: o.position.z }; } }
      if (missing.length) { renderer.dispose(); renderer.domElement.remove(); onFail?.(`The 3D model is missing parts: ${missing.join(', ')}`); return; }
      // no graphics hardware: swap the clear-coated materials for plain ones (same colours) — far cheaper to draw in software
      if (soft) { const swap = new Map<import('three').Material, import('three').MeshStandardMaterial>(); gltf.scene.traverse((o) => { const m = o as import('three').Mesh; const mat = m.material as import('three').MeshPhysicalMaterial | undefined; if (!mat?.isMeshPhysicalMaterial) return; let n = swap.get(mat); if (!n) { n = new THREE.MeshStandardMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(n, mat); n.name = mat.name; swap.set(mat, n); } m.material = n; }); }
      const mats: Ctx['mats'] = {}; const base: Record<string, number> = {};
      gltf.scene.traverse((o) => { const m = (o as import('three').Mesh).material as import('three').MeshStandardMaterial | undefined; if (m?.name && !mats[m.name]) { mats[m.name] = m; base[m.name] = m.emissiveIntensity ?? 1; } });
      const own = (meshName: string, matName: string) => { const o = gltf.scene.getObjectByName(meshName) as import('three').Mesh | undefined; if (!o) return; const m = (o.material as import('three').MeshStandardMaterial).clone(); m.name = matName; o.material = m; mats[matName] = m; base[matName] = m.emissiveIntensity; };
      own('Antenna_Ball', 'NX_Antenna'); own('Forehead_LED', 'NX_Forehead');
      // the face screen: a faint reflection only (a full-strength room reflection washes the whole flat screen white when the head tilts up)
      { const sc = mats.NX_Screen as import('three').MeshPhysicalMaterial; sc.envMap = scene.environment; sc.envMapIntensity = 0.08; sc.needsUpdate = true; }
      // eyelids use the screen's own material (so they read as screen) clipped to each eye
      renderer.localClippingEnabled = true;
      for (const s of ['L', 'R'] as const) { const lid = gltf.scene.getObjectByName(`EyeLid_${s}`) as import('three').Mesh; const m = mats.NX_Screen.clone(); m.name = `NX_Lid_${s}`; m.clippingPlanes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()]; lid.material = m; mats[m.name] = m; }
      // a soft contact shadow and the stage floor
      const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; scene.add(shadow);
      // the thumbs are separate capsules on each hand (no bones): articulated about their base by applyThumb
      const thumbs: Ctx['thumbs'] = {};
      for (const sd of ['L', 'R'] as const) { const o = gltf.scene.getObjectByName(`Hand_${sd}_Thumb`); if (o) thumbs[sd] = { node: o as unknown as ThumbNode, rest: { pos: [o.position.x, o.position.y, o.position.z], rot: [o.rotation.x, o.rotation.y, o.rotation.z] } }; }
      const c: Ctx = { THREE, renderer, scene, camera, rig, rest, mats, base, env: [shadow], dirty: true, raf: 0, ro: null, dispose: () => {}, lastT: 0, dist: 11, yaw: orbitRef.current, orbitRaf: 0, thumbs, frame: 0 };
      const placeCamera = () => { const y = c.yaw, d = c.dist; camera.position.set(Math.sin(y) * d, 2.25 + d * 0.05, Math.cos(y) * d); camera.lookAt(0, 2.2, 0); };
      c.place = placeCamera;
      ctx.current = c;
      // the robot page: the canvas is the whole stage and never changes with the chat — the camera eases instead
      const cam = { visible: 0, shift: 0 }; const camV = { visible: 0, shift: 0 }; let easing = 0; let lastEase = 0;
      const show = () => {
        const w = el.clientWidth || 300, h = el.clientHeight || 360;
        c.dist = cam.visible / 2 / Math.tan((camera.fov * Math.PI) / 360); camera.aspect = w / h; placeCamera(); camera.setViewOffset(w, h, 0, cam.shift, w, h); request();
      };
      const frameTo = (ease: boolean) => {
        const w = el.clientWidth || 300, h = el.clientHeight || 360; const s = staging.get(); const to = framing(w, h, s);
        const wx = (s.x - 0.5) * to.visible * (w / h); const d = to.visible / 2 / Math.tan((camera.fov * Math.PI) / 360);
        el.dataset.stage = JSON.stringify({ x: s.x, top: s.top, free: Math.round(h - s.top - s.bottom) });   // for tests
        staging.stand({ x: wx, face: Math.atan2(-wx, d) * 0.8 });
        cancelAnimationFrame(easing);
        if (!ease || !cam.visible || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) { Object.assign(cam, to); camV.visible = camV.shift = 0; show(); return; }
        lastEase = performance.now();
        const step = (t: number) => {
          // a critically damped spring: it starts and ends gently, also when the goal changes on the way
          const d = Math.min(0.1, Math.max(0, (t - lastEase) / 1000)), w = 3.6; lastEase = t;
          for (const k of ['visible', 'shift'] as const) { const x = cam[k] - to[k], q = (camV[k] + w * x) * d, e = Math.exp(-w * d); camV[k] = (camV[k] - w * q) * e; cam[k] = to[k] + (x + q) * e; }
          const done = Math.abs(camV.visible) < 0.01 && Math.abs(to.visible - cam.visible) < 0.004 && Math.abs(to.shift - cam.shift) < 0.4; if (done) Object.assign(cam, to);
          show(); if (!done) easing = requestAnimationFrame(step);
        };
        easing = requestAnimationFrame(step);
      };
      const offStage = staged ? staging.onChange(() => frameTo(true)) : () => {};
      const fit = () => {
        const w = el.clientWidth || 300, h = el.clientHeight || 360;
        renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
        camera.aspect = w / h;
        // keep the whole robot (antenna to boots, arms raised) in view at any aspect ratio
        // antenna to boots (~4.4) with room for a raised arm
        if (staged) { frameTo(false); return; }
        const tall = 4.9, wide = 3.5; const fov = (camera.fov * Math.PI) / 180;
        const dist = Math.max(tall / 2 / Math.tan(fov / 2), wide / 2 / (Math.tan(fov / 2) * camera.aspect)) * 1.05;
        c.dist = dist; placeCamera(); camera.updateProjectionMatrix();
        request();
      };
      c.ro = new ResizeObserver(fit); c.ro.observe(el); fit();
      // the graphics driver can drop the context (GPU reset, too many contexts): show the 2D robot with "Retry 3D"
      // instead of a frozen, empty stage
      const onLost = (e: Event) => { e.preventDefault(); if (!dead) onFail?.('The 3D view failed to start again after the graphics context was lost'); };
      renderer.domElement.addEventListener('webglcontextlost', onLost);
      c.dispose = () => {
        offStage(); cancelAnimationFrame(easing); c.ro?.disconnect(); cancelAnimationFrame(c.raf); cancelAnimationFrame(c.orbitRaf);
        renderer.domElement.removeEventListener('webglcontextlost', onLost);
        const seen = new Set<unknown>();
        scene.traverse((o) => {
          const m = o as import('three').Mesh; m.geometry?.dispose();
          for (const mat of ([] as (import('three').Material | undefined)[]).concat(m.material as never)) {
            if (!mat || seen.has(mat)) continue; seen.add(mat);
            for (const v of Object.values(mat)) if ((v as import('three').Texture | null)?.isTexture) (v as import('three').Texture).dispose();
            mat.dispose();
          }
        });
        scene.environment?.dispose();
        renderer.dispose(); renderer.forceContextLoss();   // give the WebGL context back now, not whenever garbage collection runs
        renderer.domElement.remove();
      };
      el.dataset.ready = '1'; delete el.dataset.progress;
      if (import.meta.env.DEV) (el as unknown as { __nx?: Ctx }).__nx = c;   // dev-only handle for debugging
      if (pending.current.v) glowTo(applyChannels(rig, rest, pending.current.v));
      onReady?.();
      request();
    })().catch((e) => { if (!dead) onFail?.(`The 3D view failed to start (${(e as Error).message})`); });
    return () => { dead = true; ctx.current?.dispose(); ctx.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // viewing angle: eases to the requested yaw (instantly under reduced motion)
  useEffect(() => {
    const target = props.orbit ?? 0;
    const id = setInterval(() => {
      const c = ctx.current; if (!c?.place) return; clearInterval(id);
      cancelAnimationFrame(c.orbitRaf);
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const step = () => { const d = target - c.yaw; c.yaw = reduce || Math.abs(d) < 0.002 ? target : c.yaw + d * 0.16; c.place!(); request(); if (c.yaw !== target) c.orbitRaf = requestAnimationFrame(step); };
      step();
    }, 30);
    return () => clearInterval(id);
  }, [props.orbit]);  

  const obsidian = !!props.obsidian;
  /** at night the snow takes the hue of the Colour Studio theme, like the sky above it */
  const snowTone = () => { const m = (ctx.current?.scene.getObjectByName('Winter_Ground') as import('three').Mesh | undefined)?.material as import('three').MeshStandardMaterial | undefined; if (m && skinRef.current === 'dark') m.color.set(robotColour('#182c4c', palRef.current)); };
  // colours for the theme (classic dark NEXUS / white and light-blue NEXUS)
  useEffect(() => {
    const id = setInterval(() => {
      const c = ctx.current; if (!c) return; clearInterval(id);
      const k = skin3d(skin, pal, obsidian);
      for (const [name, col] of Object.entries(k.materials)) { const m = c.mats[name]; if (!m) continue; m.color.set(col.color); if (col.emissive) m.emissive.set(col.emissive); }
      for (const s of ['L', 'R']) c.mats[`NX_Lid_${s}`]?.color.set(k.materials.NX_Screen.color);
      c.renderer.toneMappingExposure = k.exposure; snowTone();
      for (const [name, l] of Object.entries(timeOfDay(skin, obsidian, !!props.indoors, pal))) { const o = c.scene.getObjectByName(name) as import('three').HemisphereLight | undefined; if (!o) continue; o.color.set(l.color); o.intensity = l.power; if (l.ground) o.groundColor.set(l.ground); }
      // the face and light strips are screens — keep their colour instead of letting tone mapping wash it out
      for (const n of ['NX_Eye', 'NX_Pupil', 'NX_Mouth', 'NX_Brow', 'NX_Trim', 'NX_Core', 'NX_LED_Blue', 'NX_Spark', 'NX_Forehead', 'NX_Cheek']) { const m = c.mats[n]; if (!m) continue; m.roughness = 1; if (m.toneMapped) { m.toneMapped = false; m.needsUpdate = true; } }   // matte: no white glare on the LEDs
      c.dirty = true; if (pending.current.v) { glowTo(applyChannels(c.rig, c.rest, pending.current.v)); clipLids(); }
      indicate(pending.current.ind);
    }, 30);
    return () => clearInterval(id);
  }, [skin, palKey, obsidian, props.indoors]); // eslint-disable-line react-hooks/exhaustive-deps

  // stage environment: floor ring for "lab", grid for "grid", nothing for "transparent"
  useEffect(() => {
    const id = setInterval(() => {
      const c = ctx.current; if (!c) return; clearInterval(id);
      const { THREE } = c;
      for (const o of c.env.slice(1)) { c.scene.remove(o); const m = o as import('three').Mesh; m.geometry?.dispose(); (m.material as import('three').Material | undefined)?.dispose(); }
      c.env = c.env.slice(0, 1);
      const k = skin3d(skin, pal);
      if (env === 'lab' && effects) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.1, 64), new THREE.MeshBasicMaterial({ color: k.floor, transparent: true, opacity: 0.35 }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; c.scene.add(ring); c.env.push(ring);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), new THREE.MeshBasicMaterial({ color: k.floor, transparent: true, opacity: 0.1 }));
        disc.rotation.x = -Math.PI / 2; disc.position.y = 0.001; c.scene.add(disc); c.env.push(disc);
      } else if (env === 'grid') {
        const grid = new THREE.GridHelper(8, 32, k.floor, k.floor); (grid.material as import('three').Material).opacity = 0.18; (grid.material as import('three').Material).transparent = true; c.scene.add(grid); c.env.push(grid);
      }
      request();
    }, 30);
    return () => clearInterval(id);
  }, [env, effects, skin, palKey]); // eslint-disable-line react-hooks/exhaustive-deps  

  // clothing for the active mode (its own small chunk per outfit): added to the model's nodes, never replacing them
  const outfitId = props.outfit?.id ?? 'default'; const outfitAcc = props.outfit?.accessories ?? true; const outfitReduced = props.outfit?.reduced ?? false;
  const onOutfit = useRef(props.onOutfit); onOutfit.current = props.onOutfit;
  useEffect(() => {
    let off = false;
    const id = setInterval(() => {
      const c = ctx.current; if (!c) return; clearInterval(id);
      // the original NEXUS needs no outfit code at all
      if (outfitId === 'default' && (host.current?.dataset.outfit ?? 'default') === 'default') { if (host.current) host.current.dataset.outfit = 'default'; onOutfit.current?.('default'); return; }
      import('./outfits/manager')
        .then(({ wearOutfit }) => wearOutfit({ THREE: c.THREE, scene: c.scene, render: () => { c.renderer.render(c.scene, c.camera); } }, outfitId, outfitAcc, outfitReduced))
        .then((worn) => { if (off) return; if (host.current) host.current.dataset.outfit = worn; onOutfit.current?.(worn); })
        .catch((e) => { if (!off) onOutfit.current?.((host.current?.dataset.outfit as typeof outfitId | undefined) ?? 'default', `The outfit could not be loaded (${(e as Error).message})`); });
    }, 30);
    return () => { off = true; clearInterval(id); };
  }, [outfitId, outfitAcc, outfitReduced]);

  // winter: put on when it is asked for (its own small chunk), taken off without a trace
  const snowman = !!props.snowman, winter = snowman || !!props.winter;   /* the snowman brings his own hat, scarf and snow */ const plain = outfitId === 'default';
  useEffect(() => {
    if (!winter) return; let off = false; const el = host.current;
    const id = setInterval(() => {
      const c = ctx.current; if (!c) return; clearInterval(id);
      void import('../winter/winter3d').then(({ dressForWinter }) => {
        if (off || ctx.current !== c) return;
        winterLook.current = dressForWinter(c.THREE, c.scene, (n) => c.scene.getObjectByName(n), skin === 'light', snowman); snowTone(); winterLook.current.scarf(plain);
        if (el) { el.dataset.winter = '1'; if (snowman) el.dataset.snowman = '1'; }
        if (pending.current.v) { applyChannels(c.rig, c.rest, pending.current.v); clipLids(); } winterLook.current.step(0, null); request();
      }).catch(() => undefined);   // no hat then; nothing else depends on it
    }, 30);
    return () => { off = true; clearInterval(id); winterLook.current?.dispose(); winterLook.current = null; if (el) { delete el.dataset.winter; delete el.dataset.snowman; } request(); };
  }, [winter, skin, snowman]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { winterLook.current?.scarf(plain); request(); }, [plain]);

  return <div ref={host} className={`robot3d ${props.className ?? ''}`} role="img" data-skin={skin} aria-label={props.title ?? (skin === 'light' ? 'NEXUS in 3D, a small white and light-blue robot' : 'NEXUS in 3D, a small blue and black robot')} />;
});
