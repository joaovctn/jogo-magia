// Missões diárias (3) e semanais (3). São sorteadas com a data como "semente": todo mundo que
// @imports-begin
import { meta, saveMeta } from './talents.js';
import { statHooks, stats2 } from './stats.js';
import { toast } from './achievements.js';
import { $ } from '../core/util.js';
import { sound } from '../core/audio.js';
// @imports-end
// joga no mesmo dia recebe as mesmas, e elas trocam sozinhas à meia-noite / na segunda-feira.
// O progresso é a diferença entre a estatística agora e o valor dela quando a missão começou.
const DAILY = [
  { key: 'kills', goal: 40, text: 'Derrote 40 inimigos' }, { key: 'kill_slime', goal: 8, text: 'Derrote 8 gosmas' },
  { key: 'kill_knight', goal: 15, text: 'Derrote 15 cavaleiros' }, { key: 'combos', goal: 3, text: 'Faça 3 combos de magia' },
  { key: 'wavesWon', goal: 5, text: 'Vença 5 ondas' }, { key: 'flawless', goal: 1, text: 'Vença uma onda sem tomar dano' },
  { key: 'casts', goal: 60, text: 'Lance 60 magias' }, { key: 'kill_warden', goal: 4, text: 'Estoure 4 guardiões' }, { key: 'chests', goal: 2, text: 'Abra 2 baús' }
];
const WEEKLY = [
  { key: 'kills', goal: 300, text: 'Derrote 300 inimigos' }, { key: 'bosses', goal: 2, text: 'Derrote 2 chefes' },
  { key: 'wavesWon', goal: 40, text: 'Vença 40 ondas' }, { key: 'dawns', goal: 1, text: 'Sobreviva a uma noite inteira' },
  { key: 'flawless', goal: 5, text: 'Vença 5 ondas sem tomar dano' }, { key: 'kill_necro', goal: 10, text: 'Derrote 10 necromantes' }
];
// Mural da vila: 2 pedidos por dia, cada um feito por um morador, usando os inimigos e sistemas novos
const VILLAGE = [
  { key: 'kill_bat', goal: 15, who: 'Dona Marta', text: 'Os morcegos assustam as galinhas! Derrote 15 morcegos' },
  { key: 'kill_mimic', goal: 1, who: 'Ferreiro Bento', text: 'Um baú mordeu meu aprendiz! Derrote um mímico' },
  { key: 'kill_specter', goal: 3, who: 'Irmã Clara', text: 'Fantasmas rondam o cemitério. Derrote 3 cavaleiros espectrais' },
  { key: 'elites', goal: 2, who: 'Capitão Rui', text: 'Inimigos de elite estão liderando ataques. Derrote 2' },
  { key: 'kill_efire', goal: 2, who: 'Padeiro Tito', text: 'Um elemental de fogo queimou meu forno! Derrote 2' },
  { key: 'kill_eice', goal: 2, who: 'Pescador Zé', text: 'O lago congelou fora de época. Derrote 2 elementais de gelo' },
  { key: 'kill_estorm', goal: 2, who: 'Moleiro Davi', text: 'Raios quebraram as pás do moinho. Derrote 2 elementais de tempestade' },
  { key: 'mimics', goal: 1, who: 'Velha Inês', text: 'Abra baús até achar um mímico. Eu juro que eles existem!' },
  { key: 'combos', goal: 4, who: 'Aprendiz Lia', text: 'Quero ver magia de verdade! Faça 4 combos' },
  { key: 'perfectDodges', goal: 3, who: 'Capitão Rui', text: 'Ensine meus guardas a desviar: faça 3 esquivas perfeitas' },
  { key: 'weakHits', goal: 8, who: 'Caçador Breno', text: 'Todo monstro grande tem um ponto fraco. Acerte 8 vezes num ponto fraco' },
  { key: 'arcaneChains', goal: 2, who: 'Aprendiz Lia', text: 'Misture três elementos no mesmo inimigo! Faça 2 correntes arcanas' },
  { key: 'herbs', goal: 9, who: 'Curandeira Rosa', text: 'Meu estoque de ervas acabou. Colete 9 ervas brilhantes' },
  { key: 'brewed', goal: 2, who: 'Curandeira Rosa', text: 'Quero ver se você aprendeu. Prepare 2 poções' }
];
const R_DAY = 8, R_WEEK = 30;
export const R_VILLAGE = 12;
// entregar o pedido em pessoa (world/village2.js): mesma recompensa do mural
export function claimVillage(i) { ensure(); const m = meta.quests.village[i]; if (!m || m.claimed || progress(m) < m.goal) return false; m.claimed = true; meta.crystals += R_VILLAGE; saveMeta(); sound.perk(); return true; }
export const villageRequests = () => { ensure(); return meta.quests.village; };
// sorteio determinístico: mesma semente → mesma escolha
const pick = (list, n, seed) => { const a = [...list], out = []; let s = seed; while (out.length < n) { s = (s * 9301 + 49297) % 233280; out.push(a.splice(Math.floor(s / 233280 * a.length), 1)[0]); } return out; };
const dayKey = () => { const d = new Date(); return d.getFullYear() * 1000 + Math.floor((d - new Date(d.getFullYear(), 0, 1)) / 864e5); };
const weekKey = () => Math.floor((Date.now() / 864e5 + 3) / 7); // semanas começando na segunda
meta.quests ??= {};
function ensure() {
  const q = meta.quests, dk = dayKey(), wk = weekKey();
  if (q.day !== dk) { q.day = dk; q.daily = pick(DAILY, 3, dk).map(m => ({ ...m, base: stats2[m.key] || 0, claimed: false })); q.village = null; }
  if (!q.village) q.village = pick(VILLAGE, 2, dk * 3 + 1).map(m => ({ ...m, base: stats2[m.key] || 0, claimed: false }));
  if (q.week !== wk) { q.week = wk; q.weekly = pick(WEEKLY, 3, wk * 7).map(m => ({ ...m, base: stats2[m.key] || 0, claimed: false })); }
}
export const progress = m => Math.min(m.goal, (stats2[m.key] || 0) - m.base);
export function initQuests() { ensure(); saveMeta(); }
// avisa quando uma missão fica pronta
statHooks.push(k => {
  ensure();
  for (const m of [...meta.quests.daily, ...meta.quests.weekly, ...meta.quests.village]) if (m.key === k && !m.ready && progress(m) >= m.goal) { m.ready = true; toast('📋 Missão cumprida!', m.text + ' — resgate no menu'); }
});
export function renderQuests() {
  ensure();
  const row = (m, list, i, rw) => { const p = progress(m), done = p >= m.goal;
    return `<div class="quest ${done ? 'done' : ''}"><span>${m.text}</span><div class="bar"><i style="width:${p / m.goal * 100}%"></i></div><small>${p}/${m.goal}</small>${m.claimed ? '✅' : `<button data-l="${list}" data-i="${i}" ${done ? '' : 'disabled'}>${rw} 💎</button>`}</div>`; };
  $('questlist').innerHTML = '<h3>Hoje</h3>' + meta.quests.daily.map((m, i) => row(m, 'daily', i, R_DAY)).join('') + '<h3>Esta semana</h3>' + meta.quests.weekly.map((m, i) => row(m, 'weekly', i, R_WEEK)).join('')
    + '<h3>🪧 Mural da vila</h3>' + meta.quests.village.map((m, i) => row({ ...m, text: `<b>${m.who}:</b> ${m.text}` }, 'village', i, R_VILLAGE)).join('');
  for (const b of $('questlist').querySelectorAll('button[data-l]')) b.onclick = () => {
    const m = meta.quests[b.dataset.l][+b.dataset.i];
    if (m.claimed || progress(m) < m.goal) return;
    m.claimed = true; meta.crystals += { daily: R_DAY, weekly: R_WEEK, village: R_VILLAGE }[b.dataset.l]; saveMeta(); sound.perk(); renderQuests();
  };
}
