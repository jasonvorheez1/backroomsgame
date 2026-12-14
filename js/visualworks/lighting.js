// VisualWorks lighting: physical fluorescent fixtures, cached indirect probe, contact shadows, adaptive shadow budget.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface, solid } from './materials.js';
import { U, MAX_LAMPS } from './shader.js';

// ---- cached, bevelled box geometry (shared across every prop) ----
const geoCache = new Map();
export function bevelBox(w, h, d) {
  const r = Math.min(0.014, Math.min(w, h, d) * 0.2);
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let g = geoCache.get(key);
  if (!g) {
    g = r < 0.004 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, r);
    g.userData = { shared: true }; geoCache.set(key, g);
  }
  return g;
}
export const geometryStats = () => ({ cachedBoxes: geoCache.size });

// ---- diffuser emissive map: two tubes + prismatic lens pattern, so the lit panel keeps structure ----
let diffuserTex;
function diffuserMap() {
  if (diffuserTex) return diffuserTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#c9c9bd'; x.fillRect(0, 0, 256, 128);
  for (const cy of [38, 90]) {
    const g = x.createLinearGradient(0, cy - 22, 0, cy + 22);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, cy - 22, 256, 44);
  }
  x.strokeStyle = 'rgba(90,90,80,0.28)'; x.lineWidth = 1;
  for (let i = 0; i < 256; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); }
  x.fillStyle = 'rgba(40,40,30,0.35)'; x.fillRect(0, 0, 5, 128); x.fillRect(251, 0, 5, 128);
  diffuserTex = new THREE.CanvasTexture(c); diffuserTex.colorSpace = THREE.SRGBColorSpace; diffuserTex.anisotropy = 4;
  return diffuserTex;
}

const housingGeo = (() => {
  const parts = [];
  const add = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); parts.push(g.toNonIndexed()); };
  add(1.24, 0.018, 0.64, 0, 0.032, 0);       // outer ceiling flange
  add(1.18, 0.07, 0.04, 0, -0.01, 0.3);      // side walls
  add(1.18, 0.07, 0.04, 0, -0.01, -0.3);
  add(0.04, 0.07, 0.6, 0.57, -0.01, 0);      // end walls
  add(0.04, 0.07, 0.6, -0.57, -0.01, 0);
  add(0.06, 0.028, 0.1, 0.54, -0.036, 0.15); // tube sockets
  add(0.06, 0.028, 0.1, -0.54, -0.036, 0.15);
  add(0.06, 0.028, 0.1, 0.54, -0.036, -0.15);
  add(0.06, 0.028, 0.1, -0.54, -0.036, -0.15);
  const g = mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }));
  g.userData = { shared: true };
  return g;
})();
const diffGeo = new THREE.PlaneGeometry(1.1, 0.56); diffGeo.rotateX(Math.PI / 2); diffGeo.userData = { shared: true };
const spillGeo = new THREE.PlaneGeometry(3.4, 2.6); spillGeo.rotateX(Math.PI / 2); spillGeo.userData = { shared: true };

