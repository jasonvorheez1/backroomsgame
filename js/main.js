// Boot + glue: scene view, MUD log, nearby actions, the command line and shared-world events.
import { S, load, save, newCharacter, maxHP, maxAP, clock, bio, addItem } from './rpg.js';
import { ITEMS } from './data/rules.js';
import { NPCS } from './data/cast.js';
import { LOCATIONS } from './data/world.js';
import { hooks, here, cond, actionsFor, perform, exitsHere, go, npcsHere, useItem, rest, improvise, respawn, W, aloneHere, enterLore, isSandbox, elevationHere, checkDeath } from './engine.js';
import { interpret, narrate } from './ai.js';
import { startCombat, bindCombat, inCombat, activeEntity } from './combat.js';
import { openDialogue, bindDialogue } from './dialogue.js';
import { openPanel, closePanel, redrawPanel } from './panels.js';
import { showCreate } from './create.js';
import { setScene, setSanity, resize as fxResize } from './fx.js';
import { net } from './net.js';
import { view, build as build3d, sync as sync3d, grab, dropHeld, dropPosition, showEntity, approach, look, face, photograph, navigateVertical, player } from './view3d.js';
import { LAYOUT } from './gen.js';
import { PROPS } from './props.js';
import { isIsolated, levelProfile } from './lore.js';
import { recordLore } from './fieldwork.js';
import { floorBand } from './architecture.js';
import { CONNECTION_LABELS, verticalIntent } from './vertical.js';
import { AW } from './audioworks/index.js';
import { testRoomToggle, updateTestLab } from './testlab.js';
import { openAvatars } from './avatars.js';
AW.start();
document.addEventListener('click', (e) => { if (e.target.closest('button')) AW.event('ui', { name: 'ok', gain: 0.35 }); }, true);

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── log ──
function log(text, cls = 'narr', html = false) {
  const d = document.createElement('div');
  d.className = cls;
  setTimeout(() => d.classList.add('fade'), cls === 'loc' ? 14000 : 9000);
  if (cls === 'level') AW.event('ui', { name: /level/i.test(text) ? 'levelup' : 'xp', gain: 0.6 });
  else if (cls === 'quest') AW.event('ui', { name: /complete/i.test(text) ? 'quest.done' : /updated/i.test(text) ? 'quest.update' : 'quest.new', gain: 0.6 });
  d[html ? 'innerHTML' : 'textContent'] = text;
  $('#log').append(d);
  while ($('#log').children.length > 150) $('#log').firstChild.remove();
  $('#log').scrollTop = 1e7;
  if (S && !html && cls !== 'thinking') { S.log.push([text, cls]); S.log = S.log.slice(-60); }
  return d;
}

// ── scene ──
let shownLoc = null;
function describe() {
  const L = here();
  log(`${L.levelName.split(' — ')[0]} — ${L.name}`, 'loc');
  log(`${L.desc}${L.state ? ' ' + L.state(W) : ''}`);
  if (L.ambient) log(L.ambient, 'warn');
  for (const h of L.hints || []) if (cond(h.if)) log(h.text, 'hint');
  if (L === LOCATIONS.l0_hall && S.lore.visits[S.loc] > 0) log('The partitions have shifted since you were here.', 'hint');
  const notes = aloneHere() || isSandbox() ? S.lore.notes[S.loc] || [] : net.notesAt(S.loc);
  for (const n of notes) log(`Written on the wall: “${esc(n.text)}” <span class="dim">— ${esc(n.author)}</span>`, 'note', true);
  const ppl = npcsHere().map((id) => NPCS[id].name);
  if (ppl.length) log(`Here: ${ppl.join(', ')}.`, 'dim');
}

function renderScene() {
  const L = here();
  if (shownLoc !== S.loc) { shownLoc = S.loc; build3d(); } else sync3d();
  $('#loc-level').textContent = L.levelName;
  const floor = LAYOUT[S.loc]?.volume ? ` · ${floorBand(elevationHere())}` : '';
  $('#loc-name').textContent = L.name + floor;
  const light = S.loc === 'l2_utility' && W.flag('utility_blackout') ? 'Dark' : L.light;
  $('#loc-meta').innerHTML = `${clock()}<br>${L.temp}°C · ${light}<br><span class="tag">LVL ${S.level}</span> · ${S.scrip} scrip`;
  setScene(light, S.sanity);
  renderOthers();
}

