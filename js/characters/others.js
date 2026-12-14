// VRM, standard-humanoid GLB (Mixamo / Tower Unite style skeletons) and free-form GLB (robots, creatures) characters.
// Original meshes, materials, proportions and artistic style are untouched: only the skeleton is driven (rotation-only retargeting).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { fetchBuffer, fetchJSON } from './assets.js';
import { CC_BASE } from './catalog.js';
import { Rig, Animator } from './animworks.js';
import { patchMaterial } from '../visualworks/shader.js';
import { readBlob } from './store.js';

const plain = new GLTFLoader(), vrmLoader = new GLTFLoader(); vrmLoader.register((p) => new VRMLoaderPlugin(p));
const bufferFor = (entry) => (entry.blobId ? readBlob(entry.blobId) : fetchBuffer(entry.url));
const parsed = new Map();
const parseGLB = (entry) => parsed.get(entry.id) || parsed.set(entry.id, bufferFor(entry).then((b) => plain.parseAsync(b, ''))).get(entry.id);

const CANON_FINGERS = { Thumb: ['Metacarpal', 'Proximal', 'Distal'], Index: ['Proximal', 'Intermediate', 'Distal'], Middle: ['Proximal', 'Intermediate', 'Distal'], Ring: ['Proximal', 'Intermediate', 'Distal'], Little: ['Proximal', 'Intermediate', 'Distal'] };
const MIXAMO = { hips: 'Hips', spine: 'Spine', chest: 'Spine1', upperChest: 'Spine2', neck: 'Neck', head: 'Head' };
for (const [s, S] of [['left', 'Left'], ['right', 'Right']]) {
  Object.assign(MIXAMO, { [`${s}Shoulder`]: `${S}Shoulder`, [`${s}UpperArm`]: `${S}Arm`, [`${s}LowerArm`]: `${S}ForeArm`, [`${s}Hand`]: `${S}Hand`, [`${s}UpperLeg`]: `${S}UpLeg`, [`${s}LowerLeg`]: `${S}Leg`, [`${s}Foot`]: `${S}Foot`, [`${s}Toes`]: `${S}ToeBase` });
  for (const [f, segs] of Object.entries(CANON_FINGERS)) segs.forEach((seg, i) => { MIXAMO[`${s}${f}${seg}`] = `${S}Hand${f === 'Little' ? 'Pinky' : f}${i + 1}`; });
}
const norm = (s) => s.replace(/^mixamorig:?/i, '').replace(/[:._\s]/g, '').toLowerCase();

async function towerOrMixamoBones(root, rig) {
  const byName = {}; root.traverse((o) => { if (o.isBone) byName[norm(o.name)] = o; });
  if (rig === 'mixamo') return Object.fromEntries(Object.entries(MIXAMO).map(([c, n]) => [c, byName[norm(n)]]));
  const idx = await fetchJSON(CC_BASE + 'animations/index.json'); // Tower Unite v3 skeleton uses the same UE-style bone names as the canonical map
  return Object.fromEntries(Object.entries(idx.boneMap).map(([c, n]) => [c, byName[norm(n)]]));
}
/** Rotate the model so it faces +Z with its left side on +X (the canonical character frame), whatever the export convention. */
function orient(group, root, bones) {
  group.updateMatrixWorld(true);
  const l = bones.leftUpperArm, r = bones.rightUpperArm; if (!l || !r) return;
  const L = l.getWorldPosition(new THREE.Vector3()).sub(r.getWorldPosition(new THREE.Vector3())), f = new THREE.Vector3().crossVectors(L, new THREE.Vector3(0, 1, 0));
  root.parent.updateWorldMatrix(true, false); const local = f.transformDirection(root.parent.matrixWorld.clone().invert());
  if (local.z < 0) { root.rotation.y += Math.PI; group.updateMatrixWorld(true); }
}
function fitHeight(group, root, height) {
  group.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(root), h = b.max.y - b.min.y || 1;
  const s = height / h; group.scale.setScalar(s); root.position.y -= b.min.y; group.updateMatrixWorld(true); return s;
}
function prepMeshes(root) {
  root.traverse((o) => {
    if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) { m.envMapIntensity = 0.6; patchMaterial(m); }
  });
}
const base = (entry) => ({ kind: entry.kind, entry, look: {}, group: new THREE.Group(), loading: [], height: entry.height, credit: entry.by, lookTarget: null, setLook() { return this; }, setSpeaking() {}, dispose() {} });

