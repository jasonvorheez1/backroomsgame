// AvatarWorks: avatar browser (library + live Tower Unite Workshop), previews, equipping, creator uploads.
import { CATALOG, addImport, removeImport, assign, assignments } from './characters/catalog.js';
import { saveBlob } from './characters/store.js';
import { cacheSize, clearCache, net } from './characters/assets.js';
import { mountAvatar } from './people.js';
import { S, save } from './rpg.js';
import { NPCS } from './data/cast.js';
import * as WW from './workshop.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let root, preview = null, tab = 'library', sel = null, ws = { q: '', sort: 'trend', tag: '', page: 1, view: 'all', data: null, loading: false, names: {}, err: '', detail: null };
let timer = 0;

const badge = (e) => ({ cc0: ['CC0', 'ok'], permissive: ['Open license', 'ok'], check: ['Check license', 'warn'] }[e.license?.status] || ['', '']);
const equipped = () => assignments().me || S?.profile?.look?.model || 'makehuman';

function mount() {
  if (root) return;
  root = document.createElement('div'); root.id = 'avatars'; root.className = 'overlay hidden';
  root.innerHTML = `<div class="av-box"><button class="x" data-av="close">✕</button>
    <nav class="av-tabs"><button data-tab="library">Characters</button><button data-tab="workshop">Tower Unite Workshop</button><span class="av-net" id="av-net"></span></nav>
    <div id="av-body"></div></div>`;
  document.body.append(root);
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.classList.contains('hidden')) close(); });
}
export function openAvatars(startTab = 'library') { mount(); root.classList.remove('hidden'); tab = startTab; draw(); if (tab === 'workshop' && !ws.data) loadWorkshop(); }
function close() { preview?.dispose(); preview = null; root.classList.add('hidden'); }