function renderOthers() {
  const ps = aloneHere() ? [] : net.playersAt(S.loc);
  $('#others').innerHTML = (net.online ? '' : '') + ps.map((p) =>
    `<span class="p">${p.user ? `<img src="https://images.websim.com/avatar/${esc(p.user)}" alt="">` : ''}${esc(p.name)}${p.species ? ` <span class="dim">(${esc(p.species)})</span>` : ''}</span>`).join('');
}

function renderHUD() {
  const bar = (id, v, max, invert) => {
    const el = $(id); const pct = Math.max(0, Math.min(100, (v / max) * 100));
    el.querySelector('b').style.width = `${invert ? 100 - pct : pct}%`;
    el.querySelector('em').textContent = invert ? `${Math.round(v)}%` : `${Math.max(0, Math.round(v))}/${max}`;
    el.classList.toggle('low', invert ? pct > 75 : pct < 25);
  };
  bar('#b-hp', S.hp, maxHP()); bar('#b-ap', S.ap, maxAP());
  const B = bio();
  if (B.inverted) bar('#b-th', 100 - S.thirst, 100); else bar('#b-th', S.thirst, 100, true);
  bar('#b-sa', S.sanity, 100);
  $('#l-hp').textContent = B.hp; $('#l-th').textContent = B.need; $('#l-sa').textContent = B.mind;
  $('#b-th em').textContent = `${Math.round(B.inverted ? 100 - S.thirst : S.thirst)}%`;
  setSanity(S.sanity);
  $('[data-panel="char"]').innerHTML = '<kbd>K</kbd>' + (S.pendingPerks > 0 ? 'Character ●' : 'Character');
}

function renderNearby() {
  const L = here();
  const gone = S.props[S.loc] || {};
  const objs = L.objects.filter((o) => actionsFor(o).length && !gone[o.id]?.gone && !(S.held?.loc === S.loc && S.held.id === o.id));
  const npcs = npcsHere();
  const volume = LAYOUT[S.loc]?.volume, floor = floorBand(elevationHere());
  const ex = exitsHere().filter((e) => !e.locked && (!volume || floor === 'Concourse'));
  const links = volume ? floor === 'Lower service trench' ? ['ramp'] : floor === 'Catwalk' ? ['stairs', 'ladder', 'lift'] : ['stairs', 'ramp', 'ladder', 'lift'] : [];
  $('#nearby').innerHTML =
    (npcs.length ? `<div class="row"><span>People</span>${npcs.map((id) => `<button class="npc" data-npc="${id}">${NPCS[id].name}${S.companion === id ? ' ★' : ''}</button>`).join('')}</div>` : '') +
    `<div class="row"><span>Nearby</span>${objs.map((o) => `<button data-obj="${o.id}">${esc(o.name)}</button>`).join('')}<button data-look>look around</button></div>` +
    (links.length ? `<div class="row"><span>Access</span>${links.map((kind) => `<button data-vertical="${kind}">${CONNECTION_LABELS[kind]}</button>`).join('')}</div>` : '') +
    (ex.length ? `<div class="row"><span>Exits</span>${ex.map((e) => `<button class="exit" data-exit="${e.dir}">${e.dir} — ${esc(e.label)}</button>`).join('')}</div>` : '');
}

function refresh(moved) {
  if (!S) return;
  if (moved) describe();
  renderScene(); renderHUD(); renderNearby(); redrawPanel(); updateTestLab();
}

// ── popover of actions ──
function showActions(objId, anchor, grabTarget) {
  const o = here().objects.find((x) => x.id === objId); if (!o) return;
  const acts = actionsFor(o);
  const pop = $('#popover');
  pop.innerHTML = `<h4>${esc(o.name)}</h4><p>${esc(o.desc)}${o.state ? ' ' + esc(o.state(W)) : ''}</p>` +
    acts.map((a) => `<button data-act="${a.id}" ${a.disabled ? 'disabled' : ''}><span>${esc(a.label)}${a.disabled ? ` <small>(${a.disabled})</small>` : ''}</span><small>${a.check} ${a.ap ? a.ap + ' AP' : ''}</small></button>`).join('') +
    (grabTarget ? `<button data-grab="1"><span>Pick it up</span><small>${PROPS[grabTarget.kind].kg} kg</small></button>` : '');
  pop.dataset.obj = objId;
  pendingGrab = grabTarget || null;
  pop.classList.remove('hidden');
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  pop.style.left = `${Math.min(innerWidth - pw - 8, Math.max(8, r.left + r.width / 2 - pw / 2))}px`;
  pop.style.top = `${r.bottom + ph + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - ph - 6)}px`;
}
const hidePop = () => $('#popover').classList.add('hidden');
let pendingGrab = null;
function doGrab(t) { const r = grab(t); log(r.text, r.ok ? 'narr' : 'fail'); if (r.ok) { flashSelf(); renderNearby(); } }

