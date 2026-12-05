// Pet mágico (v25): Faísca, uma raposinha espiritual que segue você, busca ervas e orbes e sobe de nível.
// @imports-begin
import * as THREE from 'three';
import { meta, saveMeta } from './talents.js';
import { camera, scene } from '../core/engine.js';
import { S, mods, player } from '../state.js';
import { groundY } from '../world/buildings.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { shockRing } from '../fx/spellfx.js';
import { collectHerb, herbList } from '../world/village2.js';
import { V, distXZ } from '../core/util.js';
import { damageEnemy, enemies, orbs } from '../enemies/enemies.js';
import { learn } from './book.js';
import { glow } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
import { withKind } from '../magic/spells.js';
import { zap } from '../magic/alts.js';
// @imports-end
//
// COMO ELE "PENSA" (uma máquina de estados bem simples):
//   seguir → fica flutuando um pouco atrás e ao lado de você, com uma mola (anda suave, sem tremer)
//   buscar → a cada meio segundo procura a erva ou o orbe mais perto dentro do raio de busca;
//            voa até lá; erva vai para a sua bolsa, orbe é trazido até você
//   atacar → a partir do nível 3, de tempos em tempos solta uma faísca no inimigo mais perto
// Cada coisa coletada dá 1 de experiência. Níveis: 5, 15, 35 e 70. Cada nível aumenta o raio de
// busca e a velocidade. Liga/desliga: botão 🦊, tecla L ou voz "raposa".

const LEVELS = [0, 5, 15, 35, 70];
meta.pet ??= { on: true, xp: 0, lvl: 1 };
export const pet = { g: null, pos: new THREE.Vector3(), vel: new THREE.Vector3(), target: null, think: 0, zapT: 3, carry: null };
const radius = () => 14 + meta.pet.lvl * 5, speed = () => 9 + meta.pet.lvl * 2;

