// External asset streaming with a persistent browser cache (Cache Storage), so character files never count against the
// project's file budget and are downloaded once per browser. In-flight requests are shared.
const NAME = 'characterworks-v1', pending = new Map();
export const net = { fetched: 0, cached: 0, bytes: 0, failures: [] };

export function fetchBuffer(url) {
  if (pending.has(url)) return pending.get(url);
  const p = (async () => {
    const store = 'caches' in self ? await caches.open(NAME).catch(() => null) : null;
    let res = store && await store.match(url);
    if (res) net.cached++;
    else {
      res = await fetch(url, { mode: 'cors' });
      if (!res.ok) throw new Error(`${res.status} ${url.split('/').pop()}`);
      net.fetched++; store?.put(url, res.clone()).catch(() => {});
    }
    const buf = await res.arrayBuffer(); net.bytes += buf.byteLength; return buf;
  })().catch((e) => { net.failures.push(e.message); throw e; }).finally(() => setTimeout(() => pending.delete(url), 0));
  pending.set(url, p); return p;
}
export const fetchJSON = async (url) => JSON.parse(new TextDecoder().decode(await fetchBuffer(url)));
export async function cacheSize() {
  if (!('caches' in self)) return 0; const c = await caches.open(NAME); let n = 0;
  for (const r of await c.keys()) n += +(await c.match(r))?.headers.get('content-length') || 0; return n;
}
export const clearCache = () => ('caches' in self ? caches.delete(NAME) : Promise.resolve());
