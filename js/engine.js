// The authoritative rules engine: it decides what happens; the AI only describes it.
import { S, save, skill, chance, roll, has, hasItem, hasTool, addItem, removeItem, gainXP, addSanity,
  maxHP, maxAP, clamp, rand, isNight, carryNow, carryMax, ab, bio, canGrasp, graspWord, canFly, size } from './rpg.js';
import { RULESETS } from './data/biology.js';
import { LOCATIONS, QUESTS, START } from './data/world.js';
import { ITEMS, SKILLS, FACTIONS } from './data/rules.js';
import { NPCS } from './data/cast.js';
import { net } from './net.js';
import { allowsEncounter, isIsolated, levelProfile, traversal } from './lore.js';
import { recordArrival, recordLore } from './fieldwork.js';
import { LAYOUT } from './data/layout.js';
import { floorBand } from './architecture.js';

// UI hooks, assigned by main.js
export const hooks = { log() {}, refresh() {}, combat() {}, death() {}, moved() {} };
const log = (t, c) => hooks.log(t, c);

// Sandbox characters keep a private copy of shared-world changes instead of altering everyone's world.
export const isSandbox = () => !RULESETS[S.profile?.ruleset || 'adventure'].shared;
const sharedGet = (k) => (isSandbox() && ('sh_' + k) in S.flags ? !!S.flags['sh_' + k] : net.shared(k));
export const W = { flag: (k) => !!S.flags[k], shared: sharedGet };
export function worldSend(msg) { if (!isSandbox()) net.send(msg); }
export const here = () => LOCATIONS[S.loc];
export const aloneHere = () => isIsolated(here());
export const elevationHere = () => S.pos?.loc === S.loc ? S.pos.y || 0 : 0;
export function objectOnFloor(obj) {
  if (!LAYOUT[S.loc]?.volume) return true;
  const anchor = LAYOUT[S.loc].objects[obj.id];
  const y = S.props[S.loc]?.[obj.id]?.y ?? anchor?.y ?? 0;
  return Math.abs(elevationHere() - y) <= 0.77;
}
export function enterLore() {
  recordArrival(here(), Object.keys(S.visited).filter((id) => S.visited[id]).map((id) => LOCATIONS[id]).filter(Boolean));
}

// ── conditions ──
export function cond(c) {
  if (!c) return true;
  if (Array.isArray(c)) return c.every(cond);
  if (c.stat) return S.special[c.stat] >= c.min;
  if (c.skill) return skill(c.skill) >= c.min;
  if (c.perk) return has('perk', c.perk);
  if (c.trait) return has('trait', c.trait);
  if (c.flag) return !!S.flags[c.flag];
  if (c.notFlag) return !S.flags[c.notFlag];
  if (c.shared) return sharedGet(c.shared);
  if (c.notShared) return !sharedGet(c.notShared);
  if (c.ability) return ab(c.ability);
  if (c.bio) return S.profile.biology === c.bio;
  if (c.item) return hasItem(c.item);
  if (c.tool) return hasTool();
  return true;
}
function needsText(n) {
  const list = Array.isArray(n) ? n : [n];
  return list.filter((c) => !cond(c)).map((c) => (c.item ? `needs ${ITEMS[c.item].name}` : c.tool ? 'needs tools' : 'locked')).join(', ');
}

export function npcsHere() {
  if (aloneHere()) return [];
  const ids = (here().npcs || []).filter((id) => S.companion !== id);
  if (S.companion && !ids.includes(S.companion)) ids.push(S.companion);
  return ids;
}

const key = (o, a) => `${S.loc}.${o}.${a}`;
// Actions that use senses or the whole body rather than something that can grip.
const BODY_ACTIONS = new Set(['listen', 'inspect', 'study', 'feel', 'read', 'examine', 'follow', 'sit', 'sleep', 'diagnose', 'knock', 'force', 'shake', 'barricade', 'climb', 'phase', 'interface', 'charge', 'plug', 'open']);
export const needsGrip = (actId) => !BODY_ACTIONS.has(actId);

export function checkLabel(check) {
  if (!check) return '';
  const name = check.stat ? check.stat : SKILLS[check.skill][0];
  return `[${name} ${chance(check, extra(check))}%]`;
}
function extra(check) {
  let e = 0;
  if (check?.skill === 'investigation' && has('trait', 'curious')) e += 10;
  if (check?.skill === 'science' && has('trait', 'skeptic')) e -= 10;
  return e;
}

