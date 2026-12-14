// NPCs (AI-voiced, engine-bounded) and entities (combat).

export const NPCS = {
  theo: {
    look: { sex: 1, age: 0, weight: -0.1, muscle: -0.3, height: 1.78, skin: '#e2b9a0', hair: { style: 'short04', color: '#3b2a1e' }, outfit: ['shirt', 'jeans', 'shoes'], seed: 11 },
    name: 'Theo Varga', title: 'Lost office worker', portrait: 'img/portraits/theo.jpg', faction: 'wanderers', disposition: 5,
    greet: '"Oh — oh, you\'re real. Sorry. I\'ve been talking to the chair. Have you seen a way out? Any way out?"',
    persona: 'Theo, 26, a former insurance claims processor. He spent nine days alone in Level 0 and has just reached the concrete expanse in Level 1. Anxious, rambling, kind, self-deprecating humor. Still jumpy about the knocking.',
    knowledge: 'His own Level 0 had no one else in it. He found a key in an office and got through a stained wooden door. He has heard someone else talk about a wall that flickers, but has never crossed one.',
    wants: 'To not be alone. Would travel with a confident, kind person.',
    canGive: ['almond_water'], quests: { stained_door: 1 }, recruitable: true,
  },
  kade: {
    look: { sex: 1, age: 0.1, weight: 0.05, muscle: 0.5, height: 1.85, skin: '#8d5a3c', hair: { style: 'short02', color: '#15100c' }, outfit: ['tshirt', 'jacket', 'jeans', 'boots'], seed: 23 },
    name: 'Kade Okafor', title: 'M.E.G. field researcher', portrait: 'img/portraits/kade.jpg', faction: 'meg', disposition: 0,
    greet: '"Hold there. New arrival? Don\'t touch the puddles. Name, and how many levels you\'ve crossed."',
    persona: 'Kade, M.E.G. (Major Explorer Group) field researcher stationed near the Level 0 / Level 1 threshold. Clipped, precise, dry humor, deeply protective of new wanderers. Logs everything in a waterproof notebook.',
    knowledge: 'Dale and Petra vanished near the south maintenance corridor. Kade suspects an imitator and has heard the one at the door recoils from lights. The outpost is east, the crate aisles are north. M.E.G. pays for verified reports.',
    wants: 'A trustworthy person to investigate the maintenance door and report back. Will reward a report (voices stage 3) with an M.E.G. badge and standing.',
    canGive: ['meg_badge', 'flare', 'first_aid'], quests: { voices: [1, 4] }, rewards: { voices: { from: 3, to: 4, give: 'meg_badge', rep: { meg: 20 }, xp: 50 } },
  },
  arthur: {
    look: { sex: 1, age: 0.65, weight: 0.3, muscle: 0.1, height: 1.74, skin: '#c99a80', hair: { style: 'short02', color: '#9a9a9a' }, outfit: ['hoodie', 'jeans', 'boots'], seed: 37 },
    name: 'Arthur', title: 'Independent mechanic', portrait: 'img/portraits/arthur.jpg', faction: 'wanderers', disposition: 0,
    greet: '"You want to get somewhere? There\'s always an elevator east of somewhere. Last man who used one came back without his shadow. What do you need?"',
    persona: 'Arthur, 58, independent mechanic, been in the Backrooms "eleven years or a weekend, hard to say". Gruff, laconic, fatalistic, secretly sentimental. Distrusts B.N.T.G. pricing and M.E.G. paperwork equally.',
    knowledge: 'The outpost generator (east room) blew its 30A fuse and the starter wiring. Without power food spoils and Rosa raises prices. Needs a ceramic fuse (he has none) and someone with hands steadier than his — his tremor is getting worse. Toolkits sometimes turn up on top shelves in the crate aisles north of the expanse. Rumors of an elevator to Level 11 somewhere far east, but nobody returned the same.',
    wants: 'The generator running. Will pay 60 scrip on completion (generator stage 3 -> 4).',
    canGive: ['copper_wire', 'multitool'], quests: { generator: [1, 4] }, rewards: { generator: { from: 3, to: 4, scrip: 60, rep: { wanderers: 10 }, xp: 40 } },
  },
  rosa: {
    look: { sex: 0, age: 0.1, weight: 0.1, muscle: 0.1, height: 1.68, skin: '#6e4630', hair: { style: 'ponytail01', color: '#15100c' }, outfit: ['tshirt', 'jacket', 'jeans', 'boots'], seed: 41 },
    name: 'Rosa Imani', title: 'B.N.T.G. trader', portrait: 'img/portraits/rosa.jpg', faction: 'bntg', disposition: 0, trader: true,
    greet: '"Welcome to the only shop for three hundred meters in any direction. Prices are fair. Fair for me, mostly. Buying or selling?"',
    persona: 'Rosa, B.N.T.G. (Backrooms Nonaligned Trade Group) trader. Warm, sharp-witted, unapologetically mercantile, remembers every debt. Calls everyone "friend" with varying sincerity.',
    knowledge: 'Without the generator her stock spoils, so prices climb. Will discount for people B.N.T.G. likes. Knows the missing pair Dale & Petra owed her 30 scrip. Heard the voices from the maintenance corridor last night "having the same argument twice".',
    wants: 'Profit, a stable outpost, and new reliable suppliers.',
    canGive: ['almond_water'], quests: {},
  },
  // ── Test room cast: varied bodies and temperaments for dialogue, trade, companion and reaction testing ──
  tess: {
    look: { model: 'vrm_sample' },
    name: 'Tess Hollin', title: 'Test subject — friendly', portrait: '', faction: 'wanderers', disposition: 15,
    greet: '"Oh good, someone with a pulse. I\'m Tess. I\'ve been told to be nice to you for testing purposes, but honestly I would have anyway."',
    persona: 'Tess, 24, cheerful former barista, chatty and curious, tries to befriend everyone, bad at keeping secrets.',
    knowledge: 'Knows the test room is a safe pocket with no entities. Likes almond water. Heard a rumour about a wall that flickers.',
    wants: 'Company. Would join a friendly traveller.', canGive: ['almond_water'], quests: {}, recruitable: true,
  },
  bram: {
    look: { model: 'vanguard' },
    name: 'Bram Okoye', title: 'Test subject — suspicious guard', portrait: '', faction: 'meg', disposition: -25,
    greet: '"Stop right there. Hands where I can see them. Who sent you?"',
    persona: 'Bram, 41, ex-security, gruff and suspicious, respects directness and competence, hates being lied to. Warms up slowly.',
    knowledge: 'Guards the test room. Knows nothing about entities but distrusts everyone.',
    wants: 'Honesty and respect.', canGive: ['first_aid'], quests: {},
  },
  nova: {
    look: { model: 'michelle' },
    name: 'Nova Reyes', title: 'Test subject — researcher', portrait: '', faction: 'meg', disposition: 5,
    greet: '"Fascinating — a new variable. Please don\'t touch the instruments. Are you here to be studied, or to study?"',
    persona: 'Nova, 52, dry-witted M.E.G. researcher, speaks in precise sentences, loves hypotheses, patronising when she is nervous.',
    knowledge: 'Understands anomalous lighting, series circuits and Smiler behaviour (they react to light and sudden noise). Can discuss Level 0, 1 and 2 in detail.',
    wants: 'Observations to log. Will trade information for interesting accounts.', canGive: ['flare'], quests: {},
  },
  ivo: {
    look: { model: 'robot' },
    name: 'Ivo', title: 'Test subject — child survivor', portrait: '', faction: 'wanderers', disposition: 0,
    greet: '"Are you real? Mum says not to talk to people who are too quiet."',
    persona: 'Ivo, 11, scared but brave, speaks in short sentences, asks blunt questions, loves puzzles, trusts gentle people.',
    knowledge: 'Knows how to hide, knows where the safe pockets are. Does not understand adult jokes.',
    wants: 'Someone kind to stay close to.', canGive: [], quests: {}, recruitable: true,
  },
};

