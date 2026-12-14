// The architectural model is shared by generation, collision and navigation.
export const slab = (id, y, minX, maxX, minZ, maxZ, material = 'concrete') =>
  ({ id, y, minX, maxX, minZ, maxZ, material, thickness: 0.2 });

export function stairPath(kind, run = 5, turn = 2) {
  switch (kind) {
    case 'straight': return [[0, 0], [0, -run]];
    case 'l': return [[0, 0], [0, -run], [turn, -run], [turn + run, -run]];
    case 'u': return [[0, 0], [0, -run], [turn, -run], [turn, 0]];
    case 'switchback': return [[0, 0], [0, -run], [turn, -run], [turn, 0], [2 * turn, 0], [2 * turn, -run]];
    case 'curved':
    case 'spiral': {
      const angle = kind === 'spiral' ? 1.75 * Math.PI : Math.PI / 2;
      const segments = kind === 'spiral' ? 24 : 9;
      return Array.from({ length: segments + 1 }, (_, i) => {
        const a = angle * i / segments;
        return [turn * (1 - Math.cos(a)), -turn * Math.sin(a)];
      });
    }
    default: throw new RangeError(`Unsupported stair path: ${kind}`);
  }
}

export function architecturalRun({ id, path, low, high, width, kind = 'stairs', landing = [], damaged = [], rail = true, material = 'steel', beltSpeed = 0 }) {
  const lengths = path.slice(1).map(([x, z], i) => Math.hypot(x - path[i][0], z - path[i][1]));
  const walk = lengths.reduce((total, length, i) => total + (landing.includes(i) ? 0 : length), 0);
  const stepped = kind === 'stairs' || kind === 'escalator';
  if (!(width > 0 && (stepped ? high > low : high >= low) && walk > 0 && lengths.every((length) => length > 0))) throw new RangeError(`Invalid architectural run: ${id}`);
  const rise = high - low;
  let start = 0, count = 0;
  const segments = lengths.map((length, i) => {
    const [x, z] = path[i], [toX, toZ] = path[i + 1];
    const y = low + rise * start / walk;
    if (!landing.includes(i)) start += length;
    const endY = low + rise * start / walk;
    const fromStep = count;
    const steps = stepped ? Math.ceil((endY - y) / 0.18) : 0;
    count += steps;
    return { x, z, toX, toZ, y, endY, length, dx: (toX - x) / length, dz: (toZ - z) / length,
      steps, fromStep, landing: landing.includes(i) };
  });
  return { id, path, low, high, width, kind, segments, rise, count, tread: count ? walk / count : 0, damaged, rail, material, beltSpeed };
}

export function buildStaircase({ variant = 'straight', origin = [0, 0], run, turn, rotation = 0, ...dimensions }) {
  const path = stairPath(variant, run, turn).map(([x, z]) => [
    origin[0] + x * Math.cos(rotation) - z * Math.sin(rotation),
    origin[1] + x * Math.sin(rotation) + z * Math.cos(rotation),
  ]);
  const landing = variant === 'switchback' ? [1, 3] : ['l', 'u'].includes(variant) ? [1] : [];
  return architecturalRun({ ...dimensions, path, landing });
}

export const pointOnRun = (segment, t) => [
  segment.x + (segment.toX - segment.x) * t,
  segment.y + (segment.endY - segment.y) * t,
  segment.z + (segment.toZ - segment.z) * t,
];

export function onSlab(s, x, z, padding = 0) {
  return x >= s.minX - padding && x <= s.maxX + padding && z >= s.minZ - padding && z <= s.maxZ + padding;
}

export function surfacesAt(architecture, x, z) {
  if (!architecture) return [{ y: 0, id: 'floor', kind: 'slab' }];
  const surfaces = architecture.slabs.filter((s) => onSlab(s, x, z)).map((s) => ({ ...s, kind: 'slab' }));
  for (const run of architecture.runs) for (const segment of run.segments) {
    const rx = x - segment.x, rz = z - segment.z;
    const along = rx * segment.dx + rz * segment.dz;
    const across = rx * segment.dz - rz * segment.dx;
    if (along < -0.025 || along > segment.length + 0.025 || Math.abs(across) > run.width / 2) continue;
    const t = Math.max(0, Math.min(1, along / segment.length));
    const step = Math.min(segment.steps - 1, Math.floor(t * segment.steps));
    if (segment.steps && run.damaged.includes(segment.fromStep + step)) continue;
    surfaces.push({ id: run.id, kind: run.kind, y: segment.y + (segment.endY - segment.y) * t, run, segment });
  }
  if (architecture.lift && onSlab(architecture.lift, x, z)) surfaces.push({ y: architecture.lift.y, kind: 'lift', id: 'lift' });
  return surfaces;
}

