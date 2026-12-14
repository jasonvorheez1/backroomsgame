// Test room tools: a small developer panel shown only inside the test room. Everything goes through the same engine
// calls the game uses (combat, items, world flags, VisualWorks conditions) so what you test is what ships.
import { S, save, addItem } from './rpg.js';
import { hooks, warp } from './engine.js';
import { VW } from './visualworks/index.js';
import { AW } from './audioworks/index.js';

const $ = (s) => document.querySelector(s);
const cond = { wet: 0.2, flood: -99, frost: 0, smoke: 0, dust: 0.4 };
const ACTIONS = {
  hound: () => hooks.combat('hound'), skinstealer: () => hooks.combat('skinstealer'), smiler: () => hooks.combat('smiler'),
  kit: () => { for (const id of ['almond_water', 'first_aid', 'flare', 'multitool', 'copper_wire', 'battery_cell', 'canned_food']) addItem(id); S.scrip += 50; save(); hooks.refresh(); hooks.log('Test kit added.', 'fx'); },
  heal: () => { S.hp = 100; S.thirst = 0; S.sanity = 100; S.ap = 75; save(); hooks.refresh(); },
  wet: () => { cond.wet = cond.wet > 0.5 ? 0.1 : 0.9; VW.setConditions(cond); },
  flood: () => { cond.flood = cond.flood > -50 ? -99 : 0.25; VW.setConditions(cond); },
  frost: () => { cond.frost = cond.frost > 0.1 ? 0 : 0.9; VW.setConditions(cond); },
  smoke: () => { cond.smoke = cond.smoke > 0.1 ? 0 : 0.8; VW.setConditions(cond); },
  dust: () => { cond.dust = cond.dust > 0.6 ? 0.1 : 1; VW.setConditions(cond); },
  sound: () => AW.test(),
  leave: () => warp(S.lastLoc && S.lastLoc !== 'testroom' ? S.lastLoc : 'l0_hall'),
};

export function updateTestLab() {
  let el = $('#testlab');
  const inRoom = S?.loc === 'testroom';
  if (!inRoom) { el?.classList.add('hidden'); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'testlab';
    el.innerHTML = `<b>TEST ROOM</b><div>${[['hound', 'Hound'], ['skinstealer', 'Skin-Stealer'], ['smiler', 'Smiler'], ['kit', 'Item kit'], ['heal', 'Restore'], ['wet', 'Wet'], ['flood', 'Flood'], ['frost', 'Frost'], ['smoke', 'Smoke'], ['dust', 'Dust'], ['sound', 'Sound test'], ['leave', 'Leave']]
      .map(([k, l]) => `<button data-lab="${k}">${l}</button>`).join('')}</div>`;
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-lab]'); if (b) ACTIONS[b.dataset.lab]?.(); });
    document.body.append(el);
  }
  el.classList.remove('hidden');
}
export const testRoomToggle = () => (S.loc === 'testroom' ? ACTIONS.leave() : warp('testroom'));
