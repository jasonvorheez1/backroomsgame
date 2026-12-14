// Core RPG rule data: S.P.E.C.I.A.L., skills, occupations, traits, perks, factions, items.
import { ITEM_LORE } from './lore.js';

export const STATS = [
  ['STR', 'Strength'], ['PER', 'Perception'], ['END', 'Endurance'], ['CHA', 'Charisma'],
  ['INT', 'Intelligence'], ['AGI', 'Agility'], ['LCK', 'Luck'],
];

// skill id -> [label, governing stat]
export const SKILLS = {
  speech: ['Speech', 'CHA'], barter: ['Barter', 'CHA'], medicine: ['Medicine', 'INT'],
  science: ['Science', 'INT'], repair: ['Repair', 'INT'], survival: ['Survival', 'END'],
  guns: ['Guns', 'AGI'], melee: ['Melee', 'STR'], unarmed: ['Unarmed', 'END'],
  sneak: ['Sneak', 'AGI'], lockpick: ['Lockpick', 'PER'], exploration: ['Exploration', 'PER'],
  investigation: ['Investigation', 'PER'], composure: ['Composure', 'END'],
  geography: ['Backrooms Geography', 'PER'], entity_studies: ['Entity Studies', 'INT'],
  anomalous_science: ['Anomalous Science', 'INT'], survival_knowledge: ['Survival Knowledge', 'END'],
  faction_history: ['Faction History', 'CHA'], object_research: ['Object Research', 'INT'],
  architecture: ['Architectural Analysis', 'PER'], frontrooms_knowledge: ['Frontrooms Knowledge', 'INT'],
};

export const OCCUPATIONS = {
  electrician: { name: 'Electrician', tags: ['repair', 'science'], items: ['multitool', 'copper_wire'], blurb: 'Repairs electrical equipment.' },
  paramedic: { name: 'Paramedic', tags: ['medicine', 'composure'], items: ['first_aid', 'first_aid'], blurb: 'Diagnoses and treats injuries.' },
  construction: { name: 'Construction worker', tags: ['melee', 'repair'], items: ['lead_pipe'], blurb: 'Barricading, lifting, swinging.' },
  security: { name: 'Security guard', tags: ['melee', 'investigation'], items: ['flashlight', 'lead_pipe'], blurb: 'Awareness and defense.' },
  office: { name: 'Office worker', tags: ['speech', 'investigation'], items: ['notebook', 'almond_water'], blurb: 'Documentation and organization.' },
  mechanic: { name: 'Mechanic', tags: ['repair', 'melee'], items: ['toolkit'], blurb: 'Machinery and engines.' },
  explorer: { name: 'Urban explorer', tags: ['exploration', 'sneak'], items: ['flashlight', 'chalk'], blurb: 'Navigation and awareness.' },
  programmer: { name: 'Programmer', tags: ['science', 'investigation'], items: ['notebook'], blurb: 'Computer systems.' },
  retail: { name: 'Retail worker', tags: ['barter', 'speech'], items: ['scrip_bundle'], blurb: 'Trading and persuasion.' },
  unemployed: { name: 'Unemployed', tags: [], items: [], blurb: '+2 extra S.P.E.C.I.A.L. points.', bonusPoints: 2 },
  researcher: { name: 'Field researcher', tags: ['entity_studies', 'anomalous_science'], items: ['notebook', 'flashlight'], blurb: 'Documents anomalous places and creatures.' },
};

export const KNOWLEDGE_BACKGROUNDS = {
  explorer: { geography: 10, architecture: 6 }, construction: { architecture: 10 },
  electrician: { frontrooms_knowledge: 10 }, mechanic: { object_research: 6, frontrooms_knowledge: 8 },
  programmer: { frontrooms_knowledge: 8 }, paramedic: { survival_knowledge: 8 },
  retail: { faction_history: 6 }, office: { faction_history: 6 },
};
export const TRAITS = {
  curious: { name: 'Curious Mind', good: '+10 to searching & discoveries', bad: 'Anomalies hit your sanity 50% harder' },
  packrat: { name: 'Pack Rat', good: '+15 carry weight', bad: '-5 Sneak and escape' },
  loner: { name: 'Loner', good: '+10 to all checks while alone', bad: 'Companions are less effective' },
  nightowl: { name: 'Night Owl', good: '+10 Perception checks at night', bad: '-1 AP regen by day' },
  familiar: { name: 'Familiar Stranger', good: 'NPCs start friendlier', bad: 'Impersonators fool you more easily' },
  skeptic: { name: 'Skeptic', good: 'Sanity loss halved', bad: '-10 Science with anomalies' },
  claustro: { name: 'Claustrophobic', good: '+15 to escape attempts', bad: 'Sanity drains in tight spaces' },
};

