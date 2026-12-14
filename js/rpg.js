// Character model, derived stats, checks, progression and saving.
import { SKILLS, OCCUPATIONS, ITEMS, PERKS, KNOWLEDGE_BACKGROUNDS } from './data/rules.js';
import { START } from './data/world.js';
import { NPCS } from './data/cast.js';
import { BIOLOGY, SIZES, humanProfile } from './data/biology.js';
import { CONTINUITY } from './data/lore.js';

const SAVE_KEY = 'bw_save_v1';
export let S = null; // the one character

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export function newCharacter({ name, occupation, special, traits, profile }) {
  const occ = OCCUPATIONS[occupation];
  S = {
    v: 3, name, occupation, special: { ...special }, traits: [...traits], perks: [], profile: profile || humanProfile(),
    held: null, props: {}, drops: {}, vertical: {},
    practice: {}, level: 1, xp: 0, pendingPerks: 0,
    hp: 0, ap: 0, thirst: 10, sanity: 85, scrip: 10,
    inv: {}, equipped: null, loc: START, visited: {}, flags: {}, done: {}, cooldowns: {},
    quests: {}, rep: { meg: 0, bntg: 0, wanderers: 0 }, npc: {}, companion: null,
    time: 8 * 60, log: [],
    lore: { release: CONTINUITY.release, evidence: {}, attempts: {}, notes: {}, visits: {}, photos: {} },
  };
  for (const it of occ.items) addItem(it);
  const w = Object.keys(S.inv).find((i) => ITEMS[i].weapon);
  if (w) S.equipped = w;
  S.hp = maxHP(); S.ap = maxAP();
  for (const id in NPCS) S.npc[id] = { disp: NPCS[id].disposition + (has('trait', 'familiar') ? 15 : 0), memory: [], met: false };
  save();
  return S;
}

export function load() {
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) S = JSON.parse(raw); } catch { S = null; }
  if (S) {
    for (const id in NPCS) S.npc[id] ??= { disp: NPCS[id].disposition, memory: [], met: false };
    S.profile ??= humanProfile(); S.props ??= {}; S.drops ??= {}; S.held ??= null;
    S.vertical ??= {};
    S.lore ??= { release: CONTINUITY.release, evidence: {}, attempts: {}, notes: {}, visits: {}, photos: {}, legacyVending: true };
    S.lore.photos ??= {};
    if (S.flags.sh_vending_power) S.flags.vending_power = true;
  }
  return S;
}
export function save() { if (S) localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }
export function wipe() { localStorage.removeItem(SAVE_KEY); S = null; }

export function has(kind, id) {
  if (kind === 'trait') return S.traits.includes(id);
  if (kind === 'perk') return S.perks.includes(id);
  return false;
}

export function skill(id) {
  const [, stat] = SKILLS[id];
  const sp = S.special;
  let v = 2 + sp[stat] * 2 + Math.ceil(sp.LCK / 2);
  if (OCCUPATIONS[S.occupation].tags.includes(id)) v += 15;
  v += KNOWLEDGE_BACKGROUNDS[S.occupation]?.[id] || 0;
  if (has('perk', 'field_scholar') && ['geography', 'entity_studies', 'anomalous_science', 'survival_knowledge', 'faction_history', 'object_research', 'architecture', 'frontrooms_knowledge'].includes(id)) v += 8;
  v += S.practice[id] || 0;
  v += S.profile.skillMods?.[id] || 0;
  const AB = { night_vision: { exploration: 10 }, keen_smell: { survival: 10, investigation: 10 }, telepathy: { speech: 10 },
    shapeshift: { sneak: 15 }, electronic_interface: { repair: 10, science: 10 } };
  for (const a of S.profile.abilities) v += AB[a.tag]?.[id] || 0;
  if (id === 'sneak') v += size().sneak;
  if ((id === 'lockpick' || id === 'repair' || id === 'medicine') && !canGrasp()) v -= 20;
  return clamp(v, 0, 100);
}

// ── body & biology ──
export const ab = (tag) => !!S?.profile?.abilities?.some((a) => a.tag === tag);
export const bio = () => BIOLOGY[S.profile.biology] || BIOLOGY.organic;
export const size = () => SIZES[S.profile.size] || SIZES.medium;
export const canGrasp = () => ab('telekinesis') || S.profile.anatomy.grasp.some((g) => g !== 'none');
export function graspWord() {
  const g = S.profile.anatomy.grasp.filter((x) => x !== 'none');
  if (!g.length) return ab('telekinesis') ? 'your mind' : null;
  return { hands: 'your hands', paws: 'your paws', claws: 'your claws', mouth: 'your mouth', tail: 'your tail', tentacles: 'your tentacles',
    pseudopods: 'a pseudopod', telekinesis: 'your mind', mechanical_grippers: 'your grippers' }[g[0]] || 'what you have';
}
export const stat = (k) => S.special[k] + (k === 'STR' ? size().str : 0);
export const canFly = () => S.profile.anatomy.locomotion.some((l) => l === 'fly' || l === 'hover') || ab('flight') || ab('hover');

