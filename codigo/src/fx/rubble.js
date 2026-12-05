// Escombros (v24.2): pedaços com forma de verdade em vez de cubos, desenhados em lote.
// @imports-begin
import * as THREE from 'three';
import { M } from '../core/materials.js';
import { Q } from '../config.js';
import { scene } from '../core/engine.js';
import { addBox, removeBody } from './physics.js';
import { rand, rv } from '../core/math.js';
import { V, prune } from '../core/util.js';
import { heightAt } from '../world/terrain.js';
// @imports-end
//
// O QUE MUDOU
// Antes, todo destroço era o MESMO cubo esticado, com a textura da parede inteira esticada nele.
// Por isso parecia Minecraft. Agora cada material quebra do seu jeito:
//   pedra/telha de ardósia → lascas irregulares (poliedro com os cantos sorteados)
//   parede de reboco/enxaimel → placas quebradas (caixa subdividida e amassada)
//   madeira → tábuas e vigas com a ponta lascada
//   telhado → telhas finas, muitas e leves
//   árvore → toras e tufos de folhas
// E sobra cascalho miúdo que só quica (sem física pesada).
//
// POR QUE FICOU MAIS LEVE
// "InstancedMesh": em vez de 1 objeto por pedaço (200 pedaços = 200 desenhos por quadro), cada
// combinação forma + material é UM objeto que desenha todas as cópias de uma vez, cada uma com a
// sua posição (uma matriz). A física continua mexendo num "fantasma" (Object3D fora da cena) e,
// a cada quadro, copiamos a posição do fantasma para a cópia certa dentro do lote.
// Só os pedaços grandes ganham corpo físico; telhas, folhas e cascalho quicam com uma conta simples.

// ---------- formas ----------
const rng = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); // sorteio fixo: as formas saem iguais em toda máquina
// amassa uma geometria: cada canto (mesma posição) anda a mesma quantidade, então as faces não se separam
function jitter(geo, amt, ends = null) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, off = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (ends && Math.abs(v.x) < ends) continue; // tábua: só lasca as pontas
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let o = off.get(key); if (!o) off.set(key, o = [(rng() - .5) * amt, (rng() - .5) * amt, (rng() - .5) * amt]);
    p.setXYZ(i, v.x + o[0], v.y + o[1], v.z + o[2]);
  }
  g.computeVertexNormals(); // sem índice = cada face com a sua normal: aspecto facetado, de pedra quebrada
  return g;
}
let GEO = null;
function buildGeo() {
  GEO = {
    rock: [jitter(new THREE.IcosahedronGeometry(.6, 0), .32), jitter(new THREE.DodecahedronGeometry(.6, 0), .28), jitter(new THREE.IcosahedronGeometry(.6, 1), .22).scale(1, .7, 1)],
    slab: [jitter(new THREE.BoxGeometry(1, .32, .8, 2, 1, 2), .16), jitter(new THREE.BoxGeometry(.8, .3, 1, 2, 1, 2), .2)],
    plank: [jitter(new THREE.BoxGeometry(2, .12, .4, 6, 1, 1), .14, .8), jitter(new THREE.BoxGeometry(2.2, .26, .26, 6, 1, 1), .12, .9)],
    tile: [jitter(new THREE.BoxGeometry(.6, .07, .42, 2, 1, 1), .05)],
    leaf: [jitter(new THREE.IcosahedronGeometry(.6, 0), .35)],
    log: [new THREE.CylinderGeometry(.24, .28, 1.8, 7).rotateZ(Math.PI / 2)],
    gravel: [jitter(new THREE.TetrahedronGeometry(.3, 0), .12), jitter(new THREE.OctahedronGeometry(.25, 0), .1)]
  };
  for (const list of Object.values(GEO)) for (const g of list) g.computeBoundingSphere();
}
// material → jeito de quebrar
let KIND = null;
export function kindOf(m) {
  if (!KIND) KIND = new Map([[M.stone, 'rock'], [M.rock, 'rock'], [M.golem, 'rock'], [M.slate, 'tile'], [M.roof, 'tile'], [M.thatch, 'tile'],
    [M.wood, 'plank'], [M.barn, 'plank'], [M.bark, 'log'], [M.birchBark, 'log'], [M.leaves, 'leaf'], [M.pine, 'leaf'],
    [M.timber, 'slab'], [M.timberCream, 'slab'], [M.timberOchre, 'slab'], [M.plaster, 'slab']].filter(([m]) => m));
  return KIND.get(m) || (m && !m.transparent && m.side !== THREE.DoubleSide && m.isMeshStandardMaterial ? 'rock' : null);
}

