// Mira: projeção na tela, raio até o chão, mira assistida e o marcador no chão
// @imports-begin
import * as THREE from 'three';
import { camera, scene } from './core/engine.js';
import { clamp } from './core/math.js';
import { V, distXZ } from './core/util.js';
import { groundY } from './world/buildings.js';
import { heightAt } from './world/terrain.js';
import { enemies } from './enemies/enemies.js';
import { lastAim } from './magic/combat2.js';
// @imports-end
// @exported
export const toScreen = p => { const s = p.clone().project(camera); return { x: (s.x + 1) / 2 * innerWidth, y: (1 - s.y) / 2 * innerHeight, front: s.z < 1 && s.z > -1 }; };
export const ray = new THREE.Raycaster();
export const rayAt = (x, y) => { ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera); return ray.ray.clone(); };
export function segDist2D(p, a, b) { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); }
export function groundHit(r, max = 300) {
  const p = V();
  for (let t = 1; t < max; t += 1.5) { r.at(t, p); const g = groundY(p.x, p.z); if (p.y < g) return p.setY(g); }
  return null;
}
export function aimPoint(s) { Object.assign(lastAim, { x: s.x, y: s.y, t: performance.now() }); const r = rayAt(s.x, s.y), hit = groundHit(r); if (hit) return hit; const p = r.at(120, V()); return p.setY(heightAt(p.x, p.z)); }
// mira assistida: se tem inimigo perto do ponto, o poder vai nele
export function assist(p, r = 14) {
  let best = null, bd = r;
  for (const e of enemies) { if (!e.alive) continue; const d = distXZ(e.pos, p); if (d < bd) { bd = d; best = e; } }
  return best ? V(best.pos.x, groundY(best.pos.x, best.pos.z), best.pos.z) : p;
}
export const reticle = new THREE.Group();
for (const [a, b] of [[.93, 1], [.2, .26]]) reticle.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 64).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(3, .4, .1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
reticle.renderOrder = 4; reticle.visible = false; scene.add(reticle);
// alvo mais próximo da posição na tela (para a telecinese): inimigos têm prioridade
export function screenPick(s, things, enemies, maxDist = 70) {
  let best = null, bd = 80;
  const test = (obj, p, bonus) => {
    if (p.distanceTo(camera.position) > maxDist) return;
    const q = toScreen(p); if (!q.front) return;
    const d = Math.hypot(q.x - s.x, q.y - s.y) - bonus;
    if (d < bd) { bd = d; best = obj; }
  };
  for (const e of enemies) if (e.alive && !e.held && !e.huge) test({ enemy: e }, e.pos.clone().setY(e.pos.y + e.height * .5), 25);
  for (const t of things) if (!t.dead && t.kind !== 'building') test({ thing: t }, t.pos.clone().setY(t.pos.y + Math.min(t.height, 6) * .5), 0);
  return best;
}
