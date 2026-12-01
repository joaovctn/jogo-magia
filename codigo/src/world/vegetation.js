// Vegetação e objetos instanciados: árvores com 2 níveis de detalhe, grama e trigo
// @imports-begin
import * as THREE from 'three';
import { pick, rand } from '../core/math.js';
import { flagAt, heightAt } from './terrain.js';
import { Q, level } from '../config.js';
import { scene } from '../core/engine.js';
import { UP, V, WHITE } from '../core/util.js';
import { makeThing } from './things.js';
import { hash } from './noise.js';
import { M, boxGeo, cyl, scaleUV, windU } from '../core/materials.js';
import { TEX } from '../core/textures.js';
import { player } from '../state.js';
import { F_BUILD, F_BURN, F_FIELD, F_ROAD, F_WATER, GF } from './mapdata.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { regionAt } from './regions.js';
import { gpuGrass } from './grassgpu.js';
// @imports-end
// @exported
export const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export class Kind {
  constructor(parts, o) { this.parts = parts; this.o = o; this.items = []; }
  add(x, z, rot = rand(0, 7), s = 1, color = null, y = null) { const it = { x, z, y: y ?? heightAt(x, z), rot, s, color }; this.items.push(it); return it; }
  build() {
    const n = this.items.length; if (!n) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    this.meshes = this.parts.map(p => {
      const im = new THREE.InstancedMesh(p.geo, p.mat, n);
      im.castShadow = !!Q.shadow && this.o.shadow !== false; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im;
    });
    this.items.forEach((it, i) => {
      m.compose(V(it.x, it.y, it.z), q.setFromAxisAngle(UP, it.rot), V(it.s, it.s, it.s));
      this.meshes.forEach((im, k) => { im.setMatrixAt(i, m); if (this.parts[k].tint) im.setColorAt(i, it.color || WHITE); });
      it.index = i;
      if (this.o.static) return;
      makeThing({ kind: this.o.kind || 'prop', pos: V(it.x, it.y, it.z), radius: this.o.radius * it.s, height: this.o.height * it.s, hp: this.o.hp || 1,
        mats: this.parts.map(p => p.mat), solid: !!this.o.solid, take: () => this.take(it) });
    });
  }
  take(it) {
    if (it.group) return it.group;
    this.meshes.forEach(im => { im.setMatrixAt(it.index, ZERO); im.instanceMatrix.needsUpdate = true; });
    const g = new THREE.Group();
    this.parts.forEach(p => { let mat = p.mat; if (p.tint && it.color) { mat = p.mat.clone(); mat.color.copy(it.color); } const me = new THREE.Mesh(p.geo, mat); me.castShadow = !!Q.shadow; g.add(me); });
    g.position.set(it.x, it.y, it.z); g.rotation.y = it.rot; g.scale.setScalar(it.s);
    scene.add(g); g.updateMatrixWorld(true);
    return it.group = g;
  }
}
export const merged = list => mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)));
const SNOWC = new THREE.Color(2.2, 2.3, 2.5), SWAMPC = new THREE.Color(.55, .6, .3); // grama coberta de neve / lamacenta
export function lumpGeo(r, n, detail = 1, squash = .85) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.IcosahedronGeometry(r * rand(.7, 1), detail), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k), f = 1 + (hash(Math.round(x * 9) + i * 7, Math.round(y * 9) + Math.round(z * 9) * 13) - .5) * .32;
      p.setXYZ(k, x * f, y * f * squash, z * f);
    }
    // normais "esféricas": cada vértice aponta para fora do centro do tufo. Assim a luz cai
    // redonda e macia (como uma copa de verdade vista de longe) em vez de facetada por triângulo.
    const nr = g.attributes.normal;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k) / squash, z = p.getZ(k), l = Math.hypot(x, y, z) || 1; nr.setXYZ(k, x / l, y / l, z / l); }
    const a = i / n * Math.PI * 2, d = i ? r * .75 : 0;
    parts.push(scaleUV(g.translate(Math.cos(a) * d, i ? r * rand(-.2, .25) : r * .45, Math.sin(a) * d), 2.5));
  }
  return mergeGeometries(parts);
}
export const rockGeo = (() => {
  const g = new THREE.DodecahedronGeometry(1, 1), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { const f = 1 + (hash(Math.round(p.getX(k) * 5), Math.round(p.getY(k) * 5) + Math.round(p.getZ(k) * 5) * 9) - .5) * .5; p.setXYZ(k, p.getX(k) * f, p.getY(k) * f * .7, p.getZ(k) * f); }
  g.computeVertexNormals(); return g;
})();
export const KINDS = {
  barrel: new Kind([{ geo: cyl(.42, .38, 1.1, 12, 1).translate(0, .55, 0), mat: M.wood }, { geo: merged([new THREE.TorusGeometry(.43, .03, 4, 14).rotateX(Math.PI / 2).translate(0, .25, 0), new THREE.TorusGeometry(.43, .03, 4, 14).rotateX(Math.PI / 2).translate(0, .85, 0)]), mat: M.dark }], { radius: .5, height: 1.1, solid: true }),
  crate: new Kind([{ geo: boxGeo(.9, .9, .9, 1).translate(0, .45, 0), mat: M.wood }], { radius: .6, height: .9, solid: true }),
  hay: new Kind([{ geo: merged([cyl(1.5, 1.6, 1.6, 14).translate(0, .8, 0), new THREE.SphereGeometry(1.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.6, 0)]), mat: M.thatch }], { radius: 1.6, height: 3, solid: true }),
  fence: new Kind([{ geo: merged([boxGeo(.14, 1.2, .14, 1).translate(-2, .6, 0), boxGeo(.14, 1.2, .14, 1).translate(2, .6, 0), boxGeo(4.1, .1, .07, 1).translate(0, .5, 0), boxGeo(4.1, .1, .07, 1).translate(0, .95, 0)]), mat: M.wood }], { radius: 1.6, height: 1.2, solid: false }),
  lamp: new Kind([{ geo: merged([cyl(.07, .1, 3.4, 6, 1).translate(0, 1.7, 0), boxGeo(.6, .06, .06, 1).translate(.25, 3.3, 0)]), mat: M.dark }, { geo: boxGeo(.3, .4, .3, 1).translate(.5, 3.05, 0), mat: M.lantern }], { radius: .3, height: 3.5, solid: true }),
  bush: new Kind([{ geo: lumpGeo(.8, 3, 1, .75), mat: M.leaves, tint: true }], { radius: .8, height: 1.4, solid: false, kind: 'tree' }),
  rubble: new Kind([{ geo: rockGeo, mat: M.stone }], { static: true }),
  rock: new Kind([{ geo: rockGeo, mat: M.rock }], { static: true })
};

