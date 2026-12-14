// Shared persistent world: presence, local chat, world-state flags, and wall notes.

export const schema = `
  CREATE TABLE IF NOT EXISTS world_flags (key TEXT PRIMARY KEY, value TEXT, updated_at INTEGER);
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY, user_id TEXT NOT NULL, username TEXT, author TEXT,
    loc TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS notes_created ON notes (created_at);
  CREATE TABLE IF NOT EXISTS ws_creators (id TEXT PRIMARY KEY, name TEXT, avatar TEXT, fetched_at INTEGER);
  CREATE TABLE IF NOT EXISTS ws_models (id TEXT PRIMARY KEY, glb_url TEXT, license_note TEXT, status TEXT, created_at INTEGER);
`;

const SHARED_KEYS = new Set(['generator', 'maint_barricaded']);
const LOCS = /^l[0-9]+_[a-z]+$/;
// Wanderer release 1. No playable room is an approved Level 0 exception.
const isolated = (loc) => loc.startsWith('l0_');
const level = (loc) => loc.split('_')[0];

const players = new Map(); // conn.id -> {id, name, user, loc}
const conns = new Map();
let flags = null; // key -> value
let notes = null; // array
const events = [];

async function ensureLoaded(env) {
  if (flags) return;
  const f = await env.DB.prepare('SELECT key, value FROM world_flags').all();
  flags = {};
  for (const r of f.results) { try { flags[r.key] = JSON.parse(r.value); } catch {} }
  const n = await env.DB.prepare('SELECT id, username, author, loc, text, created_at FROM notes ORDER BY created_at DESC LIMIT 200').all();
  notes = n.results.reverse();
}

const list = () => [...players.values()];
const visible = () => list().filter((p) => !isolated(p.loc));
const sendPresence = () => {
  const players = visible();
  for (const p of list()) conns.get(p.id)?.send({ type: 'players', players: isolated(p.loc) ? [] : players });
};
function pushEvent(text) {
  const e = { text, t: Date.now() };
  events.push(e); if (events.length > 25) events.shift();
  for (const p of visible()) conns.get(p.id)?.send({ type: 'event', event: e });
}