// Actions for an object, with availability
export function actionsFor(obj) {
  if (!objectOnFloor(obj)) return [];
  if (obj.id === 'eastwall' && W.flag('found_flicker')) return [];
  const out = [];
  for (const [id, a] of Object.entries(obj.actions || {})) {
    if (!cond(a.if)) continue;
    const k = key(obj.id, id);
    if ((a.once || a.ok?.once) && S.done[k]) continue;
    let disabled = '';
    if (needsGrip(id) && !canGrasp()) disabled = 'nothing to grip with';
    else if (a.needs && !cond(a.needs)) disabled = needsText(a.needs);
    else if (a.cooldown && S.cooldowns[k] > S.time) disabled = 'picked clean for now';
    else if (a.cost && S.scrip < a.cost) disabled = 'not enough scrip';
    out.push({ id, label: a.label, check: a.check ? checkLabel(a.check) : '', ap: a.ap || 0, disabled });
  }
  return out;
}

// ── time & needs ──
export function passTime(mins, { rest = false } = {}) {
  if (!mins) return;
  S.time += mins;
  const B = bio();
  S.thirst = clamp(S.thirst + mins * B.needRate, 0, 100);
  if (ab('regeneration')) S.hp = clamp(S.hp + mins / 12, 0, maxHP());
  if (B.absorbs && L_safe()) S.thirst = clamp(S.thirst - mins / 8, 0, 100);
  const L = here();
  let drain = 0;
  if (isIsolated(L)) drain += mins / 45;
  if (L.tight && has('trait', 'claustro')) drain += mins / 30;
  if (!L.safe && isNight()) drain += mins / 90;
  if (rest && L.safe) drain -= mins / 20;
  if (drain) S.sanity = clamp(S.sanity - drain, 0, 100);
  const apRate = has('trait', 'nightowl') && !isNight() ? 0.6 : 1;
  S.ap = clamp(S.ap + mins * apRate * (rest ? 3 : 1), 0, maxAP());
  if (rest) S.hp = clamp(S.hp + mins / 5, 0, maxHP());
  if (S.thirst >= 100) { S.hp -= mins / 8; log({ organic: 'Your throat is cracking. You need water.', mechanical: 'LOW POWER. Systems shedding load. You need a charge.', spectral: 'You are fading at the edges. Find people, or calm.', amorphous: 'You are drying out and cracking. You need water — any water.' }[S.profile.biology], 'warn'); }
  if (S.sanity <= 0) { S.hp -= mins / 10; log('The walls are breathing. You are not okay.', 'warn'); }
  checkDeath();
}

const L_safe = () => !!here().safe;

export function checkDeath() {
  if (S.hp > 0) return false;
  hooks.death();
  return true;
}

// ── outcomes ──
export function applyOutcome(o, ctx = {}) {
  const fx = [];
  if (!o) return fx;
  for (const it of o.give || []) { addItem(it); fx.push(`+ ${ITEMS[it].name}`); }
  if (o.lootRoll) {
    const pick = o.lootRoll[rand(0, o.lootRoll.length - 1)];
    addItem(pick); fx.push(`+ ${ITEMS[pick].name}`);
    if (has('perk', 'souvenir_hunter') && Math.random() < 0.3) { addItem('photo'); fx.push(`+ ${ITEMS.photo.name}`); }
  }
  for (const it of o.take || []) { removeItem(it); fx.push(`− ${ITEMS[it].name}`); }
  if (o.scrip) { S.scrip += o.scrip; fx.push(`${o.scrip > 0 ? '+' : ''}${o.scrip} scrip`); }
  if (o.hp) { S.hp = clamp(S.hp + o.hp, 0, maxHP()); fx.push(`${o.hp > 0 ? '+' : ''}${o.hp} HP`); }
  if (o.sanity) { const b = S.sanity; addSanity(o.sanity); const d = Math.round(S.sanity - b); if (d) fx.push(`${d > 0 ? '+' : ''}${d} Sanity`); }
  if (o.thirst) S.thirst = clamp(S.thirst + o.thirst, 0, 100);
  if (o.need) { S.thirst = clamp(S.thirst + o.need, 0, 100); fx.push(bio().inverted ? `${bio().need} ${o.need < 0 ? '+' : '−'}${Math.abs(o.need)}` : `${bio().need} ${o.need}`); }
  for (const [k, v] of Object.entries(o.flag || {})) S.flags[k] = v;
  for (const [k, v] of Object.entries(o.shared || {})) { if (isSandbox()) S.flags['sh_' + k] = v; else net.setShared(k, v); }
  for (const [f, d] of Object.entries(o.rep || {})) { S.rep[f] = clamp((S.rep[f] || 0) + d, -100, 100); fx.push(`${FACTIONS[f]} ${d > 0 ? '+' : ''}${d}`); }
  for (const [q, st] of Object.entries(o.quest || {})) setQuest(q, st);
  for (const id of o.lore || []) recordLore(id, 'observed', ctx.source || here().name);
  if (o.xp) { fx.push(`+${o.xp} XP`); gainXP(o.xp, (t) => log(t, 'level')); }
  return fx;
}

