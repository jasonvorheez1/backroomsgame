// VisualWorks + WorldWorks + GrabWorks: the first-person 3D viewport. It reads and writes the same state as the MUD panel.
import * as THREE from 'three';
import { S, save, size, canFly, canGrasp, stat, ab } from './rpg.js';
import { LOCATIONS } from './data/world.js';
import { NPCS, ENTITIES } from './data/cast.js';
import { ITEMS } from './data/rules.js';
import { W, exitsHere, npcsHere, aloneHere, isSandbox } from './engine.js';
import { net } from './net.js';
import { generate, LAYOUT } from './gen.js';
import { PROPS, buildProp } from './props.js';
import { VW } from './visualworks/index.js';
import { AW } from './audioworks/index.js';
import { createPerson } from './people.js';
import { assignments } from './characters/catalog.js';
import { personBlob } from './visualworks/lighting.js';
import { bodyAudio } from './audioworks/catalog.js';
import { surfacesAt } from './architecture.js';
import { patchMaterial } from './visualworks/shader.js';
import { ceilingAbove, floorBand, onSlab, spatialLinkAt, supportBelow, supportsTraversal } from './architecture.js';
import { levelProfile } from './lore.js';
import { CONNECTION_LABELS, walkRoute, walkToConnection } from './vertical.js';

const PI = Math.PI;
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.03, 60);
camera.rotation.order = 'YXZ';
scene.add(camera);
const amb = new THREE.HemisphereLight(0xffffff, 0x404030, 0.15);
scene.add(amb);
VW.init(renderer, scene, (force) => { if (force) lw = 0; resize(); });

export const view = { onTarget: null, onExit: null, onEnterNote: null, locked: () => false };
let G = null; // generated static level
let dyn = null; // dynamic layer
let dynCols = [];
let built = null, exitSig = '';
const P = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, fly: 0, crouch: false, eye: 1.6, auto: null, exitCooldown: 0 };
const keys = {};
const npcSprites = [];
const people = new Map();
let hoverClock = 0;
addEventListener('cw-assign', (e) => { if (e.detail.who !== 'me') { people.delete(e.detail.who); if (G) sync(); } });
let entitySprite = null, heldMesh = null, notesGroup = null, shake = 0;
let elevation = '', liftTask = null, verticalMotion = null;
let trail = [];

const texLoader = new THREE.TextureLoader();
const spriteTex = {};
function spriteMat(url) {
  const t = spriteTex[url] ||= (() => { const x = texLoader.load(url); x.colorSpace = THREE.SRGBColorSpace; return x; })();
  return patchMaterial(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, metalness: 0, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
}
function billboard(url, h, aspect) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(h * aspect, h), spriteMat(url));
  m.geometry.translate(0, h / 2, 0);
  return m;
}
function smilerMesh() {
  const g = new THREE.Group();
  const glow = new THREE.MeshBasicMaterial({ color: 0xf9f0c6, fog: false });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 9, 7), glow);
    eye.position.set(side * 0.17, 1.62, 0); eye.scale.set(1.4, 0.68, 0.4);
    eye.rotation.z = side * 0.25; g.add(eye);
  }
  for (let i = -8; i <= 8; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022 + Math.cos(i * 2) ** 2 * 0.018, 0.018), glow);
    tooth.position.set(i * 0.033, 1.4 + i * i * 0.0017, 0);
    tooth.rotation.z = i * 0.07; g.add(tooth);
  }
  return g;
}
const SPRITE_ASPECT = { theo: 193 / 640, arthur: 255 / 640, rosa: 221 / 640, kade: 197 / 640, hound: 401 / 640, skinstealer: 217 / 640 };

function tag(obj, target) { obj.traverse((o) => { o.userData.target = target; }); return obj; }

// ── building ──
function exitOpen(locId) {
  const exits = locId === S.loc ? exitsHere() : [];
  return (dir) => exits.some((e) => e.dir === dir && !e.locked);
}

const blackedOut = () => (S.loc === 'l2_utility' && W.flag('utility_blackout')) || (S.loc === 'testroom' && W.flag('test_blackout'));
const generationSignature = (open) => `${open.join()}/${blackedOut()}`;

export function build() {
  const locId = S.loc, loc = LOCATIONS[locId];
  if (!LAYOUT[locId]) return;
  if (G) { scene.remove(G.group); disposeTree(G.group); }
  G = generate(locId, loc, exitOpen(locId), { visits: S.lore.visits[locId], blackout: blackedOut() });
  if (G.architecture?.lift) {
    G.architecture.lift.y = S.vertical?.[locId]?.lift ?? 0;
    G.volumeMeshes.car.position.y = G.architecture.lift.y;
  }
  scene.add(G.group);
  scene.fog = new THREE.FogExp2(G.fog, G.fogD);
  scene.background = new THREE.Color(G.fog);
  amb.color.set(G.amb); amb.intensity = G.ambI * 0.28;
  VW.enterLevel(G, loc, vwState());
  AW.enterLevel({ G, loc, roomId: locId, locations: LOCATIONS, presetName: VW.presetName(loc.level), blackout: blackedOut(),
    surfaceUnder: (x, z, y) => surfacesAt(G.architecture, x, z).filter((q) => q.y <= y).sort((a, b) => b.y - a.y)[0], flooded: () => VW.conditions().flood });
  built = locId;
  exitSig = generationSignature(G.exits.map((e) => e.open));
  spawn();
  sync();
}