export const room = {
  async onConnect(conn, room, env) {
    await ensureLoaded(env);
    conns.set(conn.id, conn);
    conn.send({ type: 'welcome', id: conn.id, flags, notes: notes.filter((n) => !isolated(n.loc)), players: [], events, canWrite: conn.identity === 'user' });
  },
  async onMessage(conn, message, room, env) {
    let m; try { m = JSON.parse(message); } catch { return; }
    const me = players.get(conn.id);
    if (m.type === 'hello' || m.type === 'loc') {
      const loc = String(m.loc || ''); if (!LOCS.test(loc)) return;
      const name = room.censor(String(m.name ?? me?.name ?? 'Wanderer')).slice(0, 24) || 'Wanderer';
      const species = room.censor(String(m.species ?? me?.species ?? '')).slice(0, 30);
      const mode = m.mode === 'sandbox' ? 'sandbox' : (m.mode ?? me?.mode) === 'sandbox' ? 'sandbox' : 'shared';
      players.set(conn.id, { id: conn.id, name, species, mode, user: conn.username || null, loc });
      sendPresence();
      return;
    }
    if (!me) return;
    if (isolated(me.loc)) return;
    if (m.type === 'say') {
      const text = room.censor(String(m.text ?? '')).slice(0, 240).trim();
      if (!text) return;
      const msg = { type: 'say', from: me.name, user: me.user, text, loc: me.loc, mode: m.mode === 'shout' ? 'shout' : 'say' };
      if (m.mode === 'whisper') {
        const target = visible().find((p) => p.id !== me.id && p.loc === me.loc && p.name.toLowerCase() === String(m.to || '').toLowerCase());
        if (!target) return conn.send({ type: 'sys', text: `Nobody called "${m.to}" is close enough to whisper to.` });
        const w = { ...msg, mode: 'whisper', to: target.name };
        conns.get(target.id)?.send(w); conn.send(w);
        return;
      }
      for (const p of visible()) {
        if (msg.mode === 'shout' ? level(p.loc) === level(me.loc) : p.loc === me.loc) conns.get(p.id)?.send(msg);
      }
    } else if (m.type === 'flag') {
      if (me.mode === 'sandbox' || !SHARED_KEYS.has(m.key)) return;
      if (m.key === 'generator' && me.loc !== 'l1_generator' || m.key === 'maint_barricaded' && me.loc !== 'l1_maint') return;
      const value = m.key === 'generator' ? (m.value ? Date.now() : 0) : !!m.value;
      flags[m.key] = value;
      await env.DB.prepare('INSERT INTO world_flags (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
        .bind(m.key, JSON.stringify(value), Date.now()).run();
      room.broadcast({ type: 'flag', key: m.key, value });
      const what = { generator: 'got the Threshold Outpost generator running', maint_barricaded: 'barricaded the maintenance door on Level 1' }[m.key];
      if (m.value && what) pushEvent(`${me.name} ${what}.`);
    } else if (m.type === 'event') {
      if (me.mode === 'sandbox') return;
      const allowed = { skinstealer: 'killed the Skin-Stealer in the maintenance corridor', smiler: 'survived a Smiler in the utility halls', level1: 'made it through to Level 1', hound: 'survived a Hound' };
      const sites = { skinstealer: ['l1_maint'], smiler: ['l2_utility'], level1: ['l1_arrival'], hound: ['l1_arrival', 'l1_crates'] };
      if (Object.hasOwn(allowed, m.key) && sites[m.key].includes(me.loc)) pushEvent(`${me.name} ${allowed[m.key]}.`);
    } else if (m.type === 'note') {
      if (me.mode === 'sandbox') return;
      if (conn.identity !== 'user') return conn.send({ type: 'sys', text: 'Sign in to leave messages on the walls.' });
      const text = room.censor(String(m.text ?? '')).slice(0, 140).trim();
      if (!text || !LOCS.test(me.loc)) return;
      const created_at = Date.now();
      const r = await env.DB.prepare('INSERT INTO notes (user_id, username, author, loc, text, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(conn.userId, conn.username, me.name, me.loc, text, created_at).run();
      const note = { id: r.meta.last_row_id, username: conn.username, author: me.name, loc: me.loc, text, created_at };
      notes.push(note); if (notes.length > 200) notes.shift();
      room.broadcast({ type: 'note', note });
    }
  },
  async onClose(conn, room) {
    conns.delete(conn.id);
    if (players.delete(conn.id)) sendPresence();
  },
};

// ───────── WorkshopWorks: live Tower Unite Workshop (Steam app 394690) through public, key-less endpoints ─────────
// Browse pages (HTML) give ids + thumbnails; ISteamRemoteStorage/GetPublishedFileDetails (no key) gives creator, tags, stats, size.
// IPublishedFileService/QueryFiles needs a Steam Web API key, and this backend has no secret store, so no key is used here.
const TU = 394690, UA = { 'user-agent': 'Mozilla/5.0 (compatible; WorkshopWorks)', 'accept-language': 'en' };
const SORTS = { trend: 'trend', recent: 'mostrecent', updated: 'lastupdated', popular: 'totaluniquesubscribers' };
const json = (o, status = 200, ttl = 60) => Response.json(o, { status, headers: { 'cache-control': `public, max-age=${ttl}` } });
const decode = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const bb = (t) => decode(String(t || '').replace(/\[(\/?)(h\d|b|i|u|strike|spoiler|noparse|code|quote|list|\*|olist|hr|table|tr|td|th)\]/gi, ' ').replace(/\[url=[^\]]*\]|\[\/url\]|\[img\][^\[]*\[\/img\]|\[previewyoutube[^\]]*\]\[\/previewyoutube\]/gi, ' ')).replace(/\s+/g, ' ').trim();

async function details(ids) {
  if (!ids.length) return {};
  const body = new URLSearchParams({ itemcount: String(ids.length) }); ids.forEach((id, i) => body.set(`publishedfileids[${i}]`, id));
  const r = await fetch('https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/', { method: 'POST', body });
  if (!r.ok) throw new Error(`Steam details ${r.status}`);
  const out = {};
  for (const d of (await r.json()).response?.publishedfiledetails || []) if (d.result === 1 && String(d.consumer_app_id) === String(TU)) out[d.publishedfileid] = d;
  return out;
}
const card = (id, d, thumb, title) => ({
  id, title: d?.title || title || `Item ${id}`, thumb: d?.preview_url ? d.preview_url + '?imw=322&imh=322&impolicy=Letterbox' : thumb, creator: d?.creator || null,
  tags: (d?.tags || []).map((t) => t.tag), subs: d?.lifetime_subscriptions ?? d?.subscriptions ?? null, favs: d?.lifetime_favorited ?? d?.favorited ?? null, views: d?.views ?? null,
  size: d?.file_size ? +d.file_size : null, updated: d?.time_updated || null, created: d?.time_created || null, url: `https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`,
  manifest: d?.hcontent_file || null, banned: !!d?.banned,
});

async function browse(url) {
  const q = url.searchParams, page = Math.max(1, +q.get('page') || 1), sort = SORTS[q.get('sort')] || 'trend';
  const u = new URL('https://steamcommunity.com/workshop/browse/');
  u.searchParams.set('appid', TU); u.searchParams.set('section', 'readytouseitems'); u.searchParams.set('browsesort', sort); u.searchParams.set('p', String(page)); u.searchParams.set('searchtext', (q.get('q') || '').slice(0, 80));
  u.searchParams.append('requiredtags[]', 'Player Model'); if (q.get('tag')) u.searchParams.append('requiredtags[]', q.get('tag').slice(0, 40));
  if (sort === 'trend') u.searchParams.set('days', q.get('days') || '-1');
  const r = await fetch(u, { headers: UA });
  if (!r.ok) throw new Error(`Steam Workshop returned ${r.status}`);
  const html = await r.text();
  const rows = [...html.matchAll(/<a href="https:\/\/steamcommunity\.com\/sharedfiles\/filedetails\/\?id=(\d+)"[^>]*><img src="([^"]+)" alt="([^"]*)"/g)].map((m) => ({ id: m[1], thumb: decode(m[2]), title: decode(m[3]) }));
  const seen = new Set(), list = rows.filter((x) => !seen.has(x.id) && seen.add(x.id));
  const total = +((/([\d,]+) entries matching/.exec(html) || [])[1] || '0').replace(/,/g, '');
  const det = await details(list.map((x) => x.id));
  return { page, perPage: 30, total, pages: Math.max(1, Math.ceil(total / 30)), sort: q.get('sort') || 'trend', items: list.map((x) => card(x.id, det[x.id], x.thumb, x.title)) };
}

async function creators(ids, env) {
  const out = {}, want = ids.filter((i) => /^\d{17}$/.test(i)).slice(0, 30);
  await Promise.all(want.map(async (id) => {
    const row = await env.DB.prepare('SELECT name, avatar, fetched_at FROM ws_creators WHERE id = ?').bind(id).first().catch(() => null);
    if (row && Date.now() - row.fetched_at < 7 * 86400e3) { out[id] = { id, name: row.name, avatar: row.avatar, profile: `https://steamcommunity.com/profiles/${id}` }; return; }
    try {
      const x = await (await fetch(`https://steamcommunity.com/profiles/${id}/?xml=1`, { headers: UA })).text();
      const name = decode((/<steamID><!\[CDATA\[(.*?)\]\]><\/steamID>/.exec(x) || [])[1] || id), avatar = (/<avatarMedium><!\[CDATA\[(.*?)\]\]>/.exec(x) || [])[1] || null;
      out[id] = { id, name, avatar, profile: `https://steamcommunity.com/profiles/${id}` };
      await env.DB.prepare('INSERT INTO ws_creators (id, name, avatar, fetched_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, avatar = excluded.avatar, fetched_at = excluded.fetched_at').bind(id, name, avatar, Date.now()).run();
    } catch { out[id] = { id, name: id, avatar: null, profile: `https://steamcommunity.com/profiles/${id}` }; }
  }));
  return out;
}

async function workshop(url, env) {
  const path = url.pathname.replace('/api/workshop/', '');
  try {
    if (path === 'browse') return json(await browse(url), 200, 120);
    if (path === 'creators') return json(await creators((url.searchParams.get('ids') || '').split(','), env), 200, 3600);
    if (path === 'item') {
      const id = (url.searchParams.get('id') || '').match(/\d{5,}/)?.[0]; if (!id) return json({ error: 'Not a Workshop item id or URL.' }, 400, 0);
      const r = await fetch('https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/', { method: 'POST', body: new URLSearchParams({ itemcount: '1', 'publishedfileids[0]': id }) });
      const d = (await r.json()).response?.publishedfiledetails?.[0];
      if (!d || d.result !== 1) return json({ error: 'Steam has no public item with that id (removed, private or not yet visible).' }, 404, 0);
      if (String(d.consumer_app_id) !== String(TU)) return json({ error: `That item belongs to Steam app ${d.consumer_app_id}, not Tower Unite (${TU}).` }, 422, 0);
      const c = (await creators([d.creator], env))[d.creator];
      const model = (d.tags || []).some((t) => t.tag === 'Player Model');
      return json({ ...card(id, d), description: bb(d.description).slice(0, 1200), creatorInfo: c, isPlayerModel: model, ready: await readyFor(env, id) }, 200, 300);
    }
    if (path === 'ready') return json({ ready: await readyFor(env, url.searchParams.get('id') || '') }, 200, 30);
  } catch (e) { return json({ error: String(e.message || e) }, 502, 0); }
  return json({ error: 'Unknown workshop route' }, 404, 0);
}
// "Ready to equip" means a converted GLB exists for the item. Nothing is ever fabricated: no row, no GLB, not ready.
async function readyFor(env, id) {
  try { const r = await env.DB.prepare('SELECT glb_url, license_note, status FROM ws_models WHERE id = ?').bind(String(id)).first(); return r && r.status === 'ready' ? { glb: r.glb_url, license: r.license_note } : null; } catch { return null; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/workshop/')) return workshop(url, env);
    return new Response('Not found', { status: 404 });
  },
};
