// Acampamentos inimigos: fortes fixos pelo mapa. Chegue perto, derrote a guarnição e o líder de
// @imports-begin
import * as THREE from 'three';
import { earn, meta, saveMeta } from '../meta/talents.js';
import { flagAt, heightAt } from './terrain.js';
import { EDGE, F_BUILD, F_ROAD, F_WATER } from './mapdata.js';
import { Kit, M, boxGeo } from '../core/materials.js';
import { rand, rv } from '../core/math.js';
import { scene } from '../core/engine.js';
import { S, player } from '../state.js';
import { mission } from '../meta/missions.js';
import { disposeEnemy, dropOrb, killEnemy, makeElite, spawnEnemy } from '../enemies/enemies.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { stat } from '../meta/stats.js';
import { V } from '../core/util.js';
import { runeBurst } from '../fx/impact.js';
import { spawnQueue } from './freeplay.js';
// @imports-end
// elite, e o acampamento vira território seu (bandeira azul, baú com cristais). Fica salvo.
// Só no modo Livre. A guarnição nasce quando você chega a 70 m (não fica gastando processamento
// longe) e some se você for embora para longe sem terminar.

export const CAMPS = [
  { id: 'c1', name: 'Forte do Corvo', a: .4, d: 430 }, { id: 'c2', name: 'Paliçada Rubra', a: 1.5, d: 520 },
  { id: 'c3', name: 'Toca dos Ossos', a: 2.5, d: 460 }, { id: 'c4', name: 'Bastião Partido', a: 3.5, d: 560 },
  { id: 'c5', name: 'Acampamento Cinza', a: 4.5, d: 420 }, { id: 'c6', name: 'Torre do Uivo', a: 5.5, d: 540 }
];
meta.camps ??= {};
const ok = (x, z) => !(flagAt(x, z) & (F_WATER | F_ROAD | F_BUILD)) && Math.abs(x) < EDGE - 40 && Math.abs(z) < EDGE - 40;
export function buildCamps() {
  for (const c of CAMPS) {
    c.x = Math.cos(c.a) * c.d; c.z = Math.sin(c.a) * c.d;
    for (let k = 0; k < 40 && !ok(c.x, c.z); k++) { c.x += 9; c.z -= 6; }
    const y = heightAt(c.x, c.z), k = new Kit();
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, h = rand(2.6, 3.4); k.add(boxGeo(.45, h, .45, 1), M.wood, Math.cos(a) * 11, h / 2 - .3, Math.sin(a) * 11); } // paliçada
    for (const [tx, tz] of [[-4, 3], [4, -2]]) k.add(new THREE.ConeGeometry(2.6, 3.2, 6), M.sail, tx, 1.6, tz); // tendas
    k.add(boxGeo(.25, 7, .25, 1), M.wood, 0, 3.5, 0);
    const g = k.build(); g.position.set(c.x, y, c.z); scene.add(g);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshStandardMaterial({ color: '#b91c1c', side: THREE.DoubleSide, emissive: new THREE.Color(.15, 0, 0) }));
    flag.position.set(c.x + 1.1, y + 6.3, c.z); scene.add(flag);
    const chest = new THREE.Mesh(boxGeo(1.4, .9, .9, 1), M.wood); chest.position.set(c.x, y + .45, c.z + 2); scene.add(chest);
    Object.assign(c, { y, g, flag, chest, mobs: [], active: false });
    paint(c);
  }
}
const isFree = () => S.playing && S.mode === 'free' && !mission.cur && !S.dungeon && !S.tutorial;
function paint(c) { const won = meta.camps[c.id]; c.flag.material.color.set(won ? '#2563eb' : '#b91c1c'); c.flag.material.emissive.setRGB(won ? 0 : .15, 0, won ? .2 : 0); c.chest.visible = !won; }
export function updateCamps(dt, now) {
  if (S.firstRun) return; // primeira aventura: mundo calmo
  for (const c of CAMPS) {
    if (!c.flag) continue;
    c.flag.rotation.y = Math.sin(now / 700 + c.a) * .25;
    const d = Math.hypot(player.x - c.x, player.z - c.z);
    if (!isFree() || meta.camps[c.id]) { if (c.active) despawn(c); continue; }
    if (!c.active && d < 70) { // chegou: nasce a guarnição
      c.active = true; c.mobs = [];
      const pool = ['knight', 'archer', 'skeleton', 'shaman', 'assassin', 'mirror'];
      for (let i = 0; i < 6; i++) spawnQueue.push(() => { if (!c.active) return; const a = rand(0, 7); const e = spawnEnemy(pool[i % pool.length], { x: c.x + Math.cos(a) * rand(3, 8), z: c.z + Math.sin(a) * rand(3, 8) }); if (e && c.active) c.mobs.push(e); }); // um por quadro
      spawnQueue.push(() => { if (!c.active) return; const lead = spawnEnemy(Math.random() < .5 ? 'golem' : 'knight', { x: c.x, z: c.z - 3 }); if (lead && c.active) { makeElite(lead); c.mobs.push(lead); } });
      banner(`🏰 ${c.name}: derrote a guarnição e o líder!`, 3);
    }
    if (c.active && d > 160) { despawn(c); continue; } // foi embora: desfaz (volta a nascer na próxima visita)
    if (c.active && c.mobs.length >= 7 && c.mobs.every(e => !e.alive)) { // >= 7: só depois de todos terem nascido // conquistado
      c.active = false; meta.camps[c.id] = true; saveMeta(); paint(c);
      const got = earn(0, 25); banner(`🏰 ${c.name} conquistado! Agora é território seu. +${got} 💎`, 4); sound.perk(); stat('camps', 1);
      for (let i = 0; i < 4; i++) dropOrb(V(c.x + rv(3), c.y + 1, c.z + rv(3)), i % 2 ? 'hp' : 'mp');
      runeBurst(V(c.x, c.y + .2, c.z), { size: 22, ground: true, color: [.6, 1.2, 2.4] });
    }
  }
}
function despawn(c) { for (const e of c.mobs) if (e.alive) { killEnemy(e, e.pos, 0, true); scene.remove(e.g); disposeEnemy(e); } c.mobs = []; c.active = false; }
export const campMarks = () => CAMPS.filter(c => c.flag).map(c => ({ x: c.x, z: c.z, won: !!meta.camps[c.id], name: c.name }));
