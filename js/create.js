// Open-ended character creation: describe anything, the AI structures it, the rules validate it.
import { STATS, OCCUPATIONS, TRAITS, SKILLS } from './data/rules.js';
import { BIOLOGY, ORIGINS, RULESETS, ABILITIES, SIZES } from './data/biology.js';
import { mountAvatar, renderPortrait, HAIR_STYLES, OUTFIT_SLOTS, SKIN_TONES, HAIR_COLORS, DEFAULT_LOOK } from './people.js';
import { interpretCharacter, exampleCharacter, generateAvatar } from './character.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STAT_HINT = { STR: 'exertion, carrying, forcing', PER: 'senses, aim, lockpick', END: 'toughness, survival, composure', CHA: 'speech, barter', INT: 'repair, science, medicine', AGI: 'AP, sneak, coordination', LCK: 'crits, all skills' };

export function showCreate(onDone) {
  const st = { occ: 'explorer', rules: 'adventure', special: Object.fromEntries(STATS.map(([k]) => [k, 5])), traits: [], refUrl: null, profile: null, avatar: null };
  const poolMax = () => RULESETS[st.rules].specialPool + (OCCUPATIONS[st.occ].bonusPoints || 0);
  const pool = () => poolMax() - Object.values(st.special).reduce((a, b) => a + b - 5, 0);

  $('#cc-bio').innerHTML = Object.entries(BIOLOGY).map(([k, b]) => `<option value="${k}">${b.name} — ${b.hp}, ${b.need}, ${b.mind}</option>`).join('');
  $('#cc-origin').innerHTML = Object.entries(ORIGINS).map(([k, o]) => `<option value="${k}">${o}</option>`).join('');

  // 3D body (CharacterCreator models): shown for humanoid bodies; live preview beside the sliders
  st.look = { ...DEFAULT_LOOK, hair: { ...DEFAULT_LOOK.hair }, outfit: [...DEFAULT_LOOK.outfit], seed: 1 + Math.floor(Math.random() * 999) };
  if (!$('#cc-body')) {
    const wrap = document.createElement('div'); wrap.id = 'cc-body';
    wrap.innerHTML = `<h2>Body <span class="dim small">3D model for humanoid bodies — drag sliders, it updates live</span></h2>
      <div class="bodygrid"><canvas id="cc-avatar"></canvas><div id="cc-looks"></div></div>`;
    $('#cc-rules').previousElementSibling.before(wrap);
  }
  const avatar = mountAvatar($('#cc-avatar'), st.look);
  const slider = (k, l, min, max) => `<label>${l}<input type="range" data-look="${k}" min="${min}" max="${max}" step="0.05" value="${st.look[k]}"></label>`;
  const sw = (list, cur, attr) => list.map((c) => `<i data-${attr}="${c}" style="background:${c}" class="${cur === c ? 'on' : ''}"></i>`).join('');
  const drawLooks = () => {
    $('#cc-looks').innerHTML = `${slider('sex', 'Female ↔ Male', 0, 1)}${slider('age', 'Young ↔ Old', -1, 1)}${slider('weight', 'Slim ↔ Heavy', -1, 1)}${slider('muscle', 'Soft ↔ Muscular', -1, 1)}
      <div class="sw">Skin ${sw(SKIN_TONES, st.look.skin, 'skin')}</div>
      <div class="sw">Hair colour ${sw(HAIR_COLORS, st.look.hair.color, 'hcol')}</div>
      <label>Hair <select data-hair>${HAIR_STYLES.map((h) => `<option ${st.look.hair.style === h ? 'selected' : ''}>${h}</option>`).join('')}</select></label>
      ${Object.entries(OUTFIT_SLOTS).map(([slot, opts]) => `<label>${slot} <select data-slot="${slot}">${opts.map((o) => `<option ${st.look.outfit.some((x) => x === o) ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`).join('')}
      <button data-reroll>New face</button>`;
  };
  drawLooks();
  const applyHeight = () => avatar.setLook({ height: Math.min(2.1, Math.max(1.2, (+$('#cc-height').value || 172) / 100)) });
  $('#cc-height').addEventListener('input', applyHeight); applyHeight();
  $('#cc-looks').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.look) { st.look[t.dataset.look] = +t.value; avatar.setLook({ [t.dataset.look]: +t.value }); }
    if ('hair' in t.dataset) { st.look.hair.style = t.value; avatar.setLook({ hair: { ...st.look.hair } }); }
    if (t.dataset.slot) { const keep = st.look.outfit.filter((o) => !OUTFIT_SLOTS[t.dataset.slot].includes(o)); st.look.outfit = t.value === 'none' ? keep : [...keep, t.value]; avatar.setLook({ outfit: st.look.outfit }); }
  });
  $('#cc-looks').addEventListener('click', (e) => {
    const t = e.target.closest('[data-skin],[data-hcol],[data-reroll]'); if (!t) return;
    if (t.dataset.skin) st.look.skin = t.dataset.skin; if (t.dataset.hcol) st.look.hair.color = t.dataset.hcol;
    if ('reroll' in t.dataset) st.look.seed = 1 + Math.floor(Math.random() * 9999);
    avatar.setLook({ skin: st.look.skin, hair: { ...st.look.hair }, seed: st.look.seed }); drawLooks();
  });

  function draw() {
    $('#cc-rules').innerHTML = Object.entries(RULESETS).map(([k, r]) => `<button data-rules="${k}" class="${st.rules === k ? 'on' : ''}">${r.name}<small>${r.desc}</small></button>`).join('');
    $('#cc-occ').innerHTML = Object.entries(OCCUPATIONS).map(([k, o]) =>
      `<button data-occ="${k}" class="${st.occ === k ? 'on' : ''}">${o.name}<small>${o.blurb}</small></button>`).join('');
    $('#cc-special').innerHTML = STATS.map(([k, n]) =>
      `<div class="sp-row"><span>${n}</span><button data-dec="${k}">−</button><b>${st.special[k]}</b><button data-inc="${k}">+</button><span class="dim small">${STAT_HINT[k]}</span></div>`).join('');
    $('#cc-points').textContent = st.rules === 'sandbox' ? 'unlimited' : `${pool()} points left`;
    $('#cc-traits').innerHTML = Object.entries(TRAITS).map(([k, t]) =>
      `<button data-trait="${k}" class="${st.traits.includes(k) ? 'on' : ''}">${t.name}<small>+ ${t.good}</small><small>− ${t.bad}</small></button>`).join('');
  }
  const form = () => ({
    name: $('#cc-name').value.trim() || 'Wanderer',
    description: $('#cc-desc').value.trim() || 'An ordinary human who was reaching for something on the floor when the floor stopped being there.',
    heightCm: +$('#cc-height').value || 172, biology: $('#cc-bio').value, origin: $('#cc-origin').value,
    abilities: $('#cc-abil').value.trim(), ruleset: st.rules, refUrl: st.refUrl,
  });
  const fixPool = () => { while (pool() < 0) { const k = Object.keys(st.special).find((x) => st.special[x] > 5); if (!k) break; st.special[k]--; } };

  $('#cc-step1').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.rules) { st.rules = d.rules; fixPool(); }
    if (d.occ) { st.occ = d.occ; fixPool(); }
    if (d.inc && pool() > 0 && st.special[d.inc] < 10) st.special[d.inc]++;
    if (d.dec && st.special[d.dec] > 1) st.special[d.dec]--;
    if (d.trait) st.traits = st.traits.includes(d.trait) ? st.traits.filter((t) => t !== d.trait) : [...st.traits, d.trait].slice(-2);
    if (b.id === 'cc-example') {
      b.disabled = true; b.textContent = 'Imagining…';
      try {
        const x = await exampleCharacter();
        $('#cc-name').value = x.name || ''; $('#cc-desc').value = x.description || ''; $('#cc-height').value = x.heightCm || 170;
        if (BIOLOGY[x.biology]) $('#cc-bio').value = x.biology; if (ORIGINS[x.origin]) $('#cc-origin').value = x.origin;
        $('#cc-abil').value = x.abilities || '';
      } catch { /* leave fields */ }
      b.disabled = false; b.textContent = 'Generate example character';
    }
    if (b.id === 'cc-go') return interpret(b);
    draw();
  };

  $('#cc-file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    $('#cc-refimg').src = URL.createObjectURL(f); $('#cc-refimg').classList.remove('hidden');
    $('#cc-refstat').textContent = 'Uploading…';
    try { st.refUrl = await websim.upload(f); $('#cc-refstat').textContent = 'The game will study this.'; }
    catch { st.refUrl = null; $('#cc-refstat').textContent = 'Upload failed — description only.'; }
  };

  async function interpret(btn) {
    btn.disabled = true; btn.textContent = 'Reading who you are…';
    const f = form();
    try { st.profile = await interpretCharacter(f); }
    catch (err) { console.error(err); btn.disabled = false; btn.textContent = 'Become this'; alert('Could not read the character just now (AI unavailable). Try again in a moment.'); return; }
    st.form = f;
    btn.disabled = false; btn.textContent = 'Become this';
    showProfile();
    st.avatar = generateAvatar(st.profile).catch(() => ({}));
    st.avatar.then((a) => { if (a?.portrait) $('#cc-portrait')?.setAttribute('src', a.portrait); $('#cc-portrait-wait')?.remove(); });
  }

  function showProfile() {
    const p = st.profile, B = BIOLOGY[p.biology];
    $('#cc-step1').classList.add('hidden'); $('#cc-step2').classList.remove('hidden');
    $('#cc-p-title').textContent = `${st.form.name} — ${p.species}`;
    const mods = Object.entries(p.skillMods).map(([k, v]) => `${SKILLS[k][0]} ${v > 0 ? '+' : ''}${v}`).join(', ');
    $('#cc-profile').innerHTML = `<div class="profile">
      <div class="pf-img"><img id="cc-portrait" alt="" /><span id="cc-portrait-wait" class="dim small">Picturing you…</span></div>
      <div>
        <p>${esc(p.summary)}</p>
        <div class="kv">
          <div><span>Body</span><b>${esc(p.anatomy.archetype)}, ${SIZES[p.size].label.toLowerCase()} (${p.heightCm} cm)</b></div>
          <div><span>Biology</span><b>${B.name}</b></div>
          <div><span>Limbs</span><b>${esc(p.anatomy.limbs || '—')}</b></div>
          <div><span>Grasp</span><b>${esc(p.anatomy.grasp.join(', '))}</b></div>
          <div><span>Moves by</span><b>${esc(p.anatomy.locomotion.join(', '))}</b></div>
          <div><span>Senses</span><b>${esc(p.anatomy.senses.join(', '))}</b></div>
          <div><span>Meters</span><b>${B.hp}, ${B.need}, ${B.mind}</b></div>
          <div><span>Rules</span><b>${RULESETS[p.ruleset].name}</b></div>
        </div>
        <h4>Abilities</h4>${p.abilities.map((a) => `<div class="small"><b>${esc(a.name)}</b> <span class="tag">${ABILITIES[a.tag].name}</span> <span class="dim">— ${ABILITIES[a.tag].mech}</span></div>`).join('') || '<div class="dim small">None.</div>'}
        ${p.naturalWeapon ? `<div class="small">Natural weapon: <b>${esc(p.naturalWeapon.name)}</b></div>` : ''}
        <h4>Limitations</h4>${p.limitations.map((l) => `<div class="small dim">· ${esc(l)}</div>`).join('') || '<div class="dim small">None noted.</div>'}
        ${mods ? `<h4>Body-based skill changes</h4><div class="small">${mods}</div>` : ''}
        <h4>Body regions</h4><div class="small dim">${p.anatomy.regions.map(esc).join(' · ')}</div>
        <p class="dim small">Visual support: in the 3D world your eye height, movement and first-person view follow your body. Anatomy without a custom model is shown with a generated self-view rather than replaced by a human one.</p>
      </div></div>`;
  }

  $('#cc-back').onclick = () => { $('#cc-step2').classList.add('hidden'); $('#cc-step1').classList.remove('hidden'); };
  $('#cc-wake').onclick = async () => {
    const b = $('#cc-wake'); b.disabled = true; b.textContent = 'Waking…';
    const av = await Promise.race([st.avatar, new Promise((r) => setTimeout(() => r(null), 12000))]);
    avatar.dispose();
    const look = { ...st.look, height: Math.min(2.1, Math.max(1.2, (st.profile.heightCm || 172) / 100)) };
    const profile = { ...st.profile, portrait: av?.portrait || await renderPortrait(look).catch(() => null), selfView: av?.selfView || null, look };
    $('#create').classList.add('hidden');
    onDone({ name: st.form.name, occupation: st.occ, special: st.special, traits: st.traits, profile }, st.avatar);
  };

  draw();
  $('#create').classList.remove('hidden');
  $('#cc-name').focus();
}
