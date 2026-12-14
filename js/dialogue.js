// AI-driven conversations, bounded by what each NPC is allowed to give, start or complete.
import { S, save, threshold, addItem, removeItem, gainXP, clamp, skill } from './rpg.js';
import { NPCS, SHOP } from './data/cast.js';
import { SKILLS, ITEMS, FACTIONS } from './data/rules.js';
import { QUESTS } from './data/world.js';
import { npcTurn } from './ai.js';
import { AW } from './audioworks/index.js';
import { renderPortrait } from './people.js';
import { hooks, setQuest, applyOutcome, W, npcsHere } from './engine.js';
import { NPC_LORE } from './data/lore.js';
import { ENTRIES } from './lore.js';
import { interview } from './fieldwork.js';

const $ = (s) => document.querySelector(s);
let D = null; // {id, history, busy}

const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function dispLabel(v) {
  if (v >= 50) return ['Devoted', 'var(--good)']; if (v >= 20) return ['Friendly', 'var(--good)'];
  if (v > -10) return ['Neutral', 'var(--dim)']; if (v > -40) return ['Wary', '#e09a5a']; return ['Hostile', 'var(--bad)'];
}

function add(cls, html) {
  const d = document.createElement('div'); d.className = cls; d.innerHTML = html;
  $('#dlg-text').append(d); $('#dlg-text').scrollTop = 1e6;
  return d;
}

function head() {
  const n = NPCS[D.id];
  const [l, c] = dispLabel(S.npc[D.id].disp);
  $('#dlg-disp').innerHTML = `<span style="color:${c}">${l}</span>${S.companion === D.id ? ' · <span class="tag">Companion</span>' : ''}`;
  $('#dlg-trade').classList.toggle('hidden', !n.trader);
}

export function openDialogue(id, firstLine) {
  if (!npcsHere().includes(id)) return;
  const n = NPCS[id];
  D = { id, history: [], busy: false };
  $('#dlg-portrait').src = n.look ? '' : n.portrait;
  if (n.look) renderPortrait(n.look, id).then((u) => { if (D?.id === id) $('#dlg-portrait').src = u; }).catch(() => { $('#dlg-portrait').src = n.portrait || ''; });
  $('#dlg-name').textContent = n.name;
  $('#dlg-title').textContent = n.title;
  $('#dlg-text').innerHTML = '';
  $('#dlg-opts').innerHTML = '';
  $('#dlg-lore').open = false;
  $('#dlg-topics').innerHTML = Object.keys(NPC_LORE[id] || {}).map((key) => {
    const entry = ENTRIES[key];
    return `<button data-topic="${key}">${esc(entry.title)} <span class="chk">[${SKILLS[entry.skill][0]} ${skill(entry.skill)}/${entry.dc}]</span></button>`;
  }).join('');
  head();
  $('#dialogue').classList.remove('hidden');
  const mem = S.npc[id];
  if (!mem.met) {
    mem.met = true;
    add('', esc(n.greet)); AW.voice.say(id, n.greet);
    D.history.push({ role: 'assistant', content: JSON.stringify({ reply: n.greet }) });
  }
  turn(firstLine || null);
}

async function turn(line, check) {
  if (!D || D.busy) return;
  D.busy = true;
  let note = null;
  if (line) {
    let tag = '';
    if (check) {
      const r = threshold(check.skill, check.need);
      tag = `<span class="chk ${r.ok ? '' : 'no'}">[${SKILLS[check.skill][0]} ${check.need}${r.ok ? ' ✓' : ` ✗ (${r.have})`}]</span> `;
      note = `The player's line required ${SKILLS[check.skill][0]} ${check.need}; they have ${r.have}: ${r.ok ? 'PASSED — the argument lands, concede or reveal something' : 'FAILED — you are not convinced, react accordingly'}.`;
      if (r.ok) gainXP(5, (t) => hooks.log(t, 'level'));
    }
    add('me', `${tag}${esc(line)}`);
  }
  $('#dlg-opts').innerHTML = '';
  const wait = add('dim', '…');
  const active = D;
  const id = active.id;
  let r;
  try {
    r = await npcTurn(id, D.history, line, note);
  } catch (e) {
    console.error(e);
    wait.remove();
    if (D !== active) return;
    add('sys', 'They look at you, distracted. (AI unavailable — try again in a moment.)');
    D.busy = false;
    $('#dlg-opts').innerHTML = `<button data-retry>Try again</button>`;
    return;
  }
  if (D !== active) return;
  wait.remove();
  if (line) D.history.push({ role: 'user', content: line });
  D.history.push({ role: 'assistant', content: JSON.stringify({ reply: r.reply }) });
  AW.voice.say(D.id, r.reply);
  add('', esc(r.reply || '…').replace(/\*(.+?)\*/g, '<i class="dim">$1</i>'));
  applyEffects(id, r);
  head();
  D.busy = false;
  if (r.end) { setTimeout(closeDialogue, 1800); return; }
  const opts = (r.options || []).slice(0, 5);
  $('#dlg-opts').innerHTML = opts.map((o, i) => {
    const has = o.skill && SKILLS[o.skill] && o.need;
    const t = has ? threshold(o.skill, o.need) : null;
    const chk = has ? `<span class="chk ${t.ok ? '' : 'no'}">[${SKILLS[o.skill][0]} ${t.have}/${o.need}]</span> ` : '';
    return `<button data-opt="${i}">${i + 1}. ${chk}${esc(o.text)}</button>`;
  }).join('');
  D.opts = opts;
}

