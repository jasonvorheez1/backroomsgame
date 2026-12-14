// V.A.T.S.-style tactical combat: spend AP on targeted actions, then the entity acts.
import { AW } from './audioworks/index.js';
import { S, save, skill, has, hasItem, removeItem, addItem, maxAP, clamp, rand, roll, ab, canGrasp, canFly, stat } from './rpg.js';
import { ENTITIES } from './data/cast.js';
import { ITEMS, FISTS, SKILLS } from './data/rules.js';
import { hooks, applyOutcome, here, worldSend, exitsHere, go } from './engine.js';
import { PROPS } from './props.js';
import { entityTalk } from './ai.js';
import { allowsEncounter, ENTRIES, levelProfile } from './lore.js';
import { recordLore } from './fieldwork.js';

const $ = (s) => document.querySelector(s);
let C = null; // current fight
export const activeEntity = () => C?.id;

// Held props become improvised weapons; bodies without hands fall back to their natural weapon.
function weapon() {
  if (S.held && PROPS[S.held.kind]?.weapon) return { name: PROPS[S.held.kind].name, weapon: PROPS[S.held.kind].weapon };
  if (S.equipped && ITEMS[S.equipped]?.weapon && canGrasp()) return ITEMS[S.equipped];
  const nw = S.profile.naturalWeapon;
  if (nw || ab('natural_weapons')) {
    const pw = nw?.power || 2;
    return { name: nw?.name || 'Natural weapons', weapon: { skill: 'unarmed', dmg: [4 + pw * 2, 8 + pw * 3], ap: 15 } };
  }
  return FISTS;
}

function hitChance(part) {
  const w = weapon().weapon;
  const p = C.parts[part];
  let c = skill(w.skill) * 0.7 + S.special.PER * 3 + p.mod;
  c -= w.ranged ? C.dist * 1.2 : 0;
  if (C.observed) c += 10;
  if (C.stunned) c += 15;
  return clamp(Math.round(c), 5, 95);
}
const meleeOk = () => weapon().weapon.ranged || C.dist <= 2;
const closeCost = () => Math.max(0, Math.ceil((C.dist - 2) / 2)) * 5;

export function startCombat(id) {
  if (C || !ENTITIES[id] || !allowsEncounter(here(), id)) return;
  const maintenance = id === 'skinstealer' && here().level === 1;
  const E = { ...ENTITIES[id], weakness: levelProfile(here()).encounterRules[id],
    onDefeat: maintenance ? { flag: { voices_resolved: true }, quest: { voices: 3 } } : undefined };
  C = { id, E, entryFrom: S.lastLoc, parts: E.parts(), dist: E.dist, ap: maxAP(), round: 1, observed: false, stunned: 0, distracted: false, defending: false, log: [] };
  recordLore(id, 'observed', here().name);
  if (maintenance) recordLore('maintenance', 'observed', here().name);
  save();
  S.ap = Math.max(S.ap, Math.round(maxAP() * 0.6));
  C.ap = S.ap;
  hooks.log(`⚠ ${E.name}! ${E.desc}`, 'danger');
  render();
  $('#combat').classList.remove('hidden');
  hooks.entity?.(id);
}

const total = () => Object.values(C.parts).reduce((t, p) => t + Math.max(0, p.hp), 0);
const crippled = (k) => (C.parts[k]?.hp ?? 1) <= 0;

function clog(t, cls = '') { C.log.push({ t, cls }); if (C.log.length > 6) C.log.shift(); }

function spend(ap) {
  if (C.ap < ap) { clog('Not enough AP. End your turn.', 'dim'); render(); return false; }
  C.ap -= ap; return true;
}

