// VisualWorks PBR material library.
// Each material is baked once (lazily) into albedo + tangent normal + packed ORM (R=AO, G=roughness, B=metal)
// textures plus an optional height map, then shared. Surfaces are tiled in real-world metres and a shared
// world-space "macro" pass (see shader.js) breaks up repetition, so no per-instance noise textures are needed.
import * as THREE from 'three';
import { makeNoise, fbm, clamp, smooth, hex, mulberry } from './noise.js';
import { patchMaterial } from './shader.js';

const N = 16; // lattice period
const noises = [1, 2, 3, 4].map((s) => makeNoise(s * 7919, N));
const [n1, n2, n3, n4] = noises;
// grime shared by most surfaces: broad stains, edge streaks, scuffs. returns 0..1
const stain = (u, v, amt) => smooth(1 - amt, 1, fbm(n3, u, v, 2, 4)) * 0.9;
const speck = (u, v, f = 64) => n4(u, v, f) > 0.86 ? 1 : 0;

// Each def: tile (metres), res, base(u,v,ctx) -> writes ctx {r,g,b,h,rough,metal,ao}
export const DEFS = {
  carpet: { tile: 2.4, res: 512, normal: 2.2, photo: 'carpet', kind: 'fabric', gen(u, v, o, w) {
    const fibre = n1(u, v, 16) * 0.5 + n2(u, v, 16) * 0.5, fine = n4(u, v, 16);
    const damp = smooth(0.52, 0.78, fbm(n3, u, v, 2, 3)) * w.wet;
    const wear = smooth(0.55, 0.8, fbm(n2, u, v, 2, 3)) * w.wear;
    const k = 0.82 + fibre * 0.28 - damp * 0.28 + wear * 0.06 - stain(u, v, 0.3 * w.dirt) * 0.18;
    o.c = [0.58 * k, 0.5 * k, 0.34 * k]; o.h = 0.4 + fibre * 0.5 + fine * 0.15 - wear * 0.1 - damp * 0.05;
    o.rough = 0.95 - damp * 0.2; o.ao = 0.75 + fibre * 0.25; } },
  wallpaper: { tile: 1.6, res: 512, normal: 0.9, photo: 'wall', kind: 'paper', gen(u, v, o, w) {
    const stripe = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 8), fine = n1(u, v, 16);
    const motif = smooth(0.6, 0.95, Math.sin(v * Math.PI * 2 * 8 + Math.sin(u * 40) * 0.6) * 0.5 + 0.5) * smooth(0.3, 0.7, stripe) * 0.35;
    const damp = smooth(0.55, 0.85, fbm(n3, u, 1 - v, 2, 4)) * (0.35 + 0.65 * (1 - v)) * w.wet; // moisture creeps up from the base
    const st = stain(u, v, 0.28 * w.dirt), seam = Math.max(smooth(0.985, 1, u), 1 - smooth(0, 0.012, u));
    const k = 0.9 + fine * 0.14 - motif * 0.16 - damp * 0.26 - st * 0.2 - seam * 0.09;
    o.c = [0.80 * k, 0.69 * k, 0.33 * k * (1 - damp * 0.2)]; o.h = 0.5 + fine * 0.1 + motif * 0.15 - seam * 0.3;
    o.rough = 0.78 - damp * 0.18; o.ao = 0.9 + fine * 0.1 - seam * 0.2; } },
  ceilingtile: { tile: 1.2, res: 512, normal: 1.6, photo: 'ceiling', kind: 'tile', gen(u, v, o, w) {
    const gx = Math.abs(((u * 2) % 1) - 0.5) * 2, gy = Math.abs(((v * 2) % 1) - 0.5) * 2;
    const edge = smooth(0.94, 1, Math.max(gx, gy)), fis = n1(u, v, 16) * 0.5 + n4(u, v, 16) * 0.5;
    const pin = n2(u * 8 % 1, v * 8 % 1, 4) > 0.8 ? 1 : 0;
    const wet = smooth(0.6, 0.85, fbm(n3, u, v, 2, 3)) * w.wet;
    const k = 0.88 + fis * 0.12 - edge * 0.22 - wet * 0.22 - stain(u, v, 0.2 * w.dirt) * 0.15 - pin * 0.1;
    o.c = [0.88 * k, 0.86 * k, 0.76 * k * (1 - wet * 0.15)]; o.h = 0.6 - edge * 0.5 - pin * 0.35 + fis * 0.1;
    o.rough = 0.9; o.ao = 1 - edge * 0.5 - pin * 0.2; } },
  concrete: { tile: 3, res: 512, normal: 2.0, photo: 'concrete', kind: 'mineral', gen(u, v, o, w) {
    const f = fbm(n1, u, v, 2, 5), pore = speck(u, v, 16) * 0.5 + speck(u, v, 8) * 0.5;
    const crackF = Math.abs(fbm(n2, u, v, 4, 2) - 0.5), crack = (1 - smooth(0.004, 0.02, crackF)) * w.damage;
    const joint = Math.max(1 - smooth(0, 0.006, Math.min(u, 1 - u)), 1 - smooth(0, 0.006, Math.min(v, 1 - v)));
    const wet = smooth(0.58, 0.8, fbm(n3, u, v, 2, 4)) * w.wet, st = stain(u, v, 0.35 * w.dirt);
    const k = 0.62 + f * 0.3 - pore * 0.12 - crack * 0.3 - joint * 0.2 - wet * 0.22 - st * 0.12;
    o.c = [k * 0.95, k * 0.93, k * 0.88]; o.h = 0.55 + f * 0.25 - pore * 0.2 - crack * 0.5 - joint * 0.4;
    o.rough = 0.88 - wet * 0.45 - (1 - f) * 0.1; o.ao = 1 - pore * 0.4 - crack * 0.5 - joint * 0.3; } },
  concretewall: { tile: 3, res: 512, normal: 1.6, photo: 'cwall', kind: 'mineral', gen(u, v, o, w) {
    const f = fbm(n1, u, v, 2, 5), form = Math.abs(((v * 3) % 1) - 0.5) * 2, panel = smooth(0.965, 1, form);
    const tie = ((u * 4 % 1 - 0.5) ** 2 + (v * 3 % 1 - 0.5) ** 2) < 0.0008 ? 1 : 0;
    const streak = smooth(0.5, 0.9, fbm(n3, u * 1, v * 0.25 % 1, 4, 3)) * w.dirt;
    const k = 0.58 + f * 0.28 - panel * 0.18 - tie * 0.25 - streak * 0.18 - speck(u, v, 16) * 0.1;
    o.c = [k * 0.93, k * 0.92, k * 0.9]; o.h = 0.55 + f * 0.2 - panel * 0.35 - tie * 0.4;
    o.rough = 0.9 - streak * 0.05; o.ao = 1 - panel * 0.4 - tie * 0.5; } },
  wood: { tile: 1.2, res: 512, normal: 1.1, kind: 'wood', gen(u, v, o, w) {
    const warp = fbm(n2, u, v, 2, 3) * 4, ring = 0.5 + 0.5 * Math.sin((v * 6 + warp + n1(u, v, 4) * 2) * Math.PI * 2);
    const plank = Math.floor(u * 4), pr = mulberry(plank * 977)(), edge = Math.min(u * 4 % 1, 1 - (u * 4 % 1));
    const gap = 1 - smooth(0, 0.012, edge), scratch = n4(u * 2 % 1, v, 16) > 0.93 ? 0.18 : 0;
    const k = 0.5 + ring * 0.2 + pr * 0.1 - gap * 0.35 - scratch - stain(u, v, 0.25 * w.dirt) * 0.15;
    o.c = [k * 0.82, k * 0.55, k * 0.34]; o.h = 0.5 + ring * 0.08 - gap * 0.6;
    o.rough = 0.55 + (1 - ring) * 0.1 + scratch * 0.8; o.ao = 1 - gap * 0.7; } },
  metal: { tile: 1, res: 256, normal: 0.5, kind: 'metal', gen(u, v, o, w) {
    const brush = n1(u * 1, v, 16) * 0.5 + n4(u * 0.25, v, 16) * 0.5, sc = n2(u, v, 16) > 0.94 ? 1 : 0;
    const rust = smooth(0.62, 0.8, fbm(n3, u, v, 2, 4)) * w.rust;
    const k = 0.6 + brush * 0.2 - rust * 0.3;
    o.c = [k * (1 + rust * 0.7), k * (1 - rust * 0.15), k * (1 - rust * 0.65)]; o.h = 0.5 + brush * 0.05 - rust * 0.12;
    o.rough = 0.32 + brush * 0.2 + rust * 0.5 + sc * 0.2; o.metal = 1 - rust * 0.85; o.ao = 1; } },
  paintedsteel: { tile: 1, res: 256, normal: 0.9, kind: 'metal', gen(u, v, o, w) {
    const orange = fbm(n1, u, v, 4, 3), chip = smooth(0.7, 0.85, fbm(n3, u, v, 4, 3)) * w.wear;
    const rust = smooth(0.6, 0.8, fbm(n2, u, v, 2, 4)) * w.rust, bare = Math.max(chip, rust * 0.7);
    const k = 0.5 + orange * 0.1 - stain(u, v, 0.3 * w.dirt) * 0.15;
    o.c = [k * (1 + rust * 0.9) * (1 - bare * 0.1), k * (1 - rust * 0.3), k * (1 - rust * 0.7)];
    o.h = 0.55 - bare * 0.15 + orange * 0.05; o.rough = 0.5 + orange * 0.1 + bare * 0.35;
    o.metal = bare * 0.9; o.ao = 1; } },
  plastic: { tile: 0.6, res: 256, normal: 0.35, kind: 'plastic', gen(u, v, o, w) {
    const f = n1(u, v, 16); const sc = n2(u, v, 16) > 0.95 ? 1 : 0;
    const k = 0.78 + f * 0.1 - stain(u, v, 0.2 * w.dirt) * 0.15;
    o.c = [k, k, k]; o.h = 0.5 + f * 0.04; o.rough = 0.38 + f * 0.1 + sc * 0.2; o.ao = 1; } },
  glass: { tile: 1, res: 128, normal: 0.1, kind: 'glass', gen(u, v, o, w) {
    const sm = smooth(0.6, 0.9, fbm(n3, u, v, 2, 3)) * w.dirt;
    o.c = [0.82, 0.9, 0.88]; o.h = 0.5; o.rough = 0.04 + sm * 0.5; o.ao = 1; } },
  fabric: { tile: 0.5, res: 256, normal: 1.4, kind: 'fabric', gen(u, v, o, w) {
    const weave = 0.5 + 0.25 * Math.sin(u * Math.PI * 2 * 32) + 0.25 * Math.sin(v * Math.PI * 2 * 32 + Math.PI * (Math.floor(u * 32) % 2));
    const k = 0.7 + weave * 0.2 - stain(u, v, 0.3 * w.dirt) * 0.2;
    o.c = [k, k, k]; o.h = weave; o.rough = 0.96; o.ao = 0.7 + weave * 0.3; } },
  ceramic: { tile: 1, res: 256, normal: 0.8, kind: 'ceramic', gen(u, v, o, w) {
    const gx = Math.abs(((u * 4) % 1) - 0.5) * 2, gy = Math.abs(((v * 4) % 1) - 0.5) * 2;
    const grout = smooth(0.955, 0.985, Math.max(gx, gy)), dirt = stain(u, v, 0.4 * w.dirt);
    const k = 0.88 - grout * 0.35 - dirt * 0.2 - n1(u, v, 16) * 0.03;
    o.c = [k, k, k * 0.96]; o.h = 0.7 - grout * 0.6; o.rough = 0.18 + grout * 0.7 + dirt * 0.4; o.ao = 1 - grout * 0.5; } },
  rubber: { tile: 0.5, res: 256, normal: 1.2, kind: 'plastic', gen(u, v, o) {
    const f = n1(u, v, 16); o.c = [0.12 + f * 0.04, 0.12 + f * 0.04, 0.13 + f * 0.04]; o.h = f; o.rough = 0.9; o.ao = 1; } },
  cardboard: { tile: 0.6, res: 256, normal: 1.0, kind: 'paper', gen(u, v, o, w) {
    const flute = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 24), f = n1(u, v, 16);
    const k = 0.72 + f * 0.12 + flute * 0.05 - stain(u, v, 0.4 * w.dirt) * 0.2;
    o.c = [k * 0.82, k * 0.62, k * 0.4]; o.h = 0.5 + flute * 0.15; o.rough = 0.92; o.ao = 0.9 + flute * 0.1; } },
};

