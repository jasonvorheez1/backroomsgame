// AnimationWorks: rig-agnostic humanoid animation.
//  * Clips are CharacterCreator's CC0 canonical clips: parent-relative rest deltas in the character frame (+X left, +Y up, +Z forward).
//  * A Rig maps canonical (VRM humanoid) joint names to any skeleton's bones and converts deltas with
//        local = restLocal * restWorld^-1 * delta * restWorld
//    so the character's own rest pose, bone roll and proportions are preserved — only rotations are written (no stretching).
//  * A procedural layer adds breathing, weight shifting, head/eye tracking and hand micro-motion on top.
import * as THREE from 'three';
import { fetchJSON } from './assets.js';
import { CC_BASE } from './catalog.js';

const Q = THREE.Quaternion, V3 = THREE.Vector3, _q = new Q(), _q2 = new Q();
const clipCache = new Map();
export function loadClip(name) {
  if (!clipCache.has(name)) clipCache.set(name, fetchJSON(`${CC_BASE}animations/${name}.json`).then((j) => {
    const joints = {}; for (const [k, arr] of Object.entries(j.joints)) { const f = new Float32Array(arr.length * 4); arr.forEach((q, i) => f.set(q, i * 4)); joints[k] = f; }
    const root = new Float32Array((j.root || []).length * 3); (j.root || []).forEach((p, i) => root.set(p, i * 3));
    return { name, frames: j.frames, fps: j.fps, loop: j.loop !== false, duration: j.duration, joints, root, hipHeight: j.body?.hipHeight || 0.8656, next: j.next };
  }));
  return clipCache.get(name);
}

function sample(clip, t, out, rootOut) {
  const n = clip.frames, fpos = clip.loop ? ((t * clip.fps) % n + n) % n : Math.min(t * clip.fps, n - 1), i0 = Math.floor(fpos), i1 = clip.loop ? (i0 + 1) % n : Math.min(i0 + 1, n - 1), k = fpos - i0;
  for (const [name, f] of Object.entries(clip.joints)) {
    const q = out.get(name) || out.set(name, new Q()).get(name);
    q.set(f[i0 * 4], f[i0 * 4 + 1], f[i0 * 4 + 2], f[i0 * 4 + 3]);
    _q.set(f[i1 * 4], f[i1 * 4 + 1], f[i1 * 4 + 2], f[i1 * 4 + 3]); q.slerp(_q, k);
  }
  if (clip.root.length) rootOut.set(clip.root[i0 * 3] * (1 - k) + clip.root[i1 * 3] * k, clip.root[i0 * 3 + 1] * (1 - k) + clip.root[i1 * 3 + 1] * k, clip.root[i0 * 3 + 2] * (1 - k) + clip.root[i1 * 3 + 2] * k);
}