function attack(part) {
  const w = weapon();
  const ammo = w.weapon.ammo;
  if (ammo && !hasItem(ammo)) { clog(`No ${ITEMS[ammo].name}s left.`, 'dim'); return render(); }
  const extraAp = meleeOk() ? 0 : closeCost();
  if (!spend(w.weapon.ap + extraAp)) return;
  if (extraAp) { C.dist = 2; clog('You close the distance.', 'dim'); }
  if (ammo) removeItem(ammo);
  const c = hitChance(part);
  const hit = rand(1, 100) <= c;
  if (!hit) { AW.event('miss'); clog(`You swing for the ${C.parts[part].label.toLowerCase()} — miss. (${c}%)`); return after(); }
  let dmg = rand(...w.weapon.dmg) + Math.floor(stat('STR') / (w.weapon.ranged ? 4 : 2));
  if (part === 'head') dmg = Math.round(dmg * 1.5);
  if (Math.random() < S.special.LCK * 0.02) { dmg *= 2; clog('Critical hit!', 'good'); }
  if (C.E.weakness === 'light' && ammo === 'flare') { dmg += 10; clog('The flare light sears it.', 'good'); }
  const p = C.parts[part];
  const was = p.hp; p.hp -= dmg;
  AW.event('hit', { kind: S.held?.kind, kg: 4, ranged: !!w.weapon.ranged }); clog(`You hit the ${p.label.toLowerCase()} for ${dmg}.`, 'good');
  if (was > 0 && p.hp <= 0) {
    AW.event('cripple'); clog(`${p.label} crippled!`, 'good');
    if (part === 'head') C.stunned = 1;
  }
  if (Math.random() < 0.25 && skill(w.weapon.skill) < 100) { S.practice[w.weapon.skill] = (S.practice[w.weapon.skill] || 0) + 1; clog(`${SKILLS[w.weapon.skill][0]} ↑ ${skill(w.weapon.skill)}`, 'dim'); }
  after();
}

function after() {
  if (C.parts.face ? C.parts.face.hp <= 0 : crippled('torso') || (C.parts.head?.hp ?? 0) <= -10 || total() < 15) return win('dead');
  render();
}

function useItem(id) {
  if (!spend(15)) return;
  const it = ITEMS[id];
  if (id === 'flashlight' || id === 'glow') {
    if (C.E.weakness === 'light') { C.stunned = 1; clog('You blast it with the flashlight. It recoils, blinded.', 'good'); }
    else if (C.E.weakness === 'thrown_light') { C.dist = Math.max(2, C.dist - 2); clog('Its eyes lock onto the light. The grin rushes closer.', 'warn'); }
    else clog('It squints at the light, unbothered.');
    return render();
  }
  if (id === 'flare' && (!hasItem('flare_gun') || C.E.weakness === 'thrown_light')) {
    removeItem('flare');
    C.distracted = true; C.stunned = 1;
    clog(C.E.weakness === 'thrown_light' ? 'You throw the burning flare. The grin swings away and races after it.' : 'You crack a flare and hurl it. Red light floods everything; it reels.', 'good');
    return render();
  }
  removeItem(id);
  const fx = applyOutcome(it.use);
  hooks.acted?.(null, 'use:' + id, true);
  clog(`You use the ${it.name}. ${fx.join(' ')}`, 'good');
  render();
}

function defend() {
  C.defending = true;
  clog('You brace, guard up.', 'dim');
  endTurn(Math.min(C.ap, 20));
}

function distract() {
  if (!spend(20)) return;
  const r = roll({ skill: 'sneak', dc: 30 });
  if (r.ok) { C.distracted = true; clog('You throw debris into the dark. Its head snaps toward the noise.', 'good'); }
  else clog('It does not take the bait.');
  render();
}

function observe() {
  if (C.observed) return;
  if (!spend(10)) return;
  C.observed = true;
  const entry = ENTRIES[C.id];
  const have = skill('entity_studies');
  const passed = have >= entry.dc;
  if (passed) recordLore(C.id, 'verified', 'Close observation');
  const visible = C.id === 'skinstealer' && C.E.weakness !== 'light' ? entry.observation : C.E.observe;
  clog(`[Entity Studies ${have}/${entry.dc}] ${passed ? entry.finding : visible} (+10% to hit)`, 'info');
  save();
  render();
}

