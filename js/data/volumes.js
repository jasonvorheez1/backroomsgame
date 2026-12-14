import { architecturalRun, buildStaircase, slab } from '../architecture.js';

// A three-storey service chamber inside the approved utility-hall profile.
// Stop positions are [elevation, x, z]. All measurements are in metres.
export function serviceJunction() {
  const y = 3.05, bottom = -2.8;
  const slabs = [
    slab('concourse-west', 0, -5.4, -1.6, -12.5, 12.5),
    slab('concourse-east-west', 0, 1.6, 3, -12.5, 12.5),
    slab('concourse-east-wall', 0, 5, 5.4, -12.5, 12.5),
    slab('concourse-east-north', 0, 3, 5, -12.5, 0.3),
    slab('concourse-east-south', 0, 3, 5, 2.5, 12.5),
    slab('lift-pit', -0.55, 3, 5, 0.3, 2.5),
    slab('concourse-south', 0, -1.6, 1.6, 7, 16.5),
    slab('concourse-north', 0, -1.6, 1.6, -12.5, -7),
    slab('trench', bottom, -1.6, 1.6, -7, 7),
    slab('catwalk-west', y, -5.4, -2.7, -10.6, -1, 'steel'),
    slab('catwalk-east', y, 2.7, 5.4, -10.6, 0.3, 'steel'),
    slab('bridge', y, -2.7, 2.7, -7.15, -5.25, 'steel'),
  ];
  const stairs = buildStaircase({ id: 'stairs', origin: [-4.05, 6.85], run: 7.85, low: 0, high: y, width: 1.9 });
  const ramp = architecturalRun({ id: 'ramp', path: [[0, -5.2], [0, 7]], low: bottom, high: 0, width: 3.18, kind: 'ramp', rail: false, material: 'concrete' });
  return {
    ceiling: 6.35, bottom, slabs, runs: [stairs, ramp],
    rails: [
      [-1.6, 0, -7, -1.6, 0, 7], [1.6, 0, -7, 1.6, 0, 7],
      [-1.6, 0, -7, 1.6, 0, -7],
      [-2.7, y, -10.6, -2.7, y, -7.15], [-2.7, y, -5.25, -2.7, y, -1],
      [2.7, y, -10.6, 2.7, y, -9.65], [2.7, y, -8.45, 2.7, y, -7.15], [2.7, y, -5.25, 2.7, y, 0.3],
      [-2.7, y, -7.15, 2.7, y, -7.15], [-2.7, y, -5.25, 2.7, y, -5.25],
      [-5.4, y, -10.6, -2.7, y, -10.6], [2.7, y, -10.6, 5.4, y, -10.6],
      [-5.4, y, -1, -5, y, -1], [-3.1, y, -1, -2.7, y, -1],
      [2.7, y, 0.3, 3, y, 0.3], [5, y, 0.3, 5.4, y, 0.3],
    ],
    lift: { minX: 3, maxX: 5, minZ: 0.3, maxZ: 2.5, y: 0, stops: [[0, 4, 2.65], [y, 4, 0.1]] },
    ladder: { x: 2.62, z: -9.05, foot: [2.16, 0, -9.05], head: [3.25, y, -9.05] },
    routes: [
      { id: 'stairs', connector: 'stairs', from: 'Concourse', to: 'Catwalk' },
      { id: 'ramp', connector: 'ramp', from: 'Concourse', to: 'Lower service trench' },
      { id: 'lift', connector: 'lift', from: 'Concourse', to: 'Catwalk' },
      { id: 'ladder', connector: 'ladder', from: 'Concourse', to: 'Catwalk' },
    ],
  };
}
