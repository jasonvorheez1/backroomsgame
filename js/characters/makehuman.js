// Parametric human (CharacterCreator / MakeHuman CC0 assets, streamed). Repaired pipeline:
//  * morph targets are BAKED into the geometry on the CPU (only blink stays as a 2-target morph): a draw no longer evaluates 92
//    morph targets per vertex, which was the main cause of NPC lag;
//  * the skeleton is FITTED to the body shape from the asset's joint-offset sidecar, then skin bind poses are rebuilt, so
//    animation pivots sit where the shaped body's joints are (no sliding/stretching at the shoulders, hips, knees);
//  * garments are SHRINK-WRAPPED to the shaped body (target gap per garment type) which removes inflated clothing and clipping;
//  * skin / hair / cloth materials are upgraded (sheen, softer specular, alpha-cut hair).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { fetchBuffer, fetchJSON } from './assets.js';
import { CC_BASE } from './catalog.js';
import { Rig, Animator } from './animworks.js';
import { patchMaterial } from '../visualworks/shader.js';

const loader = new GLTFLoader(), files = new Map();
const load = (f) => files.get(f) || files.set(f, fetchBuffer(CC_BASE + f).then((b) => loader.parseAsync(b, ''))).get(f);
const sidecar = (f) => files.get('json:' + f) || files.set('json:' + f, fetchJSON(CC_BASE + f)).get('json:' + f);

export const HAIR_STYLES = ['short02', 'short04', 'bob02', 'long01', 'ponytail01'];
export const OUTFIT_SLOTS = { top: ['none', 'tshirt', 'shirt', 'hoodie'], bottom: ['none', 'jeans'], shoes: ['none', 'shoes', 'boots'], outerwear: ['none', 'jacket', 'trenchcoat'] };
export const SKIN_TONES = ['#f0d2bd', '#e2b9a0', '#c99a80', '#a8734f', '#8d5a3c', '#6e4630', '#4a2f22'];
export const HAIR_COLORS = ['#15100c', '#3b2a1e', '#6b4a2c', '#a8782f', '#c9b26a', '#9a9a9a', '#b3402a'];
export const DEFAULT_LOOK = { sex: 1, age: 0, weight: 0, muscle: 0, height: 1.72, skin: '#c99a80', hair: { style: 'short02', color: '#3b2a1e' }, outfit: ['tshirt', 'jeans', 'shoes'], seed: 1 };
const GAP = { tshirt: [0.007, 0.12], shirt: [0.007, 0.12], jeans: [0.007, 0.12], jacket: [0.012, 0.12], hoodie: [0.012, 0.12], trenchcoat: [0.012, 0.15], shoes: [0.003, 0.12], boots: [0.003, 0.12], briefs: [0.004, 0.12], panties: [0.004, 0.12], bra: [0.004, 0.12], hair: [0.006, 0.15] }; // min gap only: outward clearance, no pull-in (the assets are already fitted per morph)

const rnd = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const FACE = ['nose_width', 'nose_length', 'nose_height', 'jaw_width', 'chin', 'cheekbones', 'eye_size', 'eye_spacing', 'eye_tilt', 'lips', 'mouth_width', 'ear_size', 'forehead'];
export function morphWeights(look, names) {
  const s = { ...DEFAULT_LOOK, ...look }, w = {}, sex = THREE.MathUtils.clamp(s.sex, 0, 1);
  Object.assign(w, { gender_female: 1 - sex, gender_male: sex, age_child: Math.max(0, -s.age), age_old: Math.max(0, s.age), weight_min: Math.max(0, -s.weight), weight_max: Math.max(0, s.weight), muscle_min: Math.max(0, -s.muscle), muscle_max: Math.max(0, s.muscle) });
  const R = rnd(s.seed || 1);
  for (const f of FACE) { const v = (R() * 2 - 1) * 0.5; w[`face_${f}_incr`] = Math.max(0, v); w[`face_${f}_decr`] = Math.max(0, -v); }
  for (const n of names) { const m = /^corr_(.+)__(.+)$/.exec(n); if (m) w[n] = (w[m[1]] || 0) * (w[m[2]] || 0); }
  return w;
}

