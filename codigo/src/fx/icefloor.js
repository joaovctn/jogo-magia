// Gelo no lago: a Nevasca sobre a água cria placas de gelo em que dá para andar por 30 s.
// @imports-begin
import * as THREE from 'three';
import { WATER, waterLevelAt } from '../world/mapdata.js';
import { rand, rv } from '../core/math.js';
import { scene } from '../core/engine.js';
import { walkSurfaces } from '../world/buildings.js';
import { sparks } from './particles.js';
import { V } from '../core/util.js';
// @imports-end
// Reaproveita as "superfícies andáveis" (walkSurfaces, as mesmas do píer): groundY() já devolve a
// altura delas, então você (e os inimigos) andam por cima sem mudar nada no movimento.
// Cada placa: um hexágono branco-azulado logo acima da água + uma superfície quadrada por baixo.
// v25.2: a altura vem de waterLevelAt — antes era sempre o nível do LAGO, e no rio (que fica mais
// baixo) as placas nasciam flutuando no ar.
const plates = [], MAX = 36;
const geo = new THREE.CylinderGeometry(1, 1, .18, 6);
const mat = new THREE.MeshStandardMaterial({ color: '#dff4ff', roughness: .15, metalness: .1, transparent: true, opacity: .88, emissive: new THREE.Color(.05, .12, .2) });
export function iceAt(x, z, r) {
  if (plates.some(p => Math.hypot(p.x - x, p.z - z) < r * .7)) return; // já tem gelo aqui
  if (plates.length >= MAX) kill(plates[0]);
  const wy = waterLevelAt(x, z);
  const m = new THREE.Mesh(geo, mat.clone()); m.position.set(x, wy + .08, z); m.scale.set(r, 1, r); m.rotation.y = rand(0, 7); m.receiveShadow = true; scene.add(m);
  const surf = { x, z, rot: 0, hw: r * .82, hd: r * .82, y: wy + .17, alive: true };
  walkSurfaces.push(surf); plates.push({ x, z, y: wy, m, surf, life: 30 });
}
function kill(p) { p.surf.alive = false; scene.remove(p.m); p.m.material.dispose(); p.dead = true; const i = walkSurfaces.indexOf(p.surf); if (i >= 0) walkSurfaces.splice(i, 1); }
export function updateIce(dt) {
  for (const p of plates) {
    p.life -= dt;
    if (p.life < 4) { p.m.material.opacity = .88 * Math.max(0, p.life / 4); if (Math.random() < dt * 3) sparks(V(p.x + rv(1), p.y + .2, p.z + rv(1)), 1, [2, 2.6, 3], 1); } // rachando: vai derreter
    if (p.life <= 0) kill(p);
  }
  for (let i = plates.length - 1; i >= 0; i--) if (plates[i].dead) plates.splice(i, 1);
}
export function clearIce() { for (const p of plates) kill(p); plates.length = 0; }