// ── 3D viewport ⇄ MUD ──
view.locked = () => !S || S.hp <= 0 || inCombat() || ['#dialogue', '#panel', '#create'].some((q) => !$(q).classList.contains('hidden'));
view.onExit = (dir) => { if (dir === 'through the wall') AW.event('noclip'); go(dir); };
view.onStoop = () => log('You have to stoop under the ceiling here. This place was not built for a body like yours.', 'dim');
view.onNavigationBlocked = () => log('Something blocks the route. Try moving closer to the connection.', 'dim');
view.onAnomaly = (link) => log(link.note || 'The landing opens onto an impossible connection.', 'warn');
view.onElevation = (floor) => {
  $('#loc-name').textContent = `${here().name} · ${floor}`;
  log(floor === 'Catwalk' ? 'The catwalk hums under your weight. The concourse is visible through the railing.' :
    floor === 'Lower service trench' ? 'The sound changes as you reach the bottom of the trench. Pipes and footsteps carry from above.' :
      'You reach the concourse.', 'hint');
  renderNearby();
};
view.onLand = (speed) => {
  const damage = Math.max(1, Math.round(-speed - 4));
  S.hp -= damage;
  log(`You land hard. −${damage} ${bio().hp}.`, 'warn');
  save();
  if (!checkDeath()) renderHUD();
};
view.onTarget = (t, x, y) => {
  const at = { left: x - 1, right: x + 1, top: y - 1, bottom: y + 1, width: 2 };
  if (t.type === 'obj') return showActions(t.id, at, t.grab ? { id: t.id, kind: t.kind } : null);
  if (t.type === 'npc') { face(t.id); return setTimeout(() => openDialogue(t.id), 250); }
  if (t.type === 'grab') {
    const pop = $('#popover');
    pop.innerHTML = `<h4>${esc(PROPS[t.kind].name)}</h4><p>${PROPS[t.kind].weapon ? 'Could make an improvised weapon.' : 'Heavy, awkward.'}</p><button data-grab="1"><span>Pick it up</span><small>${PROPS[t.kind].kg} kg</small></button>`;
    pendingGrab = t; pop.classList.remove('hidden');
    pop.style.left = `${Math.min(innerWidth - 250, x)}px`; pop.style.top = `${Math.min(innerHeight - 120, y + 8)}px`;
    return;
  }
  if (t.type === 'drop') {
    const d = S.drops[S.loc]?.[t.index]; if (!d) return;
    S.drops[S.loc].splice(t.index, 1); addItem(d.id); save();
    log(`You pick up the ${ITEMS[d.id].name}.`, 'narr'); return refresh();
  }
  if (t.type === 'note') return log(`Written on the wall: “${esc(t.text)}” <span class="dim">— ${esc(t.author)}</span>`, 'note', true);
  if (t.type === 'drop-held') { const m = dropHeld(t.throwing); if (m) { log(m, 'dim'); renderNearby(); } return; }
  if (t.type === 'vertical') return useConnection(t.id);
  if (t.type === 'far') return log('Too far away. Walk closer.', 'dim');
};

function useConnection(kind, direction) {
  const reason = navigateVertical(kind, direction);
  if (reason) return log(reason, 'dim');
  log(`› ${CONNECTION_LABELS[kind]}`, 'you');
}

