import assert from 'node:assert/strict';
import { LOCATIONS } from '../js/data/world.js';
import { LAYOUT } from '../js/data/layout.js';
import { ENTITIES } from '../js/data/cast.js';
import { ITEMS, SKILLS } from '../js/data/rules.js';
import { allowsEncounter, loreContext, searchLore, validateLore } from '../js/lore.js';
import { S, load, newCharacter, save } from '../js/rpg.js';
import { enterLore, exitsHere, go, npcsHere, perform } from '../js/engine.js';
import { interview, recordLore } from '../js/fieldwork.js';
import { room } from '../server.js';

assert.deepEqual(validateLore(LOCATIONS, ENTITIES, ITEMS, LAYOUT, SKILLS), []);
const invalid = { ...LOCATIONS, l0_hall: { ...LOCATIONS.l0_hall,
  npcs: ['theo'], encounter: { entity: 'hound' }, exits: [{ dir: 'south', to: 'l2_utility' }],
} };
const violations = validateLore(invalid, ENTITIES, ITEMS, LAYOUT, SKILLS).join('\n');
assert.match(violations, /NPC placement violates isolation/);
assert.match(violations, /Invalid encounter hound/);
assert.match(violations, /Unsupported traversal/);
assert.match(validateLore(LOCATIONS, ENTITIES, { ...ITEMS, almond_water: { ...ITEMS.almond_water, use: { hp: 999 } } }).join(), /Unsupported object properties/);

assert.equal(searchLore('Level 2')[0].id, 'utility');
assert.equal(searchLore('Where can I find hydration?')[0].id, 'almond_water');
assert.equal(allowsEncounter(LOCATIONS.l2_utility, 'skinstealer'), false);
assert.equal(allowsEncounter(LOCATIONS.l2_utility, 'smiler'), true);
const theo = JSON.parse(loreContext('Smiler', LOCATIONS.l1_arrival, { npc: 'theo' }));
assert.ok(theo.entries.every((e) => e.topic !== 'Smiler'));
const kade = JSON.parse(loreContext('Manila Room', LOCATIONS.l1_arrival, { npc: 'kade', modes: { manila: 'verified' } }));
assert.equal(kade.entries.find((e) => e.topic === 'The Manila Room').status, 'rumored');

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key),
  setItem: (key, value) => storage.set(key, value),
};
newCharacter({ name: 'Field Observer', occupation: 'researcher', traits: [],
  special: { STR: 5, PER: 8, END: 5, CHA: 4, INT: 8, AGI: 5, LCK: 5 } });
S.profile.species = 'Sentient lantern';
S.companion = 'theo';
enterLore();
assert.deepEqual(npcsHere(), []);
assert.equal(S.lore.evidence.isolation.state, 'observed');
assert.ok(go('north'));
assert.equal(exitsHere().find((e) => e.dir === 'through the wall').locked, true);
assert.equal(go('through the wall'), false);
const originalRandom = Math.random;
try {
  Math.random = () => 0;
  assert.ok(perform('eastwall', 'study').ok);
  Math.random = () => 0.99;
  assert.ok(go('through the wall'));
  assert.equal(S.quests.stained_door, 3);
  assert.ok(npcsHere().includes('theo'));
  assert.ok(go('north'));
  assert.ok(go('north'));
  assert.equal(S.loc, 'l2_utility');
  assert.equal(S.lore.evidence.utility.state, 'observed');
  assert.equal(perform('cutout', 'toggle'), null);
  S.pos = { loc: S.loc, x: 4.8, y: 3.05, z: -6.3 };
  assert.ok(perform('cutout', 'toggle').ok);
  assert.equal(S.flags.utility_blackout, true);
  assert.ok(perform('cutout', 'reset').ok);
  assert.equal(S.flags.utility_blackout, false);
  assert.equal(go('back'), false);
  S.pos.y = 0;
  assert.ok(go('back'));
} finally {
  Math.random = originalRandom;
}
assert.equal(interview('kade', 'manila', () => {}).confirmed, false);
assert.equal(recordLore('elevator', 'verified', 'A claim'), true);
assert.equal(S.lore.evidence.elevator.state, 'rumored');
save();
assert.equal(load().profile.species, 'Sentient lantern');
assert.equal(S.lore.evidence.utility.state, 'observed');

const received = { a: [], b: [] };
const connection = (id) => ({ id, identity: 'user', username: id, send: (message) => received[id].push(message) });
const [a, b] = [connection('a'), connection('b')];
let noteWrites = 0;
const host = { censor: (value) => value, broadcast: (message) => Object.values(received).forEach((messages) => messages.push(message)) };
const env = { DB: { prepare: () => ({ all: async () => ({ results: [] }), bind: () => ({ run: async () => ({ meta: { last_row_id: ++noteWrites } }) }) }) } };
const send = (conn, message) => room.onMessage(conn, JSON.stringify(message), host, env);
await room.onConnect(a, host, env);
await room.onConnect(b, host, env);
await send(a, { type: 'hello', loc: 'l0_hall', name: 'a' });
await send(b, { type: 'hello', loc: 'l0_hall', name: 'b' });
await send(a, { type: 'say', text: 'Can you hear me?' });
await send(a, { type: 'note', text: 'Is anyone here?' });
assert.equal(noteWrites, 0);
assert.equal(received.b.filter((m) => m.type === 'players').at(-1).players.length, 0);
assert.equal(received.b.some((m) => m.type === 'say'), false);
await send(a, { type: 'loc', loc: 'l1_arrival' });
await send(b, { type: 'loc', loc: 'l1_arrival' });
await send(a, { type: 'say', mode: 'whisper', to: 'b', text: 'Now I can hear you.' });
assert.equal(received.b.at(-1).type, 'say');
await send(a, { type: 'note', text: 'The outpost is east.' });
assert.equal(noteWrites, 1);
assert.equal(received.b.at(-1).type, 'note');
console.log('Lore validation, retrieval, discoveries, traversal and room isolation passed.');