const bakeCache = new Map(), matCache = new Map();
export const stats = { textures: 0, textureBytes: 0, materials: 0, bakeMs: 0 };
const photos = new Map();

function loadPhoto(name) {
  if (!photos.has(name)) {
    const p = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `img/tex/${name}.jpg`; });
    photos.set(name, p);
  }
  return photos.get(name);
}

// weather: wet / dirt / wear / rust / damage in 0..1 — baked into the texture, so keyed.
function bake(name, weather) {
  const key = name + JSON.stringify(weather);
  if (bakeCache.has(key)) return bakeCache.get(key);
  const t0 = performance.now(), def = DEFS[name], R = def.res;
  const w = { wet: 0, dirt: 0.5, wear: 0.4, rust: 0, damage: 0.3, ...weather };
  const mk = (srgb) => {
    const c = document.createElement('canvas'); c.width = c.height = R;
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    stats.textures++; stats.textureBytes += R * R * 4 * 1.34;
    return t;
  };
  const albedo = mk(true), normal = mk(false), orm = mk(false), height = new Float32Array(R * R);
  const ctxA = albedo.image.getContext('2d'), imgA = ctxA.createImageData(R, R);
  const ctxO = orm.image.getContext('2d'), imgO = ctxO.createImageData(R, R);
  const o = {}, rgb = new Float32Array(R * R * 3);
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
    const i = y * R + x; o.c = [0.5, 0.5, 0.5]; o.h = 0.5; o.rough = 0.8; o.metal = 0; o.ao = 1;
    def.gen(x / R, y / R, o, w);
    height[i] = o.h; rgb[i * 3] = o.c[0]; rgb[i * 3 + 1] = o.c[1]; rgb[i * 3 + 2] = o.c[2];
    imgO.data.set([clamp(o.ao) * 255, clamp(o.rough) * 255, clamp(o.metal) * 255, 255], i * 4);
  }
  ctxO.putImageData(imgO, 0, 0);
  const writeAlbedo = (photo) => {
    for (let i = 0; i < R * R; i++) {
      let r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
      if (photo) { const l = (photo[i * 4] + photo[i * 4 + 1] + photo[i * 4 + 2]) / 765; const m = 0.55 + l * 0.9; r *= m; g *= m; b *= m; }
      imgA.data.set([clamp(r) * 255, clamp(g) * 255, clamp(b) * 255, 255], i * 4);
    }
    ctxA.putImageData(imgA, 0, 0); albedo.needsUpdate = true;
  };
  writeAlbedo(null);
  const writeNormal = (h) => {
    const ctxN = normal.image.getContext('2d'), imgN = ctxN.createImageData(R, R), s = def.normal * 3;
    for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
      const L = h[y * R + (x + R - 1) % R], Rr = h[y * R + (x + 1) % R], U = h[((y + R - 1) % R) * R + x], D = h[((y + 1) % R) * R + x];
      let nx = (L - Rr) * s, ny = (U - D) * s, nz = 1; const l = Math.hypot(nx, ny, nz);
      imgN.data.set([(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, (nz / l * 0.5 + 0.5) * 255, 255], (y * R + x) * 4);
    }
    ctxN.putImageData(imgN, 0, 0); normal.needsUpdate = true;
  };
  writeNormal(height);
  const out = { albedo, normal, orm, height };
  if (def.photo) loadPhoto(def.photo).then((im) => {
    if (!im) return;
    const c = document.createElement('canvas'); c.width = c.height = R; const cx = c.getContext('2d');
    cx.drawImage(im, 0, 0, R, R); const d = cx.getImageData(0, 0, R, R).data;
    writeAlbedo(d); // photographic luminance modulates the procedural base
    const h2 = new Float32Array(R * R);
    for (let i = 0; i < R * R; i++) h2[i] = height[i] * 0.7 + ((d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765) * 0.3;
    writeNormal(h2);
  });
  stats.bakeMs += performance.now() - t0;
  bakeCache.set(key, out);
  return out;
}

