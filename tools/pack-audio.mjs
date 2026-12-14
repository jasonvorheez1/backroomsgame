#!/usr/bin/env node
// AudioWorks packer v2. Packs a folder of sounds into a STORE-mode ZIP bank and registers it in audio/index.json.
//   node tools/pack-audio.mjs <srcDir> --bank <name> [--prefix <domain>] [--out audio] [--bitrate 48] [--meta meta.json]
// * Many banks share one index: re-packing a bank replaces only that bank's sounds; other banks are untouched.
// * IDs: <prefix>.<folders>.<family>[.<NN>]. Files named "<family>_NN" become numbered variants of one group, and a folder
//   that holds a single family is addressed by the folder path (e.g. phys.stone.concrete_medium_l -> picks a variant).
// * Sounds: mono MP3 (default 48 kbps/32 kHz); loops <=3 s: mono PCM WAV (sample-exact); music.*: stereo 96 kbps + stream flag.
// * Identical decoded audio is stored once, across banks (index entries just share offsets). Non-audio files are rejected.
// * Sources are not kept in the project (file-count limit); keep your originals elsewhere.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFile, execFileSync } from 'node:child_process'; import { promisify } from 'node:util';
const run = promisify(execFile);
const args = process.argv.slice(2), flag = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const src = args.find((a) => !a.startsWith('--') && fs.existsSync(a) && fs.statSync(a).isDirectory());
if (!src) { console.error('usage: pack-audio.mjs <srcDir> --bank <name> [--prefix p] [--out audio] [--bitrate 48] [--meta meta.json]'); process.exit(1); }
const out = flag('--out', 'audio'), bank = flag('--bank', 'bank0'), prefix = flag('--prefix', ''), kbps = +flag('--bitrate', 48);
const meta = flag('--meta') ? JSON.parse(fs.readFileSync(flag('--meta'), 'utf8')) : {};
const metaFor = (id) => ({ ...Object.entries(meta).filter(([k]) => k.endsWith('*') && id.startsWith(k.slice(0, -1))).reduce((a, [, v]) => ({ ...a, ...v }), {}), ...(meta[id] || {}) });

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xFFFFFFFF; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const clean = (s) => s.toLowerCase().replace(/^~+/, '').replace(/[^a-z0-9_.-]+/g, '_');

// ---- 1. ids from paths ----
const files = walk(src).sort();
const byDir = new Map();
for (const f of files) { const rel = path.relative(src, f), dir = path.dirname(rel) === '.' ? '' : path.dirname(rel), stem = path.basename(rel).replace(/\.+$/, '').replace(/(\.(wav|mp3|ogg|flac|wa|wav\.mp3))+$/i, '').replace(/\.[^.]+$/, (e) => (e.length > 5 ? e : '')).replace(/[_ ]*\((\d+)\)$/, '_$1').replace(/[\s]+/g, '_').replace(/_+$/, ''); const m = /^(.*?)[_-]?(\d{1,3})$/.exec(stem); (byDir.get(dir) || byDir.set(dir, []).get(dir)).push({ f, stem, base: m ? m[1] : stem, num: m ? m[2] : null }); }
const items = [];
for (const [dir, list] of byDir) {
  const fams = [...new Set(list.map((x) => x.base))];
  let strip = '';
  if (fams.length > 1) { // drop the prefix every family in the folder shares, at a word boundary
    const parts = fams.map((x) => x.split('_')); let k = 0; while (parts.every((p) => p[k] && p[k] === parts[0][k]) && k < parts[0].length - 1) k++;
    strip = parts[0].slice(0, k).join('_');
  }
  const dirId = dir.split(path.sep).filter(Boolean).map(clean).join('.');
  for (const x of list) {
    const fam = fams.length === 1 ? '' : clean(strip ? x.base.slice(strip.length).replace(/^_/, '') || x.base : x.base);
    items.push({ ...x, group: [prefix, dirId, fam].filter(Boolean).join('.').replace(/[._]+$/, '') });
  }
}
const used = new Map();
for (const it of items) { // variant number: keep source numbering; unnumbered duplicates get a counter
  let id = it.num ? `${it.group}.${it.num.padStart(2, '0')}` : it.group;
  if (used.has(id)) { let n = 2; while (used.has(`${id}_${n}`)) n++; id = `${id}_${n}`; }
  used.set(id, it); it.id = id;
}