export function setQuest(id, stage) {
  const cur = S.quests[id] || 0;
  if (stage <= cur) return;
  S.quests[id] = stage;
  const q = QUESTS[id];
  log(`${stage >= q.done ? 'Quest complete' : cur ? 'Quest updated' : 'New quest'}: ${q.name} — ${q.stages[stage]}`, 'quest');
}

// ── performing authored actions ──
export function perform(objId, actId) {
  const L = here();
  const obj = L.objects.find((o) => o.id === objId);
  const a = obj?.actions?.[actId];
  if (!a) return null;
  if (!objectOnFloor(obj)) { log('That object is on another elevation.', 'dim'); return null; }
  const opt = actionsFor(obj).find((x) => x.id === actId);
  if (!opt) return null;
  if (opt.disabled) { log(`You can't — ${opt.disabled}.`, 'dim'); return null; }
  if ((a.ap || 0) > S.ap) { log('You are too exhausted for that. Rest a while.', 'warn'); return null; }
  S.ap -= a.ap || 0;
  if (a.cost) S.scrip -= a.cost;

  let r = { ok: true };
  if (a.check && !(actId === 'climb' && canFly())) r = roll(a.check, extra(a.check));
  const out = r.ok ? a.ok : a.fail;
  const k = key(objId, actId);
  if (r.ok && (a.once || a.ok?.once)) S.done[k] = true;
  if (r.ok && a.cooldown) S.cooldowns[k] = S.time + a.cooldown;

  const head = a.check ? `${checkLabel(a.check).replace(/\d+%/, r.ok ? 'succeeded' : 'failed')} ` : '';
  log(`› ${a.label}${needsGrip(actId) && graspWord() && graspWord() !== 'your hands' ? ` (with ${graspWord()})` : ''}`, 'you');
  let text = out?.text || (r.ok ? 'Done.' : 'It doesn\'t work.');
  if (r.ok && a.perk) for (const [p, t] of Object.entries(a.perk)) if (has('perk', p) || (p === 'walls_have_ears' && ab('keen_hearing'))) text = `[${p === 'walls_have_ears' && !has('perk', p) ? 'Keen hearing' : p.replace(/_/g, ' ')}] ${t}`;
  log(head + text, r.ok ? 'narr' : 'fail');
  const fx = applyOutcome(out, { source: obj.name });
  if (r.gained) fx.push(`${SKILLS[r.gained][0]} ↑ ${skill(r.gained)}`);
  if (fx.length) log(fx.join(' · '), 'fx');
  passTime(a.mins || 0, { rest: a.rest });
  if (a.rest && a.full) { S.ap = maxAP(); S.hp = maxHP(); }
  save();
  hooks.acted?.(objId, actId, r.ok);
  if (out?.combat && allowsEncounter(L, out.combat)) hooks.combat(out.combat);
  else if (out?.combatChance && allowsEncounter(L, out.combatChance.entity) && Math.random() < out.combatChance.chance) hooks.combat(out.combatChance.entity);
  hooks.refresh();
  return r;
}

// ── movement ──
/** Developer warp (test room): jump to a location without time cost or encounters. */
export function warp(id) {
  if (!LOCATIONS[id] || S.hp <= 0) return false;
  if (S.loc !== id) S.lastLoc = S.loc;
  S.entryFrom = null; S.loc = id; S.pos = null; S.visited[id] = true;
  enterLore(); save(); hooks.refresh(true); return true;
}

export function exitsHere() {
  return here().exits.map((e) => {
    const route = traversal(LOCATIONS, S.loc, e);
    return { ...e, route, locked: !route || !!(route.requires && !W.flag(route.requires)) || !cond(e.needs) };
  });
}

