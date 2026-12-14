// The world graph. Each location holds authored objects whose actions the engine resolves.
// Conditions (`if`/`needs`): {stat,min} {skill,min} {perk} {trait} {flag} {notFlag} {shared} {notShared} {item} — arrays mean "all".
// Outcomes: text, give[], take[], flag{}, shared{}, xp, sanity, hp, thirst, scrip, rep{}, quest{}, combat, skillUp

export const START = 'l0_hall';
const THRESHOLD = 'Level 0 — Threshold';
const HABITABLE = 'Level 1 — Habitable Zone';

export const LOCATIONS = {
  // ───────────────────────── LEVEL 0 ─────────────────────────
  l0_hall: {
    level: 0, levelName: THRESHOLD, name: 'Humming Corridor', lore: ['isolation'],
    temp: 22, light: 'Dim', tight: true,
    desc: 'Mono-yellow wallpaper runs in every direction. The fluorescent lights hum at a pitch you feel in your teeth. The carpet is damp underfoot.',
    hints: [
      { if: { stat: 'PER', min: 6 }, text: '[Perception 6] One light flickers in a rhythm. Three short, one long. Over and over.' },
      { if: { perk: 'urban_archaeologist' }, text: '[Urban Archaeologist] Faint chalk arrows were scrubbed off the wall here — someone did not want others following.' },
    ],
    exits: [
      { dir: 'east', to: 'l0_office', label: 'a cluttered corner' },
      { dir: 'north', to: 'l0_pillars', label: 'a pillared hall' },
      { dir: 'west', to: 'l0_alcove', label: 'a flickering alcove' },
    ],
    objects: [
      { id: 'light', at: [50, 8], name: 'flickering light', desc: 'A fluorescent tube stutters in its cage. Three short, one long.',
        actions: {
          study: { label: 'Study the pattern', ap: 5, mins: 10, once: true, check: { skill: 'investigation', dc: 30 },
            ok: { text: 'You count the flickers for ten minutes. It is Morse: W-E-S-T. Someone rigged it — or something wants you to go west.', xp: 15, flag: { morse_west: true } },
            fail: { text: 'The flicker swims in your vision until your head throbs. Just a bad ballast, probably.', sanity: -3 } },
        } },
      { id: 'carpet', at: [50, 85], name: 'damp carpet', desc: 'Wet in patches, always the same temperature as your skin.',
        actions: {
          feel: { label: 'Feel the carpet', ap: 0, mins: 1, ok: { text: 'Lukewarm and wet, like it was recently breathed on. The moisture pools heavier toward the north.', xp: 2 } },
        } },
      { id: 'wall', at: [14, 45], name: 'yellow wallpaper', desc: 'Chevron patterned, peeling at the seams.',
        actions: {
          knock: { label: 'Knock on the wall', ap: 2, mins: 1, ok: { text: 'Solid. The knock comes back a half-second late, from somewhere else.', sanity: -2 } },
          tear: { label: 'Peel off a strip', ap: 3, mins: 2, ok: { text: 'It peels like old skin. Underneath is more wallpaper.', give: ['wallpaper_scrap'], once: true } },
        } },
    ],
    loot: ['wallpaper_scrap', 'chalk'],
  },

  l0_office: {
    level: 0, levelName: THRESHOLD, name: 'Abandoned Office Corner',
    temp: 22, light: 'Dim',
    desc: 'Someone tried to make an office here. A rolling chair faces the wall. A scorched outlet sits at ankle height, and a backpack lies slumped on the carpet.',
    hints: [{ if: { stat: 'PER', min: 5 }, text: '[Perception 5] Fresh footprints lead from the chair toward the north.' }],
    exits: [{ dir: 'west', to: 'l0_hall', label: 'the humming corridor' }],
    objects: [
      { id: 'backpack', at: [91, 75], name: 'discarded backpack', desc: 'Grey canvas, one strap torn. Something is still inside.',
        actions: {
          search: { label: 'Search the backpack', ap: 5, mins: 3, once: true,
            ok: { text: 'Inside: a bottle of almond water, a pack of painkillers and a polaroid of strangers at a beach.', give: ['almond_water', 'painkillers', 'photo'], xp: 10 } },
        } },
      { id: 'outlet', at: [97, 66], name: 'damaged outlet', desc: 'Blackened around the edges. Wires poke from behind the plate.',
        actions: {
          inspect: { label: 'Inspect the wiring', ap: 3, mins: 2, check: { skill: 'repair', dc: 25 },
            ok: { text: 'The outlet is live, and wired backwards. The power comes from the west — the same circuit as the vending machine.', xp: 10, flag: { knows_circuit: true }, once: true },
            fail: { text: 'You lean in. A snap of blue light bites your fingers.', hp: -6 } },
          charge: { label: 'Charge yourself', ap: 0, mins: 40, if: { bio: 'mechanical' }, ok: { text: 'You plug in. The current is dirty and uneven, but it is current.', need: -55 } },
          salvage: { label: 'Salvage the wire', ap: 8, mins: 10, once: true, needs: { tool: true }, check: { skill: 'repair', dc: 20 },
            ok: { text: 'You strip a good length of copper wire from the wall cavity without electrocuting yourself.', give: ['copper_wire'], xp: 12 },
            fail: { text: 'The current finds you. Your arm goes numb to the elbow.', hp: -12 } },
        } },
      { id: 'chair', at: [83, 45], name: 'office chair', desc: 'It is turned to face the wall. The seat is still warm.',
        actions: {
          sit: { label: 'Sit and rest', ap: 0, mins: 30, rest: true, ok: { text: 'You sit. The chair creaks. For thirty minutes nothing happens, which is its own kind of mercy.' } },
          turn: { label: 'Turn it around', ap: 1, mins: 1, ok: { text: 'You spin it to face you. It rolls back to face the wall on its own, very slowly.', sanity: -4 } },
        } },
      { id: 'desk', at: [66, 48], name: 'cheap desk', desc: 'Laminate over particleboard. One drawer.',
        actions: {
          open: { label: 'Open the drawer', ap: 3, mins: 1, once: true, check: { skill: 'lockpick', dc: 15 },
            ok: { text: 'The drawer sticks, then gives. A brass key with a paper tag: "B-12".', give: ['strange_key'], xp: 8 },
            fail: { text: 'The drawer is jammed tight. You will need a better grip, or better luck.' } },
        } },
    ],
    loot: ['canned_food', 'notebook'],
  },

  l0_pillars: {
    level: 0, levelName: THRESHOLD, name: 'Pillar Hall', lore: ['shift'],
    temp: 21, light: 'Dim',
    desc: 'Square pillars stand in rows that do not quite line up. Muddy footprints cross the carpet and stop mid-room, as if their owner lifted off the floor.',
    ambient: 'A faint knocking comes from behind the eastern wall.',
    hints: [
      { if: { stat: 'PER', min: 7 }, text: '[Perception 7] Some footprints have too many toes.' },
      { if: { perk: 'sixth_sense' }, text: '[Sixth Sense] Something is pacing just out of sight. You should not linger.' },
    ],
    exits: [
      { dir: 'south', to: 'l0_hall', label: 'the humming corridor' },
      { dir: 'north', to: 'l0_door', label: 'a stained dead end', needs: [{ flag: 'found_door' }] },
      { dir: 'through the wall', to: 'l1_arrival', label: 'the flickering wall', needs: [{ flag: 'found_flicker' }] },
    ],
    objects: [
      { id: 'footprints', at: [40, 80], name: 'muddy footprints', desc: 'They lead nowhere. Mostly.',
        actions: {
          follow: { label: 'Follow the footprints', ap: 8, mins: 20, check: { skill: 'exploration', dc: 30 }, once: true,
            ok: { text: 'You track the faintest prints past where the others vanish — north, to a hallway you are sure was not there before.', flag: { found_door: true }, xp: 25, quest: { stained_door: 2 } },
            fail: { text: 'You walk in circles for twenty minutes and end up back where you started. The pillars seem pleased.', sanity: -5 } },
        } },
      { id: 'eastwall', at: [88, 40], name: 'eastern wall', desc: 'The knocking is coming from inside it.',
        actions: {
          listen: { label: 'Press your ear to it', ap: 2, mins: 2,
            ok: { text: 'Knock. Knock. Knock. Then a pause — like it is listening back.', sanity: -3 },
            perk: { walls_have_ears: 'The faint second knock is out of time with your own heartbeat. Its source remains unclear.' } },
          knock: { label: 'Knock back', ap: 2, mins: 1, ok: { text: 'You knock. The sound returns from behind you, a beat before your knuckles strike.', sanity: -6 } },
          study: { label: 'Study the flicker', ap: 3, mins: 4, once: true, check: { skill: 'geography', dc: 24 },
            ok: { text: 'For a second the wallpaper seems translucent. You mark the spot where the wall loses its outline.', flag: { found_flicker: true }, lore: ['threshold_exit'], xp: 15 },
            fail: { text: 'The fluorescent lights stutter in your peripheral vision. You cannot place the shimmer.' } },
        } },
    ],
    loot: ['dirty_water', 'chalk'],
  },

  l0_alcove: {
    level: 0, levelName: THRESHOLD, name: 'Flickering Alcove',
    temp: 23, light: 'Flickering',
    desc: 'A recessed alcove where an old vending machine leans against the wallpaper. Its glass is fogged from the inside.',
    hints: [{ if: { flag: 'morse_west' }, text: 'This is where the flickering pointed you.' }],
    exits: [{ dir: 'east', to: 'l0_hall', label: 'the humming corridor' }],
    objects: [
      { id: 'vending', at: [61, 38], name: 'old vending machine', desc: 'Condition 64%. Rows of almond water behind fogged glass.',
        state: (w) => w.flag('vending_power') ? 'Humming, lit from inside.' : 'Power disconnected.',
        actions: {
          inspect: { label: 'Inspect the contents', ap: 1, mins: 1, ok: { text: 'Six bottles of almond water and something wrapped in foil labelled "FOR NEXT PERSON".' } },
          power: { label: 'Restore its power', ap: 10, mins: 20, if: { notFlag: 'vending_power' }, needs: { item: 'copper_wire' }, check: { skill: 'repair', dc: 35 },
            ok: { text: 'You splice copper wire into the dead feed. The machine shudders, then lights up.', take: ['copper_wire'], flag: { vending_power: true }, xp: 40, rep: { wanderers: 8 } },
            fail: { text: 'Sparks. The wire melts into a useless lump.', take: ['copper_wire'], hp: -8 } },
          interface: { label: 'Interface with its circuits', ap: 8, mins: 10, if: [{ ability: 'electronic_interface' }, { notFlag: 'vending_power' }], check: { skill: 'science', dc: 30 },
            ok: { text: 'You reach into its logic board and coax the dead relay closed. The machine shudders awake.', flag: { vending_power: true }, xp: 40, rep: { wanderers: 8 } },
            fail: { text: 'Its firmware screams back at you in a language of static.', sanity: -5 } },
          buy: { label: 'Buy almond water (5 scrip)', ap: 1, mins: 1, if: { flag: 'vending_power' }, cost: 5, ok: { text: 'Clunk. The bottle is ice cold.', give: ['almond_water'] } },
          shake: { label: 'Shake the machine', ap: 6, mins: 2, check: { stat: 'STR', dc: 6 },
            ok: { text: 'You rock it hard. A bottle drops into the tray.', give: ['almond_water'], once: true },
            fail: { text: 'It barely moves. Something inside rattles, mocking.' } },
          coin: { label: 'Check the coin return', ap: 1, mins: 1, once: true, ok: { text: 'Three tokens of B.N.T.G. scrip, left behind by somebody in a hurry.', scrip: 3 } },
          under: { label: 'Search underneath', ap: 4, mins: 3, once: true, check: { skill: 'investigation', dc: 20 },
            ok: { text: 'Flat on the carpet, you find a ceramic fuse taped under the base. Someone hid it on purpose.', give: ['fuse'], xp: 15 },
            fail: { text: 'Dust and a dead moth. Your fingers come back yellow.' } },
        } },
    ],
    loot: ['almond_water'],
  },

  l0_door: {
    level: 0, levelName: THRESHOLD, name: 'Stained Doorway',
    temp: 19, light: 'Dim', tight: true,
    desc: 'The hallway narrows to a wooden door blotched with water stains. Air moves under it — cold, smelling of concrete and rain.',
    exits: [
      { dir: 'south', to: 'l0_pillars', label: 'the pillar hall' },
      { dir: 'through the door', to: 'l1_arrival', label: 'Level 1', needs: [{ flag: 'door_open' }] },
    ],
    objects: [
      { id: 'door', at: [48, 40], name: 'stained wooden door', desc: 'Swollen with moisture. No handle on this side — just a keyhole.',
        actions: {
          listen: { label: 'Listen at the door', ap: 1, mins: 1, ok: { text: 'Dripping water. A distant generator. Somebody laughing, far away. People.' } },
          unlock: { label: 'Use the B-12 key', ap: 2, mins: 1, if: { notFlag: 'door_open' }, needs: { item: 'strange_key' },
            ok: { text: 'The key turns with a gritty click. The door sighs open onto cold concrete.', flag: { door_open: true }, xp: 30, quest: { stained_door: 3 } } },
          pick: { label: 'Pick the lock', ap: 10, mins: 10, if: { notFlag: 'door_open' }, check: { skill: 'lockpick', dc: 40 },
            ok: { text: 'A bent paperclip and patience. The lock gives.', flag: { door_open: true }, xp: 35, quest: { stained_door: 3 } },
            fail: { text: 'The pins will not set. Something on the other side of the hall laughs at you, quietly.', sanity: -3 } },
          phase: { label: 'Phase through it', ap: 15, mins: 2, if: [{ ability: 'phasing' }, { notFlag: 'door_open' }], check: { skill: 'composure', dc: 30 },
            ok: { text: 'You let yourself go thin and pass through the wet wood. On the other side, you find the latch and let the door swing open behind you.', flag: { door_open: true }, xp: 30, quest: { stained_door: 3 } },
            fail: { text: 'You get halfway. The door does not like it. Neither do you.', hp: -6, sanity: -4 } },
          force: { label: 'Shoulder it open', ap: 20, mins: 5, if: { notFlag: 'door_open' }, check: { stat: 'STR', dc: 7 },
            ok: { text: 'The swollen wood splinters. You stumble through into cold air.', flag: { door_open: true }, xp: 25, quest: { stained_door: 3 } },
            fail: { text: 'You bounce off. Your shoulder will remember that.', hp: -8 } },
        } },
    ],
  },

  // ───────────────────────── LEVEL 1 ─────────────────────────
  l1_arrival: {
    level: 1, levelName: HABITABLE, name: 'Concrete Expanse',
    temp: 14, light: 'Flickering',
    desc: 'A vast concrete space like an endless parking garage. Puddles reflect the lights. Supply crates sit stacked where no one put them. Fog hangs low.',
    hints: [{ if: { stat: 'PER', min: 4 }, text: '[Perception 4] Warm light and voices to the east. A settlement.' }],
    encounter: { entity: 'hound', chance: 0.08 },
    exits: [
      { dir: 'back', to: 'l0_door', label: 'the stained door to Level 0' },
      { dir: 'east', to: 'l1_camp', label: 'the outpost lights' },
      { dir: 'north', to: 'l1_crates', label: 'the crate aisles' },
    ],
    npcs: ['kade', 'theo'],
    objects: [
      { id: 'puddle', at: [28, 82], name: 'puddle', desc: 'Clear water. Mostly.',
        actions: {
          examine: { label: 'Examine the water', ap: 2, mins: 2, check: { skill: 'survival', dc: 25 },
            ok: { text: 'The surface ripples against the direction of the draft. Not safe to drink — but you collect it anyway, in case.', give: ['dirty_water'], once: true, xp: 6 },
            fail: { text: 'It looks fine. You are not sure what fine means anymore.' } },
        } },
    ],
    loot: ['canned_food', 'dirty_water', 'flare'],
  },

  l1_camp: {
    level: 1, levelName: HABITABLE, name: 'Threshold Outpost', lore: ['outpost'],
    temp: 18, light: 'Warm', safe: true,
    desc: 'Tarps strung between pillars, folding tables piled with salvage, and the smell of something cooking. A B.N.T.G. trading post — the nearest thing to a town.',
    state: (w) => w.shared('generator') ? 'String lights glow overhead. The fridge hums.' : 'The string lights are dead. Lanterns burn low, and the fridge sweats spoiled food.',
    exits: [
      { dir: 'west', to: 'l1_arrival', label: 'the concrete expanse' },
      { dir: 'south', to: 'l1_maint', label: 'the maintenance corridor' },
      { dir: 'east', to: 'l1_generator', label: 'the generator room' },
    ],
    npcs: ['arthur', 'rosa'],
    objects: [
      { id: 'board', at: [30, 38], name: 'notice board', desc: 'Corkboard covered in handwritten notes.',
        actions: {
          read: { label: 'Read the notices', ap: 0, mins: 3, ok: { text: '"MISSING: Dale & Petra, last seen near the south maintenance door." · "Generator down AGAIN — see Arthur." · "Do NOT answer knocking." · A patrol has pinned an arrival report beside the notices.', quest: { voices: 1 }, lore: ['field_notes', 'trade_group', 'arrival_report'] } },
        } },
      { id: 'bedroll', at: [55, 88], name: 'spare bedroll', desc: 'Thin, but dry. Rent free tonight.',
        actions: { sleep: { label: 'Sleep (8 hours)', ap: 0, mins: 480, rest: true, full: true, ok: { text: 'You sleep among strangers. Somebody hums while you drift off. For once, you dream of nothing.' } } } },
    ],
  },

  l1_maint: {
    level: 1, levelName: HABITABLE, name: 'Maintenance Corridor',
    temp: 13, light: 'Flickering', tight: true,
    desc: 'Pipes sweat along a narrow corridor. A rusty maintenance door stands to your right. A half-empty bottle of almond water sits beside a flickering lamp. Two voices argue beyond the door.',
    hints: [
      { if: { stat: 'PER', min: 6 }, text: '[Perception 6] One of the voices sounds unusually repetitive.' },
      { if: { perk: 'human_calculator' }, text: '[Human Calculator] The argument loops every 41 seconds, word-for-word.' },
    ],
    exits: [{ dir: 'north', to: 'l1_camp', label: 'the outpost' }],
    objects: [
      { id: 'bottle', at: [58, 93], name: 'half-empty almond water', desc: 'Someone left it here. Recently.',
        actions: { take: { label: 'Take a sample', ap: 1, mins: 0, once: true, ok: { text: 'The cap is loose. You keep it separate from your drinking water.', give: ['dirty_water'], lore: ['almond_water'] } } } },
      { id: 'mdoor', at: [54, 52], name: 'rusty maintenance door', desc: 'Steel, flaking rust. The voices come from behind it.',
        state: (w) => w.flag('voices_resolved') ? 'Silent now.' : 'Two voices, arguing.',
        actions: {
          listen: { label: 'Listen through the door', ap: 2, mins: 2, if: { notFlag: 'voices_resolved' },
            ok: { text: '"—told you we should have stayed—" "—told you we should have stayed—". Both voices say the same sentence, with identical timing.', flag: { heard_loop: true }, quest: { voices: 2 }, sanity: -4 } },
          knock: { label: 'Knock and introduce yourself', ap: 1, mins: 1, if: { notFlag: 'voices_resolved' },
            ok: { text: 'The arguing stops mid-word. A pleasant voice says: "Oh thank god. Come in, the door sticks." The handle starts turning from the inside.', combat: 'skinstealer' } },
          barricade: { label: 'Barricade the door', ap: 15, mins: 15, if: { notFlag: 'voices_resolved' }, check: { stat: 'STR', dc: 5 },
            ok: { text: 'You wedge a pipe through the handle and stack crates against it. The voices stop. Then, very calmly, both say your name.', flag: { voices_resolved: true }, shared: { maint_barricaded: true }, xp: 40, quest: { voices: 3 }, rep: { wanderers: 10 }, sanity: -6 },
            fail: { text: 'The crates slip. The handle rattles. You back away.', sanity: -4 } },
          open: { label: 'Open the door', ap: 2, mins: 0, if: { notFlag: 'voices_resolved' }, ok: { text: 'Two people stand inside, smiling the same smile. Their skin does not fit right.', combat: 'skinstealer' } },
        } },
    ],
    loot: ['flare'],
  },

  l1_generator: {
    level: 1, levelName: HABITABLE, name: 'Generator Room',
    temp: 16, light: 'Emergency',
    desc: 'An old diesel generator squats under a web of cables. Fuel cans line the wall. The gauges sit at zero.',
    state: (w) => w.shared('generator') ? 'The generator chugs steadily. The whole outpost has power.' : 'Dead and silent. The fuse housing is open and empty.',
    exits: [{ dir: 'west', to: 'l1_camp', label: 'the outpost' }],
    objects: [
      { id: 'generator', at: [52, 52], name: 'diesel generator', desc: 'A 1970s workhorse. Someone has been keeping it alive with prayer.',
        actions: {
          diagnose: { label: 'Diagnose the fault', ap: 5, mins: 10, check: { skill: 'repair', dc: 20 },
            ok: { text: 'Fuel is fine. The 30A fuse blew and took the starter wiring with it. You need a ceramic fuse — and the skill to rewire the starter.', flag: { gen_diagnosed: true }, quest: { generator: 2 }, xp: 10 },
            fail: { text: 'You stare at cables until they blur. It is broken. That much you know.' } },
          repair: { label: 'Repair the generator', ap: 20, mins: 45, if: { notShared: 'generator' }, needs: [{ item: 'fuse' }, { tool: true }], check: { skill: 'repair', dc: 40 },
            ok: { text: 'Fuse seated, starter rewired. You yank the cord — once, twice — and the generator roars. Across the outpost, people cheer.', take: ['fuse'], shared: { generator: true }, xp: 60, rep: { bntg: 15, wanderers: 10 }, quest: { generator: 3 } },
            fail: { text: 'You crank it. It coughs a black cloud and dies. The fuse survived, at least.', hp: -4 } },
          plug: { label: 'Charge from the generator', ap: 0, mins: 30, if: [{ bio: 'mechanical' }, { shared: 'generator' }], ok: { text: 'Clean, steady power. You feel your thoughts line up.', need: -80, sanity: 5 } },
          refuel: { label: 'Top up the fuel', ap: 5, mins: 5, if: { shared: 'generator' }, ok: { text: 'You top up the tank. Somebody will have it easier tonight.', shared: { generator: true }, xp: 5 } },
        } },
      { id: 'cans', at: [20, 75], name: 'fuel cans', desc: 'Most are empty.',
        actions: { search: { label: 'Search the cans', ap: 3, mins: 3, once: true, ok: { text: 'Behind the last can: a roll of copper wire and a flare.', give: ['copper_wire', 'flare'] } } } },
    ],
  },

  l1_crates: {
    level: 1, levelName: HABITABLE, name: 'Crate Aisles', lore: ['utility_entrance'],
    temp: 12, light: 'Dim',
    desc: 'Aisles of unmarked crates on steel shelving. They appear on Level 1 from nowhere. Wanderers crack them open for whatever the Backrooms decided to give.',
    encounter: { entity: 'hound', chance: 0.15 },
    exits: [{ dir: 'south', to: 'l1_arrival', label: 'the concrete expanse' }, { dir: 'north', to: 'l2_utility', label: 'a long pipe-lined passage' }],
    objects: [
      { id: 'crate', at: [22, 35], name: 'sealed crate', desc: 'Nailed shut. Stencil reads only "1".',
        actions: {
          pry: { label: 'Pry it open', ap: 12, mins: 15, check: { stat: 'STR', dc: 5 }, cooldown: 360,
            ok: { text: 'Nails shriek. Inside, packed in shredded paper:', lootRoll: ['canned_food', 'almond_water', 'first_aid', 'flare', 'kitchen_knife', 'copper_wire', 'flare_gun'], xp: 12 },
            fail: { text: 'The lid will not budge. You could find something to lever it with.' } },
        } },
      { id: 'shelf', at: [77, 22], name: 'top shelf', desc: 'Something glints up there.',
        actions: {
          climb: { label: 'Climb up', ap: 10, mins: 3, once: true, check: { stat: 'AGI', dc: 5 },
            ok: { text: 'You haul yourself up. Wedged against the wall: a toolkit, rust on the hinges but complete.', give: ['toolkit'], xp: 15 },
            fail: { text: 'The shelving sways. You drop back down hard.', hp: -7 } },
        } },
    ],
    loot: ['canned_food', 'flare', 'copper_wire'],
  },
  l2_utility: {
    level: 2, levelName: 'Level 2 — Abandoned Utility Halls', name: 'Series Junction', lore: ['utility_exit', 'service_junction'],
    temp: 17, light: 'Dim', tight: true,
    desc: 'The pipe-lined tunnel opens into a service chamber. A steel catwalk hangs above the concourse, and a ramp drops into the trench beneath it. A scratched numeral marks the way back.',
    state: (w) => w.flag('utility_blackout') ? 'The circuit is dead. Only the return marker catches what light remains.' : 'An amber buzz comes from the lamps overhead.',
    exits: [{ dir: 'back', to: 'l1_crates', label: 'the marked steel doorway' }],
    encounter: { entity: 'smiler', chance: 0.18, if: { flag: 'utility_blackout' } },
    objects: [
      { id: 'cutout', name: 'service cutout', desc: 'A cracked isolator in a run of exposed cable.',
        actions: {
          diagnose: { label: 'Trace the lighting circuit', ap: 3, mins: 4, once: true, check: { skill: 'frontrooms_knowledge', dc: 24 },
            ok: { text: 'You trace one path through all the fixtures. Open this connection and the whole line will go out.', lore: ['series_lights'], xp: 10 },
            fail: { text: 'All the conduits disappear into the same ceiling recess. You cannot tell which line is which.' } },
          toggle: { label: 'Open the cutout', ap: 3, mins: 1, if: { notFlag: 'utility_blackout' },
            ok: { text: 'The lamps go out together. The last filament fades over the steel doorway.', flag: { utility_blackout: true }, lore: ['series_lights'],
              combatChance: { entity: 'smiler', chance: 0.22 } } },
          reset: { label: 'Close the cutout', ap: 3, mins: 1, if: { flag: 'utility_blackout' },
            ok: { text: 'The circuit closes. Amber light returns along the tunnel.', flag: { utility_blackout: false } } },
        },
      },
      { id: 'cache', name: 'trench service crate', desc: 'A weathered crate on the lowest landing.',
        actions: { pry: { label: 'Salvage the crate', ap: 4, mins: 3, once: true,
          ok: { text: 'Inside the dry corner of the crate are a battery cell and spare copper wire.', give: ['battery_cell', 'copper_wire'], xp: 12 } } } },
    ],
    loot: ['copper_wire', 'battery_cell'],
  },
  // ───────────────────────── TEST ROOM (developer sandbox, reachable from the menu) ─────────────────────────
  testroom: {
    level: 1, levelName: HABITABLE, name: 'Test Room', lore: ['outpost'],
    temp: 20, light: 'Bright', safe: true,
    desc: 'A clean concrete hall that should not exist. People stand about as if waiting for a test to begin; benches, machines and props line the walls.',
    state: (w) => w.flag('test_blackout') ? 'The test circuit is open. The room is dark.' : 'The test circuit is closed. Lights steady.',
    exits: [{ dir: 'back', to: 'l1_arrival', label: 'back to the expanse' }],
    npcs: ['tess', 'bram', 'nova', 'ivo'],
    objects: [
      { id: 'vending', name: 'test vending machine', desc: 'A vending machine with a hand-written TEST sticker.',
        actions: {
          power: { label: 'Restore its power', ap: 2, mins: 1, if: { notFlag: 'vending_power' }, ok: { text: 'You flip the breaker. The machine hums to life.', flag: { vending_power: true }, xp: 5 } },
          buy: { label: 'Buy almond water (5 scrip)', ap: 1, mins: 1, if: { flag: 'vending_power' }, cost: 5, ok: { text: 'Clunk. The bottle is ice cold.', give: ['almond_water'] } },
          off: { label: 'Cut its power', ap: 1, mins: 1, if: { flag: 'vending_power' }, ok: { text: 'The hum dies.', flag: { vending_power: false } } },
        } },
      { id: 'cutout', name: 'lighting breaker', desc: 'A breaker box wired to the room lights.',
        actions: {
          open: { label: 'Open the breaker (blackout)', ap: 1, mins: 1, if: { notFlag: 'test_blackout' }, ok: { text: 'The lights die one by one.', flag: { test_blackout: true } } },
          close: { label: 'Close the breaker', ap: 1, mins: 1, if: { flag: 'test_blackout' }, ok: { text: 'Light returns.', flag: { test_blackout: false } } },
        } },
      { id: 'desk', name: 'test desk', desc: 'A steel desk with a lockable drawer.',
        actions: {
          search: { label: 'Search the drawer', ap: 1, mins: 2, once: true, ok: { text: 'A flare, a battery cell and some scrip.', give: ['flare', 'battery_cell'], scrip: 10 } },
          sit: { label: 'Sit down and think', ap: 0, mins: 10, ok: { text: 'You sit and breathe. Time passes.', sanity: 3 } },
        } },
      { id: 'crate', name: 'supply crate', desc: 'A sealed crate.',
        actions: { pry: { label: 'Pry it open', ap: 4, mins: 3, once: true, check: { stat: 'STR', dc: 4 }, ok: { text: 'Inside: rations and wire.', give: ['canned_food', 'copper_wire'], xp: 5 }, fail: { text: 'It will not budge.' } } } },
      { id: 'generator', name: 'dummy generator', desc: 'A generator frame with no engine.',
        actions: { kick: { label: 'Kick it', ap: 1, mins: 1, ok: { text: 'A hollow clang rings out across the hall.' } } } },
      { id: 'backpack', name: 'abandoned backpack', desc: 'Somebody left this.',
        actions: { search: { label: 'Search it', ap: 1, mins: 1, once: true, ok: { text: 'Bandages and a bottle of water.', give: ['first_aid', 'almond_water'] } } } },
      { id: 'door', name: 'wooden door', desc: 'A door in a frame, to open and close.',
        actions: {
          open: { label: 'Open the door', ap: 0, mins: 0, if: { notFlag: 'door_open' }, ok: { text: 'The door swings open.', flag: { door_open: true } } },
          close: { label: 'Close the door', ap: 0, mins: 0, if: { flag: 'door_open' }, ok: { text: 'The door closes.', flag: { door_open: false } } },
        } },
      { id: 'puddle', name: 'puddle', desc: 'Still water on the floor.', actions: { splash: { label: 'Splash through it', ap: 0, mins: 0, ok: { text: 'You splash. Ripples spread.' } } } },
    ],
    loot: [],
  },
};

export const QUESTS = {
  stained_door: { name: 'Through the Stained Door', stages: { 1: 'Find a way out of Level 0.', 2: 'You found a stained door north of the pillar hall. Get it open.', 3: 'You reached Level 1.' }, done: 3 },
  generator: { name: 'Power to the Outpost', stages: { 1: 'Arthur needs the outpost generator running again.', 2: 'The generator needs a ceramic fuse and tools. Then a Repair check.', 3: 'The generator runs. Tell Arthur.', 4: 'Arthur paid you. The outpost has light.' }, done: 4 },
  voices: { name: 'Voices Behind the Door', stages: { 1: 'Dale and Petra went missing near the south maintenance door.', 2: 'The voices behind the door repeat themselves. Something is wrong.', 3: 'The thing behind the door is dealt with. Report to Kade (M.E.G.).', 4: 'Kade logged your report. M.E.G. owes you.' }, done: 4 },
};
