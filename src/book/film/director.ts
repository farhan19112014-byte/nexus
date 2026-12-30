/** Directs the film of NEXUS going into the textbook: for every cut the light, the camera, the book, the paper and himself, all as a
 * function of time, so that any moment can be drawn on its own. */
import type * as T3 from 'three';
import { between, FACES, type Key, type Pose } from '../../scientist/cutscene/actor';
import type { ChannelValues } from '../../../shared/channels';
import type { Palette } from '../../theme/palette';
import { PAPER, SHEET } from '../worlds';
import type { World } from '../trip';
import { build as clothes } from '../../character3d/outfits/education';
import { makePerformer } from './performer';
import { CUT, POP, RISE, type CutId } from './script';

type P3 = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)); const ease = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); }; const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a)); const mix = (a: number, b: number, k: number) => a + (b - a) * k; const mix3 = (a: P3, b: P3, k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** over the goal and back to it */
const spring = (t: number, f = 11, d = 5) => (t <= 0 ? 0 : 1 - Math.exp(-t * d) * Math.cos(t * f)); const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export interface View { w: number; h: number }
export interface Stage { frame: (id: CutId, s: number, u: number, v: View) => void; draw: (v: View) => void; warm: () => Promise<void>; ease: (level: number) => void; dispose: () => void }
export interface Cast { THREE: typeof T3; model: T3.Group; room: (r: T3.WebGLRenderer) => T3.Texture; canvas: HTMLCanvasElement; skin: 'dark' | 'light'; palette: Palette | null; plain: boolean; world: World; title: string; sheets: (HTMLImageElement | null)[] }

/** the book: a door 6 wide and 7.6 high, its spine on the left */
const BW = 6, BH = 7.6, BD = 0.9; const FLAT = 0.035; const UP: Pose = { head: [-8, 0, 0], aL: { sh: [0, 0, 128], el: [0, 0, 20] }, aR: { sh: [0, 0, -128], el: [0, 0, -20] } };
export function makeStage({ THREE, model, room, canvas, skin, palette, plain, world, title, sheets }: Cast): Stage {
  const r = new THREE.WebGLRenderer({ canvas, antialias: !plain, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.localClippingEnabled = true; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 260); const env = room(r); scene.environment = env; const paper = PAPER[world];
  const draw2d = (w: number, h: number, f: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const std = (color: number | string, more: T3.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...more }); const mesh = (g: T3.BufferGeometry, m: T3.Material, p: P3, to: T3.Object3D, shade = true) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.castShadow = shade; o.receiveShadow = true; to.add(o); return o; };
  const sky = new THREE.HemisphereLight(0xffffff, 0x8a7060, 0.6), key = new THREE.DirectionalLight(0xffffff, 2), rim = new THREE.DirectionalLight(0xffffff, 1), lamp = new THREE.PointLight(0xffe2a0, 0, 40, 1.3); scene.add(sky, key, key.target, rim, lamp); key.castShadow = true; key.shadow.mapSize.setScalar(plain ? 512 : 1536); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; { const c = key.shadow.camera; c.left = c.bottom = -13; c.right = c.top = 13; c.near = 1; c.far = 60; c.updateProjectionMatrix(); }

  // ---- his classroom
  const hall = new THREE.Group(); scene.add(hall);
  { const wood = draw2d(1024, 1024, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${27 + rnd(i) * 5} 48% ${46 + rnd(i + 3) * 9}%)`; g.fillRect(i * 128, 0, 126, 1024); g.fillStyle = 'rgb(70 36 14 / .5)'; g.fillRect(i * 128 + 126, 0, 2, 1024); g.fillRect(i * 128, rnd(i + 8) * 900, 126, 3); for (let k = 0; k < 16; k++) { g.fillStyle = `rgb(80 42 16 / ${0.05 + rnd(k + i * 9) * 0.09})`; g.fillRect(i * 128 + rnd(k * 3 + i) * 120, 0, 1 + rnd(k) * 4, 1024); } } }); wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(4, 3);
    const f = mesh(new THREE.PlaneGeometry(60, 40), std(0xffffff, { map: wood, roughness: 0.6 }), [0, 0, 6], hall, false); f.rotation.x = -Math.PI / 2; mesh(new THREE.PlaneGeometry(60, 24), std(0xf3dfb8), [0, 12, -8], hall, false); mesh(new THREE.BoxGeometry(60, 0.7, 0.2), std(0xa8672f), [0, 0.35, -7.9], hall);
    const chalk = draw2d(1024, 512, (g) => { g.fillStyle = '#1d5b47'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = g.fillStyle = 'rgb(243 246 234 / .75)'; g.lineWidth = 5; g.font = '700 70px Kalam, "NX Board", cursive'; g.fillText('a² + b² = c²', 80, 120); g.beginPath(); g.moveTo(120, 400); g.lineTo(380, 400); g.lineTo(120, 200); g.closePath(); g.stroke(); g.beginPath(); g.arc(800, 280, 110, 0, 7); g.moveTo(800, 280); g.lineTo(910, 280); g.stroke(); g.fillText('E = mc²', 640, 100); }); mesh(new THREE.BoxGeometry(17, 7.6, 0.3), std(0xa8672f), [-9.5, 7.6, -7.8], hall); mesh(new THREE.PlaneGeometry(16.2, 6.8), std(0xffffff, { map: chalk }), [-9.5, 7.6, -7.62], hall, false);
    const shelf = [0xe0594b, 0x3c8fc4, 0xffc24a, 0x46b48c, 0x8a5cc2]; for (let k = 0; k < 3; k++) { mesh(new THREE.BoxGeometry(10, 0.25, 1.6), std(0xa8672f), [11, 3 + k * 3, -7], hall); for (let i = 0; i < 15; i++) { const h = 1.6 + rnd(i + k * 20) * 0.7; const b = mesh(new THREE.BoxGeometry(0.48, h, 1.1), std(shelf[Math.floor(rnd(i * 3 + k) * 5)]), [6.6 + i * 0.6, 3.12 + k * 3 + h / 2, -7], hall); if (rnd(i + k * 7) > 0.85) b.rotation.z = 0.16; } }
    mesh(new THREE.SphereGeometry(1.05, 28, 20), std(0x3c8fc4), [-13.5, 1.9, -5], hall); mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.3, 24), std(0xa8672f), [-13.5, 0.4, -5], hall); mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 12), std(0xd9a441), [-13.5, 0.8, -5], hall); }

  // ---- the giant textbook, standing like a door
  const lines = (c: string, pic: boolean) => draw2d(512, 648, (g) => { g.fillStyle = c; g.fillRect(0, 0, 512, 648); g.fillStyle = 'rgb(60 50 80 / .42)'; if (pic) { g.fillStyle = paper.sky[0]; g.fillRect(56, 60, 400, 220); g.fillStyle = 'rgb(60 50 80 / .42)'; } else g.fillRect(56, 64, 250, 26); for (let y = pic ? 320 : 130; y < 600; y += 30) g.fillRect(56, y, 330 + rnd(y) * 70, 9); });
  const page1 = lines('#fffaf0', true), page2 = lines('#fdf4e2', false); const book = new THREE.Group(); scene.add(book); const cloth = std(0x7a2338, { roughness: 0.62 });
  const cover = draw2d(768, 972, (g) => { g.fillStyle = '#8a2840'; g.fillRect(0, 0, 768, 972); g.strokeStyle = '#ffd37a'; g.lineWidth = 9; g.strokeRect(38, 38, 692, 896); g.lineWidth = 3; g.strokeRect(58, 58, 652, 856); g.fillStyle = '#ffe9b8'; g.textAlign = 'center'; const words = (title || 'My textbook').split(/\s+/); let size = 122; const wrap = () => { g.font = `700 ${size}px Georgia, "Noto Serif Devanagari", serif`; const out: string[] = []; for (const w of words) { const l = out.at(-1); if (l !== undefined && g.measureText(`${l} ${w}`).width < 590) out[out.length - 1] = `${l} ${w}`; else out.push(w); } return out; }; let rows = wrap(); while (size > 40 && (rows.length > 4 || rows.length * size > 330 || rows.some((l) => g.measureText(l).width > 600))) { size -= 6; rows = wrap(); } rows.slice(0, 5).forEach((l, i) => g.fillText(l, 384, 290 + i * size * 1.12)); g.font = '700 44px Georgia, serif'; g.fillText('NEXUS TEXTBOOK', 384, 860); g.beginPath(); g.arc(384, 730, 54, 0, 7); g.lineWidth = 7; g.stroke(); g.font = '700 60px Georgia, serif'; g.fillText('N', 384, 751); });
  mesh(new THREE.BoxGeometry(BW, BH, 0.16), cloth, [0, BH / 2, -BD / 2], book); mesh(new THREE.BoxGeometry(0.2, BH, BD + 0.3), cloth, [-BW / 2, BH / 2, 0], book); mesh(new THREE.BoxGeometry(BW - 0.35, BH - 0.35, BD - 0.2), std(0xf3e8cf), [0.05, BH / 2, 0], book);
  const inside = mesh(new THREE.PlaneGeometry(BW - 0.4, BH - 0.4), new THREE.MeshBasicMaterial({ map: page1, toneMapped: false }), [0.05, BH / 2, BD / 2 - 0.09], book, false); const glow = mesh(new THREE.PlaneGeometry(BW - 0.4, BH - 0.4), new THREE.MeshBasicMaterial({ color: paper.glow, transparent: true, opacity: 0, toneMapped: false }), [0.05, BH / 2, BD / 2 - 0.07], book, false);
  const lid = new THREE.Group(); lid.position.set(-BW / 2, BH / 2, BD / 2 + 0.05); book.add(lid); { const c = mesh(new THREE.BoxGeometry(BW + 0.1, BH + 0.1, 0.16), [cloth, cloth, cloth, cloth, std(0xffffff, { map: cover, roughness: 0.6 }), std(0xe8d8b4)] as unknown as T3.Material, [BW / 2, 0, 0], lid); c.castShadow = true; }
  const bend = new THREE.PlaneGeometry(BW - 0.4, BH - 0.5, 10, 1); bend.translate((BW - 0.4) / 2, 0, 0); { const p = bend.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (BW - 0.4); p.setZ(i, Math.sin(x * Math.PI) * 0.45); } bend.computeVertexNormals(); }
  const leaves = Array.from({ length: 7 }, (_, i) => { const g = new THREE.Group(); g.position.set(-BW / 2 + 0.15, BH / 2, BD / 2 - 0.04 + i * 0.004); mesh(bend, new THREE.MeshBasicMaterial({ map: i % 2 ? page2 : page1, side: THREE.DoubleSide, toneMapped: false }), [0, 0, 0], g); book.add(g); return g; });

  // ---- letters and numbers that swirl out of it
  const inks = ['#e0594b', '#3c8fc4', '#ff9f45', '#46b48c', '#8a5cc2']; const glyphs = ['A', 'अ', '7', 'π', '+', '?', 'क', 'x²', 'B', '3', '√', '!', 'g', '%'].map((c, i) => new THREE.MeshBasicMaterial({ map: draw2d(128, 128, (g) => { g.font = '700 92px Georgia, "Noto Serif Devanagari", "Nirmala UI", serif'; g.textAlign = 'center'; g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.strokeText(c, 64, 94); g.fillStyle = inks[i % 5]; g.fillText(c, 64, 94); }), transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  const quad = new THREE.PlaneGeometry(1, 1); const letters = Array.from({ length: 46 }, (_, i) => { const o = new THREE.Mesh(quad, glyphs[i % glyphs.length]); scene.add(o); return o; });
  // ---- the pages he falls between
  const shaft = new THREE.Group(); scene.add(shaft); const sheetM = [page1, page2].map((map) => std(0xffffff, { map, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.4 })); const flying = Array.from({ length: 44 }, (_, i) => mesh(new THREE.PlaneGeometry(4.6, 5.8), sheetM[i % 2], [0, 0, 0], shaft, false));

  // ---- inside: the page he lands on, and the world that stands up from it
  const land = new THREE.Group(); scene.add(land); const ground = draw2d(1024, 1024, (g) => { g.fillStyle = paper.ground; g.fillRect(0, 0, 1024, 1024); g.fillStyle = 'rgb(60 90 150 / .28)'; for (let y = 20; y < 1024; y += 46) g.fillRect(0, y, 1024, 4); const q = g.createLinearGradient(470, 0, 554, 0); q.addColorStop(0, 'transparent'); q.addColorStop(0.5, 'rgb(80 50 40 / .34)'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(470, 0, 84, 1024); }); const page = mesh(new THREE.PlaneGeometry(46, 34), std(0xffffff, { map: ground, emissive: 0xffffff, emissiveMap: ground, emissiveIntensity: 0.34 }), [4, 0, 2], land, false); page.rotation.x = -Math.PI / 2;
  const backs = sheets.map((im, i) => { const hinge = new THREE.Group(); hinge.position.set(4.2, 0, -9 + i * 1.75); land.add(hinge); if (!im) return hinge; const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; const w = 31 - i * 2.6, h = (w * SHEET.H) / SHEET.W; const o = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.03, side: THREE.DoubleSide, toneMapped: false }), [0, h / 2 - 0.3, 0], hinge, false); o.renderOrder = i; return hinge; });
  const day = draw2d(8, 256, (g) => { const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, paper.sky[0]); q.addColorStop(0.8, paper.sky[1]); g.fillStyle = q; g.fillRect(0, 0, 8, 256); }); const bits = Array.from({ length: 60 }, (_, i) => mesh(new THREE.PlaneGeometry(0.2, 0.28), new THREE.MeshBasicMaterial({ color: inks[i % 5], side: THREE.DoubleSide, toneMapped: false }), [0, 0, 0], land, false));

  const nx = makePerformer(THREE, model, skin, palette, env, plain, clothes); scene.add(nx.group);
  const look = (v: View, pos: P3, at: P3, fov: number, roll = 0) => { const a = v.w / v.h, half = Math.tan((fov * Math.PI) / 360), wide = Math.min(half * 2.1, (half * 1.25) / a); cam.fov = (Math.atan(Math.max(half, wide)) * 360) / Math.PI; cam.aspect = a; cam.position.set(...pos); cam.up.set(0, 1, 0); cam.lookAt(...at); cam.rotateZ(roll); cam.updateProjectionMatrix(); };
  /** the same shot from further back on a tall screen, so that he and the book both fit */
  const hallShot = (v: View, pos: P3, at: P3, fov: number, roll = 0) => { const tall = v.h > v.w; look(v, tall ? [pos[0] + 0.5, pos[1] + 0.6, pos[2] * 1.32] : pos, tall ? [at[0] + 0.5, at[1], at[2]] : at, fov, roll); };
  const show = (o: { hall?: boolean; shaft?: boolean; land?: boolean }) => { hall.visible = book.visible = !!o.hall; shaft.visible = !!o.shaft; land.visible = !!o.land; for (const l of letters) l.visible = false; for (const b of bits) b.visible = false; for (const b of backs) b.visible = false; nx.group.visible = true; nx.group.scale.setScalar(1); nx.group.rotation.set(0, 0, 0); };
  const light = (e: number, s: number, k: [number | string, number, P3], m: [number | string, number, P3], bg: T3.Color | T3.Texture) => { scene.environmentIntensity = e; sky.intensity = s; key.color.set(k[0]); key.intensity = k[1]; key.position.set(...k[2]); key.target.position.set(0, 1, 0); rim.color.set(m[0]); rim.intensity = m[1]; rim.position.set(...m[2]); lamp.intensity = 0; scene.background = bg; };
  const wall = new THREE.Color(0xf3dfb8), white = new THREE.Color(paper.sky[0]); const indoors = (open: number) => { light(0.34, 0.75 - 0.3 * open, [0xffeccb, 2.1 - 1 * open, [7, 13, 13]], [0x9fc6ff, 0.9, [-10, 8, -6]], wall); lamp.color.set(paper.glow); lamp.intensity = 150 * open; lamp.position.set(0.3, 4.2, 2.4); (glow.material as T3.MeshBasicMaterial).opacity = open; };
  const outdoors = () => light(0.42, 0.75, [paper.glow, 2.3, [-6, 14, 11]], [0xffffff, 1.2, [9, 7, -8]], day);
  /** the cover swings; the pages follow it one by one */
  const openBook = (k: number, riffle: number) => { lid.rotation.y = -k * 2.25; leaves.forEach((l, i) => { l.visible = riffle > 0; const t = clamp(riffle * 2.2 - (leaves.length - i) * 0.17); l.rotation.y = -ease(t) * (2.12 - i * 0.02); }); inside.visible = true; };
  const swirl = (t: number, k: number, from: P3) => letters.forEach((o, i) => { const a = t - (i / letters.length) * 1.5; if (a <= 0 || k <= 0) return; o.visible = true; const g = rnd(i) * 6.283 + a * (1.4 + rnd(i + 4)), R = 0.6 + a * (1.4 + rnd(i + 2) * 2.2); o.position.set(from[0] + Math.cos(g) * R, from[1] + Math.sin(g) * R * 0.9, from[2] + a * (1.6 + rnd(i + 7) * 2.4)); o.rotation.set(0, Math.sin(a * 3 + i) * 0.8, a * 2 * (rnd(i + 5) - 0.5) + i); o.scale.setScalar(Math.min(1, a * 3) * (0.5 + rnd(i + 9) * 0.55)); });
  const act = (keys: Key[], t: number, f: ChannelValues) => nx.pose(between(keys, t), f); const F = FACES; const shaken = (t: number, k: number) => { cam.rotateX(Math.sin(t * 37) * 0.006 * k); cam.rotateY(Math.sin(t * 43 + 1) * 0.006 * k); };
  const blink = (t: number) => (t % 2.6 < 0.13 ? 0.08 : 1); const LIMP: Pose = { aL: { sh: [0, 0, 74], el: [0, 0, 10] }, aR: { sh: [0, 0, -74], el: [0, 0, -10] }, lL: { th: [0, 0, 13] }, lR: { th: [0, 0, -13] } };

  const cut: Record<CutId, (t: number, u: number, v: View) => void> = {
    // he and the book; it begins to open by itself
    cover(t, u, v) {
      const o = ramp(t, 1.75, 2.6) * 0.16; show({ hall: true }); indoors(o * 2.2); openBook(o, 0); nx.group.position.set(5, 0, 2.7); nx.group.rotation.y = -0.28;
      act([[0, { head: [0, 0, 0] }], [0.45, { head: [-2, 0, -4], aR: { at: [-0.95, 0.72, 0.34], pole: [-0.5, -1, -0.2] } }], [1.45, { head: [-2, -6, -5], aR: { at: [-0.98, 0.78, 0.3], pole: [-0.5, -1, -0.2] } }], [1.8, { head: [-3, -34, 0], rot: [0, -12, 0], aR: { at: [-0.9, 0.6, 0.4], pole: [-0.5, -1, -0.2] } }], [2.6, { head: [-6, -40, 0], rot: [0, -20, 0], aR: { sh: [0, 0, -20], el: [-20, 0, 0] } }]], t, t < 1.75 ? { ...F.glad, 'eyes.happy': 0, 'eyeL.open': blink(t + 1), 'eyeR.open': blink(t + 1), 'mouth.open': 0.35 + 0.35 * Math.sin(t * 17), 'mouth.curve': 0.4 } : { ...F.shocked, 'mouth.open': 0.3, 'pupil.x': -0.6 });
      hallShot(v, mix3([1.6, 4.3, 16.8], [1.9, 3.9, 14.6], ease(u)), [1.5, 3.75, 0], 34);
    },
    // light, letters, pages
    open(t, u, v) {
      const o = 0.16 + 0.84 * ramp(t, 0, 1); show({ hall: true }); indoors(0.35 + 0.5 * ramp(t, 0.1, 0.9)); openBook(o, ramp(t, 0.35, 1.7)); swirl(t + 0.1, 1, [0.4, 4, 0.8]); nx.group.position.set(5.1 - 0.7 * ramp(t, 1, 1.8), 0, 2.7); nx.group.rotation.y = -0.95;
      act([[0, { head: [-6, -10, 0] }], [0.35, { hip: [0, 1.5, -0.1], rot: [-12, 0, 0], head: [-6, 0, 0], aL: { at: [0.5, 0.9, 0.6], pole: [1, -0.4, 0] }, aR: { at: [-0.5, 0.8, 0.6], pole: [-1, -0.4, 0] } }], [1, { rot: [-5, 0, 0], head: [-10, 0, -5], aL: { sh: [-20, 0, 46], el: [-40, 0, 20] }, aR: { sh: [-20, 0, -46], el: [-40, 0, -20] } }], [1.8, { rot: [12, 0, 0], head: [-10, 0, 0], aL: { sh: [-50, 0, 30], el: [-20, 0, 0] }, aR: { sh: [-50, 0, -30], el: [-20, 0, 0] } }]], t, F.shocked);
      hallShot(v, mix3([2.2, 4.2, 14.2], [2, 4, 12.6], ease(u)), [1.3, 3.7, 0.6], 36, 0.03); shaken(t, 1.2 * u);
    },
    // it pulls him in
    pull(t, u, v) {
      show({ hall: true }); indoors(0.85); openBook(1, 1); swirl(t + 1.9, 1, [0.4, 4, 0.8]); const g = ramp(u, 0.04, 0.42), go = clamp((u - 0.5) / 0.38) ** 2, w = Math.sin(t * 21); nx.group.position.set(mix(mix(4.4, 3.5, g), 0.2, go), mix(mix(0, 1.7, g), 3, go), mix(2.7, 0.3, go)); nx.group.rotation.set(0, mix(-0.95, -1.45, g), 0); nx.group.scale.setScalar(mix(1, 0.16, go));
      act([[0, { rot: [12, 0, 0], head: [-10, 0, 0], aL: { sh: [-50, 0, 30], el: [-20, 0, 0] }, aR: { sh: [-50, 0, -30], el: [-20, 0, 0] } }], [0.7, { rot: [58, 0, 8 * w], head: [-30, 34, 0], aL: { sh: [-140, 0, 24 + 10 * w], el: [-10, 0, 0] }, aR: { sh: [-140, 0, -24 + 10 * w], el: [-10, 0, 0] }, lL: { th: [18 + 18 * w, 0, 8], kn: 24 }, lR: { th: [18 - 18 * w, 0, -8], kn: 24 } }], [1.7, { rot: [80, 0, 24], head: [-30, 30, 0], aL: { sh: [-165, 0, 12], el: [0, 0, 0] }, aR: { sh: [-165, 0, -12], el: [0, 0, 0] }, lL: { th: [10, 0, 14], kn: 30 }, lR: { th: [30, 0, -14], kn: 10 } }]], t, { ...F.shocked, 'mouth.open': 1 }); nx.group.visible = go < 0.98;
      hallShot(v, mix3([2, 4, 12.6], [0.9, 3.8, 10.4], ease(u)), mix3([1.3, 3.7, 0.6], [0.4, 3.7, 0.4], ease(u)), 36, 0.03 - 0.1 * u); shaken(t, 2.4);
    },
    // down through the pages
    fall(t, u, v) {
      show({ shaft: true }); light(0.6, 1.1, [0xffffff, 2, [4, 16, 8]], [paper.glow, 2, [0, -12, 4]], white); flying.forEach((o, i) => { const a = i * 2.399, R = 6.4 + rnd(i) * 3.4, y = ((i * 1.9 + t * (21 + rnd(i + 3) * 8)) % 84) - 60; o.position.set(Math.cos(a) * R, y, Math.sin(a) * R); o.rotation.set(Math.sin(t * 3 + i) * 0.4, -a - Math.PI / 2, Math.sin(t * 2 + i * 2) * 0.5); });
      letters.forEach((o, i) => { o.visible = true; const a = i * 1.7 + t * 0.7, R = 2.6 + rnd(i + 2) * 2.6; o.position.set(Math.cos(a) * R, ((i * 1.37 + t * 17) % 46) - 34, Math.sin(a) * R); o.quaternion.copy(cam.quaternion); o.rotateZ(Math.sin(t * 4 + i)); o.scale.setScalar(0.9 + rnd(i) * 0.7); }); const q = Math.sin(t * 13), z = Math.cos(t * 11); nx.group.position.set(0.5 * Math.sin(t * 2), -1.4, 0.3 * z); nx.group.rotation.set(0, t * 1.7, 0);
      act([[0, { hip: [0, 1.3, 0], rot: [-52 + 10 * z, 0, 16 * q], head: [18, 0, 10 * z], aL: { sh: [-40 + 24 * q, 0, 100 + 16 * z], el: [-20, 0, 20] }, aR: { sh: [-40 - 24 * q, 0, -100 + 16 * z], el: [-20, 0, -20] }, lL: { th: [-46 + 26 * q, 0, 18], kn: 40 }, lR: { th: [-46 - 26 * q, 0, -18], kn: 40 } }]], 0, { ...F.shocked, 'mouth.open': 0.9 }); look(v, mix3([1.6, 11, 3.8], [-1.4, 9.4, 3], u), [0, -1.6, 0], 48, t * 0.5);
    },
    // flat as a picture, he sails down to the page
    flat(t, u, v) {
      show({ land: true }); outdoors(); const d = clamp(t / 1.55), e = 1 - (1 - d) ** 1.5, sw = Math.sin(d * 9.4) * (1 - d); const y = mix(6.8, 0.05, e); nx.group.scale.set(1, 1, FLAT); nx.group.position.set(sw * 2.4 - 0.2, y, 2.1 + (1 - d) * 0.6); nx.group.rotation.set(-Math.PI / 2 + (0.72 + 0.4 * Math.cos(d * 9.4)) * (1 - d), 0.1 * sw, 0.42 * sw + 0.12); const land1 = Math.exp(-Math.max(0, t - 1.55) * 9) * (t > 1.55 ? 1 : 0); nx.group.position.y += 0.08 * land1;
      act([[0, LIMP]], 0, d < 0.98 ? { ...F.dazed, 'eyeL.open': 1, 'eyeR.open': 1, dizzy: t } as ChannelValues : { ...F.out, 'eyeL.open': blink(t * 2), 'eyeR.open': blink(t * 2) }); look(v, mix3([0.6, 8.2, 11.4], [0.2, 7.9, 6.6], ease(u)), mix3([0, 3.4, 0.6], [0, 0.4, 0.4], ramp(u, 0.1, 0.8)), 38);
    },
    // he stands up, still a drawing, and looks at himself from the side
    peel(t, u, v) {
      show({ land: true }); outdoors(); const st = spring(t - 0.1, 7, 4.6); nx.group.scale.set(1, 1, FLAT); nx.group.position.set(0, 0, 2.1); const y = mix(0, 1.42, ramp(t, 0.85, 1.2)) - mix(0, 1.12, ramp(t, 1.75, 2.1)); nx.group.rotation.set(-(Math.PI / 2) * (1 - st), y, 0); nx.group.rotation.order = 'YXZ';
      act([[0, LIMP], [0.55, { ...LIMP, head: [0, 0, 0] }], [0.95, { aL: { sh: [0, 0, 40], el: [0, 0, 60] }, aR: { sh: [0, 0, -40], el: [0, 0, -60] }, head: [0, 0, 8] }], [1.7, { aL: { sh: [0, 0, 60], el: [0, 0, 70] }, aR: { sh: [0, 0, -20], el: [0, 0, -20] }, head: [0, 0, -9] }], [2.3, { head: [0, 0, 5], aL: { sh: [0, 0, 52], el: [0, 0, 80] }, aR: { sh: [0, 0, -52], el: [0, 0, -80] } }]], t, { ...F.worried, 'pupil.y': 0.5, 'eyeL.open': blink(t + 0.4), 'eyeR.open': blink(t + 0.4) }); look(v, mix3([2.6, 3.3, 12.4], [1.8, 3, 11.2], ease(u)), [0.5, 2.15, 1.6], 32);
    },
    // … and pops
    pop(t, _u, v) {
      show({ land: true }); outdoors(); const at = POP * CUT.pop, a = t - at, k = ramp(t, 0.05, at); nx.group.position.set(0, 0, 2.1); const s = a <= 0 ? FLAT : FLAT + (1 - FLAT) * spring(a, 15, 6); const sq = a <= 0 ? 0.2 * k : -0.18 * Math.exp(-a * 7) * Math.cos(a * 17); nx.group.scale.set(1 + sq * 0.7, 1 - sq, s); nx.group.rotation.set(0, 0.3 + (a <= 0 ? 0.05 * Math.sin(t * 50) * k : 0), 0);
      if (a > 0) bits.forEach((b, i) => { b.visible = true; const g = rnd(i) * 6.283, z = rnd(i + 3) * 1.6 - 0.3, V = 5 + rnd(i + 5) * 6, q = 1 - Math.exp(-a * 3.2); b.position.set(Math.cos(g) * V * q * 0.6, 2.2 + (Math.sin(g) * V * 0.5 + 1.4) * q - 4 * a * a, 2.6 + z * V * q * 0.4); b.rotation.set(a * 9 + i, a * 7 + i * 2, i); });
      act([[0, { aL: { sh: [0, 0, 30], el: [0, 0, 40] }, aR: { sh: [0, 0, -30], el: [0, 0, -40] } }], [at - 0.02, { hip: [0, 1.2, 0], aL: { sh: [0, 0, 12], el: [0, 0, 0] }, aR: { sh: [0, 0, -12], el: [0, 0, 0] }, lL: { th: [-20, 0, 2], kn: 40, an: -20 }, lR: { th: [-20, 0, -2], kn: 40, an: -20 } }], [at + 0.16, { ...UP, hip: [0, 1.75, 0] }], [at + 0.42, UP], [1.4, UP]], t, a <= 0 ? { ...F.strain, cheeks: 1, 'mouth.width': 0.6 } : F.glad); look(v, mix3([0.7, 2.9, 10.4], [0.3, 2.8, 11], ramp(t, at, at + 0.4)), [0.1, 2.2, 2], 32); if (a > 0) shaken(t, 3 * Math.exp(-a * 6));
    },
    // the pages of the world stand up around him
    world(t, u, v) {
      show({ land: true }); outdoors(); backs.forEach((h, i) => { const a = t - RISE[i]; h.visible = a > 0; h.rotation.x = -(Math.PI / 2) * (1 - spring(a, 7.5, 4.4)); }); nx.group.position.set(0, 0, 2.1); nx.group.rotation.y = mix(0.3, 0.12, ease(u)); const w = Math.sin(t * 9);
      act([[0, UP], [0.5, { head: [-6, 30, 0], rot: [0, 10, 0], aL: { at: [0.95, 0.62, 0.3], pole: [0.5, -1, -0.2] } }], [1.3, { head: [-8, -24, 0], rot: [0, -6, 0], aL: { at: [0.95, 0.62, 0.3], pole: [0.5, -1, -0.2] }, aR: { at: [-0.95, 0.62, 0.3], pole: [-0.5, -1, -0.2] } }], [2, { head: [-3, 0, 5], aL: { at: [0.98, 0.6, 0.4], pole: [0.5, -1, -0.2] }, aR: { sh: [0, 0, -98], el: [0, 0, -64 + 22 * w] } }], [2.9, { head: [-2, 0, 3], aR: { sh: [0, 0, -98], el: [0, 0, -64 + 22 * w] } }], [3.2, {}]], t, { ...F.glad, 'eyes.happy': t > 1.8 ? 0.9 : 0, 'mouth.open': t > 1.5 && t < 2.6 ? 0.35 + 0.3 * Math.sin(t * 18) : 0 });
      const k = ramp(t, 0, 2.5), wide = v.w > v.h * 1.1; look(v, mix3([0.4, 2.8, 11], wide ? [3.05, 2.9, 15.9] : [0.4, 3, 16.5], k), mix3([0.1, 2.2, 2], wide ? [3.05, 2.55, 0] : [0.2, 2.9, 0], k), mix(32, 26, k));
    },
  };
  let skip = 0;
  const st: Stage = {
    frame(id, s, u, v) { nx.group.rotation.order = 'XYZ'; cut[id](s, u, v); nx.group.updateMatrixWorld(true); },
    draw(v) { if (canvas.width !== v.w || canvas.height !== v.h) r.setSize(v.w, v.h, false); r.render(scene, cam); },
    async warm() { for (const o of [hall, book, shaft, land, nx.group]) o.visible = true; await r.compileAsync(scene, cam).catch(() => undefined); },
    ease(level) { r.shadowMap.autoUpdate = level < 2; if (level >= 2 && !skip++) r.shadowMap.needsUpdate = true; },
    dispose() { scene.traverse((o) => { const m = o as T3.Mesh; m.geometry?.dispose(); for (const x of ([] as (T3.Material | undefined)[]).concat(m.material as T3.Material)) { if (!x) continue; for (const q of Object.values(x)) if ((q as T3.Texture | null)?.isTexture) (q as T3.Texture).dispose(); x.dispose(); } }); env.dispose(); day.dispose(); r.dispose(); r.forceContextLoss(); },
  };
  return st;
}
