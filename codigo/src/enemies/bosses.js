// Chefes com fases: o Lich (feiticeiro morto-vivo) e o Kraken (monstro do lago).
// @imports-begin
import * as THREE from 'three';
import { Q } from '../config.js';
import { M, boxGeo } from '../core/materials.js';
import { clamp, rand, rv } from '../core/math.js';
import { groundY } from '../world/buildings.js';
import { shockRing } from '../fx/spellfx.js';
import { V, distXZ, prune } from '../core/util.js';
import { dust, glow, smoke, sparks } from '../fx/particles.js';
import { S, player, stats } from '../state.js';
import { damagePlayer } from '../player.js';
import { sound } from '../core/audio.js';
import { camera, scene } from '../core/engine.js';
import { enemies, shots, spawnEnemy, sphereG } from './enemies.js';
import { banner } from '../ui/hud.js';
import { EDGE, LAKE, WATER } from '../world/mapdata.js';
import { pushOut } from '../world/things.js';
import { clearTitanFx, titanModel, updateTitan, updateTitanFx, updateTitanPart } from './titan.js';
import { updateDigger } from './variety.js';
// @imports-end
// Cada fase muda o jeito de lutar, então o jogador precisa "ler" o chefe:
//   Lich   F1 rajadas de almas + esqueletos · F2 três filactérias o deixam imune até você quebrá-las
//          + nova de gelo · F3 teletransporta e faz chover caveiras.
//   Kraken F1 tentáculos batem onde você está (corte-os!) · F2 a cabeça sai da água e cospe tinta
//          · F3 redemoinho puxa você para o lago.
export const BOSS_TYPES = {
  lich: { hp: 260, speed: 3, dmg: 12, reach: 40, cd: 2, points: 500, role: 'lich', dodge: 0, height: 3.4, radius: 1, huge: true },
  phylactery: { hp: 8, speed: 0, dmg: 0, reach: 0, cd: 9, points: 30, role: 'phyl', dodge: 0, height: 1.2, radius: .7 },
  kraken: { hp: 380, speed: 0, dmg: 15, reach: 60, cd: 2.5, points: 700, role: 'kraken', dodge: 0, height: 7, radius: 5, huge: true },
  titan: { hp: 850, speed: 2.2, dmg: 25, reach: 14, cd: 3, points: 3000, role: 'titan', dodge: 0, height: 42, radius: 7, huge: true },
  titanArm: { hp: 110, speed: 0, dmg: 18, reach: 30, cd: 3, points: 200, role: 'tpart', dodge: 0, height: 26, radius: 3, huge: true },
  titanPlate: { hp: 50, speed: 0, dmg: 0, reach: 0, cd: 99, points: 60, role: 'tpart', dodge: 0, height: 2.4, radius: 2.4, huge: true }, // huge: o corte não parte de uma vez (~3 cortes)
  tentacle: { hp: 25, speed: 0, dmg: 18, reach: 22, cd: 3, points: 40, role: 'tentacle', dodge: 0, height: 10, radius: 1.3, huge: true }
};
export const BOSS_NAMES = { titan: 'O Titã Partido', lich: 'O Lich', kraken: 'O Kraken', dragon: 'O Dragão', boss: 'O Colosso' };
const glowMat = c => new THREE.MeshBasicMaterial({ color: c, fog: false });

