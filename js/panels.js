// Inventory, character sheet (with perk picks), map and journal.
import { S, save, wipe, skill, maxHP, maxAP, carryNow, carryMax, xpForNext, availablePerks, clock } from './rpg.js';
import { STATS, SKILLS, ITEMS, TRAITS, PERKS, FACTIONS, repLabel, OCCUPATIONS } from './data/rules.js';
import { LOCATIONS, QUESTS } from './data/world.js';
import { NPCS } from './data/cast.js';
import { useItem, dropItem, hooks, here, passTime, W, aloneHere, isSandbox } from './engine.js';
import { bio } from './rpg.js';
import { ABILITIES, SIZES, RULESETS, ORIGINS } from './data/biology.js';
import { net } from './net.js';
import { databasePanel, databaseResults, updateDatabase } from './lore-panel.js';
import { researchLore } from './fieldwork.js';
import { traversal } from './lore.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let current = null;

export function openPanel(name) {
  current = name;
  draw();
  $('#panel').classList.remove('hidden');
}
export function closePanel() {
  current = null;
  $('#panel').classList.add('hidden');
  $('#panel-body').onclick = null;
  $('#panel-body').oninput = null;
}
export function redrawPanel() {
  if (!current || $('#panel').classList.contains('hidden')) return;
  if (current === 'lore') $('#lore-results').innerHTML = databaseResults();
  else draw();
}

function draw() {
  const body = $('#panel-body');
  body.onclick = onClick;
  body.oninput = current === 'lore' ? (e) => updateDatabase(e.target) : null;
  body.innerHTML = { inv, char, map, journal, lore: databasePanel }[current]();
}

function onClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.research) {
    const show = (text, cls) => {
      const feedback = $('#lore-feedback');
      if (feedback) { feedback.textContent = text; feedback.className = `small ${cls}`; }
      hooks.log(text, cls);
    };
    researchLore(b.dataset.research, show, { safe: here().safe, spendTime: passTime });
    hooks.refresh();
    return;
  }
  if (b.dataset.use) useItem(b.dataset.use);
  if (b.dataset.drop) dropItem(b.dataset.drop);
  if (b.dataset.perk && S.pendingPerks > 0) {
    S.perks.push(b.dataset.perk); S.pendingPerks--;
    hooks.log(`Perk gained: ${PERKS[b.dataset.perk].name} — ${PERKS[b.dataset.perk].desc}`, 'level');
    if (b.dataset.perk === 'toughness') S.hp += 20;
    save(); hooks.refresh();
  }
  if (b.dataset.newgame !== undefined && confirm('Abandon this wanderer and start a new life? This cannot be undone.')) { wipe(); location.reload(); return; }
  draw();
}

function inv() {
  const ids = Object.keys(S.inv);
  return `<h3>Inventory</h3>
    <p class="dim small">Weight ${carryNow()}/${carryMax()} · <span class="tag">${S.scrip} scrip</span> · Equipped: ${S.equipped ? ITEMS[S.equipped].name : 'Fists'}</p>
    <div class="items">${ids.length ? ids.map((id) => {
      const it = ITEMS[id];
      const verb = it.weapon ? (S.equipped === id ? 'Unequip' : 'Equip') : it.use ? (it.med ? 'Use' : /water/i.test(it.name) ? 'Drink' : 'Eat') : it.scrip ? 'Pocket' : null;
      return `<div class="item"><div>${it.name}${S.inv[id] > 1 ? ` ×${S.inv[id]}` : ''}<div class="d">${it.desc}</div></div>
        ${verb ? `<button data-use="${id}">${verb}</button>` : '<span></span>'}<button data-drop="${id}">Drop</button></div>`;
    }).join('') : '<p class="dim">Your pockets are empty.</p>'}</div>`;
}