/** Rig: canonical joint -> bone, with cached rest data. `root` is the object whose space is the character frame. */
export class Rig {
  constructor(root, bones) {
    this.root = root; this.joints = new Map();
    root.updateWorldMatrix(true, true);
    const rq = root.getWorldQuaternion(new Q()).invert(), wq = new Q();
    for (const [name, node] of Object.entries(bones)) {
      if (!node) continue;
      node.getWorldQuaternion(wq);
      const restWorld = rq.clone().multiply(wq);
      this.joints.set(name, { node, restLocal: node.quaternion.clone(), restWorld, restWorldInv: restWorld.clone().invert() });
    }
    const hips = this.joints.get('hips');
    if (hips) {
      const rp = root.worldToLocal(hips.node.getWorldPosition(new V3()));
      this.hipsHeight = Math.max(0.3, rp.y); this.hipsRest = hips.node.position.clone();
      const parent = hips.node.parent; parent?.updateWorldMatrix(true, false);
      const m = parent ? parent.matrixWorld.clone().invert().multiply(root.matrixWorld) : new THREE.Matrix4();
      const o = new V3().applyMatrix4(m); this.rootToHips = (v) => v.clone().applyMatrix4(m).sub(o);
    }
    this.headNode = this.joints.get('head')?.node;
    // Rest-pose matching: the canonical clips assume arms resting ~48 degrees below horizontal (A-pose). T-pose rigs (Mixamo, VRM,
    // Tower Unite) get a constant per-arm correction so clip deltas land on a natural, relaxed arm instead of a raised one.
    this.adjust = new Map();
    for (const [side, sx] of [['left', 1], ['right', -1]]) {
      const u = this.joints.get(`${side}UpperArm`), l = this.joints.get(`${side}LowerArm`); if (!u || !l) continue;
      const a = root.worldToLocal(u.node.getWorldPosition(new V3())), b = root.worldToLocal(l.node.getWorldPosition(new V3())), v = b.sub(a).normalize();
      const target = new V3(0.161 * sx, -0.1805, 0).normalize();
      if (v.angleTo(target) > 0.12) this.adjust.set(`${side}UpperArm`, new Q().setFromUnitVectors(v, target));
    }
  }
  has(n) { return this.joints.has(n); }
  apply(pose, rootOffset, hipScale = 1) {
    for (const [name, j] of this.joints) {
      let q = pose.get(name); const adj = this.adjust.get(name);
      if (!q && !adj) { j.node.quaternion.copy(j.restLocal); continue; }
      q = q ? (adj ? _q.copy(q).multiply(adj) : q) : adj;
      j.node.quaternion.copy(j.restLocal).multiply(j.restWorldInv).multiply(q).multiply(j.restWorld);
    }
    const hips = this.joints.get('hips');
    if (hips && rootOffset && this.rootToHips) hips.node.position.copy(this.hipsRest).add(this.rootToHips(rootOffset.clone().multiplyScalar(hipScale * this.hipsHeight / 0.8656)));
  }
  /** direction from head to a world point, in character frame */
  dirTo(worldPoint) {
    const head = this.root.worldToLocal(this.headNode.getWorldPosition(new V3())), p = this.root.worldToLocal(worldPoint.clone());
    return p.sub(head);
  }
}

const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'], SEG = ['Proximal', 'Intermediate', 'Distal'];
const clamp = THREE.MathUtils.clamp;

