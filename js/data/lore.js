// Reviewed Backrooms Wikidot snapshots. Add new source revisions alongside the old
// ones and select them in a new release after reviewing its world rules.
export const LICENSE = 'https://creativecommons.org/licenses/by-sa/3.0/';
const wiki = 'https://backrooms-wiki.wikidot.com/';
const retrievedAt = '2026-12-14T15:20:00Z';
const source = (slug, revision, title, authors) => ({
  url: wiki + slug, revision, title, authors, retrievedAt, license: LICENSE,
});

export const SOURCES = {
  'level-0@51': source('level-0', 51, 'Level 0 — Threshold', 'DivineAtlas, DrAkimoto, and RobertGoerman'),
  'level-1@83': source('level-1', 83, 'Level 1 — Habitable Zone', 'Praetor3005 and DivineAtlas'),
  'level-2@93': source('level-2', 93, 'Level 2 — Abandoned Utility Halls', 'Greggita Mahayfaio'),
  'entity-8@56': source('entity-8', 56, 'Entity 8 — Hound', 'Palico 22, rewritten by 1000dumplings'),
  'entity-10@61': source('entity-10', 61, 'Entity 10 — Skin-Stealer', 'AndromedaMapping1, rewritten by 1000dumplings'),
  'entity-3@83': source('entity-3', 83, 'Entity 3 — Smilers', 'Palico22, rewritten by Stretchsterz'),
  'object-1@44': source('object-1', 44, 'Object 1 — Almond Water', 'Natedagreat563'),
  'manila-room@34': source('manila-room', 34, 'The Manila Room', 'Br Miller and Neptunium'),
  'archived:level-2@123': { ...source('archived:level-2', 123, 'Level 2 — Pipe Dreams', 'u/M654z, rewritten by 1000dumplings'), status: 'Archived' },
  'cov-canon-hub@33': { ...source('cov-canon-hub', 33, 'Cov Canon Hub', 'Kitty Rika and Beep Bot'), status: 'Alternate canon' },
};

