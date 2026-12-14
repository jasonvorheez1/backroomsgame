// GenerationWorks: deterministic, per-level procedural architecture around each location's authored anchors.
import * as THREE from 'three';
import { PROPS, mat, box, cyl, decal, buildProp } from './props.js';
import { VW } from './visualworks/index.js';
import { clearLamps } from './visualworks/lighting.js';
import { levelProfile } from './lore.js';
import { LAYOUT } from './data/layout.js';
import { serviceJunction } from './data/volumes.js';
import { drawArchitecture } from './architecture-render.js';
export { LAYOUT } from './data/layout.js';

const PI = Math.PI;

function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

// Exit opening world position + inward normal
export function exitFrame(L, side, at) {
  const hw = L.w / 2, hd = L.d / 2;
  return {
    N: { x: at, z: -hd, nx: 0, nz: 1 }, S: { x: at, z: hd, nx: 0, nz: -1 },
    E: { x: hw, z: at, nx: -1, nz: 0 }, W: { x: -hw, z: at, nx: 1, nz: 0 },
  }[side];
}

export function generate(locId, loc, isOpen, { visits = 0, blackout = false } = {}) {
  const L = LAYOUT[locId];
  const profile = levelProfile(loc);
  const st = profile.render;
  const architecture = L.volume && profile.architecture === 'service_junction' ? serviceJunction() : null;
  const H = architecture?.ceiling || L.h || st.h;
  const R = rng(locId);
  clearLamps();
  const preset = VW.presetFor(loc.level), wx = preset.weather, alias = (n) => VW.SURFACE_ALIAS[n] || n;
  const g = new THREE.Group();
  const colliders = [];
  const flick = [];
  const addCol = (x, z, w, d) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  const hw = L.w / 2, hd = L.d / 2;

  // floor & ceiling
  const floorMat = (w, d) => VW.surface(alias(st.floor), w, d, wx);
  if (!architecture) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L.w + 8, L.d + 8), floorMat(L.w + 8, L.d + 8));
    floor.rotation.x = -PI / 2; g.add(floor);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(L.w + 8, L.d + 8), VW.surface(alias(st.ceil), L.w + 8, L.d + 8, { ...wx, wet: wx.wet * 0.6 }));
  ceil.rotation.x = PI / 2; ceil.position.y = H; g.add(ceil);

  // walls with openings
  const wallMat = (len) => VW.surface(alias(st.wall), len, H, wx);
  const openings = { N: [], S: [], E: [], W: [] };
  const exits = [];
  for (const [dir, [side, at]] of Object.entries(L.exits)) {
    const open = isOpen(dir);
    const f = exitFrame(L, side, at);
    exits.push({ dir, side, at, open, ...f });
    if (open || dir === 'through the door') openings[side].push(at);
  }
  const T = 0.2, DW = 1.4, DH = 2.25;
  function wall(side) {
    const horiz = side === 'N' || side === 'S';
    const len = horiz ? L.w : L.d;
    const fixed = horiz ? (side === 'N' ? -hd : hd) : (side === 'W' ? -hw : hw);
    const cuts = openings[side].slice().sort((a, b) => a - b);
    let cur = -len / 2;
    const seg = (a, b, y0, y1) => {
      if (b - a < 0.01) return;
      const m = new THREE.Mesh(new THREE.BoxGeometry(horiz ? b - a : T, y1 - y0, horiz ? T : b - a), wallMat(b - a));
      const mid = (a + b) / 2;
      m.position.set(horiz ? mid : fixed, (y0 + y1) / 2, horiz ? fixed : mid);
      g.add(m);
      if (y0 < 1) addCol(horiz ? mid : fixed, horiz ? fixed : mid, horiz ? b - a : T, horiz ? T : b - a);
    };
    for (const c of cuts) {
      seg(cur, c - DW / 2, 0, H);
      seg(c - DW / 2, c + DW / 2, DH, H); // lintel
      // corridor stub beyond the opening, fading to dark
      const out = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[side];
      const cx = horiz ? c : fixed + out[0] * 1.6, cz = horiz ? fixed + out[1] * 1.6 : c;
      for (const s of [-1, 1]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(horiz ? T : 3.2, DH, horiz ? 3.2 : T), wallMat(3.2));
        sw.position.set(horiz ? c + s * (DW / 2 + T / 2) : cx, DH / 2, horiz ? cz : c + s * (DW / 2 + T / 2));
        g.add(sw);
      }
      const end = new THREE.Mesh(new THREE.PlaneGeometry(DW + 0.4, DH), new THREE.MeshBasicMaterial({ color: 0x050504 }));
      end.position.set(horiz ? c : fixed + out[0] * 3.3, DH / 2, horiz ? fixed + out[1] * 3.3 : c);
      end.lookAt(horiz ? c : 0, DH / 2, horiz ? 0 : c);
      g.add(end);
      cur = c + DW / 2;
    }
    seg(cur, len / 2, 0, H);
  }
  ['N', 'S', 'E', 'W'].forEach(wall);
  const threshold = exits.find((e) => e.dir === 'through the wall' && e.open);
  if (threshold) {
    const shimmer = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 2.17),
      new THREE.MeshBasicMaterial({ color: 0xc9b66d, transparent: true, opacity: 0.19,
        depthWrite: false, side: THREE.DoubleSide }));
    shimmer.rotation.y = -PI / 2;
    shimmer.position.set(threshold.x - 0.11, 1.08, threshold.z); g.add(shimmer);
    flick.push({ panel: shimmer });
  }
  // trim/baseboards
  const trim = VW.solid(loc.level === 0 ? 'wood' : 'rubber', loc.level === 0 ? 0x4a3a20 : 0x2c2e30);
  for (const [x, z, w, d] of [[0, -hd + 0.11, L.w, 0.02], [0, hd - 0.11, L.w, 0.02], [-hw + 0.11, 0, 0.02, L.d], [hw - 0.11, 0, 0.02, L.d]]) {
    const b = box(w, 0.1, d, trim); b.position.set(x, 0.05, z); g.add(b);
  }

  // keep-out paths: from centre to exits and objects
  const keep = [[0, 0]];
  for (const e of exits) keep.push([e.x + e.nx * 1.2, e.z + e.nz * 1.2], [e.x, e.z]);
  for (const o of Object.values(L.objects || {})) keep.push([o.x, o.z]);
  for (const n of Object.values(L.npcs || {})) keep.push(n);
  const distSeg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz); };
  const clear = (x, z, r) => keep.every((k) => distSeg(x, z, [0, 0], k) > r) && colliders.every((c) => x + r < c.minX || x - r > c.maxX || z + r < c.minZ || z - r > c.maxZ);

  // pillars
  if (L.pillars) {
    const pm = VW.surface(alias(st.wall), 3.2, H, wx);
    for (let x = -hw + L.pillars / 1.3; x < hw - 1; x += L.pillars) for (let z = -hd + L.pillars / 1.3; z < hd - 1; z += L.pillars) {
      const jx = x + (R() - 0.5) * 0.6, jz = z + (R() - 0.5) * 0.6;
      if (!clear(jx, jz, 0.9)) continue;
      const p = box(0.8, H, 0.8, pm); p.position.set(jx, H / 2, jz); g.add(p); addCol(jx, jz, 0.8, 0.8);
    }
  }
  // partition stubs (Level 0's habit of half-walls that make rooms out of nothing)
  for (let i = 0; i < (L.partitions || 0); i++) {
    const side = R() < 0.5 ? -1 : 1, len = 2 + R() * 2.5, z = -hd + 2 + R() * (L.d - 4);
    const x = side * (hw - len / 2);
    if (!clear(x, z, 0.4) || !clear(x - side * len / 2, z, 0.8)) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, H, 0.18), wallMat(len)); m.position.set(x, H / 2, z); g.add(m); addCol(x, z, len, 0.18);
  }
  if (st.utility || L.utilityApproach) {
    const start = st.utility ? -hd + 0.55 : -hd + 0.4;
    const finish = st.utility ? hd - 0.55 : -hd + 5;
    const metal = mat(0x604938), insulation = mat(0x3a312c);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = sign * (hw - 0.27 - i * 0.06);
        const y = (architecture ? 2.64 : H) - 0.43 - i * 0.22;
        const pipe = cyl(0.055 + (i % 2) * 0.03, finish - start, i % 2 ? metal : insulation);
        pipe.rotation.x = PI / 2; pipe.position.set(x, y, (start + finish) / 2); g.add(pipe);
        for (let z = start + 1; z < finish; z += 3.5) {
          const band = box(0.22, 0.18, 0.12, insulation);
          band.position.set(x, y, z); g.add(band);
        }
      }
    }
    const wire = box(0.022, 0.025, finish - start, insulation);
    wire.position.set(0, H - 0.09, (start + finish) / 2); g.add(wire);
  }
  // crate-aisle shelving
  if (L.shelves) {
    for (let x = -hw + 1.5; x < hw - 1; x += 3.2) for (let z = -hd + 2; z < hd - 2; z += 3) {
      if (!clear(x, z, 1.3) || R() < 0.25) continue;
      const s = buildProp('shelf', { done: () => true }); s.position.set(x, 0, z); s.rotation.y = PI / 2; g.add(s); addCol(x, z, 0.9, 2.1);
    }
  }

  // ceiling lights: physical troffers (instanced housings), every fixture feeds the cached indirect field,
  // the nearest few also cast real spot light (and shadows, within the adaptive budget)
  const lampColor = L.warm ? 0xffd9a0 : st.lamp;
  const fixtures = [];
  for (let x = st.utility ? 0 : -hw + st.spacing / 2; x < hw; x += st.spacing) for (let z = -hd + st.spacing / 2; z < hd; z += st.spacing) {
    const r = R();
    fixtures.push({ x, z, state: blackout || r < 0.08 ? 'off' : r < 0.16 ? 'flicker' : 'on' });
  }
  const built = VW.fixtures(fixtures, H, { color: L.warm ? 0xffd9a0 : st.lamp, housingTint: loc.level === 0 ? 0xdedbcc : 0xa9aaa6 });
  g.add(built.group);
  const lamps = [];
  for (const f of built.items) {
    if (f.state === 'flicker') flick.push({ panel: f.diffuser, base: 1.5, f });
    if (f.state === 'off') continue;
    const fl = flick.find((q) => q.f === f);
    const rec = VW.registerLamp({ x: f.x, y: H - 0.15, z: f.z, color: lampColor, intensity: st.power * 0.26, flick: fl });
    lamps.push({ ...f, fl, rec });
  }
  // a handful of real lights near the middle
  lamps.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  for (const l of lamps.slice(0, architecture ? 2 : 3)) {
    const sp = VW.makeSpot(l.x, H - 0.2, l.z, lampColor, st.power * 0.9, st.spacing * 2.6);
    sp.userData.base = st.power * 0.9; g.add(sp, sp.target); l.rec.dim = 0.4;
    if (l.fl) l.fl.light = sp;
  }
  if (L.warm) {
    // string lights
    // string lights sagging between the back pillars, plus tarps strung overhead
    for (let i = 0; i < 30; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd080 })); b.position.set(-hw + 2 + i * (L.w - 4) / 29, H - 0.5 - Math.sin((i / 29) * PI * 3) ** 2 * 0.35, -hd + 2.2); g.add(b); }
    const tarpMat = VW.solid('fabric', 0x5b6450, { side: THREE.DoubleSide });
    [[-3, -4, 0.25], [3, -4.5, -0.2], [-5, 2.5, 0.3]].forEach(([x, z, tilt]) => { const t = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), tarpMat); t.rotation.x = -PI / 2 + tilt; t.position.set(x, H - 0.7, z); g.add(t); });
  }

  // authored fixed furnishings
  for (const [kind, x, z, rot, y] of L.fixed || []) {
    const m = buildProp(kind, {}); m.position.set(x, y || 0, z); m.rotation.y = rot || 0; g.add(m);
    if (kind === 'table') addCol(x, z, Math.abs(Math.sin(rot || 0)) > 0.5 ? 0.75 : 1.8, Math.abs(Math.sin(rot || 0)) > 0.5 ? 1.8 : 0.75);
  }
  const spawnPts = exits.map((e) => [e.x + e.nx * 1.4, e.z + e.nz * 1.4]);

  // ambient storytelling clutter
  const clutterKinds = profile.clutter;
  const grabbables = [];
  const n = Math.round((L.w * L.d) / 22);
  for (let i = 0; i < n; i++) {
    const k = clutterKinds[Math.floor(R() * clutterKinds.length)];
    const x = -hw + 0.6 + R() * (L.w - 1.2), z = -hd + 0.6 + R() * (L.d - 1.2), rot = R() * PI * 2;
    if (architecture && (Math.abs(x) < 2.2 || (z > -1.5 && z < 8))) continue;
    if (!clear(x, z, k === 'puddle' ? 1.4 : 0.9) || spawnPts.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 2.2)) continue;
    if (k === 'stain') { const d = decal(0.3 + R() * 0.8, 0x2a2010, 0.25 + R() * 0.2); d.position.set(x, 0.011 + i * 0.0001, z); g.add(d); continue; }
    if (k === 'outlet') { const wallSide = R() < 0.5 ? -1 : 1; const o = buildProp('outlet'); o.position.set(wallSide * (hw - 0.11), 0, z); o.rotation.y = -wallSide * PI / 2; g.add(o); continue; }
    if (k === 'puddle') { const p = buildProp('puddle'); p.position.set(x, 0, z); p.rotation.y = rot; g.add(p); continue; }
    grabbables.push({ id: `c${i}`, kind: k, x, z, rot });
  }
  if (profile.spatial && L.partitions) {
    const x = -hw + 1.07, z = hd - 3.7 + (visits % 3) * 0.85;
    const partition = new THREE.Mesh(new THREE.BoxGeometry(1.95, H, 0.15), wallMat(1.95));
    partition.position.set(x, H / 2, z); g.add(partition);
    addCol(x, z, 1.95, 0.15);
  }

  const volumeMeshes = architecture && drawArchitecture(architecture, g, floorMat, blackout);
  return { group: g, colliders, exits, grabbables, flick, H, layout: L, architecture, volumeMeshes,
    render: st, fog: st.fog, fogD: architecture ? st.fogD * 0.55 : st.fogD, amb: st.amb, ambI: blackout ? 0.2 : st.ambI, addCol };
}
