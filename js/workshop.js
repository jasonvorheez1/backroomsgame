// WorkshopWorks client: live Tower Unite Workshop browsing + local state (favorites, recents, imported models).
// Everything shown comes from Steam through /api/workshop/*; there are no placeholder entries.
const get = async (path, params = {}) => {
  const u = new URL(path, location.origin); for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) u.searchParams.set(k, v);
  const r = await fetch(u); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Workshop request failed (${r.status})`); return j;
};
export const browse = (p) => get('/api/workshop/browse', p);
export const item = (id) => get('/api/workshop/item', { id });
export const creators = (ids) => get('/api/workshop/creators', { ids: ids.join(',') });
export const idFrom = (text) => String(text).match(/(?:id=|^)(\d{6,})/)?.[1] || String(text).match(/\d{6,}/)?.[0] || null;

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || d); } catch { return JSON.parse(d); } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
export const favorites = () => load('ww.favs', '[]');
export const recents = () => load('ww.recent', '[]');
export const models = () => load('ww.models', '{}'); // workshop id -> catalog id of an imported/converted GLB
const slim = (c) => ({ id: c.id, title: c.title, thumb: c.thumb, creator: c.creator, tags: c.tags, subs: c.subs, url: c.url });
export const isFav = (id) => favorites().some((f) => f.id === id);
export function toggleFav(c) { const f = favorites(); const i = f.findIndex((x) => x.id === c.id); if (i >= 0) f.splice(i, 1); else f.unshift(slim(c)); save('ww.favs', f); return i < 0; }
export function remember(c) { save('ww.recent', [slim(c), ...recents().filter((x) => x.id !== c.id)].slice(0, 24)); }
export function link(workshopId, catalogId) { const m = models(); m[workshopId] = catalogId; save('ww.models', m); }
export const fmt = (n) => (n == null ? '–' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n));