// Entries are game-authored paraphrases. Relationships refer to other stable entry IDs.
export const WIKIDOT = {
  threshold: {
    source: 'level-0@51', category: 'level', title: 'Level 0 — Threshold', skill: 'geography', dc: 25,
    observation: 'Yellow walls, damp carpeting, and fluorescent fixtures repeat through the office-like halls.',
    finding: 'The architecture can rearrange outside direct observation. Reports of local entities remain unconfirmed.',
    terms: 'lobby office yellow halls carpet', concepts: ['architecture', 'lighting'], related: ['isolation', 'shift', 'threshold_exit', 'manila'],
  },
  habitable: {
    source: 'level-1@83', category: 'level', title: 'Level 1 — Habitable Zone', skill: 'survival_knowledge', dc: 25,
    observation: 'Concrete halls, broad pillars, and occasional stores of supplies give way to narrower corridors.',
    finding: 'The Aquila Sector has leaking pipes and unsafe puddles. Settlements and crate-rich sectors offer better sources of supplies.',
    terms: 'garage warehouse aquila gild crate food water settlement', concepts: ['architecture', 'supplies'], related: ['utility_entrance', 'base_alpha', 'trade_group', 'almond_water'],
  },
  utility: {
    source: 'level-2@93', category: 'level', title: 'Level 2 — Abandoned Utility Halls', skill: 'architecture', dc: 30,
    observation: 'Tight service tunnels run between dirty concrete, exposed cables and idle machinery.',
    finding: 'The tunnels follow measurable angles and lengths. Lights on an exposed series circuit can all go out when one connection fails.',
    terms: 'pipes abandoned halls engineering tunnels machinery dials', concepts: ['architecture', 'lighting'], related: ['utility_entrance', 'utility_exit', 'series_lights', 'smiler'],
  },
  isolation: {
    source: 'level-0@51', category: 'phenomenon', title: 'Isolation Effect', skill: 'anomalous_science', dc: 30,
    observation: 'No answering footsteps or voices reach you here.',
    finding: 'Ordinary wanderers cannot meet or exchange messages in Level 0. Reports identify the Manila Room as an exception.',
    terms: 'alone lonely other wanderers people survivors player silence graffiti note shout whisper', concepts: ['isolation'], related: ['threshold', 'manila'],
  },
  shift: {
    source: 'level-0@51', category: 'phenomenon', title: 'Peripheral Shift', skill: 'anomalous_science', dc: 32,
    observation: 'The wall joints are in a different place when you come back.',
    finding: 'Parts of Level 0 can change shape or position outside direct observation.',
    terms: 'shifting changing maze rearrange hallway movement', concepts: ['architecture'], related: ['threshold', 'threshold_exit'],
  },
  series_lights: {
    source: 'level-2@93', category: 'phenomenon', title: 'Series Circuit Blackouts', skill: 'frontrooms_knowledge', dc: 30,
    observation: 'The utility lamps share a run of exposed wiring.',
    finding: 'Interrupting a single connection can take out a cluster of Level 2 lights.',
    terms: 'breaker circuit switch wire blackout lamp electricity', concepts: ['lighting'], related: ['utility'],
  },
  threshold_exit: {
    source: 'level-0@51', category: 'exit', title: 'The Flickering Wall', skill: 'geography', dc: 28,
    observation: 'A patch of wall flickers out of sync with the lights.',
    finding: 'Passing through a flickering wall is the documented route from Level 0 into Level 1.',
    terms: 'escape exit noclip no clip door doorway entrance route', concepts: ['traversal'], related: ['threshold', 'habitable'],
  },
  utility_entrance: {
    source: 'level-1@83', category: 'entrance', title: 'The Pipe-Lined Approach', skill: 'geography', dc: 30,
    observation: 'Pipes and gauges become more numerous as the corridor narrows.',
    finding: 'A long corridor that gradually acquires pipes and dials can carry a walker from Level 1 into Level 2.',
    terms: 'exit passage pipe pipes dials tunnel entrance route threshold', concepts: ['traversal'], related: ['habitable', 'utility'],
  },
  utility_exit: {
    source: 'level-2@93', category: 'exit', title: 'Marked Utility Exits', skill: 'geography', dc: 34,
    observation: 'A faded numeral has been scratched beside an unlocked utility door.',
    finding: 'Some marked, unlocked utility doors lead from Level 2 to other levels, including Level 1.',
    terms: 'door escape return back entrance route', concepts: ['traversal'], related: ['utility', 'habitable'],
  },
  manila: {
    source: 'manila-room@34', category: 'sublevel', title: 'The Manila Room', skill: 'geography', dc: 38,
    observation: 'Field accounts describe a rare room where travelers can encounter one another.',
    finding: 'The room is an exception to Level 0 isolation. Its existence alone gives no reliable directions.',
    terms: 'manilla sanctuary exception meeting yellow room', concepts: ['isolation', 'traversal'], related: ['isolation', 'threshold'],
  },
  base_alpha: {
    source: 'level-1@83', category: 'poi', title: 'Base Alpha', skill: 'faction_history', dc: 25,
    observation: 'Patrol markings refer to an explorer base in the Aquila Sector.',
    finding: 'Base Alpha is an M.E.G. settlement with patrols that look for new arrivals and teams that train explorers.',
    terms: 'meg m.e.g. major explorer group headquarters patrol', concepts: ['factions'], related: ['habitable', 'trade_group'],
  },
  el3a: {
    source: 'level-2@93', category: 'poi', title: 'Office Space EL3A', skill: 'faction_history', dc: 28,
    observation: 'Industrial routes and old tracks are said to lead to a B.N.T.G. facility in the utility halls.',
    finding: 'Office Space EL3A is a B.N.T.G. industrial site and restricts access to affiliates.',
    terms: 'office space el3a factory tracks railway industry', concepts: ['factions', 'architecture'], related: ['utility', 'trade_group'],
  },
  trade_group: {
    source: 'level-1@83', category: 'group', title: 'Backrooms Nonaligned Trade Group', skill: 'faction_history', dc: 25,
    observation: 'B.N.T.G. marks turn up on trade stock and notices.',
    finding: 'The group operates trade routes through the Habitable Zone. Trader’s Keep is a center for barter and distribution.',
    terms: 'bntg b.n.t.g. merchant rosa trader keep scrip', concepts: ['factions', 'supplies'], related: ['habitable', 'base_alpha', 'el3a'],
  },
  arrival_report: {
    source: 'level-1@83', category: 'tale', title: 'An Arrival in the Habitable Zone', skill: 'investigation', dc: 20,
    observation: 'A first-person account recalls the yellow halls giving way to an expanse of concrete, with scattered puddles and unfamiliar sounds overhead.',
    finding: 'The account describes one traveler’s arrival. It offers observations about the halls without establishing a route back to Level 0.',
    terms: 'first arrival wanderer testimony story diary travel record', concepts: ['traversal'], related: ['habitable', 'threshold_exit'],
  },
  hound: {
    source: 'entity-8@56', category: 'entity', title: 'Hound', skill: 'entity_studies', dc: 28,
    observation: 'A humanoid creature moves rapidly on all fours.',
    finding: 'Field reports describe direct eye contact as a short-lived deterrent. It can buy time to retreat.',
    terms: 'entity 8 hounds growling claws stare eye contact', concepts: ['creatures'], related: ['habitable'],
  },
  skinstealer: {
    source: 'entity-10@61', category: 'entity', title: 'Skin-Stealer', skill: 'entity_studies', dc: 34,
    observation: 'A figure wearing a human disguise repeats speech with unnerving precision.',
    finding: 'Skin-Stealers can imitate speech without understanding it. The article lists Levels 1–3 as common habitats.',
    terms: 'entity 10 skin stealer mimic imitator disguise voices blood', concepts: ['creatures'], related: ['habitable', 'utility'],
  },
  smiler: {
    source: 'entity-3@83', category: 'entity', title: 'Smiler', skill: 'entity_studies', dc: 30,
    observation: 'In darkness, its eyes and wide grin are visible. The rest of its anatomy remains unclear.',
    finding: 'A Smiler pursues light and reacts to sudden noise. A thrown light can draw it away.',
    terms: 'entity 3 grin teeth eyes light dark flash', concepts: ['creatures', 'lighting'], related: ['utility'],
  },
  almond_water: {
    source: 'object-1@44', category: 'object', title: 'Almond Water', skill: 'object_research', dc: 25,
    observation: 'A familiar clear drink found across many levels. Intact containers are preferable.',
    finding: 'The drink is usually safe when untampered. Partly empty bottles may be contaminated; some levels alter the liquid’s effects.',
    terms: 'bottle drink almond beverage hydration contaminated thermos', concepts: ['supplies'], related: ['habitable'],
  },
};

