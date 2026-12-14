// AudioWorks — facade. Game systems call AW.event()/AW.step()/AW.enterLevel(); everything else is internal.
import { engine, log } from './engine.js';
import { space, roomAcoustics, evaluate } from './acoustics.js';
import { voice } from './voice.js';
import { FLOOR_SOUND, OBJECT_SOUND, AMBIENCE, EMITTERS, bodyAudio } from './catalog.js';
import { materialOf, materialNames, recipeIds } from './synth.js';
import { MATERIAL_ABSORB } from './surfaces.js';

const params = new URLSearchParams(location.search);
let ambient = { layers: [], timers: [] }, emitters = [], stride = 0, foot = 1, levelKey = '', game = null;

export const AW = {
  engine, voice, space, evaluate, log, materialNames, recipeIds,
  start() { engine.unlockOnGesture(); engine.bank.load(); if (params.get('aw') === 'stats') this.overlay(); return this; },

  /** Called after a level is generated. game = { G, loc, locations, preset, isOpen(dir), body } */
  async enterLevel(g) {
    game = g; const { G, loc } = g, L = G.layout;
    space.room = g.roomId; space.colliders = G.colliders; space.slabs = G.architecture?.slabs || [];
    space.portals = G.exits.map((e) => ({ dir: e.dir, x: e.x, z: e.z, open: e.open }));
    space.neighbors = (room) => (g.locations[room]?.exits || []).map((e) => ({ to: e.to, dir: e.dir, open: room === g.roomId ? G.exits.find((x) => x.dir === e.dir)?.open : true }));
    const st = G.render || {}, abs = G.architecture ? 14 : 0;
    const acoustic = roomAcoustics({ w: L.w, d: L.d, h: G.H }, { floor: MATERIAL_ABSORB[st.floor] || st.floor, wall: MATERIAL_ABSORB[st.wall] || st.wall, ceil: MATERIAL_ABSORB[st.ceil] || st.ceil }, abs);
    engine.setRoom(acoustic); this.acoustic = acoustic;
    const key = `${g.roomId}|${g.presetName}|${g.blackout}`;
    if (key !== levelKey) { levelKey = key; this.setAmbience(g.presetName, g.blackout); }
    engine.preload([`footstep.${FLOOR_SOUND[st.floor] || 'concrete'}`, 'footstep.steel', 'impact.steel', 'impact.wood', 'impact.plastic', 'impact.glass', 'foley.grab']);
  },
  async setAmbience(preset, blackout) {
    await engine.bank.load();
    for (const l of ambient.layers) l.h.ready.then((h) => h.stop(1.2)); ambient.timers.forEach(clearTimeout);
    const amap = engine.bank.map.ambience || {}, def = amap[preset] || AMBIENCE[preset] || amap.default || AMBIENCE.default; ambient = { layers: [], timers: [] };
    for (const l of def.layers) {
      if (blackout && /(hum\.fluorescent|amb\.fluorescent)/.test(l.id)) continue; // dead tubes do not hum
      ambient.layers.push({ h: engine.play({ id: l.id, loop: true, bus: 'amb', gain: l.gain, fadeIn: 2, jitter: 0, keep: true }) });
    }
    for (const r of def.randoms) {
      const go = () => {
        if (!game) return; const L = game.G.layout, y = game.G.H * 0.3;
        const pos = r.far ? { x: (Math.random() - 0.5) * L.w * 3, y, z: (Math.random() - 0.5) * L.d * 3 } : { x: (Math.random() - 0.5) * L.w, y: 0.05, z: (Math.random() - 0.5) * L.d };
        engine.play({ id: r.id, pos, gain: r.gain, ref: r.far ? 6 : 1.5, wetScale: r.far ? 2 : 1 });
        ambient.timers.push(setTimeout(go, (r.every[0] + Math.random() * (r.every[1] - r.every[0])) * 1000));
      };
      ambient.timers.push(setTimeout(go, 3000 + Math.random() * 6000));
    }
  },
  /** (re)register world emitters from the dynamic object list: [{ kind, x, y, z, state }] */
  syncEmitters(list) {
    for (const e of emitters) e.h.ready.then((h) => h.stop(0.4)); emitters = [];
    for (const o of list) {
      const def = EMITTERS[o.kind]; if (!def || !def.when(o.state)) continue;
      emitters.push({ h: engine.play({ id: def.id, loop: true, pos: { x: o.x, y: (o.y || 0) + 1, z: o.z }, gain: def.gain, ref: def.ref, jitter: 0, bus: 'sfx', keep: true }) });
    }
  },
  setLift(on, pos) { // moving lift motor loop
    if (on && !this.lift) this.lift = engine.play({ id: 'machine.lift', loop: true, pos, gain: 0.7, ref: 3, keep: true });
    else if (on) this.lift.spec.pos = pos;
    else if (this.lift) { const l = this.lift; this.lift = null; l.ready.then((h) => h.stop(0.5)); }
  },

  /** Floor material under the player. */
  floorUnder(P) {
    const G = game?.G; if (!G) return 'concrete';
    if (game.flooded?.() > P.y) return 'water';
    if (G.architecture) {
      const s = game.surfaceUnder?.(P.x, P.z, P.y + 0.15);
      if (s) return FLOOR_SOUND[materialOf(s.material || s.run?.material || s.kind)] || FLOOR_SOUND[s.kind] || 'steel';
    }
    return FLOOR_SOUND[G.render?.floor] || 'concrete';
  },
  /** Called every frame with the player; emits footsteps by distance walked on the current surface. */
  step(dt, P, moved, { flying = false, crouch = false, body, speed = 1 } = {}) {
    engine.listen(P.x, P.eye ?? 1.6, P.z, P.yaw);
    if (!moved || flying) { stride = Math.min(stride, 0.5); return; }
    const b = body || bodyAudio({ eye: 1.6 }); stride += moved;
    if (stride < b.stride * (crouch ? 0.7 : 1)) return;
    stride = 0; foot = -foot;
    const mat = this.floorUnder(P), loud = (crouch ? 0.35 : 0.8) * Math.min(1.3, speed) * b.weight;
    engine.play({ id: `footstep.${mat}`, gain: loud, rate: b.rate, pan: foot * 0.18, dropIfCold: true, bus: 'sfx', ref: 1 });
    if (engine.exists('foley.step.cloth')) engine.play({ id: crouch ? 'foley.step.sneak' : body?.armored ? 'foley.step.armor' : 'foley.step.cloth', gain: loud * 0.32, rate: b.rate, pan: foot * 0.12, dropIfCold: true, jitter: 0.04 });
  },
  /** Generic named events from gameplay. */
  event(name, o = {}) {
    const mat = o.material || OBJECT_SOUND[o.kind] || 'plastic', pos = o.pos, heavy = (o.kg || 3) >= 6;
    const best = (...ids) => ids.find((i) => engine.exists(i)) || ids[ids.length - 1]; // first logical name the bank/synth can satisfy
    const impact = () => best(`impact.obj.${o.kind}`, `impact.${mat}.${heavy ? 'heavy' : 'light'}`, `impact.${mat}`);
    const door = () => { const d = engine.bank.map.objects?.[o.kind]?.door || 'door.generic'; return best(`${d}.${o.open === false ? 'close' : 'open'}`, `door.generic.${o.open === false ? 'close' : 'open'}`, 'door.creak'); };
    const E = {
      land: () => engine.play({ id: best(`impact.${o.material || 'concrete'}.heavy`, `impact.${o.material || 'concrete'}`), gain: Math.min(1, (o.speed || 5) / 9) * 0.8, pan: 0 }),
      drop: () => engine.play({ id: impact(), pos, gain: 0.5 + Math.min(0.4, (o.kg || 3) / 40), delay: o.delay }),
      throw: () => engine.play({ id: best('combat.swing', 'foley.whoosh'), gain: 0.5, pan: 0 }),
      grab: () => { engine.play({ id: 'foley.grab', gain: 0.4, pan: 0 }); return engine.play({ id: best(o.kind === 'pipe' ? 'ui.item.melee.up' : 'ui.item.up'), bus: 'ui', gain: 0.35, pan: 0, jitter: 0 }); },
      scrape: () => engine.play({ id: best(`scrape.${mat}`), pos, gain: 0.5 }),
      door: () => engine.play({ id: door(), pos, gain: 0.8, ref: 2.5 }),
      container: () => engine.play({ id: best(`container.${o.open === false ? 'close' : 'open'}`, 'foley.grab'), pos, gain: 0.7 }),
      flicker: () => engine.play({ id: Math.random() < 0.3 ? 'light.zap' : 'light.buzz', pos, gain: 0.45, ref: 2 }),
      hit: () => { engine.play({ id: o.ranged ? best('combat.hit.ranged') : best(o.kind === 'pipe' ? 'melee.bat.metal' : 'combat.hit.flesh'), gain: 0.8, pan: 0 }); if (!o.ranged) engine.play({ id: impact(), gain: 0.6, pan: 0 }); },
      miss: () => engine.play({ id: best('melee.swipe', 'combat.swing', 'foley.whoosh'), gain: 0.5, pan: 0 }),
      cripple: () => engine.play({ id: best('combat.cripple', 'impact.body.heavy'), gain: 0.8, pan: 0 }),
      creature: () => engine.play({ id: best(`creature.${o.entity}`, 'creature.growl'), pos, gain: 0.8, ref: 3 }),
      noclip: () => engine.play({ id: best('level.noclip', 'light.zap'), gain: 0.8, pan: 0 }),
      blackout: () => { engine.play({ id: 'light.zap', gain: 0.9 }); engine.play({ id: best('env.breaker'), gain: 0.7 }); if (game) this.setAmbience(game.presetName, true); },
      ui: () => engine.play({ id: best(`ui.${o.name || 'ok'}`, 'ui.blip'), bus: 'ui', gain: o.gain ?? 0.5, jitter: 0, pan: 0 }),
      /** sound heard from another floor / room (propagated through floors and portals) */
      heard: () => engine.play({ id: o.id || 'impact.steel', pos, room: o.room, gain: o.gain ?? 0.8, ref: 2 }),
    };
    return (E[name] || (() => null))();
  },
  /** Fallback-free generic player for any ID/group in the bank. */
  play: (spec) => engine.play(spec),
  music: (id, o) => engine.music(id, o),
  stopMusic: (f) => engine.stopMusic(f),

  find: (q, n) => engine.search(q, n),
  report() { return { ...engine.stats(), ambient: ambient.layers.length, emitters: emitters.length }; },
  /** Plays one sample of every category so a person can verify the system; returns what was played. */
  test() { const ids = ['footstep.carpet', 'footstep.steel', 'impact.glass', 'impact.steel', 'impact.wood', 'door.wood.open', 'door.metal.close', 'door.vault.open', 'env.drip', 'light.zap', 'combat.swing', 'combat.hit.flesh', 'ui.levelup', 'ui.ok', 'vertical.catwalk.steps']; ids.forEach((id, i) => setTimeout(() => engine.play({ id, gain: 0.8 }), i * 700)); return ids; },
  overlay() {
    const el = document.createElement('pre'); el.style.cssText = 'position:fixed;right:6px;bottom:6px;z-index:99;margin:0;padding:4px 6px;font:11px monospace;color:#fc9;background:#000a;pointer-events:none;max-width:420px;white-space:pre-wrap';
    document.body.append(el); setInterval(() => { const r = this.report(); el.textContent = `audio ${r.ctxState} voices ${r.voices}\ncache ${r.cacheMB}MB/${r.cacheEntries} synth ${r.synthBuffers}\nrange ${r.bank.rangeFetches} full ${r.bank.fullFetches} KB ${(r.bank.bytesFetched / 1024).toFixed(0)}\nmissing ${r.missing.map((m) => m[0]).join(',') || '-'}\nfail ${r.failures.slice(-2).join(' | ') || '-'}`; }, 500);
  },
};
window.AudioWorks = AW;