// ---- 2. existing index (other banks stay) ----
const idxFile = `${out}/index.json`;
let index = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile)) : { format: 'audioworks-1', banks: [], sounds: {} };
let bi = index.banks.findIndex((b) => b.file === `${bank}.zip`);
if (bi < 0) { index.banks.push({ file: `${bank}.zip` }); bi = index.banks.length - 1; }
for (const [id, s] of Object.entries(index.sounds)) if (s.b === bi) delete index.sounds[id];
const known = new Map(); // decoded-audio hash -> existing entry location (cross-bank dedup)
for (const s of Object.values(index.sounds)) if (s.h) known.set(s.h, s);

// ---- 3. encode in parallel ----
const tmp = fs.mkdtempSync('/tmp/aw-pack-'), rejected = [], blobs = new Map(), entries = {};
let done = 0;
async function one(it, slot) {
  const f = it.f, id = it.id;
  let dur;
  try { const j = JSON.parse((await run('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'format=duration', '-of', 'json', f])).stdout); dur = +j.format.duration; if (!(dur > 0)) throw 0; }
  catch { rejected.push(`${path.relative(src, f)}: not decodable audio`); return; }
  const m = metaFor(id), music = id.startsWith('music.'), loop = m.loop ?? /(^|[_.])lp(\d*)$|_loop/.test(it.stem), wav = m.wav ?? (loop && dur <= 3), stream = m.stream ?? music;
  const o = path.join(tmp, `${slot}.${wav ? 'wav' : 'mp3'}`);
  const enc = wav ? ['-ac', '1', '-ar', '22050', '-c:a', 'pcm_s16le'] : music ? ['-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k'] : ['-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`];
  const pcm = (await run('ffmpeg', ['-v', 'error', '-i', f, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 1 << 29 })).stdout;
  const h = crypto.createHash('sha1').update(pcm).update(wav ? 'W' : music ? 'M' : 'S').digest('hex').slice(0, 20);
  let data = null;
  if (!known.has(h) && !blobs.has(h)) { await run('ffmpeg', ['-v', 'error', '-y', '-i', f, '-vn', '-map_metadata', '-1', ...enc, o]); data = fs.readFileSync(o); fs.rmSync(o); blobs.set(h, { data, codec: wav ? 'wav' : 'mp3' }); }
  entries[id] = { h, c: wav ? 'wav' : 'mp3', d: +dur.toFixed(2), ...(wav || loop ? { loop: 1 } : {}), ...(stream ? { stream: 1 } : {}), ...(m.gain ? { g: m.gain } : {}), ...(m.tags ? { tags: m.tags } : {}) };
  if (++done % 200 === 0) console.log(`  ${done}/${items.length}`);
}
const queue = items.map((it, i) => [it, i]); const workers = Array.from({ length: 6 }, async () => { for (let q; (q = queue.shift());) await one(...q); });
await Promise.all(workers);

// ---- 4. write bank ----
const parts = [], central = []; let off = 0; const where = new Map();
for (const [h, b] of blobs) {
  const name = Buffer.from(`${h}.${b.codec}`), crc = crc32(b.data);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(b.data.length, 18); lh.writeUInt32LE(b.data.length, 22); lh.writeUInt16LE(name.length, 26);
  parts.push(lh, name, b.data); where.set(h, { b: bi, o: off + 30 + name.length, l: b.data.length });
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(b.data.length, 20); ch.writeUInt32LE(b.data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
  central.push(ch, name); off += 30 + name.length + b.data.length;
}
const cd = Buffer.concat(central), eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(blobs.size, 8); eocd.writeUInt16LE(blobs.size, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
const zip = Buffer.concat([...parts, cd, eocd]);
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/${bank}.zip`, zip);
let dedupHits = 0;
for (const [id, s] of Object.entries(entries)) { const w = where.get(s.h) || known.get(s.h); if (!where.get(s.h)) dedupHits++; Object.assign(s, { b: w.b, o: w.o, l: w.l }); index.sounds[id] = s; }
index.banks[bi] = { file: `${bank}.zip`, size: zip.length, sha1: crypto.createHash('sha1').update(zip).digest('hex') };
index.sounds = Object.fromEntries(Object.entries(index.sounds).sort());
fs.writeFileSync(idxFile, JSON.stringify(index));
fs.rmSync(tmp, { recursive: true });
console.log(`bank ${bank}: ${Object.keys(entries).length} sounds, ${blobs.size} unique blobs, ${(zip.length / 1048576).toFixed(1)} MB; ${Object.keys(entries).length - blobs.size} duplicates shared`);
for (const r of rejected) console.log('REJECTED', r);