export const CONTINUITY = {
  id: 'wanderer',
  title: 'Wanderer continuity',
  release: 'wanderer-1',
  sources: ['level-0@51', 'level-1@83', 'level-2@93', 'entity-8@56', 'entity-10@61', 'entity-3@83', 'object-1@44', 'manila-room@34'],
  conflicts: [
    { topic: 'Level 2 Skin-Stealer presence', adopted: 'level-2@93', other: 'entity-10@61',
      decision: 'The level-specific post-blackout report governs present-day encounters. The broader entity article still lists Level 2.' },
    { topic: 'Level 2 layout and traversal', adopted: 'level-2@93', other: 'archived:level-2@123',
      decision: 'Abandoned Utility Halls is the active profile. Pipe Dreams remains an archived account.' },
  ],
  inGameReferences: ['archived:level-2@123', 'cov-canon-hub@33'],
  entries: {
    wanderer: { category: 'canon', title: 'Wanderer Continuity', layer: 'game', skill: 'faction_history', dc: 20,
      observation: 'A field archive of this world’s reports and local adaptations.', related: [],
      finding: 'The outpost and its inhabitants belong to this game’s continuity. Personal histories belong to the characters who tell them.' },
    outpost: { category: 'poi', title: 'Threshold Outpost', layer: 'procedural', skill: 'faction_history', dc: 22,
      observation: 'A small trading post runs on a temperamental diesel generator.', related: ['habitable', 'trade_group'],
      finding: 'The post is a local B.N.T.G. operation. The generator keeps the traders’ stock viable.' },
    service_junction: { category: 'poi', title: 'Series Junction', layer: 'procedural', skill: 'architecture', dc: 26,
      observation: 'Stairs and a freight platform reach an overhead catwalk. A ramp leads down into the service trench.',
      finding: 'The upper walkways cross the lower service trench. The freight platform stays on its guide rails between two landings.',
      related: ['utility', 'series_lights'] },
    stained_route: { category: 'exit', title: 'The Stained Door Route', layer: 'game', skill: 'geography', dc: 25,
      observation: 'The stained door opens onto concrete. You can also retrace your steps here.', related: ['threshold_exit'],
      finding: 'This is a local adaptation. A B-12 key, lockpicking, force, or phasing opens the way out; the return passage is also available.' },
    maintenance: { category: 'entity', title: 'The Maintenance Mimic', layer: 'game', skill: 'entity_studies', dc: 30,
      observation: 'A particular Skin-Stealer has taken up position behind an outpost door.', related: ['skinstealer', 'outpost'],
      finding: 'The maintenance specimen recoils from hard light. This is a local observation about this specimen.' },
    field_notes: { category: 'tale', title: 'Outpost Missing Persons Notice', layer: 'procedural', skill: 'investigation', dc: 20,
      observation: 'Dale and Petra went missing near the maintenance door.', related: ['outpost', 'maintenance'],
      finding: 'The notice identifies a last known location. It leaves their fate uncertain.' },
    elevator: { category: 'exit', title: 'Arthur’s Elevator Story', layer: 'rumor', skill: 'geography', dc: 40,
      observation: 'Arthur has heard a story about a distant lift.', related: [],
      finding: 'The destination and even the elevator’s existence are unverified.' },
  },
};