/** Plays clips on a Rig with crossfades and the procedural life layer. */
export class Animator {
  constructor(rig, { seed = Math.random() * 100 } = {}) {
    this.rig = rig; this.cur = null; this.prev = null; this.fade = 1; this.t = seed; this.pose = new Map(); this.poseB = new Map();
    this.root = new V3(); this.rootB = new V3(); this.state = 'idle'; this.want = 'idle'; this.variantAt = 6 + Math.random() * 8; this.look = { yaw: 0, pitch: 0 };
    this.seed = seed; this.fingerJoints = [...rig.joints.keys()].filter((k) => /Thumb|Index|Middle|Ring|Little/.test(k));
    this.weight = 0; this.pending = null; this.lookTarget = null; this.speaking = 0;
  }
  async play(name, fade = 0.3) {
    if (this.cur?.name === name || this.pending === name) return; this.pending = name;
    const clip = await loadClip(name).catch(() => null); if (this.pending !== name) return; this.pending = null; if (!clip) return;
    this.prev = this.cur ? { clip: this.cur.clip, t: this.cur.t, name: this.cur.name } : null; this.cur = { clip, t: 0, name }; this.fade = this.prev ? 0 : 1; this.fadeTime = fade;
  }
  update(dt, { moving = false, lookAt = null, hipScale = 1 } = {}) {
    this.t += dt;
    // choose clip: locomotion or idle with occasional variants
    if (moving) { this.play('walk'); this.variantAt = 6 + Math.random() * 8; }
    else {
      this.variantAt -= dt;
      if (this.cur && this.cur.name === 'walk') this.play('idle');
      else if (this.variantAt < 0) { this.play(['idle_breathe', 'idle_fidget', 'idle_look'][Math.floor(Math.random() * 3)]); this.variantAt = 7 + Math.random() * 9; this.returnAt = 4.5; }
      else if (!this.cur) this.play('idle');
      if (this.returnAt !== undefined && this.cur && this.cur.name.startsWith('idle_')) { this.returnAt -= dt; if (this.returnAt < 0) { this.returnAt = undefined; this.play('idle'); } }
    }
    if (!this.cur) return;
    const speed = this.cur.name === 'walk' ? 1.1 : 1;
    this.cur.t += dt * speed; if (this.prev) this.prev.t += dt * speed;
    sample(this.cur.clip, this.cur.t, this.pose, this.root);
    if (this.prev && this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeTime);
      sample(this.prev.clip, this.prev.t, this.poseB, this.rootB);
      const w = this.fade * this.fade * (3 - 2 * this.fade);
      for (const [k, q] of this.pose) { const b = this.poseB.get(k); if (b) q.copy(b).slerp(q, w); }
      this.root.lerpVectors(this.rootB, this.root, w);
    } else this.prev = null;
    this.procedural(dt, moving, lookAt);
    this.rig.apply(this.pose, this.root, hipScale);
  }
  add(name, x, y = 0, z = 0) { // multiply a small delta (euler, character frame) onto a joint of the current pose
    const q = this.pose.get(name); if (!q) return; _q2.setFromEuler(new THREE.Euler(x, y, z, 'XYZ')); q.multiply(_q2);
  }
  procedural(dt, moving, lookAt) {
    const t = this.t, s = this.seed, still = moving ? 0.25 : 1;
    // breathing: chest expands and rises slightly (~0.23 Hz), shoulders follow
    const br = Math.sin(t * 1.45 + s);
    this.add('chest', -0.012 * br, 0, 0); this.add('upperChest', -0.014 * br, 0, 0); this.add('leftShoulder', 0, 0, 0.012 * br); this.add('rightShoulder', 0, 0, -0.012 * br);
    // weight shift: slow hip roll with spine counter-lean, a gentle sway while standing
    const ws = Math.sin(t * 0.42 + s * 1.7) * still;
    this.add('hips', 0, 0.015 * ws, 0.035 * ws); this.add('spine', 0, 0, -0.025 * ws); this.add('chest', 0, 0, -0.012 * ws);
    // relaxed hands: tiny finger drift
    for (let i = 0; i < this.fingerJoints.length; i++) { const f = this.fingerJoints[i]; this.add(f, 0.04 * Math.sin(t * 0.7 + i * 1.3 + s), 0, 0); }
    // head and eyes track the target (player) inside a comfortable cone, otherwise settle back
    let ty = 0, tp = 0;
    if (lookAt && this.rig.headNode) {
      const d = this.rig.dirTo(lookAt), h = Math.hypot(d.x, d.z), yaw = Math.atan2(d.x, d.z), dist = d.length();
      if (dist < 9 && Math.abs(yaw) < 2.3) { ty = clamp(yaw, -1.15, 1.15); tp = clamp(Math.atan2(d.y, h), -0.5, 0.45) * -1; }
    }
    const k = 1 - Math.exp(-dt * 3.5);
    this.look.yaw += (ty - this.look.yaw) * k; this.look.pitch += (tp - this.look.pitch) * k;
    const jitter = Math.sin(t * 0.9 + s) * 0.02 * still;
    this.add('neck', this.look.pitch * 0.35, this.look.yaw * 0.4 + jitter, 0); this.add('head', this.look.pitch * 0.65, this.look.yaw * 0.6, 0);
    this.add('upperChest', 0, this.look.yaw * 0.12, 0);
    // speaking: jaw/head nods
    if (this.speaking > 0) { this.speaking -= dt; this.add('head', 0.025 * Math.sin(t * 7.3), 0, 0); }
  }
}
