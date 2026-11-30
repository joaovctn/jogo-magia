// Conquistas: cada uma olha uma estatística. Quando passa da meta, desbloqueia e dá cristais.
// @imports-begin
import { earn } from './talents.js';
import { sound } from '../core/audio.js';
import { vibrate } from '../ui/feedback.js';
import { $ } from '../core/util.js';
import { statHooks, stats2 } from './stats.js';
import { esc } from '../ui/hud.js';
// @imports-end
export const ACHIEVEMENTS = [
  { id: 'k1', icon: '🗡️', name: 'Primeiro sangue', desc: 'Derrote 1 inimigo', stat: 'kills', goal: 1, reward: 2 },
  { id: 'k100', icon: '⚔️', name: 'Caçador', desc: 'Derrote 100 inimigos', stat: 'kills', goal: 100, reward: 5 },
  { id: 'k1000', icon: '☠️', name: 'Exterminador', desc: 'Derrote 1000 inimigos', stat: 'kills', goal: 1000, reward: 15 },
  { id: 'c50', icon: '✨', name: 'Aprendiz', desc: 'Lance 50 magias', stat: 'casts', goal: 50, reward: 2 },
  { id: 'c1000', icon: '🧙', name: 'Arquimago', desc: 'Lance 1000 magias', stat: 'casts', goal: 1000, reward: 10 },
  { id: 'co1', icon: '🌀', name: 'Combo!', desc: 'Faça um combo de magias', stat: 'combos', goal: 1, reward: 3 },
  { id: 'co25', icon: '💫', name: 'Mestre dos combos', desc: 'Faça 25 combos de magias', stat: 'combos', goal: 25, reward: 8 },
  { id: 'x10', icon: '🔥', name: 'Imparável', desc: 'Derrote 10 inimigos seguidos (combo x10)', stat: 'combo', goal: 10, reward: 6 },
  { id: 'w5', icon: '🛡️', name: 'Sobrevivente', desc: 'Chegue à onda 5', stat: 'waves', goal: 5, reward: 5 },
  { id: 'w10', icon: '🏰', name: 'Veterano', desc: 'Chegue à onda 10', stat: 'waves', goal: 10, reward: 10 },
  { id: 'w20', icon: '👑', name: 'Lenda', desc: 'Chegue à onda 20', stat: 'waves', goal: 20, reward: 25 },
  { id: 'b1', icon: '🗿', name: 'Matador de gigantes', desc: 'Derrote um chefe', stat: 'bosses', goal: 1, reward: 8 },
  { id: 'd1', icon: '🐉', name: 'Caçador de dragões', desc: 'Derrote o dragão', stat: 'dragons', goal: 1, reward: 15 },
  { id: 'ch5', icon: '🧰', name: 'Explorador', desc: 'Abra 5 baús', stat: 'chests', goal: 5, reward: 5 },
  { id: 'ch16', icon: '💎', name: 'Caça-tesouros', desc: 'Abra todos os 16 baús', stat: 'chests', goal: 16, reward: 20 },
  { id: 'sh3', icon: '⛩️', name: 'Peregrino', desc: 'Use santuários 3 vezes', stat: 'shrines', goal: 3, reward: 4 },
  { id: 'st1', icon: '📜', name: 'Herói da vila', desc: 'Complete a primeira missão', stat: 'story', goal: 1, reward: 5 },
  { id: 'st4', icon: '🏆', name: 'Salvador do reino', desc: 'Complete todas as missões', stat: 'story', goal: 4, reward: 20 },
  { id: 'fire', icon: '🌋', name: 'Incendiário', desc: 'Queime 100 pedaços de grama', stat: 'burned', goal: 100, reward: 5 },
  { id: 't1h', icon: '⏳', name: 'Dedicado', desc: 'Jogue por 1 hora no total', stat: 'time', goal: 3600, reward: 10 }
];
const got = new Set((() => { try { return JSON.parse(localStorage.getItem('reino-conq') || '[]'); } catch { return []; } })());
export const hasAch = id => got.has(id);
export const achCount = () => got.size;
function check(k) {
  for (const a of ACHIEVEMENTS) {
    if (a.stat !== k || got.has(a.id) || (stats2[k] || 0) < a.goal) continue;
    got.add(a.id); try { localStorage.setItem('reino-conq', JSON.stringify([...got])); } catch { /* ignora */ }
    const n = earn(0, a.reward);
    toast(`🏆 ${a.icon} ${a.name}`, `+${n} 💎`); sound.perk(); vibrate(90);
  }
}
statHooks.push(check);
// aviso no canto (não atrapalha o banner do meio da tela)
const queue = [];
export function toast(title, sub) {
  queue.push({ title, sub });
  if (queue.length === 1) showNext();
}
function showNext() {
  const el = $('toast'), q = queue[0]; if (!q) return;
  el.innerHTML = `<b>${esc(q.title)}</b><span>${esc(q.sub ?? "")}</span>`; // escapado: o placar ao vivo traz nomes digitados por outros jogadores (XSS) el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  setTimeout(() => { queue.shift(); showNext(); }, 3200);
}
export function renderAchievements() {
  const fmt = s => s >= 3600 ? `${(s / 3600).toFixed(1)} h` : `${Math.round(s / 60)} min`;
  const S2 = stats2;
  $('statgrid').innerHTML = [
    ['⚔️', 'Inimigos derrotados', S2.kills], ['✨', 'Magias lançadas', S2.casts], ['💫', 'Combos', S2.combos], ['🔥', 'Maior sequência', S2.combo || 0],
    ['🌊', 'Melhor onda', S2.waves], ['🗿', 'Chefes derrotados', S2.bosses], ['🧰', 'Baús abertos', `${S2.chests}/16`], ['🎮', 'Partidas', S2.games],
    ['⏳', 'Tempo de jogo', fmt(S2.time)], ['🏅', 'Conquistas', `${got.size}/${ACHIEVEMENTS.length}`]
  ].map(([i, n, v]) => `<div class="stat"><span>${i}</span><b>${v}</b><small>${n}</small></div>`).join('');
  $('achlist').innerHTML = ACHIEVEMENTS.map(a => {
    const v = Math.min(a.goal, stats2[a.stat] || 0), ok = got.has(a.id);
    return `<div class="card ach ${ok ? 'ok' : ''}"><b>${a.icon} ${a.name} <small>+${a.reward} 💎</small></b><span>${a.desc}</span><div class="bar"><i style="width:${v / a.goal * 100}%"></i></div></div>`;
  }).join('');
}
