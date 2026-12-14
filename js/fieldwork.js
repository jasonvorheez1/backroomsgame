import { S, gainXP, hasItem, save, skill } from './rpg.js';
import { SKILLS } from './data/rules.js';
import { CONTINUITY, NPC_LORE } from './data/lore.js';
import { ENTRIES, EVIDENCE, levelProfile } from './lore.js';

export const fieldModes = () => Object.fromEntries(Object.entries(S.lore.evidence).map(([id, value]) => [id, value.state]));

export function recordLore(id, state, via) {
  const entry = ENTRIES[id];
  if (!entry) return false;
  if (entry.layer === 'rumor') state = 'rumored';
  const current = S.lore.evidence[id];
  if (EVIDENCE[current?.state] >= EVIDENCE[state]) return false;
  S.lore.evidence[id] = { state, via, source: entry.source || null, release: CONTINUITY.release };
  return true;
}

export function recordArrival(loc, visited) {
  const profile = levelProfile(loc);
  recordLore('wanderer', 'observed', 'Field archive');
  recordLore(profile?.entry, 'observed', loc.name);
  for (const id of loc.lore || []) recordLore(id, 'observed', loc.name);
  for (const id of visited) {
    const entry = levelProfile(id)?.entry;
    if (entry) recordLore(entry, 'observed', id.name);
  }
}

export function researchLore(id, notify, { safe, spendTime }) {
  const entry = ENTRIES[id];
  const evidence = S.lore.evidence[id];
  if (!entry || evidence?.state !== 'observed') return;
  if (!safe && !hasItem('notebook')) return notify('You need a notebook or a safe place to compare your notes.', 'dim');
  const have = skill(entry.skill);
  const old = S.lore.attempts[id] ?? -1;
  if (old >= have) return notify('Your notes still reach the same conclusion.', 'dim');
  S.lore.attempts[id] = have;
  spendTime(5);
  if (S.hp <= 0) { save(); return; }
  const label = `[${SKILLS[entry.skill][0]} ${have}/${entry.dc}]`;
  if (have >= entry.dc) {
    recordLore(id, 'verified', 'Field research');
    gainXP(8, (line) => notify(line, 'level'));
    notify(`${label} ${entry.finding}`, 'hint');
  } else {
    S.practice[entry.skill] = (S.practice[entry.skill] || 0) + 1;
    S.lore.attempts[id] = skill(entry.skill);
    notify(`${label} You note the details, but their meaning remains unclear.`, 'dim');
  }
  save();
}

export function interview(npc, id, notify) {
  const literacy = NPC_LORE[npc]?.[id];
  const entry = ENTRIES[id];
  if (!literacy || !entry) return null;
  const have = skill(entry.skill);
  const passed = have >= entry.dc;
  const confirmed = passed && literacy === 'verified' && entry.layer !== 'rumor';
  const added = recordLore(id, confirmed ? 'verified' : literacy === 'rumored' ? 'rumored' : 'observed', 'Interview');
  if (added && passed) gainXP(5, (line) => notify(line, 'level'));
  save();
  return { confirmed, text: confirmed ? entry.finding : entry.observation, status: confirmed ? 'Documented' : literacy === 'rumored' ? 'Hearsay' : 'Field testimony' };
}