export function go(dirOrIndex, { retreat = false } = {}) {
  const ex = exitsHere();
  const e = typeof dirOrIndex === 'number' ? ex[dirOrIndex]
    : dirOrIndex && ex.find((x) => x.dir.startsWith(dirOrIndex) || x.label.toLowerCase().includes(dirOrIndex) || x.to === dirOrIndex);
  if (!e) { log('You can\'t go that way.', 'dim'); return false; }
  if (e.locked) { log('The way is not open to you yet.', 'dim'); return false; }
  if (!retreat && LAYOUT[S.loc]?.volume && Math.abs(elevationHere()) > 0.5) {
    log('The return doorway is on the concourse.', 'dim'); return false;
  }
  if (!retreat) {
    if (S.ap < 3) { log('You are too exhausted to travel. Rest first.', 'warn'); return false; }
    if (carryNow() > carryMax()) log('You are overloaded. Every step is a slog.', 'warn');
    S.ap -= 3;
    passTime(carryNow() > carryMax() ? 12 : 5);
  }
  if (S.hp <= 0) return false;
  S.entryFrom = S.loc;
  S.lastLoc = S.loc;
  S.loc = e.to;
  if (levelProfile(here())?.spatial === 'peripheral_shift') {
    S.lore.visits[S.loc] = (S.lore.visits[S.loc] || 0) + 1;
    if (S.lore.visits[S.loc] > 1) recordLore('shift', 'observed', here().name);
  }
  const first = !S.visited[e.to];
  S.visited[e.to] = true;
  enterLore();
  if (e.route.entry) recordLore(e.route.entry, 'observed', e.route.method);
  if (first) gainXP(5, (t) => log(t, 'level'));
  net.send({ type: 'loc', loc: S.loc });
  if (e.to === 'l1_arrival' && isIsolated(LOCATIONS[S.entryFrom])) {
    setQuest('stained_door', 3);
    if (first) worldSend({ type: 'event', key: 'level1' });
  }
  save();
  hooks.refresh(true);
  if (!retreat) maybeEncounter();
  return true;
}

function maybeEncounter() {
  const L = here();
  if (!L.encounter || L.safe || !allowsEncounter(L, L.encounter.entity) || !cond(L.encounter.if)) return;
  let c = L.encounter.chance;
  if (has('perk', 'sixth_sense')) c /= 2;
  if (ab('entity_kinship')) c /= 2;
  if (isNight()) c *= 1.5;
  if (Math.random() < c) {
    if (has('perk', 'sixth_sense')) log('[Sixth Sense] The hair on your neck rises a heartbeat before it appears.', 'warn');
    setTimeout(() => { if (here() === L && S.hp > 0 && cond(L.encounter.if)) hooks.combat(L.encounter.entity); }, 600);
  }
}

// ── items ──
export function useItem(id) {
  const it = ITEMS[id];
  if (!hasItem(id) || !it) return;
  if (it.lore && recordLore(it.lore, 'observed', it.name)) save();
  if (it.weapon) { S.equipped = S.equipped === id ? null : id; log(S.equipped ? `You ready the ${it.name}.` : `You put away the ${it.name}.`, 'dim'); save(); hooks.refresh(); return; }
  if (it.scrip) { removeItem(id); S.scrip += it.scrip; log(`You pocket ${it.scrip} scrip.`, 'fx'); save(); hooks.refresh(); return; }
  const B = bio();
  let u = it.use ? { ...it.use } : null;
  if (id === 'battery_cell') u = B.charges ? { need: -50 } : null;
  if (id === 'copper_wire' && B.charges) u = { hp: Math.round(8 + skill('repair') / 5) };
  if (!u) { log(`${it.name}: ${it.desc}`, 'dim'); return; }
  const drinkable = /water/.test(id), food = id === 'canned_food';
  if (it.med) { if (!B.meds) return log(`Bandages pass right through you. Medicine is for bodies like you used to have — or never had.`, 'fail'); u.hp = Math.round(u.hp * B.meds * (1 + skill('medicine') / 100)); }
  else if ((drinkable && !B.drinks) || (food && !B.eats)) {
    if (B.absorbs && id === 'almond_water') u = { sanity: 10, need: -20 };
    else return log(`Your body has no use for ${it.name.toLowerCase()}.`, 'fail');
  } else if (drinkable && u.thirst) { u.need = u.thirst; delete u.thirst; }
  if (id === 'dirty_water' && (B.anyWater || ab('toxin_resistance'))) delete u.hp;
  removeItem(id);
  log(`You use the ${it.name}.`, 'you');
  hooks.acted?.(null, 'use:' + id, true);
  const fx = applyOutcome(u);
  if (fx.length) log(fx.join(' · '), 'fx');
  passTime(2);
  save(); hooks.refresh();
}

export function dropItem(id) {
  if (!removeItem(id)) return;
  const position = hooks.dropPosition?.() || { x: S.pos?.x ?? 0, y: elevationHere(), z: S.pos?.z ?? 0 };
  (S.drops[S.loc] ||= []).push({ id, ...position });
  log(`You leave the ${ITEMS[id].name} on the floor.`, 'dim');
  save(); hooks.refresh();
}