function applyEffects(id, r) {
  const n = NPCS[id];
  const mem = S.npc[id];
  const sys = [];
  if (typeof r.disposition === 'number') mem.disp = clamp(mem.disp + clamp(Math.round(r.disposition), -10, 10), -100, 100);
  if (r.memory) { mem.memory.push(String(r.memory).slice(0, 140)); mem.memory = mem.memory.slice(-12); }
  mem.given ||= [];
  if (r.give_item && n.canGive.includes(r.give_item) && !mem.given.includes(r.give_item)) {
    mem.given.push(r.give_item); addItem(r.give_item); sys.push(`Received: ${ITEMS[r.give_item].name}`);
  }
  if (r.start_quest && n.quests?.[r.start_quest] !== undefined) {
    const v = n.quests[r.start_quest]; const st = Array.isArray(v) ? v[0] : v;
    if ((S.quests[r.start_quest] || 0) < st) setQuest(r.start_quest, st), sys.push(`Quest: ${QUESTS[r.start_quest].name}`);
  }
  const rw = r.complete_quest && n.rewards?.[r.complete_quest];
  if (rw && S.quests[r.complete_quest] === rw.from) {
    setQuest(r.complete_quest, rw.to);
    const fx = applyOutcome({ scrip: rw.scrip, rep: rw.rep, xp: rw.xp, give: rw.give ? [rw.give] : [] });
    sys.push(fx.join(' · '));
  }
  if (r.join_party && n.recruitable && S.companion !== id) { S.companion = id; sys.push(`${n.name} joins you.`); }
  if (r.leave_party && S.companion === id) { S.companion = null; sys.push(`${n.name} leaves your side.`); }
  if (sys.length) add('sys', sys.map(esc).join(' · '));
  save();
  hooks.refresh();
}

export function closeDialogue() {
  D = null;
  $('#dialogue').classList.add('hidden');
  hooks.refresh();
}

// ── trading ──
const buyMult = () => (W.shared('generator') ? 1 : 1.4) * (1 - skill('barter') / 250) * (1 - S.rep.bntg / 400);
const sellMult = () => 0.45 * (1 + skill('barter') / 200);
const price = (id, buy) => Math.max(1, Math.round(ITEMS[id].v * (buy ? buyMult() : sellMult())));

function openTrade() {
  const body = $('#panel-body');
  const draw = () => {
    body.innerHTML = `<h3>Barter — Rosa Imani</h3>
      <p class="dim small">${W.shared('generator') ? 'The outpost has power. Prices are fair-ish.' : 'Generator is down — stock is spoiling and prices are up 40%.'} You have <b class="tag">${S.scrip} scrip</b>.</p>
      <div class="trade"><div><h4>Rosa sells</h4><div class="items">${SHOP.map((id) => `<div class="item"><div>${ITEMS[id].name}<div class="d">${ITEMS[id].desc}</div></div><span class="tag">${price(id, true)}</span><button data-buy="${id}" ${S.scrip < price(id, true) ? 'disabled' : ''}>Buy</button></div>`).join('')}</div></div>
      <div><h4>You sell</h4><div class="items">${Object.keys(S.inv).filter((i) => ITEMS[i].v).map((id) => `<div class="item"><div>${ITEMS[id].name}${S.inv[id] > 1 ? ' ×' + S.inv[id] : ''}</div><span class="tag">${price(id, false)}</span><button data-sell="${id}">Sell</button></div>`).join('') || '<span class="dim">Nothing she wants.</span>'}</div></div></div>`;
  };
  body.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.buy) { const p = price(b.dataset.buy, true); if (S.scrip >= p) { S.scrip -= p; addItem(b.dataset.buy); } }
    if (b.dataset.sell) { S.scrip += price(b.dataset.sell, false); removeItem(b.dataset.sell); if (Math.random() < 0.3) { S.rep.bntg = clamp(S.rep.bntg + 1, -100, 100); } }
    save(); draw(); hooks.refresh();
  };
  draw();
  $('#panel').classList.remove('hidden');
}

export function bindDialogue() {
  $('#dlg-topics').addEventListener('click', (e) => {
    const button = e.target.closest('[data-topic]');
    if (!D || !button || !npcsHere().includes(D.id)) return;
    const report = interview(D.id, button.dataset.topic, hooks.log);
    if (!report) return;
    add('me', `Tell me about ${esc(ENTRIES[button.dataset.topic].title)}.`);
    add('sys', `[${report.status}] ${esc(report.text)}`);
    hooks.refresh();
  });
  $('#dlg-opts').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !D) return;
    if (b.dataset.retry !== undefined) return turn(D.lastLine || null);
    const o = D.opts?.[+b.dataset.opt]; if (!o) return;
    if (/\b(goodbye|bye|farewell|see you|leave you)\b/i.test(o.text)) {
      add('me', esc(o.text)); return setTimeout(closeDialogue, 400);
    }
    D.lastLine = o.text;
    turn(o.text, o.skill && SKILLS[o.skill] && o.need ? { skill: o.skill, need: o.need } : null);
  });
  $('#dlg-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#dlg-in').value.trim(); if (!v || !D) return;
    $('#dlg-in').value = ''; D.lastLine = v; turn(v);
  });
  $('#dlg-leave').onclick = closeDialogue;
  $('#dlg-trade').onclick = openTrade;
  document.addEventListener('keydown', (e) => {
    if (!D || $('#dialogue').classList.contains('hidden') || document.activeElement === $('#dlg-in')) return;
    if (/^[1-5]$/.test(e.key)) $(`#dlg-opts [data-opt="${+e.key - 1}"]`)?.click();
    if (e.key === 'Escape') closeDialogue();
  });
}