export function bossModel(type, own) {
  const g = new THREE.Group(), add = (geo, mat, x, y, z, p = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !!Q.shadow; p.add(m); return m; };
  if (type.startsWith('titan')) return titanModel(type, own); // enemies/titan.js
  if (type === 'lich') {
    const robe = own(new THREE.MeshStandardMaterial({ color: '#1d1430', roughness: .8, emissive: new THREE.Color(.05, 0, .1) }));
    const bone = own(new THREE.MeshStandardMaterial({ color: '#d8d0bc', roughness: .6 }));
    const gold = own(new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: .9, roughness: .3 }));
    add(new THREE.ConeGeometry(1, 2.8, 12, 3, true), robe, 0, 1.4, 0);
    add(sphereG, bone, 0, 3.05, 0).scale.set(.32, .36, .34);
    for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(.07, .5, 5), gold, Math.cos(i / 6 * 6.28) * .3, 3.5, Math.sin(i / 6 * 6.28) * .3); // coroa
    for (const x of [-1, 1]) add(sphereG, glowMat(new THREE.Color(1, 3, 6)), x * .11, 3.08, .28).scale.setScalar(.06);
    for (const x of [-1, 1]) add(new THREE.ConeGeometry(.5, .9, 6), robe, x * .7, 2.55, 0).rotation.z = -x * 1.1; // ombros
    const arms = [new THREE.Group(), new THREE.Group()];
    arms.forEach((a, i) => { a.position.set(i ? .75 : -.75, 2.5, 0); g.add(a); add(boxGeo(.16, 1.1, .16), robe, 0, -.55, 0, a); add(sphereG, bone, 0, -1.15, 0, a).scale.setScalar(.13); });
    add(new THREE.CylinderGeometry(.04, .05, 3.4, 6), M.wood, 0, -.6, .25, arms[1]);
    add(new THREE.OctahedronGeometry(.28), glowMat(new THREE.Color(2, 4, 8)), 0, 1.2, .25, arms[1]);
    return { g, legs: [], arms, mats: [robe, bone, gold] };
  }
  if (type === 'phylactery') {
    const m = own(new THREE.MeshStandardMaterial({ color: '#6d28d9', emissive: new THREE.Color(1.2, .3, 2.4), roughness: .2, metalness: .3 }));
    add(new THREE.OctahedronGeometry(.6), m, 0, .6, 0).scale.y = 1.6;
    return { g, legs: [], arms: [], mats: [m] };
  }
  if (type === 'kraken') {
    const skin = own(new THREE.MeshStandardMaterial({ color: '#4a1f3a', roughness: .45, metalness: .1, emissive: new THREE.Color(.08, 0, .04) }));
    const spots = own(new THREE.MeshStandardMaterial({ color: '#7a3a5a', roughness: .5 }));
    add(sphereG, skin, 0, 4, 0).scale.set(4, 5.5, 4); // manto
    for (let i = 0; i < 14; i++) { const a = rand(0, 7), y = rand(2, 7); add(sphereG, spots, Math.cos(a) * 3.6, y, Math.sin(a) * 3.6).scale.setScalar(rand(.3, .6)); }
    for (const x of [-1, 1]) { add(sphereG, glowMat(new THREE.Color(5, 3.5, .5)), x * 1.6, 2.2, 3.4).scale.setScalar(.7); add(sphereG, glowMat(new THREE.Color(0, 0, 0)), x * 1.6, 2.2, 3.95).scale.set(.18, .5, .1); }
    add(new THREE.ConeGeometry(.8, 1.4, 6), own(new THREE.MeshStandardMaterial({ color: '#2a2a20', roughness: .4 })), 0, .6, 3.4).rotation.x = Math.PI / 2; // bico
    return { g, legs: [], arms: [], mats: [skin, spots] };
  }
  if (type === 'tentacle') {
    const skin = own(new THREE.MeshStandardMaterial({ color: '#5a2545', roughness: .45, emissive: new THREE.Color(.06, 0, .03) }));
    const sucker = own(new THREE.MeshStandardMaterial({ color: '#d9a1b8', roughness: .6 }));
    const segs = []; let parent = g;
    for (let i = 0; i < 10; i++) { // corrente de segmentos: cada um gira um pouco, e a soma vira uma curva
      const s = new THREE.Group(); s.position.y = i ? 1 : 0; parent.add(s);
      const r = 1.1 * (1 - i * .085);
      add(new THREE.CylinderGeometry(r * .85, r, 1.1, 10), skin, 0, .5, 0, s);
      if (i % 2) add(sphereG, sucker, 0, .5, r * .8, s).scale.set(.22, .22, .1);
      segs.push(s); parent = s;
    }
    return { g, legs: [], arms: [], mats: [skin, sucker], segs };
  }
}