let doorWas = null;
AW.voice.locate = (id) => { const sp = npcSprites.find((q) => q.userData.target?.id === id); return sp ? { x: sp.position.x, y: sp.position.y + 1.5, z: sp.position.z, room: S.loc } : null; };
const vwState = () => ({ blackout: blackedOut(), generatorOn: W.shared('generator') });

function spawn() {
  const loc = LOCATIONS[S.loc];
  const from = loc.exits.find((e) => e.to === S.entryFrom);
  const ex = from && G.exits.find((e) => e.dir === from.dir);
  P.y = 0;
  if (ex) {
    P.x = ex.x + ex.nx * 1.4; P.z = ex.z + ex.nz * 1.4;
    P.yaw = Math.atan2(-ex.nx, -ex.nz); P.pitch = 0;
  } else if (S.pos?.loc === S.loc && (!G.architecture || Number.isFinite(S.pos.y))) {
    Object.assign(P, { x: S.pos.x, y: S.pos.y || 0, z: S.pos.z, yaw: S.pos.yaw });
  } else { P.x = 0; P.z = G.architecture ? 10.4 : 0; P.yaw = 0; P.pitch = 0; }
  S.entryFrom = null;
  P.exitCooldown = 0.8; P.auto = null; P.fly = 0; P.vy = 0;
  liftTask = null; verticalMotion = null; elevation = ''; trail = [];
  P.eye = P.y + Math.min(size().eye, ceilingAbove(G.architecture, P.x, P.z, P.y, G.H) - P.y - 0.24);
  rememberPosition();
}

function disposeTree(o) { o.traverse((c) => { c.geometry?.dispose?.(); }); }

function stateFor(objId) {
  const k = (a) => `${S.loc}.${objId}.${a}`;
  return { done: (a) => !!S.done[k(a)], flag: W.flag, shared: W.shared, cooldown: (a) => (S.cooldowns[k(a)] || 0) > S.time };
}