function char() {
  const perkPick = S.pendingPerks > 0 ? `<h4 style="color:var(--accent)">Choose a perk (${S.pendingPerks})</h4>
    <div class="perk-pick">${availablePerks().map((p) => `<button data-perk="${p}">${PERKS[p].name}<small>${PERKS[p].desc}</small></button>`).join('')}</div>` : '';
  const p = S.profile, a = p.anatomy, B = bio();
  return `<div class="sheet-top">${p.portrait ? `<img src="${esc(p.portrait)}" alt="">` : ''}<div>
    <h3>${esc(S.name)} — ${esc(p.species)}</h3>
    <p class="small" style="margin:0 0 6px">${esc(p.summary)}</p>
    <p class="dim small">Level ${S.level} · ${OCCUPATIONS[S.occupation].name} background · ${ORIGINS[p.origin] || ''} · ${RULESETS[p.ruleset].name} rules<br>
    XP ${S.xp}/${xpForNext()} · ${B.hp} ${Math.round(S.hp)}/${maxHP()} · AP ${Math.round(S.ap)}/${maxAP()} · ${B.need} ${Math.round(B.inverted ? 100 - S.thirst : S.thirst)}% · ${B.mind} ${Math.round(S.sanity)}</p></div></div>
    <h4>Body</h4>
    <div class="kv">
      <div><span>Form</span><b>${esc(a.archetype)}, ${SIZES[p.size].label.toLowerCase()}</b></div><div><span>Height</span><b>${p.heightCm} cm</b></div>
      <div><span>Biology</span><b>${B.name}</b></div><div><span>Grasp</span><b>${esc(a.grasp.join(', '))}</b></div>
      <div><span>Moves</span><b>${esc(a.locomotion.join(', '))}</b></div><div><span>Senses</span><b>${esc(a.senses.join(', '))}</b></div>
    </div>
    <p class="dim small">${B.restoreHint} Body regions: ${a.regions.map(esc).join(' · ')}.${p.selfView ? '' : ' Your first-person body has no visual model yet, so the game shows a placeholder note rather than substituting another body.'}</p>
    ${p.abilities.length ? `<h4>Abilities</h4>${p.abilities.map((x) => `<div class="small"><b>${esc(x.name)}</b> <span class="dim">— ${ABILITIES[x.tag].mech}</span></div>`).join('')}` : ''}
    ${p.limitations.length ? `<h4>Limitations</h4>${p.limitations.map((l) => `<div class="small dim">· ${esc(l)}</div>`).join('')}` : ''}
    ${perkPick}
    <div class="special">${STATS.map(([k, n]) => `<div><b>${S.special[k]}</b><span>${n}</span></div>`).join('')}</div>
    <h4>Skills</h4>
    <div class="kv">${Object.keys(SKILLS).map((k) => `<div><span>${SKILLS[k][0]}${OCCUPATIONS[S.occupation].tags.includes(k) ? ' <span class="tag">TAG</span>' : ''}</span><b>${skill(k)}</b></div>`).join('')}</div>
    <h4>Traits</h4>
    ${S.traits.map((t) => `<div class="small"><b>${TRAITS[t].name}</b> <span class="dim">— ${TRAITS[t].good}; ${TRAITS[t].bad}</span></div>`).join('') || '<div class="dim small">None.</div>'}
    <h4>Perks</h4>
    ${S.perks.map((p) => `<div class="small"><b>${PERKS[p].name}</b> <span class="dim">— ${PERKS[p].desc}</span></div>`).join('') || '<div class="dim small">None yet. Gain levels by doing things.</div>'}
    <h4>Reputation</h4>
    <div class="kv">${Object.entries(FACTIONS).map(([k, n]) => `<div><span>${n}</span><b>${repLabel(S.rep[k])}</b></div>`).join('')}</div>
    <h4>People</h4>
    <div class="kv">${Object.entries(NPCS).filter(([id]) => S.npc[id]?.met).map(([id, n]) => `<div><span>${n.name}${S.companion === id ? ' ★' : ''}</span><b>${S.npc[id].disp}</b></div>`).join('') || '<div class="dim">Nobody yet.</div>'}</div>
    <p style="margin-top:22px"><button data-newgame class="small">Start a new character</button></p>`;
}

