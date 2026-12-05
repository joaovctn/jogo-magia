// Destruição: destroços, quedas, cortes com tampa e física dos pedaços
// @imports-begin
import * as THREE from 'three';
import { Q } from '../config.js';
import { camera, scene } from '../core/engine.js';
import { rand, rv } from '../core/math.js';
import { UP, V, distXZ, prune } from '../core/util.js';
import { claim, effR, near } from '../world/things.js';
import { CUT, dust, fire, glow, smk, smoke } from './particles.js';
import { sound } from '../core/audio.js';
import { S } from '../state.js';
import { heightAt } from '../world/terrain.js';
import { addBox, removeBody } from './physics.js';
import { CUTCOL } from './impact.js';
import { stat } from '../meta/stats.js';
// @imports-end
// @exported
export const pieces = [], debris = [], fallers = [], meteors = [], waves = [], bolts = [], crescents = [], emitters = [], corpses = [];
export const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
export function throwDebris(t, from, force, n) {
  const base = t.pos, s = t.kind === 'building' ? 1 : .45;
  for (let k = 0; k < n; k++) {
    if (debris.length >= Q.debris) { const old = debris.shift(); scene.remove(old.m); removeBody(old.body); }
    const m = new THREE.Mesh(debrisGeo, t.mats[Math.random() * t.mats.length | 0]);
    m.scale.set(rand(.5, 1.8) * s, rand(.4, 1.3) * s, rand(.5, 1.6) * s);
    m.position.set(base.x + rv(2.5), base.y + rand(.5, t.height * .8), base.z + rv(2.5));
    m.castShadow = !!Q.shadow;
    const v = m.position.clone().sub(from).setY(0).normalize().multiplyScalar(rand(6, 22) * force); v.y = rand(5, 18) * force;
    const spin = V(rv(6), rv(6), rv(6));
    scene.add(m);
    // com física de verdade: o pedaço quica, rola morro abaixo e empilha; vive um pouco mais
    const body = addBox(m, { half: m.scale.clone().multiplyScalar(.5), vel: v, spin, mass: 2 });
    debris.push({ m, v, spin, body, life: body ? rand(8, 12) : rand(5, 8) });
  }
}
export function shatter(t, from, force = 1, burning = false) {
  const g = claim(t); if (!g) return;
  scene.remove(g); freeGroup(g);
  const c = t.pos.clone().setY(t.pos.y + t.height * .4), small = t.kind !== 'building';
  throwDebris(t, from, force, small ? 5 : 16);
  dust(c, small ? 3 : 12, small ? 2 : 5, small ? 2 : 4);
  if (t.kind === 'tree') { for (let i = 0; i < 12; i++) smk.add(c.x + rv(2), c.y + rv(2), c.z + rv(2), rv(5), rand(0, 6), rv(5), rand(1, 2), .35, .3, [.12, .3, .06], [.1, .2, .05], 1, 1, 6); sound.wood(c); }
  else sound.crumble(c);
  if (burning) { fire(c, 10, 2, 4, 2); emitters.push({ p: V(t.pos.x, t.pos.y + .5, t.pos.z), life: rand(4, 8), spread: 2 }); }
}
// libera da placa de vídeo só as geometrias exclusivas (baked) de um grupo que saiu da cena
export function freeGroup(g) { g.traverse(o => { if (o.geometry?.userData.baked) o.geometry.dispose(); }); }
export function topple(t, from) {
  const g = claim(t); if (!g) return;
  const dir = t.pos.clone().sub(from).setY(0); if (dir.lengthSq() < .01) dir.set(rv(1), 0, rv(1));
  fallers.push({ g, axis: UP.clone().cross(dir.normalize()).normalize(), q0: g.quaternion.clone(), angle: 0, vel: rand(.3, .8), landed: false, life: 9, t });
  sound.wood(t.pos);
}
export function hitThings(p, radius, dmg, how) {
  for (const t of near(p.x, p.z, radius)) {
    if (t.dead || distXZ(t.pos, p) - effR(t) > radius) continue;
    if ((t.hp -= dmg) > 0) { dust(t.pos.clone().setY(t.pos.y + t.height * .5), 2, 2, 2); continue; }
    if (how === 'bolt' && t.kind === 'tree') shatter(t, p, .6, true); else shatter(t, p, 1);
  }
}

