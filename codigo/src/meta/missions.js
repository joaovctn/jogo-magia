// Modo história: 4 missões com objetivos diferentes, usando as mesmas peças do jogo
// @imports-begin
import { LAKE } from '../world/mapdata.js';
// @imports-end
// (inimigos, ondas, alvos). Cada missão é um pequeno "roteiro" com início, atualização e fim.
import * as THREE from 'three';
import { S, player } from '../state.js';
import { V, rand, distXZ } from '../core/util.js';
import { scene } from '../core/engine.js';
import { M, Kit, boxGeo } from '../core/materials.js';
import { sound } from '../core/audio.js';
import { ROADS } from '../world/mapdata.js';
import { groundY } from '../world/buildings.js';
import { things } from '../world/things.js';
import { dust, fire } from '../fx/particles.js';
import { enemies, spawnEnemy, objective } from '../enemies/enemies.js';
import { battle, startBattle } from '../enemies/battle.js';
import { banner } from '../ui/hud.js';

export const MISSIONS = [
  { id: 1, icon: '🏘️', name: 'Defenda a vila', desc: 'Sobreviva a 3 ondas de inimigos que atacam a vila.', reward: 15 },
  { id: 2, icon: '🛒', name: 'Escolte a carroça', desc: 'Leve a carroça até o castelo do leste. Ela só anda com você por perto.', reward: 20 },
  { id: 3, icon: '🏰', name: 'O castelo sombrio', desc: 'Destrua a torre central do castelo do norte, defendida por arqueiros e golens.', reward: 25 },
  { id: 4, icon: '🐉', name: 'O dragão', desc: 'Um dragão ataca o reino. Congele-o com a nevasca para derrubá-lo!', reward: 40 },
  { id: 5, icon: '💀', name: 'O Lich', desc: 'Um feiticeiro morto-vivo tomou o castelo. Quando ele ficar imune, quebre os cristais que giram em volta.', reward: 45 },
  { id: 6, icon: '🐙', name: 'O Kraken', desc: 'Algo enorme vive no lago. Corte os tentáculos para fazê-lo subir, e cuidado com o redemoinho.', reward: 50 }
];
export const mission = { cur: null, text: '', marker: null, bar: null, result: null };
let st = {}, onEnd = null;
export const onMissionEnd = fn => onEnd = fn;
function end(win) {
  if (!mission.cur) return;
  const m = mission.cur; mission.cur = null; mission.marker = mission.bar = null; mission.text = '';
  objective.target = null; battle.on = false;
  if (st.cart) scene.remove(st.cart.g);
  sound[win ? 'perk' : 'hurt']();
  onEnd?.(m, win);
}
export function startMission(id) {
  const m = MISSIONS.find(x => x.id === id); mission.cur = m; st = { t: 0, spawnT: 3 };
  banner(`${m.icon} ${m.name}`, 3.5);
  if (id === 1) { Object.assign(player, { x: 0, z: 30, yaw: 0 }); startBattle(3, () => end(true)); }
  if (id === 2) {
    const path = ROADS[1].map(([x, z]) => V(x, 0, z)); // da vila ao castelo do leste
    const k = new Kit();
    k.add(boxGeo(1.6, .8, 3, 1), M.wood, 0, 1, 0);
    for (const s of [-1, 1]) for (const z of [-1, 1]) k.add(new THREE.CylinderGeometry(.55, .55, .14, 12).rotateZ(Math.PI / 2), M.wood, s * .9, .55, z);
    k.add(new THREE.CylinderGeometry(1, 1, 3, 12, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), M.sail, 0, 1.4, 0);
    k.add(boxGeo(1.2, .6, 1.2, 1), M.thatch, 0, 1.6, -.6);
    const g = k.build(); scene.add(g);
    st.cart = { g, path, i: 0, hp: 150, max: 150, x: path[0].x, z: path[0].z, y: 0, radius: 2.6, alive: true,
      hit(d) { this.hp -= d; dust(V(this.x, this.y + 1, this.z), 2, 1, 1.5); if (this.hp <= 0) { this.alive = false; fire(V(this.x, this.y + 1, this.z), 30, 1, 5, 3); } } };
    objective.target = st.cart;
    Object.assign(player, { x: path[0].x - 6, z: path[0].z + 4, yaw: -1.2 });
  }
  if (id === 3) {
    st.keep = things.find(t => t.kind === 'building' && t.height > 25 && distXZ(t.pos, { x: 0, z: -286 }) < 12);
    if (st.keep) st.keep.hp = 30;
    Object.assign(player, { x: 0, z: -120, yaw: 0 });
    for (let i = 0; i < 6; i++) spawnEnemy(i % 3 ? 'archer' : 'knight', V(rand(-30, 30), 0, -240 + rand(-10, 10)));
  }
  if (id === 4) { Object.assign(player, { x: 0, z: 40, yaw: 0 }); battle.boss = spawnEnemy('dragon'); }
  if (id === 5) { Object.assign(player, { x: 0, z: -150, yaw: 0 }); battle.boss = spawnEnemy('lich', { x: 0, z: -195 }); }
  if (id === 6) { Object.assign(player, { x: LAKE.x + LAKE.r * 1.12, z: LAKE.z, yaw: Math.PI / 2 }); battle.boss = spawnEnemy('kraken', { x: LAKE.x, z: LAKE.z }); }
}
export function updateMission(dt) {
  const m = mission.cur; if (!m) return;
  st.t += dt;
  if (m.id === 1) mission.text = `Onda ${battle.wave} de 3 · inimigos ${enemies.filter(e => e.alive).length + Math.max(0, battle.toSpawn)}`;
  if (m.id === 2) {
    const c = st.cart, target = c.path[c.i + 1];
    if (!c.alive) return end(false);
    const near = distXZ(player, c) < 25;
    if (target && near) {
      const dx = target.x - c.x, dz = target.z - c.z, d = Math.hypot(dx, dz), step = Math.min(d, 3.2 * dt);
      c.x += dx / d * step; c.z += dz / d * step; c.g.rotation.y = Math.atan2(dx, dz);
      if (d < .5) c.i++;
    }
    c.y = groundY(c.x, c.z); c.g.position.set(c.x, c.y, c.z);
    const last = c.path[c.path.length - 1], left = Math.round(distXZ(c, last));
    if (left < 6) return end(true);
    mission.text = near ? `Carroça a caminho · faltam ${left} m` : '⚠️ Volte para perto da carroça!';
    mission.bar = { label: 'Carroça', frac: c.hp / c.max }; mission.marker = { x: c.x, z: c.z };
    if ((st.spawnT -= dt) <= 0) { // emboscadas pelo caminho
      st.spawnT = rand(7, 11);
      const at = V(c.x + rand(-40, 40), 0, c.z + rand(-40, 40));
      for (let i = 0; i < 2 + Math.floor(st.t / 60); i++) spawnEnemy(['knight', 'archer', 'wisp', 'knight'][i % 4], at.clone().add(V(rand(-5, 5), 0, rand(-5, 5))));
    }
  }
  if (m.id === 3) {
    const k = st.keep;
    if (!k || k.dead) return end(true);
    mission.text = 'Destrua a torre central do castelo'; mission.marker = { x: k.pos.x, z: k.pos.z };
    mission.bar = { label: 'Torre central', frac: Math.max(0, k.hp) / 30 };
    if ((st.spawnT -= dt) <= 0 && enemies.filter(e => e.alive).length < 9) {
      st.spawnT = 9; const types = ['archer', 'knight', 'shaman', 'golem'];
      for (let i = 0; i < 3; i++) spawnEnemy(types[(i + Math.floor(st.t / 20)) % 4], V(rand(-30, 30), 0, -250 + rand(-15, 15)));
    }
  }
  if (m.id === 5 || m.id === 6) {
    const b = battle.boss; if (!b || !b.alive) return end(true);
    mission.text = m.id === 5 ? (b.shielded ? '🛡️ Imune! Quebre os 3 cristais roxos' : `Fase ${b.ph || 1} de 3`) : (b.ph === 1 || !b.ph ? '🐙 Corte os tentáculos (pinça) antes que batam em você' : b.ph === 3 ? '🌀 Redemoinho! Afaste-se da água' : 'A cabeça saiu da água: ataque!');
    mission.bar = null; return;
  }
  if (m.id === 4) {
    const d = battle.boss;
    if (!d || !d.alive) return end(true);
    mission.text = d.frozen > 0 ? 'Ele caiu! Ataque agora!' : 'Use a nevasca (🤘) para congelar e derrubar o dragão';
    mission.bar = null;
    if ((st.spawnT -= dt) <= 0) { st.spawnT = 20; for (let i = 0; i < 2; i++) spawnEnemy('wisp'); }
  }
}
export function abortMission() { if (mission.cur) { mission.cur = null; objective.target = null; if (st.cart) scene.remove(st.cart.g); } }
export { end as endMission };