// Rebuild everything that state can change: objects, people, grabbables, drops, notes, held item.
export function sync() {
  if (!G) return;
  if (built !== S.loc) return build();
  const isOpen = exitOpen(S.loc);
  const sig = generationSignature(G.exits.map((e) => isOpen(e.dir)));
  if (sig !== exitSig) {
    rememberPosition();
    const pitch = P.pitch;
    build();
    P.pitch = pitch;
    return;
  }
  for (const sp of npcSprites) { const pr = sp.userData.person; if (pr) sp.remove(pr.group); }
  if (dyn) { G.group.remove(dyn); disposeTree(dyn); }
  dyn = new THREE.Group(); dynCols = [];
  const loc = LOCATIONS[S.loc], L = LAYOUT[S.loc];
  const moved = S.props[S.loc] || {};
  for (const o of loc.objects) {
    const a = L.objects?.[o.id]; if (!a) continue;
    if (o.id === 'eastwall' && W.flag('found_flicker')) continue;
    if (o.id === 'bottle' && S.done[`${S.loc}.bottle.take`]) continue;
    const mv = moved[o.id];
    if (mv?.gone || (S.held && S.held.loc === S.loc && S.held.id === o.id)) continue;
    const m = buildProp(a.kind, stateFor(o.id));
    const y = mv?.y ?? (a.y === 'ceil' ? G.H - 0.03 : a.y || 0);
    m.position.set(mv?.x ?? a.x, y, mv?.z ?? a.z);
    m.rotation.y = mv?.rot ?? a.rot ?? 0;
    if (a.kind === 'generator') m.userData.gen = true;
    dyn.add(tag(m, { type: 'obj', id: o.id, grab: !!a.grab, kind: a.kind }));
    if (a.solid && !mv) dynCols.push({ ...aabb(a.x, a.z, ...(Math.abs(Math.sin(a.rot || 0)) > 0.5 ? [a.solid[1], a.solid[0]] : a.solid)), minY: y, maxY: y + 1.16 });
  }
  // closed doors block their doorway
  for (const e of G.exits) if (!e.open && e.dir === 'through the door') dynCols.push(aabb(e.x, e.z, e.nx ? 0.3 : 1.6, e.nx ? 1.6 : 0.3));
  // free grabbables (procedural clutter + things carried in)
  const items = G.grabbables.map((c) => ({ ...c, ...(moved[c.id] || {}) }));
  for (const [id, v] of Object.entries(moved)) if (v.kind && !G.grabbables.find((c) => c.id === id) && !loc.objects.find((o) => o.id === id)) items.push({ id, ...v });
  for (const c of items) {
    if (c.gone || (S.held && S.held.loc === S.loc && S.held.id === c.id)) continue;
    const m = buildProp(c.kind, {}); m.position.set(c.x, c.y || 0, c.z); m.rotation.y = c.rot || 0;
    markFalling(m, c);
    if (c.platform === 'lift') m.userData.platformObject = c;
    dyn.add(tag(m, { type: 'grab', id: c.id, kind: c.kind }));
    if (c.kind === 'drum') dynCols.push({ ...aabb(c.x, c.z, 0.6, 0.6), minY: c.y || 0, maxY: (c.y || 0) + 0.9 });
  }
  // dropped inventory items
  (S.drops[S.loc] || []).forEach((d, i) => {
    const m = buildProp(/water/.test(d.id) ? 'bottle' : 'item', {}); m.position.set(d.x, d.y || 0, d.z);
    markFalling(m, d);
    if (d.platform === 'lift') m.userData.platformObject = d;
    dyn.add(tag(m, { type: 'drop', index: i, name: ITEMS[d.id]?.name }));
  });
  // people
  npcSprites.length = 0;
  for (const id of npcsHere()) {
    const pos = S.companion === id ? companionSpot() : L.npcs?.[id] || [1, 1];
    const s = NPCS[id].look ? new THREE.Group() : billboard(`img/npc/${id}.png`, id === 'arthur' ? 1.8 : 1.72, SPRITE_ASPECT[id]);
    if (NPCS[id].look) {
      const target = { type: 'npc', id };
      const entry = people.get(id) || people.set(id, createPerson(assignments()[id] ? { model: assignments()[id] } : NPCS[id].look).then((p) => { p.group.traverse((o) => { o.userData.target = target; }); return p; })).get(id);
      s.userData.pending = entry;
      entry.then((p) => { s.userData.person = p; s.add(p.group); s.add(personBlob()); s.userData.pending = null; }).catch((e) => console.warn('person', id, e));
    }
    s.position.set(pos[0], S.companion === id ? P.y : 0, pos[1]);
    s.userData.companion = S.companion === id;
    dyn.add(tag(s, { type: 'npc', id })); npcSprites.push(s);
  }
  // messages written by other wanderers
  notesGroup = new THREE.Group();
  const notes = aloneHere() || isSandbox() ? S.lore.notes[S.loc] || [] : net.notesAt(S.loc);
  for (const n of notes) notesGroup.add(noteMesh(n));
  dyn.add(notesGroup);
  G.group.add(dyn);
  VW.finalizeShadows(dyn);
  VW.syncState(loc, vwState());
  { const d = W.flag('door_open'); if (doorWas !== null && d !== doorWas && built === S.loc) { const a = L.objects?.door || Object.values(L.objects || {}).find((q) => q.kind === 'wooddoor'); AW.event('door', { kind: 'wooddoor', open: d, pos: a ? { x: a.x, y: 1, z: a.z } : { x: 0, y: 1, z: 0 }, room: S.loc }); } doorWas = d; }
  AW.syncEmitters(loc.objects.filter((o) => L.objects?.[o.id]).map((o) => { const a = L.objects[o.id], mv = moved[o.id]; return { kind: a.kind, x: mv?.x ?? a.x, y: mv?.y ?? (a.y === 'ceil' ? 0 : a.y || 0), z: mv?.z ?? a.z, state: stateFor(o.id) }; }));
  setHeld();
}

function companionSpot() { return [P.x + Math.sin(P.yaw + 2.4) * 1.4, P.z + Math.cos(P.yaw + 2.4) * 1.4]; }
const aabb = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

function noteMesh(n) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(20,12,4,0.82)'; x.font = 'bold 34px "Courier New", monospace'; x.textAlign = 'center';
  const words = n.text.split(' '); const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).length > 22) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  lines.push(cur);
  lines.slice(0, 5).forEach((l, i) => { x.save(); x.translate(256, 50 + i * 42); x.rotate((Math.sin(n.id * 7 + i) * 0.04)); x.fillText(l, 0, 0); x.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false }));
  const L = LAYOUT[S.loc];
  const h = ((n.id || 1) * 2654435761) >>> 0;
  const side = h % 4, along = ((h >>> 3) % 1000) / 1000 - 0.5;
  const hw = L.w / 2 - 0.11, hd = L.d / 2 - 0.11;
  const pos = [[along * L.w * 0.8, -hd, 0], [along * L.w * 0.8, hd, PI], [hw, along * L.d * 0.8, -PI / 2], [-hw, along * L.d * 0.8, PI / 2]][side];
  m.position.set(pos[0], 1.45, pos[1]); m.rotation.y = pos[2];
  m.userData.target = { type: 'note', text: n.text, author: n.author };
  return m;
}

function setHeld() {
  if (heldMesh) { camera.remove(heldMesh); heldMesh = null; }
  if (!S.held) return;
  heldMesh = PROPS[S.held.kind].build({ done: () => false, flag: () => false, shared: () => false, cooldown: () => false });
  heldMesh.scale.setScalar(0.55);
  heldMesh.position.set(0.32, -0.55, -0.75); heldMesh.rotation.set(0.2, -0.5, 0);
  heldMesh.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.depthTest = false; o.material.fog = false; } o.renderOrder = 10; });
  camera.add(heldMesh);
}

