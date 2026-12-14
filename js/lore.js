import { CONNECTIONS, CONTINUITY, ITEM_LORE, LEVEL_PROFILES, NPC_LORE, SOURCES, WIKIDOT } from './data/lore.js';

export const ENTRIES = Object.fromEntries([
  ...Object.entries(WIKIDOT).filter(([, e]) => CONTINUITY.sources.includes(e.source))
    .map(([id, e]) => [id, { ...e, id, layer: 'wikidot' }]),
  ...Object.entries(CONTINUITY.entries).map(([id, e]) => [id, { ...e, id }]),
]);
export const EVIDENCE = { rumored: 1, observed: 2, verified: 3 };
export const LABELS = { wikidot: 'Wikidot source', game: 'Game continuity', procedural: 'Original world', player: 'Personal account', rumor: 'Unverified rumor' };

const concepts = {
  architecture: 'architecture room corridor space layout tunnel wall window building geometry spatial halls maze furniture',
  lighting: 'lighting light dark lamp fixture electricity buzz fluorescent circuit dusk blackout power wiring',
  supplies: 'supplies resource food drink bottle water salvage stock provisions rations hydration',
  isolation: 'isolation alone lonely company companion meeting friend survivor multiplayer chat',
  traversal: 'traversal travel exit escape entrance gateway threshold path route leave return connection transition portal get out',
  creatures: 'creature enemy monster entity mimic behavior beast wildlife hostile',
  factions: 'factions organization group base settlement trader merchant researchers patrol',
};
const tokens = (value) => [...new Set(String(value).toLowerCase().match(/[a-z0-9]+/g) || [])];
const stop = new Set(tokens('a an the to is it its and or of in on by for about do does what where which how can any i there me know tell share are this you level'));
const index = Object.values(ENTRIES).map((entry) => ({
  entry, keywords: new Set(tokens([entry.title, entry.terms, entry.category, entry.observation, entry.finding].join(' '))),
  title: new Set(tokens([entry.title, entry.terms].join(' '))),
}));
const conceptsFor = (words) => Object.entries(concepts).filter(([, aliases]) => tokens(aliases).some((w) => words.includes(w))).map(([id]) => id);

export function searchLore(query, { pool = null, anchors = [], limit = 5, related = true } = {}) {
  const input = String(query || '').trim().toLowerCase();
  const words = tokens(input).filter((w) => !stop.has(w));
  const meanings = conceptsFor(words);
  const neighbors = new Set(related ? anchors.flatMap((id) => ENTRIES[id]?.related || []) : []);
  const hasLevel = /\blevel\s+(\d+)\b/g;
  const levels = [...input.matchAll(hasLevel)].map((match) => match[1]);
  return index.filter(({ entry }) => !pool || pool.includes(entry.id)).map(({ entry, keywords, title }) => {
    const levelName = /^Level (\d+)\b/.exec(entry.title)?.[1];
    const matches = words.reduce((n, word) => n + (title.has(word) ? 4 : keywords.has(word) ? 1 : 0), 0);
    const semantic = (entry.concepts || []).filter((concept) => meanings.includes(concept)).length * 2;
    const exact = input && (input.includes(entry.title.toLowerCase()) || levels.includes(levelName)) ? 12 : 0;
    const contextual = anchors.includes(entry.id) ? 3 : neighbors.has(entry.id) ? 1 : 0;
    return { entry, score: exact + matches + semantic + contextual };
  }).filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit).map(({ entry }) => entry);
}

export const levelProfile = (loc) => LEVEL_PROFILES[loc?.level];
export const isIsolated = (loc) => !!levelProfile(loc)?.isolated && !loc?.isolationException;

export function traversal(locations, from, exit) {
  const start = locations[from], end = locations[exit.to];
  if (!start || !end) return null;
  if (start.level === end.level) return { layer: 'procedural' };
  return CONNECTIONS.find((edge) => edge.rooms?.[0] === from && edge.rooms[1] === exit.to && edge.dir === exit.dir) || null;
}

export function allowsEncounter(loc, entity) {
  return !isIsolated(loc) && Object.hasOwn(levelProfile(loc)?.encounterRules || {}, entity);
}

export function loreContext(query, loc, options = {}) {
  const { npc, entity, modes = {} } = options;
  const known = npc ? NPC_LORE[npc] || {} : null;
  const anchors = npc ? [] : [levelProfile(loc)?.entry, ...(loc?.lore || []), entity].filter(Boolean);
  const pool = known ? Object.keys(known) : options.pool;
  const selected = searchLore(query, { pool, anchors, limit: npc ? 3 : 5, related: !npc });
  const entries = selected.map((e) => {
    const state = e.layer === 'rumor' || known?.[e.id] === 'rumored' ? 'rumored'
      : known ? known[e.id] === 'verified' && modes[e.id] === 'verified' ? 'verified' : 'observed'
      : modes[e.id];
    const detail = state === 'verified' ? e.finding : state ? e.observation : '';
    return detail ? { topic: e.title, status: state, layer: LABELS[e.layer], reference: e.source, detail } : null;
  }).filter(Boolean);
  const physical = npc ? { isolated: isIsolated(loc) } : {
    isolated: isIsolated(loc), spatialRule: levelProfile(loc)?.spatial,
    architecture: levelProfile(loc)?.architecture,
    approvedEntities: Object.keys(levelProfile(loc)?.encounterRules || {}),
  };
  return JSON.stringify({ continuity: CONTINUITY.id, release: CONTINUITY.release, physical, entries });
}

