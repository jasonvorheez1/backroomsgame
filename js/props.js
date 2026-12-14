// ObjectWorks: procedural meshes for world objects. Each builder reads live state so actions change what you see.
import * as THREE from 'three';
import { solid } from './visualworks/materials.js';
import { bevelBox, ground } from './visualworks/lighting.js';

// Props use shared PBR materials (kind = physical class) and cached bevelled geometry.
export function mat(color, opts = {}) { const { kind = 'painted', ...rest } = opts; return solid(kind, color, rest); }
export const box = (w, h, d, m) => new THREE.Mesh(bevelBox(w, h, d), m);
export const cyl = (r, h, m, seg = 12) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
const at = (o, x, y, z) => (o.position.set(x, y, z), o);
function group(...kids) { const g = new THREE.Group(); kids.forEach((k) => g.add(k)); return g; }

export function decal(r, color, opacity) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.01; return m;
}

// st: { done(actId), flag(k), shared(k), cooldown(actId) }
export const PROPS = {
  vending: { name: 'vending machine', build(st) {
    const on = st.flag('vending_power');
    const g = group(
      at(box(1.05, 1.95, 0.85, mat(0x6b1f1a)), 0, 0.975, 0),
      at(box(0.7, 1.3, 0.02, new THREE.MeshStandardMaterial({ color: on ? 0xfff2c0 : 0x445055, emissive: on ? 0xb8a070 : 0x050808, emissiveIntensity: 0.9, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.88 })), -0.1, 1.2, 0.43),
      at(box(0.22, 0.6, 0.03, mat(0x222222, { kind: 'plastic', emissive: on ? 0x226622 : 0 })), 0.38, 1.3, 0.43),
    );
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) g.add(at(cyl(0.035, 0.2, mat(0xd8cfa8, { kind: 'plastic' })), -0.35 + c * 0.17, 0.75 + r * 0.3, 0.3));
    if (on) { const l = new THREE.PointLight(0xffe2a0, 1.6, 4, 1.5); l.position.set(0, 1.3, 0.9); g.add(l); }
    return g;
  } },
  chair: { name: 'office chair', grab: true, kg: 12, weapon: { skill: 'melee', dmg: [7, 13], ap: 30 }, build() {
    const blk = mat(0x2a2b30, { kind: 'plastic' }), metal = mat(0x777777, { kind: 'metal' });
    const g = group(at(box(0.5, 0.08, 0.5, blk), 0, 0.48, 0), at(box(0.48, 0.55, 0.07, blk), 0, 0.82, -0.22), at(cyl(0.03, 0.4, metal), 0, 0.26, 0));
    for (let i = 0; i < 5; i++) { const leg = at(box(0.3, 0.03, 0.04, metal), 0, 0.05, 0); leg.rotation.y = (i / 5) * Math.PI * 2; leg.translateX(0.15); g.add(leg); }
    return g;
  } },
  desk: { name: 'desk', build(st) {
    const top = mat(0xcfc6b0, { kind: 'plastic' }), leg = mat(0x8a8a86, { kind: 'metal' });
    const g = group(at(box(1.4, 0.05, 0.7, top), 0, 0.74, 0), at(box(0.04, 0.72, 0.65, leg), -0.66, 0.37, 0), at(box(0.04, 0.72, 0.65, leg), 0.66, 0.37, 0));
    g.add(at(box(0.45, 0.14, 0.6, top), 0.42, 0.62, st.done('open') ? 0.35 : 0.02));
    return g;
  } },
  backpack: { name: 'backpack', grab: false, build(st) {
    const open = st.done('search');
    const b = at(box(0.36, open ? 0.18 : 0.45, 0.24, mat(0x4d5244, { kind: 'fabric' })), 0, open ? 0.09 : 0.22, 0);
    b.rotation.z = open ? 0 : 0.35;
    return group(b, at(box(0.3, 0.05, 0.1, mat(0x3b3f35, { kind: 'fabric' })), 0.05, 0.04, 0.15));
  } },
  outlet: { name: 'outlet', build() {
    const g = group(at(box(0.08, 0.12, 0.02, mat(0xeeeeee, { kind: 'plastic' })), 0, 0.3, 0.01));
    const s = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshBasicMaterial({ color: 0x110a05, transparent: true, opacity: 0.5, depthWrite: false }));
    s.position.set(0, 0.35, 0.005); g.add(s);
    return g;
  } },
  fixture: { name: 'flickering light', build() { return group(at(box(1.2, 0.04, 0.6, mat(0xffffff, { emissive: 0xfff6d8 })), 0, 0, 0)); } },
  carpetwet: { name: 'damp carpet', build() { return group(decal(1.2, 0x2a2210, 0.35), at(decal(0.6, 0x1a150a, 0.3), 0.6, 0.012, 0.4)); } },
  wallpatch: { name: 'wallpaper', build(st) {
    const g = group();
    if (st.done('tear')) g.add(at(box(0.5, 0.9, 0.01, mat(0x9a8a4a, { kind: 'paper' })), 0, 1.3, 0.01), at(box(0.45, 0.85, 0.012, mat(0xc8b36a, { kind: 'paper' })), 0.05, 1.32, 0.012));
    return g;
  } },
  footprints: { name: 'footprints', build() {
    const g = group();
    for (let i = 0; i < 14; i++) { const d = decal(0.09, 0x3a1608, 0.6); d.scale.set(1, 2, 1); d.position.set((i % 2 ? 0.18 : -0.1) + Math.sin(i) * 0.2, 0.012, 2 - i * 0.55); g.add(d); }
    return g;
  } },
  crackwall: { name: 'wall', build() {
    const g = group();
    for (let i = 0; i < 6; i++) { const c = at(box(0.02, 0.4 + Math.random() * 0.5, 0.01, mat(0x3a3220)), (Math.random() - 0.5) * 0.8, 1 + Math.random() * 0.8, 0.01); c.rotation.z = (Math.random() - 0.5) * 1.2; g.add(c); }
    return g;
  } },
  cutout: { name: 'service cutout', build(st) {
    const off = st.flag('utility_blackout');
    const lever = at(box(0.04, 0.13, 0.06, mat(0x834e31, { kind: 'wood' })), 0, 1.31, 0.085);
    lever.rotation.x = off ? -0.8 : 0.8;
    return group(at(box(0.24, 0.28, 0.1, mat(0x55534f, { kind: 'metal' })), 0, 1.31, 0), lever,
      at(box(0.045, 0.045, 0.03, mat(0x66452d, { kind: 'wood', emissive: off ? 0 : 0x8d5e20 })), 0.07, 1.4, 0.06));
  } },
  wooddoor: { name: 'door', build(st) {
    const open = st.flag('door_open');
    const pivot = group(at(box(1.0, 2.1, 0.07, mat(0x6b4a2c, { kind: 'wood' })), 0.5, 1.05, 0), at(cyl(0.03, 0.05, mat(0xb8a060, { kind: 'metal' })), 0.85, 1.0, 0.06));
    pivot.position.x = -0.5; pivot.rotation.y = open ? -1.6 : 0;
    const stain = at(decal(0.4, 0x2a1a0a, 0.35), 0, 0.012, 0.6);
    return group(pivot, stain);
  } },
  steeldoor: { name: 'maintenance door', build(st) {
    const g = group(at(box(1.1, 2.1, 0.08, mat(0x56605c, { kind: 'steel' })), 0, 1.05, 0), at(box(0.06, 0.2, 0.06, mat(0x8a5a30, { kind: 'steel' })), 0.42, 1.0, 0.07));
    if (st.flag('voices_resolved') && (st.shared('maint_barricaded') || st.done('barricade'))) {
      g.add(at(box(0.7, 0.6, 0.6, mat(0x8a6a40, { kind: 'wood' })), -0.2, 0.3, 0.5), at(box(0.6, 0.5, 0.5, mat(0x7a5a38, { kind: 'wood' })), 0.25, 0.85, 0.5));
      const pipe = at(cyl(0.04, 1.3, mat(0x666666, { kind: 'metal' })), 0, 1.0, 0.12); pipe.rotation.z = Math.PI / 2; g.add(pipe);
    }
    return g;
  } },
  bottle: { name: 'almond water', build() { return group(at(cyl(0.045, 0.24, solid('glass', 0xdfe8d8, { opacity: 0.45 })), 0, 0.12, 0), at(cyl(0.025, 0.04, mat(0x3070c0)), 0, 0.26, 0)); } },
  puddle: { name: 'puddle', build() {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), new THREE.MeshStandardMaterial({ color: 0x20262a, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.8 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.scale.set(1.4, 0.8, 1); return group(m);
  } },
  board: { name: 'notice board', build() {
    const g = group(at(box(1.4, 0.9, 0.04, mat(0x9a7448, { kind: 'wood' })), 0, 1.5, 0));
    for (let i = 0; i < 7; i++) g.add(at(box(0.22, 0.28, 0.01, mat(i % 3 ? 0xeeeadd : 0xf2e08a)), -0.5 + (i % 4) * 0.32, 1.65 - Math.floor(i / 4) * 0.35, 0.025));
    return g;
  } },
  bedroll: { name: 'bedroll', build() { const r = at(cyl(0.18, 0.75, mat(0x3c4a5c, { kind: 'fabric' })), 0, 0.18, 0); r.rotation.z = Math.PI / 2; return group(at(box(0.75, 0.04, 1.9, mat(0x48586c, { kind: 'fabric' })), 0.6, 0.02, 0), r); } },
  generator: { name: 'generator', build(st) {
    const on = st.shared('generator');
    const g = group(at(box(2.2, 1.1, 1.0, mat(0x4d6650, { kind: 'steel' })), 0, 0.55, 0), at(cyl(0.25, 1.4, mat(0x6a6a60, { kind: 'steel' })), -0.7, 1.4, 0), at(box(0.5, 0.4, 0.05, mat(0x202020, { kind: 'plastic', emissive: on ? 0x30c040 : 0x300000 })), 0.6, 0.9, 0.51));
    g.userData.running = on;
    return g;
  } },
  cans: { name: 'fuel cans', build() {
    const g = group();
    [[0, 0, 0xa02818], [0.45, 0.1, 0x777766], [0.2, 0.45, 0xa02818], [-0.35, 0.3, 0x556b5a]].forEach(([x, z, c]) => g.add(at(cyl(0.18, 0.55, mat(c)), x, 0.275, z)));
    return g;
  } },
  crate: { name: 'sealed crate', build(st) {
    const opened = st.cooldown('pry');
    const g = group(at(box(1.0, 0.7, 0.8, mat(0x9a7a4e, { kind: 'wood' })), 0, 0.35, 0));
    g.add(opened ? at(box(1.0, 0.05, 0.8, mat(0x8a6a40, { kind: 'wood' })), 0.5, 0.05, 0.6) : at(box(1.02, 0.05, 0.82, mat(0x8a6a40, { kind: 'wood' })), 0, 0.72, 0));
    return g;
  } },
  shelf: { name: 'tall shelf', build(st) {
    const metal = mat(0x6a7078, { kind: 'metal' }), g = group();
    for (const x of [-1, 1]) for (const z of [-0.4, 0.4]) g.add(at(box(0.05, 3.2, 0.05, metal), x, 1.6, z));
    for (let y = 0.3; y < 3.3; y += 0.95) g.add(at(box(2.05, 0.04, 0.85, metal), 0, y, 0));
    for (let i = 0; i < 4; i++) g.add(at(box(0.6, 0.5, 0.6, mat(0x9a7a4e, { kind: 'wood' })), -0.6 + (i % 2) * 1.2, 0.57 + Math.floor(i / 2) * 0.95, 0));
    if (!st.done('climb')) g.add(at(box(0.45, 0.18, 0.22, mat(0xb02020)), 0.3, 3.2, 0));
    return g;
  } },
  // free clutter you can grab
  smallcrate: { name: 'small crate', grab: true, kg: 8, weapon: { skill: 'melee', dmg: [6, 11], ap: 25 }, build() { return group(at(box(0.5, 0.4, 0.4, mat(0x9a7a4e, { kind: 'wood' })), 0, 0.2, 0)); } },
  bucket: { name: 'bucket', grab: true, kg: 2, weapon: { skill: 'melee', dmg: [3, 7], ap: 15 }, build() { return group(at(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.3, 12), mat(0x4a6a9a, { kind: 'plastic' })), 0, 0.15, 0)); } },
  pipe: { name: 'loose pipe', grab: true, kg: 3, weapon: { skill: 'melee', dmg: [8, 14], ap: 25 }, build() { const p = at(cyl(0.03, 1.1, mat(0x707070, { kind: 'metal' })), 0, 0.03, 0); p.rotation.z = Math.PI / 2; return group(p); } },
  wastebin: { name: 'waste bin', grab: true, kg: 2, weapon: { skill: 'melee', dmg: [3, 6], ap: 15 }, build() { return group(at(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.38, 12), mat(0x3a3a3a, { kind: 'plastic' })), 0, 0.19, 0)); } },
  drum: { name: 'oil drum', grab: true, kg: 25, build() { return group(at(cyl(0.3, 0.9, mat(0x2f4a6a, { kind: 'steel' })), 0, 0.45, 0)); } },
  table: { name: 'folding table', build() { return group(at(box(1.8, 0.04, 0.75, mat(0xd8d4c8, { kind: 'plastic' })), 0, 0.72, 0), at(box(1.6, 0.7, 0.03, mat(0x777777, { kind: 'metal' })), 0, 0.36, 0)); } },
  lamp: { name: 'lamp', build() { const g = group(at(box(0.15, 0.25, 0.15, mat(0xffe0a0, { emissive: 0xffc060 })), 0, 0.12, 0)); const l = new THREE.PointLight(0xffc070, 1.2, 4, 1.6); l.position.y = 0.4; g.add(l); return g; } },
  item: { name: 'item', build() { return group(at(box(0.18, 0.12, 0.14, mat(0xc8b070, { kind: 'paper' })), 0, 0.06, 0)); } },
};

// Build a prop; floor-standing props get a contact shadow so they sit on the ground (not used for held items).
export function buildProp(kind, state) { return ground(PROPS[kind].build(state || {}), kind); }
