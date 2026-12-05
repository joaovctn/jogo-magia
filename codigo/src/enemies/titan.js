// O Titã Partido: o chefe final (capítulo 15) e seus braços (capítulo 14).
// @imports-begin
import * as THREE from 'three';
import { M, boxGeo } from '../core/materials.js';
import { Q } from '../config.js';
import { boulderGeo, dropOrb, spawnEnemy } from './enemies.js';
import { clamp, rand, rv } from '../core/math.js';
import { meta } from '../meta/talents.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { S, player } from '../state.js';
import { groundY } from '../world/buildings.js';
import { dust, glow } from '../fx/particles.js';
import { V, distXZ, prune } from '../core/util.js';
import { telegraph } from './bosses.js';
import { bigHit, impact, inkFrame, runeBurst } from '../fx/impact.js';
import { mission } from '../meta/missions.js';
import { EDGE } from '../world/mapdata.js';
import { shockRing } from '../fx/spellfx.js';
import { scene } from '../core/engine.js';
import { toast } from '../meta/achievements.js';
import { epicMoment } from '../ui/highlights.js';
import { rumble } from '../ui/feedback.js';
import { killCam } from '../fx/cinema.js';
// @imports-end
// Um gigante de pedra e runas de uns 40 m. Ele não morre só com dano: é preciso desmontá-lo.
//   Fase 1 — os BRAÇOS: dois inimigos separados presos aos ombros. Cada um levanta e esmaga onde
//            você está (o círculo no chão avisa). Corte os dois; eles caem inteiros.
//   Fase 2 — a ARMADURA: placas de runa no peito (1 a 4, menos com os fragmentos do selo). Elas não
//            são "gigantes", então o Corte dimensional parte cada uma ao meio. Chove pedra e ele
//            chama golens da terra.
//   Fase 3 — o NÚCLEO: ele cai de joelhos e o coração brilha. Só agora leva dano. No fim, o Corte do
//            Horizonte dá dano triplo (o golpe final que atravessa a tela).
// Os braços e as placas seguem pontos de ancoragem dentro do modelo (Object3D) a cada quadro: a
// posição do inimigo É a posição do modelo dele (enemies.js), então basta copiar a posição do mundo.
// Braço pendurado tem altura NEGATIVA: o teste do corte sobe "height" a partir da posição; com valor
// negativo a coluna desce do ombro até o punho, onde o braço está de verdade.

const S9 = 9; // escala: o golem tem 4,6 m; o Titã tem ~40 m
// geometrias criadas uma vez e reaproveitadas: antes, cada Titã criava ~22 novas e nunca as liberava
const GEO = {}, memo = (k, f) => GEO[k] || (GEO[k] = f());
const glowM = c => new THREE.MeshBasicMaterial({ color: c, fog: false });
export const titanFx = { rocks: [] };

