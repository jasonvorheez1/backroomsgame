import assert from 'node:assert/strict';
import { buildStaircase, ceilingAbove, floorBand, spatialLinkAt, supportBelow, supportsTraversal, validateArchitecture } from '../js/architecture.js';
import { serviceJunction } from '../js/data/volumes.js';
import { humanProfile } from '../js/data/biology.js';
import { verticalIntent, walkRoute, walkToConnection } from '../js/vertical.js';

const room = serviceJunction();
assert.deepEqual(validateArchitecture(room), []);
const stair = buildStaircase({ id: 'test', width: 1.4, run: 5.1, low: 0, high: 3.2 });
assert.equal(stair.count, 18);
assert.ok(Math.abs(stair.rise / stair.count - 0.1778) < 0.0001);
assert.ok(Math.abs(stair.tread * stair.count - 5.1) < 0.0001);
for (const variant of ['straight', 'spiral', 'curved', 'l', 'u', 'switchback']) {
  const run = buildStaircase({ id: variant, variant, width: 1.4, turn: 2.5, run: 5.2, low: 0, high: 3.2 });
  assert.equal(run.count, run.segments.reduce((count, segment) => count + segment.steps, 0));
  assert.equal(run.segments[0].y, 0);
  assert.equal(run.segments.at(-1).endY, 3.2);
}
assert.equal(supportBelow(room, -4, 0, 6)?.y, 3.05 * (6.85 / 7.85));
assert.equal(supportBelow(room, 0, -6.1, 3.7)?.id, 'bridge');
assert.equal(supportBelow(room, 0, -6.1, 2.8)?.id, 'trench');
assert.equal(supportBelow(room, 3.5, -6.1, 2.8)?.y, 0);
assert.ok(Math.abs(ceilingAbove(room, 3.5, -6.1, 0, room.ceiling) - 2.85) < 1e-8);
assert.equal(floorBand(supportBelow(room, 0, -6.1, 2.8).y), 'Lower service trench');
assert.equal(verticalIntent('climb down the ladder').kind, 'ladder');
assert.equal(verticalIntent('look over the railing').look, 'down');
assert.equal(verticalIntent('listen downstairs').listen, 'down');
assert.equal(verticalIntent('go north'), null);
assert.equal(walkRoute(room, { x: 0, y: 0, z: 10 }, 'stairs', 'up').at(-1).z, -1.55);
assert.equal(walkRoute(room, { x: 0, y: -2.8, z: -6 }, 'ramp', 'up').at(-1).z, 7.58);
assert.equal(walkToConnection({ x: -4, z: -5 }, { x: 4, z: 0 }, 'Catwalk')[1].z, -6.2);
assert.deepEqual(walkToConnection({ x: 0, z: 10.4 }, { x: 2.16, z: -9 }, 'Concourse')[0], { x: 2.16, z: 10.4 });
const roller = humanProfile();
roller.anatomy.locomotion = ['roll'];
assert.equal(supportsTraversal('stairs', roller, false, false), false);
assert.equal(supportsTraversal('ramp', roller, false, false), true);
roller.anatomy.archetype = 'quadruped';
assert.equal(supportsTraversal('ladder', roller, false, true), false);
assert.equal(supportsTraversal('flight', roller, true, false), true);
const loop = { id: 'loop', from: 'Catwalk', to: 'Catwalk', anomaly: 'loop', reference: 'reviewed-loop',
  trigger: { x: 4, y: 3.05, z: -9, radius: 0.6 }, destination: { x: 4, y: 3.05, z: -4 } };
const anomalous = { ...room, routes: [...room.routes, loop] };
assert.equal(spatialLinkAt(anomalous, loop.trigger, []), null);
assert.equal(spatialLinkAt(anomalous, loop.trigger, ['reviewed-loop']), loop);
assert.deepEqual(validateArchitecture(anomalous), []);
console.log('Stair metrics, landings, shaft clearance, gravity targets, body restrictions and vertical commands passed.');
