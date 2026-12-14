# AudioWorks asset workflow

Banks live in `audio/*.zip` (stored ZIPs, fetched by HTTP Range), indexed by `audio/index.json`; `audio/soundmap.json` maps the
logical names game code uses (`door.wood.open`, `impact.obj.drum`, `ui.levelup`, ambience presets) onto bank ids.

Add sounds (originals stay outside the project):

    node tools/pack-audio.mjs ~/my-sounds/doors --bank door --prefix door [--bitrate 48]

Re-packing a bank replaces only that bank; identical audio is shared across banks. IDs come from folders + file names
(`name_NN` files become variants). Then add or adjust aliases in `audio/soundmap.json` — patterns are exact ids, group
prefixes, or globs (`*`). Code never references bank ids directly. Debug: `?aw=stats`, `AudioWorks.report()`,
`AudioWorks.find('vault door')`, `AudioWorks.test()`.

Banks: amb (ambience), door, fol (foley), phys (physics), ui, wpn (weapons/combat), bank0 (music + misc).

## Added banks
`lib` — Grand Theft Auto IV explosions/melee + Iron Man 2 combat/objects/vehicles/weapons (ids `lib.gta.*`, `lib.im2.*`), mapped for future combat, destruction, industrial and sci-fi content.
`orig` — original sounds generated with `generate-sfx` for Wikidot entries (prompts below). Regenerate only if the prompt changes; the daily quota is shared.

- creature.hound.growl / hound.claws — Entity 8: "humanoid creature on all fours", growling, claws
- creature.skinstealer.mimic — Entity 10: repeats speech with unnerving precision
- creature.smiler.breath / smiler.lunge — Entity 3: lives in darkness, reacts to noise
- level.noclip.shimmer — Level 0 flickering-wall noclip exit
- level.overhead.unknown — Level 1 "unfamiliar sounds overhead"
- level.hum.fluorescent (loop) — Level 0 lights; level.utility.drone (loop) — Level 2 pipes/hum