export function supportBelow(architecture, x, z, maxY) {
  let best = null;
  for (const surface of surfacesAt(architecture, x, z)) {
    if (surface.y <= maxY && (!best || surface.y > best.y)) best = surface;
  }
  return best;
}

export function ceilingAbove(architecture, x, z, y, fallback) {
  if (!architecture) return fallback;
  let best = fallback;
  for (const s of architecture.slabs) {
    if (s.y - s.thickness > y + 0.03 && onSlab(s, x, z)) best = Math.min(best, s.y - s.thickness);
  }
  const lift = architecture.lift;
  if (lift && lift.y - 0.18 > y + 0.03 && onSlab(lift, x, z)) best = Math.min(best, lift.y - 0.18);
  return best;
}

export function floorBand(y = 0) {
  return y >= 2.65 ? 'Catwalk' : y <= -2.2 ? 'Lower service trench' : 'Concourse';
}

export function supportsTraversal(kind, profile, flying, grasping) {
  const moves = profile.anatomy.locomotion;
  if (kind === 'flight') return flying;
  if (kind === 'ladder') return flying || (grasping && profile.anatomy.archetype !== 'quadruped' && moves.some((move) => ['walk', 'crawl', 'hop'].includes(move)));
  if (kind === 'stairs' || kind === 'escalator') return flying || moves.some((move) => ['walk', 'crawl', 'hop'].includes(move));
  return true;
}

export function spatialLinkAt(plan, position, approved) {
  return plan?.routes.find((link) => {
    if (!link.anomaly || !link.trigger || !approved.includes(link.reference)) return false;
    const { x, y, z, radius } = link.trigger;
    return Math.hypot(position.x - x, position.y - y, position.z - z) < radius;
  }) || null;
}

export function validateArchitecture(plan) {
  const errors = [];
  for (const run of plan.runs) {
    const first = run.segments[0], last = run.segments.at(-1);
    for (const [x, y, z] of [[first.x, run.low, first.z], [last.toX, run.high, last.toZ]]) {
      if (!plan.slabs.some((s) => s.y === y && onSlab(s, x, z, 0.03))) errors.push(`No landing for ${run.id} at ${y} m`);
      if (ceilingAbove(plan, x, z, y, plan.ceiling) - y < 2.1) errors.push(`Insufficient headroom for ${run.id} at ${y} m`);
    }
    if (run.count && run.segments.some((s) => s.steps && ((s.endY - s.y) / s.steps > 0.21 || s.length / s.steps < 0.22))) {
      errors.push(`Treads out of range for ${run.id}`);
    }
  }
  if (plan.lift) {
    const lift = plan.lift;
    for (const [y, x, z] of lift.stops) {
      if (!plan.slabs.some((s) => s.y === y && onSlab(s, x, z))) errors.push(`Lift has no dock at ${y} m`);
      if (ceilingAbove({ ...plan, lift: null }, x, z, y, plan.ceiling) - y < 2.1) errors.push(`Lift dock has insufficient clearance at ${y} m`);
    }
    for (const s of plan.slabs) if (s.y > lift.stops[0][0] && s.y <= lift.stops.at(-1)[0] &&
      lift.minX < s.maxX && lift.maxX > s.minX && lift.minZ < s.maxZ && lift.maxZ > s.minZ) errors.push(`Lift shaft intersects ${s.id}`);
  }
  for (const route of plan.routes || []) {
    const exists = plan.runs.some((r) => r.id === route.connector) || !!plan[route.connector];
    if (!route.anomaly && (route.from === route.to || !exists)) errors.push(`Invalid connection ${route.id}`);
    if (route.anomaly && (!route.reference || !route.trigger || !route.destination)) errors.push(`Unreviewed anomalous connection ${route.id}`);
  }
  return errors;
}
