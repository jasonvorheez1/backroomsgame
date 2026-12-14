// Species-independent character data: biologies, anatomy vocab, ability mechanics, rulesets.
// Human is one configuration of these, not the base everything inherits from.

// Every biology maps the same three engine meters (hp, need, mind) to its own labels and rules.
// `need` rises toward 100 = bad (thirst, battery drain, fading, drying out).
export const BIOLOGY = {
  organic: { name: 'Organic', hp: 'Health', need: 'Thirst', mind: 'Sanity', needRate: 1 / 14,
    drinks: true, eats: true, meds: 1, restoreHint: 'Drink water or almond water.' },
  mechanical: { name: 'Mechanical', hp: 'Integrity', need: 'Battery', inverted: true, mind: 'Coherence', needRate: 1 / 20,
    drinks: false, eats: false, meds: 0.3, charges: true, restoreHint: 'Charge from a live outlet, generator or battery cell.' },
  spectral: { name: 'Spectral', hp: 'Cohesion', need: 'Manifestation', inverted: true, mind: 'Stability', needRate: 1 / 25,
    drinks: false, eats: false, meds: 0, absorbs: true, restoreHint: 'Rest somewhere people are, or absorb almond water\'s calm.' },
  amorphous: { name: 'Amorphous', hp: 'Mass', need: 'Hydration', inverted: true, mind: 'Cohesion', needRate: 1 / 10,
    drinks: true, eats: true, meds: 0.6, anyWater: true, restoreHint: 'Absorb any water, even murky puddles.' },
};

export const ARCHETYPES = ['humanoid', 'quadruped', 'amorphous', 'serpentine', 'floating', 'winged', 'object', 'arachnid', 'other'];
export const SIZES = {
  tiny: { label: 'Tiny', eye: 0.35, hp: -25, str: -2, sneak: 20 },
  small: { label: 'Small', eye: 0.95, hp: -10, str: -1, sneak: 10 },
  medium: { label: 'Medium', eye: 1.62, hp: 0, str: 0, sneak: 0 },
  large: { label: 'Large', eye: 2.1, hp: 15, str: 1, sneak: -10 },
  huge: { label: 'Huge', eye: 2.45, hp: 35, str: 2, sneak: -25, cramped: true },
};
export const sizeFromHeight = (cm) => cm < 50 ? 'tiny' : cm < 130 ? 'small' : cm < 200 ? 'medium' : cm < 280 ? 'large' : 'huge';

export const GRASP = ['hands', 'paws', 'claws', 'mouth', 'tail', 'tentacles', 'pseudopods', 'telekinesis', 'mechanical_grippers', 'none'];
export const LOCOMOTION = ['walk', 'crawl', 'slither', 'hover', 'fly', 'roll', 'phase', 'ooze', 'hop'];
export const ORIGINS = {
  noclip: 'Accidental noclip', deliberate: 'Deliberately entered', born: 'Born in the Backrooms',
  created: 'Created in the Backrooms', universe: 'Arrived from another universe', unknown: 'Unknown origin',
};

// Abilities the engine actually understands. The LLM maps free descriptions onto these.
export const ABILITIES = {
  night_vision: { name: 'Night vision', mech: '+10 Perception/Exploration; darkness never hinders you.' },
  keen_hearing: { name: 'Keen hearing', mech: 'Listening reveals hidden detail; loud noises cost sanity.' },
  keen_smell: { name: 'Keen smell', mech: '+10 Survival & Investigation; detect contaminated water.' },
  flight: { name: 'Flight', mech: 'Fly in open spaces (Space/C); +20 escape; climbs are easy.' },
  hover: { name: 'Levitation', mech: 'Float over hazards; +10 escape.' },
  phasing: { name: 'Phasing', mech: 'Slip through locked doors with a Composure check.' },
  telekinesis: { name: 'Telekinesis', mech: 'Manipulate objects without limbs; +10 Distract.' },
  regeneration: { name: 'Regeneration', mech: 'Recover HP steadily over time.' },
  armored: { name: 'Armored body', mech: 'Take 3 less damage per hit.' },
  natural_weapons: { name: 'Natural weapons', mech: 'Unarmed attacks hit much harder.' },
  telepathy: { name: 'Telepathy', mech: '+10 Speech; communicate with entities (+20).' },
  shapeshift: { name: 'Shapeshifting', mech: '+15 Sneak; squeeze through gaps.' },
  size_change: { name: 'Size change', mech: 'Switch between your normal and a tiny form (Z).' },
  electronic_interface: { name: 'Electronic interface', mech: '+15 Repair/Science on machines; can power devices directly.' },
  water_breathing: { name: 'Water breathing', mech: 'Flooded areas pose no threat.' },
  toxin_resistance: { name: 'Toxin resistance', mech: 'Contaminated food and water are safe.' },
  light_emission: { name: 'Light emission', mech: 'You glow: counts as a light source; burns light-sensitive entities.' },
  extra_limbs: { name: 'Extra limbs', mech: '+10 max AP; carry more.' },
  fear_aura: { name: 'Unsettling presence', mech: 'Entities hesitate (+15 Communicate, +10 escape); wanderers are wary.' },
  entity_kinship: { name: 'Entity kinship', mech: 'Some entities ignore you; wanderers may distrust you.' },
  sanity_ward: { name: 'Alien mind', mech: 'Anomalies cost half sanity.' },
  other: { name: 'Narrative ability', mech: 'Roleplay only: the AI honors it in descriptions, no mechanical bonus.' },
};

export const RULESETS = {
  adventure: { name: 'Adventure', desc: 'Balanced abilities, normal progression. Shapes the shared world.', maxAbilities: 3, maxMod: 10, modTotal: 10, specialPool: 5, shared: true },
  freeform: { name: 'Freeform roleplay', desc: 'More freedom, cooperative limits. Shapes the shared world.', maxAbilities: 5, maxMod: 20, modTotal: 25, specialPool: 8, shared: true },
  sandbox: { name: 'Sandbox', desc: 'Anything goes. Can\'t change the shared world for others.', maxAbilities: 12, maxMod: 50, modTotal: 999, specialPool: 99, shared: false },
};

export function humanProfile() {
  return {
    species: 'Human', summary: 'An ordinary person, as far as anyone can tell.', appearance: 'Unremarkable. Tired.', personality: '',
    biology: 'organic', origin: 'noclip', heightCm: 172, size: 'medium',
    anatomy: { archetype: 'humanoid', limbs: 'two arms, two legs', grasp: ['hands'], locomotion: ['walk'], senses: ['sight', 'hearing', 'smell', 'touch'], regions: ['Head', 'Torso', 'Left arm', 'Right arm', 'Legs'] },
    abilities: [], limitations: [], skillMods: {}, naturalWeapon: null, ruleset: 'adventure', portrait: null, selfView: null,
  };
}
