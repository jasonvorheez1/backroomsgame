// AudioWorks engine: Web Audio graph, buses, positional voices, loops, streaming music, reverb, variation selection.
import { Bank, stats as bankStats } from './bank.js';
import { synth, canSynth, synthGroupVariants, materialOf } from './synth.js';
import { evaluate, impulse, space, roomAcoustics } from './acoustics.js';

export const log = { missing: new Map(), played: 0, failures: [], dropped: 0 };
const MAX_VOICES = 48;

export const engine = {
  ctx: null, bank: new Bank(), buses: {}, voices: new Set(), last: new Map(), synthCache: new Map(), muted: false,
  async init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return this; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return this;
    const c = this.ctx = new A({ latencyHint: 'interactive' });
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(comp).connect(c.destination);
    for (const [n, g] of Object.entries({ sfx: 1, amb: 0.6, voice: 1, music: 0.5, ui: 0.7 })) { const b = c.createGain(); b.gain.value = g; b.connect(this.master); this.buses[n] = b; }
    // reverb: two convolvers so the impulse can crossfade when the room changes
    this.revIn = c.createGain(); this.revOut = c.createGain(); this.revOut.connect(this.master);
    this.conv = [0, 1].map(() => { const cv = c.createConvolver(), g = c.createGain(); g.gain.value = 0; this.revIn.connect(cv); cv.connect(g).connect(this.revOut); return { cv, g }; });
    this.activeConv = 0; this.setRoom(this.pendingRoom || roomAcoustics({ w: 8, d: 8, h: 2.7 }));
    this.bank.load();
    setInterval(() => this.tick(), 150);
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else c.resume(); });
    if (c.state === 'suspended') c.resume().catch(() => {});
    return this;
  },
  unlockOnGesture() { const go = () => { this.init(); }; ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, go, { once: true, capture: true })); },

  setRoom(acoustic) {
    if (!this.ctx) { this.pendingRoom = acoustic; return; }
    const c = this.ctx, next = 1 - this.activeConv, now = c.currentTime;
    this.conv[next].cv.buffer = impulse(c, acoustic);
    this.conv[next].g.gain.cancelScheduledValues(now); this.conv[next].g.gain.setTargetAtTime(1, now, 0.4);
    this.conv[this.activeConv].g.gain.setTargetAtTime(0, now, 0.4);
    this.activeConv = next; this.room = acoustic;
  },
  listen(x, y, z, yaw) {
    Object.assign(space.listener, { x, y, z, yaw });
    if (!this.ctx) return; const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) { l.positionX.setValueAtTime(x, t); l.positionY.setValueAtTime(y, t); l.positionZ.setValueAtTime(z, t); l.forwardX.setValueAtTime(-Math.sin(yaw), t); l.forwardY.setValueAtTime(0, t); l.forwardZ.setValueAtTime(-Math.cos(yaw), t); l.upX.setValueAtTime(0, t); l.upY.setValueAtTime(1, t); l.upZ.setValueAtTime(0, t); }
    else { l.setPosition(x, y, z); l.setOrientation(-Math.sin(yaw), 0, -Math.cos(yaw), 0, 1, 0); }
  },

  // ---- ID resolution & variation ----
  /** All concrete sound ids a logical name can resolve to (alias -> bank group -> synth). Cached. */
  variants(name) {
    const cache = this.bank._vcache; if (cache.has(name)) return cache.get(name);
    const alias = this.bank.map.aliases?.[name]; let out = [];
    if (alias) out = [...new Set(alias.flatMap((p) => this.bank.match(p)))];
    if (!out.length) out = this.bank.match(name);
    if (!out.length && canSynth(name)) out = Array.from({ length: synthGroupVariants }, (_, i) => `${name}#${i + 1}`);
    if (this.bank.ready && this.bank.index.sounds) cache.set(name, out);
    return out;
  },
  /** Pick a variant that wasn't just played (remembers the last two per group). */
  pick(group) {
    const v = this.variants(group); if (!v.length) return null;
    const hist = this.last.get(group) || []; const pool = v.length > 2 ? v.filter((x) => !hist.includes(x)) : v;
    const choice = pool[Math.floor(Math.random() * pool.length)]; this.last.set(group, [choice, ...hist].slice(0, 2)); return choice;
  },
  exists(id) { return this.variants(id).length > 0; },
  /** keyword search over ids + aliases (debug / tooling): AW.find('door metal open') */
  search(q, n = 30) { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return [...Object.keys(this.bank.map.aliases || {}), ...this.bank.ids()].filter((k) => w.every((x) => k.includes(x))).slice(0, n); },

  async buffer(id, { cold = true } = {}) {
    if (this.synthCache.has(id)) return this.synthCache.get(id);
    if (this.bank.has(id)) { const hit = this.bank.cached(id); if (hit) return hit; if (!cold) { this.bank.get(id, this.ctx).catch(() => {}); return null; } return this.bank.get(id, this.ctx); }
    if (canSynth(id)) {
      let b = this.synthCache.get(id); if (!b) { b = synth(this.ctx, id); this.synthCache.set(id, b); if (this.synthCache.size > 160) this.synthCache.delete(this.synthCache.keys().next().value); }
      return b;
    }
    throw new Error(`missing sound ${id}`);
  },
  async preload(ids) { await this.init(); await this.bank.load(); for (const g of ids) for (const id of this.variants(g).slice(0, 4)) this.buffer(id).catch(() => {}); },

  /**
   * play({ id|group, pos?:{x,y,z}, room?, gain, rate, jitter, pan, bus, loop, ref, dropIfCold, material })
   * Returns a handle { stop(fade), ready } immediately; audio starts when the buffer is ready.
   */
  play(spec) {
    const h = { spec, stopped: false, node: null, stop: (f = 0.1) => this.stopVoice(h, f) };
    h.ready = (async () => {
      if (!this.ctx) await this.init(); if (!this.ctx || this.muted) return h;
      await this.bank.load();
      let id = spec.id; const want = id;
      if (this.bank.map.aliases?.[id] || (!this.bank.has(id) && !canSynth(id) && !this.synthCache.has(id))) id = this.pick(id);
      if (!id) { log.missing.set(want, (log.missing.get(want) || 0) + 1); return h; }
      h.id = id;
      let buf;
      try { buf = await this.buffer(id, { cold: !spec.dropIfCold }); } catch (e) { log.failures.push(`${id}: ${e.message}`); log.missing.set(want, (log.missing.get(want) || 0) + 1); return h; }
      if (!buf) { log.dropped++; return h; }
      if (h.stopped) return h;
      if (this.voices.size >= MAX_VOICES) { const old = [...this.voices].find((v) => !v.spec.loop && !v.spec.keep); if (old) this.stopVoice(old, 0.02); else return h; }
      const c = this.ctx, src = c.createBufferSource(); src.buffer = buf; src.loop = !!spec.loop;
      const meta = this.bank.info(id), jitter = spec.jitter ?? 0.06;
      src.playbackRate.value = (spec.rate ?? 1) * (1 + (Math.random() * 2 - 1) * jitter);
      const filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 20000; filter.Q.value = 0.5;
      const gain = c.createGain(); gain.gain.value = 0;
      const send = c.createGain(); send.gain.value = 0;
      let out = gain, panner = null;
      src.connect(filter).connect(gain);
      if (spec.pos) {
        panner = c.createPanner(); panner.panningModel = 'HRTF'; panner.distanceModel = 'inverse'; panner.refDistance = spec.ref ?? 1.5; panner.rolloffFactor = spec.rolloff ?? 1.4; panner.maxDistance = 80;
        gain.connect(panner); out = panner;
      } else if (spec.pan) { const sp = c.createStereoPanner(); sp.pan.value = spec.pan; gain.connect(sp); out = sp; }
      out.connect(this.buses[spec.bus || 'sfx']);
      gain.connect(send); send.connect(this.revIn);
      Object.assign(h, { src, filter, gain, send, panner, base: (spec.gain ?? 1) * (meta?.g ?? 1) * (1 + (Math.random() * 2 - 1) * 0.1) });
      this.shape(h, true);
      const t = c.currentTime;
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(h.target, t + (spec.fadeIn ?? 0.01));
      src.start(t + (h.delay || 0)); log.played++;
      this.voices.add(h);
      src.onended = () => this.cleanup(h);
      return h;
    })().catch((e) => { log.failures.push(`${spec.id}: ${e.message}`); return h; });
    return h;
  },
  /** (re)compute occlusion / propagation / panner for a voice */
  shape(h, first = false) {
    const s = h.spec, c = this.ctx, t = c.currentTime; let g = h.base, cutoff = 20000, wet = this.room ? this.room.wet : 0.2, pos = s.pos;
    if (s.pos) {
      const r = evaluate(s.pos, s.room);
      if (!r) { g = 0; } else { g *= r.gain; cutoff = r.cutoff; wet = Math.min(0.7, wet * (1 + r.hops) * 0.7 + r.wet * 0.3); pos = r.pos; h.delay = first ? r.delay * 0.3 : 0; }
      const p = h.panner;
      if (p.positionX) { p.positionX.setTargetAtTime(pos.x, t, 0.05); p.positionY.setTargetAtTime(pos.y ?? 1, t, 0.05); p.positionZ.setTargetAtTime(pos.z, t, 0.05); } else p.setPosition(pos.x, pos.y ?? 1, pos.z);
    } else wet *= 0.6;
    h.target = g * (this.duck ?? 1);
    h.filter.frequency.setTargetAtTime(cutoff, t, first ? 0.001 : 0.08);
    h.send.gain.setTargetAtTime(wet * (s.wetScale ?? 1) * (h.spec.bus === 'ui' ? 0 : 1), t, 0.05);
    if (!first) h.gain.gain.setTargetAtTime(h.target, t, 0.08);
  },
  stopVoice(h, fade = 0.1) {
    h.stopped = true; if (!h.src) return;
    try { const t = this.ctx.currentTime; h.gain.gain.cancelScheduledValues(t); h.gain.gain.setValueAtTime(h.gain.gain.value, t); h.gain.gain.linearRampToValueAtTime(0, t + fade); h.src.stop(t + fade + 0.02); } catch { /* already stopped */ }
  },
  cleanup(h) { this.voices.delete(h); try { h.src.disconnect(); h.filter.disconnect(); h.gain.disconnect(); h.send.disconnect(); h.panner?.disconnect(); } catch { /* ok */ } },
  tick() { for (const h of this.voices) if (h.spec.pos && h.src && (h.spec.loop || h.spec.track || (h.src.buffer?.duration ?? 0) > 1.2)) this.shape(h); },

  // ---- music: HTTP-range streamed through MediaSource where supported; whole-file decode otherwise ----
  async music(id, { fade = 1.5, gain = 1, loop = true } = {}) {
    await this.init(); await this.bank.load(); if (!this.ctx) return null;
    this.stopMusic(fade);
    if (!this.bank.has(id)) { log.missing.set(id, (log.missing.get(id) || 0) + 1); return null; }
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.buses.music); g.gain.linearRampToValueAtTime(gain, c.currentTime + fade);
    const cur = this.current = { id, gain: g, stop: () => {} };
    const canMSE = window.MediaSource && MediaSource.isTypeSupported('audio/mpeg') && this.bank.info(id).c === 'mp3' && this.bank.info(id).stream;
    if (canMSE) {
      const audio = new Audio(); audio.loop = loop; audio.crossOrigin = 'anonymous';
      const ms = new MediaSource(); audio.src = URL.createObjectURL(ms);
      ms.addEventListener('sourceopen', async () => {
        try {
          const sb = ms.addSourceBuffer('audio/mpeg'), total = this.bank.info(id).l, CH = 192 * 1024;
          for (let o = 0; o < total && this.current === cur; o += CH) {
            while (audio.buffered.length && audio.buffered.end(audio.buffered.length - 1) - audio.currentTime > 40) await new Promise((r) => setTimeout(r, 1000));
            const part = await this.bank.range(id, o, o + CH); sb.appendBuffer(part); await new Promise((r) => sb.addEventListener('updateend', r, { once: true }));
          }
          if (ms.readyState === 'open') ms.endOfStream();
        } catch (e) { log.failures.push(`music ${id}: ${e.message}`); }
      }, { once: true });
      c.createMediaElementSource(audio).connect(g); audio.play().catch((e) => log.failures.push(`music play: ${e.message}`));
      cur.mode = 'mse'; cur.stop = () => { audio.pause(); URL.revokeObjectURL(audio.src); audio.removeAttribute('src'); };
    } else {
      const buf = await this.bank.get(id, c), src = c.createBufferSource(); src.buffer = buf; src.loop = loop; src.connect(g); src.start();
      cur.mode = 'buffer'; cur.stop = () => { try { src.stop(); } catch { /* ok */ } };
    }
    return cur;
  },
  stopMusic(fade = 1) {
    const cur = this.current; if (!cur) return; this.current = null;
    const t = this.ctx.currentTime; cur.gain.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => { cur.stop(); cur.gain.disconnect(); }, fade * 1000 + 200);
  },
  setDuck(v) { this.duck = v; },
  stats() { return { ctxState: this.ctx?.state, sampleRate: this.ctx?.sampleRate, voices: this.voices.size, bank: bankStats, cacheMB: +(this.bank.used / 1048576).toFixed(2), cacheEntries: this.bank.cache.size, synthBuffers: this.synthCache.size, played: log.played, dropped: log.dropped, missing: [...log.missing], failures: [...bankStats.failures, ...log.failures].slice(-12), rt60: this.room?.rt60 }; },
};
export { materialOf };
