// VisualWorks environmental simulation. Conditions are plain data derived from authoritative world state by the
// caller (level profile + flags); this module only renders them, so visuals stay in sync with the world.
//   setConditions({ wet, frost, flood (metres), dust, smoke, fog, tint })
import * as THREE from 'three';
import { U } from './shader.js';

let scene = null, rig = null, dust = null, smokeSprites = null, water = null, baseFog = { color: new THREE.Color(), d: 0.05 };
const cur = { wet: 0, frost: 0, flood: -99, dust: 0, smoke: 0, fog: 1 };
const COND_KEYS = Object.keys(cur);

const dustGeo = (() => {
  const n = 260, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * 2 - 1; p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random() * 2 - 1; s[i] = 0.4 + Math.random() * 0.6; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  return g;
})();
const dustMat = new THREE.PointsMaterial({ size: 0.004, color: 0xfff2cc, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending });

let smokeTex;
function smokeTexture() {
  if (smokeTex) return smokeTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const cx = 40 + Math.random() * 48, cy = 40 + Math.random() * 48, r = 20 + Math.random() * 30;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }
  smokeTex = new THREE.CanvasTexture(c); return smokeTex;
}

/** Attach to a scene + the freshly generated level (dims come from the generator). */
export function attach(sc, level, fogColor, fogDensity) {
  detach();
  scene = sc; rig = new THREE.Group(); rig.name = 'vw-effects'; scene.add(rig);
  baseFog.color.set(fogColor); baseFog.d = fogDensity;
  dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; rig.add(dust);
  const W = level.layout.w, D = level.layout.d;
  dust.userData = { W, D, H: level.H };
  smokeSprites = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.2), new THREE.MeshBasicMaterial({ map: smokeTexture(), transparent: true, opacity: 0, depthWrite: false, color: 0x8a8678, fog: false }));
    m.position.set((Math.random() - 0.5) * W * 0.8, 0.5 + Math.random() * (level.H - 1), (Math.random() - 0.5) * D * 0.8);
    m.rotation.y = Math.random() * 3; m.userData.ph = Math.random() * 6; m.raycast = () => {}; smokeSprites.add(m);
  }
  rig.add(smokeSprites);
  water = new THREE.Mesh(new THREE.PlaneGeometry(W + 8, D + 8), new THREE.MeshStandardMaterial({ color: 0x1b2528, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.72, depthWrite: false }));
  water.rotation.x = -Math.PI / 2; water.visible = false; water.raycast = () => {}; water.userData.noShadow = true; rig.add(water);
  apply();
}
export function detach() { if (rig) { scene.remove(rig); rig.traverse((o) => { if (o.geometry !== dustGeo) o.geometry?.dispose?.(); if (o.material !== dustMat) o.material?.dispose?.(); }); } rig = dust = smokeSprites = water = null; }

export function setConditions(c = {}) {
  for (const k of COND_KEYS) if (c[k] !== undefined) cur[k] = c[k];
  apply();
}
export const conditions = () => ({ ...cur });

function apply() {
  U.env.value.y = cur.wet; U.env.value.z = cur.frost; U.env.value.w = cur.flood;
  if (scene?.fog) scene.fog.density = baseFog.d * cur.fog * (1 + cur.smoke * 1.6);
  if (water) { water.visible = cur.flood > -50; water.position.y = cur.flood; }
  dustMat.opacity = Math.min(0.55, cur.dust * 0.5);
}

export function update(dt, t, camera) {
  if (!rig) return;
  if (dust && dustMat.opacity > 0.01) {
    // motes live in a box around the camera and drift slowly; wrapped in the shader-free CPU for ~260 points
    dust.position.set(camera.position.x, 0, camera.position.z);
    dust.scale.set(3, dust.userData.H, 3); dust.position.x -= 1.5; dust.position.z -= 1.5;
    dust.rotation.y = Math.sin(t * 0.05) * 0.2; dust.position.y = Math.sin(t * 0.2) * 0.05;
  }
  if (smokeSprites) smokeSprites.children.forEach((m) => {
    m.material.opacity = cur.smoke * (0.35 + 0.25 * Math.sin(t * 0.4 + m.userData.ph));
    m.rotation.y += dt * 0.03; m.visible = cur.smoke > 0.02;
    m.lookAt(camera.position.x, m.position.y, camera.position.z);
  });
  if (water && water.visible) water.material.roughness = 0.05 + 0.03 * Math.sin(t * 1.7);
}
