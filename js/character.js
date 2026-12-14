// CharacterWorks: turn a free description (and optional reference image) into a validated, structured profile.
import { BIOLOGY, ARCHETYPES, SIZES, GRASP, LOCOMOTION, ABILITIES, RULESETS, ORIGINS, sizeFromHeight, humanProfile } from './data/biology.js';
import { SKILLS } from './data/rules.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);

export async function interpretCharacter(form) {
  const R = RULESETS[form.ruleset];
  const text = `Character name: ${form.name}
Who/what they are (player's words): ${form.description}
Height: ${form.heightCm} cm. Biology the player chose: ${form.biology}. Origin: ${ORIGINS[form.origin]}.
Abilities & limits (player's words): ${form.abilities || '(none given)'}`;
  const sys = `You are CharacterWorks for a Backrooms RPG with species-independent rules. Convert the player's character into a structured profile.
Respect their identity exactly: never turn them into a human or tone down what they are. If they are a fox, a robot, a ghost, a slime or a talking refrigerator, keep that.
Map abilities only onto these engine mechanics (use "other" for flavor-only ones): ${Object.entries(ABILITIES).map(([k, a]) => `${k} (${a.mech})`).join('; ')}.
Ruleset "${R.name}": at most ${R.maxAbilities} abilities${form.ruleset !== 'sandbox' ? '; powerful abilities must come with matching limitations; "omnipotent/unkillable"-type claims become flavor ("other") only' : '; anything goes'}.
skillMods: species-based adjustments to these skills: ${Object.keys(SKILLS).join(', ')} (each -${R.maxMod}..+${R.maxMod}, net sum at most +${R.modTotal}). Give penalties where the body makes things hard (e.g. no hands -> lockpick/repair penalty).
Respond with JSON only:
{
 "species": string, "summary": string (one vivid sentence), "appearance": string (2 sentences, visual, for an artist), "personality": string,
 "archetype": one of ${ARCHETYPES.join('|')},
 "limbs": string, "grasp": array of ${GRASP.join('|')}, "locomotion": array of ${LOCOMOTION.join('|')},
 "senses": array of short strings, "regions": array of exactly 5 damageable body region names (e.g. "Head","Chassis","Left wing"),
 "abilities": [{"tag": ability key, "name": string (in their words), "desc": string}],
 "limitations": [string] (concrete gameplay drawbacks),
 "skillMods": {skill: number},
 "naturalWeapon": {"name": string, "power": 1|2|3} or null,
 "selfView": string (what they see looking down at their own body in first person, 1 sentence)
}`;
  const content = [{ type: 'text', text }];
  if (form.refUrl) content.push({ type: 'image_url', image_url: { url: form.refUrl } });
  const c = await websim.chat.completions.create({ messages: [{ role: 'system', content: sys }, { role: 'user', content }], json: true });
  return validate(JSON.parse(c.content), form);
}