export function validateLore(locations, entities, items, layouts, skills) {
  const errors = [];
  for (const source of [...CONTINUITY.sources, ...CONTINUITY.inGameReferences]) {
    if (!SOURCES[source]?.revision || !SOURCES[source]?.license) errors.push(`Incomplete source metadata for ${source}`);
  }
  for (const conflict of CONTINUITY.conflicts) {
    if (!CONTINUITY.sources.includes(conflict.adopted) || !SOURCES[conflict.other] || !conflict.decision) errors.push(`Unresolved source conflict: ${conflict.topic}`);
  }
  for (const [npc, access] of Object.entries(NPC_LORE)) {
    for (const [id, state] of Object.entries(access)) {
      if (!ENTRIES[id] || !EVIDENCE[state]) errors.push(`Unknown NPC lore for ${npc}: ${id} (${state})`);
    }
  }
  for (const e of Object.values(ENTRIES)) {
    if (e.layer === 'wikidot' && (!SOURCES[e.source]?.url.startsWith('https://backrooms-wiki.wikidot.com/') || !SOURCES[e.source]?.revision)) errors.push(`Unpinned source for ${e.id}`);
    for (const id of e.related || []) if (!ENTRIES[id]) errors.push(`Unknown reference ${e.id} → ${id}`);
    if (skills && !skills[e.skill]) errors.push(`Unknown lore skill for ${e.id}: ${e.skill}`);
  }
  for (const [id, loc] of Object.entries(locations)) {
    if (!levelProfile(loc)) errors.push(`Missing generation profile for ${id}`);
    if (loc.isolationException && (ENTRIES[loc.isolationException]?.category !== 'sublevel' || loc.isolationException !== 'manila')) errors.push(`Unsupported isolation exception in ${id}`);
    if (isIsolated(loc) && loc.npcs?.length) errors.push(`NPC placement violates isolation in ${id}: ${loc.npcs.join(', ')}`);
    for (const topic of loc.lore || []) if (!ENTRIES[topic]) errors.push(`Unknown field topic ${topic} in ${id}`);
    for (const e of loc.exits) if (!traversal(locations, id, e)) errors.push(`Unsupported traversal ${id} → ${e.to}`);
    const encounters = [loc.encounter?.entity];
    for (const obj of loc.objects) for (const act of Object.values(obj.actions || {})) {
      for (const outcome of [act.ok, act.fail]) {
        encounters.push(outcome?.combat, outcome?.combatChance?.entity);
        for (const topic of outcome?.lore || []) if (!ENTRIES[topic]) errors.push(`Unknown field topic ${topic} in ${id} / ${obj.id}`);
      }
    }
    for (const entity of encounters.filter(Boolean)) {
      if (!entities[entity] || !allowsEncounter(loc, entity)) errors.push(`Invalid encounter ${entity} in ${id}`);
    }
    if (layouts) {
      const layout = layouts[id];
      if (!layout) { errors.push(`Missing 3D layout for ${id}`); continue; }
      for (const e of loc.exits) {
        const anchor = layout.exits[e.dir];
        if (!anchor) { errors.push(`Missing 3D exit ${id} / ${e.dir}`); continue; }
        const [side, offset] = anchor;
        const span = side === 'N' || side === 'S' ? layout.w : layout.d;
        if (!['N', 'S', 'E', 'W'].includes(side) || Math.abs(offset) + 0.7 >= span / 2) errors.push(`Exit does not fit its wall: ${id} / ${e.dir}`);
      }
      for (const obj of loc.objects) if (!layout.objects?.[obj.id]) errors.push(`Missing 3D object ${id} / ${obj.id}`);
      for (const npc of Object.keys(layout.npcs || {})) if (!loc.npcs?.includes(npc)) errors.push(`Invalid 3D NPC anchor ${id} / ${npc}`);
      for (const npc of loc.npcs || []) if (!layout.npcs?.[npc]) errors.push(`Missing 3D NPC anchor ${id} / ${npc}`);
    }
  }
  for (const edge of CONNECTIONS) {
    if (!ENTRIES[edge.entry] || ENTRIES[edge.entry].layer !== edge.layer) errors.push(`Unsupported route reference ${edge.entry}`);
    if (!edge.rooms) continue;
    const [a, b] = edge.rooms.map((id) => locations[id]);
    const exit = a?.exits.find((e) => e.dir === edge.dir && e.to === edge.rooms[1]);
    const needs = [exit?.needs || []].flat();
    if (!exit || a.level !== edge.from || b?.level !== edge.to ||
      (edge.requires && !needs.some((condition) => condition.flag === edge.requires))) errors.push(`Route conditions disagree for ${edge.entry} (${edge.dir})`);
  }
  for (const [id, item] of Object.entries(items)) {
    if (!item.lore) continue;
    const approval = ITEM_LORE[id];
    if (!ENTRIES[item.lore] || approval?.entry !== item.lore || JSON.stringify(approval.use) !== JSON.stringify(item.use)) {
      errors.push(`Unsupported object properties for ${id}`);
    }
  }
  return errors;
}