/** Bake weighted morph deltas into a fresh geometry (shares uv/skin/index with the source). Keeps blink as a live morph. */
function bakeMesh(mesh, w, fallbackDict) {
  const g = mesh.geometry, pos = g.attributes.position, N = pos.count, out = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { out[i * 3] = pos.getX(i); out[i * 3 + 1] = pos.getY(i); out[i * 3 + 2] = pos.getZ(i); }
  const own = mesh.morphTargetDictionary, dict = own && Object.keys(own).length ? own : (fallbackDict || {}), mp = g.morphAttributes.position || [], mn = g.morphAttributes.normal;
  let nrm = null;
  if (mn) { const n = g.attributes.normal; nrm = new Float32Array(N * 3); for (let i = 0; i < N; i++) { nrm[i * 3] = n.getX(i); nrm[i * 3 + 1] = n.getY(i); nrm[i * 3 + 2] = n.getZ(i); } }
  for (const [name, idx] of Object.entries(dict)) {
    const wt = w[name]; if (!wt || name.startsWith('blink') || name.startsWith('look_')) continue;
    const a = mp[idx]; if (a) for (let i = 0; i < N; i++) { out[i * 3] += wt * a.getX(i); out[i * 3 + 1] += wt * a.getY(i); out[i * 3 + 2] += wt * a.getZ(i); }
    const b = mn?.[idx]; if (b && nrm) for (let i = 0; i < N; i++) { nrm[i * 3] += wt * b.getX(i); nrm[i * 3 + 1] += wt * b.getY(i); nrm[i * 3 + 2] += wt * b.getZ(i); }
  }
  const ng = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) ng.setAttribute(k, a);
  ng.setAttribute('position', new THREE.BufferAttribute(out, 3));
  if (nrm) { for (let i = 0; i < N; i++) { const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1; nrm[i * 3] /= l; nrm[i * 3 + 1] /= l; nrm[i * 3 + 2] /= l; } ng.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); }
  if (g.index) ng.setIndex(g.index);
  const keep = ['blink_left', 'blink_right'].filter((n) => dict[n] !== undefined);
  if (keep.length) {
    ng.morphAttributes.position = keep.map((n) => mp[dict[n]]); ng.morphTargetsRelative = true;
    mesh.morphTargetDictionary = Object.fromEntries(keep.map((n, i) => [n, i])); mesh.morphTargetInfluences = keep.map(() => 0);
  } else { mesh.morphTargetDictionary = {}; mesh.morphTargetInfluences = []; }
  ng.computeBoundingSphere(); ng.computeBoundingBox();
  mesh.geometry = ng; return out;
}

/**
 * Fit a garment/hair mesh to the shaped body. For each vertex we find the body surface around it (5 cm), take the smoothed outward
 * direction N and the outermost body point along N, then keep the vertex between `gap[0]` (never inside) and `gap[1]` (never inflated)
 * of that surface. Using the OUTERMOST neighbour (not just the nearest) stops the body poking through low-poly cloth between vertices.
 */