// ── grabbing ──
export function grab(target) {
  if (S.held) return { ok: false, text: `Your ${graspTxt()} are already full.` };
  if (!canGrasp()) return { ok: false, text: 'You have nothing to hold it with.' };
  const kg = PROPS[target.kind]?.kg || 5;
  const limit = Math.max(2, stat('STR') * 4 + (size().str * 4));
  if (kg > limit) return { ok: false, text: `The ${PROPS[target.kind].name} is too heavy for your body to lift.` };
  S.held = { loc: S.loc, id: target.id, kind: target.kind };
  save(); sync();
  AW.event('grab', {});
  return { ok: true, text: `You pick up the ${PROPS[target.kind].name}.` };
}
const graspTxt = () => (S.profile.anatomy.grasp[0] || 'hands').replace('_', ' ');

export function dropHeld(throwing = false) {
  if (!S.held) return null;
  const h = S.held;
  const spot = dropPosition(throwing ? 3.8 : 0.95);
  if (h.loc !== S.loc) {
    ((S.props[h.loc] ||= {})[h.id] = { gone: true });
    const nid = `m${Date.now().toString(36)}`;
    (S.props[S.loc] ||= {})[nid] = { kind: h.kind, ...spot, rot: P.yaw };
  } else (S.props[S.loc] ||= {})[h.id] = { ...spot, rot: P.yaw, kind: h.kind };
  S.held = null; save(); sync();
  AW.event(throwing ? 'throw' : 'drop', { kind: h.kind, kg: PROPS[h.kind]?.kg, pos: { x: spot.x, y: spot.y || 0, z: spot.z }, room: S.loc });
  return `You ${throwing ? 'throw' : 'drop'} the ${PROPS[h.kind].name}.`;
}

export function dropPosition(distance = 0) {
  let x = P.x - Math.sin(P.yaw) * distance, z = P.z - Math.cos(P.yaw) * distance;
  if (!G?.architecture) return { x, y: 0, z };
  x = Math.max(-G.layout.w / 2 + 0.18, Math.min(G.layout.w / 2 - 0.18, x));
  z = Math.max(-G.layout.d / 2 + 0.18, Math.min(G.layout.d / 2 - 0.18, z));
  const from = P.y + Math.min(1.25, size().eye * 0.65);
  const landing = supportBelow(G.architecture, x, z, from + 0.02);
  const y = landing?.y ?? P.y;
  return { x, y, z, ...(landing?.kind === 'lift' ? { platform: 'lift' } : {}),
    ...(from - y > 0.4 ? { fallFrom: from, released: Date.now() } : {}) };
}

function markFalling(mesh, data) {
  if (data.released && Date.now() - data.released < 1800) mesh.userData.fall = data;
}

// ── entity in view during combat ──
export function showEntity(id) {
  if (entitySprite) { scene.remove(entitySprite); disposeTree(entitySprite); entitySprite = null; }
  if (!id) return;
  AW.event('creature', { entity: id, pos: { x: P.x - Math.sin(P.yaw) * 4, y: 1, z: P.z - Math.cos(P.yaw) * 4 }, room: S.loc });
  const E = ENTITIES[id];
  entitySprite = id === 'smiler' ? smilerMesh() : billboard(E.img, id === 'hound' ? 1.3 : 1.95, SPRITE_ASPECT[id]);
  const x = P.x - Math.sin(P.yaw) * 3.5, z = P.z - Math.cos(P.yaw) * 3.5;
  const ground = supportBelow(G?.architecture, x, z, P.y + 0.5)?.y ?? P.y;
  entitySprite.position.set(x, ground, z);
  entitySprite.userData.ground = ground;
  scene.add(entitySprite); shake = 0.4;
}

export function photograph() {
  if (!G) return;
  VW.render(scene, camera, 0.016, t);
  const image = canvas.toDataURL('image/jpeg', 0.85);
  if (image === 'data:,') return;
  const link = document.createElement('a');
  link.href = image;
  link.download = `field-photo-${S.loc}.jpg`;
  link.click();
  return true;
}

// ── text-command hooks ──
export function approach(target) {
  let pt = null;
  const L = LAYOUT[S.loc];
  if (target.npc) { const s = npcSprites.find((n) => n.userData.target.id === target.npc); if (s) pt = [s.position.x, s.position.z]; }
  if (target.obj) {
    const a = L.objects?.[target.obj], mv = S.props[S.loc]?.[target.obj];
    if (a && (!G.architecture || Math.abs(P.y - (mv?.y ?? a.y ?? 0)) < 0.85)) pt = [mv?.x ?? a.x, mv?.z ?? a.z];
  }
  if (target.exit) { const e = G.exits.find((x) => x.dir === target.exit); if (e) pt = [e.x - e.nx * 1.5, e.z - e.nz * 1.5]; }
  if (!pt) return false;
  P.auto = { x: pt[0], z: pt[1], t: 5, stop: target.exit ? 0 : 1.2 };
  return true;
}

const at = ([y, x, z]) => ({ x, y, z });
const waypoint = ([x, y, z]) => ({ x, y, z });
function walkThrough(points, done) {
  P.auto = { ...points[0], t: 40, stop: 0.06, points, next: 1, done };
  P.turn = null;
}