async function negotiate() {
  if (!spend(20)) return;
  const active = C;
  const line = $('#cbt-say').value.trim() || 'I mean you no harm.';
  $('#cbt-say').value = '';
  const sk = C.E.intelligent ? 'speech' : 'composure';
  const bonus = (has('perk', 'entity_whisperer') ? 25 : 0) + (ab('telepathy') ? 20 : 0) + (ab('fear_aura') ? 15 : 0) + (ab('entity_kinship') ? 15 : 0);
  const r = roll({ skill: sk, dc: C.E.composure + 15 }, bonus);
  clog(`“${line}” [${SKILLS[sk][0]} ${r.chance}%: ${r.ok ? 'success' : 'failure'}]`, 'you');
  render();
  const text = await entityTalk(C.id, C.E, line, r.ok);
  if (C !== active) return;
  clog(text, r.ok ? 'good' : '');
  if (r.ok) return win('calm');
  render();
}

function escape() {
  if (!spend(25)) return;
  let c = 30 + S.special.AGI * 5 + C.dist * 3 + (crippled('legs') ? 30 : 0) + (C.distracted ? 30 : 0) + (C.stunned ? 15 : 0);
  if (has('trait', 'claustro')) c += 15;
  if (canFly()) c += 20;
  if (ab('fear_aura')) c += 10;
  if (ab('shapeshift')) c += 10;
  if (has('trait', 'packrat')) c -= 5;
  c = clamp(c, 5, 95);
  if (rand(1, 100) <= c) {
    hooks.log(`You run. You don't stop until the sound of it is gone. (${c}%)`, 'narr');
    S.sanity = clamp(S.sanity - 5, 0, 100);
    const exits = exitsHere().filter((e) => !e.locked);
    const back = exits.find((e) => e.to === C.entryFrom) || exits[0];
    close();
    if (back) go(back.dir, { retreat: true });
    else { save(); hooks.refresh(); }
  } else { clog(`You bolt — it cuts you off. (${c}%)`); endTurn(0); }
}

function endTurn() {
  // entity's turn
  if (C.stunned) { C.stunned--; clog(`${C.E.name} staggers, unable to act.`, 'good'); }
  else if (C.distracted) { C.distracted = false; clog(`${C.E.name} prowls toward the noise, then turns back to you.`, 'dim'); }
  else {
    const legs = crippled('legs');
    if (C.dist > 2) { C.dist = Math.max(2, C.dist - (legs ? 1 : C.E.speed)); clog(`${C.E.name} closes in — ${C.dist}m.`, 'warn'); }
    if (C.dist <= 2) {
      const armsDown = (crippled('larm') ? 1 : 0) + (crippled('rarm') ? 1 : 0);
      let hit = 70 - S.special.AGI * 3 - (C.defending ? 25 : 0);
      if (rand(1, 100) <= hit) {
        let dmg = rand(...C.E.dmg) - armsDown * 3 - (C.defending ? 4 : 0) - (ab('armored') ? 3 : 0);
        dmg = Math.max(1, dmg);
        S.hp -= dmg;
        const region = S.profile.anatomy.regions[rand(0, 4)];
        clog(`${C.E.name} tears into your ${region.toLowerCase()}: −${dmg}.`, 'bad');
        if (S.companion && Math.random() < (has('trait', 'loner') ? 0.25 : 0.5)) {
          const cd = rand(4, 9), target = C.parts.torso || C.parts.face;
          target.hp -= cd;
          clog(`Your companion strikes it for ${cd}.`, 'good');
        }
      } else clog(`${C.E.name} lunges — you twist away.`, 'dim');
    }
  }
  S.sanity = clamp(S.sanity - 1, 0, 100);
  C.defending = false;
  C.round++;
  C.ap = maxAP();
  if (ab('regeneration')) S.hp += 2;
  if (S.hp <= 0) { close(); hooks.death(); return; }
  after();
}