function build() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#1d4ed8', emissiveIntensity: .5, roughness: .4, transparent: true, opacity: .92 });
  const light = new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#60a5fa', emissiveIntensity: .6, roughness: .5 });
  const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(.2, 2.5, 3.5) });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  add(new THREE.SphereGeometry(.28, 14, 10), body, 0, 0, 0).scale.set(1, .85, 1.35);   // corpo
  add(new THREE.SphereGeometry(.2, 14, 10), body, 0, .16, .32);                         // cabeça
  add(new THREE.ConeGeometry(.08, .22, 8).rotateX(Math.PI / 2), light, 0, .12, .5);       // focinho
  for (const s of [-1, 1]) { add(new THREE.ConeGeometry(.07, .2, 6), body, s * .1, .36, .3).rotation.z = -s * .25; add(new THREE.SphereGeometry(.03, 8, 6), eye, s * .08, .2, .48); }
  const tail = new THREE.Group(); tail.position.set(0, .05, -.32); g.add(tail);
  const tm = new THREE.Mesh(new THREE.ConeGeometry(.13, .55, 10).rotateX(-Math.PI / 2 - .5).translate(0, .12, -.25), light); tail.add(tm);
  g.userData.tail = tail;
  scene.add(g); pet.g = g;
  pet.pos.set(player.x - 1.5, groundY(player.x, player.z) + 1.4, player.z + 1.5);
}
export function togglePet() {
  meta.pet.on = !meta.pet.on; saveMeta();
  banner(meta.pet.on ? `🦊 Faísca voltou (nível ${meta.pet.lvl})` : '🦊 Faísca foi descansar', 2);
}
function gain() {
  meta.pet.xp++; const next = LEVELS[meta.pet.lvl];
  if (next !== undefined && meta.pet.xp >= next) {
    meta.pet.lvl++; banner(`🦊 Faísca subiu para o nível ${meta.pet.lvl}!${meta.pet.lvl === 3 ? ' Agora ela solta faíscas nos inimigos' : ' Busca mais longe e mais rápido'}`, 3.5);
    sound.perk(); shockRing(pet.pos.clone().setY(groundY(pet.pos.x, pet.pos.z) + .1), [1, 2.5, 5], .5, 4, .6, .2);
  }
  saveMeta();
}
function findTarget() {
  const R = radius(); let best = null, bd = R;
  for (const h of herbList()) if (h.alive) { const d = distXZ(h.pos, player); if (d < bd) { bd = d; best = { kind: 'herb', h }; } }
  for (const o of orbs) if (o.life > 0) { const d = distXZ(o.m.position, player); if (d > 9 && d < bd) { bd = d; best = { kind: 'orb', o }; } } // orbe perto você já puxa sozinho
  return best;
}
export function updatePet(dt, now) {
  const on = S.playing && meta.pet.on && !S.ar;
  if (!pet.g) { if (!on) return; build(); learn('pet'); }
  pet.g.visible = on; if (!on) return;
  // escolhe o que fazer
  if ((pet.think -= dt) <= 0) { pet.think = .5; if (!pet.target || (pet.target.kind === 'herb' && !pet.target.h.alive) || (pet.target.kind === 'orb' && pet.target.o.life <= 0)) pet.target = findTarget(); }
  // para onde ir
  const t = pet.target;
  let goal;
  if (t?.kind === 'herb') goal = V(t.h.pos.x, t.h.pos.y + .8, t.h.pos.z);
  else if (t?.kind === 'orb') goal = t.o.m.position.clone();
  else { const s = Math.sin(player.yaw), c = Math.cos(player.yaw); goal = V(player.x + s * 1.8 + c * 1.3, groundY(player.x, player.z) + 1.5 + Math.sin(now / 500) * .2, player.z + c * 1.8 - s * 1.3); }
  // mola: acelera na direção do alvo e freia (amortecimento) — movimento suave, sem teleporte
  const to = goal.clone().sub(pet.pos), d = to.length(), maxV = t ? speed() : Math.max(6, d * 3);
  pet.vel.addScaledVector(to.normalize().multiplyScalar(Math.min(maxV, d * 6)).sub(pet.vel), Math.min(1, dt * 5));
  pet.pos.addScaledVector(pet.vel, dt);
  const floor = groundY(pet.pos.x, pet.pos.z) + .5; if (pet.pos.y < floor) pet.pos.y = floor;
  if (d > 60) pet.pos.set(player.x, groundY(player.x, player.z) + 2, player.z); // ficou muito para trás (teleporte, dragão): reaparece
  // chegou no alvo
  if (t && d < 1) {
    if (t.kind === 'herb') collectHerb(t.h); else t.o.m.position.set(player.x, camera.position.y - .8, player.z); // orbe: entregue na sua mão
    gain(); pet.target = null;
    for (let i = 0; i < 10; i++) glow.add(pet.pos.x, pet.pos.y, pet.pos.z, rv(2), rand(1, 3), rv(2), .5, .3, .05, [1, 2.5, 5], [.2, .5, 1], 1, 0, 0);
  }
  // nível 3+: faísca no inimigo mais perto (só onde inimigos levam dano de verdade)
  if (meta.pet.lvl >= 3 && (pet.zapT -= dt) <= 0) {
    pet.zapT = 2.2 - meta.pet.lvl * .2;
    let best = null, bd = 16; for (const e of enemies) if (e.alive && !e.puppet) { const dd = e.pos.distanceTo(pet.pos); if (dd < bd) { bd = dd; best = e; } }
    if (best) { const to2 = best.pos.clone().add(V(0, best.height * .6, 0)); zap(pet.pos.clone(), to2); withKind('bolt', () => damageEnemy(best, (.8 + meta.pet.lvl * .3) * mods.dmg, pet.pos, 2)); }
  }
  // aparência: olha para onde vai, abana o rabo, deixa um rastro de brilho
  pet.g.position.copy(pet.pos);
  if (pet.vel.lengthSq() > .3) pet.g.rotation.y = Math.atan2(pet.vel.x, pet.vel.z);
  pet.g.userData.tail.rotation.y = Math.sin(now / 150) * .5;
  pet.g.rotation.z = Math.sin(now / 400) * .08;
  if (Math.random() < .5) glow.add(pet.pos.x + rv(.2), pet.pos.y - .1, pet.pos.z + rv(.2), rv(.3), rand(-.2, .4), rv(.3), .4, .25, .04, [.6, 1.6, 3.5], [.1, .3, .8], 1, 0, 0);
}
