// Dynamic NPC voices. Each line is generated once (websim server TTS), decoded, cached in memory, then played through the
// positional engine from the speaker's position — occluded, reverberated and panned like any other sound.
import { engine, log } from './engine.js';

const lines = new Map(); // key -> Promise<AudioBuffer|null>
const hashId = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export const voice = {
  enabled: (() => { try { return localStorage.getItem('aw.voice') !== 'off'; } catch { return true; } })(),
  locate: () => null, // (npcId) -> {x,y,z,room}; set by the game
  samples: {},        // npcId -> voice_sample URL (optional, per-NPC cloned voice)
  async say(npcId, text, opts = {}) {
    const clean = String(text || '').replace(/<[^>]+>/g, '').replace(/\*[^*]*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 220);
    if (!this.enabled || !clean || !window.websim?.textToSpeech) return null;
    await engine.init(); if (!engine.ctx) return null;
    const key = `${npcId}|${clean}`;
    if (!lines.has(key)) {
      lines.set(key, (async () => {
        const r = await websim.textToSpeech({ text: clean, generateFile: true, ...(this.samples[npcId] && { voice_sample: this.samples[npcId] }) });
        if (!r?.url) throw new Error('no audio url');
        const raw = await (await fetch(r.url)).arrayBuffer();
        return engine.ctx.decodeAudioData(raw);
      })().catch((e) => { log.failures.push(`voice ${npcId}: ${e.message}`); lines.delete(key); return null; }));
      if (lines.size > 16) lines.delete(lines.keys().next().value);
    }
    const buf = await lines.get(key); if (!buf) return null;
    this.stop(npcId);
    const where = opts.pos || this.locate(npcId);
    const id = `voice:${key.length}:${hashId(key)}`;
    engine.synthCache.set(id, buf);
    const h = engine.play({ id: Object.assign(id, {}), pos: where ? { x: where.x, y: where.y ?? 1.5, z: where.z } : undefined, room: where?.room, bus: 'voice',
      rate: 0.92 + (hashId(npcId) % 17) / 100, jitter: 0, ref: 2.2, gain: opts.gain ?? 1.1, track: true, keep: true });
    (this.live ||= {})[npcId] = h;
    return h;
  },
  stop(npcId) { this.live?.[npcId]?.stop(0.15); },
};