// ---------- projéteis e perigos dos chefes ----------
const hazards = []; // {x,z,r,t,dmg,kind}
export function telegraph(x, z, r, delay, dmg, kind = 'skull') {
  const y = groundY(x, z);
  shockRing(V(x, y, z), kind === 'slam' ? [4, .8, .3] : [3, .4, 3], r * 2.2, r, delay, .3);
  hazards.push({ x, z, r, t: delay, dmg, kind });
}
export function clearBossFx() { hazards.length = 0; clearTitanFx(); }
function updateHazards(dt) {
  for (const h of hazards) {
    h.t -= dt;
    if (h.kind === 'skull' && h.t < .35 && !h.fell) { h.fell = true; const p = V(h.x, groundY(h.x, h.z) + 18, h.z); for (let i = 0; i < 12; i++) glow.add(p.x, p.y - i * 1.4, p.z, 0, -50, 0, .3, .9, .2, [2.5, .8, 4], [.6, .1, 1], 1, 0, 0); }
    if (h.t <= 0) {
      const p = V(h.x, groundY(h.x, h.z), h.z);
      if (Math.hypot(player.x - h.x, player.z - h.z) < h.r + .5 && !(player.fly > 2)) damagePlayer(h.dmg);
      dust(p, 10, h.r, 3); S.shake = Math.max(S.shake, .6);
      if (h.kind === 'skull') { sparks(p.clone().add(V(0, .5, 0)), 20, [3, 1, 5], 8); sound.boom?.(p); } else sound.quake?.();
      h.done = true;
    }
  }
  prune(hazards, h => !h.done);
}
function soulBolt(e, from) {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(.35, 1), glowMat(new THREE.Color(1.5, 3, 6)));
  mesh.position.copy(from); scene.add(mesh);
  const vel = V(player.x, camera.position.y - .5, player.z).sub(from).normalize().multiplyScalar(11).add(V(rv(5), rand(2, 5), rv(5)));
  shots.push({ mesh, vel, kind: 'soul', dmg: e.dmg, src: e, friendly: false, life: 7 });
}

// ---------- Lich ----------
function phaseOf(e) { const k = e.hp / e.maxHp; return k > .66 ? 1 : k > .33 ? 2 : 3; }
function updateLich(e, dt, now) {
  const ph = phaseOf(e), d = distXZ(e.pos, player);
  if (ph !== e.ph) { // mudou de fase
    e.ph = ph;
    if (ph === 2) { banner('O Lich ergue suas filactérias! Quebre os cristais', 3); e.phyls = [0, 1, 2].map(() => spawnEnemy('phylactery', { x: e.pos.x, z: e.pos.z })); sound.roar(); }
    if (ph === 3) { banner('O Lich enlouquece!', 2.5); e.speed = 6; sound.roar(); }
  }
  e.shielded = ph === 2 && e.phyls?.some(p => p.alive);
  // flutua mantendo distância do jogador
  if (e.frozen > 0) { e.frozen -= dt; e.pos.y = Math.max(groundY(e.pos.x, e.pos.z), e.pos.y - dt * 4); return; }
  const want = d < 16 ? -1 : d > 26 ? 1 : 0, dir = V(player.x - e.pos.x, 0, player.z - e.pos.z).normalize();
  const side = V(-dir.z, 0, dir.x).multiplyScalar(Math.sin(now / 1500) * .8);
  e.pos.addScaledVector(dir.multiplyScalar(want * e.speed).add(side.multiplyScalar(e.speed)), dt);
  e.pos.x = clamp(e.pos.x, -EDGE, EDGE); e.pos.z = clamp(e.pos.z, -EDGE, EDGE); pushOut(e.pos, e.radius);
  e.pos.y = groundY(e.pos.x, e.pos.z) + 1.2 + Math.sin(now / 600) * .4;
  e.g.rotation.y = Math.atan2(player.x - e.pos.x, player.z - e.pos.z);
  if (Math.random() < .5) glow.add(e.pos.x + rv(1), e.pos.y + rand(0, 1), e.pos.z + rv(1), rv(.5), rand(-1, .5), rv(.5), 1, .5, .1, [1, .3, 2], [.2, 0, .4], .8, 0, 0);
  if (e.shielded) { // bolha de proteção visível
    if (!e.bubble) { e.bubble = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(.6, .2, 1.4), transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false })); e.bubble.position.y = 1.8; e.g.add(e.bubble); }
    e.bubble.visible = true; e.bubble.material.opacity = .2 + Math.sin(now / 150) * .06;
    e.phyls.forEach((p, i) => { if (!p.alive) return; const a = now / 900 + i * 2.09; p.pos.set(e.pos.x + Math.cos(a) * 6, e.pos.y + 1.5 + Math.sin(now / 400 + i) * .6, e.pos.z + Math.sin(a) * 6); p.g.rotation.y += dt * 3; });
  } else if (e.bubble) e.bubble.visible = false;
  e.arms[1].rotation.x = -.6 + Math.sin(now / 300) * .2;
  if (e.cdT <= 0) {
    if (ph === 1) { e.cdT = 2.4; e.arms[1].rotation.x = -2.2; for (let i = 0; i < 3; i++) soulBolt(e, e.pos.clone().add(V(0, 3, 0))); sound.shoot?.(); }
    if (ph === 2) { e.cdT = 4.5; const c = V(e.pos.x, groundY(e.pos.x, e.pos.z), e.pos.z); shockRing(c, [2, 4, 7], 1, 16, 1, .4); setTimeout(() => { if (distXZ(c, player) < 16 && !stats.shield) damagePlayer(10); }, 550); for (let i = 0; i < 2; i++) soulBolt(e, e.pos.clone().add(V(0, 3, 0))); }
    if (ph === 3) { e.cdT = 3.2; for (let i = 0; i < 6; i++) setTimeout(() => telegraph(player.x + rv(6), player.z + rv(6), 3, .9, 10), i * 220); }
  }
  if (e.special <= 0) {
    if (ph === 1 || ph === 2) { e.special = 10; for (let i = 0; i < 3; i++) { const s = spawnEnemy('skeleton', { x: e.pos.x + rv(8), z: e.pos.z + rv(8) }); if (s) { s.rise = 1; s.pos.y -= s.height; } } }
    else { e.special = 4; puffAt(e.pos); const a = rand(0, 7); e.pos.x = clamp(player.x + Math.cos(a) * 20, -EDGE, EDGE); e.pos.z = clamp(player.z + Math.sin(a) * 20, -EDGE, EDGE); puffAt(e.pos); }
  }
}
function puffAt(p) { smoke(p.clone().add(V(0, 1.5, 0)), 18, 1.5, 2.5, 2.5, .08); for (let i = 0; i < 16; i++) glow.add(p.x, p.y + 1.5, p.z, rv(5), rand(0, 4), rv(5), .6, .5, .1, [1.5, .4, 3], [.3, 0, .6], 1, 0, 2); sound.blink(); }