export async function createVRM(entry) {
  const ch = base(entry), gltf = await vrmLoader.parseAsync(await bufferFor(entry), ''), vrm = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene); VRMUtils.combineSkeletons?.(gltf.scene); VRMUtils.rotateVRM0(vrm);
  const root = vrm.scene; ch.group.add(root); ch.vrm = vrm; prepMeshes(root);
  const names = Object.keys(new Rig(root, {}).joints); void names;
  const bones = {}; for (const n of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
    ...['left', 'right'].flatMap((s) => Object.entries(CANON_FINGERS).flatMap(([f, segs]) => segs.map((g) => `${s}${f}${g}`)))]) bones[n] = vrm.humanoid.getNormalizedBoneNode(n);
  const rig = new Rig(root, bones), anim = new Animator(rig); ch.animator = anim;
  fitHeight(ch.group, root, entry.height || 1.6);
  const eye = new THREE.Object3D(); root.parent.add(eye); if (vrm.lookAt) vrm.lookAt.target = eye;
  let blink = 2;
  ch.update = (dt, { moving = false, lookAt = null } = {}) => {
    const t = ch.lookTarget || lookAt; if (t) eye.position.copy(ch.group.worldToLocal(t.clone())); else eye.position.set(0, entry.height * 0.9 / ch.group.scale.y, 3);
    anim.update(dt, { moving, lookAt: t, hipScale: 1 });
    blink -= dt; vrm.expressionManager?.setValue('blink', blink < 0.15 ? Math.sin(Math.max(0, blink) / 0.15 * Math.PI) : 0); if (blink < 0) blink = 2 + Math.random() * 4;
    vrm.expressionManager?.setValue('aa', anim.speaking > 0 ? 0.35 + 0.3 * Math.sin(anim.t * 14) : 0);
    vrm.update(dt);
  };
  ch.setSpeaking = (s) => { anim.speaking = s; };
  ch.dispose = () => { VRMUtils.deepDispose(root); };
  return ch;
}

export async function createHumanoid(entry) {
  const ch = base(entry), gltf = await parseGLB(entry), root = skClone(gltf.scene); ch.group.add(root); prepMeshes(root);
  const bones = await towerOrMixamoBones(root, entry.rig || 'tower'), found = Object.values(bones).filter(Boolean).length;
  if (found < 15) throw new Error(`Skeleton not recognised as a ${entry.rig || 'tower'} humanoid (${found} of ${Object.keys(bones).length} bones matched).`);
  orient(ch.group, root, bones);
  const rig = new Rig(root, bones), anim = new Animator(rig); ch.animator = anim; ch.rigMatch = found;
  fitHeight(ch.group, root, entry.height || 1.75);
  ch.update = (dt, { moving = false, lookAt = null } = {}) => anim.update(dt, { moving, lookAt: ch.lookTarget || lookAt });
  ch.setSpeaking = (s) => { anim.speaking = s; };
  return ch;
}

export async function createGLB(entry) {
  const ch = base(entry), gltf = await parseGLB(entry), root = skClone(gltf.scene); ch.group.add(root); prepMeshes(root);
  const mixer = new THREE.AnimationMixer(root), by = Object.fromEntries(gltf.animations.map((a) => [a.name, a])), map = entry.clips || {};
  const act = (n) => by[map[n]] && mixer.clipAction(by[map[n]]);
  let cur = null; fitHeight(ch.group, root, entry.height || 1.5);
  ch.clips = Object.keys(by);
  ch.play = (n) => { const a = act(n) || mixer.clipAction(by[n] || gltf.animations[0]); if (cur === a) return; a.reset().fadeIn(0.25).play(); cur?.fadeOut(0.25); cur = a; };
  ch.emote = (n) => { const a = by[n] && mixer.clipAction(by[n]); if (!a) return; a.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.15).play(); a.clampWhenFinished = false; };
  ch.update = (dt, { moving = false, lookAt = null } = {}) => { ch.play(moving ? 'walk' : 'idle'); mixer.update(dt); const head = ch.headBone ||= root.getObjectByName('Head') || root.getObjectByName('head'); void head; };
  ch.play('idle'); return ch;
}
