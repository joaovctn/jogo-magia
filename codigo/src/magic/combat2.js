// Combate avançado (v24): esquiva perfeita, pontos fracos e corrente arcana.
// @imports-begin
import * as THREE from 'three';
import { S, mods, player, stats } from '../state.js';
import { cd, withKind } from './spells.js';
import { banner, popNumber } from '../ui/hud.js';
import { V } from '../core/util.js';
import { groundY } from '../world/buildings.js';
import { punch, shockRing } from '../fx/spellfx.js';
import { glow, sparks } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
import { sound } from '../core/audio.js';
import { vibrate } from '../ui/feedback.js';
import { stat } from '../meta/stats.js';
import { learn } from '../meta/book.js';
import { enemies, hurtArea } from '../enemies/enemies.js';
import { meta } from '../meta/talents.js';
import { segDist2D, toScreen } from '../aim.js';
import { camera } from '../core/engine.js';
import { bigHit, runeBurst } from '../fx/impact.js';
// @imports-end
//
// 1) ESQUIVA PERFEITA — o dash (Q / botão de esquiva) deixa você invulnerável por 0,45 s.
//    Se um golpe chegar nos primeiros 0,3 s desse dash, foi "no último instante": o tempo fica
//    lento, você ganha mana e a próxima magia causa dano dobrado (contra-ataque).
//    Como sabemos? damagePlayer() é chamado mesmo durante a invulnerabilidade; em vez de só
//    ignorar o golpe, ele pergunta aqui se o dash começou há pouco tempo.
//
// 2) PONTOS FRACOS — chefes e golens ganham uma esfera brilhante presa ao corpo. Acertar a
//    esfera dá dano dobrado. "Acertar" é medido NA TELA: projetamos a esfera para pixels e
//    vemos se o último corte passou perto dela, ou se a última magia mirada foi apontada perto.
//    Assim funciona igual com mão, mouse ou toque. A cada 3 acertos o ponto "quebra":
//    o chefe fica atordoado e o ponto muda de lugar.
//
// 3) CORRENTE ARCANA — acerte o MESMO inimigo com 3 elementos diferentes em 5 s
//    (ex.: fogo, raio e terra). Os elementos se misturam e explodem em energia arcana.
export const counter = { t: 0, until: 0, last: -9e9 };
export const lastSlash = { a: null, b: null, t: -9e9 };
export const lastAim = { x: 0, y: 0, t: -9e9 };

// ---------- 1) esquiva perfeita ----------
export function perfectDodge(src) {
  const now = performance.now();
  if (!player.dashAt || now - player.dashAt > 300 || now - counter.last < 1200) return false;
  counter.last = now; counter.t = 3; // 3 s para usar o contra-ataque
  S.slowmo = Math.max(S.slowmo || 0, .8); // 0,5 s bem lento e depois volta suave
  stats.mp = Math.min(100, stats.mp + 15);
  cd.dash = 0; // pode esquivar de novo na hora
  banner('⚡ ESQUIVA PERFEITA! A próxima magia causa dano dobrado', 2);
  const p = V(player.x, groundY(player.x, player.z) + 1, player.z);
  shockRing(V(p.x, p.y - .9, p.z), [2, 3, 6], 1, 7, .5, .2);
  for (let i = 0; i < 30; i++) glow.add(p.x + rv(1), p.y + rv(1), p.z + rv(1), rv(5), rand(1, 4), rv(5), rand(.4, .8), .3, .05, [2.5, 3.5, 6], [.6, .9, 2], 1, .5, 0);
  sound.perk(); vibrate(40); punch(.006, .3);
  stat('perfectDodges', 1); learn('perfectdodge');
  return true;
}

// ---------- 2) pontos fracos ----------
// posição do ponto em relação à altura (y) e ao raio (x, z) do inimigo
const SPOTS = [[0, .55, .8], [.75, .92, .2], [-.75, .7, .2], [0, .88, .6]]; // todos virados para a frente: o chefe costuma te encarar
const WEAK_TYPES = new Set(['boss', 'lich', 'kraken', 'dragon', 'golem']);
const weakGeo = new THREE.SphereGeometry(1, 14, 10);
const weakMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.3, .12), transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
function placeWeak(e) {
  const w = e.weak, s = SPOTS[w.spot = (w.spot + 1 + Math.floor(Math.random() * 3)) % SPOTS.length];
  // o grupo do inimigo pode estar escalado; dividimos para o ponto ficar no tamanho certo
  const sc = e.baseScale || e.g.scale.x || 1;
  w.m.position.set(s[0] * e.radius / sc, s[1] * e.height / sc, s[2] * e.radius / sc);
  w.hits = 0; w.moveT = 9;
}
function addWeak(e) {
  const m = new THREE.Mesh(weakGeo, weakMat), sc = e.g.scale.x || 1;
  const r = Math.max(.28, Math.min(1.6, e.radius * .32)) / sc; m.scale.setScalar(r); m.renderOrder = 5;
  e.g.add(m); e.weak = { m, spot: -1, hits: 0, moveT: 9, flash: 0, r };
  placeWeak(e);
}
export function updateWeakPoints(dt, now) {
  if (counter.t > 0) counter.t -= dt;
  for (const e of enemies) {
    if (e.alive) squash(e, dt);
    if (!e.alive || !WEAK_TYPES.has(e.type) || e.puppet) continue;
    if (!e.weak) { addWeak(e); if (!meta.seenWeak) { meta.seenWeak = true; banner('🎯 Ponto fraco! Mire na esfera dourada: dano dobrado', 3.5); learn('weakpoint'); } }
    const w = e.weak; w.moveT -= dt; if (w.moveT <= 0) placeWeak(e);
    w.flash = Math.max(0, w.flash - dt * 3);
    w.m.scale.setScalar(w.r * (1 + Math.sin(now / 160) * .15 + w.flash));
  }
}
const scr = new THREE.Vector3();
function weakHit(e) {
  const w = e.weak; if (!w) return false;
  const p = toScreen(w.m.getWorldPosition(scr)); if (!p.front) return false;
  const now = performance.now(), tol = Math.max(55, Math.min(140, 60 * w.r * (e.g.scale.x || 1) * 40 / Math.max(10, camera.position.distanceTo(scr))));
  if (lastSlash.a && now - lastSlash.t < 250 && segDist2D(p, lastSlash.a, lastSlash.b) < tol) return true;
  return now - lastAim.t < 1000 && Math.hypot(p.x - lastAim.x, p.y - lastAim.y) < tol * 1.2;
}