function flashSelf() { const el = $('#selfview'); el.dataset.flash = Date.now() + 900; }
function takePhoto() {
  if (S.hp <= 0 || !photograph()) return;
  const id = activeEntity() || levelProfile(here()).entry;
  recordLore(id, 'observed', 'Photograph');
  S.lore.photos[id] = { loc: S.loc, at: S.time };
  if (!activeEntity()) for (const topic of here().lore || []) {
    if (['isolation', 'shift'].includes(topic)) continue;
    recordLore(topic, 'observed', 'Photograph');
  }
  log('You save a field photograph.', 'hint');
  save();
}
let compassT = 0;
view.onFrame = (P, G) => {
  // self-view: your own body appears when you look down (or act)
  const el = $('#selfview');
  const flash = +(el.dataset.flash || 0) > Date.now() ? 0.85 : 0;
  const down = Math.max(0, Math.min(1, (-P.pitch - 0.3) / 0.45));
  const op = Math.max(flash, down);
  if (el.getAttribute('src')) el.style.opacity = op.toFixed(2);
  else { $('#selfnote').classList.toggle('hidden', op < 0.3); }
  if (performance.now() - compassT < 100) return;
  compassT = performance.now();
  const fov = 1.6, w = $('#compass').clientWidth;
  const rel = (a) => ((((a - P.yaw) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const marks = [['N', 0], ['E', -Math.PI / 2], ['S', Math.PI], ['W', Math.PI / 2]].map(([l, a]) => ({ l, a, c: 'card' }));
  for (const e of G.exits) if (e.open) {
    const ex = here().exits.find((x) => x.dir === e.dir);
    marks.push({ l: `• ${ex?.label || e.dir}`, a: Math.atan2(-(e.x - P.x), -(e.z - P.z)), c: 'ex' });
  }
  $('#compass-strip').innerHTML = marks.map((m) => { const r = rel(m.a); if (Math.abs(r) > fov) return ''; return `<span class="${m.c}" style="left:${w / 2 - (r / fov) * (w / 2)}px">${esc(m.l)}</span>`; }).join('');
};

// ── command line ──
const DIRS = { n: 'north', s: 'south', e: 'east', w: 'west', b: 'back' };
let aiBusy = false;
async function command(raw) {
  const text = raw.trim(); if (!text || inCombat()) return;
  const [verb, ...rest_] = text.split(/\s+/); const arg = rest_.join(' ');
  const v = verb.toLowerCase();
  if (LAYOUT[S.loc]?.volume) {
    const vertical = verticalIntent(text);
    if (vertical?.kind) return useConnection(vertical.kind, vertical.direction);
    if (vertical?.look) return look(vertical.look);
    if (vertical?.listen) {
      const down = vertical.listen === 'down' && player.y > 0.7;
      const source = down ? { x: 3.5, y: 0.1, z: -2 } : { x: -1.7, y: 3.15, z: -6.2 };
      AW.event('heard', { id: 'vertical.catwalk.steps', pos: source, room: S.loc, gain: 0.9 });
      return log(down ? 'A metallic double tap carries up from the concourse.' : 'Two hollow strikes carry along the steel above.', 'hint');
    }
  }
  if (/^(?:throw|drop)\s+(?:(?:the|my)\s+)?(?:held\s+)?/i.test(text) && S.held) {
    const m = dropHeld(v === 'throw');
    if (m) { log(m, 'dim'); renderNearby(); }
    return;
  }
  if (DIRS[v] || ['north', 'south', 'east', 'west', 'back'].includes(v)) return go(DIRS[v] || v);
  if (v === 'go' && arg) return go(arg.toLowerCase());
  if (['look', 'l'].includes(v) && !arg) { log('› look', 'you'); return describe(); }
  if (['i', 'inv', 'inventory'].includes(v)) return openPanel('inv');
  if (['c', 'char', 'character', 'stats'].includes(v)) return openPanel('char');
  if (['map', 'm'].includes(v)) return openPanel('map');
  if (['j', 'journal', 'quests'].includes(v)) return openPanel('journal');
  if (['database', 'lore', 'codex'].includes(v)) return openPanel('lore');
  if (v === 'photograph' || v === 'photo') return takePhoto();
  if (aloneHere() && /\b(?:find|look for|search for|call for)\b.*\b(?:wanderers?|other people|players?|survivors?)\b/i.test(text)) {
    return log('You search and listen. The lights hum back. No one answers.', 'hint');
  }
  if (aloneHere() && ['say', 'shout', 'whisper'].includes(v)) {
    if (!arg) return;
    return log('Your voice dies a few steps away. You hear no answer.', 'dim');
  }
  if (v === 'say' || v === 'shout') { if (!arg) return; log(`You ${v}: “${arg}”`, 'chat'); return net.send({ type: 'say', text: arg, mode: v }); }
  if (v === 'whisper') { const [to, ...m] = rest_; if (!m.length) return log('whisper <name> <message>', 'dim'); return net.send({ type: 'say', mode: 'whisper', to, text: m.join(' ') }); }
  if (v === 'write') {
    if (!arg) return log(aloneHere() || isSandbox() ? 'write <message> — mark this wall.' : 'write <message> — leave it for other wanderers.', 'dim');
    if (aloneHere() || isSandbox()) {
      const notes = S.lore.notes[S.loc] ||= [];
      notes.push({ id: Date.now(), text: arg.slice(0, 140), author: S.name });
      S.lore.notes[S.loc] = notes.slice(-4);
      log('You mark the wall. The writing stays on your side of the silence.', 'you');
      save(); return refresh();
    }
    if (!net.online) return log('The walls here don\'t hold ink (shared world offline).', 'dim');
    if (!net.canWrite) return log('Sign in to websim to leave messages on the walls.', 'dim');
    log(`You write on the wall: “${arg}”`, 'you'); return net.send({ type: 'note', text: arg });
  }
  if (v === 'help' || v === '?') return log('Type anything you want to try — “search under the desk”, “ask Theo about the knocking”, “listen to the door”. Shortcuts: n/s/e/w, look, say, shout, whisper <name>, write <msg>, rest, i, c, map, j.', 'hint');
  if (v === 'rest' || v === 'sleep' || v === 'wait') return rest(v === 'sleep' ? 480 : Math.min(480, (parseInt(arg) || 1) * 60));

  if (aiBusy) return;
  aiBusy = true;
  log(`› ${text}`, 'you');
  const think = log('…', 'thinking');
  const loc = S.loc;
  try {
    const it = await interpret(text);
    think.remove();
    if (S.loc === loc && S.hp > 0 && !inCombat()) await resolveIntent(it, text);
  } catch (e) {
    console.error(e);
    think.remove();
    log('Your thoughts scatter. (The AI is unavailable right now — use the buttons, or try again.)', 'dim');
  }
  aiBusy = false;
}

async function resolveIntent(it, text) {
  const L = here();
  switch (it.kind) {
    case 'action': {
      const o = L.objects.find((x) => x.id === it.object);
      const ok = o && actionsFor(o).find((a) => a.id === it.action && !a.disabled);
      if (ok) { $('#log').lastChild?.remove(); perform(o.id, it.action); return; }
      return improvised(it, text);
    }
    case 'move': {
      const ex = exitsHere().find((x) => x.dir === (it.exit || '').toLowerCase() || x.dir.startsWith((it.exit || '').toLowerCase()));
      if (ex && !ex.locked && approach({ exit: ex.dir })) return log(`You head ${ex.dir === 'back' ? 'back' : ex.dir}, toward ${ex.label}.`, 'dim');
      go((it.exit || '').toLowerCase()); return;
    }
    case 'approach': {
      const ok = approach(it.npc ? { npc: it.npc } : it.object ? { obj: it.object } : { exit: it.exit });
      return log(ok ? 'You walk over.' : 'You can\'t find a way to that.', 'dim');
    }
    case 'vertical': return useConnection(it.connection, ['up', 'down'].includes(it.direction) ? it.direction : undefined);
    case 'look': if (look(it.direction)) return; return log('You look around.', 'dim');
    case 'grab': {
      const a = LAYOUT[S.loc]?.objects?.[it.object];
      if (a?.grab) return doGrab({ id: it.object, kind: a.kind });
      return log('That isn\'t something you can pick up and carry. Try interacting with it instead.', 'fail');
    }
    case 'drop': { const m = dropHeld(); return log(m || 'You aren\'t holding anything.', 'dim'); }
    case 'talk': if (npcsHere().includes(it.npc)) { approach({ npc: it.npc }); face(it.npc); return openDialogue(it.npc, it.line || text); } return log('There is nobody like that here.', 'dim');
    case 'use_item': if (S.inv[it.item]) return useItem(it.item); return log('You don\'t have that.', 'dim');
    case 'rest': return rest(Math.max(15, Math.min(480, it.minutes || 60)));
    case 'impossible': return log(it.reason || 'That isn\'t possible here.', 'fail');
    default: return improvised(it, text);
  }
}

async function improvised(it, text) {
  const res = improvise(it);
  if (!res) return;
  const tag = res.trivial ? '' : `[${res.skill} ${res.ok ? 'succeeded' : 'failed'}] `;
  const think = log('…', 'thinking');
  let story;
  try { story = await narrate(text, res); } catch { story = res.ok ? 'It works, more or less.' : 'It doesn\'t go your way.'; }
  think.remove();
  log(tag + story, res.ok ? 'narr' : 'fail');
  if (res.effects.length) log(res.effects.join(' · '), 'fx');
  refresh();
}

// ── death ──
function death() {
  const body = $('#panel-body');
  $('#panel').classList.remove('hidden');
  body.onclick = null;
  body.innerHTML = `<h3>The lights go out.</h3><p>Your vision narrows to a yellow pinprick. Then: carpet. Humming. You wake somewhere familiar, lighter than you were.</p><button class="primary" id="wake">Wake up</button>`;
  $('#wake').onclick = () => {
    const lost = respawn();
    closePanel();
    $('#log').innerHTML = '';
    log(lost.length ? `Gone from your pockets: ${lost.map((i) => ITEMS[i].name).join(', ')}.` : 'Somehow, you kept everything.', 'warn');
    net.send({ type: 'loc', loc: S.loc });
    refresh(true);
  };
}

// ── wiring ──
view.onHover = (t) => {
  const el = $('#prompt'); if (!el) return;
  if (!t || t.type === 'far' || t.type === 'note') { el.classList.add('hidden'); return; }
  const name = t.type === 'npc' ? NPCS[t.id]?.name : t.type === 'obj' ? here().objects?.find((o) => o.id === t.id)?.name : t.type === 'grab' ? PROPS[t.kind]?.name : t.type === 'drop' ? t.name : null;
  if (!name) { el.classList.add('hidden'); return; }
  el.innerHTML = `<kbd>E</kbd> ${t.type === 'npc' ? 'Talk to' : t.type === 'grab' || t.type === 'drop' ? 'Take' : 'Use'} <b>${esc(name)}</b>`;
  el.classList.remove('hidden');
};
Object.assign(hooks, { log, refresh, combat: (id) => startCombat(id), death, entity: showEntity, dropPosition, acted: () => { flashSelf(); } });
function toggleSide() { $('#game').classList.toggle('wide'); $('#toggle-side').textContent = $('#game').classList.contains('wide') ? '<' : '>'; setTimeout(fxResize, 50); }

function bind() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!e.target.closest('#popover') && !b?.dataset.obj) hidePop();
    if (!b) return;
    if (b.dataset.photo !== undefined && S) return takePhoto();
    if (b.dataset.vertical) return useConnection(b.dataset.vertical);
    if (b.closest('#popover') && b.dataset.act) { const obj = $('#popover').dataset.obj; hidePop(); perform(obj, b.dataset.act); return; }
    if (b.closest('#popover') && b.dataset.grab) { hidePop(); if (pendingGrab) doGrab(pendingGrab); return; }
    if (b.dataset.obj && b.closest('#nearby')) { const a = LAYOUT[S.loc]?.objects?.[b.dataset.obj]; return showActions(b.dataset.obj, b, a?.grab ? { id: b.dataset.obj, kind: a.kind } : null); }
    if (b.id === 'toggle-side') return toggleSide();
    if (b.dataset.npc) { face(b.dataset.npc); return openDialogue(b.dataset.npc); }
    if (b.dataset.exit) return go(b.dataset.exit);
    if (b.dataset.look !== undefined) { log('› look around', 'you'); return describe(); }
    if (b.dataset.panel) return openPanel(b.dataset.panel);
    if (b.dataset.close !== undefined) return closePanel();
    if (b.id === 'rest-btn') return rest(60);
    if (b.id === 'test-btn') return testRoomToggle();
    if (b.id === 'avatar-btn') return openAvatars();
  });
  $('#panel').addEventListener('click', (e) => { if (e.target.id === 'panel' && S?.hp > 0) closePanel(); });
  $('#cmd').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#cmd-in').value; $('#cmd-in').value = ''; $('#cmd-in').blur(); $('#cmd').classList.remove('open'); command(v); });
  $('#cmd-in').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('#cmd-in').blur(); $('#cmd').classList.remove('open'); } });
  $('#cmd-in').addEventListener('blur', () => setTimeout(() => $('#cmd').classList.remove('open'), 150));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S?.hp > 0) { hidePop(); closePanel(); }
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !$('#panel').classList.contains('hidden') || !$('#dialogue').classList.contains('hidden') || inCombat()) return;
    if (e.key === '/' || e.key === 'Enter' || e.key === 't' || e.key === 'T') { e.preventDefault(); $('#cmd').classList.add('open'); $('#cmd-in').focus(); }
    if (e.key === 'Tab' || e.key === 'l' || e.key === 'L') { e.preventDefault(); document.body.classList.toggle('logopen'); $('#log').scrollTop = 1e7; }
    const panel = { i: 'inv', k: 'char', m: 'map', j: 'journal', b: 'lore' }[e.key.toLowerCase()];
    if (panel && !e.ctrlKey && !e.metaKey) openPanel(panel);
    if (e.key.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) openAvatars();
    if (e.key === 'F2') { e.preventDefault(); testRoomToggle(); }
  });
  bindCombat(); bindDialogue();
  // resizable split
  let dragging = false;
  $('#splitter').addEventListener('pointerdown', (e) => { dragging = true; e.target.setPointerCapture(e.pointerId); });
  $('#splitter').addEventListener('pointermove', (e) => { if (!dragging) return; const w = Math.max(280, Math.min(innerWidth * 0.6, innerWidth - e.clientX)); $('#game').style.gridTemplateColumns = `minmax(0,1fr) 5px ${w}px`; });
  $('#splitter').addEventListener('pointerup', () => { dragging = false; });

  net.on('players', renderOthers);
  net.on('world', () => {
    if (S?.lore.legacyVending && net.online) {
      if (net.shared('vending_power')) S.flags.vending_power = true;
      delete S.lore.legacyVending;
      save();
    }
    refresh();
  });
  net.on('say', (m) => {
    if (aloneHere() || isIsolated(LOCATIONS[m.loc])) return;
    const lvl = (l) => l.split('_')[0];
    if (m.mode === 'whisper') return log(`${m.from} whispers${m.to && m.from === S.name ? ' to ' + m.to : ''}: “${m.text}”`, 'chat');
    if (m.from === S.name && m.loc === S.loc) return; // own echo
    if (m.mode === 'say' && m.loc === S.loc) log(`${m.from} says: “${m.text}”`, 'chat');
    if (m.mode === 'shout' && lvl(m.loc) === lvl(S.loc)) log(`${m.from} shouts from somewhere: “${m.text}”`, 'chat');
  });
  net.on('sys', (m) => log(m.text, 'dim'));
  net.on('note', (n) => {
    if (n.loc === S.loc && !aloneHere() && !isSandbox()) {
      log(`Fresh writing on the wall: “${esc(n.text)}” <span class="dim">— ${esc(n.author)}</span>`, 'note', true);
      refresh();
    }
  });
  net.on('event', (e) => { if (!aloneHere()) log(`◆ ${e.text}`, 'event'); });
}