export function rest(mins = 60) {
  log(`› Rest for ${mins >= 60 ? mins / 60 + 'h' : mins + ' min'}`, 'you');
  log(here().safe ? 'You rest among people. It almost feels safe.' : 'You put your back to a wall and close your eyes, but not all the way.', 'narr');
  passTime(mins, { rest: true });
  save(); hooks.refresh();
  const encounter = here().encounter;
  if (encounter && allowsEncounter(here(), encounter.entity) && cond(encounter.if) && !here().safe && Math.random() < encounter.chance * (mins / 60)) {
    log('Something wakes you.', 'warn'); hooks.combat(here().encounter.entity);
  }
}

// ── improvised actions (interpreted by the AI, ruled on here) ──
export function improvise(intent) {
  const L = here();
  const sk = SKILLS[intent.skill] ? intent.skill : 'investigation';
  const dc = clamp(Math.round(intent.difficulty ?? 30), 0, 80);
  const ap = clamp(Math.round(intent.ap ?? 5), 0, 25);
  const mins = clamp(Math.round(intent.minutes ?? 5), 0, 120);
  if (ap > S.ap) { log('You are too exhausted for that. Rest a while.', 'warn'); return null; }
  S.ap -= ap;
  const r = intent.trivial ? { ok: true, chance: 100 } : roll({ skill: sk, dc }, extra({ skill: sk }));
  const res = { ok: r.ok, skill: SKILLS[sk][0], chance: r.chance, trivial: !!intent.trivial, effects: [] };
  const rewards = intent.reward || 'none';
  if (r.ok) {
    if (rewards === 'search') {
      const k = `${S.loc}.search`;
      if ((S.cooldowns[k] || 0) > S.time || !L.loot?.length) res.effects.push('found nothing of use (searched recently)');
      else {
        S.cooldowns[k] = S.time + 240;
        res.effects.push(...applyOutcome({ lootRoll: L.loot, xp: 5 }));
      }
    } else if (rewards === 'sanity') res.effects.push(...applyOutcome({ sanity: 6 }));
    else if (rewards === 'info' || rewards === 'progress') res.effects.push(...applyOutcome({ xp: rewards === 'progress' ? 10 : 4 }));
    if (r.gained) res.effects.push(`${SKILLS[r.gained][0]} ↑ ${skill(r.gained)}`);
  } else {
    if (intent.risk === 'high') res.effects.push(...applyOutcome({ hp: -rand(4, 10) }));
    else if (intent.risk === 'low') res.effects.push(...applyOutcome({ sanity: -3 }));
  }
  passTime(mins, { rest: rewards === 'rest' });
  save();
  return res;
}

// A compact description of the current scene for the AI.
export function sceneBrief() {
  const L = here();
  const objs = L.objects.filter(objectOnFloor).map((o) => `- ${o.id} "${o.name}"${o.state ? ` (${o.state(W)})` : ''}: actions ${actionsFor(o).map((a) => `${a.id}=${a.label}${a.disabled ? ' [unavailable: ' + a.disabled + ']' : ''}`).join('; ') || 'none'}`).join('\n');
  const exits = exitsHere().map((e) => `${e.dir} -> ${e.label}${e.locked ? ' [locked]' : ''}`).join('; ');
  const npcs = npcsHere().map((id) => `${id} (${NPCS[id].name}, ${NPCS[id].title})`).join('; ') || 'none';
  const hints = (L.hints || []).filter((h) => cond(h.if)).map((h) => h.text).join(' ');
  const vertical = LAYOUT[S.loc]?.volume ? ` The player is on the ${floorBand(elevationHere())} at ${elevationHere()} m. The room has stairs, a ramp, ladder and freight lift. Objects on other floors must be approached via a connection.` : '';
  return `${L.levelName} — ${L.name}. ${L.desc} ${L.state ? L.state(W) : ''} ${L.ambient || ''} ${hints}${vertical}\nObjects:\n${objs}\nExits: ${exits}\nPeople: ${npcs}`;
}

export function inventoryBrief() {
  return Object.entries(S.inv).map(([k, n]) => `${ITEMS[k].name}${n > 1 ? ' x' + n : ''}`).join(', ') || 'nothing';
}

export function respawn() {
  const lost = Object.keys(S.inv).filter(() => Math.random() < 0.4);
  lost.forEach((id) => removeItem(id, S.inv[id]));
  S.loc = START; S.hp = Math.round(maxHP() * 0.5); S.ap = maxAP(); S.thirst = 40; S.sanity = Math.max(S.sanity, 40);
  enterLore();
  S.scrip = Math.floor(S.scrip / 2);
  passTime(240);
  save();
  return lost;
}
