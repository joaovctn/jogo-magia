// Eventos surpresa no modo livre: a cada 1,5 a 3 minutos, algo acontece no reino.
// @imports-begin
import * as THREE from 'three';
import { rand, rv } from '../core/math.js';
import { banner, popNumber } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { stat } from '../meta/stats.js';
import { spawnEnemy } from '../enemies/enemies.js';
import { S, player } from '../state.js';
import { day } from '../core/daynight.js';
import { scene } from '../core/engine.js';
import { earn } from '../meta/talents.js';
import { mission } from '../meta/missions.js';
import { V, distXZ } from '../core/util.js';
import { heightAt } from './terrain.js';
import { launchMeteorAt } from '../magic/spells.js';
import { glow } from '../fx/particles.js';
// @imports-end
export const EVENTS = {
  invasion: { icon: '⚔️', name: 'Invasão na vila', desc: 'Inimigos atacam a vila! Derrote todos.' },
  starfall: { icon: '🌠', name: 'Chuva de estrelas', desc: 'Estrelas caem do céu. Pegue os fragmentos que brilham!' },
  eclipse: { icon: '🌑', name: 'Eclipse', desc: 'O sol sumiu e os espectros saíram. Pontos em dobro!' },
  golden: { icon: '✨', name: 'Espírito dourado', desc: 'Um espírito dourado foge com tesouros. Pegue-o em 40 s!' }
};
export const ev = { cur: null, t: 0, next: rand(80, 140), mobs: [], shards: [], prevCycle: null };
const shardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.5, 1.2) }), shardGeo = new THREE.OctahedronGeometry(.4);
function start(id) {
  const E = EVENTS[id]; ev.cur = id; ev.t = 0; ev.mobs = []; banner(`${E.icon} ${E.name}! ${E.desc}`, 4); sound.roar?.(); stat('events', 1);
  if (id === 'invasion') for (let i = 0; i < 7; i++) { const e = spawnEnemy(['knight', 'archer', 'knight', 'wisp', 'golem', 'knight', 'archer'][i], { x: rv(40), z: rv(40) - 60 }); if (e) ev.mobs.push(e); }
  if (id === 'eclipse') { ev.prevCycle = S.dayCycle; S.dayCycle = false; ev.prevT = day.t; day.t = .97; for (let i = 0; i < 5; i++) { const e = spawnEnemy('wisp'); if (e) ev.mobs.push(e); } }
  if (id === 'golden') { const e = spawnEnemy('wisp', { x: player.x + rv(30), z: player.z + rv(30) }); if (e) { e.golden = true; e.speed *= 1.6; e.hp = e.maxHp = 3; e.mats.forEach(m => m.emissive?.setRGB(2, 1.6, .3)); e.g.scale.setScalar(1.3); ev.mobs.push(e); } }
}
function end(win, reward = 0) {
  const E = EVENTS[ev.cur];
  if (ev.cur === 'eclipse') { S.dayCycle = ev.prevCycle ?? true; day.t = ev.prevT ?? .3; }
  for (const s of ev.shards) scene.remove(s.m); ev.shards = [];
  if (win && reward) { const n = earn(0, reward); banner(`${E.icon} ${E.name}: concluído! +${n} 💎`, 3); sound.perk(); }
  else if (!win) banner(`${E.icon} ${E.name} acabou`, 2);
  ev.cur = null; ev.next = rand(90, 180); mission.text = ''; mission.marker = null;
}
export function stopEvent() { if (ev.cur) end(false); }
export function updateEvents(dt) {
  const free = S.playing && S.mode === 'free' && !mission.cur && !S.dungeon && !S.tutorial;
  if (!free) { if (ev.cur) end(false); return; }
  if (!ev.cur) { if ((ev.next -= dt) <= 0) start(['invasion', 'starfall', 'eclipse', 'golden'][Math.floor(Math.random() * 4)]); return; }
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
  } else if (ev.cur === 'golden') {
    const g = ev.mobs[0];
    mission.text = `✨ Pegue o espírito dourado (${Math.ceil(40 - ev.t)}s)`; mission.marker = g?.alive ? { x: g.pos.x, z: g.pos.z } : null;
    if (g?.alive && Math.random() < .6) glow.add(g.pos.x, g.pos.y + 1, g.pos.z, rv(1), rand(0, 2), rv(1), .8, .5, .1, [5, 4, 1], [1, .6, 0], 1, 0, 0);
    if (!g?.alive) end(true, 10); else if (ev.t > 40) { g.alive = false; scene.remove(g.g); end(false); }
  }
}