const POS = {
  l0_door: [22, 14], l0_pillars: [22, 36], l0_hall: [22, 60], l0_alcove: [8, 82], l0_office: [38, 82],
  l1_crates: [59, 24], l1_arrival: [58, 43], l1_camp: [78, 59], l1_maint: [79, 84], l1_generator: [57, 84],
  l2_utility: [82, 23],
};
function map() {
  const known = new Set(Object.keys(S.visited)); known.add(S.loc);
  const seen = new Set(known);
  const edges = [];
  for (const id of known) for (const e of LOCATIONS[id].exits) {
    const route = traversal(LOCATIONS, id, e);
    if (!route || (route.requires && !W.flag(route.requires))) continue;
    seen.add(e.to);
    const k = [id, e.to].sort().join('|');
    if (!edges.includes(k)) edges.push(k);
  }
  const lines = edges.map((k) => { const [a, b] = k.split('|'); const p = POS[a], q = POS[b]; return `<line x1="${p[0]}%" y1="${p[1]}%" x2="${q[0]}%" y2="${q[1]}%" stroke="#3a3830" stroke-width="2" stroke-dasharray="${known.has(a) && known.has(b) ? '' : '4 4'}"/>`; }).join('');
  const nodes = [...seen].map((id) => `<div class="node ${id === S.loc ? 'here' : ''} ${known.has(id) ? '' : 'unknown'}" style="left:${POS[id][0]}%;top:${POS[id][1]}%">${known.has(id) ? LOCATIONS[id].name : '?'}</div>`).join('');
  return `<h3>Map</h3><div id="map"><span class="lvl" style="left:3%;top:3%">Level 0</span>${seen.has('l1_arrival') ? '<span class="lvl" style="left:50%;top:3%">Level 1</span>' : ''}${known.has('l2_utility') ? '<span class="lvl" style="left:78%;top:3%">Level 2</span>' : ''}<svg>${lines}</svg>${nodes}</div>
  <p class="dim small">${clock()} · Dashed paths lead somewhere you haven't been.</p>`;
}

function journal() {
  const qs = Object.entries(S.quests);
  const isolated = aloneHere();
  const notes = (isolated || isSandbox() ? S.lore.notes[S.loc] || [] : net.notes).slice(-6).reverse();
  return `<h3>Journal</h3>
    <h4>Quests</h4>
    ${qs.length ? qs.map(([q, st]) => `<div class="small" style="margin-bottom:6px"><b style="color:${st >= QUESTS[q].done ? 'var(--dim)' : 'var(--quest)'}">${QUESTS[q].name}${st >= QUESTS[q].done ? ' ✓' : ''}</b><br><span class="dim">${QUESTS[q].stages[st]}</span></div>`).join('') : '<div class="dim small">No leads yet. Talk to people. Look closer.</div>'}
    <h4>World</h4>
    <div class="small">${isolated ? '' : `Outpost generator: <b>${W.shared('generator') ? 'running' : 'down'}</b> · `}Level 0 vending machine: <b>${W.flag('vending_power') ? 'powered' : 'dead'}</b></div>
    ${isolated ? '' : net.events.slice(-6).reverse().map((e) => `<div class="small dim">· ${esc(e.text)}</div>`).join('')}
    <h4>Recent messages on the walls</h4>
    ${notes.length ? notes.map((n) => `<div class="small"><i>"${esc(n.text)}"</i> <span class="dim">— ${esc(n.author)}, ${LOCATIONS[n.loc]?.name || ''}</span></div>`).join('') : '<div class="dim small">None. Type <b>write</b> followed by a message to leave one.</div>'}`;
}
