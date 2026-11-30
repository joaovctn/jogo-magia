// Visual do mago: comprado com cristais, não muda o poder (só a aparência).
// @imports-begin
import { meta, saveMeta } from './talents.js';
import { handMats } from '../hand/handmesh.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { $ } from '../core/util.js';
// @imports-end
export const COSMETICS = {
  sleeve: { name: 'Manga', items: [
    { id: 'roxo', label: 'Roxo arcano', color: '#7c3aed', price: 0, keepTexture: true }, { id: 'carmesim', label: 'Carmesim', color: '#b91c1c', price: 8 },
    { id: 'esmeralda', label: 'Esmeralda', color: '#047857', price: 8 }, { id: 'noite', label: 'Meia-noite', color: '#1e293b', price: 10 },
    { id: 'ouro', label: 'Dourado', color: '#ca8a04', price: 15 }, { id: 'neve', label: 'Branco neve', color: '#e2e8f0', price: 15 }] },
  rune: { name: 'Runas do bracelete', items: [
    { id: 'arcano', label: 'Arcano', glow: [1.5, .8, 4], price: 0 }, { id: 'fogo', label: 'Fogo', glow: [4, 1.4, .3], price: 10 },
    { id: 'gelo', label: 'Gelo', glow: [.8, 2.6, 4], price: 10 }, { id: 'natureza', label: 'Natureza', glow: [1, 4, 1.2], price: 10 },
    { id: 'sombra', label: 'Sombra', glow: [2.5, .2, 1.5], price: 20 }] },
  trail: { name: 'Rastro das runas', items: [
    { id: 'ouro', label: 'Ouro', c1: '#f59e0b88', c2: '#fef3c7', glow: '#fbbf24', price: 0 }, { id: 'ceu', label: 'Céu', c1: '#38bdf888', c2: '#e0f2fe', glow: '#38bdf8', price: 8 },
    { id: 'veneno', label: 'Veneno', c1: '#22c55e88', c2: '#dcfce7', glow: '#22c55e', price: 8 }, { id: 'rosa', label: 'Rosa', c1: '#ec489988', c2: '#fce7f3', glow: '#ec4899', price: 12 }] }
};
meta.cos ??= { owned: [], sleeve: 'roxo', rune: 'arcano', trail: 'ouro' }; // itens de preço 0 já são seus
export const cos = meta.cos;
export const cosItem = slot => COSMETICS[slot].items.find(i => i.id === cos[slot]) || COSMETICS[slot].items[0];
export function applyCosmetics() {
  const sl = cosItem('sleeve'); // a cor padrão usa a textura original; as outras pintam o tecido
  if (!handMats.clothMap) handMats.clothMap = handMats.cloth.map;
  handMats.cloth.map = sl.keepTexture ? handMats.clothMap : null; handMats.cloth.color.set(sl.keepTexture ? '#ffffff' : sl.color); handMats.cloth.needsUpdate = true;
  handMats.rune.color.setRGB(...cosItem('rune').glow);
}
export function buyOrWear(slot, id) {
  const it = COSMETICS[slot].items.find(i => i.id === id), key = slot + ':' + id, owned = cos.owned.includes(key) || it.price === 0;
  if (!owned) { if (meta.crystals < it.price) { banner('Cristais insuficientes', 1.5); return; } meta.crystals -= it.price; cos.owned.push(key); sound.perk(); }
  cos[slot] = id; saveMeta(); applyCosmetics();
}
export function renderCosmetics() {
  $('coscrystals').textContent = `💎 ${meta.crystals} cristais`;
  $('coslist').innerHTML = Object.entries(COSMETICS).map(([slot, S2]) => `<h3>${S2.name}</h3><div class="cosrow">` + S2.items.map(it => {
    const owned = it.price === 0 || cos.owned.includes(slot + ':' + it.id), on = cos[slot] === it.id;
    const sw = it.color || (Array.isArray(it.glow) ? `rgb(${it.glow.map(v => Math.min(255, v * 60)).join(',')})` : it.glow);
    return `<button class="cos ${on ? 'on' : ''}" data-slot="${slot}" data-id="${it.id}"><i style="background:${sw}"></i>${it.label}<small>${on ? 'usando' : owned ? 'usar' : '💎 ' + it.price}</small></button>`;
  }).join('') + '</div>').join('');
  for (const b of $('coslist').querySelectorAll('.cos')) b.onclick = () => { buyOrWear(b.dataset.slot, b.dataset.id); renderCosmetics(); };
}
