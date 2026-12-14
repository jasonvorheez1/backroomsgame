// Procedural audio: footsteps, impacts, scrapes, ambience loops, machinery, doors, electrics. Deterministic per seed, so
// "variants" are reproducible. Used when the bank has no recording for an ID, and for sounds that are better parametric.
const SR = 32000;
const rng = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const lpf = (a) => { let y = 0; return (x) => (y += a * (x - y)); };
const hpf = (a) => { let y = 0; return (x) => { y += a * (x - y); return x - y; }; };
const TAU = Math.PI * 2;

// material model: body thump [Hz, decay s], noise lowpass coefficient, noise level/decay, resonant modes [Hz, decay s, amp], click
export const MATERIALS = {
  carpet:   { body: [68, 0.07, 0.9], nlp: 0.07, n: [0.7, 0.07], modes: [], click: 0 },
  fabric:   { body: [60, 0.06, 0.6], nlp: 0.05, n: [0.5, 0.06], modes: [], click: 0 },
  concrete: { body: [95, 0.05, 0.8], nlp: 0.3, n: [0.5, 0.035], modes: [[1800, 0.03, 0.1]], click: 0.3 },
  tile:     { body: [110, 0.04, 0.6], nlp: 0.5, n: [0.5, 0.03], modes: [[2300, 0.09, 0.14], [3600, 0.06, 0.08]], click: 0.5 },
  steel:    { body: [105, 0.06, 0.6], nlp: 0.35, n: [0.4, 0.04], modes: [[410, 0.32, 0.26], [830, 0.24, 0.2], [1290, 0.17, 0.14], [2140, 0.12, 0.09]], click: 0.4 },
  wood:     { body: [120, 0.07, 0.8], nlp: 0.2, n: [0.4, 0.04], modes: [[310, 0.1, 0.28], [540, 0.08, 0.2], [910, 0.05, 0.1]], click: 0.15 },
  plastic:  { body: [140, 0.04, 0.6], nlp: 0.25, n: [0.4, 0.03], modes: [[620, 0.08, 0.2], [1250, 0.06, 0.1]], click: 0.2 },
  glass:    { body: [180, 0.03, 0.3], nlp: 0.6, n: [0.3, 0.02], modes: [[2400, 0.5, 0.3], [3900, 0.4, 0.25], [5700, 0.3, 0.2]], click: 0.5 },
  ceramic:  { body: [160, 0.03, 0.4], nlp: 0.5, n: [0.3, 0.02], modes: [[1900, 0.2, 0.3], [3100, 0.14, 0.2]], click: 0.4 },
  cardboard:{ body: [100, 0.06, 0.8], nlp: 0.1, n: [0.5, 0.05], modes: [], click: 0 },
  rubber:   { body: [80, 0.05, 0.9], nlp: 0.06, n: [0.3, 0.04], modes: [], click: 0 },
  gravel:   { body: [90, 0.04, 0.4], nlp: 0.6, n: [0.8, 0.11], modes: [], click: 0.2, grain: 40 },
  water:    { body: [70, 0.05, 0.4], nlp: 0.4, n: [0.6, 0.15], modes: [], click: 0, splash: true },
};
export const materialNames = Object.keys(MATERIALS);
const alias = { metal: 'steel', paintedsteel: 'steel', carpetwet: 'carpet', wallpaper: 'fabric', paper: 'cardboard', mineral: 'concrete', stone: 'concrete' };
export const materialOf = (m) => MATERIALS[m] ? m : alias[m] || 'concrete';

function build(ctx, secs, fill, channels = 1) {
  const n = Math.max(1, Math.floor(SR * secs)), b = ctx.createBuffer(channels, n, SR);
  for (let c = 0; c < channels; c++) fill(b.getChannelData(c), n, c);
  return b;
}
const peak = (d, level = 0.9) => { let m = 1e-6; for (const x of d) m = Math.max(m, Math.abs(x)); const g = level / m; for (let i = 0; i < d.length; i++) d[i] *= g; };

