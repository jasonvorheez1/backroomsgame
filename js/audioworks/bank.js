// AudioWorks asset bank: one (or a few) STORE-mode ZIP archives + a small JSON index. Sounds are addressed by ID,
// fetched with HTTP Range requests (one full download as fallback), decoded on demand and held in a byte-budgeted LRU.
// Identical audio shares one archive entry (index `o`/`b` equal) and therefore one cache slot.
export const stats = { indexBytes: 0, rangeFetches: 0, fullFetches: 0, bytesFetched: 0, decodes: 0, decodeMs: 0, hits: 0, misses: 0, evictions: 0, failures: [], rangeSupported: null };

export class Bank {
  constructor(base = 'audio/', budgetBytes = 48 * 1048576) {
    this.base = base; this.budget = budgetBytes; this.index = { banks: [], sounds: {} }; this.cache = new Map(); this.pending = new Map(); this.full = new Map();
    this.ready = null; this.used = 0; this.map = { aliases: {}, objects: {}, ambience: {} }; this._ids = null; this._vcache = new Map();
  }
  load() {
    return this.ready ||= (async () => {
      try {
        const r = await fetch(`${this.base}index.json`); if (!r.ok) throw new Error(`index ${r.status}`);
        const text = await r.text(); stats.indexBytes = text.length; this.index = JSON.parse(text);
        try { const m = await fetch(`${this.base}soundmap.json`); if (m.ok) this.map = await m.json(); } catch (e) { stats.failures.push(`soundmap: ${e.message}`); }
      } catch (e) {
        stats.failures.push(`index.json unavailable (${e.message}); trying ZIP directory of bank0.zip`);
        try { this.index = await this.indexFromZip('bank0.zip'); } catch (z) { stats.failures.push(`ZIP directory failed: ${z.message}`); }
      }
      return this;
    })();
  }
  // Fallback: read ids straight from the ZIP central directory (entries keep the hash name, so ids = hash).
  async indexFromZip(file) {
    const head = await fetch(this.base + file, { headers: { Range: 'bytes=-65536' } }); const buf = new DataView(await head.arrayBuffer());
    let e = buf.byteLength - 22; while (e >= 0 && buf.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('no end-of-central-directory');
    const count = buf.getUint16(e + 10, true), sounds = {}; let p = buf.getUint32(e + 16, true);
    const cdStart = buf.byteLength - 22 - buf.getUint32(e + 12, true); p = cdStart;
    for (let i = 0; i < count; i++) {
      const size = buf.getUint32(p + 24, true), nl = buf.getUint16(p + 28, true), ex = buf.getUint16(p + 30, true), cm = buf.getUint16(p + 32, true), lho = buf.getUint32(p + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buf.buffer, p + 46, nl)); p += 46 + nl + ex + cm;
      sounds[name.replace(/\.[^.]+$/, '')] = { c: name.split('.').pop(), o: lho + 30 + nl, l: size, b: 0, d: 0, ch: 1 };
    }
    return { banks: [{ file }], sounds };
  }
  /** ids matching a soundmap pattern: exact id, group (numbered variants), or glob with *. */
  match(pattern) {
    const ids = this.ids();
    if (pattern.includes('*')) { const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`); return ids.filter((k) => re.test(k)); }
    const n = pattern.length;
    return ids.filter((k) => k === pattern || (k.startsWith(pattern) && k[n] === '.' && !k.slice(n + 1).includes('.')));
  }
  has(id) { return !!this.index.sounds[id]; }
  info(id) { return this.index.sounds[id]; }
  key(id) { const s = this.index.sounds[id]; return s && `${s.b}:${s.o}`; }
  ids() { return this._ids ||= Object.keys(this.index.sounds); }

  async bytes(id) {
    const s = this.index.sounds[id]; if (!s) throw new Error(`unknown sound ${id}`);
    const file = this.base + this.index.banks[s.b].file;
    if (this.full.has(s.b)) return this.full.get(s.b).slice(s.o, s.o + s.l);
    if (stats.rangeSupported !== false) {
      const r = await fetch(file, { headers: { Range: `bytes=${s.o}-${s.o + s.l - 1}` } });
      if (r.status === 206) { stats.rangeSupported = true; stats.rangeFetches++; const b = await r.arrayBuffer(); stats.bytesFetched += b.byteLength; return b; }
      if (r.ok) { stats.rangeSupported = false; stats.fullFetches++; const all = await r.arrayBuffer(); stats.bytesFetched += all.byteLength; this.full.set(s.b, all); return all.slice(s.o, s.o + s.l); }
      throw new Error(`bank fetch ${r.status}`);
    }
    const r = await fetch(file); if (!r.ok) throw new Error(`bank fetch ${r.status}`);
    stats.fullFetches++; const all = await r.arrayBuffer(); stats.bytesFetched += all.byteLength; this.full.set(s.b, all); return all.slice(s.o, s.o + s.l);
  }
  /** Raw byte range of an entry (used by MSE streaming). */
  async range(id, from, to) {
    const s = this.index.sounds[id]; const file = this.base + this.index.banks[s.b].file;
    if (this.full.has(s.b) || stats.rangeSupported === false) return (await this.bytes(id)).slice(from, to);
    const r = await fetch(file, { headers: { Range: `bytes=${s.o + from}-${s.o + Math.min(to, s.l) - 1}` } });
    if (r.status !== 206) return (await this.bytes(id)).slice(from, to);
    stats.rangeFetches++; const b = await r.arrayBuffer(); stats.bytesFetched += b.byteLength; return b;
  }

  /** Decode (or return cached) AudioBuffer. Concurrent callers share one fetch+decode. */
  get(id, ctx) {
    const k = this.key(id); if (!k) return Promise.reject(new Error(`unknown sound ${id}`));
    const hit = this.cache.get(k);
    if (hit) { hit.last = performance.now(); stats.hits++; return Promise.resolve(hit.buf); }
    if (this.pending.has(k)) return this.pending.get(k);
    stats.misses++;
    const p = (async () => {
      const t0 = performance.now(), raw = await this.bytes(id);
      const buf = await ctx.decodeAudioData(raw);
      stats.decodes++; stats.decodeMs += performance.now() - t0;
      this.put(k, buf, id); return buf;
    })().catch((e) => { stats.failures.push(`${id}: ${e.message}`); throw e; }).finally(() => this.pending.delete(k));
    this.pending.set(k, p); return p;
  }
  cached(id) { const h = this.cache.get(this.key(id)); return h?.buf || null; }
  put(k, buf, id, pin = false) {
    const bytes = buf.length * buf.numberOfChannels * 4;
    this.cache.set(k, { buf, bytes, last: performance.now(), pin, id }); this.used += bytes; this.evict();
  }
  evict() {
    if (this.used <= this.budget) return;
    for (const [k, v] of [...this.cache].sort((a, b) => a[1].last - b[1].last)) {
      if (this.used <= this.budget * 0.85) break;
      if (v.pin) continue; this.cache.delete(k); this.used -= v.bytes; stats.evictions++;
    }
  }
}