export const maxHP = () => Math.max(20, 60 + S.special.END * 8 + (S.level - 1) * 5 + (has('perk', 'toughness') ? 20 : 0) + size().hp);
export const maxAP = () => 60 + S.special.AGI * 3 + (has('perk', 'action_boy') ? 15 : 0) + (ab('extra_limbs') ? 10 : 0);
export const carryMax = () => Math.max(5, 25 + stat('STR') * 5 + (has('trait', 'packrat') ? 15 : 0) + (ab('extra_limbs') ? 10 : 0));
export const carryNow = () => Object.entries(S.inv).reduce((t, [k, n]) => t + (ITEMS[k]?.w || 0) * n, 0);

export const hour = () => Math.floor((S.time % 1440) / 60);
export const isNight = () => hour() < 6 || hour() >= 22;
export function clock() {
  const d = Math.floor(S.time / 1440) + 1, h = hour(), m = S.time % 60;
  return `Day ${d} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ── checks ──
function situational(skillId, statId) {
  let m = 0;
  if (has('trait', 'loner') && !S.companion) m += 10;
  if ((ab('night_vision') || has('trait', 'nightowl') && isNight()) && (statId === 'PER' || ['exploration', 'investigation'].includes(skillId))) m += 10;
  if (S.sanity < 30) m -= 10;
  if (S.thirst > 80) m -= 10;
  return m;
}

// Probability of success for an environmental check: {skill, dc} or {stat, dc}
export function chance(check, extra = 0) {
  if (!check) return 100;
  if (check.stat) return clamp(Math.round(50 + (stat(check.stat) - check.dc) * 12 + situational(null, check.stat) + extra), 5, 95);
  return clamp(Math.round(50 + (skill(check.skill) - check.dc) * 1.5 + situational(check.skill) + extra), 5, 95);
}

// Roll a check; returns {ok, chance, roll, gained}
export function roll(check, extra = 0) {
  const c = chance(check, extra);
  const r = rand(1, 100);
  const ok = r <= c;
  let gained = null;
  if (ok && check?.skill && Math.random() < 0.6 && skill(check.skill) < 100) {
    S.practice[check.skill] = (S.practice[check.skill] || 0) + 1;
    gained = check.skill;
  }
  return { ok, chance: c, roll: r, gained };
}

// Deterministic dialogue threshold, FNV style: [Speech 45]
export function threshold(skillId, need) {
  let v = skill(skillId);
  if (skillId === 'speech' && has('perk', 'silver_tongue')) v += 15;
  return { ok: v >= need, have: v };
}

// ── progression ──
export const xpForNext = () => S.level * 100;
export function gainXP(n, notify) {
  if (!n) return;
  S.xp += n;
  while (S.xp >= xpForNext()) {
    S.xp -= xpForNext();
    S.level++;
    S.pendingPerks++;
    S.hp = maxHP();
    notify?.(`LEVEL UP — you are now level ${S.level}. Choose a perk.`);
  }
}
export const availablePerks = () => Object.keys(PERKS).filter((p) => !S.perks.includes(p));

// ── inventory ──
export function addItem(id, n = 1) {
  if (ITEMS[id]?.scrip) { S.scrip += ITEMS[id].scrip * n; return; }
  S.inv[id] = (S.inv[id] || 0) + n;
}
export function removeItem(id, n = 1) {
  if (!S.inv[id]) return false;
  S.inv[id] -= n;
  if (S.inv[id] <= 0) { delete S.inv[id]; if (S.equipped === id) S.equipped = null; }
  return true;
}
export const hasItem = (id) => (S.inv[id] || 0) > 0;
export const hasTool = () => hasItem('toolkit') || hasItem('multitool') || has('perk', 'jury_rigging') || ab('electronic_interface');

export function addSanity(n) {
  if (n < 0) {
    if (has('trait', 'skeptic')) n = Math.round(n / 2);
    if (ab('sanity_ward')) n = Math.round(n / 2);
    if (has('trait', 'curious')) n = Math.round(n * 1.5);
  }
  S.sanity = clamp(S.sanity + n, 0, 100);
}