// miolo do corte: nasce dourado e quente (a cor do traço) e esfria até a cor do material de dentro.
// Antes era ciano esfriando para quase preto; no vídeo de referência o corte é dourado e o morro mostra terra.
export const capHot = new THREE.Color(2.4, 1.55, .45), capCool = new THREE.Color('#2a2420');
const CAP_COOL = { hill: new THREE.Color('#5b3b22'), tree: new THREE.Color('#8a6a3c'), building: new THREE.Color('#6e655b'), wall: new THREE.Color('#7a7268') };
const GOLD = CUTCOL.rgb; // mesma lista: muda junto com a cor do corte escolhida
// Personagem com ossos (SkinnedMesh): a cópia de uma malha com ossos continua presa aos ossos do
// ORIGINAL, então as metades não acompanhariam o voo. Antes de cortar, "congelo" a pose atual:
// calculo onde cada vértice está agora (applyBoneTransform) e troco por uma malha comum, sem ossos.
function bakeSkinned(root) {
  root.updateMatrixWorld(true);
  const list = []; root.traverse(o => { if (o.isSkinnedMesh) list.push(o); });
  for (const s of list) {
    s.skeleton.update();
    const geo = s.geometry.clone(), p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); s.applyBoneTransform(i, v); p.setXYZ(i, v.x, v.y, v.z); }
    geo.deleteAttribute('skinIndex'); geo.deleteAttribute('skinWeight'); geo.computeVertexNormals();
    geo.userData.baked = true; s.geometry.dispose(); s.skeleton.dispose(); // a malha com ossos original sai da cena: libera já
    const m = new THREE.Mesh(geo, s.material); m.position.copy(s.position); m.quaternion.copy(s.quaternion); m.scale.copy(s.scale);
    s.parent.add(m); s.parent.remove(s);
  }
}
// direção (no chão) da câmera para um ponto: a metade cortada escorrega para longe de você, como no corte de uma espada
const away = p => { const d = p.clone().sub(camera.position).setY(0); return d.lengthSq() > .01 ? d.normalize() : V(); };
// pedaço grande (torre, casa) que bate forte no chão se despedaça em blocos
function crumble(q, speed) {
  const p = q.pivot.position, mats = q.mats.length ? q.mats : [q.cap];
  const n = Math.min(26, Math.round(8 + q.h * 1.2));
  for (let k = 0; k < n; k++) {
    if (debris.length >= Q.debris) { const old = debris.shift(); scene.remove(old.m); removeBody(old.body); }
    const m = new THREE.Mesh(debrisGeo, mats[k % mats.length]), s = Math.max(.5, q.r * .35);
    m.scale.set(rand(.5, 1.5) * s, rand(.4, 1.1) * s, rand(.5, 1.4) * s);
    m.position.set(p.x + rv(q.r), p.y + rand(0, q.h * .5), p.z + rv(q.r));
    m.position.y = Math.max(m.position.y, heightAt(m.position.x, m.position.z) + m.scale.y * .5 + .15); // nunca nasce enterrado (cairia através do chão)
    m.castShadow = !!Q.shadow; scene.add(m);
    const v = V(rv(6), rand(2, 8), rv(6)).addScaledVector(q.b ? V(q.b.body.linvel().x, 0, q.b.body.linvel().z) : V(), .6), spin = V(rv(5), rv(5), rv(5));
    debris.push({ m, v, spin, body: addBox(m, { half: m.scale.clone().multiplyScalar(.5), vel: v, spin, mass: 2 }), life: rand(8, 12) });
  }
  dust(p.clone(), 16, q.r + 3, 5); sound.crumble(p.clone()); S.shake = Math.max(S.shake, .9);
  removeBody(q.b); q.b = null; q.life = Math.min(q.life, .01); // o pedaço inteiro some; ficam os blocos
}
export function cutGroup(g, center, floor, plane, r, h, kind = '') {
  bakeSkinned(g);
  const mats = []; g.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (!mats.includes(m) && !m.transparent) mats.push(m); }); // para os blocos ao despedaçar
  for (const sign of [1, -1]) {
    const cut = plane.clone(); if (sign < 0) cut.negate();
    const live = cut.clone(), copy = g.clone(true), own = [];
    // a tampa: faces de trás pintadas de cor sólida dão a impressão de um interior maciço
    const cap = new THREE.MeshBasicMaterial({ color: capHot.clone(), side: THREE.BackSide, clippingPlanes: [live] });
    own.push(cap);
    const meshes = []; copy.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      // o material pode ser uma lista (malha única do personagem: um material por parte do corpo)
      const cl = m => { const c = m.clone(); c.clippingPlanes = [live]; c.side = THREE.FrontSide; own.push(c); return c; };
      o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material);
      o.castShadow = !!Q.shadow;
      o.add(new THREE.Mesh(o.geometry, cap));
    }
    const pivot = new THREE.Group(); pivot.position.copy(center); copy.position.sub(center); pivot.add(copy);
    scene.add(pivot); pivot.updateMatrixWorld(true);
    const lower = cut.normal.y < -.25;
    pieces.push({ pivot, own, cap, cut, live, fixed: lower, glowT: 1, cool: CAP_COOL[kind] || capCool,
      v: cut.normal.clone().multiplyScalar(lower ? 0 : 5).add(V(0, lower ? 0 : 2, 0)),
      spin: lower ? V() : V(cut.normal.z, 0, -cut.normal.x).multiplyScalar(cut.normal.y > .25 ? .7 : 1.2),
      floor, inverse: pivot.matrixWorld.clone().invert(), life: 9, mats, r, h, src: g });
    const q = pieces[pieces.length - 1];
    if (!lower) { // a metade que se solta ganha um corpo físico (caixa do lado de cima/fora do corte)
      const n = cut.normal, k = Math.min(r, h) * .35;
      q.b = addBox(pivot, { half: V(r * .6, Math.max(.3, h * .3), r * .6), offset: V(n.x * k, n.y * k + (n.y > .25 ? h * .1 : 0), n.z * k), vel: away(center).multiplyScalar(2.5).addScaledVector(n, 1.2), spin: q.spin.clone().multiplyScalar(.35), mass: 1.5,
        // ao bater no chão: sempre levanta poeira (proporcional ao tamanho e à força da batida);
        // pedaço grande batendo forte despedaça — menos o morro: o topo inteiro escorrega e fica
        onLand: (b, sp) => {
          if (h > 5 && kind !== 'hill' && sp > 9) { crumble(q, sp); return; }
          const big = Math.min(1, (r + h) / 14);
          dust(pivot.position.clone().setY(Math.max(floor, pivot.position.y - h * .3)), Math.round(6 + 14 * big), 2 + r, 2 + 3 * big);
          if (big > .4) S.shake = Math.max(S.shake, .25 + .35 * big);
        } });
      if (q.b) q.life = kind === 'hill' ? 45 : 12; // o topo do morro fica no chão um bom tempo
    }
  }
  scene.remove(g);
  for (let i = 0; i < 30; i++) {
    const p = V(rv(r), rv(h / 2), rv(r)).add(center); p.addScaledVector(plane.normal, -plane.distanceToPoint(p));
    glow.add(p.x, p.y, p.z, rv(3), rv(3), rv(3), rand(.5, 1.2), 1, .2, GOLD, [1, .5, .15], 1, 1, 0);
  }
}
export const tmpM = new THREE.Matrix4();
export function updateDestruction(dt) {
  for (const q of pieces) {
    q.life -= dt; q.glowT = Math.max(0, q.glowT - dt * .8);
    q.own.forEach(m => m.emissive?.setRGB(.6 * q.glowT, .35 * q.glowT, .08 * q.glowT)); // brilho dourado esfriando
    q.cap.color.lerpColors(q.cool, capHot, q.glowT);
    if (q.b && !q.b.gone) { if (q.life < 1.5) { removeBody(q.b); q.b = null; } } // a física move o pedaço
    else if (!q.fixed) {
      q.v.y -= 14 * dt; q.pivot.position.addScaledVector(q.v, dt);
      q.pivot.rotation.x += q.spin.x * dt; q.pivot.rotation.z += q.spin.z * dt;
      if (q.pivot.position.y < q.floor) { q.pivot.position.y = q.floor; if (q.v.y < -6) dust(q.pivot.position, 6, 3, 3); q.v.set(0, 0, 0); q.spin.set(0, 0, 0); }
    }
    if (q.life < 1.5) q.pivot.position.y -= 8 * dt;
    // dominó: pedaço grande caindo rápido que encosta em outra construção/árvore a derruba
    if (!q.fixed && q.h > 4 && q.life > 2 && (q.dTick = ((q.dTick || 0) + 1) % 3) === 0) {
      const p = q.pivot.position, sp = q.lastP ? p.distanceTo(q.lastP) / (dt * 3) : 0; (q.lastP ||= p.clone()).copy(p);
      if (sp > 5) for (const t of near(p.x, p.z, q.r + 12)) {
        if (t.dead || t.g === q.src || t.kind === 'hill' || distXZ(t.pos, p) > q.r * .8 + effR(t)) continue;
        if (t.kind === 'tree') topple(t, p); else shatter(t, p, Math.min(2, sp / 8));
        S.shake = Math.max(S.shake, .6); stat('domino', 1);
      }
    }
    q.pivot.updateMatrixWorld(true);
    q.live.copy(q.cut).applyMatrix4(tmpM.multiplyMatrices(q.pivot.matrixWorld, q.inverse)); // o plano de corte anda junto com o pedaço
    if (q.life <= 0) { scene.remove(q.pivot); q.own.forEach(m => m.dispose()); q.pivot.traverse(o => { if (o.geometry?.userData.baked) o.geometry.dispose(); }); }
  }
  prune(pieces, q => q.life > 0);
  for (const f of fallers) {
    f.life -= dt;
    if (!f.landed) {
      f.vel += (1.2 + 7 * Math.sin(f.angle)) * dt; f.angle += f.vel * dt;
      if (f.angle >= Math.PI / 2 - .05) { f.angle = Math.PI / 2 - .05; f.landed = true; dust(f.t.pos.clone().addScaledVector(UP.clone().applyAxisAngle(f.axis, f.angle), f.t.height * .6), 5, 3, 3); S.shake = Math.max(S.shake, .25); }
      f.g.quaternion.setFromAxisAngle(f.axis, f.angle).multiply(f.q0);
    }
    if (f.life < 1.5) f.g.position.y -= 6 * dt;
    if (f.life <= 0) { scene.remove(f.g); freeGroup(f.g); }
  }
  prune(fallers, f => f.life > 0);
  for (const d of debris) {
    d.life -= dt;
    if (d.body && !d.body.gone) { if (d.life < 1) { removeBody(d.body); d.body = null; d.v.set(0, 0, 0); d.spin.set(0, 0, 0); } if (d.life <= 0) scene.remove(d.m); continue; }
    d.v.y -= 28 * dt; d.m.position.addScaledVector(d.v, dt);
    d.m.rotation.x += d.spin.x * dt; d.m.rotation.y += d.spin.y * dt; d.m.rotation.z += d.spin.z * dt;
    const gy = heightAt(d.m.position.x, d.m.position.z) + .3;
    if (d.m.position.y < gy) { d.m.position.y = gy; d.v.multiplyScalar(.45); d.v.y = Math.abs(d.v.y) * .5; d.spin.multiplyScalar(.6); }
    if (d.life < 1) d.m.position.y -= 2 * dt;
    if (d.life <= 0) scene.remove(d.m);
  }
  prune(debris, d => d.life > 0);
  for (const e of emitters) { e.life -= dt; if (Math.random() < .6) fire(e.p, 1, e.spread, 1.5, 1.5, .8); if (Math.random() < .2) smoke(e.p.clone().add(V(0, 2.5, 0)), 1, 1, 2.5, 4, .08); }
  prune(emitters, e => e.life > 0);
}
