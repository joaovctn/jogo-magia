// Inimigos que obrigam a variar as magias (sem eles, quase tudo se resolvia só cortando).
// @imports-begin
import * as THREE from 'three';
import { camera, scene } from '../core/engine.js';
import { popNumber } from '../ui/hud.js';
import { V, distXZ } from '../core/util.js';
import { hitKind } from './enemies.js';
import { damagePlayer } from '../player.js';
import { dust, glow, sparks } from '../fx/particles.js';
import { S, player } from '../state.js';
import { sound } from '../core/audio.js';
import { groundY } from '../world/buildings.js';
// @imports-end
//   🪞 ESPELHO  — cavaleiro de cristal. O Corte dimensional REFLETE nele e volta em você.
//                 Qualquer outra magia funciona.
//   🦅 HARPIA   — voa em bando e desvia de tudo, MENOS de raio (Tempestade ✌️, Fúria do trovão, totem).
//   ⛏️ ESCAVADOR — anda debaixo da terra (só um monte de terra se mexendo) e sai para morder.
//                 Enterrado, nada o acerta; o TERREMOTO o arranca do chão e o deixa tonto 4 s.
// Os tipos e modelos ficam aqui; enemies.js só chama estes ganchos. Usa hitKind (o "tipo" do dano,
// que as magias já marcam: 'bolt' raio, 'earth' terremoto) — o mesmo truque da bolha do guardião.

export const VARIETY_TYPES = {
  mirror: { hp: 5, speed: 3.2, dmg: 12, reach: 1.9, cd: 1.2, points: 40, role: 'melee', dodge: .2, height: 2.3, radius: .5 },
  harpy: { hp: 1.6, speed: 9, dmg: 7, reach: 1.7, cd: 1, points: 12, role: 'melee', dodge: 0, height: .9, radius: .55, fly: true },
  digger: { hp: 6, speed: 5.5, dmg: 15, reach: 2.4, cd: 1.5, points: 45, role: 'digger', dodge: 0, height: 1.9, radius: .9 }
};
// modelos: reaproveitam os existentes com outra cor (barato e reconhecível)
export function varietyModel(type, model) {
  if (type === 'mirror') {
    const m = model('knight');
    for (const mat of m.mats) { mat.color?.set('#bfe9ff'); mat.metalness = 1; mat.roughness = .06; mat.emissive?.setRGB(.15, .35, .5); }
    return m;
  }
  if (type === 'harpy') {
    const m = model('bat'); m.g.scale.multiplyScalar(2);
    for (const mat of m.mats) { mat.color?.set('#7a4b8f'); mat.emissive?.setRGB(.25, .05, .3); }
    return m;
  }
  if (type === 'digger') {
    const m = model('golem'); m.g.scale.multiplyScalar(.42);
    for (const mat of m.mats) { mat.color?.set('#7a5233'); mat.emissive?.setRGB(.08, .03, 0); }
    // monte de terra (aparece quando ele está enterrado), fora do grupo escalado
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5b3b22', roughness: 1 }));
    mound.scale.set(1, .45, 1.3); scene.add(mound); m.mound = mound; m.mats.push(mound.material);
    return m;
  }
}
const say = (e, txt, col) => { if ((e.sayT || 0) > performance.now()) return; e.sayT = performance.now() + 900; popNumber(e.pos.clone().add(V(0, Math.abs(e.height) + .5, 0)), txt, col); };
// devolve true quando o dano deve ser IGNORADO (já tratou)
export function varietyGuard(e) {
  if (e.type === 'harpy' && hitKind.k !== 'bolt') { say(e, 'desviou! use o RAIO ⚡', '#c4b5fd'); return true; }
  if (e.type === 'digger' && e.under) {
    if (hitKind.k === 'earth') { surface(e, 4); popNumber(e.pos.clone().add(V(0, 2.4, 0)), 'ARRANCADO! ⛏️', '#fbbf24'); return false; }
    say(e, 'enterrado — use o TERREMOTO', '#fbbf24'); return true;
  }
  return false;
}
// o Corte dimensional chama isto antes de partir o inimigo: true = não corta
export function slashGuard(e) {
  if (e.type === 'mirror') { // reflete: o corte volta em você
    damagePlayer(8, e.pos); say(e, 'REFLETIU! 🪞', '#bfe9ff');
    const a = e.pos.clone().add(V(0, 1.4, 0)), b = camera.position;
    for (let i = 0; i < 14; i++) { const t = i / 13; glow.add(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, 0, 0, 0, .3, .5, .08, [1.5, 2.8, 4], [.3, .6, 1], 1, 0, 0); }
    S.shake = Math.max(S.shake, .4); return true;
  }
  if (e.type === 'harpy') { say(e, 'desviou! use o RAIO ⚡', '#c4b5fd'); return true; }
  if (e.type === 'digger' && e.under) { say(e, 'enterrado — use o TERREMOTO', '#fbbf24'); return true; }
  return false;
}
function surface(e, stunned) {
  e.under = false; e.upT = stunned || 1.4; e.dizzy = !!stunned;
  dust(e.pos, 18, 2.5, 3); sound.crumble?.(e.pos); e.g.visible = true; e.mound.visible = false;
}
// comportamento do escavador (chamado pelo laço dos inimigos; true = já cuidou do movimento)
export function updateDigger(e, dt) {
  const gy = groundY(e.pos.x, e.pos.z), d = distXZ(e.pos, player);
  if (e.under === undefined) { e.under = true; e.g.visible = false; }
  if (e.under) {
    const k = Math.min(1, e.speed * dt / (d || 1)); e.pos.x += (player.x - e.pos.x) * k; e.pos.z += (player.z - e.pos.z) * k;
    e.pos.y = gy - 2; e.mound.visible = true; e.mound.position.set(e.pos.x, gy, e.pos.z);
    e.mound.rotation.y += dt * 3; if (Math.random() < .4) dust(V(e.pos.x, gy, e.pos.z), 1, 1, 1.5);
    if (d < 2.6) { surface(e); if (d < e.reach + 1) damagePlayer(e.dmg, e.pos); S.shake = Math.max(S.shake, .3); }
    return true;
  }
  // fora da terra: vulnerável. Tonto (terremoto) fica parado; senão morde e volta para baixo
  e.pos.y = gy; e.upT -= dt;
  e.g.rotation.y = Math.atan2(player.x - e.pos.x, player.z - e.pos.z) + (e.dizzy ? Math.sin(performance.now() / 90) * .4 : 0);
  if (e.dizzy && Math.random() < .3) sparks(e.pos.clone().add(V(0, 1.9, 0)), 1, [3, 3, 1], 1);
  if (e.upT <= 0) { e.under = true; e.g.visible = false; dust(e.pos, 12, 2, 2); }
  return true;
}
export function varietyDeath(e) { if (e.mound) { scene.remove(e.mound); e.mound = null; } }