let spillMat;
function spillMaterial(color) {
  if (!spillMat) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    spillMat = new THREE.MeshBasicMaterial({ map: t, color, transparent: true, opacity: 0.17, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  }
  return spillMat;
}

const diffuserMats = new Map();
function diffuserMaterial(color, on) {
  const key = `${color}|${on}`;
  if (!diffuserMats.has(key)) diffuserMats.set(key, new THREE.MeshStandardMaterial({
    color: on ? 0xe8e8dc : 0x8a8a80, map: diffuserMap(), roughness: 0.55, metalness: 0,
    emissive: on ? color : 0x000000, emissiveMap: on ? diffuserMap() : null, emissiveIntensity: on ? 1.5 : 0,
  }));
  return diffuserMats.get(key);
}

/**
 * Builds every ceiling fixture of a room: instanced housings, one diffuser per fixture, ceiling light spill.
 * fixtures: [{ x, z, state:'on'|'flicker'|'off' }]. Returns { group, items } — items carry `diffuser` for flicker control.
 */
export function buildFixtures(fixtures, H, { color = 0xfff4d0, housingTint = 0xe6e4dc, size = 1 } = {}) {
  const group = new THREE.Group(), items = [];
  const hMat = solid('painted', housingTint, { roughness: 0.5 });
  const housings = new THREE.InstancedMesh(housingGeo, hMat, fixtures.length);
  housings.castShadow = false; housings.userData.noShadow = true;
  const m4 = new THREE.Matrix4(), s = new THREE.Vector3(size, 1, size), q = new THREE.Quaternion();
  const spills = fixtures.filter((f) => f.state === 'on');
  const spill = new THREE.InstancedMesh(spillGeo, spillMaterial(color), Math.max(1, spills.length));
  spill.count = spills.length; spill.userData.noShadow = true; spill.raycast = () => {}; spill.renderOrder = 2;
  let si = 0;
  fixtures.forEach((f, i) => {
    m4.compose(new THREE.Vector3(f.x, H - 0.03, f.z), q, s); housings.setMatrixAt(i, m4);
    const diff = new THREE.Mesh(diffGeo, f.state === 'flicker' ? diffuserMaterial(color, true).clone() : diffuserMaterial(color, f.state !== 'off'));
    diff.position.set(f.x, H - 0.052, f.z); diff.scale.set(size, 1, size); diff.userData.noShadow = true;
    group.add(diff); items.push({ ...f, diffuser: diff });
    if (f.state === 'on') { m4.compose(new THREE.Vector3(f.x, H - 0.012, f.z), q, new THREE.Vector3(1, 1, 1)); spill.setMatrixAt(si++, m4); }
  });
  group.add(housings, spill);
  return { group, items };
}

// ---- indirect probe + lamp cache ----
const lampList = [];
let probeFloor = 0x808080;
export function setLevelLighting({ H, w, d, lamp = 0xfff4d0, floorColor = 0x8a7a50, ceilColor = 0xc8c0a0, amb = 0xffffff, ambI = 0.3, blackout = false }) {
  U.room.value.set(-w / 2, -d / 2, w / 2, d / 2);
  U.env.value.x = H;
  const lc = new THREE.Color(lamp), fc = new THREE.Color(floorColor), cc = new THREE.Color(ceilColor), ac = new THREE.Color(amb);
  // sky = what the ceiling returns (lamp-lit tiles), ground = what the floor returns. Small, tinted, never uniform grey.
  const k = blackout ? 0.1 : 1;
  U.sky.value.copy(lc).multiply(cc).multiplyScalar(0.07 * k).add(ac.clone().multiplyScalar(ambI * 0.05 * k));
  U.ground.value.copy(lc).multiply(fc).multiplyScalar(0.13 * k).add(ac.clone().multiplyScalar(ambI * 0.05 * k));
}
export const clearLamps = () => { lampList.length = 0; };
// lamps: {x,y,z,color,intensity, flick?:{on}} — all fixtures, not only the few with real shadows
export function registerLamp(l) { lampList.push(l); return l; }
const tmpC = new THREE.Color();
export function updateLamps(cam, t) {
  const px = cam.x, pz = cam.z;
  const pick = lampList.map((l) => [l, (l.x - px) ** 2 + (l.z - pz) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, MAX_LAMPS);
  pick.forEach(([l], i) => {
    const on = l.flick ? (l.flick.on !== false ? 1 : 0.05) : 1;
    U.lamps.value[i].set(l.x, l.y, l.z, l.intensity * on * (l.dim ?? 1));
    tmpC.set(l.color); U.lampCol.value[i].set(tmpC.r, tmpC.g, tmpC.b);
  });
  U.lampN.value = pick.length;
  U.time.value = t;
}

/** Real light for the few fixtures nearest the player: a downward spot, optionally shadow-casting. */
export function makeSpot(x, y, z, color, intensity, range) {
  const s = new THREE.SpotLight(color, intensity, range, 1.15, 0.95, 1.5);
  s.position.set(x, y, z); s.target.position.set(x, 0, z);
  s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.025; s.shadow.camera.near = 0.15; s.shadow.camera.far = range;
  s.userData.vwSpot = true;
  return s;
}

// ---- contact shadows ----
let blobMat;
function contactMaterial() {
  if (blobMat) return blobMat;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.7, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return blobMat;
}
const blobGeo = new THREE.PlaneGeometry(1, 1); blobGeo.rotateX(-Math.PI / 2); blobGeo.userData = { shared: true };
const NO_GROUND = new Set(['fixture', 'outlet', 'wallpatch', 'crackwall', 'footprints', 'carpetwet', 'puddle', 'board', 'cutout', 'item']);
/** Add a soft contact shadow under an unrotated, origin-placed prop so it reads as sitting on the floor. */
export function ground(obj, kind) {
  if (NO_GROUND.has(kind)) return obj;
  const b = new THREE.Box3().setFromObject(obj), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  if (b.min.y > 0.12 || s.y < 0.1 || !isFinite(s.x)) return obj;
  const blob = new THREE.Mesh(blobGeo, contactMaterial());
  blob.scale.set(s.x * 1.3 + 0.12, 1, s.z * 1.3 + 0.12); blob.position.set(c.x, b.min.y + 0.004, c.z);
  blob.raycast = () => {}; blob.userData.noShadow = true; blob.renderOrder = 1;
  obj.add(blob);
  return obj;
}

// ---- shadow flags + adaptive shadow budget ----
export function finalizeShadows(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noShadow || o.isInstancedMesh && o.userData.noShadow) return;
    const m = o.material;
    if (m.transparent || m.blending === THREE.AdditiveBlending || m.isMeshBasicMaterial) return;
    o.castShadow = true; o.receiveShadow = true;
  });
}
export function applyShadowBudget(scene, count, size) {
  let n = 0;
  scene.traverse((o) => {
    if (!o.userData.vwSpot) return;
    const on = n < count; n++;
    if (o.castShadow !== on) { o.castShadow = on; }
    if (on && o.shadow.mapSize.x !== size) { o.shadow.mapSize.set(size, size); o.shadow.map?.dispose(); o.shadow.map = null; }
  });
  return Math.min(n, count);
}
export { surface };

/** Soft contact shadow for a standing character (added to an unscaled holder at floor level). */
export function personBlob(r = 0.5) {
  const b = new THREE.Mesh(blobGeo, contactMaterial()); b.scale.set(r * 2, 1, r * 1.6); b.position.y = 0.006; b.raycast = () => {}; b.userData.noShadow = true; b.renderOrder = 1; return b;
}
