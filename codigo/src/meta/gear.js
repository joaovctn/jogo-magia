// Equipamento: cajado, anel e capa. Caem dos inimigos com atributos sorteados e raridade.
// @imports-begin
import { meta, saveMeta } from './talents.js';
import { S, mods, stats } from '../state.js';
import { handMats } from '../hand/handmesh.js';
import { coop, coopSend } from '../net/coop.js';
import { toast } from './achievements.js';
import { sound } from '../core/audio.js';
import { $ } from '../core/util.js';
// @imports-end
//   cajado → dano das magias      anel → mana (custo menor / recupera mais)      capa → vida e defesa
// A capa muda a cor da manga do seu braço (e do mago que seu amigo vê no cooperativo);
// o anel muda o metal dos anéis da mão.
export const RARITY = [
  { id: 'comum', name: 'Comum', color: '#cbd5e1', mul: 1, sell: 2, w: 70 },
  { id: 'raro', name: 'Raro', color: '#60a5fa', mul: 1.8, sell: 5, w: 25 },
  { id: 'epico', name: 'Épico', color: '#c084fc', mul: 2.8, sell: 12, w: 5 }
];
const NAMES = {
  staff: ['Cajado de Carvalho', 'Bastão Rúnico', 'Cetro Estelar'],
  ring: ['Anel de Prata', 'Anel do Fluxo', 'Anel do Arquimago'],
  cloak: ['Capa de Viajante', 'Manto do Crepúsculo', 'Manto do Dragão']
};
const CLOAKS = ['#2f5a3a', '#3b2a6b', '#7c2d12', '#1e3a8a', '#4a044e', '#0f766e'];
const RINGS = [['#c8ccd4', .2], ['#e0a93b', .25], ['#e11d48', .3]];
export const SLOT = { staff: '🪄', ring: '💍', cloak: '🧥' };
meta.inv ??= []; meta.eq ??= { staff: null, ring: null, cloak: null };

export function rollItem(slot, forceRare = 0) {
  slot ??= ['staff', 'ring', 'cloak'][Math.floor(Math.random() * 3)];
  let r = Math.random() * 100, ri = 0; for (; ri < 2 && r > RARITY[ri].w; ri++) r -= RARITY[ri].w;
  ri = Math.max(ri, forceRare);
  const R = RARITY[ri], v = +(R.mul * (.8 + Math.random() * .4)).toFixed(2);
  const it = { id: Math.random().toString(36).slice(2, 9), slot, rar: ri, name: NAMES[slot][ri], v };
  if (slot === 'cloak') it.color = CLOAKS[Math.floor(Math.random() * CLOAKS.length)];
  return it;
}
export const describe = it => it.slot === 'staff' ? `+${Math.round(it.v * 8)}% dano` : it.slot === 'ring' ? `−${Math.round(it.v * 6)}% custo · +${Math.round(it.v * 10)}% mana/s` : `+${Math.round(it.v * 12)} vida · −${Math.round(it.v * 5)}% dano sofrido`;

// chamado no começo de cada partida (depois de talentos e evoluções)
export function applyGear() {
  const e = meta.eq;
  if (e.staff) mods.dmg *= 1 + e.staff.v * .08;
  if (e.ring) { mods.cost *= 1 - e.ring.v * .06; mods.manaRegen *= 1 + e.ring.v * .1; }
  if (e.cloak) { stats.maxHp += Math.round(e.cloak.v * 12); stats.hp = stats.maxHp; mods.armor = (mods.armor || 1) * (1 - e.cloak.v * .05); }
  gearLook();
}
export function gearLook() {
  const e = meta.eq;
  if (e.cloak) { handMats.cloth.color.set(e.cloak.color); handMats.cloth.needsUpdate = true; }
  const [c, rough] = RINGS[e.ring ? e.ring.rar : 1]; handMats.ring.color.set(c); handMats.ring.roughness = rough;
  if (coop.on) shareGear();
}
export function shareGear() { try { coopSend({ gear: meta.eq.cloak?.color || '#7c2d12' }); } catch { /* sem conexão */ } }

// queda: 5% por inimigo comum, sempre nos chefes (pelo menos raro)
export function gearDrop(e) {
  if (!(S.mode === 'battle' || S.mode === 'story' || S.dungeon)) return;
  const boss = e.huge || e.regionBoss || e.elite || e.type === 'mimic'; // chefes, elites e mímicos: item garantido (pelo menos raro)
  if (!boss && Math.random() > .05) return;
  if (meta.inv.length >= 24) return;
  const it = rollItem(null, boss ? 1 : 0); meta.inv.push(it); saveMeta();
  toast(`${SLOT[it.slot]} ${it.name}`, `${RARITY[it.rar].name} · ${describe(it)}`); sound.pickup();
}

export function renderGear() {
  const e = meta.eq, cell = (it, act) => it ? `<button class="gear r${it.rar}" data-act="${act}" data-id="${it.id}"><big>${SLOT[it.slot]}</big><b>${it.name}</b><small>${describe(it)}</small></button>` : '';
  $('gearslots').innerHTML = Object.keys(SLOT).map(s => e[s] ? cell(e[s], 'off') : `<div class="gear empty"><big>${SLOT[s]}</big><small>vazio</small></div>`).join('');
  $('gearinv').innerHTML = meta.inv.length ? meta.inv.map(it => `<div class="ginv">${cell(it, 'on')}<button class="alt sell" data-id="${it.id}">vender ${RARITY[it.rar].sell} 💎</button></div>`).join('') : '<p class="small">Derrote inimigos no modo batalha para encontrar itens (chefes sempre deixam um).</p>';
  for (const b of document.querySelectorAll('#gearov [data-act]')) b.onclick = () => {
    if (b.dataset.act === 'on') { const i = meta.inv.findIndex(x => x.id === b.dataset.id), it = meta.inv[i]; meta.inv.splice(i, 1); if (e[it.slot]) meta.inv.push(e[it.slot]); e[it.slot] = it; }
    else { const it = Object.values(e).find(x => x?.id === b.dataset.id); e[it.slot] = null; meta.inv.push(it); }
    saveMeta(); gearLook(); renderGear();
  };
  for (const b of document.querySelectorAll('#gearov .sell')) b.onclick = () => { const i = meta.inv.findIndex(x => x.id === b.dataset.id); meta.crystals += RARITY[meta.inv[i].rar].sell; meta.inv.splice(i, 1); saveMeta(); renderGear(); };
}