// ---------- lotes (um InstancedMesh por forma + material) ----------
const pools = new Map(), CAP = 48, ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function pool(geo, mat) {
  const key = geo.uuid + mat.uuid;
  let p = pools.get(key);
  if (!p) {
    const mesh = new THREE.InstancedMesh(geo, mat, CAP);
    mesh.castShadow = !!Q.shadow; mesh.receiveShadow = false; mesh.frustumCulled = false; // os pedaços se espalham; testar o lote inteiro não compensa
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < CAP; i++) mesh.setMatrixAt(i, ZERO);
    mesh.count = 0; scene.add(mesh);
    p = { mesh, free: [...Array(CAP).keys()].reverse(), used: [], top: 0 };
    pools.set(key, p);
  }
  return p;
}
export const rubble = [];
function release(r) {
  removeBody(r.body); r.body = null;
  r.p.mesh.setMatrixAt(r.slot, ZERO); r.p.mesh.instanceMatrix.needsUpdate = true;
  r.p.free.push(r.slot); r.dead = true;
}
// cria um pedaço. kind: rock/slab/plank/tile/leaf/log/gravel
export function spawnRubble(kind, mat, pos, vel, size = 1, phys = true, life = rand(7, 11)) {
  if (!GEO) buildGeo();
  const list = GEO[kind] || GEO.rock, geo = list[(rng() * list.length) | 0], p = pool(geo, mat);
  if (!p.free.length) { const old = rubble.find(r => !r.dead && r.p === p); if (old) release(old); else return null; } // lote cheio: recicla o mais antigo
  const slot = p.free.pop(); p.mesh.count = Math.max(p.mesh.count, slot + 1);
  const o = new THREE.Object3D(); o.position.copy(pos); o.rotation.set(rng() * 6, rng() * 6, rng() * 6);
  const s = size * (.75 + rng() * .5); o.scale.set(s * (.8 + rng() * .4), s * (.8 + rng() * .4), s * (.8 + rng() * .4));
  const spin = V(rv(8), rv(8), rv(8));
  const r = { p, slot, o, v: vel.clone(), spin, life, body: null, kind, rest: 0 };
  if (phys) {
    geo.computeBoundingBox(); const b = geo.boundingBox, half = V((b.max.x - b.min.x) * .42 * o.scale.x, (b.max.y - b.min.y) * .42 * o.scale.y, (b.max.z - b.min.z) * .42 * o.scale.z);
    r.body = addBox(o, { half, vel, spin, mass: kind === 'tile' || kind === 'leaf' ? .5 : 2 });
  }
  rubble.push(r); return r;
}
// Parede de enxaimel: a textura tem as vigas escuras desenhadas. Num caco pequeno ela vira riscos
// pretos sem sentido. O miolo de uma parede é reboco: usamos a textura de reboco com a mesma cor.
const slabMats = new Map();
function slabMat(m) {
  if (m.map !== M.timber.map) return m;
  let s = slabMats.get(m); if (!s) { s = M.plaster.clone(); s.color.copy(m.color).multiplyScalar(.92); slabMats.set(m, s); }
  return s;
}
// quanto de cada coisa sai de um material, para um "tamanho" de destruição (1 = casa inteira)
export function burst(mats, center, spread, height, from, force, amount = 1) {
  const kinds = mats.map(m => [kindOf(m), m]).filter(([k]) => k).map(([k, m]) => [k, k === 'slab' ? slabMat(m) : m]);
  if (!kinds.length) kinds.push(['rock', M.stone]);
  const budget = Math.max(4, Math.round(26 * amount * (Q.debris >= 150 ? 1 : .6))); // celular/gráfico baixo: menos pedaços
  let n = 0;
  for (let i = 0; i < budget; i++) {
    const [k, m] = kinds[i % kinds.length];
    const pos = V(center.x + rv(spread), center.y + rand(.3, height), center.z + rv(spread));
    pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + .5);
    const dir = pos.clone().sub(from).setY(0); if (dir.lengthSq() < .01) dir.set(rv(1), 0, rv(1));
    const v = dir.normalize().multiplyScalar(rand(4, 16) * force); v.y = rand(4, 14) * force;
    const light = k === 'tile' || k === 'leaf';
    const big = k === 'slab' || k === 'rock' ? rand(.9, 1.7) * Math.min(1.4, .6 + amount) : k === 'plank' || k === 'log' ? rand(.8, 1.2) : rand(.8, 1.3);
    // só alguns pedaços grandes recebem física de verdade (é a parte cara); os leves quicam na conta simples
    spawnRubble(k, m, pos, v, big, !light && n++ < 10 * amount + 2);
  }
  // cascalho miúdo: barato, dá textura à explosão
  const gm = kinds.find(([k]) => k === 'rock' || k === 'slab')?.[1] || kinds[0][1];
  for (let i = 0; i < Math.round(14 * amount); i++) {
    const pos = V(center.x + rv(spread * .6), center.y + rand(.3, height * .6), center.z + rv(spread * .6));
    spawnRubble('gravel', gm, pos, V(rv(10), rand(4, 12), rv(10)).multiplyScalar(force), rand(.6, 1.3), false, rand(3, 5));
  }
}
const touched = new Set();
export function updateRubble(dt) {
  touched.clear();
  for (const r of rubble) {
    if (r.dead) continue;
    r.life -= dt;
    if (r.body && !r.body.gone) { if (r.life < 1) { removeBody(r.body); r.body = null; r.v.set(0, 0, 0); r.spin.set(0, 0, 0); } } // a física move o fantasma
    else if (r.rest < 1) { // conta simples: gravidade + quique amortecido
      r.v.y -= 26 * dt; r.o.position.addScaledVector(r.v, dt);
      r.o.rotation.x += r.spin.x * dt; r.o.rotation.y += r.spin.y * dt; r.o.rotation.z += r.spin.z * dt;
      const gy = heightAt(r.o.position.x, r.o.position.z) + .12 * r.o.scale.y;
      if (r.o.position.y < gy) { r.o.position.y = gy; r.v.multiplyScalar(.4); r.v.y = Math.abs(r.v.y) * .35; r.spin.multiplyScalar(.5); if (r.v.lengthSq() < .5) r.rest = 1; }
    }
    if (r.life < 1) r.o.position.y -= 1.6 * dt; // afunda no chão antes de sumir
    if (r.life <= 0) { release(r); continue; }
    r.o.updateMatrix(); r.p.mesh.setMatrixAt(r.slot, r.o.matrix); touched.add(r.p);
  }
  for (const p of touched) p.mesh.instanceMatrix.needsUpdate = true;
  if (rubble.length > 64 && rubble.some(r => r.dead)) prune(rubble, r => !r.dead);
}
export function clearRubble() { for (const r of rubble) if (!r.dead) release(r); rubble.length = 0; }
export const rubbleStats = () => ({ alive: rubble.filter(r => !r.dead).length, pools: pools.size, phys: rubble.filter(r => r.body && !r.body.gone).length });
