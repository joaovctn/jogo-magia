// Eventos surpresa no modo livre: a cada 1,5 a 3 minutos, algo acontece no reino.
// @imports-begin
import * as THREE from 'three';
import { rand, rv } from '../core/math.js';
import { banner, popNumber } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { stat } from '../meta/stats.js';
import { enemies, objective, spawnEnemy } from '../enemies/enemies.js';
import { S, player } from '../state.js';
import { day } from '../core/daynight.js';
import { scene } from '../core/engine.js';
import { earn } from '../meta/talents.js';
import { mission } from '../meta/missions.js';
import { V, distXZ } from '../core/util.js';
import { heightAt } from './terrain.js';
import { launchMeteorAt } from '../magic/spells.js';
import { glow } from '../fx/particles.js';
import { Kit, M, boxGeo } from '../core/materials.js';
import { ROAD_SEGS } from './mapdata.js';
// @imports-end
export const EVENTS = {
  invasion: { icon: '⚔️', name: 'Invasão na vila', desc: 'Inimigos atacam a vila! Derrote todos.' },
  starfall: { icon: '🌠', name: 'Chuva de estrelas', desc: 'Estrelas caem do céu. Pegue os fragmentos que brilham!' },
  eclipse: { icon: '🌑', name: 'Eclipse', desc: 'O sol sumiu e os espectros saíram. Pontos em dobro!' },
  golden: { icon: '✨', name: 'Espírito dourado', desc: 'Um espírito dourado foge com tesouros. Pegue-o em 40 s!' },
  caravan: { icon: '🛒', name: 'Caravana atacada', desc: 'Bandidos cercam uma caravana na estrada. Salve-a!' },
  rift: { icon: '🌀', name: 'Fenda aberta', desc: 'Um portal abriu perto de você. Feche-o antes que vire uma invasão!' }
};
// carrocinha simples da caravana (some no fim do evento)
function caravanModel() {
  const k = new Kit();
  k.add(boxGeo(1.6, .8, 3, 1), M.wood, 0, 1, 0);
  for (const s of [-1, 1]) for (const z of [-1, 1]) k.add(new THREE.CylinderGeometry(.55, .55, .14, 12).rotateZ(Math.PI / 2), M.wood, s * .9, .55, z);
  k.add(boxGeo(1.4, .9, 1.4, 1), M.sail, 0, 1.85, .3);
  return k.build();
}
export const ev = { cur: null, t: 0, next: rand(25, 40), mobs: [], shards: [], prevCycle: null };
const shardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.5, 1.2) }), shardGeo = new THREE.OctahedronGeometry(.4);
function start(id) {
  const E = EVENTS[id]; ev.cur = id; ev.t = 0; ev.mobs = []; banner(`${E.icon} ${E.name}! ${E.desc}`, 4); sound.roar?.(); stat('events', 1);
  if (id === 'invasion') for (let i = 0; i < 7; i++) { const e = spawnEnemy(['knight', 'archer', 'knight', 'wisp', 'golem', 'knight', 'archer'][i], { x: rv(40), z: rv(40) - 60 }); if (e) ev.mobs.push(e); }
  if (id === 'eclipse') { ev.prevCycle = S.dayCycle; S.dayCycle = false; ev.prevT = day.t; day.t = .97; for (let i = 0; i < 5; i++) { const e = spawnEnemy('wisp'); if (e) ev.mobs.push(e); } }
  if (id === 'caravan') {
    const seg = ROAD_SEGS[Math.floor(Math.random() * ROAD_SEGS.length)], t = rand(.3, .7);
    const x = seg[0][0] + (seg[1][0] - seg[0][0]) * t, z = seg[0][1] + (seg[1][1] - seg[0][1]) * t, y = heightAt(x, z);
    const g = caravanModel(); g.position.set(x, y, z); g.rotation.y = Math.atan2(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]); scene.add(g);
    ev.cart = { g, x, y, z, hp: 80, max: 80, radius: 2.4, alive: true, hit(d) { this.hp -= d; if (this.hp <= 0) this.alive = false; } };
    objective.target = ev.cart;
    for (let i = 0; i < 6; i++) { const e = spawnEnemy(['knight', 'archer', 'assassin', 'knight', 'archer', 'bat'][i], { x: x + rv(14), z: z + rv(14) }); if (e) ev.mobs.push(e); }
  }
  if (id === 'rift') {
    const a = rand(0, Math.PI * 2), e = spawnEnemy('portal', { x: player.x + Math.cos(a) * 45, z: player.z + Math.sin(a) * 45 });
    if (e) { e.minions = ['bat', 'skeleton']; e.special = 4; ev.mobs.push(e); }
  }
  if (id === 'golden') { const e = spawnEnemy('wisp', { x: player.x + rv(30), z: player.z + rv(30) }); if (e) { e.golden = true; e.speed *= 1.6; e.hp = e.maxHp = 3; e.mats.forEach(m => m.emissive?.setRGB(2, 1.6, .3)); e.g.scale.setScalar(1.3); ev.mobs.push(e); } }
}
function end(win, reward = 0) {
  const E = EVENTS[ev.cur];
  if (ev.cur === 'eclipse') { S.dayCycle = ev.prevCycle ?? true; day.t = ev.prevT ?? .3; }
  for (const s of ev.shards) scene.remove(s.m); ev.shards = [];
  if (ev.cart) { scene.remove(ev.cart.g); ev.cart.g.traverse(o => o.geometry?.dispose()); if (objective.target === ev.cart) objective.target = null; ev.cart = null; }
  if (ev.cur === 'rift') for (const e of ev.mobs) if (e.alive && e.role === 'portal') e.special = 999; // portal esquecido para de soltar inimigos
  if (win && reward) { const n = earn(0, reward); banner(`${E.icon} ${E.name}: concluído! +${n} 💎`, 3); sound.perk(); }
  else if (!win) banner(`${E.icon} ${E.name} acabou`, 2);
  ev.cur = null; ev.next = rand(45, 75); // antes 90-180 s: o modo Livre ficava parado demais mission.text = ''; mission.marker = null; mission.bar = null;
}
export function stopEvent() { if (ev.cur) end(false); }
export function updateEvents(dt) {
  if (S.firstRun) return; // primeira aventura: mundo calmo
  const free = S.playing && S.mode === 'free' && !mission.cur && !S.dungeon && !S.tutorial;
  if (!free) { if (ev.cur) end(false); return; }
  if (!ev.cur) { if ((ev.next -= dt) <= 0) { const ids = Object.keys(EVENTS); start(ids[Math.floor(Math.random() * ids.length)]); }; return; }
  ev.t += dt;
  const alive = ev.mobs.filter(e => e.alive);
  if (ev.cur === 'invasion') {
    mission.text = `⚔️ Invasão: ${alive.length} inimigos na vila`; mission.marker = alive[0] ? { x: alive[0].pos.x, z: alive[0].pos.z } : null;
    if (!alive.length) end(true, 8); else if (ev.t > 180) end(false);
  } else if (ev.cur === 'starfall') {
    if (ev.t < 30 && Math.random() < dt * 1.2) { // estrela cai e deixa um fragmento
      const p = V(player.x + rv(60), 0, player.z + rv(60)); p.y = heightAt(p.x, p.z);
      launchMeteorAt?.(p);
      setTimeout(() => { const m = new THREE.Mesh(shardGeo, shardMat); m.position.copy(p).add(V(0, 1, 0)); scene.add(m); ev.shards.push({ m, p }); }, 1500);
    }
    for (const s of ev.shards) { s.m.rotation.y += dt * 2; s.m.position.y = s.p.y + 1 + Math.sin(ev.t * 3) * .2; if (Math.hypot(player.x - s.p.x, player.z - s.p.z) < 2.2) { s.taken = true; scene.remove(s.m); earn(0, 1); popNumber(s.p.clone().add(V(0, 2, 0)), '+1 💎', '#fde68a'); sound.perk(); } }
    ev.shards = ev.shards.filter(s => !s.taken);
    const near = ev.shards.reduce((b, s) => !b || distXZ(s.p, player) < distXZ(b.p, player) ? s : b, null);
    mission.text = `🌠 Chuva de estrelas: pegue os fragmentos (${Math.max(0, Math.ceil(30 - ev.t))}s)`; mission.marker = near ? { x: near.p.x, z: near.p.z } : null;
    if (ev.t > 45) end(true, 0);
  } else if (ev.cur === 'eclipse') {
    S.eventScore = 2; mission.text = `🌑 Eclipse: pontos em dobro (${Math.ceil(60 - ev.t)}s)`;
    if (alive.length < 4 && Math.random() < dt * .5) { const e = spawnEnemy('wisp'); if (e) ev.mobs.push(e); }
    if (ev.t > 60) { S.eventScore = 1; end(true, 5); }
  } else if (ev.cur === 'caravan') {
    const c = ev.cart; if (!c.alive) { banner('🛒 A caravana foi saqueada...', 2.5); return end(false); }
    mission.text = `🛒 Salve a caravana: ${alive.length} bandidos`; mission.marker = { x: c.x, z: c.z }; mission.bar = { label: 'Caravana', frac: c.hp / c.max };
    if (!alive.length) { mission.bar = null; end(true, 10); } else if (ev.t > 150) end(false);
  } else if (ev.cur === 'rift') {
    const p = ev.mobs[0];
    if (!p?.alive) { const left = alive.filter(e => e.role !== 'portal').length; mission.text = `🌀 Fenda fechada! Restam ${left} criaturas`; mission.marker = null; if (!left) end(true, 10); else if (ev.t > 120) end(true, 5); return; }
    mission.text = `🌀 Feche a fenda (${Math.max(0, Math.ceil(60 - ev.t))}s)`; mission.marker = { x: p.pos.x, z: p.pos.z };
    for (const e of enemies) if (e.alive && !ev.mobs.includes(e) && distXZ(e.pos, p.pos) < 8) ev.mobs.push(e); // o que saiu do portal conta para o evento
    if (ev.t > 60 && p.special < 4) p.special = 2.5; // demorou: a fenda acelera
    if (ev.t > 150) { banner('🌀 A fenda se estabilizou e sumiu...', 2.5); p.alive = false; p.hp = 0; scene.remove(p.g); return end(false); }
  } else if (ev.cur === 'golden') {
    const g = ev.mobs[0];
    mission.text = `✨ Pegue o espírito dourado (${Math.ceil(40 - ev.t)}s)`; mission.marker = g?.alive ? { x: g.pos.x, z: g.pos.z } : null;
    if (g?.alive && Math.random() < .6) glow.add(g.pos.x, g.pos.y + 1, g.pos.z, rv(1), rand(0, 2), rv(1), .8, .5, .1, [5, 4, 1], [1, .6, 0], 1, 0, 0);
    if (!g?.alive) end(true, 10); else if (ev.t > 40) { g.alive = false; scene.remove(g.g); end(false); }
  }
}

export const startEvent = start; // testes e diagnóstico
