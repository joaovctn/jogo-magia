// Objetos destrutíveis: busca espacial (hash) e agrupamento de malhas
// @imports-begin
import * as THREE from 'three';
import { flagAt, heightAt, markArea } from './terrain.js';
import { scene } from '../core/engine.js';
import { EDGE, F_BUILD, F_FIELD, F_ROAD, F_WATER, GF } from './mapdata.js';
import { S } from '../state.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dungeonCollide } from './dungeon.js';
import { recBreak } from '../meta/replay.js';
import { dropStatic } from '../fx/physics.js';
import { stat } from '../meta/stats.js';
// @imports-end
// @exported
export const things = [], HASH = new Map(), HC = 20, buildings = [];
export const hk = (x, z) => Math.floor(x / HC) * 100003 + Math.floor(z / HC);
export function hashAdd(t) { t.hk = hk(t.pos.x, t.pos.z); let a = HASH.get(t.hk); if (!a) HASH.set(t.hk, a = []); a.push(t); }
export function hashRemove(t) { const a = HASH.get(t.hk); if (a) { const i = a.indexOf(t); if (i >= 0) a.splice(i, 1); } }
export function near(x, z, r) {
  const out = [], R = r + 30;
  for (let cx = Math.floor((x - R) / HC); cx <= Math.floor((x + R) / HC); cx++)
    for (let cz = Math.floor((z - R) / HC); cz <= Math.floor((z + R) / HC); cz++) { const a = HASH.get(cx * 100003 + cz); if (a) for (const t of a) out.push(t); }
  return out;
}
export const effR = t => t.box ? Math.hypot(t.box.hw, t.box.hd) * .75 : t.radius;
export function makeThing(t) { t.solid ??= true; t.hp ??= 1; things.push(t); hashAdd(t); return t; }
export function addThing(group, x, z, rot, props) {
  group.position.set(x, props.y ?? heightAt(x, z), z); group.rotation.y = rot;
  scene.add(group); group.updateMatrixWorld(true);
  const t = makeThing({ group, pos: group.position, rot, hp: 3, kind: 'building', ...props, take() { return this.group; } });
  if (t.box) t.box.rot = rot;
  if (props.mark !== false) markArea(x, z, t.radius || 0, F_BUILD, t.box);
  if (props.batch === false) buildings.push(t); else batchAdd(t);
  return t;
}
// agrupamento: as construções de cada região de 120 m viram uma malha por material.
// Menos chamadas de desenho = mais FPS. Ao destruir algo, só aquela região é remontada.
export const BCELL = 120, batches = new Map();
export function batchAdd(t) {
  const parts = [];
  // cópia EXCLUSIVA desta construção (baked): pode ser liberada quando a peça solta sumir
  t.group.traverse(o => { if (o.isMesh) { const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); geo.userData.baked = true; parts.push({ mat: o.material, geo }); } });
  scene.remove(t.group);
  t.parts = parts; t.cell = Math.floor(t.pos.x / BCELL) * 1000 + Math.floor(t.pos.z / BCELL);
  let b = batches.get(t.cell);
  if (!b) batches.set(t.cell, b = { things: new Set(), meshes: [], dirty: true, x: (Math.floor(t.pos.x / BCELL) + .5) * BCELL, z: (Math.floor(t.pos.z / BCELL) + .5) * BCELL });
  b.things.add(t); b.dirty = true;
  t.take = function () {
    if (this.loose) return this.loose;
    const g = new THREE.Group();
    for (const p of this.parts) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = m.receiveShadow = true; g.add(m); }
    scene.add(g); g.updateMatrixWorld(true);
    const bb = batches.get(this.cell); bb.things.delete(this); bb.dirty = true;
    return this.loose = g;
  };
}
export function rebuildBatches() {
  for (const b of batches.values()) {
    if (!b.dirty) continue;
    b.dirty = false;
    b.meshes.forEach(m => { scene.remove(m); m.geometry.dispose(); }); b.meshes = [];
    const byMat = new Map();
    for (const t of b.things) for (const p of t.parts) { if (!byMat.has(p.mat)) byMat.set(p.mat, []); byMat.get(p.mat).push(p.geo); }
    for (const [mat, list] of byMat) {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.world = true; if (S.ar) m.layers.disable(0); scene.add(m); b.meshes.push(m);
    }
  }
}
export function blocked(x, z, r) { // posição livre para construir ou plantar
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return true;
  for (let gz = z - r; gz <= z + r; gz += GF) for (let gx = x - r; gx <= x + r; gx += GF) if (flagAt(gx, gz) & (F_ROAD | F_WATER | F_BUILD | F_FIELD)) return true;
  return false;
}
export function claim(t) {
  if (t.dead) return null;
  t.dead = true; stat('destroyed', 1); // contador para os contratos do modo Livre
  const i = things.indexOf(t); if (i >= 0) { things[i] = things[things.length - 1]; things.pop(); }
  hashRemove(t); t.onDestroy?.(); dropStatic(t); // a caixa de colisão da física sai junto
  S.score += t.kind === 'building' ? 25 : t.kind === 'tree' ? 2 : 1; recBreak(t.kind);
  return t.take();
}
// colisão: empurra um círculo para fora de caixas (casas, muros) e círculos (árvores, torres)
export function pushOut(p, pr) {
  dungeonCollide(p, pr);
  for (const t of near(p.x, p.z, pr + 2)) {
    if (!t.solid || t.dead) continue;
    const dx = p.x - t.pos.x, dz = p.z - t.pos.z;
    if (t.box) {
      const c = Math.cos(t.rot), s = Math.sin(t.rot);
      let lx = dx * c - dz * s, lz = dx * s + dz * c;
      const ex = t.box.hw + pr - Math.abs(lx), ez = t.box.hd + pr - Math.abs(lz);
      if (ex > 0 && ez > 0) { if (ex < ez) lx += Math.sign(lx) * ex; else lz += Math.sign(lz) * ez; p.x = t.pos.x + lx * c + lz * s; p.z = t.pos.z - lx * s + lz * c; }
    } else {
      const d = Math.hypot(dx, dz) || 1, min = t.radius + pr;
      if (d < min) { p.x += dx / d * (min - d); p.z += dz / d * (min - d); }
    }
  }
}