function win(how) {
  const E = C.E;
  let fx = [];
  if (how === 'dead') {
    hooks.log(`The ${E.name} collapses and does not get up.`, 'narr');
    for (const l of E.loot || []) addItem(l);
    fx = (E.loot || []).map((l) => `+ ${ITEMS[l].name}`);
    worldSend({ type: 'event', key: C.id });
  } else hooks.log(`The ${E.name} withdraws into the dark.`, 'narr');
  fx.push(...applyOutcome({ ...(E.onDefeat || {}), xp: how === 'dead' ? E.xp : Math.round(E.xp * 1.2) }));
  hooks.log(fx.join(' · '), 'fx');
  close();
  save(); hooks.refresh();
}

function close() { C = null; $('#combat').classList.add('hidden'); hooks.entity?.(null); }
export const inCombat = () => !!C;

function render() {
  if (!C) return;
  S.ap = C.ap;
  $('#cbt-img').classList.toggle('hidden', !C.E.img);
  $('#cbt-smiler').classList.toggle('hidden', C.id !== 'smiler');
  if (C.E.img) $('#cbt-img').src = C.E.img; else $('#cbt-img').removeAttribute('src');
  $('#cbt-img').style.transform = `scale(${clamp(1.25 - C.dist * 0.05, 0.6, 1.2)})`;
  $('#cbt-name').textContent = `${C.E.name}`;
  $('#cbt-meta').textContent = `Hostile · ${C.dist}m · ${C.stunned ? 'Stunned' : C.distracted ? 'Distracted' : 'Alert'} · Round ${C.round}`;
  $('#cbt-ap').textContent = `AP ${C.ap}/${maxAP()} · HP ${Math.max(0, Math.round(S.hp))}`;
  const w = weapon();
  const cost = w.weapon.ap + (meleeOk() ? 0 : closeCost());
  $('#cbt-parts').innerHTML = Object.entries(C.parts).map(([k, p]) => {
    const c = hitChance(k);
    return `<button class="part ${p.hp <= 0 ? 'crip' : ''}" data-part="${k}" ${C.ap < cost ? 'disabled' : ''}>
      <span>${p.label}${p.hp <= 0 ? ' ✕' : ''}</span><i><b style="width:${c}%"></b></i><span>${c}%</span><span class="dim">${cost} AP</span></button>`;
  }).join('');
  const usable = Object.keys(S.inv).filter((i) => ITEMS[i].use || i === 'flashlight' ||
    (i === 'flare' && (!hasItem('flare_gun') || C.E.weakness === 'thrown_light')));
  const glow = ab('light_emission') ? '<button data-item="glow">Flare your own light</button>' : '';
  $('#cbt-items').innerHTML = glow + (usable.length ? usable.map((i) => `<button data-item="${i}">${ITEMS[i].name}${S.inv[i] > 1 ? ' ×' + S.inv[i] : ''}</button>`).join('') : glow ? '' : '<span class="dim">Nothing usable.</span>');
  $('#cbt-weapon').textContent = `${w.name}${w.weapon.ammo ? ` (${S.inv[w.weapon.ammo] || 0})` : ''}`;
  $('#cbt-log').innerHTML = C.log.map((l) => `<div class="${l.cls}">${l.t}</div>`).join('');
  $('#cbt-observe').disabled = C.observed;
}

export function bindCombat() {
  $('#combat').addEventListener('click', (e) => {
    if (!C) return;
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.part) return attack(b.dataset.part);
    if (b.dataset.item) return useItem(b.dataset.item);
    const act = b.dataset.act;
    if (act === 'defend') defend();
    else if (act === 'distract') distract();
    else if (act === 'observe') observe();
    else if (act === 'negotiate') negotiate();
    else if (act === 'escape') escape();
    else if (act === 'end') endTurn();
    else if (act === 'items') $('#cbt-items').classList.toggle('hidden');
  });
  $('#cbt-say').addEventListener('keydown', (e) => { if (e.key === 'Enter') negotiate(); });
}