function draw() {
  $('#av-net').textContent = `${net.fetched} downloaded · ${net.cached} from cache`;
  for (const b of root.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
  if (tab === 'library') drawLibrary(); else drawWorkshop();
}

// ── library ──
function drawLibrary() {
  const entries = Object.values(CATALOG); sel = sel && CATALOG[sel] ? sel : equipped();
  const e = CATALOG[sel] || CATALOG.makehuman, [bt, bc] = badge(e), cur = assignments();
  $('#av-body').innerHTML = `<div class="av-split"><div class="av-grid">${entries.map((x) => `<button class="av-card ${x.id === sel ? 'on' : ''}" data-pick="${x.id}"><b>${esc(x.name)}</b><small>${esc(x.style)} · ${esc(x.kind)}${x.workshopId ? ' · Workshop' : ''}</small>${cur.me === x.id ? '<i>wearing</i>' : ''}</button>`).join('')}</div>
    <aside class="av-side"><canvas id="av-prev"></canvas><h3>${esc(e.name)}</h3><p class="dim small">${esc(e.by || '')}</p><span class="av-badge ${bc}">${esc(e.license?.name || bt)}</span>
      ${e.bytes ? `<p class="dim small">${(e.bytes / 1048576).toFixed(1)} MB, streamed on demand and cached in your browser.</p>` : ''}
      <div class="av-actions"><button class="primary" data-av="equip">Wear this</button>
      <select id="av-npc"><option value="">Give to NPC…</option>${Object.entries(NPCS).map(([id, n]) => `<option value="${id}">${esc(n.name)}</option>`).join('')}</select>
      ${e.imported ? '<button data-av="remove">Remove import</button>' : ''}<button data-av="restore">Reset NPCs</button></div>
      <p class="av-msg" id="av-msg"></p>
      <h4>Import your own</h4><p class="dim small">GLB / VRM you own or have permission to use. Stored only in this browser (IndexedDB).</p>
      <input type="file" id="av-file" accept=".glb,.gltf,.vrm" /></aside></div>`;
  preview?.dispose(); preview = mountAvatar($('#av-prev'), { model: sel, ...(sel === 'makehuman' ? S?.profile?.look : {}) });
}
function msg(t, bad) { const m = $('#av-msg'); if (m) { m.textContent = t; m.className = 'av-msg ' + (bad ? 'bad' : ''); } }
async function wear(id) {
  try {
    const { createPerson } = await import('./people.js'); msg('Checking the model…');
    const p = await createPerson({ model: id }); await Promise.all(p.loading || []); p.dispose?.();
    assign('me', id); if (S?.profile) { S.profile.look = { ...(S.profile.look || {}), model: id }; save(); }
    msg(`Now wearing ${CATALOG[id].name}.`); draw();
  } catch (e) { msg(`Cannot equip: ${e.message}`, true); }
}

// ── Workshop ──
async function loadWorkshop() {
  if (ws.loading) return; ws.loading = true; ws.err = ''; drawWorkshop();
  try {
    ws.data = await WW.browse({ q: ws.q, sort: ws.sort, tag: ws.tag, page: ws.page });
    const need = [...new Set(ws.data.items.map((i) => i.creator).filter((c) => c && !ws.names[c]))];
    if (need.length) WW.creators(need).then((c) => { Object.assign(ws.names, c); if (tab === 'workshop') paintCreators(); }).catch(() => {});
  } catch (e) { ws.err = e.message; }
  ws.loading = false; drawWorkshop();
}
const paintCreators = () => { for (const el of root.querySelectorAll('[data-creator]')) { const c = ws.names[el.dataset.creator]; if (c) el.textContent = c.name; } };
function cardHTML(c) {
  const linked = WW.models()[c.id], ready = linked && CATALOG[linked];
  return `<button class="ws-card" data-ws="${c.id}"><img src="${esc(c.thumb)}" alt="" loading="lazy"><b>${esc(c.title)}</b>
    <small>by <span data-creator="${esc(c.creator || '')}">${esc(ws.names[c.creator]?.name || '…')}</span></small>
    <small class="dim">★ ${WW.fmt(c.subs)} subs${WW.isFav(c.id) ? ' · ♥' : ''}</small><span class="av-badge ${ready ? 'ok' : 'off'}">${ready ? 'Ready to equip' : 'Browse only'}</span></button>`;
}
function drawWorkshop() {
  const d = ws.data, list = ws.view === 'fav' ? WW.favorites() : ws.view === 'recent' ? WW.recents() : d?.items || [];
  const tags = [...new Set((d?.items || []).flatMap((i) => i.tags).filter((t) => t !== 'Player Model'))].sort();
  $('#av-body').innerHTML = `<div class="ws-bar"><input id="ws-q" placeholder="Search ${d ? d.total.toLocaleString() : ''} Player Models…" value="${esc(ws.q)}">
    <select id="ws-sort">${[['trend', 'Trending'], ['popular', 'Most subscribed'], ['recent', 'Newest'], ['updated', 'Recently updated']].map(([v, l]) => `<option value="${v}" ${ws.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="ws-tag"><option value="">All categories</option>${[...new Set([ws.tag, 'Anthropomorphic', 'Anime', 'Video Games', 'Human', 'Cartoon', 'Movies/Comics', 'Memes', ...tags].filter(Boolean))].map((t) => `<option ${ws.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
    <span class="ws-views">${[['all', 'Browse'], ['fav', `♥ Favorites (${WW.favorites().length})`], ['recent', `Recent (${WW.recents().length})`]].map(([v, l]) => `<button data-view="${v}" class="${ws.view === v ? 'on' : ''}">${l}</button>`).join('')}</span>
    <form id="ws-url"><input id="ws-urlin" placeholder="Paste a Workshop URL or item id"><button>Import</button></form></div>
    ${ws.err ? `<p class="av-msg bad">${esc(ws.err)}</p>` : ''}
    <div class="av-split"><div><div class="ws-grid ${ws.loading ? 'loading' : ''}">${list.map(cardHTML).join('') || (ws.loading ? '<p class="dim">Loading from Steam…</p>' : '<p class="dim">Nothing here.</p>')}</div>
      ${ws.view === 'all' && d ? `<div class="ws-page"><button data-page="-1" ${ws.page <= 1 ? 'disabled' : ''}>‹ Prev</button><span>Page ${d.page} of ${d.pages.toLocaleString()} · ${d.total.toLocaleString()} models</span><button data-page="1" ${ws.page >= d.pages ? 'disabled' : ''}>Next ›</button></div>` : ''}</div>
      <aside class="av-side" id="ws-detail">${detailHTML()}</aside></div>`;
  paintCreators();
  const q = $('#ws-q'); if (q && document.activeElement !== q && ws.focusQ) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); ws.focusQ = false; }
}
function detailHTML() {
  const c = ws.detail; if (!c) return '<p class="dim">Select a model to see its details. Models marked <b>Browse only</b> are real Workshop items that have not been converted to a format this game can play.</p>';
  const linked = WW.models()[c.id], ready = linked && CATALOG[linked], cr = ws.names[c.creator] || c.creatorInfo;
  return `<img class="ws-big" src="${esc(c.thumb)}" alt=""><h3>${esc(c.title)}</h3>
    <p class="small">by ${cr ? `<a href="${esc(cr.profile)}" target="_blank" rel="noopener">${esc(cr.name)}</a>` : esc(c.creator || 'unknown')}</p>
    <p class="dim small">${c.tags?.map(esc).join(' · ')}</p><p class="dim small">★ ${WW.fmt(c.subs)} subscribers · ♥ ${WW.fmt(c.favs)} · ${WW.fmt(c.views)} views${c.size ? ` · ${(c.size / 1048576).toFixed(1)} MB` : ''}</p>
    ${c.description ? `<p class="small ws-desc">${esc(c.description.slice(0, 420))}</p>` : ''}
    <span class="av-badge ${ready ? 'ok' : 'off'}">${ready ? 'Ready to equip' : 'Browse only — not converted'}</span>
    <div class="av-actions"><button data-av="fav">${WW.isFav(c.id) ? '♥ Unfavorite' : '♡ Favorite'}</button><a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">Open on Steam</a>
      <button class="primary" data-av="wsequip" ${ready ? '' : 'disabled'}>${ready ? 'Wear this' : 'Not ready'}</button></div>
    ${ready ? '' : `<p class="small dim">Tower Unite stores player models in its own .plymodel package; the game's skeleton is the same for every model, but the file has to be converted to GLB before it can be used here. Creators can export a GLB from their own Blender source and attach it below; it stays in your browser.</p>
      <h4>Attach a GLB for this model</h4><input type="file" id="ws-file" accept=".glb,.vrm"><p class="dim small">Only use files you made or have permission to use.</p>`}
    <p class="av-msg" id="av-msg"></p>`;
}
async function openItem(id) {
  try { ws.detail = ws.data?.items.find((i) => i.id === id) || WW.favorites().find((i) => i.id === id) || WW.recents().find((i) => i.id === id) || null; drawDetail();
    const full = await WW.item(id); ws.detail = full; if (full.creatorInfo) ws.names[full.creator] = full.creatorInfo; WW.remember(full); drawDetail();
    if (full.ready?.glb && !WW.models()[id]) { const cid = `ws_${id}`; addImport({ id: cid, name: full.title, kind: 'humanoid', rig: 'tower', style: 'workshop', height: 1.75, url: full.ready.glb, by: full.creatorInfo?.name, workshopId: id, imported: true, license: { name: full.ready.license || 'See Workshop item', status: 'check' } }); WW.link(id, cid); drawDetail(); }
  } catch (e) { ws.err = e.message; drawWorkshop(); }
}
const drawDetail = () => { const el = $('#ws-detail'); if (el) el.innerHTML = detailHTML(); paintCreators(); };

async function attachFile(file) {
  const c = ws.detail; if (!c || !file) return;
  try {
    msg('Reading file…'); const buf = await file.arrayBuffer(), vrm = /\.vrm$/i.test(file.name), cid = `ws_${c.id}`;
    if (new Uint8Array(buf, 0, 4).join() !== '103,108,84,70') throw new Error('Not a binary glTF (GLB/VRM) file.');
    await saveBlob(cid, buf);
    const entry = addImport({ id: cid, name: c.title, kind: vrm ? 'vrm' : 'humanoid', rig: 'tower', style: 'workshop', height: 1.75, blobId: cid, by: ws.names[c.creator]?.name || '', workshopId: c.id, imported: true, license: { name: 'Provided by you — you confirmed permission', status: 'check' } });
    const { createPerson } = await import('./people.js'); const p = await createPerson({ model: entry.id }); await Promise.all(p.loading || []);
    WW.link(c.id, cid); msg(`Imported. Skeleton matched ${p.rigMatch ?? 'n/a'} bones.`); drawWorkshop(); drawDetail();
  } catch (e) { removeImport(`ws_${c.id}`); msg(`Cannot use that file: ${e.message}`, true); }
}

function onClick(e) {
  const t = e.target.closest('button, a'); if (!t) return;
  const d = t.dataset;
  if (d.av === 'close') return close();
  if (d.tab) { tab = d.tab; draw(); if (tab === 'workshop' && !ws.data) loadWorkshop(); return; }
  if (d.pick) { sel = d.pick; return drawLibrary(); }
  if (d.av === 'equip') return wear(sel);
  if (d.av === 'remove') { removeImport(sel); sel = 'makehuman'; return drawLibrary(); }
  if (d.av === 'restore') { for (const id of Object.keys(assignments())) if (id !== 'me') assign(id, null); return msg('NPCs restored to their default looks.'); }
  if (d.view) { ws.view = d.view; return drawWorkshop(); }
  if (d.page) { ws.page = Math.max(1, ws.page + +d.page); ws.data = null; return loadWorkshop(); }
  if (d.ws) return openItem(d.ws);
  if (d.av === 'fav') { WW.toggleFav(ws.detail); drawWorkshop(); return; }
  if (d.av === 'wsequip') { const cid = WW.models()[ws.detail.id]; if (cid) { tab = 'library'; sel = cid; wear(cid); } }
}
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'ws-url') return; e.preventDefault();
  const id = WW.idFrom($('#ws-urlin').value); if (!id) { ws.err = 'That does not look like a Workshop URL or id.'; return drawWorkshop(); }
  ws.err = ''; openItem(id);
});
function onInput(e) {
  const t = e.target;
  if (t.id === 'ws-q') { ws.q = t.value; ws.page = 1; ws.focusQ = true; clearTimeout(timer); timer = setTimeout(() => { ws.data = null; loadWorkshop(); }, 350); }
  if (t.id === 'ws-sort') { ws.sort = t.value; ws.page = 1; ws.data = null; loadWorkshop(); }
  if (t.id === 'ws-tag') { ws.tag = t.value; ws.page = 1; ws.data = null; loadWorkshop(); }
  if (t.id === 'av-npc' && t.value) { assign(t.value, sel); msg(`${NPCS[t.value].name} now looks like ${CATALOG[sel].name}.`); t.value = ''; }
  if (t.id === 'ws-file') attachFile(t.files[0]);
  if (t.id === 'av-file') importLocal(t.files[0]);
}
async function importLocal(file) {
  if (!file) return;
  try {
    const buf = await file.arrayBuffer(); if (new Uint8Array(buf, 0, 4).join() !== '103,108,84,70') throw new Error('Not a binary glTF (GLB/VRM) file.');
    const id = 'my_' + file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24); await saveBlob(id, buf);
    const vrm = /\.vrm$/i.test(file.name), entry = addImport({ id, name: file.name.replace(/\.[^.]+$/, ''), kind: vrm ? 'vrm' : 'humanoid', rig: 'mixamo', style: 'custom', height: 1.7, blobId: id, by: 'You', imported: true, license: { name: 'Provided by you', status: 'check' } });
    const { createPerson } = await import('./people.js'); await createPerson({ model: entry.id }); sel = id; drawLibrary();
  } catch (e) { removeImport('my_' + file.name); msg(`Cannot use that file: ${e.message}`, true); }
}
