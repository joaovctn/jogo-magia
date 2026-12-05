// Modo história: 4 missões com objetivos diferentes, usando as mesmas peças do jogo
// @imports-begin
import { LAKE } from '../world/mapdata.js';
import { disposeEnemy, killEnemy, makeElite } from '../enemies/enemies.js';
import { spawnLoneArm, spawnTitan } from '../enemies/titan.js';
import { timeStop } from '../magic/timestop.js';
import { meta, saveMeta } from './talents.js';
import { BOSS_NAMES } from '../enemies/bosses.js';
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
  { id: 11, icon: '👑', name: 'A Convergência', desc: 'Os três guardiões das regiões atacam a vila, um depois do outro.', reward: 80 },
  { id: 12, icon: '🪵', name: 'O Cerco', desc: 'Um exército cerca a vila com aríetes e torres de cerco. Derrube as torres e pare os aríetes antes que arrombem o portão.', reward: 60 },
  { id: 13, icon: '📜', name: 'O Ritual do Selo', desc: 'O Aldric precisa de 2 minutos para ler o selo antigo. Proteja-o das criaturas que o Titã manda.', reward: 60 },
  { id: 14, icon: '✋', name: 'Os Braços do Titã', desc: 'Dois braços de pedra gigantes rasgam o chão. Corte os dois antes que esmaguem você.', reward: 70 },
  { id: 15, icon: '🗿', name: 'O Titã Partido', desc: 'A batalha final. Corte os braços, quebre a armadura e destrua o núcleo. Cada fragmento do selo o enfraquece.', reward: 150 }
];
// falas do Mestre Aldric no começo de cada capítulo
const INTRO = {
  7: ['Os Picos Gelados guardam um altar mais velho que o reino.', 'Se ele cair, o Colosso de Gelo acorda de vez. Proteja-o, jovem mago!', 'Dica: a Parede de Gelo segura os inimigos longe do altar.'],
  8: ['Algo rasgou o véu entre os mundos no Pântano.', 'Cada portal solta criaturas sem parar. Destrua os quatro.', 'Concentre a força: portal fechado é inimigo a menos.'],
  9: ['Meu livro de runas! Um ladrão levou e corre para a borda da floresta.', 'Ele é rápido e não vai lutar: vai FUGIR. Teleporte, raízes e gelo vão ajudar a alcançá-lo.'],
  10: ['A curandeira precisa chegar à vila do noroeste com as ervas.', 'Ela é corajosa, mas não é maga. Fique por perto e proteja-a.'],
  12: ['Um exército marcha contra a vila, com aríetes e torres de cerco!', 'As torres soltam soldados sem parar: derrube-as. E os aríetes não podem chegar ao portão.', 'Dica: o Corte do Horizonte derruba tudo que estiver na altura dos olhos.'],
  13: ['Agora eu preciso confessar uma coisa, jovem mago.', 'Os portais, os guardiões... tudo vem do Titã Partido. Há muitos anos eu tentei selá-lo e falhei.', 'Vou ler o selo antigo. Leva 2 minutos, e ele vai mandar tudo contra mim. Proteja-me!'],
  14: ['O ritual acordou o Titã antes da hora!', 'Os braços dele já rasgam o chão. Corte os dois enquanto o resto ainda dorme.', 'Fique longe dos círculos no chão: é onde o punho vai cair.'],
  15: ['É agora. O Titã Partido saiu da terra.', 'Ele não morre só com dano: corte os BRAÇOS, quebre as PLACAS de runa do peito e acerte o NÚCLEO.', 'Se você derrotou os guardiões das regiões, os fragmentos do selo o deixaram mais fraco.', 'No fim, use o Corte do Horizonte. Boa sorte. E obrigado.'],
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
  for (const e of [...(st.towers || []), ...(st.rams || []), ...(st.arms || [])]) if (e?.alive) { killEnemy(e, e.pos, 0, true); scene.remove(e.g); disposeEnemy(e); }
  if (battle.boss?.type === 'titan' && battle.boss.alive) { const b = battle.boss; for (const p of [...b.armsE, ...b.platesE]) if (p.alive) { killEnemy(p, p.pos, 0, true); scene.remove(p.g); } b.alive = false; scene.remove(b.g); }
  for (const g of [st.cart?.g, st.altar?.g, st.healer?.g]) if (g) { scene.remove(g); g.traverse(o => o.geometry?.dispose()); }
  objective.priority = false;
}
// alvo protegível genérico (altar, curandeira): o mesmo formato que a carroça usa
function guardTarget(g, x, z, hp, radius) {
  return { g, x, z, y: heightAt(x, z), hp, max: hp, radius, alive: true,
    hit(d) { this.hp -= d; dust(V(this.x, this.y + 1, this.z), 2, 1, 1.5); if (this.hp <= 0) { this.alive = false; fire(V(this.x, this.y + 1, this.z), 30, 1, 5, 3); } } };
}
const rv = k => (Math.random() - .5) * 2 * k;
// fim do Desafio dos chefes: guarda o recorde de tempo
export function rushDone() { const t = meta.rushLast; if (t && (!meta.rushBest || t < meta.rushBest)) { meta.rushBest = t; banner(`🏆 Novo recorde: ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}!`, 4); } saveMeta(); }
const lockRegion = id => { for (const a of region.altars) if (a.R.id === id) a.spawned = true; }; // o guardião não aparece no meio da missão
const ring = (c, r, n, i) => ({ x: c.x + Math.cos(i / n * Math.PI * 2) * r, z: c.z + Math.sin(i / n * Math.PI * 2) * r });
export const RUSH = { id: 99, icon: '👑', name: 'Desafio dos chefes', desc: 'Colosso, Dragão, Lich e o Titã, um atrás do outro, contra o relógio.', reward: 120 };
export function startMission(id) {
  const m = MISSIONS.find(x => x.id === id) || (id === 99 ? RUSH : null); mission.cur = m; st = { t: 0, spawnT: 3 };
  battle.boss = null; // um chefe de missão anterior não pode vazar para esta (a 11 quebrava com isso)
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
  if (id === 12) { // cerco: 2 torres (portal com visual de torre de madeira) + ondas de aríetes
    st.gate = { x: 0, z: -40, hp: 100 }; st.rams = []; st.waves = [6, 40, 75]; st.wi = 0;
    st.towers = [[-55, -150], [55, -150]].map(([x, z]) => {
      const e = spawnEnemy('portal', { x, z }); if (!e) return null;
      e.g.children.forEach(c => { c.visible = false; });
      const k = new Kit();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(boxGeo(.6, 12, .6, 1), M.wood, sx * 2.2, 6, sz * 2.2);
      for (const y of [4, 8, 12]) k.add(boxGeo(5.4, .4, 5.4, 1), M.wood, 0, y, 0);
      k.add(new THREE.ConeGeometry(3.8, 3, 4).rotateY(Math.PI / 4), M.thatch, 0, 14, 0);
      k.add(boxGeo(4.6, 2.6, .3, 1), M.sail, 0, 10, 2.5);
      e.g.add(k.build()); e.height = 15; e.radius = 3.2; e.hp = e.maxHp = 22; e.minions = ['knight', 'archer']; e.special = 4; e.tower = true;
      return e;
    }).filter(Boolean);
    Object.assign(player, { x: 0, z: -25, yaw: 0 });
  }
  if (id === 13) { // ritual: proteger o Aldric
    const c = { x: 0, z: 10 }, k = new Kit();
    k.add(new THREE.ConeGeometry(.6, 1.7, 10), M.cloak || M.sail, 0, .85, 0);
    k.add(new THREE.SphereGeometry(.26, 12, 8), M.skin || M.sail, 0, 1.9, 0);
    k.add(new THREE.ConeGeometry(.42, .9, 10), M.cloak || M.thatch, 0, 2.45, 0);
    k.add(new THREE.CylinderGeometry(2.4, 2.4, .1, 24), M.stone, 0, .05, 0);
    const g = k.build(); g.position.set(c.x, heightAt(c.x, c.z), c.z); scene.add(g);
    st.altar = guardTarget(g, c.x, c.z, 260, 2.4); st.dur = 120; objective.target = st.altar;
    Object.assign(player, { x: c.x, z: c.z + 12, yaw: 0 });
  }
  if (id === 14) { // braços do Titã
    st.arms = [[-24, -75], [24, -75]].map(([x, z]) => spawnLoneArm({ x, z })).filter(Boolean);
    Object.assign(player, { x: 0, z: -20, yaw: 0 });
  }
  if (id === 99) { st.order = ['boss', 'dragon', 'lich', 'titan']; st.k = 0; st.cur = null; st.gap = 2; Object.assign(player, { x: 0, z: -60, yaw: 0 }); }
  if (id === 15) { Object.assign(player, { x: 0, z: -60, yaw: 0 }); battle.boss = spawnTitan({ x: 0, z: -175 }); }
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
  if (m.id === 12) {
    const gate = st.gate; if (gate.hp <= 0) { banner('🪵 O portão caiu...', 3); return end(false); }
    if (st.wi < st.waves.length && st.t >= st.waves[st.wi]) { // nova onda de aríetes
      st.wi++; banner(`🪵 Aríetes chegando! (${st.wi} de ${st.waves.length})`, 2.5);
      for (const sx of [-1, 1]) {
        const e = spawnEnemy('golem', { x: sx * 30 + rand(-6, 6), z: -190 }); if (!e) continue;
        e.g.children.forEach(c => { c.visible = false; });
        const k = new Kit();
        k.add(boxGeo(2.6, 2, 5, 1), M.wood, 0, 1.6, 0); k.add(new THREE.ConeGeometry(2.4, 1.6, 4).rotateY(Math.PI / 4).scale(1, 1, 2), M.thatch, 0, 3.3, 0);
        k.add(new THREE.CylinderGeometry(.45, .45, 6.5, 10).rotateX(Math.PI / 2), M.bark || M.wood, 0, 1.6, 1);
        for (const wx of [-1.4, 1.4]) for (const wz of [-1.6, 1.6]) k.add(new THREE.CylinderGeometry(.6, .6, .3, 12).rotateZ(Math.PI / 2), M.wood, wx, .6, wz);
        e.g.add(k.build()); e.ram = true; e.hp = e.maxHp = 18; e.dmg = 0; e.height = 4; e.radius = 2.4; st.rams.push(e);
      }
    }
    for (const r of st.rams) if (r.alive) {
      r.stun = 1; r.cdT = 9; // o aríete não pensa nem ataca: só avança
      if (timeStop.t > 0) continue;
      const dx = st.gate.x - r.pos.x, dz = st.gate.z - r.pos.z, d = Math.hypot(dx, dz);
      r.pos.x += dx / d * 2.6 * dt; r.pos.z += dz / d * 2.6 * dt; r.g.rotation.y = Math.atan2(dx, dz);
      if (Math.random() < .2) dust(r.pos, 1, 1.5, 1);
      if (d < 7) { gate.hp -= 34; S.shake = Math.max(S.shake, 1); dust(r.pos.clone().setY(r.pos.y + 2), 30, 4, 4); sound.crumble?.(r.pos); killEnemy(r, r.pos, 0, true); scene.remove(r.g); banner(`💥 Um aríete bateu no portão! (${Math.max(0, gate.hp)}%)`, 2); }
    }
    const towers = st.towers.filter(t => t.alive), rams = st.rams.filter(r => r.alive);
    if (!towers.length && st.wi >= st.waves.length && !rams.length) return end(true);
    const tgt = rams[0] || towers[0];
    mission.text = `Torres: ${towers.length} · aríetes: ${rams.length} · próxima onda: ${st.wi < st.waves.length ? Math.max(0, Math.ceil(st.waves[st.wi] - st.t)) + ' s' : 'nenhuma'}`;
    mission.bar = { label: 'Portão', frac: Math.max(0, gate.hp) / 100 }; mission.marker = tgt ? { x: tgt.pos.x, z: tgt.pos.z } : null;
    return;
  }
  if (m.id === 13) {
    const a = st.altar; if (!a.alive) return end(false);
    const left = Math.ceil(st.dur - st.t); if (left <= 0) { banner('📜 O selo foi lido!', 3); return end(true); }
    mission.text = `Proteja o Aldric · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    mission.bar = { label: 'Aldric', frac: a.hp / a.max }; mission.marker = { x: a.x, z: a.z };
    objective.priority = st.t > 80;
    if ((st.spawnT -= dt) <= 0 && enemies.filter(e => e.alive).length < 12) {
      st.spawnT = Math.max(4, 8 - st.t / 25);
      const from = ring(a, 48, 8, Math.floor(rand(0, 8))), pool = st.t > 50 ? ['efire', 'eice', 'estorm', 'golem', 'specter'] : ['efire', 'eice', 'skeleton'];
      for (let i = 0; i < 2 + Math.floor(st.t / 45); i++) spawnEnemy(pool[Math.floor(rand(0, pool.length))], { x: from.x + rand(-5, 5), z: from.z + rand(-5, 5) });
      if (st.t > 60 && !st.big) { st.big = 1; const e = spawnEnemy('golem', from); if (e) makeElite(e); banner('⚠️ Um golem de elite veio pelo ritual!', 2.5); }
    }
    return;
  }
  if (m.id === 14) {
    const alive = st.arms.filter(a => a.alive); if (!alive.length) { banner('✋ Os braços caíram!', 3); return end(true); }
    mission.text = `Corte os braços do Titã · faltam ${alive.length} de 2`; mission.marker = { x: alive[0].pos.x, z: alive[0].pos.z };
    mission.bar = { label: 'Braço', frac: alive[0].hp / alive[0].maxHp };
    if ((st.spawnT -= dt) <= 0 && enemies.filter(e => e.alive).length < 8) { st.spawnT = 12; for (let i = 0; i < 2; i++) { const s = spawnEnemy('skeleton', { x: player.x + rv(16), z: player.z + rv(16) }); if (s) { s.rise = 1; s.pos.y -= s.height; } } }
    return;
  }
  if (m.id === 99) {
    if (!st.cur || !st.cur.alive) {
      if (st.cur) { st.cur = null; st.gap = 3; if (st.k >= st.order.length) { meta.rushLast = Math.round(st.t); return end(true); } banner(`✅ Chefe derrotado! Próximo em 3 s (${st.k} de ${st.order.length})`, 2.5); }
      if ((st.gap -= dt) <= 0) {
        const type = st.order[st.k++], at = { x: player.x, z: player.z - 70 };
        st.cur = type === 'titan' ? spawnTitan({ x: 0, z: player.z - 120 }) : spawnEnemy(type, at);
        if (st.cur) { battle.boss = st.cur; banner(`👑 ${st.k} de ${st.order.length}: ${BOSS_NAMES[type] || ({ boss: 'O Colosso', dragon: 'O Dragão' })[type] || type}`, 2.5); }
      }
    }
    const s = Math.floor(st.t);
    mission.text = `👑 Chefe ${Math.max(1, st.k)} de ${st.order.length} · ⏱️ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${meta.rushBest ? ` · recorde ${Math.floor(meta.rushBest / 60)}:${String(meta.rushBest % 60).padStart(2, '0')}` : ''}`;
    mission.bar = st.cur?.alive ? { label: 'Chefe', frac: st.cur.hp / st.cur.maxHp } : null;
    return;
  }
  if (m.id === 15) {
    const b = battle.boss; if (!b || !b.alive) return end(true);
    mission.bar = b.ph === 3 ? { label: 'Núcleo do Titã', frac: b.hp / b.maxHp } : null;
    return;
  }
  if (m.id === 11) {
    const ORDER = [['boss', 'Colosso de Gelo'], ['dragon', 'Dragão da Floresta'], ['lich', 'Lich do Pântano']];
    const b = battle.boss;
    if (b && b.alive && st.stage > 0) { mission.text = `Guardião ${st.stage} de 3 · ${ORDER[st.stage - 1][1]}`; mission.bar = null; return; }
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
