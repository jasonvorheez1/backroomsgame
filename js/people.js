// People facade (CharacterWorks): one interface for every character source.
//   createPerson(look)  look.model = catalog id ('makehuman' default, VRM, humanoid GLB, robot, user imports)
// All characters expose: group, update(dt, {moving, lookAt}), setLook(), loading[], look, height, setSpeaking(), dispose().
import * as THREE from 'three';
import { createMakeHuman, HAIR_STYLES, OUTFIT_SLOTS, SKIN_TONES, HAIR_COLORS, DEFAULT_LOOK } from './characters/makehuman.js';
import { createVRM, createHumanoid, createGLB } from './characters/others.js';
import { entryFor } from './characters/catalog.js';
export { HAIR_STYLES, OUTFIT_SLOTS, SKIN_TONES, HAIR_COLORS, DEFAULT_LOOK };

export async function createPerson(look = {}) {
  const e = entryFor(look.model || 'makehuman');
  if (e.kind === 'vrm') return createVRM(e);
  if (e.kind === 'humanoid') return createHumanoid(e);
  if (e.kind === 'glb') return createGLB(e);
  return createMakeHuman(look);
}

// ── stages: a small private renderer for portraits and the live character-creation preview ──
export function stage(canvas, w, h) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!w });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05;
  if (w) r.setSize(w, h, false); else r.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, (w || canvas.clientWidth || 220) / (h || canvas.clientHeight || 300), 0.1, 20);
  scene.add(new THREE.HemisphereLight(0xfff0dd, 0x2a2620, 1.1));
  const key = new THREE.DirectionalLight(0xffe8c8, 2.4); key.position.set(1.5, 2.5, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb8ff, 1.2); rim.position.set(-2, 1.5, -2); scene.add(rim);
  const frame = (height, bust) => {
    const hh = height || 1.75, ty = bust ? hh * 0.93 : hh * 0.5, vis = bust ? 0.62 : hh * 1.18, d = vis / (2 * Math.tan(THREE.MathUtils.degToRad(14)));
    cam.position.set(0, ty + (bust ? 0.02 : 0.1), d); cam.lookAt(0, ty, 0);
  };
  return { r, scene, cam, frame };
}
const bustCache = new Map();
/** One-off head-and-shoulders render of a look -> PNG data URL (cached by look). */
export async function renderPortrait(look, key = JSON.stringify(look)) {
  if (bustCache.has(key)) return bustCache.get(key);
  const c = document.createElement('canvas'), st = stage(c, 240, 300);
  const person = await createPerson(look); st.scene.add(person.group);
  await Promise.all(person.loading);
  person.group.rotation.y = 0.18; for (let i = 0; i < 10; i++) person.update(0.05, false);
  st.frame(person.height || person.look.height, true); st.scene.background = new THREE.Color(0x1d1b16);
  st.r.render(st.scene, st.cam);
  const url = c.toDataURL('image/png'); st.r.dispose(); st.r.forceContextLoss();
  bustCache.set(key, url); return url;
}
/** Live, slowly turning preview on a canvas. Returns { setLook(partial), dispose() }. */
export function mountAvatar(canvas, look) {
  const st = stage(canvas), clock = new THREE.Clock(); let person = null, alive = true, raf = 0, yaw = 0.3, pending = { ...DEFAULT_LOOK, ...look };
  createPerson(pending).then((p) => { person = p; st.scene.add(p.group); st.frame(p.height || p.look.height, false); });
  const loop = () => {
    if (!alive) return; raf = requestAnimationFrame(loop);
    if (!canvas.offsetParent) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * st.r.getPixelRatio()) || canvas.height !== Math.floor(h * st.r.getPixelRatio())) { st.r.setSize(w, h, false); st.cam.aspect = w / h; st.cam.updateProjectionMatrix(); }
    const dt = Math.min(0.05, clock.getDelta());
    if (person) { yaw += dt * 0.35; person.group.rotation.y = yaw; person.update(dt, false); }
    st.r.render(st.scene, st.cam);
  };
  loop();
  return {
    setLook(next) { pending = { ...pending, ...next }; if (person) { person.setLook(next); st.frame(person.height || person.look.height, false); } },
    get person() { return person; },
    dispose() { alive = false; cancelAnimationFrame(raf); st.r.dispose(); },
  };
}