function startGame() {
  $('#game').classList.remove('hidden');
  fxResize();
  for (const [t, c] of S.log.slice(-25)) log(t, c);
  S.visited[S.loc] = true;
  enterLore();
  if (!S.log.length) {
    log('You were reaching for something on the floor. Then the floor wasn\'t there.', 'narr');
    log('Tip: WASD to walk, drag to look, click things in the world (or the buttons below), or just type what you want to do.', 'hint');
  }
  refresh(true);
  save();
  net.connect(() => ({ name: S.name, loc: S.loc, species: S.profile.species, mode: S.profile.ruleset }));
  setSelfView();
  window.websim?.screenshotReady?.();
}

function setSelfView() {
  const p = S.profile;
  const src = p.selfView || null;
  if (src) $('#selfview').src = src; else $('#selfview').removeAttribute('src');
  $('#selfnote').textContent = `[ your ${p.species.toLowerCase()} body — no visual model yet ]`;
}

bind();
if (load()) startGame();
else showCreate((opts, avatar) => {
  newCharacter(opts); startGame();
  if (opts.profile.description) log(`You are ${opts.name}: ${opts.profile.summary}`, 'narr');
  avatar?.then((a) => { if (!a) return; if (a.portrait) S.profile.portrait ||= a.portrait; if (a.selfView) S.profile.selfView ||= a.selfView; save(); setSelfView(); });
});
