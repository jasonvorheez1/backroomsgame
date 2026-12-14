import * as THREE from 'three';
import { box, mat, cyl } from './props.js';
import { pointOnRun } from './architecture.js';
import { surface, solid } from './visualworks/materials.js';

const concrete = surface('concrete', 1.2, 1.2, { tint: 0xd8c8b0, wear: 0.7, damage: 0.5 });
const steel = surface('paintedsteel', 1, 1, { tint: 0x9a948a, rust: 0.4, wear: 0.7 });
const railMetal = solid('metal', 0x8b693c, { roughness: 0.5, metalness: 0.7 });
const lightPlate = solid('painted', 0xdac59b, { emissive: 0x24180a });
const sideWeb = solid('steel', 0x322d28);

export function drawArchitecture(plan, group, floorMaterial, blackout) {
  const colliders = [];
  const platforms = new THREE.Group();
  group.add(platforms);
  const solid = (parent, x, y, z, w, h, d, m, rotation = 0) => {
    const mesh = box(w, h, d, m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotation;
    parent.add(mesh);
    return mesh;
  };
  function beam(parent, a, b, thickness, material) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const mesh = box(thickness, direction.length(), thickness, material);
    mesh.position.copy(start).addScaledVector(direction, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    parent.add(mesh);
  }
  function rail(a, b) {
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const uprights = Math.max(1, Math.ceil(length / 1.45));
    for (const h of [0.46, 0.99]) beam(platforms, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.048, railMetal);
    for (let i = 0; i <= uprights; i++) {
      const k = i / uprights;
      solid(platforms, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + 0.48,
        a[2] + (b[2] - a[2]) * k, 0.048, 0.96, 0.048, railMetal);
    }
    colliders.push({ a, b, height: 1.02, padding: 0.035 });
  }
  const floorMat = (s) => s.material === 'steel' ? steel : floorMaterial(s.maxX - s.minX, s.maxZ - s.minZ);
  for (const s of plan.slabs) {
    const x = (s.minX + s.maxX) / 2, z = (s.minZ + s.maxZ) / 2;
    const width = s.maxX - s.minX, depth = s.maxZ - s.minZ;
    solid(platforms, x, s.y - s.thickness / 2, z, width, s.thickness, depth, floorMat(s));
    if (s.material === 'steel') {
      for (let n = s.minZ + 0.45; n < s.maxZ; n += 0.85) {
        solid(platforms, x, s.y - 0.27, n, width - 0.02, 0.12, 0.065, sideWeb);
      }
    }
  }
  for (const line of plan.rails) rail(line.slice(0, 3), line.slice(3));
  for (const run of plan.runs) for (const segment of run.segments) {
    const rotation = Math.atan2(segment.dx, segment.dz);
    const material = run.material === 'concrete' ? concrete : steel;
    if (segment.steps) {
      const depth = segment.length / segment.steps, rise = (segment.endY - segment.y) / segment.steps;
      const tread = new THREE.BoxGeometry(run.width, 0.15, depth + 0.015);
      const missing = run.damaged.filter((i) => i >= segment.fromStep && i < segment.fromStep + segment.steps).length;
      const steps = new THREE.InstancedMesh(tread, material, Math.max(0, segment.steps - missing));
      const helper = new THREE.Object3D();
      let slot = 0;
      for (let i = 0; i < segment.steps; i++) {
        if (run.damaged.includes(segment.fromStep + i)) continue;
        const [x, y, z] = pointOnRun(segment, (i + 0.5) / segment.steps);
        helper.position.set(x, y + rise / 2 - 0.075, z);
        helper.rotation.y = rotation;
        helper.updateMatrix();
        steps.setMatrixAt(slot++, helper.matrix);
        solid(platforms, x + segment.dx * depth * 0.37, y + rise / 2 + 0.004, z + segment.dz * depth * 0.37,
          run.width - 0.04, 0.014, 0.055, railMetal, rotation);
      }
      platforms.add(steps);
    } else {
      const slope = Math.atan2(segment.endY - segment.y, segment.length);
      const [x, y, z] = pointOnRun(segment, 0.5);
      const support = new THREE.Group(); support.position.set(x, y, z); support.rotation.y = rotation;
      const mesh = solid(support, 0, -0.1, 0, run.width, 0.2, segment.length / Math.cos(slope), material);
      mesh.rotation.x = -slope;
      platforms.add(support);
    }
    if (run.rail) for (const sign of [-1, 1]) {
      const normal = [segment.dz * run.width * sign / 2, 0, -segment.dx * run.width * sign / 2];
      const edge = (t) => pointOnRun(segment, t).map((v, i) => v + normal[i]);
      rail(edge(0), edge(1));
      beam(platforms, edge(0).map((v, i) => v - (i === 1 ? 0.21 : 0)), edge(1).map((v, i) => v - (i === 1 ? 0.21 : 0)), 0.17, sideWeb);
    }
  }

  let car;
  if (plan.lift) {
    const { minX, maxX, minZ, maxZ } = plan.lift;
    const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
    car = new THREE.Group(); car.position.set(x, plan.lift.y, z);
    platforms.add(car);
    solid(car, 0, -0.09, 0, maxX - minX, 0.18, maxZ - minZ, steel);
    for (const line of [-0.95, 0.95]) {
      solid(car, line, 0.62, 0, 0.055, 0.7, 2.15, railMetal);
      solid(platforms, x + line * 1.12, 2.35, z, 0.075, 4.8, 0.1, sideWeb);
    }
    for (const h of [0.38, 0.71]) solid(car, 0, h, -1.05, 1.96, 0.045, 0.05, railMetal);
    // The north gate opens at the upper landing.
    car.children.at(-1).userData.gate = true;
    car.children.at(-2).userData.gate = true;
  }

  if (plan.ladder) {
    const { x, z, head } = plan.ladder;
    for (const side of [-1, 1]) solid(platforms, x, 1.83, z + 0.33 * side, 0.045, 3.64, 0.045, railMetal);
    for (let y = 0.16; y < head[1] + 0.12; y += 0.24) solid(platforms, x, y, z, 0.045, 0.035, 0.67, steel);
  }
  // Recess walls and a work light separate the trench from the concourse.
  for (const sign of [-1, 1]) {
    solid(platforms, sign * 1.66, plan.bottom / 2, 0, 0.12, -plan.bottom, 14, concrete);
    colliders.push({ a: [sign * 1.6, plan.bottom, -7], b: [sign * 1.6, plan.bottom, 7], height: -plan.bottom, padding: 0.07 });
  }
  solid(platforms, 0, plan.bottom / 2, -7.06, 3.2, -plan.bottom, 0.12, concrete);
  colliders.push({ a: [-1.6, plan.bottom, -7], b: [1.6, plan.bottom, -7], height: -plan.bottom, padding: 0.05 });

  for (const [x, y, z, strength] of [[0, 2.35, 9, 14], [0, 2.65, -3.8, 13], [-4.1, 5.1, -5.6, 12],
    [3.7, 5.2, -6.5, 12], [0, -0.7, -6.3, 5]]) {
    const tube = solid(platforms, x, y + 0.14, z, 0.66, 0.07, 0.16, blackout ? steel : lightPlate);
    if (!blackout) {
      tube.material = solid('painted', 0xe1bc81, { emissive: 0xb58c4d, emissiveIntensity: 1.2 });
      const lamp = new THREE.PointLight(0xffcc8a, strength, 8, 1.6);
      lamp.position.set(x, y, z); platforms.add(lamp);
    }
  }
  // Steel jamb and raised numeral at the Level 1 return doorway.
  for (const x of [-0.77, 0.77]) solid(platforms, x, 1.12, 12.36, 0.15, 2.24, 0.21, steel);
  solid(platforms, 0, 2.26, 12.36, 1.67, 0.15, 0.21, steel);
  const plate = solid(platforms, 1.02, 1.63, 12.38, 0.27, 0.31, 0.07, sideWeb);
  solid(platforms, 1.02, 1.63, plate.position.z - 0.05, 0.025, 0.18, 0.018, lightPlate);
  solid(platforms, 1.02, 1.55, plate.position.z - 0.05, 0.092, 0.025, 0.018, lightPlate);

  for (const [id, x, y, z] of [['stairs', -4.95, 1.02, 7.3], ['ramp', 1.54, 1.04, 7.05], ['lift', 5.13, 1.1, 2.15],
    ['lift', 4.98, 4.08, 0.05], ['ladder', 2.69, 1.4, -8.75], ['ladder', 2.92, 4.11, -8.74]]) {
    const panel = solid(platforms, x, y, z, 0.24, 0.26, 0.14, lightPlate);
    panel.userData.target = { type: 'vertical', id };
    const screw = cyl(0.025, 0.015, steel); screw.rotation.x = Math.PI / 2;
    screw.position.set(x, y, z + 0.08); screw.userData.target = panel.userData.target; platforms.add(screw);
  }
  return { colliders, car };
}