function shrinkWrap(garment, bodyPos, bodyNrm, gap) {
  const cell = 0.05, grid = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  for (let i = 0; i < bodyPos.length / 3; i++) { const k = key(Math.floor(bodyPos[i * 3] / cell), Math.floor(bodyPos[i * 3 + 1] / cell), Math.floor(bodyPos[i * 3 + 2] / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  const pa = garment.geometry.attributes.position, arr = pa.array, N = pa.count, R2 = 0.05 * 0.05;
  for (let v = 0; v < N; v++) {
    const x = arr[v * 3], y = arr[v * 3 + 1], z = arr[v * 3 + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell), near = [];
    let nx = 0, ny = 0, nz = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const L = grid.get(key(cx + dx, cy + dy, cz + dz)); if (!L) continue;
      for (const i of L) { const ex = x - bodyPos[i * 3], ey = y - bodyPos[i * 3 + 1], ez = z - bodyPos[i * 3 + 2], d = ex * ex + ey * ey + ez * ez; if (d < R2) { near.push(i); const wgt = 1 / (0.0004 + d); nx += bodyNrm[i * 3] * wgt; ny += bodyNrm[i * 3 + 1] * wgt; nz += bodyNrm[i * 3 + 2] * wgt; } }
    }
    if (!near.length) continue;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let outer = -Infinity; for (const i of near) outer = Math.max(outer, bodyPos[i * 3] * nx + bodyPos[i * 3 + 1] * ny + bodyPos[i * 3 + 2] * nz);
    const here = x * nx + y * ny + z * nz, target = THREE.MathUtils.clamp(here, outer + gap[0], outer + gap[1]), dd = target - here;
    arr[v * 3] += nx * dd; arr[v * 3 + 1] += ny * dd; arr[v * 3 + 2] += nz * dd;
  }
  pa.needsUpdate = true; garment.geometry.computeBoundingSphere();
}

function upgradeMaterial(m, kind) {
  const tint = m.userData?.tint;
  let n = m;
  if (kind === 'skin') {
    n = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, roughness: 0.58, metalness: 0, sheen: 0.55, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffb59a), specularIntensity: 0.55 });
    n.normalScale = m.normalScale?.clone() || new THREE.Vector2(0.6, 0.6);
  } else if (kind === 'hair') {
    n = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, roughness: 0.62, metalness: 0, sheen: 0.7, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffe9d2), alphaTest: 0.2, side: THREE.DoubleSide, transparent: false, specularIntensity: 0.8 });
  } else if (kind === 'cloth') {
    n = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, roughness: 0.88, metalness: 0, sheen: 0.6, sheenRoughness: 0.75, sheenColor: new THREE.Color(0x887a68), side: THREE.DoubleSide, alphaTest: m.alphaTest || 0 });
    n.normalScale = new THREE.Vector2(1.1, 1.1);
  } else if (m.name === 'Cornea') {
    n = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false });
  } else n = m.clone();
  n.name = m.name; n.userData = { ...m.userData }; n.color.copy(m.color || n.color);
  patchMaterial(n); return n;
}
function tint(mat, hex) { const gain = mat.userData?.tint?.gain ?? 1; mat.color.set(hex).multiplyScalar(gain); }

