// CharacterWorks catalog: approved external characters, streamed from pinned CDN URLs (nothing is stored in the project).
// kind: 'makehuman' parametric human | 'vrm' | 'humanoid' (GLB with a standard humanoid skeleton, animated by retargeting)
//       | 'glb' (any GLB with its own clips: robots, creatures). `license.status`: 'cc0' | 'permissive' | 'check'.
const CC = 'https://cdn.jsdelivr.net/gh/kblood/CharacterCreator@e41b9b4368fe923ea2d83e4e635b898ce233d815/output/';
const T3 = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/';
export const CC_BASE = CC;

export const CATALOG = {
  makehuman: { id: 'makehuman', name: 'Parametric human', kind: 'makehuman', style: 'realistic', height: 1.72, by: 'CharacterCreator / MakeHuman', source: 'https://github.com/kblood/CharacterCreator',
    license: { name: 'CC0 1.0', status: 'cc0', credit: false } },
  vrm_sample: { id: 'vrm_sample', name: 'Twist Sample', kind: 'vrm', style: 'stylized', height: 1.55, by: 'pixiv Inc.', source: 'https://github.com/pixiv/three-vrm',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@52e006029a3180f004a3fcbcdbfe2cb8ee193d89/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    license: { name: 'VRM Public License 1.0 (redistribution + modification allowed)', status: 'permissive', credit: false }, bytes: 10776032 },
  seed_san: { id: 'seed_san', name: 'Seed-san', kind: 'vrm', style: 'stylized', height: 1.6, by: 'VirtualCast, Inc.', source: 'https://github.com/vrm-c/vrm-specification/tree/master/samples/Seed-san',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@94e82dd346fa6cf0337c4421728640e5252dd38e/samples/Seed-san/vrm/Seed-san.vrm',
    license: { name: 'VRM Public License 1.0 (credit required)', status: 'permissive', credit: true }, bytes: 10917800 },
  robot: { id: 'robot', name: 'Expressive robot', kind: 'glb', style: 'robot', height: 1.5, by: 'Tomás Laulhé (modified by Don McCurdy)', source: 'https://github.com/mrdoob/three.js',
    url: T3 + 'RobotExpressive/RobotExpressive.glb', clips: { idle: 'Idle', walk: 'Walking', run: 'Running' }, face: true,
    license: { name: 'CC0 1.0', status: 'cc0', credit: false }, bytes: 463988 },
  vanguard: { id: 'vanguard', name: 'Vanguard', kind: 'humanoid', rig: 'mixamo', style: 'realistic', height: 1.82, by: 'Adobe Mixamo', source: 'https://www.mixamo.com',
    url: T3 + 'Soldier.glb', license: { name: 'Mixamo terms: usable in projects; do not redistribute the files (streamed, not hosted)', status: 'check', credit: false }, bytes: 2160468 },
  michelle: { id: 'michelle', name: 'Michelle', kind: 'humanoid', rig: 'mixamo', style: 'realistic', height: 1.68, by: 'Adobe Mixamo', source: 'https://www.mixamo.com',
    url: T3 + 'Michelle.glb', license: { name: 'Mixamo terms: usable in projects; do not redistribute the files (streamed, not hosted)', status: 'check', credit: false }, bytes: 3276888 },
};

// Player-imported characters (URL or uploaded file) live in localStorage; the files themselves are not stored in the project.
const KEY = 'cw.imports';
export const imports = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
export function addImport(entry) { const list = imports().filter((e) => e.id !== entry.id); list.push(entry); localStorage.setItem(KEY, JSON.stringify(list)); CATALOG[entry.id] = entry; return entry; }
export function removeImport(id) { localStorage.setItem(KEY, JSON.stringify(imports().filter((e) => e.id !== id))); delete CATALOG[id]; }
for (const e of imports()) CATALOG[e.id] = e;
export const entryFor = (id) => CATALOG[id] || CATALOG.makehuman;

// Avatar assignments (MemoryWorks): who wears which catalog model. 'me' = the player; other keys are NPC ids. Persisted in localStorage.
const AKEY = 'cw.assign';
export const assignments = () => { try { return JSON.parse(localStorage.getItem(AKEY) || '{}'); } catch { return {}; } };
export function assign(who, model) { const a = assignments(); if (model) a[who] = model; else delete a[who]; localStorage.setItem(AKEY, JSON.stringify(a)); window.dispatchEvent(new CustomEvent('cw-assign', { detail: { who, model } })); }
