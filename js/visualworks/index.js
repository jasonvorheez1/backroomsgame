// VisualWorks — reusable rendering foundation. Everything a level needs to look physical goes through here:
//   VW.surface(name, w, h, opts)   PBR material from the library (shared, cached, tiled in metres)
//   VW.solid(kind, color)          flat-colour PBR material for props
//   VW.bevelBox / VW.ground        bevelled cached geometry and contact shadows
//   VW.fixtures(...)               physical fluorescent fixtures
//   VW.enterLevel / VW.conditions  lighting probe + environment simulation from world state
//   VW.render                      HDR pipeline with eye adaptation (or raw when post is disabled)
import * as THREE from 'three';
import { surface, solid, materialNames, stats } from './materials.js';
import { bevelBox, buildFixtures, setLevelLighting, registerLamp, updateLamps, makeSpot, ground, finalizeShadows, applyShadowBudget } from './lighting.js';
import { createPost } from './post.js';
import * as effects from './effects.js';
import { createProfiler } from './profiler.js';
import { presetFor, conditionsFor, SURFACE_ALIAS, LEVEL_VISUAL } from './profiles.js';

const TIERS = [
  { shadows: 2, map: 1024, ratio: 1.25, bloom: true },
  { shadows: 1, map: 512, ratio: 1.25, bloom: true },
  { shadows: 0, map: 512, ratio: 1, bloom: true },
  { shadows: 0, map: 512, ratio: 0.85, bloom: false },
];
const params = new URLSearchParams(location.search);

export const VW = {
  surface, solid, bevelBox, ground, fixtures: buildFixtures, registerLamp, makeSpot, finalizeShadows, materialNames, stats, presetFor, SURFACE_ALIAS,
  conditionsFor, setConditions: effects.setConditions, conditions: effects.conditions,
  init(renderer, scene, resizeHook) {
    this.renderer = renderer; this.scene = scene; this.resizeHook = resizeHook;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = false;
    this.post = createPost(renderer);
    this.post.enabled = params.get('post') !== '0';
    this.profiler = createProfiler(renderer);
    this.profiler.onTier = (t) => this.setTier(t);
    this.tier = 0; this.preset = presetFor(0);
    if (params.get('vw') === 'stats') this.overlay();
    return this;
  },
  setTier(n) {
    this.tier = n; const t = TIERS[n];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, t.ratio));
    this.post.bloomOn = t.bloom; this.profiler.quality = n;
    applyShadowBudget(this.scene, t.shadows, t.map);
    this.resizeHook?.(true);
  },
  resize(w, h) { const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.post.resize(s.x, s.y); },
  /** Call after a generated level is added to the scene. */
  enterLevel(G, loc, state) {
    const preset = presetFor(loc.level); this.preset = preset;
    const st = G.render || {};
    setLevelLighting({ H: G.H, w: G.layout.w, d: G.layout.d, lamp: st.lamp, floorColor: preset.floorColor, ceilColor: preset.ceilColor, amb: G.amb, ambI: G.ambI, blackout: state?.blackout });
    Object.assign(this.post, { exposure: preset.exposure, bloom: preset.bloom, grain: preset.grain });
    this.post.grade = preset.grade; this.post.reset();
    finalizeShadows(G.group);
    effects.attach(this.scene, G, G.fog, G.fogD);
    effects.setConditions(conditionsFor(loc.level, state));
    this.setTier(this.tier);
  },
  /** Re-sync after world state changed (blackout, flood...) without rebuilding. */
  syncState(loc, state) { effects.setConditions(conditionsFor(loc.level, state)); },
  update(dt, t, camera) { updateLamps(camera.position, t); effects.update(dt, t, camera); },
  render(scene, camera, dt, t) {
    this.profiler.begin(); this.renderer.info.reset();
    this.post.render(scene, camera, dt, t);
    this.profiler.end();
  },
  presetName(level) { return LEVEL_VISUAL[level] || 'office'; },
  profile() { return this.profiler.report(); },
  overlay() {
    const el = document.createElement('pre');
    el.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99;margin:0;padding:4px 6px;font:11px monospace;color:#9f9;background:#000a;pointer-events:none';
    document.body.append(el); setInterval(() => { el.textContent = JSON.stringify(this.profile(), null, 1).replace(/[{}",]/g, ''); }, 500);
  },
};
window.VisualWorks = VW;