export const PERKS = {
  walls_have_ears: { name: 'Walls Have Ears', desc: 'Listening reveals far more.' },
  urban_archaeologist: { name: 'Urban Archaeologist', desc: 'Read the hidden history of places.' },
  silver_tongue: { name: 'Silver Tongue', desc: '+15 Speech in dialogue checks.' },
  human_calculator: { name: 'Human Calculator', desc: 'Spot patterns and impostors.' },
  jury_rigging: { name: 'Jury Rigging', desc: 'Repair without proper tools.' },
  entity_whisperer: { name: 'Entity Whisperer', desc: '+25 to negotiating with entities.' },
  sixth_sense: { name: 'Sixth Sense', desc: 'Warnings before danger.' },
  souvenir_hunter: { name: 'Souvenir Hunter', desc: 'Searches turn up rare keepsakes.' },
  wild_wasteland: { name: 'Wild Wasteland', desc: 'The world gets stranger.' },
  toughness: { name: 'Toughness', desc: '+20 max HP.' },
  action_boy: { name: 'Action Wanderer', desc: '+15 max AP.' },
  field_scholar: { name: 'Field Scholar', desc: '+8 to all eight knowledge skills.' },
};

export const FACTIONS = { meg: 'M.E.G.', bntg: 'B.N.T.G.', wanderers: 'Independent Wanderers' };
export function repLabel(v) {
  if (v >= 60) return 'Idolized'; if (v >= 30) return 'Liked'; if (v >= 10) return 'Accepted';
  if (v > -10) return 'Neutral'; if (v > -30) return 'Shunned'; return 'Vilified';
}

// weight, value (scrip), type, and optional effects
export const ITEMS = {
  almond_water: { name: 'Almond water', w: 1, v: 12, use: ITEM_LORE.almond_water.use, lore: ITEM_LORE.almond_water.entry, desc: 'Sweet, faintly nutty. Calms the nerves.' },
  dirty_water: { name: 'Murky water', w: 1, v: 2, use: { thirst: -25, hp: -6 }, desc: 'Something floats in it.' },
  canned_food: { name: 'Canned beans', w: 1, v: 8, use: { thirst: 5, hp: 10 }, desc: 'Label peeled. Probably beans.' },
  first_aid: { name: 'First aid kit', w: 1, v: 25, use: { hp: 35 }, med: true, desc: 'Gauze, antiseptic, tape.' },
  painkillers: { name: 'Painkillers', w: 0, v: 10, use: { hp: 15, sanity: 3 }, desc: 'Expired last year. Probably fine.' },
  multitool: { name: 'Multitool', w: 1, v: 20, tool: true, desc: 'Pliers, blade, screwdriver.' },
  toolkit: { name: 'Toolkit', w: 4, v: 40, tool: true, desc: 'A proper set of wrenches and drivers.' },
  copper_wire: { name: 'Copper wire', w: 1, v: 8, part: true, desc: 'A coil of insulated wire.' },
  fuse: { name: 'Ceramic fuse', w: 0, v: 15, part: true, desc: '30A cartridge fuse. Intact.' },
  flashlight: { name: 'Flashlight', w: 1, v: 15, desc: 'Weak beam. Some things hate it.' },
  chalk: { name: 'Chalk', w: 0, v: 3, desc: 'For marking walls.' },
  notebook: { name: 'Notebook', w: 0, v: 3, desc: 'Half full of your old to-do lists.' },
  scrip_bundle: { name: 'Bundle of scrip', w: 0, v: 0, scrip: 40, desc: 'B.N.T.G. trade scrip. Use to pocket it.' },
  lead_pipe: { name: 'Lead pipe', w: 3, v: 10, weapon: { skill: 'melee', dmg: [8, 14], ap: 25 }, desc: 'Heavy. Reassuring.' },
  kitchen_knife: { name: 'Kitchen knife', w: 1, v: 12, weapon: { skill: 'melee', dmg: [6, 12], ap: 20 }, desc: 'Dull edge, sharp point.' },
  flare_gun: { name: 'Flare gun', w: 2, v: 45, weapon: { skill: 'guns', dmg: [14, 22], ap: 30, ranged: true, ammo: 'flare' }, desc: 'Bright enough to hurt.' },
  flare: { name: 'Flare cartridge', w: 0, v: 8, desc: 'For the flare gun.' },
  wallpaper_scrap: { name: 'Damp wallpaper scrap', w: 0, v: 1, desc: 'Mono-yellow. Smells like old carpet.' },
  strange_key: { name: 'Brass key tag "B-12"', w: 0, v: 5, desc: 'A key with a hand-written tag.' },
  photo: { name: 'Faded polaroid', w: 0, v: 20, souvenir: true, desc: 'A family at a beach. Nobody you know.' },
  battery_cell: { name: 'Battery cell', w: 1, v: 18, desc: 'A heavy 12V cell. Useful to anything that runs on current.' },
  meg_badge: { name: 'M.E.G. field badge', w: 0, v: 30, desc: 'Marks you as a friend of the Major Explorer Group.' },
};

export const FISTS = { name: 'Fists', weapon: { skill: 'unarmed', dmg: [3, 7], ap: 15 } };