export function navigateVertical(kind, direction) {
  const plan = G?.architecture;
  if (!plan || !Object.hasOwn(CONNECTION_LABELS, kind)) return 'There is no such connection here.';
  if (!supportsTraversal(kind, S.profile, canFly(), canGrasp())) return 'Your body cannot use that connection. Try a ramp or the lift.';
  if (verticalMotion || liftTask) return 'Finish the current crossing first.';
  const band = floorBand(P.y), up = direction ? direction === 'up' : band !== 'Catwalk';
  if (kind === 'stairs' || kind === 'ramp') {
    const points = walkRoute(plan, P, kind, direction);
    if (!points) return 'That connection does not lead from this elevation.';
    walkThrough(points);
    return null;
  }
  if (kind === 'flight') {
    const goal = up ? { x: 3.5, y: 3.05, z: -3.7 } : { x: 3.5, y: 0, z: -3.7 };
    const middle = { x: 1.8, y: P.y, z: -3.7 };
    const high = { ...middle, y: up ? 3.31 : 0.25 };
    startVerticalMotion([middle, high, goal], 1.7, 'flight');
    return null;
  }
  if (band === 'Lower service trench' || P.y < -0.3 || (up ? band === 'Catwalk' : band !== 'Catwalk')) {
    return 'That connection does not lead from this elevation.';
  }
  if (kind === 'ladder') {
    const bottom = waypoint(plan.ladder.foot), top = waypoint(plan.ladder.head);
    const start = up ? bottom : top, end = up ? top : bottom;
    walkThrough(walkToConnection(P, start, band), () => {
      const climb = { x: start.x + (up ? 0.19 : -0.86), y: start.y, z: start.z };
      startVerticalMotion([climb, { ...climb, y: end.y }, end], 1.1);
    });
    return null;
  }
  const stops = plan.lift.stops.map(at);
  const from = stops[up ? 0 : 1], to = stops[up ? 1 : 0];
  walkThrough(walkToConnection(P, from, band), () => { liftTask = { stage: 'call', from, to }; });
  return null;
}

function startVerticalMotion(points, speed, kind = 'ladder') {
  P.auto = null;
  verticalMotion = { points, speed, kind };
}

function tickVerticalMotion(dt) {
  const motion = verticalMotion;
  if (!motion) return false;
  const goal = motion.points[0];
  const dx = goal.x - P.x, dy = goal.y - P.y, dz = goal.z - P.z;
  const distance = Math.hypot(dx, dy, dz);
  const step = Math.min(1, dt * motion.speed / Math.max(distance, 0.001));
  P.x += dx * step; P.y += dy * step; P.z += dz * step;
  if (distance < 0.035) motion.points.shift();
  if (!motion.points.length) { verticalMotion = null; rememberPosition(); save(); }
  return true;
}

function tickLift(dt) {
  const lift = G.architecture?.lift;
  if (!lift) return;
  const car = G.volumeMeshes.car;
  const task = liftTask;
  if (task && task.stage !== 'board') {
    const target = task.stage === 'call' ? task.from.y : task.to.y;
    const dy = target - lift.y;
    const delta = Math.sign(dy) * Math.min(Math.abs(dy), dt * 0.83);
    if (onSlab(lift, P.x, P.z) && Math.abs(P.y - lift.y) < 0.13) P.y += delta;
    lift.y += delta;
    for (const data of [...(S.drops[S.loc] || []), ...Object.values(S.props[S.loc] || {})]) {
      if (data.platform === 'lift') data.y = lift.y;
    }
    if (Math.abs(dy) < 0.003) {
      if (task.stage === 'call') {
        task.stage = 'board';
        walkThrough([{ x: (lift.minX + lift.maxX) / 2, z: (lift.minZ + lift.maxZ) / 2 }], () => { task.stage = 'travel'; });
      } else {
        liftTask = null;
        walkThrough([task.to], () => { rememberPosition(); save(); });
      }
      (S.vertical[S.loc] ||= {}).lift = target;
      save();
    }
  }
  car.position.y = lift.y;
  for (const beam of car.children) if (beam.userData.gate) beam.visible = lift.y < 2.97;
}
export function look(dir) {
  const d = { up: [0, 0.9], down: [0, -0.9], left: [0.8, 0], right: [-0.8, 0], behind: [PI, 0], ahead: [0, 0] }[dir];
  if (!d) return false;
  P.turn = { yaw: P.yaw + d[0], pitch: dir === 'up' || dir === 'down' ? d[1] : 0, t: 0 };
  return true;
}
export function face(npcId) {
  const s = npcSprites.find((n) => n.userData.target.id === npcId); if (!s) return;
  P.turn = { yaw: Math.atan2(-(s.position.x - P.x), -(s.position.z - P.z)), pitch: 0.05, t: 0 };
}

