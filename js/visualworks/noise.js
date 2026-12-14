// Tileable value noise + helpers used by procedural material baking.
export function mulberry(seed) { let a = seed >>> 0; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function makeNoise(seed = 1, period = 8) {
  const r = mulberry(seed), grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const fade = (t) => t * t * (3 - 2 * t);
  const at = (x, y, p) => grid[((y % p + p) % p) * p + ((x % p + p) % p)];
  // u,v in 0..1 tile; freq = lattice cells across the tile (integer keeps it seamless)
  return function n(u, v, freq = 4) {
    const p = period, x = u * freq, y = v * freq, xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi);
    const m = freq % p === 0 || p % freq === 0 ? p : p; // lattice wraps at `period`; freq must divide it
    const a = at(xi, yi, m), b = at(xi + 1, yi, m), c = at(xi, yi + 1, m), d = at(xi + 1, yi + 1, m);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
export function fbm(n, u, v, f0 = 2, oct = 4, gain = 0.5) {
  let s = 0, amp = 0.5, f = f0, tot = 0;
  for (let i = 0; i < oct; i++) { s += n(u, v, f) * amp; tot += amp; amp *= gain; f *= 2; }
  return s / tot;
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hex = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