export function titanModel(type, own) {
  const g = new THREE.Group(), rock = own(M.golem.clone());
  const part = (geo, mat, x, y, z, p = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !!Q.shadow; p.add(m); return m; };
  if (type === 'titan') {
    rock.emissive?.setRGB(.06, .02, .1);
    const rune = glowM(new THREE.Color(2.6, 1.2, 4.5)), s = S9;
    const legs = [-1, 1].map(x => { const p = new THREE.Group(); p.position.set(x * .7 * s, 1.6 * s, 0); g.add(p); return p; });
    for (const L of legs) { part(boulderGeo, rock, 0, -.5 * s, 0, L).scale.set(.55 * s, .75 * s, .6 * s); part(boulderGeo, rock, 0, -1.35 * s, .1 * s, L).scale.set(.65 * s, .35 * s, .8 * s); }
    const body = new THREE.Group(); g.add(body);
    part(boulderGeo, rock, 0, 1.85 * s, 0, body).scale.set(1, .6, .8).multiplyScalar(s);
    part(boulderGeo, rock, 0, 2.9 * s, 0, body).scale.set(1.45, 1.25, 1).multiplyScalar(s);
    part(boulderGeo, rock, 0, 4.35 * s, .2 * s, body).scale.set(.6, .52, .55).multiplyScalar(s);
    for (const x of [-1, 1]) part(memo('eye', () => new THREE.SphereGeometry(.12 * s, 12, 8)), rune, x * .22 * s, 4.42 * s, .72 * s).scale.set(1.5, .55, .5);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; part(memo('spike', () => new THREE.ConeGeometry(.25 * s, 1.4 * s, 6)), rock, Math.cos(a) * .9 * s, 3.9 * s, Math.sin(a) * .6 * s).rotation.z = Math.cos(a) * .5; } // espinhos nos ombros
    // núcleo no peito (aparece na fase 3) e as rachaduras de runa que pulsam
    const core = part(memo('core', () => new THREE.IcosahedronGeometry(.42 * s, 2)), glowM(new THREE.Color(3, 1.6, 5)), 0, 2.95 * s, .95 * s, body);
    for (let i = 0; i < 7; i++) part(memo('crack' + (i % 3), () => boxGeo(.05 * s, (.6 + (i % 3) * .4) * s, .04 * s)), rune, rand(-.9, .9) * s, rand(2.2, 3.6) * s, .98 * s, body).rotation.z = rv(1);
    const anchors = { arms: [-1, 1].map(x => { const a = new THREE.Object3D(); a.position.set(x * 1.55 * s, 3.55 * s, 0); body.add(a); return a; }),
      plates: [[-.45, 3.35], [.45, 3.35], [-.45, 2.55], [.45, 2.55]].map(([x, y]) => { const a = new THREE.Object3D(); a.position.set(x * s, y * s, 1.05 * s); body.add(a); return a; }) };
    return { g, legs, arms: [], mats: [rock], body, core, anchors };
  }
  if (type === 'titanArm') { // origem no ombro; o braço pende para baixo (-y)
    rock.emissive?.setRGB(.06, .02, .1);
    const s = S9 * .95, rune = glowM(new THREE.Color(2.6, 1.2, 4.5));
    part(boulderGeo, rock, 0, -.1 * s, 0).scale.setScalar(.6 * s);
    part(boulderGeo, rock, 0, -1.0 * s, 0).scale.set(.45 * s, .85 * s, .45 * s);
    part(boulderGeo, rock, 0, -2.15 * s, .1 * s).scale.set(.38 * s, .75 * s, .38 * s);
    const fist = part(boulderGeo, rock, 0, -3.0 * s, .15 * s); fist.scale.set(.65 * s, .55 * s, .65 * s);
    for (let i = 0; i < 4; i++) part(memo('armrune', () => boxGeo(.04 * s, .5 * s, .04 * s)), rune, rv(.3) * s, -rand(.6, 2.6) * s, .4 * s).rotation.z = rv(.6);
    return { g, legs: [], arms: [], mats: [rock] };
  }
  if (type === 'titanPlate') {
    const m = own(new THREE.MeshStandardMaterial({ color: '#3b2d55', roughness: .35, metalness: .4, emissive: new THREE.Color(.5, .2, .9) }));
    part(memo('plate', () => new THREE.CylinderGeometry(2.4, 2.6, .9, 6).rotateX(Math.PI / 2)), m, 0, 1.2, 0);
    part(memo('ring', () => new THREE.TorusGeometry(1.5, .16, 6, 6).rotateZ(Math.PI / 6)), glowM(new THREE.Color(3, 1.5, 5)), 0, 1.2, .5);
    return { g, legs: [], arms: [], mats: [m] };
  }
}

const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
function follow(part, anchor) { anchor.getWorldPosition(tmpV); part.pos.copy(tmpV); anchor.getWorldQuaternion(tmpQ); part.g.quaternion.copy(tmpQ); }
const phaseText = { 1: 'Corte os BRAÇOS do Titã!', 2: 'Quebre as placas de runa do peito!', 3: 'O núcleo está exposto! Ataque!' };

// fragmentos do selo (chefes das regiões derrotados) enfraquecem o Titã
export const fragments = () => ['snow', 'swamp', 'forest'].filter(id => meta.regions?.[id]).length;

