// Primeira aventura (v25): um tutorial JOGÁVEL de ~2 minutos com o Mestre Aldric.
// @imports-begin
import { S, player } from '../state.js';
import { touchOn } from '../ui/touch.js';
import { V, distXZ } from '../core/util.js';
import { mission } from './missions.js';
import { glow } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
import { groundY } from '../world/buildings.js';
import { stat, stats2 } from './stats.js';
import { clearEnemies, killEnemy, spawnEnemy } from '../enemies/enemies.js';
import { dialogOpen, say, speak } from '../world/npc.js';
import { meta, saveMeta } from './talents.js';
import { sound } from '../core/audio.js';
import { banner, popNumber } from '../ui/hud.js';
import { toast } from './achievements.js';
// @imports-end
//
// Antes, quem chegava novo caía no mundo com dezenas de sistemas e nenhuma explicação prática.
// Aqui cada passo pede UMA coisa, mostra como fazer no SEU controle (mão, teclado ou toque) e só
// avança quando você faz. Os inimigos do treino não machucam e o mundo fica calmo (sem eventos).
// Roda sozinho na primeira partida do modo Livre; depois, pelo botão "Primeira aventura" no menu.

const inputMode = () => S.landmarker ? 'hand' : touchOn() ? 'touch' : 'pc';
const STEPS = [
  { id: 'hello', title: 'Bem-vindo, jovem mago! 👋',
    how: { hand: 'Eu sou o Aldric. São 5 passos rápidos e nada aqui machuca. Pode pular quando quiser.', pc: 'Eu sou o Aldric. São 5 passos rápidos e nada aqui machuca. Pode pular quando quiser.', touch: 'Eu sou o Aldric. São 5 passos rápidos e nada aqui machuca. Pode pular quando quiser.' },
    start(st) { st.t0 = performance.now(); }, tick: st => performance.now() - st.t0 > 4500 },
  { id: 'walk', title: 'Ande até a luz ✨',
    how: { hand: 'Levante só o indicador para andar. Vire a câmera apontando para o lado.', pc: 'WASD para andar, mouse para olhar (clique no jogo para travar o mouse).', touch: 'Arraste o dedo na metade esquerda da tela.' },
    start(st) { const s = Math.sin(player.yaw), c = Math.cos(player.yaw); st.goal = V(player.x - s * 18, 0, player.z - c * 18); mission.marker = { x: st.goal.x, z: st.goal.z }; },
    tick(st) { const g = st.goal; if (Math.random() < .6) glow.add(g.x + rv(.6), groundY(g.x, g.z) + rand(0, 5), g.z + rv(.6), 0, rand(1, 3), 0, .8, .4, .05, [3, 2.4, .8], [1, .5, .1], 1, 0, 0); return distXZ(g, player) < 4; } },
  { id: 'meteor', title: 'Acerte o boneco com um Meteoro ☄️',
    how: { hand: 'Feche o punho e segure: o meteoro cai onde a mão aponta.', pc: 'Mire no boneco e aperte 1 (ou clique no ☄️ da barra).', touch: 'Deixe o boneco no meio da tela e toque no ☄️ da barra.' },
    start(st) { st.mobs = dummies(1, 14); }, tick: st => st.mobs.every(e => !e.alive) },
  { id: 'wave', title: 'Três esqueletos! Use a Onda de choque 💥',
    how: { hand: 'Mão aberta: empurre rápido em direção à câmera.', pc: 'Aperte 2 (ou clique no 💥 da barra).', touch: 'Toque no 💥 da barra.' },
    start(st) { st.mobs = dummies(3, 6); }, tick: st => st.mobs.every(e => !e.alive) },
  { id: 'dodge', title: 'Esquive! 🌀',
    how: { hand: 'No teclado é Q; no celular, o botão de esquiva no canto da tela.', pc: 'Aperte Q (com WASD escolhe a direção).', touch: 'Toque no botão de esquiva no canto da tela.' },
    start(st) { st.t0 = performance.now(); }, tick: st => (player.dashAt || 0) > st.t0 },
  { id: 'herb', title: 'Pegue uma erva brilhante 🌺',
    how: { hand: 'Ervas brilham no chão por perto. Ande por cima. A Faísca 🦊 também busca para você.', pc: 'Ervas brilham no chão por perto. Ande por cima. A Faísca 🦊 também busca para você.', touch: 'Ervas brilham no chão por perto. Ande por cima. A Faísca 🦊 também busca para você.' },
    start(st) { st.h0 = stats2.herbs || 0; st.t0 = performance.now(); }, tick: st => (stats2.herbs || 0) > st.h0 || performance.now() - st.t0 > 45000 }
];
export const firstRun = { on: false, i: 0, st: {}, el: null };
function dummies(n, dist) {
  const out = [], s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * .5, x = player.x - (s * Math.cos(a) + c * Math.sin(a)) * dist, z = player.z - (c * Math.cos(a) - s * Math.sin(a)) * dist;
    const e = spawnEnemy('skeleton', { x, z }); if (!e) continue;
    e.speed = n > 1 ? .6 : 0; e.dmg = 0; e.dodge = 0; e.reach = 0; e.training = true; out.push(e);
  }
  return out;
}
function panel() {
  if (!firstRun.el) {
    const el = firstRun.el = document.createElement('div'); el.id = 'firstrun';
    el.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:95;width:min(460px,92vw);padding:10px 14px;border-radius:14px;background:rgba(20,12,40,.9);border:1px solid #a78bfa;color:#fff;font:14px system-ui;box-shadow:0 6px 24px #0008';
    document.body.appendChild(el);
  }
  const s = STEPS[firstRun.i];
  firstRun.el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><small style="color:#c4b5fd">🗺️ Primeira aventura · ${firstRun.i + 1} de ${STEPS.length}</small><button id="frskip" class="alt" style="padding:2px 10px;font-size:12px">Pular</button></div>
    <b style="font-size:17px;display:block;margin:4px 0">${s.title}</b><div style="opacity:.85">${s.how[inputMode()]}</div>`;
  firstRun.el.querySelector('#frskip').onclick = () => finish(true);
  firstRun.el.hidden = false;
  const bc = document.getElementById('bookcard'); if (bc) bc.style.visibility = 'hidden'; // o cartão do Livro espera o fim da aventura
}
function begin(i) {
  firstRun.i = i; firstRun.st = {}; firstRun.started = true; STEPS[i].start(firstRun.st); panel(); speak(STEPS[i].title);
}
// Sem caixa de diálogo: a caixa pausava o jogo e cobria a tela (inclusive o botão Pular).
// Tudo fica no painel do topo, e o Aldric fala em voz (speak) se a voz estiver ligada.
export function startFirstRun() {
  if (firstRun.on) return; // nunca duas ao mesmo tempo
  clearEnemies(); Object.assign(firstRun, { on: true, started: false }); S.firstRun = true;
  begin(0);
}
function finish(skipped, quiet = false) {
  firstRun.on = false; S.firstRun = false; mission.marker = null;
  for (const e of firstRun.st.mobs || []) if (e.alive) killEnemy(e, e.pos.clone(), 0);
  if (firstRun.el) firstRun.el.hidden = true;
  const bc = document.getElementById('bookcard'); if (bc) bc.style.visibility = '';
  if (!meta.firstRunDone) { meta.firstRunDone = true; if (!skipped) { meta.crystals += 15; } saveMeta(); }
  if (!skipped) { toast('🎓 Muito bem! Você já sabe o essencial', 'O Livro do Aprendiz (📗 no menu) anota cada descoberta. +15 💎'); speak('Muito bem! O reino é seu.'); sound.perk(); stat('firstRun', 1); }
  else if (!quiet) banner('Primeira aventura pulada. Ela fica no menu, em Controles.', 3);
}
export function updateFirstRun(dt) {
  if (!firstRun.on) return;
  if (!S.playing || S.mode !== 'free') { finish(true, true); return; } // saiu da partida: some sem aviso
  if (S.paused) return;
  const s = STEPS[firstRun.i];
  if (s.tick(firstRun.st)) {
    sound.pickup(); popNumber(V(player.x, groundY(player.x, player.z) + 2.5, player.z), '✅', '#86efac');
    mission.marker = null;
    if (firstRun.i + 1 >= STEPS.length) finish(false); else begin(firstRun.i + 1);
  }
}
