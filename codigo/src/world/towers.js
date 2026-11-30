// Defesa da vila (modo batalha): construa com mana onde estiver mirando.
// @imports-begin
import * as THREE from 'three';
import { groundHit, rayAt } from '../aim.js';
import { banner } from '../ui/hud.js';
import { boltMat, flatForward, freezeEnemy, spend, tube, zigzag } from '../magic/spells.js';
import { V, distXZ, prune } from '../core/util.js';
import { heightAt } from './terrain.js';
import { frostMark, shockRing, spike } from '../fx/spellfx.js';
import { rand } from '../core/math.js';
import { hashRemove, makeThing } from './things.js';
import { M } from '../core/materials.js';
import { scene } from '../core/engine.js';
import { ELEC, dust, sparks } from '../fx/particles.js';
import { sound } from '../core/audio.js';
import { stat } from '../meta/stats.js';
import { damageEnemy, enemies } from '../enemies/enemies.js';
import { bolts } from '../fx/destruction.js';
import { elemMul, react } from '../magic/elements.js';
import { mods } from '../state.js';
// @imports-end
//   🧱 Muro: espinhos de pedra que bloqueiam o caminho por 40 s
//   ⚡ Torre de raio: atira no inimigo mais perto a cada 1,4 s, por 60 s
//   ❄️ Armadilha de gelo: congela quem pisar (3 cargas)
export const BUILDS = {
  wall: { icon: '🧱', name: 'Muro', cost: 30 },
  tower: { icon: '⚡', name: 'Torre de raio', cost: 55 },
  trap: { icon: '❄️', name: 'Armadilha de gelo', cost: 35 }
};
export const builds = [];
export const buildUi = { open: false };
export function placeBuild(kind) {
  const hit = groundHit(rayAt(innerWidth / 2, innerHeight * .55), 40);
  if (!hit) { banner('Mire no chão, a até 40 m', 1.5); return; }
  if (builds.length >= 6) { banner('Máximo de 6 construções', 1.5); return; }
  if (!spend('build', BUILDS[kind].cost)) return;
  const p = V(hit.x, heightAt(hit.x, hit.z), hit.z), b = { kind, pos: p, life: kind === 'wall' ? 40 : 60, cd: 0, parts: [], solids: [] };
  if (kind === 'wall') {
    const f = flatForward(), side = V(-f.z, 0, f.x);
    for (let i = -4; i <= 4; i++) {
      const x = p.x + side.x * i * 1.3, z = p.z + side.z * i * 1.3;
      spike(x, z, rand(1.1, 1.5), .08, b.life);
      b.solids.push(makeThing({ pos: V(x, heightAt(x, z), z), radius: .9, height: 4, kind: 'wall', solid: true, hp: 99 }));
    }
  } else if (kind === 'tower') {
    const g = new THREE.Group(); g.position.copy(p);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.3, 5, 8), M.stone || M.rock).translateY(2.5));
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 3, 7) })); crystal.position.y = 6; g.add(crystal);
    scene.add(g); b.parts.push(g); b.crystal = crystal;
    b.solids.push(makeThing({ pos: p.clone(), radius: 1.3, height: 6, kind: 'wall', solid: true, hp: 99 }));
  } else {
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 2.5, 4), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.copy(p).add(V(0, .15, 0)); scene.add(ring); b.parts.push(ring); b.charges = 3;
    frostMark(p, 3);
  }
  builds.push(b); shockRing(p, [2, 2.5, 4], 1, 6, .5, .3); dust(p, 10, 3, 2); sound.crumble(p); stat('builds', 1);
}
function removeBuild(b) {
  for (const g of b.parts) scene.remove(g);
  for (const t of b.solids) { t.dead = true; hashRemove(t); }
  b.done = true;
}
export function clearBuilds() { for (const b of builds) removeBuild(b); builds.length = 0; }
export function updateBuilds(dt, now) {
  for (const b of builds) {
    b.life -= dt;
    if (b.kind === 'tower') {
      b.crystal.rotation.y += dt * 2; b.crystal.position.y = 6 + Math.sin(now / 400) * .2;
      if ((b.cd -= dt) <= 0) {
        let best = null, bd = 30;
        for (const e of enemies) if (e.alive && !e.cloak) { const d = distXZ(e.pos, b.pos); if (d < bd) { bd = d; best = e; } }
        if (best) {
          b.cd = 1.4;
          const from = b.pos.clone().add(V(0, 6, 0)), to = best.pos.clone().add(V(0, best.height * .6, 0));
          const mesh = new THREE.Mesh(tube(zigzag(from, to, 8, 1), .09), boltMat); scene.add(mesh); bolts.push({ mesh, life: .12 });
          react(best, 'bolt', from); damageEnemy(best, 2.5 * mods.dmg * elemMul('bolt'), from, 3); sparks(to, 10, ELEC, 6);
        }
      }
    } else if (b.kind === 'trap') {
      b.parts[0].material.opacity = .5 + Math.sin(now / 200) * .25;
      for (const e of enemies) if (e.alive && !e.flying && !(e.frozen > 0) && b.charges > 0 && distXZ(e.pos, b.pos) < 3) { freezeEnemy(e); b.charges--; }
      if (b.charges <= 0) b.life = 0;
    }
    if (b.life <= 0) removeBuild(b);
  }
  prune(builds, b => !b.done);
}