// ── input ──
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
  P.yaw -= dx * 0.005; P.pitch = Math.max(-1.35, Math.min(1.35, P.pitch - dy * 0.005)); P.turn = null;
});
canvas.addEventListener('pointerup', (e) => {
  const d = drag; drag = null;
  if (d && d.moved < 6) pick(e.clientX, e.clientY);
});
addEventListener('keydown', (e) => {
  if (blocked(e)) return;
  keys[e.code] = true;
  if (e.code === 'KeyE') { const r = canvas.getBoundingClientRect(); pick(r.left + r.width / 2, r.top + r.height / 2, true); }
  if (e.code === 'KeyG' && S.held) view.onTarget?.({ type: 'drop-held', throwing: e.shiftKey });
  if (e.code === 'KeyC' && !canFly()) P.crouch = !P.crouch;
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const blocked = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || view.locked();

const ray = new THREE.Raycaster();
function pick(cx, cy, center, hover) {
  if (!G || view.locked()) { if (hover) view.onHover?.(null); return; }
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
  const hits = ray.intersectObjects(G.group.children, true);
  for (const h of hits) {
    const t = h.object.userData.target;
    if (!t) {
      if (h.distance < 1.5 || G.architecture && !h.object.material?.transparent) break;
      continue;
    }
    const reach = t.type === 'npc' ? 7 : t.type === 'note' ? 6 : ab('telekinesis') && ['drop', 'grab', 'obj'].includes(t.type) ? 10 : 4.5;
    if (hover) { view.onHover?.(h.distance > reach ? null : t); return; }
    if (h.distance > reach) { view.onTarget?.({ type: 'far', name: t.id || t.name }, cx, cy); return; }
    view.onTarget?.(t, cx, cy, center);
    return;
  }
  if (hover) return view.onHover?.(null);
  if (center && S.held) view.onTarget?.({ type: 'drop-held' });
}

// ── movement & collision ──
function collide(nx, nz, r, y) {
  for (const c of [...G.colliders, ...dynCols]) {
    if (G.architecture && c.minY !== undefined && (y >= c.maxY || y + size().eye * 0.54 < c.minY)) continue;
    if (nx + r > c.minX && nx - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) return true;
  }
  for (const c of G.volumeMeshes?.colliders || []) {
    const [ax, ay, az] = c.a, [bx, by, bz] = c.b;
    const dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((nx - ax) * dx + (nz - az) * dz) / (dx * dx + dz * dz)));
    const base = ay + (by - ay) * t;
    const tiny = size().eye < 0.5 && c.height < 1.1 && c.padding < 0.05;
    if (tiny || y >= base + c.height || y + size().eye * 0.64 < base + 0.03) continue;
    if (Math.hypot(nx - ax - dx * t, nz - az - dz * t) < r + c.padding) return true;
  }
  if (G.architecture && ceilingAbove(G.architecture, nx, nz, y, G.H) - y < Math.min(0.85, size().eye * 0.68)) return true;
  const lift = G.architecture?.lift;
  if (lift && Math.abs(lift.y - y) > 0.26 && y > -0.31 && onSlab(lift, nx, nz, -0.06)) return true;
  return false;
}
function move(dx, dz, r) {
  const tryMove = (x, z) => {
    const step = supportBelow(G.architecture, x, z, P.y + 0.24);
    if (['stairs', 'escalator'].includes(step?.kind) && step.y > P.y + 0.005 && !supportsTraversal(step.kind, S.profile, canFly(), canGrasp())) return;
    const y = Math.max(P.y, step?.y ?? P.y);
    if (!collide(x, z, r, y)) { P.x = x; P.z = z; }
  };
  tryMove(P.x + dx, P.z);
  tryMove(P.x, P.z + dz);
}

function checkExits() {
  if (P.exitCooldown > 0 || G.architecture && Math.abs(P.y) > 0.45) return;
  for (const e of G.exits) {
    if (!e.open) continue;
    const depth = -((P.x - e.x) * e.nx + (P.z - e.z) * e.nz);
    const lat = Math.abs(e.nx ? P.z - e.z : P.x - e.x);
    if (depth > 0.45 && lat < 0.9) { P.exitCooldown = 2; P.auto = null; view.onExit?.(e.dir); return; }
  }
}

function rememberPosition() {
  S.pos = { loc: S.loc, x: +P.x.toFixed(2), y: +P.y.toFixed(3), z: +P.z.toFixed(2), yaw: +P.yaw.toFixed(2) };
}

function settleHeight(dt, flight) {
  if (!G.architecture) return;
  const foot = supportBelow(G.architecture, P.x, P.z, P.y + 0.24);
  if (flight) {
    const ceiling = ceilingAbove(G.architecture, P.x, P.z, P.y, G.H);
    P.y = Math.max(foot?.y ?? G.architecture.bottom, Math.min(ceiling - Math.min(size().eye, 1.55) - 0.2, P.y + flight * dt * 1.7));
    P.vy = 0;
    P.fly = P.y > (foot?.y ?? G.architecture.bottom) + 0.2 ? 1 : 0;
    return;
  }
  if (P.fly) return;
  if (foot && foot.y >= P.y - 0.22) {
    if (P.vy < -5.2) view.onLand?.(P.vy);
    if (P.vy < -2.5) AW.event('land', { speed: -P.vy, P, material: AW.floorUnder({ x: P.x, y: foot.y, z: P.z }) });
    P.y = foot.y;
    P.vy = 0;
    return;
  }
  P.vy -= dt * 9.8;
  P.y = Math.max(foot?.y ?? G.architecture.bottom, P.y + P.vy * dt);
}