export const LEVEL_PROFILES = {
  0: { entry: 'threshold', isolated: true, spatial: 'peripheral_shift', encounterRules: {},
    render: { wall: 'wall', floor: 'carpet', ceil: 'ceiling', h: 2.7, wallTile: 1.6, fog: 0x2a2614, fogD: 0.075, amb: 0xfff0c0, ambI: 0.55, lamp: 0xfff4d0, spacing: 3.6, power: 6 },
    clutter: ['wastebin', 'bucket', 'stain', 'stain', 'stain', 'outlet'] },
  1: { entry: 'habitable', isolated: false, encounterRules: { hound: 'composure', skinstealer: 'light' },
    render: { wall: 'cwall', floor: 'concrete', ceil: 'cwall', h: 3.6, wallTile: 3, fog: 0x101214, fogD: 0.06, amb: 0xdfe8ff, ambI: 0.35, lamp: 0xe8f0ff, spacing: 5.5, power: 9 },
    clutter: ['smallcrate', 'smallcrate', 'drum', 'pipe', 'puddle', 'bucket', 'stain'] },
  2: { entry: 'utility', isolated: false, architecture: 'service_junction', encounterRules: { smiler: 'thrown_light' },
    render: { wall: 'cwall', floor: 'concrete', ceil: 'cwall', h: 2.65, wallTile: 2, fog: 0x211712, fogD: 0.13, amb: 0xc8a68e, ambI: 0.32, lamp: 0xffd6a1, spacing: 4.8, power: 7, utility: true },
    clutter: ['smallcrate', 'drum', 'pipe', 'pipe', 'stain'] },
};

// Directed links. Unstaged reference routes have no room IDs and cannot be traversed.
export const CONNECTIONS = [
  { from: 'frontrooms', to: 0, entry: 'threshold', method: 'Accidental noclip', layer: 'wikidot' },
  { from: 0, to: 1, entry: 'threshold_exit', method: 'Noclip through a flickering wall', layer: 'wikidot', rooms: ['l0_pillars', 'l1_arrival'], dir: 'through the wall', requires: 'found_flicker' },
  { from: 0, to: 1, entry: 'stained_route', method: 'Open the stained door', layer: 'game', rooms: ['l0_door', 'l1_arrival'], dir: 'through the door', requires: 'door_open' },
  { from: 1, to: 0, entry: 'stained_route', method: 'Retrace the stained passage', layer: 'game', rooms: ['l1_arrival', 'l0_door'], dir: 'back' },
  { from: 1, to: 2, entry: 'utility_entrance', method: 'Follow the pipe-lined passage', layer: 'wikidot', rooms: ['l1_crates', 'l2_utility'], dir: 'north' },
  { from: 2, to: 1, entry: 'utility_exit', method: 'Take the marked steel doorway', layer: 'wikidot', rooms: ['l2_utility', 'l1_crates'], dir: 'back' },
];

export const NPC_LORE = {
  theo: { threshold: 'observed', isolation: 'observed', habitable: 'observed', threshold_exit: 'rumored' },
  kade: { threshold: 'verified', isolation: 'verified', shift: 'verified', manila: 'rumored', habitable: 'verified',
    base_alpha: 'verified', hound: 'verified', skinstealer: 'verified', maintenance: 'rumored', utility_entrance: 'verified', threshold_exit: 'verified' },
  arthur: { outpost: 'verified', utility: 'observed', series_lights: 'verified', utility_exit: 'rumored', elevator: 'rumored' },
  rosa: { trade_group: 'verified', outpost: 'verified', habitable: 'observed', almond_water: 'verified', field_notes: 'observed', el3a: 'verified' },
};

export const ITEM_LORE = { almond_water: { entry: 'almond_water', use: { thirst: -45, sanity: 8, hp: 5 }, adaptation: 'Hydration and recovery values are game balance.' } };
