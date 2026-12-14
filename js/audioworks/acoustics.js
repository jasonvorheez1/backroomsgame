// Environmental acoustics: room reverberation (Sabine RT60 from volume + surface absorption), occlusion by solid
// obstacles, propagation through portals between rooms, and attenuation through floors.
// The game feeds it a `space` description; nothing here knows about Backrooms specifically.
const ABSORB = { carpet: 0.35, wallpaper: 0.1, ceilingtile: 0.55, concrete: 0.03, concretewall: 0.03, steel: 0.05, paintedsteel: 0.05, wood: 0.1, ceramic: 0.02, glass: 0.04, fabric: 0.4, plaster: 0.08, water: 0.01 };
export const absorption = (m) => ABSORB[m] ?? 0.1;

export const space = {
  room: null, listener: { x: 0, y: 1.6, z: 0, yaw: 0 }, colliders: [], slabs: [], portals: [], neighbors: () => [], roomInfo: null,
};

/** dims {w,d,h}, surfaces {floor, wall, ceil} material names -> { rt60, wet, brightness } */
export function roomAcoustics({ w, d, h }, { floor = 'concrete', wall = 'plaster', ceil = 'plaster' } = {}, extraAbsorption = 0) {
  const V = w * d * h, Sf = w * d, Sw = 2 * (w + d) * h;
  const A = Sf * absorption(floor) + Sf * absorption(ceil) + Sw * absorption(wall) + extraAbsorption + 0.4;
  const rt60 = Math.min(5, Math.max(0.15, 0.161 * V / A));
  const bright = Math.min(1, Math.max(0.15, 1 - (absorption(floor) + absorption(wall) + absorption(ceil)) * 1.1));
  return { rt60, wet: Math.min(0.55, 0.12 + rt60 * 0.07), brightness: bright, volume: V };
}

// 2D segment vs AABB (xz)
function hitsBox(ax, az, bx, bz, c) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
  for (const [p, q] of [[-dx, ax - c.minX], [dx, c.maxX - ax], [-dz, az - c.minZ], [dz, c.maxZ - az]]) {
    if (p === 0) { if (q < 0) return false; } else { const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } }
  }
  return true;
}
const inSlab = (s, x, z) => x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ;

/**
 * Where does a sound at `pos` (in `room`) appear to come from, and how loud/muffled is it for the listener?
 * returns null when inaudible. { gain, cutoff, pos, wet, delay, blocked, floors, hops }
 */
export function evaluate(pos, room) {
  const L = space.listener;
  if (!room || room === space.room) {
    let blocked = 0, floors = 0;
    for (const c of space.colliders) if (c.maxY === undefined || (pos.y ?? 0) < c.maxY + 1) if (hitsBox(L.x, L.z, pos.x, pos.z, c)) blocked++;
    const y0 = Math.min(L.y, pos.y ?? L.y), y1 = Math.max(L.y, pos.y ?? L.y);
    for (const s of space.slabs) if (s.y > y0 + 0.4 && s.y < y1 + 0.2 && (inSlab(s, L.x, L.z) || inSlab(s, pos.x, pos.z))) floors++;
    const gain = Math.pow(0.55, Math.min(blocked, 4)) * Math.pow(0.45, floors);
    const cutoff = Math.max(500, 20000 * Math.pow(0.35, Math.min(blocked, 4)) * Math.pow(0.14, floors));
    const dist = Math.hypot(pos.x - L.x, (pos.y ?? L.y) - L.y, pos.z - L.z);
    return { gain, cutoff, pos, wet: 0.2 * (1 + floors * 0.5), delay: Math.min(0.25, dist / 343) * 0.4, blocked, floors, hops: 0 };
  }
  // another room: breadth-first search along exits, each hop costs level and high frequencies
  const seen = new Set([space.room]); let frontier = [{ room: space.room, hops: 0, first: null }];
  while (frontier.length) {
    const next = [];
    for (const n of frontier) for (const e of space.neighbors(n.room)) {
      if (seen.has(e.to)) continue; seen.add(e.to);
      const rec = { room: e.to, hops: n.hops + 1, first: n.first || e, closed: n.closed || e.open === false };
      if (e.to === room) return fromPortal(rec);
      if (rec.hops < 3) next.push(rec);
    }
    frontier = next;
  }
  return null;
}
function fromPortal(rec) {
  const L = space.listener, portal = space.portals.find((p) => p.dir === rec.first.dir);
  if (!portal) return null;
  const dx = portal.x - L.x, dz = portal.z - L.z, d = Math.hypot(dx, dz) || 1, path = d + 7 * rec.hops;
  const gain = Math.pow(0.5, rec.hops) * (rec.closed ? 0.4 : 1), cutoff = (rec.closed ? 520 : 2600) / rec.hops;
  return { gain, cutoff: Math.max(350, cutoff), pos: { x: L.x + (dx / d) * path, y: L.y, z: L.z + (dz / d) * path }, wet: 0.45, delay: path / 343 * 0.4, blocked: 0, floors: 0, hops: rec.hops };
}

// ---- impulse responses (procedural, cached) ----
const irCache = new Map();
export function impulse(ctx, { rt60, brightness }) {
  const key = `${Math.round(rt60 * 5)}|${Math.round(brightness * 4)}`;
  if (irCache.has(key)) return irCache.get(key);
  const sr = ctx.sampleRate, len = Math.floor(sr * Math.min(4, rt60 * 1.15 + 0.05)), buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let y = 0, seed = 12345 + c * 977;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
    for (let i = 0; i < len; i++) {
      const t = i / sr, a = 0.12 + 0.88 * brightness * Math.exp(-t * 1.6);        // tail darkens over time
      y += a * (rnd() - y);
      d[i] = y * Math.exp(-6.91 * t / rt60) * Math.min(1, t / 0.012);
    }
    for (const [tt, g] of [[0.007, 0.5], [0.013, 0.35], [0.021, 0.3]]) d[Math.floor(tt * sr * (1 + c * 0.07))] += g * (c ? -1 : 1);
  }
  irCache.set(key, buf); if (irCache.size > 24) irCache.delete(irCache.keys().next().value);
  return buf;
}