/** CharacterCreator's layering rule: a mesh drops triangles whose three vertices all lie in a body zone covered by a worn, higher layer. */
function cullByZone(mesh, hidden) {
  if (!hidden) return;
  const g = mesh.geometry, zone = g.attributes._cczone || g.attributes._CCZONE, index = g.index; if (!zone || !index) return;
  const src = index.array, out = new Uint32Array(src.length); let n = 0;
  for (let t = 0; t < src.length; t += 3) { const a = src[t], b = src[t + 1], c = src[t + 2]; if ((zone.getX(a) & hidden) && (zone.getX(b) & hidden) && (zone.getX(c) & hidden)) continue; out[n++] = a; out[n++] = b; out[n++] = c; }
  g.setIndex(new THREE.BufferAttribute(out.slice(0, n), 1));
}
const REST = Symbol('rest');
/** Build one baked, fitted, dressed instance. Returns { group, bones, rig, parts, meshes, bodyH } */
async function build(look) {
  const [gltf, joints, index] = await Promise.all([load('base_body.glb'), sidecar('base_body.joints.json'), sidecar('animations/index.json')]);
  const root = skClone(gltf.scene), group = new THREE.Group(); group.add(root);
  const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const meshes = []; root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  const bodyMesh = meshes.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a));
  const names = Object.keys(bodyMesh.morphTargetDictionary || {}), bodyDict = { ...(bodyMesh.morphTargetDictionary || {}) };
  const w = morphWeights(look, names);

  // 1. fit the skeleton to the shaped body (joint offsets are summed morph deltas, in model space)
  group.updateMatrixWorld(true);
  const chk = new THREE.Vector3(); bones.pelvis?.getWorldPosition(chk);
  const okFrame = bones.pelvis && Math.abs(chk.y - joints.bones.pelvis[1]) < 0.05;
  if (okFrame) {
    const off = {}; for (const [m, d] of Object.entries(joints.morphs)) { const wt = w[m]; if (!wt) continue; for (const [b, v] of Object.entries(d)) { const o = off[b] ||= [0, 0, 0]; o[0] += wt * v[0]; o[1] += wt * v[1]; o[2] += wt * v[2]; } }
    root.traverse((o) => {
      if (!o.isBone || !joints.bones[o.name]) return;
      const d = joints.bones[o.name], f = off[o.name] || [0, 0, 0], target = new THREE.Vector3(d[0] + f[0], d[1] + f[1], d[2] + f[2]);
      o.parent.updateWorldMatrix(true, false); o.position.copy(o.parent.worldToLocal(target)); o.updateMatrixWorld(true);
    });
  } else console.warn('skeleton fit skipped (frame mismatch)');
  const restPose = {}; for (const [n, b] of Object.entries(bones)) restPose[n] = [b.position.clone(), b.quaternion.clone()];

  // 2. bake the body; derive its height; rebind skins to the fitted rest pose
  let bodyPos, bodyNrm, minY = Infinity, maxY = -Infinity;
  for (const m of meshes) {
    const out = bakeMesh(m, w, bodyDict);
    if (m === bodyMesh) { bodyPos = out; { const na = m.geometry.attributes.normal; bodyNrm = new Float32Array(na.count * 3); for (let i = 0; i < na.count; i++) { bodyNrm[i * 3] = na.getX(i); bodyNrm[i * 3 + 1] = na.getY(i); bodyNrm[i * 3 + 2] = na.getZ(i); } } for (let i = 1; i < out.length; i += 3) { minY = Math.min(minY, out[i]); maxY = Math.max(maxY, out[i]); } }
    const kind = m.material.name === 'Skin' ? 'skin' : null;
    m.material = upgradeMaterial(m.material, kind); if (kind) { m.userData.skin = true; tint(m.material, look.skin); }
    m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
  }
  const rebind = (list) => { group.updateMatrixWorld(true); for (const m of list) { m.skeleton.calculateInverses(); m.bind(m.skeleton, m.matrixWorld); } };
  rebind(meshes);
  const bodyH = maxY - minY || 1.7;
  group.scale.setScalar(look.height / bodyH); root.position.y = -minY; group.updateMatrixWorld(true);
  const rig = new Rig(root, Object.fromEntries(Object.entries(index.boneMap).map(([canon, bn]) => [canon, bones[bn]])));
  return { group, root, bones, meshes, bodyMesh, w, bodyDict, bodyPos, bodyNrm, restPose, rebind, rig, bodyH, minY };
}

async function dress(inst, look) {
  const { group, bones, w, bodyDict, bodyPos, bodyNrm, restPose } = inst, parts = [];
  // hair keeps its authored shape (its head-shape morphs over-deform the cap); it is lifted clear of the scalp by shrinkWrap instead
  const hairW = Object.fromEntries(Object.entries(w).filter(([k]) => /^(gender|age|weight|muscle)_/.test(k) === false));
  const cat = await sidecar('clothing.json'), info = Object.fromEntries(cat.items.map((i) => [i.id, i]));
  const wanted = [['hair', look.hair.style], ...(look.outfit || []).map((o) => ['cloth', o]), ...(look.sex < 0.5 ? [['cloth', 'panties'], ['cloth', 'bra']] : [['cloth', 'briefs']])];
  await Promise.all(wanted.map(async ([kind, id]) => {
    try {
      const g = await load(kind === 'hair' ? `hair_${id}.glb` : `clothing_${id}.glb`), c = skClone(g.scene), made = [];
      c.traverse((o) => { if (o.isSkinnedMesh) made.push(o); });
      for (const m of made) {
        bakeMesh(m, kind === 'hair' ? hairW : w, bodyDict);
        if (GAP[kind === 'hair' ? 'hair' : id]) shrinkWrap(m, bodyPos, bodyNrm, GAP[kind === 'hair' ? 'hair' : id]);
        m.material = upgradeMaterial(m.material, kind); if (kind === 'hair') tint(m.material, look.hair.color);
        m.skeleton = new THREE.Skeleton(m.skeleton.bones.map((b) => bones[b.name] || b));
        m.frustumCulled = false; m.castShadow = m.receiveShadow = true; group.add(m); parts.push(m);
      }
    } catch (e) { console.warn('part failed', id, e.message); }
  }));
  // layering: hide covered skin and covered lower garments
  const worn = wanted.filter(([k]) => k === 'cloth').map(([, id]) => info[id]).filter(Boolean);
  const bit = (it) => (it.hidesBodyZones || []).reduce((m, z) => m | (cat.bodyZones[z] || 0), 0);
  cullByZone(inst.bodyMesh, worn.reduce((m, it) => m | bit(it), 0));
  for (const m of parts) { const it = info[m.name.replace(/^Cloth_/, '')]; if (it) cullByZone(m, worn.filter((o) => o.layer > it.layer).reduce((a, o) => a | bit(o), 0)); }
  // bind garments in the fitted REST pose, then restore whatever pose the bones are in now
  const now = {}; for (const [n, b] of Object.entries(bones)) now[n] = [b.position.clone(), b.quaternion.clone()];
  for (const [n, b] of Object.entries(bones)) { b.position.copy(restPose[n][0]); b.quaternion.copy(restPose[n][1]); }
  group.updateMatrixWorld(true);
  for (const m of parts) { m.skeleton.calculateInverses(); m.bind(m.skeleton, m.matrixWorld); }
  for (const [n, b] of Object.entries(bones)) { b.position.copy(now[n][0]); b.quaternion.copy(now[n][1]); }
  group.updateMatrixWorld(true);
  return parts;
}