// kind 'step' | 'impact'; energy 0..1; seed for variation
function strike(ctx, material, energy, seed, kind) {
  const M = MATERIALS[materialOf(material)], R = rng(seed + 7), jit = () => 0.9 + R() * 0.2;
  const long = Math.max(0, ...M.modes.map((m) => m[1])), secs = kind === 'step' ? 0.1 + Math.min(long, 0.4) : 0.25 + long * 2.2 + energy * 0.2;
  return build(ctx, secs, (d, n) => {
    const f = lpf(M.nlp * (0.8 + energy * 0.5)), body = M.body[0] * jit() * (kind === 'step' ? 1 : 0.8);
    const grains = M.grain ? Array.from({ length: M.grain }, () => [R() * M.n[1] * 2.4, 0.3 + R() * 0.7]) : null;
    for (let i = 0; i < n; i++) {
      const t = i / SR; let v = 0;
      v += Math.sin(TAU * body * t * (1 + 0.5 * Math.exp(-t * 60))) * Math.exp(-t / M.body[1]) * M.body[2];
      v += f((R() * 2 - 1)) * M.n[0] * Math.exp(-t / M.n[1]) * (t < 0.004 ? t / 0.004 : 1) * 2.2;
      for (const [fr, dc, a] of M.modes) v += Math.sin(TAU * fr * jit() * t) * Math.exp(-t / (dc * (kind === 'step' ? 0.7 : 1.4))) * a * (0.5 + energy);
      if (M.click && t < 0.003) v += (R() * 2 - 1) * M.click * (1 - t / 0.003);
      if (grains) for (const [gt, ga] of grains) if (Math.abs(t - gt) < 0.0007) v += (R() * 2 - 1) * ga * 0.4;
      if (M.splash) v += Math.sin(TAU * (500 + 3000 * t) * t) * Math.exp(-t / 0.03) * (R() < 0.002 ? 1 : 0.15) * 0.4;
      d[i] = v;
    }
    peak(d, 0.55 + energy * 0.4);
  });
}
function scrape(ctx, material, secs, seed) {
  const M = MATERIALS[materialOf(material)], R = rng(seed + 31), metal = ['steel', 'glass', 'ceramic'].includes(materialOf(material));
  return build(ctx, secs, (d, n) => {
    const lp = lpf(0.05 + M.nlp * 0.5), hp = hpf(0.02), slow = lpf(0.0007);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, amp = Math.min(1, t / 0.08) * Math.min(1, (secs - t) / 0.15), wob = 0.4 + 1.6 * Math.abs(slow(R() * 2 - 1)) * 60;
      let v = hp(lp(R() * 2 - 1)) * wob;
      if (metal) { ph += TAU * (900 + 500 * Math.sin(t * 5.3) + wob * 300) / SR; v += Math.sin(ph) * 0.15 * wob; }
      d[i] = v * amp;
    }
    peak(d, 0.5);
  });
}
// loop with equal-power crossfade at the seam so noise beds loop without a click
function loop(ctx, secs, fill) {
  const fade = Math.floor(SR * 0.3), total = Math.floor(SR * secs), b = ctx.createBuffer(1, total, SR), d = b.getChannelData(0);
  const raw = new Float32Array(total + fade); fill(raw, raw.length);
  for (let i = 0; i < total; i++) d[i] = raw[i];
  for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = raw[i] * Math.sin(k * Math.PI / 2) + raw[total + i] * Math.cos(k * Math.PI / 2); }
  return b;
}
const hum = (raw, n, f0, harm, noise, seed) => { const R = rng(seed), lp = lpf(0.04); for (let i = 0; i < n; i++) { const t = i / SR; let v = 0; harm.forEach(([m, a]) => { v += Math.sin(TAU * f0 * m * t) * a; }); raw[i] = v * (1 + 0.05 * Math.sin(TAU * 0.5 * t)) + lp(R() * 2 - 1) * noise; } };