export function spawnTitan(at) {
  const e = spawnEnemy('titan', at); if (!e) return null;
  const n = fragments();
  e.maxHp = e.hp = Math.round(e.hp * (1 - .1 * n)); // cada fragmento: -10% (ele continua perigoso com o selo completo)
  e.ph = 1; e.walkT = 0; e.kneel = 0;
  e.armsE = e.anchors.arms.map((a, i) => { const x = spawnEnemy('titanArm', { x: e.pos.x, z: e.pos.z }); x.boss = e; x.side = i ? 1 : -1; x.height = -x.height; x.slam = 0; return x; });
  e.platesE = [];
  e.nPlates = Math.max(1, 4 - n);
  e.core.visible = false;
  banner(n ? `🔹 ${n} fragmento${n > 1 ? 's' : ''} do selo: o Titã está mais fraco!` : '⚠️ O Titã Partido despertou!', 3.5);
  sound.roar(e.pos); S.shake = Math.max(S.shake, 2);
  return e;
}
// braço sozinho (capítulo 14): brota do chão apontando para cima
export function spawnLoneArm(at) {
  const x = spawnEnemy('titanArm', at); if (!x) return null;
  x.lone = true; x.slam = 0; x.rise2 = 1; x.g.rotation.x = Math.PI; x.base = groundY(at.x, at.z);
  x.pos.y = x.base - 30; dust(V(at.x, x.base, at.z), 40, 6, 6); S.shake = Math.max(S.shake, 1.2); sound.roar(V(at.x, x.base, at.z));
  return x;
}