// copa com folhas recortadas: placas com textura transparente, normais "esféricas"
// (apontando para fora da copa) para a luz ficar macia como numa árvore de verdade
export function cardsGeo(r, n, cy, squash = .85) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(1.9, 1.9), u = Math.random() * 2 - 1, a = rand(0, 7), d = Math.cbrt(Math.random()) * r * .85;
    const c = V(Math.cos(a) * Math.sqrt(1 - u * u) * d, u * d * squash + cy, Math.sin(a) * Math.sqrt(1 - u * u) * d);
    g.applyMatrix4(new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 7), rand(0, 7), rand(0, 7))), V(1, 1, 1)));
    const p = g.attributes.position, nr = g.attributes.normal;
    for (let k = 0; k < p.count; k++) { const dir = V(p.getX(k), (p.getY(k) - cy) / squash, p.getZ(k)).normalize(); nr.setXYZ(k, dir.x, dir.y, dir.z); }
    parts.push(g.toNonIndexed());
  }
  return mergeGeometries(parts);
}
export const cardMat = new THREE.MeshStandardMaterial({ map: TEX.leafCard, alphaTest: .5, side: THREE.DoubleSide, roughness: .8 });
export const TREE = {
  pine: { r: .5, h: 10, hi: [cyl(.16, .32, 4.5, 7, 2).translate(0, 2.25, 0), merged([[2.4, 3.6, 2.8], [2, 3.2, 4.4], [1.55, 2.8, 5.9], [1.1, 2.4, 7.2], [.65, 2, 8.4]].map(([r, h, y]) => cyl(0, r, h, 9, 2).translate(0, y, 0)))],
    lo: [cyl(.2, .3, 3, 4, 2).translate(0, 1.5, 0), merged([cyl(0, 2.4, 5, 6, 2).translate(0, 4, 0), cyl(0, 1.5, 3.4, 6, 2).translate(0, 7, 0)])], bark: M.bark, leaf: M.pine },
  oak: { r: .55, h: 8, hi: [cyl(.25, .42, 4, 8, 2).translate(0, 2, 0), Q.cards ? lumpGeo(1.5, 3).translate(0, 4.8, 0) : lumpGeo(2.1, 6).translate(0, 4.6, 0)], cards: Q.cards && cardsGeo(2.6, Q.cards, 5.4),
    lo: [cyl(.3, .4, 3.5, 4, 2).translate(0, 1.75, 0), lumpGeo(2.4, 1, 1).translate(0, 5, 0)], bark: M.bark, leaf: M.leaves },
  birch: { r: .35, h: 10, hi: [cyl(.14, .22, 6.5, 7, 2).translate(0, 3.25, 0), Q.cards ? lumpGeo(1, 3, 1, 1.2).translate(0, 7, 0) : lumpGeo(1.5, 4, 1, 1.2).translate(0, 7, 0)], cards: Q.cards && cardsGeo(1.9, Math.round(Q.cards * .7), 7.6, 1.3),
    lo: [cyl(.16, .2, 6, 4, 2).translate(0, 3, 0), lumpGeo(1.7, 1, 1, 1.3).translate(0, 7.2, 0)], bark: M.birchBark, leaf: M.leaves }
};
export const trees = [], treeMesh = {};
export let treeDirty = true, treeCenter = V(1e9, 0, 0);
export function plantTrees() {
  for (const [type, T] of Object.entries(TREE)) {
    const n = trees.filter(t => t.type === type).length; if (!n) continue;
    const mk = (geo, mat, shadow) => { const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; scene.add(im); return im; };
    treeMesh[type] = { hiT: mk(T.hi[0], T.bark, !!Q.shadow), hiL: mk(T.hi[1], T.leaf, !!Q.shadow), loT: mk(T.lo[0], T.bark, false), loL: mk(T.lo[1], T.leaf, false) };
    if (T.cards) treeMesh[type].hiC = mk(T.cards, cardMat, !!Q.shadow);
    for (const k of ['hiL', 'loL', 'hiC']) treeMesh[type][k]?.setColorAt(0, WHITE);
  }
  const q = new THREE.Quaternion();
  for (const tr of trees) {
    tr.m = new THREE.Matrix4().compose(V(tr.x, tr.y, tr.z), q.setFromAxisAngle(UP, tr.rot), V(tr.s, tr.s, tr.s));
    const T = TREE[tr.type];
    tr.thing = makeThing({ kind: 'tree', pos: V(tr.x, tr.y, tr.z), radius: T.r * tr.s, height: T.h * tr.s, hp: 1, mats: [T.bark, T.leaf], take: () => takeTree(tr) });
  }
}
// árvores perto usam o modelo detalhado; longe, o simples
export function updateTrees() {
  if (!treeDirty && Math.hypot(player.x - treeCenter.x, player.z - treeCenter.z) < 12) return;
  treeDirty = false; treeCenter.set(player.x, 0, player.z);
  const n = {}, R2 = Q.treeNear * Q.treeNear;
  for (const type in treeMesh) n[type] = [0, 0];
  for (const tr of trees) {
    if (tr.dead) continue;
    const tm = treeMesh[tr.type], c = n[tr.type], hi = (tr.x - player.x) ** 2 + (tr.z - player.z) ** 2 < R2;
    const T = hi ? tm.hiT : tm.loT, L = hi ? tm.hiL : tm.loL, i = c[hi ? 0 : 1]++;
    T.setMatrixAt(i, tr.m); L.setMatrixAt(i, tr.m); L.setColorAt(i, tr.color);
    if (hi && tm.hiC) { tm.hiC.setMatrixAt(i, tr.m); tm.hiC.setColorAt(i, tr.color); }
  }
  for (const type in treeMesh) {
    const tm = treeMesh[type], [h, l] = n[type];
    tm.hiT.count = tm.hiL.count = h; if (tm.hiC) tm.hiC.count = h; tm.loT.count = tm.loL.count = l;
    for (const im of Object.values(tm)) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
}
export function takeTree(tr) {
  if (tr.group) return tr.group;
  tr.dead = true; treeDirty = true;
  const T = TREE[tr.type], lm = T.leaf.clone(); lm.color.copy(tr.color);
  const g = new THREE.Group(); g.add(new THREE.Mesh(T.hi[0], T.bark), new THREE.Mesh(T.hi[1], lm));
  if (T.cards) { const cm = cardMat.clone(); cm.color.copy(tr.color); g.add(new THREE.Mesh(T.cards, cm)); }
  g.children.forEach(c => c.castShadow = !!Q.shadow);
  g.position.set(tr.x, tr.y, tr.z); g.rotation.y = tr.rot; g.scale.setScalar(tr.s);
  scene.add(g); g.updateMatrixWorld(true);
  return tr.group = g;
}

export let grass = null, wheat = null, flowers = null, grassCenter = null;
export function bladeGeo(n, hmin, hmax, spread, colorFn) {
  const pos = [], col = [], nor = [];
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), h = rand(hmin, hmax), x = Math.cos(a) * spread, z = Math.sin(a) * spread, lean = rand(-.2, .2);
    pos.push(x - .04, 0, z, x + .04, 0, z, x + lean * Math.cos(a), h, z + lean * Math.sin(a));
    for (const t of [0, 0, 1]) { col.push(...colorFn(t)); nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
export function windMat() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.time = windU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(time * 1.8 + wp.x * .25 + wp.z * .15) + sin(time * 3.1 + wp.z * .5) * .3;
        transformed.x += sway * position.y * .22; transformed.z += cos(time * 1.4 + wp.x * .2) * position.y * .1;`);
  };
  return mat;
}
export function initGrass() {
  if (!Q.grassR) return;
  const cap = Math.ceil(Math.PI * Q.grassR ** 2 / 16 * (Q.grassN + 2)), mk = (geo, n) => { const im = new THREE.InstancedMesh(geo, windMat(), n); im.frustumCulled = false; im.receiveShadow = level === 2; im.count = 0; im.setColorAt(0, WHITE); scene.add(im); return im; };
  grass = mk(bladeGeo(7, .3, .7, .15, t => [.04 + t * .17, .08 + t * .26, .015 + t * .05]), cap);
  wheat = mk(bladeGeo(12, .8, 1.2, .5, t => [.16 + t * .42, .11 + t * .3, .03 + t * .07]), cap);
  flowers = mk(bladeGeo(4, .25, .45, .12, t => t ? [.9, .9, .9] : [.05, .12, .02]), Math.ceil(cap / 6));
}
export function updateGrass(force) {
  if (!grass) return;
  const cx = Math.round(player.x / 25) * 25, cz = Math.round(player.z / 25) * 25;
  if (!force && grassCenter && cx === grassCenter.x && cz === grassCenter.z) return;
  grassCenter = { x: cx, z: cz };
  const R = Q.grassR, m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), sv = V();
  let ng = 0, nw = 0, nf = 0;
  for (let gx = cx - R; gx < cx + R; gx += GF) for (let gz = cz - R; gz < cz + R; gz += GF) {
    if ((gx - cx) ** 2 + (gz - cz) ** 2 > R * R) continue;
    const f = flagAt(gx + 2, gz + 2);
    if (f & (F_ROAD | F_WATER | F_BUILD | F_BURN)) continue;
    const field = f & F_FIELD, n = field ? Q.grassN + 2 : Q.grassN;
    for (let k = 0; k < n; k++) {
      const x = gx + hash(gx * .37 + k * 1.7, gz * .53 - k * 2.3) * GF, z = gz + hash(gx * .91 - k, gz * .17 + k * 3.1) * GF, h = heightAt(x, z);
      if (Math.abs(heightAt(x + 1, z) - heightAt(x - 1, z)) > 1.2 || h > 100) continue;
      const s = .7 + hash(x, z) * .8, r = hash(z, x) * 7;
      m.compose(sv.set(x, h, z), q.setFromAxisAngle(UP, r), V(s, s * (.8 + hash(x + 1, z) * .5), s));
      if (field) { wheat.setMatrixAt(nw, m); col.setHSL(.11 + hash(x, z + 3) * .03, .5, .9 + hash(x + 2, z) * .2); wheat.setColorAt(nw++, col); }
      else if (hash(x * 3, z * 3) < .1 && nf < flowers.instanceMatrix.count) { flowers.setMatrixAt(nf, m); col.set(pick(['#f4d03f', '#e8e8f8', '#b07ad8', '#e85d75'])); flowers.setColorAt(nf++, col); }
      else if (!gpuGrass.on) { grass.setMatrixAt(ng, m); col.setHSL(.18 + hash(x + 5, z) * .1, .45, .85 + hash(x, z + 5) * .3); { const rg = regionAt(x, z); if (rg?.R.id === 'snow') col.lerp(SNOWC, rg.k * .85); else if (rg?.R.id === 'swamp') col.lerp(SWAMPC, rg.k * .5); } grass.setColorAt(ng++, col); }
    }
  }
  for (const [im, n] of [[grass, ng], [wheat, nw], [flowers, nf]]) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
}