export const RECIPES = {
  'amb.hum.fluorescent': (c) => loop(c, 4, (r, n) => hum(r, n, 120, [[1, 0.18], [2, 0.07], [3, 0.05], [5, 0.025]], 0.04, 3)),
  'amb.hum.fluorescent.cool': (c) => loop(c, 4, (r, n) => hum(r, n, 100, [[1, 0.14], [2, 0.06], [4, 0.03]], 0.05, 4)),
  'amb.roomtone.damp': (c) => loop(c, 6, (r, n) => { const R = rng(9), a = lpf(0.02), b = lpf(0.2); for (let i = 0; i < n; i++) { const x = R() * 2 - 1; r[i] = a(x) * 0.5 + b(x) * 0.04; } }),
  'amb.air.warehouse': (c) => loop(c, 8, (r, n) => { const R = rng(11), a = lpf(0.006), sw = lpf(0.00004); for (let i = 0; i < n; i++) r[i] = a(R() * 2 - 1) * (0.9 + 3 * sw(R() * 2 - 1)) * 1.2; }),
  'amb.rumble.industrial': (c) => loop(c, 6, (r, n) => { const R = rng(13), a = lpf(0.01); for (let i = 0; i < n; i++) { const t = i / SR; r[i] = a(R() * 2 - 1) * 0.9 + Math.sin(TAU * 38 * t) * 0.12 + Math.sin(TAU * 76 * t) * 0.05; } }),
  'machine.generator': (c) => loop(c, 2, (r, n) => { const R = rng(5), a = lpf(0.08); for (let i = 0; i < n; i++) { const t = i / SR, pulse = Math.pow(0.5 + 0.5 * Math.sin(TAU * 26 * t), 3); r[i] = (Math.sin(TAU * 52 * t) * 0.25 + a(R() * 2 - 1) * 0.35) * (0.5 + pulse) + Math.sin(TAU * 104 * t) * 0.1 * pulse; } }),
  'machine.vending': (c) => loop(c, 2, (r, n) => hum(r, n, 60, [[1, 0.2], [2, 0.12], [3, 0.07]], 0.01, 6)),
  'machine.lift': (c) => loop(c, 2, (r, n) => { const R = rng(8), a = lpf(0.03); for (let i = 0; i < n; i++) { const t = i / SR; r[i] = Math.sin(TAU * 44 * t) * 0.2 + Math.sin(TAU * 132 * t) * 0.08 + a(R() * 2 - 1) * 0.3; } }),
  'light.buzz': (c) => build(c, 0.35, (d, n) => { const R = rng(21); for (let i = 0; i < n; i++) { const t = i / SR; d[i] = (Math.sin(TAU * 120 * t) * 0.5 + (R() * 2 - 1) * 0.5 * (R() < 0.3 ? 1 : 0.2)) * Math.exp(-t / 0.12); } peak(d, 0.5); }),
  'light.zap': (c) => build(c, 0.5, (d, n) => { const R = rng(22), h = hpf(0.3); for (let i = 0; i < n; i++) { const t = i / SR; d[i] = h(R() * 2 - 1) * Math.exp(-t / 0.06) * (R() < 0.6 ? 1 : 0.1) + Math.sin(TAU * 60 * t) * Math.exp(-t / 0.2) * 0.4; } peak(d, 0.7); }),
  'env.drip': (c) => build(c, 0.5, (d, n) => { const R = rng(23); const f0 = 1400 + R() * 600; for (let i = 0; i < n; i++) { const t = i / SR; d[i] = Math.sin(TAU * (f0 + 1800 * Math.exp(-t * 60)) * t) * Math.exp(-t / 0.035) * 0.6; } peak(d, 0.5); }),
  'door.creak': (c) => build(c, 1.4, (d, n) => { const R = rng(24); let ph = 0; const lp = lpf(0.2); for (let i = 0; i < n; i++) { const t = i / SR, f = 280 + 220 * Math.sin(t * 2.2) + 90 * Math.sin(t * 17) * R(); ph += TAU * f / SR; d[i] = (Math.sin(ph) * 0.4 + Math.sin(ph * 2.01) * 0.25 + lp(R() * 2 - 1) * 0.2) * Math.sin(Math.PI * t / 1.4) * (0.6 + 0.4 * Math.sin(t * 31)); } peak(d, 0.55); }),
  'foley.grab': (c) => build(c, 0.22, (d, n) => { const R = rng(26), a = lpf(0.12); for (let i = 0; i < n; i++) { const t = i / SR; d[i] = a(R() * 2 - 1) * Math.sin(Math.PI * Math.min(1, t / 0.22)) * 0.8; } peak(d, 0.5); }),
  'foley.whoosh': (c) => build(c, 0.4, (d, n) => { const R = rng(27); let y = 0; for (let i = 0; i < n; i++) { const t = i / SR, a = 0.02 + 0.3 * Math.sin(Math.PI * t / 0.4); y += a * ((R() * 2 - 1) - y); d[i] = y * 2; } peak(d, 0.55); }),
  'ui.blip': (c) => build(c, 0.12, (d, n) => { for (let i = 0; i < n; i++) { const t = i / SR; d[i] = Math.sin(TAU * 880 * t) * Math.exp(-t / 0.04) * 0.4; } }),
  'creature.growl': (c) => build(c, 1.2, (d, n) => { const R = rng(30), a = lpf(0.08); for (let i = 0; i < n; i++) { const t = i / SR; d[i] = (a(R() * 2 - 1) * 0.8 + Math.sin(TAU * (55 + 12 * Math.sin(t * 9)) * t) * 0.5) * Math.sin(Math.PI * t / 1.2) * (0.6 + 0.4 * Math.sin(TAU * 28 * t)); } peak(d, 0.7); }),
};
export const recipeIds = () => Object.keys(RECIPES);

/** id forms: 'footstep.<mat>#seed'  'impact.<mat>#seed@energy'  'scrape.<mat>#seed@secs'  or a RECIPES key */
export function synth(ctx, id) {
  const [base, rest = ''] = id.split('#'), [seedStr, extra] = rest.split('@'), seed = +seedStr || 1;
  if (RECIPES[id]) return RECIPES[id](ctx);
  const [kind, mat] = base.split('.');
  if (kind === 'footstep') return strike(ctx, mat, +extra || 0.5, seed, 'step');
  if (kind === 'impact') return strike(ctx, mat, +extra || 0.6, seed, 'impact');
  if (kind === 'scrape') return scrape(ctx, mat, +extra || 0.9, seed);
  throw new Error(`no recipe for ${id}`);
}
export const canSynth = (id) => { const base = id.split('#')[0]; return !!RECIPES[id] || /^(footstep|impact|scrape)\.[a-z]+$/.test(base); };
export const synthGroupVariants = 6;