function slamAt(arm, x, z, delay) {
  arm.slam = delay; arm.slamT = delay; arm.slamAt = { x, z };
  telegraph(x, z, 6.5, delay, 26, 'slam');
}
function updateArm(a, dt, now) {
  if (a.lone) {
    if (a.rise2 > 0) { a.rise2 = Math.max(0, a.rise2 - dt * .5); a.pos.y = a.base - 30 * a.rise2 + 26; if (Math.random() < .6) dust(V(a.pos.x, a.base, a.pos.z), 2, 4, 3); return; }
    a.pos.y = a.base + 26; // o ombro fica para baixo da terra; o punho no alto
    const toP = Math.atan2(player.x - a.pos.x, player.z - a.pos.z);
    if (a.slam > 0) { a.slam -= dt; const t = 1 - a.slam / a.slamT; a.g.rotation.set(Math.PI - (t < .7 ? t / .7 * .3 : .3 + (t - .7) / .3 * 1.25), toP, 0, 'YXZ'); }
    else a.g.rotation.set(Math.PI + Math.sin(now / 900 + a.phase) * .08, toP, 0, 'YXZ');
    if (a.slam <= 0 && a.cdT <= 0 && distXZ(a.pos, player) < 32) { a.cdT = rand(3, 4.5); slamAt(a, player.x, player.z, 1.4); }
    return;
  }
  const e = a.boss; if (!e?.alive) return;
  follow(a, e.anchors.arms[a.side > 0 ? 1 : 0]);
  // balanço ao andar; no golpe: ergue para frente e desce no alvo
  let rx = Math.sin(e.walkT * 1.4 + (a.side > 0 ? Math.PI : 0)) * .25;
  if (a.slam > 0) { a.slam -= dt; const t = 1 - a.slam / a.slamT; rx = t < .7 ? -t / .7 * 2.4 : -2.4 + (t - .7) / .3 * 1.6; }
  a.g.rotateX(rx); a.g.rotateZ(a.side * .15);
}
export function updateTitanPart(e, dt, now) {
  if (e.type === 'titanArm') updateArm(e, dt, now);
  else if (e.type === 'titanPlate') { const t = e.boss; if (t?.alive) follow(e, t.anchors.plates[e.slot]); }
  return true;
}
export function updateTitan(e, dt, now) {
  // ---- fases ----
  if (e.ph === 1 && !e.armsE.some(a => a.alive)) {
    e.ph = 2; banner('Os braços caíram! Quebre as placas de runa do peito', 3.5); sound.roar(e.pos); impact.darkT = 2;
    for (let i = 0; i < e.nPlates; i++) { const p = spawnEnemy('titanPlate', { x: e.pos.x, z: e.pos.z }); p.boss = e; p.slot = i; p.points = 60; e.platesE.push(p); }
    e.special = 3;
  }
  if (e.ph === 2 && !e.platesE.some(p => p.alive)) {
    e.ph = 3; e.core.visible = true; banner('O Titã cai de joelhos! O núcleo está exposto!', 3.5); sound.roar(e.pos);
    S.shake = Math.max(S.shake, 2.5); dust(e.pos, 60, 14, 6); runeBurst(e.pos.clone().setY(e.pos.y + 26), { size: 40 });
  }
  if (e.ph === 3 && !e.hint && e.hp / e.maxHp < .3) { e.hint = true; banner('🌅 Agora! O Corte do Horizonte (duas pinças / R) dá dano TRIPLO', 4); }
  e.immune = e.ph < 3;
  mission.text = mission.cur?.id === 15 ? `🗿 ${phaseText[e.ph]}` : mission.text;
  // ---- corpo ----
  const gy = groundY(e.pos.x, e.pos.z), d = distXZ(e.pos, player);
  e.kneel += ((e.ph === 3 ? 1 : 0) - e.kneel) * Math.min(1, dt * .8);
  const walking = e.ph < 3 && d > 34 && !e.armsE.some(a => a.slam > 0);
  if (walking) {
    const dir = V(player.x - e.pos.x, 0, player.z - e.pos.z).normalize();
    e.pos.addScaledVector(dir, e.speed * dt); e.walkT += dt;
    if (Math.sin(e.walkT * 1.4) * Math.sin((e.walkT - dt) * 1.4) <= 0) { dust(e.pos, 14, 8, 3); S.shake = Math.max(S.shake, .5); sound.quake?.(); } // cada passo treme
  }
  e.pos.x = clamp(e.pos.x, -EDGE, EDGE); e.pos.z = clamp(e.pos.z, -EDGE, EDGE);
  e.pos.y = gy - e.kneel * 11;
  { const want = Math.atan2(player.x - e.pos.x, player.z - e.pos.z), df = ((want - e.g.rotation.y) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; e.g.rotation.y += clamp(df, -dt * .6, dt * .6); } // vira devagar: é enorme
  e.legs.forEach((l, i) => { l.rotation.x = walking ? Math.sin(e.walkT * 1.4 + i * Math.PI) * .35 : -e.kneel * 1.3; });
  e.body.rotation.x = e.kneel * .35 + Math.sin(now / 1400) * .02;
  e.g.updateMatrixWorld(true);
  if (e.core.visible) { const k = 1 + Math.sin(now / 160) * .12; e.core.scale.setScalar(k); if (Math.random() < .6) { e.core.getWorldPosition(tmpV); glow.add(tmpV.x + rv(2), tmpV.y + rv(2), tmpV.z + rv(2), rv(3), rv(3), rv(3), 1.2, .5, .1, [3, 1.5, 5], [.6, .2, 1], 1, 0, 0); } }
  // ---- ataques ----
  if (e.cdT <= 0) {
    if (e.ph === 1) {
      const arms = e.armsE.filter(a => a.alive && a.slam <= 0);
      if (d < 22) { e.cdT = 3; sweep(e, gy); } // colado nas pernas: varredura em anel
      else if (arms.length && d < 60) {
        e.cdT = 2.8;
        if (arms.length === 2 && Math.random() < .4) { // dois socos seguidos: o segundo mira onde você vai estar
          slamAt(arms[0], player.x, player.z, 1.1);
          setTimeout(() => { if (arms[1].alive && e.alive) slamAt(arms[1], player.x + player.vx * .9, player.z + player.vz * .9, 1.1); }, 700);
        } else slamAt(arms[Math.floor(Math.random() * arms.length)], player.x, player.z, 1.1);
      } else if (d >= 60) { e.cdT = 3.5; rockRain(e, 4); }
    } else if (e.ph === 2) { e.cdT = 3.4; if (d < 22 && Math.random() < .5) sweep(e, gy); else rockRain(e, 7); }
    else { // fase 3: ataca mais rápido, alternando
      e.cdT = 3.5; e.alt = !e.alt;
      if (e.alt) { telegraph(player.x, player.z, 9, 1.2, 30, 'slam'); shockRing(V(e.pos.x, gy, e.pos.z), [3, 1.2, 5], 1, 30, 1.2, .4); } else rockRain(e, 8);
    }
  }
  if (e.ph >= 1 && e.special <= 0 && (e.ph !== 2) && (e.ph === 1 || e.hp / e.maxHp < .5)) { // ajudantes: fase 1 e fúria da fase 3
    e.special = e.ph === 1 ? 18 : 12;
    for (let i = 0; i < (e.ph === 1 ? 2 : 4); i++) { const s = spawnEnemy('skeleton', { x: player.x + rv(18), z: player.z + rv(18) }); if (s) { s.rise = 1; s.pos.y -= s.height; } }
    if (e.ph === 3) banner('⚠️ Fúria do Titã: os mortos levantam!', 2);
  }
  if (e.ph === 2 && e.special <= 0) { // chama ajudantes da terra
    e.special = 14;
    for (let i = 0; i < 3; i++) { const s = spawnEnemy(i ? 'skeleton' : 'golem', { x: player.x + rv(18), z: player.z + rv(18) }); if (s) { s.rise = 1; s.pos.y -= s.height; } }
    banner('O Titã chama a terra!', 2);
  }
}
// varredura: anel de telegrafias em volta das pernas (quem luta colado leva)
function sweep(e, gy) {
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; telegraph(e.pos.x + Math.cos(a) * 14, e.pos.z + Math.sin(a) * 14, 6, 1.2, 22, 'slam'); }
  setTimeout(() => { if (e.alive) { shockRing(V(e.pos.x, gy, e.pos.z), [3, 1.4, .6], 1, 22, 1, .5); S.shake = Math.max(S.shake, 1.2); dust(e.pos, 30, 16, 3); } }, 1200);
}
// pedras arrancadas do chão caem onde você está (o círculo avisa antes)
function rockRain(e, n) {
  for (let i = 0; i < n; i++) setTimeout(() => { if (!e.alive) return; const x = player.x + rv(9), z = player.z + rv(9); telegraph(x, z, 3.2, 1.2, 12, 'slam'); fallingRock(x, z, 1.2); }, i * 260);
}
function fallingRock(x, z, t) {
  const m = new THREE.Mesh(boulderGeo, M.golem); m.scale.setScalar(rand(1.2, 2)); scene.add(m);
  titanFx.rocks.push({ m, x, z, t, t0: t, spin: V(rv(3), rv(3), rv(3)) });
}
export function updateTitanFx(dt) {
  for (const r of titanFx.rocks) {
    r.t -= dt; const y = groundY(r.x, r.z);
    r.m.position.set(r.x, y + Math.max(0, r.t / r.t0) * 45, r.z); r.m.rotation.x += r.spin.x * dt; r.m.rotation.z += r.spin.z * dt;
    if (r.t <= -2.5) { scene.remove(r.m); r.done = true; }
    else if (r.t <= 0 && !r.hit) { r.hit = true; dust(r.m.position, 10, 3, 3); }
  }
  prune(titanFx.rocks, r => !r.done);
}
export function clearTitanFx() { for (const r of titanFx.rocks) scene.remove(r.m); titanFx.rocks.length = 0; }
// morte: o Titã desmorona em pedaços
export function titanDeath(e) {
  epicMoment(100, 'Titã'); rumble(1, 600); killCam(e, true);
  S.hitStop = .8; S.slowmo = 2; inkFrame(.25); bigHit(e.pos.clone().setY(e.pos.y + 25), 1, { size: 50 });
  banner('🏆 O Titã Partido caiu! O reino está salvo!', 5); toast('🗿 Titã derrotado', 'Você selou o Titã para sempre');
  e.g.updateMatrixWorld(true);
  e.g.traverse(o => { if (!o.isMesh || o.material === undefined || Math.random() < .3) return; o.getWorldPosition(tmpV); const r = new THREE.Mesh(boulderGeo, M.golem); r.position.copy(tmpV); o.getWorldScale(r.scale); r.scale.multiplyScalar(.8); scene.add(r); titanFx.rocks.push({ m: r, x: tmpV.x, z: tmpV.z, t: (tmpV.y - groundY(tmpV.x, tmpV.z)) / 45 * 1.2 + .01, t0: 1.2, spin: V(rv(1), rv(1), rv(1)), keepY: true }); });
  for (let i = 0; i < 8; i++) setTimeout(() => dust(e.pos.clone().add(V(rv(15), rand(0, 25), rv(15))), 30, 10, 6), i * 200);
  for (let i = 0; i < 8; i++) dropOrb(e.pos.clone().add(V(rv(10), 2, rv(10))), i % 2 ? 'hp' : 'mp');
  scene.remove(e.g);
}