// multiplicador chamado dentro de damageEnemy (enemies/enemies.js)
export function combatMul(e) {
  let k = 1;
  const now = performance.now();
  if (counter.t > 0) { counter.t = 0; counter.until = now + 250; popNumber(e.pos.clone().add(V(0, e.height + 1, 0)), 'CONTRA-ATAQUE!', '#93c5fd'); }
  if (now < counter.until) k *= 2; // todos os acertos da mesma magia ganham o bônus
  if (e.weak && weakHit(e)) {
    const w = e.weak; k *= 2; w.flash = 1; w.hits++;
    const wp = w.m.getWorldPosition(V());
    sparks(wp, 18, [5, 3, .6], 8);
    if (now - (w.said || 0) > 500) { w.said = now; popNumber(wp.clone().add(V(0, .8, 0)), 'PONTO FRACO!', '#fbbf24'); }
    stat('weakHits', 1);
    if (w.hits >= 3) { // quebrou: atordoa e troca de lugar
      e.stun = Math.max(e.stun || 0, e.type === 'golem' ? 2 : 1.2);
      runeBurst(wp, { size: 6, life: .8, rings: 2 }); sound.crumble?.(wp);
      popNumber(wp.clone().add(V(0, 1.6, 0)), 'ATORDOADO!', '#fde68a');
      placeWeak(e);
    }
  }
  return k;
}

// ---------- 4) sensação de acerto (v25) ----------
// Pequenos exageros que o cérebro lê como "bati com força": o inimigo amassa e volta (squash),
// o jogo congela por uma fração de segundo nos golpes fortes (hit stop) e a câmera dá um tranco.
// Nada disso muda o dano; é só a leitura do impacto.
export function hitFeel(e, dmg) {
  e.pulse = Math.min(1, (e.pulse || 0) + .55 + Math.min(.45, dmg * .06));
  const special = performance.now() < counter.until || (e.weak && e.weak.flash > .9);
  if (dmg >= 5 || special) { S.hitStop = Math.max(S.hitStop || 0, special ? .07 : e.huge ? .03 : .045); punch(.0025, special ? .28 : .14); }
}
function squash(e, dt) {
  if (!e.pulse) return;
  e.baseScale ??= e.g.scale.x;
  e.pulse = Math.max(0, e.pulse - dt * 6);
  const p = Math.sin(e.pulse * Math.PI) * .14 * (e.huge ? .35 : 1), b = e.baseScale;
  e.g.scale.set(b * (1 + p), b * (1 - p * .9), b * (1 + p));
  if (e.pulse === 0) e.g.scale.setScalar(b);
}

// ---------- 3) corrente arcana ----------
export const ELEM_ICON = { fire: '🔥', bolt: '⚡', ice: '❄️', earth: '🪨', wind: '🌪️', force: '💥', nature: '🌿', water: '🌊', blade: '⚔️' };
export function noteElement(e, k) {
  if (!ELEM_ICON[k] || !e.alive || e.puppet) return;
  const now = performance.now(), m = e.elems ??= {};
  for (const x in m) if (now - m[x] > 5000) delete m[x];
  const isNew = !m[k]; m[k] = now;
  const n = Object.keys(m).length;
  if (isNew && n === 2) popNumber(e.pos.clone().add(V(0, e.height + .7, 0)), Object.keys(m).map(x => ELEM_ICON[x]).join('') + ' 2/3', '#e9d5ff');
  if (n >= 3) { e.elems = {}; setTimeout(() => arcaneBurst(e), 0); } // fora do damageEnemy atual (evita recursão)
}
function arcaneBurst(e) {
  if (!e.pos) return;
  const p = e.pos.clone();
  withKind('arcane', () => hurtArea(p, 8, 6 * mods.dmg, 14, true, true));
  bigHit(p.clone().add(V(0, e.height * .5, 0)), 1.1, { runeColor: [3, 1.2, 5] });
  shockRing(p, [3, 1.2, 5], 1, 12, .6, .3);
  popNumber(p.clone().add(V(0, e.height + 1.4, 0)), 'CORRENTE ARCANA!', '#d8b4fe');
  stat('arcaneChains', 1); learn('arcanechain');
  if (!meta.seenChain) { meta.seenChain = true; banner('✨ Corrente arcana! 3 elementos no mesmo inimigo explodem juntos', 3.5); }
}
