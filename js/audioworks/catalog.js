// What makes noise, and what noise it makes. Pure data: materials of floors/objects, per-level ambience, emitters.
// Adding a level or prop = adding rows here (or tagging IDs in the bank); no engine changes.
export const FLOOR_SOUND = { carpet: 'carpet', concrete: 'concrete', steel: 'steel', paintedsteel: 'steel', metal: 'steel', wood: 'wood', ceramic: 'tile', tile: 'tile', lift: 'steel', stairs: 'steel', ramp: 'concrete' };
export const OBJECT_SOUND = { bottle: 'glass', pipe: 'steel', drum: 'steel', bucket: 'plastic', wastebin: 'plastic', smallcrate: 'wood', crate: 'wood', chair: 'plastic', table: 'plastic', shelf: 'steel', desk: 'wood',
  generator: 'steel', vending: 'steel', item: 'plastic', cans: 'steel', backpack: 'fabric', lamp: 'plastic', steeldoor: 'steel', wooddoor: 'wood' };
// ambience beds per visual preset (layers loop; randoms are scheduled one-shots in the room)
export const AMBIENCE = {
  office: { layers: [{ id: 'amb.hum.fluorescent', gain: 0.5 }, { id: 'amb.roomtone.damp', gain: 0.45 }], randoms: [{ id: 'env.drip', every: [9, 25], gain: 0.25 }] },
  warehouse: { layers: [{ id: 'amb.air.warehouse', gain: 0.6 }, { id: 'amb.hum.fluorescent.cool', gain: 0.28 }], randoms: [{ id: 'impact.steel', every: [14, 40], gain: 0.12, far: true }] },
  industrial: { layers: [{ id: 'amb.rumble.industrial', gain: 0.6 }, { id: 'amb.hum.fluorescent.cool', gain: 0.22 }], randoms: [{ id: 'env.drip', every: [4, 12], gain: 0.4 }, { id: 'impact.steel', every: [12, 30], gain: 0.14, far: true }] },
  default: { layers: [{ id: 'amb.roomtone.damp', gain: 0.4 }], randoms: [] },
};
// object kinds that emit while a world-state condition holds
export const EMITTERS = {
  generator: { id: 'machine.generator', gain: 0.9, ref: 2.5, when: (st) => st.shared('generator') },
  vending: { id: 'machine.vending', gain: 0.5, ref: 1.5, when: (st) => st.flag('vending_power') },
};
// 'size' (eye height) -> footstep stride / weight
export const bodyAudio = (size) => ({ stride: Math.max(0.25, Math.min(1.5, 0.78 * (size.eye / 1.6))), rate: Math.max(0.6, Math.min(1.6, 1.6 / Math.max(0.5, size.eye) ** 0.5 / 1.26)), weight: Math.max(0.25, Math.min(1.4, size.eye / 1.6)) });