let last = performance.now(), t = 0, stoopWarned = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  if (!G || !S || canvas.offsetParent === null) return;
  resize();
  const sz = size();
  const r = sz.eye < 0.5 ? 0.12 : sz.eye > 2.2 ? 0.45 : 0.28;
  const speed = (keys.ShiftLeft || keys.ShiftRight ? 4.2 : 2.4) * (sz.eye < 0.5 ? 0.6 : sz.eye < 1 ? 0.85 : sz.eye > 2.2 ? 1.1 : 1) * (P.crouch ? 0.5 : 1);
  let f = 0, s = 0, flight = 0;
  if (!view.locked()) {
    if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyA) s -= 1; if (keys.KeyD) s += 1;
    if (keys.ArrowLeft) P.yaw += dt * 2; if (keys.ArrowRight) P.yaw -= dt * 2;
    if (canFly()) {
      if (G.architecture) flight = Number(!!keys.Space) - Number(!!keys.KeyC);
      else {
        if (keys.Space) P.fly = Math.max(0, Math.min(G.H - sz.eye - 0.25, P.fly + dt * 1.5));
        if (keys.KeyC) P.fly = Math.max(0, P.fly - dt * 1.5);
      }
    }
  }
  const climbing = tickVerticalMotion(dt);
  tickLift(dt);
  if (!climbing && (f || s)) {
    P.auto = null;
    if (liftTask?.stage === 'board') liftTask = null;
    const len = Math.hypot(f, s);
    move(((-Math.sin(P.yaw) * f + Math.cos(P.yaw) * s) / len) * speed * dt, ((-Math.cos(P.yaw) * f - Math.sin(P.yaw) * s) / len) * speed * dt, r);
  } else if (!climbing && P.auto && !view.locked()) {
    const job = P.auto, dx = job.x - P.x, dz = job.z - P.z, d = Math.hypot(dx, dz);
    job.t -= dt;
    if (job.t <= 0) {
      P.auto = null;
      if (liftTask?.stage === 'board') liftTask = null;
      if (job.points) view.onNavigationBlocked?.();
    } else if (d <= job.stop + 0.05) {
      if (job.points?.[job.next]) Object.assign(job, job.points[job.next++]);
      else { P.auto = null; job.done?.(); }
    }
    else {
      P.yaw += (((Math.atan2(-dx, -dz) - P.yaw + PI * 3) % (PI * 2)) - PI) * Math.min(1, dt * 5);
      move((dx / d) * 2.4 * dt, (dz / d) * 2.4 * dt, r);
    }
  }
  if (!climbing) settleHeight(dt, flight);
  if (G.architecture && !climbing && !view.locked()) {
    const tread = supportBelow(G.architecture, P.x, P.z, P.y + 0.15);
    if (tread?.kind === 'escalator' && tread.run.beltSpeed && Math.abs(P.y - tread.y) < 0.13) {
      move(tread.segment.dx * tread.run.beltSpeed * dt, tread.segment.dz * tread.run.beltSpeed * dt, r);
    }
    const link = P.exitCooldown <= 0 && spatialLinkAt(G.architecture, P, levelProfile(LOCATIONS[S.loc])?.approvedAnomalies || []);
    if (link) {
      Object.assign(P, link.destination);
      P.auto = null; P.vy = 0; P.exitCooldown = 1;
      view.onAnomaly?.(link);
    }
  }
  if (P.turn) {
    P.turn.t += dt * 2.5;
    const k = Math.min(1, dt * 6);
    P.yaw += (((P.turn.yaw - P.yaw + PI * 3) % (PI * 2)) - PI) * k;
    P.pitch += (P.turn.pitch - P.pitch) * k;
    if (P.turn.t > 1.2) P.turn = null;
  }
  P.exitCooldown -= dt;
  checkExits();
  { const moved = Math.hypot(P.x - (P.lx ?? P.x), P.z - (P.lz ?? P.z)); P.lx = P.x; P.lz = P.z;
    AW.step(dt, P, moved < 1 ? moved : 0, { flying: !!P.fly || verticalMotion?.kind === 'flight' || verticalMotion?.kind === 'climb', crouch: P.crouch, body: { ...bodyAudio(size()), armored: S.profile?.biology === 'mechanical' }, speed: Math.min(1.4, moved / Math.max(dt, 0.001) / 3) });
    AW.setLift(!!liftTask && liftTask.stage !== 'board', G.architecture?.lift ? { x: (G.architecture.lift.minX + G.architecture.lift.maxX) / 2, y: G.architecture.lift.y + 1, z: (G.architecture.lift.minZ + G.architecture.lift.maxZ) / 2 } : null); }

  // Smooth head motion on the continuous collision surface, independent of the visible stair risers.
  const roof = ceilingAbove(G.architecture, P.x, P.z, P.y, G.H);
  let eye = P.y + sz.eye * (P.crouch ? 0.55 : 1) + (G.architecture ? 0 : P.fly);
  if (eye > roof - 0.22) { eye = roof - 0.22; if (!stoopWarned) { stoopWarned = true; view.onStoop?.(); } }
  P.eye += (eye - P.eye) * Math.min(1, dt * 8);
  const bob = f || s || P.auto ? Math.sin(t * 9) * 0.025 * Math.min(1, sz.eye) : 0;
  shake = Math.max(0, shake - dt);
  camera.position.set(P.x + (Math.random() - 0.5) * shake * 0.1, P.eye + bob, P.z);
  camera.rotation.set(P.pitch, P.yaw, 0);

  // flicker, machinery, billboards
  for (const fl of G.flick) {
    if (Math.random() < 0.08) fl.on = Math.random() > 0.4;
    const on = fl.on !== false;
    fl.panel.material.emissiveIntensity = on ? (fl.base ?? 1) : 0.08;
    if (fl.wasOn !== undefined && fl.wasOn !== on && Math.hypot(fl.f.x - P.x, fl.f.z - P.z) < 9) AW.event('flicker', { pos: { x: fl.f.x, y: G.H - 0.1, z: fl.f.z }, room: S.loc });
    fl.wasOn = on;
    if (fl.light) fl.light.intensity = on ? (fl.light.userData.base ?? 6) : 0.4;
  }
  if (dyn) dyn.children.forEach((c) => {
    if (c.userData.gen && W.shared('generator')) c.position.x = (Math.random() - 0.5) * 0.01;
    const fall = c.userData.fall;
    if (fall) {
      const elapsed = (Date.now() - fall.released) / 1000;
      c.position.y = Math.max(fall.y, fall.fallFrom - 4.9 * elapsed ** 2);
      if (c.position.y <= fall.y) { delete c.userData.fall; AW.event('drop', { kind: c.userData.target?.kind || 'item', kg: 3, pos: { x: c.position.x, y: c.position.y, z: c.position.z }, room: S.loc }); }
    }
    if (!c.userData.fall && c.userData.platformObject) c.position.y = c.userData.platformObject.y;
  });
  for (const sp of npcSprites) {
    if (sp.userData.companion) {
      const target = trail[0];
      const [cx, cz] = target ? [target.x, target.z] : companionSpot();
      const y = target?.y ?? supportBelow(G.architecture, cx, cz, P.y + 0.32)?.y;
      if (y !== undefined && (target || Math.abs(y - P.y) < 0.8)) {
        sp.position.x += (cx - sp.position.x) * dt * 2; sp.position.z += (cz - sp.position.z) * dt * 2;
        sp.position.y += (y - sp.position.y) * Math.min(1, dt * 4);
      }
    }
    sp.rotation.y = Math.atan2(camera.position.x - sp.position.x, camera.position.z - sp.position.z);
    const pr = sp.userData.person;
    if (pr) { const u = sp.userData, sp_ = Math.hypot(sp.position.x - (u.lx ?? sp.position.x), sp.position.z - (u.lz ?? sp.position.z)) / Math.max(dt, 1e-3); u.lx = sp.position.x; u.lz = sp.position.z; const far = Math.hypot(sp.position.x - camera.position.x, sp.position.z - camera.position.z); u.lod = (u.lod || 0) + 1; if (far < 10 || u.lod % (far < 18 ? 3 : 8) === 0) pr.update(far < 10 ? dt : dt * (far < 18 ? 3 : 8), { moving: sp_ > 0.25, lookAt: camera.position }); pr.group.visible = far < 30; }
  }
  if (entitySprite) {
    entitySprite.rotation.y = Math.atan2(camera.position.x - entitySprite.position.x, camera.position.z - entitySprite.position.z);
    entitySprite.position.y = entitySprite.userData.ground + Math.sin(t * 3) * 0.02;
  }
  if (heldMesh) heldMesh.position.y = -0.55 + bob * 0.6;
  hoverClock += dt;
  if (hoverClock > 0.12) { hoverClock = 0; const r = canvas.getBoundingClientRect(); pick(r.left + r.width / 2, r.top + r.height / 2, true, true); }
  VW.update(dt, t, camera);
  VW.render(scene, camera, dt, t);
  view.onFrame?.(P, G);
  if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) {
    rememberPosition();
    if (G.architecture && S.companion && !P.fly && verticalMotion?.kind !== 'flight') {
      trail.push({ x: P.x, y: P.y, z: P.z });
      trail = trail.slice(-5);
    }
  }
  if (G.architecture && !verticalMotion && !liftTask && elevation !== floorBand(P.y)) {
    const next = floorBand(P.y);
    if (elevation) { rememberPosition(); save(); view.onElevation?.(next); }
    elevation = next;
  }
}
let lw = 0, lh = 0;
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (w === lw && h === lh) return;
  lw = w; lh = h; renderer.setSize(w, h, false); VW.resize(); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
}
requestAnimationFrame(frame);

export const player = P;
export const level = () => G;
