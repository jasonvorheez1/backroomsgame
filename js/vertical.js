import { floorBand } from './architecture.js';

const point = (x, z) => ({ x, z });

// Approach a connection from a continuous walkable strip. Cross the trench at
// an end on the concourse, or use the bridge on the upper floor.
export function walkToConnection(p, goal, floor) {
  if (floor === 'Catwalk' && (p.x * goal.x < 0 || Math.abs(p.x) < 2.7) && Math.abs(goal.x) > 2.7) {
    const other = point(goal.x < 0 ? -3.7 : 3.7, -6.2);
    return Math.abs(p.x) < 2.7 ? [point(p.x, -6.2), other, goal]
      : [point(p.x < 0 ? -3.7 : 3.7, -6.2), other, goal];
  }
  if (floor === 'Concourse' && Math.abs(goal.x) > 1.65 && Math.abs(p.x) <= 1.6 && Math.abs(p.z) >= 6.95) {
    return [point(goal.x, Math.sign(p.z) * Math.max(Math.abs(p.z), 7.75)), goal];
  }
  if (floor === 'Concourse' && Math.abs(goal.x) > 1.6 && p.x * goal.x < 0 && Math.abs(p.x) > 1.55 && Math.abs(p.z) < 7) {
    const via = p.z < -0.3 ? -7.7 : 7.75;
    return [point(p.x, via), point(goal.x, via), goal];
  }
  return [goal];
}

export const CONNECTION_LABELS = {
  stairs: 'Steel stairs', ramp: 'Service ramp', ladder: 'Maintenance ladder', lift: 'Freight lift',
  flight: 'Fly to the catwalk',
};

export function walkRoute(plan, p, kind, direction) {
  const band = floorBand(p.y);
  const start = p.y < 2.8 && p.y > 0.22 ? 'Stairs' : p.y < -0.22 && p.y > -2.6 ? 'Ramp' : band;
  if (kind === 'stairs') {
    if (!['Concourse', 'Catwalk', 'Stairs'].includes(start)) return null;
    const up = direction ? direction === 'up' : start !== 'Catwalk';
    if (up && start === 'Catwalk' || !up && start === 'Concourse') return null;
    const [a, b] = plan.runs.find((r) => r.id === 'stairs').path.map(([x, z]) => point(x, z));
    const bottom = point(a.x, a.z + 0.31), landing = point(b.x, b.z - 0.55);
    if (start === 'Stairs') return [up ? landing : bottom];
    return up ? [...walkToConnection(p, bottom, band), landing] : [...walkToConnection(p, landing, band), bottom];
  }
  if (kind === 'ramp') {
    if (!['Concourse', 'Lower service trench', 'Ramp'].includes(start)) return null;
    const up = direction ? direction === 'up' : start !== 'Concourse';
    if (up && start === 'Concourse' || !up && start === 'Lower service trench') return null;
    const high = point(0, 7.58), low = point(0, -5.65);
    if (start === 'Ramp') return [up ? high : low];
    if (up) return [low, high];
    return [point(Math.max(-4.8, Math.min(4.8, p.x)), 7.65), high, low];
  }
  return null;
}

export function verticalIntent(text) {
  const line = text.toLowerCase().trim();
  if (/^(?:look|peek|peer)\b.*\b(?:over (?:the )?rail(?:ing)?|below|down into)\b/.test(line)) return { look: 'down' };
  if (/^(?:look|peer)\b.*\b(?:above|upper floor|catwalk)\b/.test(line)) return { look: 'up' };
  if (/^(?:listen|hear)\b.*\b(?:above|below|upstairs|downstairs|footsteps)\b/.test(line)) return { listen: /below|downstairs/.test(line) ? 'down' : 'up' };
  if (!/^(?:ascend|descend|climb|go|take|ride|use|follow|walk|head|cross|fly|crawl|roll|upstairs|downstairs)\b/.test(line)) return null;
  const direction = /\b(?:down|downstairs|descend|trench|basement|lower)\b/.test(line) ? 'down'
    : /\b(?:up|upstairs|ascend|catwalk|upper)\b/.test(line) ? 'up' : undefined;
  if (/\b(?:lift|elevator)\b/.test(line)) return { kind: 'lift', direction };
  if (/\bladder\b/.test(line)) return { kind: 'ladder', direction };
  if (/\bramp\b/.test(line)) return { kind: 'ramp', direction };
  if (/^fly\b/.test(line)) return { kind: 'flight', direction };
  if (/\b(?:stair|stairs|staircase|stairwell|upstairs|downstairs|catwalk)\b/.test(line)) return { kind: 'stairs', direction };
  if (/\b(?:trench|basement)\b/.test(line)) return { kind: 'ramp', direction: 'down' };
  if (/^(?:go|walk|climb) (?:up|down)$/.test(line)) return { kind: 'stairs', direction };
  return null;
}