// ---------- Kraken ----------
function shorePoint(k, ang, frac = .93) { return { x: LAKE.x + Math.cos(ang) * LAKE.r * frac, z: LAKE.z + Math.sin(ang) * LAKE.r * frac }; }
function growTentacles(e, n) {
  const base = Math.atan2(player.z - LAKE.z, player.x - LAKE.x);
  for (let i = 0; i < n; i++) {
    const p = shorePoint(e, base + (i - (n - 1) / 2) * .13 + rv(.03), .985);
    const t = spawnEnemy('tentacle', p); if (!t) continue;
    t.pos.y = WATER - 10; t.rise2 = 1; t.boss = e; t.cdT = rand(1.5, 3.5); t.sway = rand(0, 7);
  }
}
function updateKraken(e, dt, now) {
  if (!e.ph) { e.ph = 1; e.pos.set(LAKE.x, WATER - 14, LAKE.z); growTentacles(e, 4); }
  const k = e.hp / e.maxHp, tents = enemies.filter(t => t.alive && t.type === 'tentacle');
  if (e.ph === 1 && tents.length === 0) { e.ph = 2; banner('O Kraken sobe à superfície!', 3); sound.roar(); const p = shorePoint(e, Math.atan2(player.z - LAKE.z, player.x - LAKE.x), .62); e.home = p; e.regrow = 14; }
  if (e.ph === 2 && k < .4) { e.ph = 3; banner('Redemoinho! Fique longe da água', 3); sound.roar(); }
  e.invuln = e.ph === 1; // na fase 1 só os tentáculos levam dano
  if (e.ph >= 2) {
    const ty = WATER + (e.frozen > 0 ? -1 : 1.5) + Math.sin(now / 700) * .5;
    e.pos.x += (e.home.x - e.pos.x) * Math.min(1, dt * .8); e.pos.z += (e.home.z - e.pos.z) * Math.min(1, dt * .8);
    e.pos.y += (ty - e.pos.y) * Math.min(1, dt * 1.5);
    e.g.rotation.y = Math.atan2(player.x - e.pos.x, player.z - e.pos.z);
    if (Math.random() < .3) glow.add(e.pos.x + rv(5), WATER + .2, e.pos.z + rv(5), rv(2), rand(1, 3), rv(2), 1, .6, .2, [1.6, 1.8, 2], [.6, .7, .8], .7, .4, 6);
    if (e.frozen > 0) { e.frozen -= dt; return; }
    if (e.cdT <= 0) { // cospe tinta em arco
      e.cdT = e.ph === 3 ? 1.6 : 2.6;
      const from = e.pos.clone().add(V(0, 3, 0)), to = V(player.x + player.vx * .8, camera.position.y - 1, player.z + player.vz * .8);
      const dist = from.distanceTo(to), tt = dist / 22, vel = to.clone().sub(from).divideScalar(tt); vel.y += 9.8 * .35 * tt / 2;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(.6, 10, 8), new THREE.MeshStandardMaterial({ color: '#0a0610', roughness: .2 })); mesh.position.copy(from); scene.add(mesh);
      shots.push({ mesh, vel, kind: 'ink', dmg: 8, src: e, friendly: false, life: 6 }); sound.shoot?.();
    }
    if ((e.regrow -= dt) <= 0 && tents.length < 3) { e.regrow = e.ph === 3 ? 10 : 15; growTentacles(e, 2); }
    if (e.ph === 3) { // redemoinho: puxa o jogador para o lago
      const dx = LAKE.x - player.x, dz = LAKE.z - player.z, dd = Math.hypot(dx, dz);
      if (dd < LAKE.r * 1.5 && !(player.fly > 2)) { player.pushX = (player.pushX || 0) + dx / dd * 6 * dt; player.pushZ = (player.pushZ || 0) + dz / dd * 6 * dt; }
      if (dd < LAKE.r * .95 && !(player.fly > 2)) { e.drown = (e.drown || 0) - dt; if (e.drown <= 0) { e.drown = .8; damagePlayer(4); } }
      for (let i = 0; i < 4; i++) { const a = now / 400 + i * 1.57 + rand(0, .3), r = rand(10, 50); glow.add(e.pos.x + Math.cos(a) * r, WATER + .3, e.pos.z + Math.sin(a) * r, -Math.sin(a) * 12, .5, Math.cos(a) * 12, 1.2, .5, .3, [1.4, 1.7, 2], [.5, .6, .7], .6, 0, 0); }
    }
  }
}
function updateTentacle(t, dt, now) {
  const surf = WATER - 1.5;
  if (t.rise2 > 0) { t.rise2 -= dt * .7; t.pos.y = surf - Math.max(0, t.rise2) * 10; if (Math.random() < .6) glow.add(t.pos.x + rv(2), WATER + .3, t.pos.z + rv(2), rv(3), rand(3, 7), rv(3), .8, .6, .2, [1.8, 2, 2.2], [.6, .7, .8], .8, .3, 12); return; }
  const fr = t.frozen > 0; if (fr) t.frozen -= dt;
  t.sway += dt * (fr ? 0 : 1.4);
  const toP = Math.atan2(player.x - t.pos.x, player.z - t.pos.z);
  t.g.rotation.y = toP;
  // ataque: mira onde o jogador está, avisa com um anel e bate
  if (!fr) t.cdT -= dt;
  const d = distXZ(t.pos, player);
  if (t.slam > 0) {
    t.slam -= dt; const k = 1 - t.slam / .5; // 0..1 descendo
    t.segs.forEach((s, i) => { s.rotation.x = i ? k * .19 : k * .6; });
    if (t.slam <= 0) { t.recover = .9; }
  } else if (t.recover > 0) {
    t.recover -= dt; const k = t.recover / .9; t.segs.forEach((s, i) => { s.rotation.x = (i ? .19 : .6) * k; });
  } else {
    t.segs.forEach((s, i) => { s.rotation.x = Math.sin(t.sway + i * .5) * .08; s.rotation.z = Math.cos(t.sway * .8 + i * .4) * .06; });
    if (t.cdT <= 0 && d < 26) {
      t.cdT = t.boss?.ph === 3 ? 2 : 3.2;
      const tx = t.pos.x + Math.sin(toP) * Math.min(d, 15), tz = t.pos.z + Math.cos(toP) * Math.min(d, 15);
      telegraph(tx, tz, 4, .9, t.dmg, 'slam'); setTimeout(() => { if (t.alive) t.slam = .5; }, 400);
    }
  }
}
export function updateBoss(e, dt, now) {
  if (e.type === 'digger') return updateDigger(e, dt);
  if (e.type === 'titan') { updateTitan(e, dt, now); return true; }
  if (e.type === 'titanArm' || e.type === 'titanPlate') return updateTitanPart(e, dt, now);
  if (e.type === 'lich') { updateLich(e, dt, now); return true; }
  if (e.type === 'kraken') { updateKraken(e, dt, now); return true; }
  if (e.type === 'tentacle') { updateTentacle(e, dt, now); return true; }
  if (e.type === 'phylactery') return true; // quem move é o Lich
  return false;
}
export function updateBossFx(dt) { updateHazards(dt); updateTitanFx(dt); }
// o Lich não sofre dano com as filactérias de pé; o Kraken só pelos tentáculos na fase 1
export function bossImmune(e) { return (e.type === 'titan' && e.immune) || (e.type === 'lich' && e.shielded) || (e.type === 'kraken' && e.invuln); }