export async function createMakeHuman(look0 = {}) {
  const ch = { kind: 'makehuman', look: { ...DEFAULT_LOOK, ...look0 }, group: new THREE.Group(), loading: [], animator: null, credit: 'CharacterCreator (CC0)', height: 0, blinkAt: 2, lookTarget: null, speaking: 0 };
  let current = null, building = false, again = false, seq = 0;
  async function rebuild() {
    if (building) { again = true; return; } building = true;
    try {
      do {
        again = false; const mine = ++seq;
        const inst = await build(ch.look); inst.parts = await dress(inst, ch.look);
        if (mine !== seq) continue;
        const old = current; current = inst;
        if (!ch.animator) ch.animator = new Animator(inst.rig); else { ch.animator.rig = inst.rig; ch.animator.fingerJoints = [...inst.rig.joints.keys()].filter((k) => /Thumb|Index|Middle|Ring|Little/.test(k)); }
        ch.group.add(inst.group); ch.height = ch.look.height;
        if (old) { ch.group.remove(old.group); old.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose?.(); } }); }
      } while (again);
    } finally { building = false; }
  }
  ch.ready = rebuild(); ch.loading.push(ch.ready);
  let pending = 0;
  ch.setLook = (next) => { ch.look = { ...ch.look, ...next }; clearTimeout(pending); const p = new Promise((res) => { pending = setTimeout(() => rebuild().then(res), 120); }); ch.loading = [p]; return ch; };
  ch.update = (dt, { moving = false, lookAt = null } = {}) => {
    if (!current) return;
    ch.animator.update(dt, { moving, lookAt: ch.lookTarget || lookAt });
    ch.blinkAt -= dt;
    if (ch.blinkAt < 0.15) { const k = Math.sin(Math.max(0, ch.blinkAt) / 0.15 * Math.PI); for (const m of current.meshes) { const i = m.morphTargetDictionary?.blink_left; if (i !== undefined) { m.morphTargetInfluences[i] = k; m.morphTargetInfluences[m.morphTargetDictionary.blink_right] = k; } } if (ch.blinkAt < 0) ch.blinkAt = 2 + Math.random() * 4; }
    for (const p of current.parts || []) { const i = p.morphTargetDictionary?.blink_left; if (i !== undefined) { const k = Math.sin(Math.max(0, ch.blinkAt) / 0.15 * Math.PI); p.morphTargetInfluences[i] = ch.blinkAt < 0.15 ? k : 0; p.morphTargetInfluences[p.morphTargetDictionary.blink_right] = ch.blinkAt < 0.15 ? k : 0; } }
  };
  ch.setSpeaking = (s) => { if (ch.animator) ch.animator.speaking = s; };
  ch.dispose = () => { current?.group.traverse((o) => o.geometry?.dispose?.()); };
  await ch.ready; return ch;
}
