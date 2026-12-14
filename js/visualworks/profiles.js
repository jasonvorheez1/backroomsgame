// Visual presets: a new level only needs `visual: '<preset>'` (plus optional overrides) to inherit materials,
// grade and environmental conditions. Presets cover the planned level families.
const BASE = { weather: { wet: 0.2, dirt: 0.5, wear: 0.4, rust: 0, damage: 0.3 }, conditions: { wet: 0, frost: 0, flood: -99, dust: 0.3, smoke: 0, fog: 1 },
  grade: { lift: [0.004, 0.004, 0.002], gain: [1, 1, 1], sat: 0.92, contrast: 1.04 }, exposure: 1, bloom: 0.1, grain: 0.012 };
const P = (o) => ({ ...BASE, ...o, weather: { ...BASE.weather, ...o.weather }, conditions: { ...BASE.conditions, ...o.conditions }, grade: { ...BASE.grade, ...o.grade } });

export const PRESETS = {
  // Level 0: damp office carpet, sodium-yellow wallpaper, humming tubes
  office: P({ weather: { wet: 0.55, dirt: 0.6, wear: 0.5 }, conditions: { wet: 0.25, dust: 0.45 },
    grade: { lift: [0.01, 0.009, 0.0], gain: [1.03, 1.0, 0.9], sat: 0.88, contrast: 1.05 }, exposure: 1.05, floorColor: 0x8c7a40, ceilColor: 0xcfc8a8 }),
  // Level 1: concrete expanse, cool tubes, dry dust
  warehouse: P({ weather: { wet: 0.2, dirt: 0.55, wear: 0.5, damage: 0.45 }, conditions: { dust: 0.6, wet: 0.08 },
    grade: { lift: [0.004, 0.006, 0.01], gain: [0.97, 1.0, 1.05], sat: 0.85, contrast: 1.07 }, exposure: 1.1, floorColor: 0x77746c, ceilColor: 0x8b8b86 }),
  // Level 2: pipes, condensation, rust, haze
  industrial: P({ weather: { wet: 0.4, dirt: 0.75, wear: 0.6, rust: 0.55, damage: 0.55 }, conditions: { wet: 0.3, smoke: 0.12, dust: 0.35 },
    grade: { lift: [0.01, 0.005, 0.002], gain: [1.04, 0.98, 0.92], sat: 0.9, contrast: 1.08 }, exposure: 1.15, floorColor: 0x6e655a, ceilColor: 0x7b746b }),
  // family presets for future levels
  urban: P({ weather: { wet: 0.3, dirt: 0.7, wear: 0.6, rust: 0.3 }, conditions: { wet: 0.2, dust: 0.3 }, grade: { sat: 0.85, gain: [0.98, 1, 1.04] } }),
  residential: P({ weather: { wet: 0.15, dirt: 0.4, wear: 0.4 }, conditions: { dust: 0.5 }, grade: { gain: [1.04, 1, 0.94], sat: 0.95 } }),
  aquatic: P({ weather: { wet: 0.9, dirt: 0.4, rust: 0.3 }, conditions: { wet: 0.8, flood: 0.35, fog: 1.4 }, grade: { gain: [0.92, 1.02, 1.06], sat: 0.8 } }),
  historical: P({ weather: { wet: 0.2, dirt: 0.8, wear: 0.8, damage: 0.7 }, conditions: { dust: 0.8 }, grade: { gain: [1.06, 1, 0.88], sat: 0.8, contrast: 1.1 } }),
  surreal: P({ weather: { wet: 0, dirt: 0.1, wear: 0.1 }, conditions: { dust: 0.1, fog: 0.6 }, grade: { sat: 1.0, contrast: 1.0 } }),
};
export const LEVEL_VISUAL = { 0: 'office', 1: 'warehouse', 2: 'industrial' };
// Library material names for the generator's legacy texture keys
export const SURFACE_ALIAS = { wall: 'wallpaper', cwall: 'concretewall', carpet: 'carpet', concrete: 'concrete', ceiling: 'ceilingtile' };

export const presetFor = (level) => PRESETS[LEVEL_VISUAL[level]] || PRESETS.office;

/** World state -> visual conditions. `state` = { blackout, flags } supplied by the game (authoritative). */
export function conditionsFor(level, state = {}) {
  const p = presetFor(level), c = { ...p.conditions };
  if (state.blackout) { c.fog = (c.fog ?? 1) * 1.15; c.smoke = Math.max(c.smoke, 0.06); }
  if (state.generatorOn) c.dust = Math.min(1, (c.dust ?? 0.3) + 0.15);
  if (state.flooded) c.flood = state.flooded;
  if (state.frost) c.frost = state.frost;
  return c;
}