// AbilityWorks / AnatomyWorks validation: the AI proposes, the rules dispose.
export function validate(p, form) {
  const R = RULESETS[form.ruleset];
  const base = humanProfile();
  const abilities = (Array.isArray(p.abilities) ? p.abilities : [])
    .filter((a) => a && ABILITIES[a.tag]).slice(0, R.maxAbilities)
    .map((a) => ({ tag: a.tag, name: String(a.name || ABILITIES[a.tag].name).slice(0, 40), desc: String(a.desc || '').slice(0, 160) }));
  let mods = {};
  let total = 0;
  for (const [k, v] of Object.entries(p.skillMods || {})) {
    if (!SKILLS[k] || typeof v !== 'number') continue;
    let m = clamp(Math.round(v), -R.maxMod, R.maxMod);
    if (m > 0 && total + m > R.modTotal) m = Math.max(0, R.modTotal - total);
    if (m) { mods[k] = m; total += m; }
  }
  const grasp = (Array.isArray(p.grasp) ? p.grasp : []).filter((g) => GRASP.includes(g));
  const loco = (Array.isArray(p.locomotion) ? p.locomotion : []).filter((g) => LOCOMOTION.includes(g));
  const regions = (Array.isArray(p.regions) ? p.regions : []).map((r) => String(r).slice(0, 20)).slice(0, 5);
  while (regions.length < 5) regions.push(base.anatomy.regions[regions.length]);
  const heightCm = clamp(Math.round(form.heightCm) || 170, 5, 2000);
  return {
    species: String(p.species || 'Unknown').slice(0, 40),
    summary: String(p.summary || '').slice(0, 200),
    appearance: String(p.appearance || form.description).slice(0, 400),
    personality: String(p.personality || '').slice(0, 200),
    description: form.description.slice(0, 1200),
    biology: BIOLOGY[form.biology] ? form.biology : 'organic',
    origin: ORIGINS[form.origin] ? form.origin : 'unknown',
    heightCm, size: sizeFromHeight(heightCm),
    anatomy: {
      archetype: pick(p.archetype, ARCHETYPES, 'other'),
      limbs: String(p.limbs || '').slice(0, 80),
      grasp: grasp.length ? grasp : ['none'],
      locomotion: loco.length ? loco : ['walk'],
      senses: (Array.isArray(p.senses) ? p.senses : ['sight']).map((s) => String(s).slice(0, 24)).slice(0, 6),
      regions,
    },
    abilities,
    limitations: (Array.isArray(p.limitations) ? p.limitations : []).map((s) => String(s).slice(0, 120)).slice(0, 4),
    skillMods: mods,
    naturalWeapon: p.naturalWeapon?.name ? { name: String(p.naturalWeapon.name).slice(0, 24), power: clamp(p.naturalWeapon.power | 0, 1, 3) } : null,
    selfViewText: String(p.selfView || '').slice(0, 200),
    ruleset: form.ruleset, refUrl: form.refUrl || null, portrait: null, selfView: null,
  };
}

export async function exampleCharacter() {
  const c = await websim.chat.completions.create({
    messages: [{ role: 'system', content: `Invent one surprising, charming original character who ended up in the Backrooms. Vary wildly between calls: robots, living objects, anthro animals, ghosts, slimes, small creatures, odd entities, sometimes a human with an unusual life. Seed ${Math.random().toString(36).slice(2, 7)}.
JSON only: {"name": string, "description": string (species, look, personality, anatomy — 2-3 sentences), "heightCm": number, "biology": "organic"|"mechanical"|"spectral"|"amorphous", "origin": ${Object.keys(ORIGINS).map((k) => `"${k}"`).join('|')}, "abilities": string (one sentence of strengths and weaknesses)}` }],
    json: true,
  });
  return JSON.parse(c.content);
}

async function toDataUrl(url) {
  const b = await (await fetch(url)).blob();
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
}

// AvatarWorks: a portrait and a first-person self-view of the character's own body.
export async function generateAvatar(profile) {
  const ref = profile.refUrl ? [{ url: await toDataUrl(profile.refUrl).catch(() => null) }].filter((x) => x.url) : undefined;
  const desc = `${profile.species}. ${profile.appearance}`;
  const [portrait, self] = await Promise.allSettled([
    websim.imageGen({ prompt: `Gritty realistic portrait of ${desc}. Head and shoulders, dim fluorescent lighting, muted colors, film grain, dark plain background.`, aspect_ratio: '4:5', image_inputs: ref }),
    websim.imageGen({ prompt: `First-person point of view looking down at my own body: ${profile.selfViewText || desc}. Only the body parts/limbs visible at the bottom of the frame, realistic photo, dim fluorescent light, plain white background.`, aspect_ratio: '16:9', transparent: true, image_inputs: ref }),
  ]);
  return { portrait: portrait.value?.url || null, selfView: self.value?.url || null };
}
