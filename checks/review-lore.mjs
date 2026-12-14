import { CONTINUITY, SOURCES } from '../js/data/lore.js';

const reviewed = [...CONTINUITY.sources, ...CONTINUITY.inGameReferences];
const results = await Promise.allSettled(reviewed.map(async (id) => {
  const { url, revision, title } = SOURCES[id];
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const html = await response.text();
  const latest = Number(/page revision:\s*(\d+)/i.exec(html)?.[1]);
  if (!latest) throw new Error('Could not read article revision');
  return latest === revision ? `${title} — r${revision}` : `${title} — review upstream r${latest} against pinned r${revision}`;
}));
results.forEach((result, i) => {
  if (result.status === 'fulfilled') console.log(result.value);
  else { console.error(`${reviewed[i]} — ${result.reason.message}`); process.exitCode = 1; }
});
