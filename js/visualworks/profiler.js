// VisualWorks profiler + adaptive quality governor.
import { stats as matStats } from './materials.js';
import { geometryStats } from './lighting.js';

export function createProfiler(renderer) {
  const gl = renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const P = { cpuMs: 0, frameMs: 16, gpuMs: null, worstMs: 0, frames: 0, quality: 0, onTier: null };
  let pending = null, last = performance.now(), calm = 0, hot = 0, cool = 0, ring = [];
  const sample = [];
  P.begin = () => {
    P.t0 = performance.now();
    if (ext && !pending) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); pending = { q, open: true }; }
  };
  P.end = () => {
    const now = performance.now();
    P.cpuMs += (now - P.t0 - P.cpuMs) * 0.1;
    const dt = now - last; last = now; P.frameMs += (dt - P.frameMs) * 0.08; P.worstMs = Math.max(P.worstMs * 0.99, dt); P.frames++;
    ring.push(dt); if (ring.length > 240) ring.shift();
    if (pending?.open) { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.open = false; }
    else if (pending && gl.getQueryParameter(pending.q, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      P.gpuMs = gl.getQueryParameter(pending.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(pending.q); pending = null;
    }
    // governor: sustained slow frames lower the tier, sustained headroom raises it (with hysteresis)
    if (P.frames > 90) {
      cool = Math.max(0, cool - 1);
      if (P.frameMs > 21) hot++; else hot = Math.max(0, hot - 2);
      if (P.frameMs < 9.5 && P.cpuMs < 5) calm++; else calm = 0;
      if (hot > 120 && P.quality < 3 && !cool) { P.quality++; hot = 0; cool = 300; P.onTier?.(P.quality); }
      else if (calm > 900 && P.quality > 0 && !cool) { P.quality--; calm = 0; cool = 600; P.onTier?.(P.quality); }
    }
  };
  P.report = () => {
    const i = renderer.info, sorted = [...ring].sort((a, b) => a - b);
    return {
      fps: +(1000 / P.frameMs).toFixed(1), frameMs: +P.frameMs.toFixed(2), p95Ms: +(sorted[Math.floor(sorted.length * 0.95)] || 0).toFixed(2),
      cpuRenderMs: +P.cpuMs.toFixed(2), gpuMs: P.gpuMs === null ? 'n/a' : +P.gpuMs.toFixed(2),
      drawCalls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures,
      shaderPrograms: i.programs?.length ?? 0, textureMB: +(matStats.textureBytes / 1048576).toFixed(1), materials: matStats.materials,
      bakeMs: +matStats.bakeMs.toFixed(0), tier: P.quality, ...geometryStats(),
    };
  };
  return P;
}