/**
 * surface('wallpaper', widthM, heightM, { tint, wet, dirt, wear, rust, damage, emissive, ... })
 * Returns a shared MeshStandardMaterial; textures are tiled in world metres.
 */
export function surface(name, w = 1, h = 1, opts = {}) {
  const def = DEFS[name]; if (!def) throw new Error(`Unknown material ${name}`);
  const { tint = 0xffffff, wet, dirt, wear, rust, damage, tile = def.tile, ...extra } = opts;
  const rx = Math.max(0.05, Math.round((w / tile) * 20) / 20), ry = Math.max(0.05, Math.round((h / tile) * 20) / 20);
  const weather = { wet, dirt, wear, rust, damage };
  for (const k of Object.keys(weather)) if (weather[k] === undefined) delete weather[k];
  const key = `${name}|${rx}|${ry}|${tint}|${JSON.stringify(weather)}|${JSON.stringify(extra)}`;
  if (matCache.has(key)) return matCache.get(key);
  const b = bake(name, weather);
  const T = (t) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  const params = { color: tint, map: T(b.albedo), normalMap: T(b.normal), normalScale: new THREE.Vector2(1, 1),
    roughnessMap: T(b.orm), metalnessMap: T(b.orm), aoMap: T(b.orm), aoMapIntensity: 1, roughness: 1, metalness: 1, ...extra };
  let m;
  if (def.kind === 'glass') m = new THREE.MeshPhysicalMaterial({ ...params, transparent: true, opacity: 0.28, roughness: 1, metalness: 0, ior: 1.5, specularIntensity: 1, clearcoat: 0.4, depthWrite: false, ...extra });
  else if (def.kind === 'ceramic' || def.kind === 'plastic') m = new THREE.MeshPhysicalMaterial({ ...params, clearcoat: def.kind === 'ceramic' ? 0.5 : 0.15, clearcoatRoughness: 0.2 });
  else if (def.kind === 'fabric') m = new THREE.MeshPhysicalMaterial({ ...params, sheen: 0.6, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x8a8070) });
  else m = new THREE.MeshStandardMaterial(params);
  patchMaterial(m, { kind: def.kind });
  m.userData.vwName = name; stats.materials++;
  matCache.set(key, m);
  return m;
}

// Plain-colour PBR material for props (no texture) with a physical class: shared, cached.
const flat = new Map();
export function solid(kind, color, extra = {}) {
  const key = kind + color + JSON.stringify(extra);
  if (flat.has(key)) return flat.get(key);
  const P = {
    plastic: { roughness: 0.42, metalness: 0 }, painted: { roughness: 0.6, metalness: 0 }, metal: { roughness: 0.38, metalness: 0.9 },
    steel: { roughness: 0.5, metalness: 0.85 }, wood: { roughness: 0.62, metalness: 0 }, fabric: { roughness: 0.96, metalness: 0 },
    rubber: { roughness: 0.88, metalness: 0 }, ceramic: { roughness: 0.2, metalness: 0 }, cardboard: { roughness: 0.93, metalness: 0 },
    glass: { roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35 }, paper: { roughness: 0.9, metalness: 0 }, matte: { roughness: 0.85, metalness: 0 },
  }[kind] || { roughness: 0.7, metalness: 0 };
  const m = new THREE.MeshStandardMaterial({ color, ...P, ...extra });
  patchMaterial(m, { kind, flat: true });
  flat.set(key, m); stats.materials++;
  return m;
}
export const materialNames = () => Object.keys(DEFS);
