// Modo Livre com o que fazer: contratos sempre ativos e bandos errantes.
// @imports-begin
import { S, player } from '../state.js';
import { mission } from '../meta/missions.js';
import { stat, stats2 } from '../meta/stats.js';
import { earn } from '../meta/talents.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { rumble } from '../ui/feedback.js';
import { enemies, spawnEnemy } from '../enemies/enemies.js';
import { distXZ } from '../core/util.js';
import { ev } from './events.js';
import { rand, rv } from '../core/math.js';
// @imports-end
// CONTRATOS: um objetivo pequeno sempre na tela. Cada um mede um contador que o jogo já guarda
//   (stats2: abates, combos, golpes perfeitos, objetos destruídos...) a partir do valor no início do
//   contrato. Concluiu: cristais e já vem o próximo (sorteado, sem repetir o anterior).
// BANDOS: a cada 40-70 s sem inimigos perto, um grupo de 3-6 aparece a uns 60 m, marcado no minimapa.
//   Derrotar todos dá cristais. Os eventos de mundo (events.js) continuam e ficaram mais frequentes.

const C = [
  { id: 'kills', txt: n => `Derrote ${n} inimigos`, n: [10, 15, 20], reward: 6 },
  { id: 'destroyed', txt: n => `Destrua ${n} construções ou árvores`, n: [6, 10, 15], reward: 6 },
  { id: 'combos', txt: n => `Faça ${n} combos de magias`, n: [2, 3], reward: 8 },
  { id: 'perfect', txt: n => `Faça ${n} golpe${n > 1 ? 's' : ''} perfeito${n > 1 ? 's' : ''} (corte rápido e longo)`, n: [1, 2], reward: 8 },
  { id: 'burned', txt: n => `Queime ${n} trechos de grama com fogo`, n: [8, 15], reward: 5 },
  { id: 'reactions', txt: n => `Faça ${n} reações de elementos (ex.: gelo em inimigo molhado)`, n: [2, 4], reward: 8 },
  { id: 'elites', txt: () => 'Derrote um inimigo de elite', n: [1], reward: 10 },
  { id: 'chests', txt: n => `Abra ${n} baú${n > 1 ? 's' : ''}`, n: [1, 2], reward: 7 },
  { id: 'domino', txt: () => 'Derrube uma construção em cima de outra (dominó)', n: [1], reward: 10 }
];
const F = { cur: null, base: 0, goal: 0, last: '', packT: 30, pack: [] };
const active = () => S.playing && S.mode === 'free' && !mission.cur && !S.dungeon && !S.tutorial && !S.ar;
function newContract() {
  let c; do c = C[Math.floor(Math.random() * C.length)]; while (c.id === F.last && C.length > 1);
  F.cur = c; F.last = c.id; F.goal = c.n[Math.floor(Math.random() * c.n.length)]; F.base = stats2[c.id] || 0;
}
// fila de nascimentos: um por quadro (usada pelos bandos e pelos acampamentos)
export const spawnQueue = [];
export function updateFreeplay(dt) {
  if (S.firstRun) return; // primeira aventura: mundo calmo
  if (!active()) { F.cur = null; spawnQueue.length = 0; clearPack(); return; } // fora do Livre, nada pendente nasce
  if (spawnQueue.length) spawnQueue.shift()();
  if (!F.cur) newContract();
  const done = (stats2[F.cur.id] || 0) - F.base;
  if (done >= F.goal) {
    const got = earn(0, F.cur.reward); banner(`📜 Contrato cumprido: ${F.cur.txt(F.goal)}! +${got} 💎`, 3); sound.perk(); rumble(.4);
    stat('contracts', 1); newContract();
  }
  F.text = `📜 ${F.cur.txt(F.goal)} · ${Math.min(F.goal, Math.max(0, (stats2[F.cur.id] || 0) - F.base))}/${F.goal}`;
  // bandos errantes
  F.pack = F.pack.filter(e => e.alive);
  if (F.packOn && !F.pack.length && !spawnQueue.length) { F.packOn = false; const got = earn(0, 8); banner(`⚔️ Bando derrotado! +${got} 💎`, 2.5); }
  if (!F.packOn && (F.packT -= dt) <= 0 && !enemies.some(e => e.alive && distXZ(e.pos, player) < 50) && !ev.cur) {
    F.packT = rand(40, 70);
    const a = rand(0, Math.PI * 2), c = { x: player.x + Math.cos(a) * 60, z: player.z + Math.sin(a) * 60 };
    const pools = [['knight', 'archer', 'archer'], ['skeleton', 'skeleton', 'necro'], ['wisp', 'wisp', 'shaman'], ['golem', 'knight'], ['harpy', 'harpy', 'harpy'], ['mirror', 'skeleton', 'skeleton']];
    const pool = pools[Math.floor(Math.random() * pools.length)], n = 3 + Math.floor(Math.random() * 3);
    // um inimigo por quadro: criar todos no mesmo quadro dava uma travadinha (modelos + shaders de uma vez)
    for (let i = 0; i < n; i++) spawnQueue.push(() => { const e = spawnEnemy(pool[i % pool.length], { x: c.x + rv(8), z: c.z + rv(8) }); if (e) F.pack.push(e); });
    F.packOn = true; banner('⚔️ Um bando apareceu por perto! (marcado no minimapa)', 2.5);
  }
}
function clearPack() { F.pack.length = 0; F.packOn = false; F.packT = 30; }
// para o HUD: texto do contrato e alvo do bando no minimapa
export const freeplayText = () => (active() && F.text) || '';
export const packMarker = () => { const e = F.packOn && F.pack.find(x => x.alive); return e ? { x: e.pos.x, z: e.pos.z } : null; };
export const freeDebug = F; // para testes