// Trading stock
export const SHOP = ['battery_cell', 'almond_water', 'canned_food', 'first_aid', 'painkillers', 'flare', 'flare_gun', 'kitchen_knife', 'copper_wire', 'multitool', 'flashlight'];

const P = (hp, mod, label) => ({ hp, max: hp, mod, label });
export const ENTITIES = {
  hound: {
    name: 'Hound', img: 'img/entities/hound.png', hostile: true, intelligent: false,
    desc: 'A humanoid shape moving on all fours, black skin stretched over too many joints. It sniffs the air where your fear is.',
    parts: () => ({ head: P(18, -25, 'Head'), torso: P(40, 10, 'Torso'), larm: P(16, -5, 'Left arm'), rarm: P(16, -5, 'Right arm'), legs: P(22, 0, 'Legs') }),
    dmg: [6, 12], speed: 4, dist: 10, xp: 45, composure: 25,
    observe: 'Its front limbs are bearing most of its weight. It hesitates when you meet its gaze.',
    weakness: 'composure', loot: ['canned_food'],
  },
  skinstealer: {
    name: 'Skin-Stealer', img: 'img/entities/skinstealer.png', hostile: true, intelligent: false,
    desc: 'Two figures that become one as it steps through the door: human skin worn like a coat, the smile too wide by a finger\'s breadth.',
    parts: () => ({ head: P(22, -30, 'Head'), torso: P(55, 10, 'Torso'), larm: P(20, -5, 'Left arm'), rarm: P(20, -5, 'Right arm'), legs: P(26, 0, 'Legs') }),
    dmg: [8, 15], speed: 3, dist: 6, xp: 90, composure: 35,
    observe: 'The borrowed skin around its eyes is already splitting. It flinches from the flickering lamp — bright light hurts it.',
    loot: ['first_aid', 'photo'],
  },
  smiler: {
    name: 'Smiler', hostile: true, intelligent: false,
    desc: 'Pale eyes and a row of teeth resolve in the dark. There is nothing you can reliably trace beyond them.',
    parts: () => ({ face: P(24, -15, 'Grin') }),
    dmg: [5, 12], speed: 4, dist: 7, xp: 50, composure: 38,
    observe: 'The eyes seem to follow the light as it moves across the walls.',
  },
};
