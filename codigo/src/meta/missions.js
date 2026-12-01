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
import { REGIONS, region } from '../world/regions.js';
import { say } from '../world/npc.js';
import { heightAt } from '../world/terrain.js';

export const MISSIONS = [
  { id: 1, icon: '🏘️', name: 'Defenda a vila', desc: 'Sobreviva a 3 ondas de inimigos que atacam a vila.', reward: 15 },
  { id: 2, icon: '🛒', name: 'Escolte a carroça', desc: 'Leve a carroça até o castelo do leste. Ela só anda com você por perto.', reward: 20 },
  { id: 3, icon: '🏰', name: 'O castelo sombrio', desc: 'Destrua a torre central do castelo do norte, defendida por arqueiros e golens.', reward: 25 },
  { id: 4, icon: '🐉', name: 'O dragão', desc: 'Um dragão ataca o reino. Congele-o com a nevasca para derrubá-lo!', reward: 40 },
  { id: 5, icon: '💀', name: 'O Lich', desc: 'Um feiticeiro morto-vivo tomou o castelo. Quando ele ficar imune, quebre os cristais que giram em volta.', reward: 45 },
  { id: 6, icon: '🐙', name: 'O Kraken', desc: 'Algo enorme vive no lago. Corte os tentáculos para fazê-lo subir, e cuidado com o redemoinho.', reward: 50 },
  // ---- campanha das regiões (capítulos com o Mestre Aldric) ----
  { id: 7, icon: '🏔️', name: 'Ecos nos Picos', desc: 'Nos Picos Gelados, defenda o altar antigo por 2 min e meio. Se ele cair, a montanha desperta.', reward: 40 },
  { id: 8, icon: '🌀', name: 'Portais do Pântano', desc: 'Quatro portais abriram no Pântano Sombrio e soltam inimigos sem parar. Feche todos.', reward: 45 },
  { id: 9, icon: '🦊', name: 'O Ladrão de Runas', desc: 'Um ladrão roubou as runas do Aldric e foge pela Floresta Antiga. Alcance-o antes que escape.', reward: 45 },
  { id: 10, icon: '🧺', name: 'A Curandeira', desc: 'Escolte a curandeira pela estrada até a vila do noroeste. Ela só anda com você por perto.', reward: 45 },
  { id: 11, icon: '👑', name: 'A Convergência', desc: 'Os três guardiões das regiões atacam a vila, um depois do outro. A batalha final.', reward: 80 }
];
// falas do Mestre Aldric no começo de cada capítulo
const INTRO = {
  7: ['Os Picos Gelados guardam um altar mais velho que o reino.', 'Se ele cair, o Colosso de Gelo acorda de vez. Proteja-o, jovem mago!', 'Dica: a Parede de Gelo segura os inimigos longe do altar.'],
  8: ['Algo rasgou o véu entre os mundos no Pântano.', 'Cada portal solta criaturas sem parar. Destrua os quatro.', 'Concentre a força: portal fechado é inimigo a menos.'],
  9: ['Meu livro de runas! Um ladrão levou e corre para a borda da floresta.', 'Ele é rápido e não vai lutar: vai FUGIR. Teleporte, raízes e gelo vão ajudar a alcançá-lo.'],
  10: ['A curandeira precisa chegar à vila do noroeste com as ervas.', 'Ela é corajosa, mas não é maga. Fique por perto e proteja-a.'],
  11: ['Chegou a hora. Os guardiões das três regiões vêm juntos.', 'Primeiro o Colosso, depois o Dragão, por último o Lich.', 'Tudo o que você aprendeu vale agora. Boa sorte!']
};
export const mission = { cur: null, text: '', marker: null, bar: null, result: null };
let st = {}, onEnd = null;
export const onMissionEnd = fn => onEnd = fn;
function end(win) {
  if (!mission.cur) return;
  const m = mission.cur; mission.cur = null; mission.marker = mission.bar = null; mission.text = '';
  objective.target = null; battle.on = false;
  cleanup();
  sound[win ? 'perk' : 'hurt']();
  onEnd?.(m, win);
}
function cleanup() {
  for (const g of [st.cart?.g, st.altar?.g, st.healer?.g]) if (g) { scene.remove(g); g.traverse(o => o.geometry?.dispose()); }
  objective.priority = false;
}
// alvo protegível genérico (altar, curandeira): o mesmo formato que a carroça usa
function guardTarget(g, x, z, hp, radius) {
  return { g, x, z, y: heightAt(x, z), hp, max: hp, radius, alive: true,
    hit(d) { this.hp -= d; dust(V(this.x, this.y + 1, this.z), 2, 1, 1.5); if (this.hp <= 0) { this.alive = false; fire(V(this.x, this.y + 1, this.z), 30, 1, 5, 3); } } };
}
const lockRegion = id => { for (const a of region.altars) if (a.R.id === id) a.spawned = true; }; // o guardião não aparece no meio da missão
const ring = (c, r, n, i) => ({ x: c.x + Math.cos(i / n * Math.PI * 2) * r, z: c.z + Math.sin(i / n * Math.PI * 2) * r });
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
  if (INTRO[id]) say(INTRO[id]); // o Aldric apresenta o capítulo (o jogo pausa enquanto ele fala)
  if (id === 7) { // defender o altar
    const R = REGIONS[0], c = { x: R.x + 40, z: R.z + 60 }; lockRegion('snow');
    const k = new Kit();
    k.add(new THREE.CylinderGeometry(2.2, 2.8, 1, 8), M.stone, 0, .5, 0);
    k.add(new THREE.OctahedronGeometry(1, 0).scale(.8, 1.6, .8), M.ice || M.stone, 0, 2.6, 0);
    const g = k.build(); g.position.set(c.x, heightAt(c.x, c.z), c.z); scene.add(g);
    st.altar = guardTarget(g, c.x, c.z, 220, 3); st.dur = 150; objective.target = st.altar;
    Object.assign(player, { x: c.x, z: c.z + 12, yaw: 0 });
  }
  if (id === 8) { // fechar portais
    const R = REGIONS[1], c = { x: R.x - 30, z: R.z - 40 }; lockRegion('swamp');
    st.portals = [0, 1, 2, 3].map(i => { const p = ring(c, 38, 4, i + .5), e = spawnEnemy('portal', p); e.minions = ['slime', 'skeleton']; e.special = 3 + i * 2; return e; });
    Object.assign(player, { x: c.x, z: c.z + 70, yaw: 0 });
  }
  if (id === 9) { // caçar o ladrão
    const R = REGIONS[2], c = { x: R.x - 60, z: R.z + 80 }; lockRegion('forest');
    const e = spawnEnemy('assassin', { x: c.x, z: c.z - 25 });
    Object.assign(e, { quarry: true, exit: { x: R.x + 120, z: R.z - 160 }, speed: 6.8, points: 0 }); e.hp = e.maxHp = 9;
    st.quarry = e; st.dur = 160;
    for (let i = 0; i < 3; i++) spawnEnemy(['archer', 'knight', 'shaman'][i], { x: c.x + rand(-20, 20), z: c.z - 50 + rand(-10, 10) });
    Object.assign(player, { x: c.x, z: c.z + 8, yaw: 0 });
  }
  if (id === 10) { // escoltar a curandeira
    const path = ROADS[5].map(([x, z]) => V(x, 0, z));
    const k = new Kit();
    k.add(new THREE.ConeGeometry(.55, 1.5, 10), M.sail, 0, .75, 0);
    k.add(new THREE.SphereGeometry(.28, 12, 8), M.skin || M.sail, 0, 1.75, 0);
    k.add(new THREE.ConeGeometry(.34, .4, 10), M.thatch, 0, 2.05, 0);
    k.add(boxGeo(.5, .35, .3, 1), M.wood, .45, .9, .1); // cesto de ervas
    const g = k.build(); scene.add(g);
    st.healer = Object.assign(guardTarget(g, path[0].x, path[0].z, 90, 1.4), { path, i: 0 });
    st.cart = null; objective.target = st.healer;
    Object.assign(player, { x: path[0].x + 4, z: path[0].z + 6, yaw: .8 });
  }
  if (id === 11) { st.stage = 0; st.next = 4; Object.assign(player, { x: 0, z: 40, yaw: 0 }); }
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
  if (m.id === 7) {
    const a = st.altar; if (!a.alive) return end(false);
    const left = Math.ceil(st.dur - st.t); if (left <= 0) return end(true);
    mission.text = `Proteja o altar · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    mission.bar = { label: 'Altar', frac: a.hp / a.max }; mission.marker = { x: a.x, z: a.z };
    objective.priority = st.t > 100; // no fim, a montanha manda tudo contra o altar
    if ((st.spawnT -= dt) <= 0 && enemies.filter(e => e.alive).length < 12) {
      st.spawnT = Math.max(4, 8 - st.t / 30);
      const from = ring(a, 50, 8, Math.floor(rand(0, 8))), types = REGIONS[0].types;
      for (let i = 0; i < 2 + Math.floor(st.t / 50); i++) spawnEnemy(types[Math.floor(rand(0, st.t > 60 ? 4 : 2))], { x: from.x + rand(-5, 5), z: from.z + rand(-5, 5) });
      if (st.t > 60 && !st.big) { st.big = 1; spawnEnemy('eice', from); banner('❄️ Um elemental de gelo veio pelo altar!', 2.5); }
    }
    return;
  }
  if (m.id === 8) {
    const alive = st.portals.filter(p => p.alive); if (!alive.length) return end(true);
    const near = alive.reduce((b, p) => distXZ(p.pos, player) < distXZ(b.pos, player) ? p : b);
    mission.text = `Feche os portais · faltam ${alive.length} de 4`; mission.marker = { x: near.pos.x, z: near.pos.z }; mission.bar = null;
    return;
  }
  if (m.id === 9) {
    const q = st.quarry; if (!q.alive) return end(true);
    const toExit = Math.round(distXZ(q.pos, q.exit)), left = Math.ceil(st.dur - st.t);
    if (toExit < 8 || left <= 0) { banner('🦊 O ladrão escapou...', 3); return end(false); }
    mission.text = `Alcance o ladrão · ${Math.round(distXZ(q.pos, player))} m de você · ${toExit} m da saída`;
    mission.marker = { x: q.pos.x, z: q.pos.z }; mission.bar = { label: 'Ladrão', frac: q.hp / q.maxHp };
    return;
  }
  if (m.id === 10) {
    const c = st.healer, target = c.path[c.i + 1];
    if (!c.alive) return end(false);
    const near = distXZ(player, c) < 20;
    if (target && near) {
      const dx = target.x - c.x, dz = target.z - c.z, d = Math.hypot(dx, dz), step = Math.min(d, 3 * dt);
      c.x += dx / d * step; c.z += dz / d * step; c.g.rotation.y = Math.atan2(dx, dz);
      if (d < .5) c.i++;
    }
    c.y = groundY(c.x, c.z); c.g.position.set(c.x, c.y + (near ? Math.abs(Math.sin(st.t * 7)) * .08 : 0), c.z);
    const last = c.path[c.path.length - 1], left = Math.round(distXZ(c, last));
    if (left < 6) return end(true);
    mission.text = near ? `Curandeira a caminho · faltam ${left} m` : '⚠️ Volte para perto da curandeira!';
    mission.bar = { label: 'Curandeira', frac: c.hp / c.max }; mission.marker = { x: c.x, z: c.z };
    if ((st.spawnT -= dt) <= 0) {
      st.spawnT = rand(8, 12);
      const at = { x: c.x + rand(-35, 35), z: c.z + rand(-35, 35) }, pack = st.t > 50 ? ['bat', 'bat', 'bat', 'assassin'] : ['skeleton', 'archer', 'skeleton'];
      for (const t of pack) spawnEnemy(t, { x: at.x + rand(-4, 4), z: at.z + rand(-4, 4) });
    }
    return;
  }
  if (m.id === 11) {
    const ORDER = [['boss', 'Colosso de Gelo'], ['dragon', 'Dragão da Floresta'], ['lich', 'Lich do Pântano']];
    const b = battle.boss;
    if (b && b.alive) { mission.text = `Guardião ${st.stage} de 3 · ${ORDER[st.stage - 1][1]}`; mission.bar = null; return; }
    if (st.stage >= 3) return end(true);
    mission.text = `Prepare-se... o próximo guardião chega em ${Math.ceil(st.next)} s`;
    if ((st.next -= dt) <= 0) {
      const [type, name] = ORDER[st.stage++]; st.next = 8;
      battle.boss = spawnEnemy(type, type === 'dragon' ? undefined : { x: 0, z: -30 });
      banner(`👑 ${name}`, 3);
      for (let i = 0; i < 3; i++) spawnEnemy(['knight', 'archer', 'wisp'][i], { x: rand(-30, 30), z: -40 + rand(-8, 8) });
    }
    return;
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
export function abortMission() { if (mission.cur) { mission.cur = null; objective.target = null; objective.priority = false; cleanup(); } }
export { end as endMission };
