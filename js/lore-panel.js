import { S, skill } from './rpg.js';
import { SKILLS } from './data/rules.js';
import { CONTINUITY, LICENSE, SOURCES } from './data/lore.js';
import { ENTRIES, LABELS, searchLore } from './lore.js';

const categories = {
  level: 'Levels', sublevel: 'Sublevels', entity: 'Entities', object: 'Objects', phenomenon: 'Phenomena',
  group: 'Groups', poi: 'Places', entrance: 'Entrances', exit: 'Exits', tale: 'Tales', canon: 'Continuity',
};
const states = { rumored: 'Rumored', observed: 'Discovered', verified: 'Researched' };
const esc = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const filters = { category: '', query: '' };

function card(entry) {
  const evidence = S.lore.evidence[entry.id];
  const source = SOURCES[evidence.source];
  const inRelease = evidence.source === (entry.source || null);
  const knownLinks = (entry.related || []).filter((id) => S.lore.evidence[id]).map((id) => ENTRIES[id].title);
  return `<article class="lore-card">
    <header><h4>${esc(entry.title)}</h4><span class="lore-status">${states[evidence.state]}</span></header>
    <div class="lore-meta">${LABELS[entry.layer]} · ${esc(evidence.via)}${S.lore.photos[entry.id] ? ' · Photographed' : ''}</div>
    <p>${esc(evidence.state === 'verified' && inRelease ? entry.finding : entry.observation)}</p>
    ${knownLinks.length ? `<p class="lore-meta">Related · ${esc(knownLinks.join(' · '))}</p>` : ''}
    <footer>${evidence.state === 'observed' ? `<button data-research="${entry.id}">Research <span>[${SKILLS[entry.skill][0]} ${skill(entry.skill)}/${entry.dc}]</span></button>` : ''}
      ${source ? `<a href="${source.url}" target="_blank" rel="noopener noreferrer">Source · r${source.revision}</a>` : ''}
    </footer>
  </article>`;
}

export function databaseResults() {
  const known = Object.values(ENTRIES).filter((e) => S.lore.evidence[e.id] && (!filters.category || e.category === filters.category));
  const results = filters.query.trim()
    ? searchLore(filters.query, { pool: known.map((e) => e.id), limit: known.length, related: false })
    : known;
  return results.length ? results.map(card).join('') : '<p class="dim small">No matching records in your field archive.</p>';
}

export function updateDatabase(target) {
  if (target.id === 'lore-search') filters.query = target.value;
  else if (target.id === 'lore-category') filters.category = target.value;
  else return;
  document.querySelector('#lore-results').innerHTML = databaseResults();
}

export function databasePanel() {
  const options = Object.entries(categories).map(([id, label]) => `<option value="${id}" ${filters.category === id ? 'selected' : ''}>${label}</option>`).join('');
  const credit = (id) => {
    const source = SOURCES[id];
    return `<li><a href="${source.url}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a> · ${esc(source.authors)} · r${source.revision}${source.status ? ` · ${esc(source.status)}` : ''}</li>`;
  };
  const credits = CONTINUITY.sources.map(credit).join('');
  const references = CONTINUITY.inGameReferences.map(credit).join('');
  return `<div class="lore-panel">
    <h3>Wanderer’s Database</h3>
    <div class="lore-tools">
      <input id="lore-search" type="search" aria-label="Search discovered lore" placeholder="Search discoveries" value="${esc(filters.query)}" />
      <select id="lore-category" aria-label="Lore category"><option value="">All categories</option>${options}</select>
    </div>
    <div id="lore-feedback" role="status" class="small"></div>
    <div id="lore-results">${databaseResults()}</div>
    <details class="lore-details"><summary>Personal account</summary>
      <p>${esc(S.name)} · ${esc(S.profile.species)}. ${esc(S.profile.summary)}</p>
    </details>
    <details class="lore-details"><summary>Sources and credits · ${CONTINUITY.release}</summary>
      <p>Backrooms: Wanderer adapts the Backrooms Wiki and its authors under <a href="${LICENSE}" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a>. Backrooms-derived game content is shared under the same license. Article text has been paraphrased and adapted into game mechanics.</p>
      <ul>${credits}</ul>
      <h4>Other continuities and archives</h4><ul>${references}</ul>
      <h4>Continuity decisions</h4><ul>${CONTINUITY.conflicts.map(({ decision }) => `<li>${esc(decision)}</li>`).join('')}</ul>
      <a href="https://backrooms-wiki.wikidot.com/licensing-guide" target="_blank" rel="noopener noreferrer">Backrooms Wiki licensing guide</a>
    </details>
  </div>`;
}
