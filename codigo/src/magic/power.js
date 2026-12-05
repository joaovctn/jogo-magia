// Poder do mago: Despertar Arcano, maestria das magias e golpe perfeito.
// @imports-begin
import { meta, saveMeta } from '../meta/talents.js';
import { SPELL, camRight, flatForward } from './spells.js';
import { toast } from '../meta/achievements.js';
import { S, mods, stats } from '../state.js';
import { banner, popNumber } from '../ui/hud.js';
import { CUTCOL, bigHit, inkFrame } from '../fx/impact.js';
import { camera } from '../core/engine.js';
import { rumble } from '../ui/feedback.js';
import { rand, rv } from '../core/math.js';
import { glow } from '../fx/particles.js';
import { cosItem } from '../meta/cosmetics.js';
import { handMats } from '../hand/handmesh.js';
import { V } from '../core/util.js';
import { epicMoment } from '../ui/highlights.js';
import { stat } from '../meta/stats.js';
import { groundY } from '../world/buildings.js';
import { ignite, mark } from '../world/extras.js';
// @imports-end
// DESPERTAR — a barra enche com o dano que você causa (1 ponto por 1 de dano, até 100). Cheia:
//   X, voz "despertar" ou as duas mãos abertas paradas por 0,8 s. Por 8 s: magias sem custo,
//   recargas 3x mais rápidas, +50% de dano, aura dourada.
// MAESTRIA — cada lançamento conta (meta.mastery[id]). Níveis em 10/30/70/150/300 lançamentos;
//   cada nível: -4% de mana e -3% de recarga daquela magia. A barra de magias mostra as estrelas.
// GOLPE PERFEITO — corte com mais de 60% da largura da tela em menos de 0,3 s: crítico (pausa,
//   "PERFEITO!", +50% de cortes guardados para os melhores momentos).

export const awaken = { meter: 0, t: 0, dur: 8, k: 0 };
const STEPS = [10, 30, 70, 150, 300];
meta.mastery ??= {};
export const masteryLvl = id => { const n = meta.mastery[id] || 0; let l = 0; while (l < 5 && n >= STEPS[l]) l++; return l; };
export const masteryCost = id => (1 - .04 * masteryLvl(id)) * (awaken.t > 0 ? 0 : 1);
export const masteryCd = id => (1 - .03 * masteryLvl(id)) / (awaken.t > 0 ? 3 : 1);
export function countCast(id) {
  if (!SPELL[id]) return;
  const before = masteryLvl(id); meta.mastery[id] = (meta.mastery[id] || 0) + 1;
  const after = masteryLvl(id);
  if (after > before) { toast(`⭐ ${SPELL[id].icon} ${SPELL[id].name}: maestria ${after}`, `−${after * 4}% de mana · −${after * 3}% de recarga`); saveMeta(); }
  else if (meta.mastery[id] % 20 === 0) saveMeta();
}
export function addFury(dmg) { if (awaken.t <= 0 && S.playing) { const was = awaken.meter < 100; awaken.meter = Math.min(100, awaken.meter + dmg); if (was && awaken.meter >= 100) banner('⚡ DESPERTAR pronto! Aperte X, diga "despertar" ou mostre as duas mãos abertas', 3); } }
export function tryAwaken() {
  if (awaken.t > 0 || awaken.meter < 100 || !S.playing) return false;
  awaken.meter = 0; awaken.t = awaken.dur; mods.dmg *= 1.5; awaken.boost = true;
  bigHit(camera.position.clone().add(flatForward().multiplyScalar(6)), 1, { size: 30, runeColor: [2.4, 1.8, .6] });
  banner('✨ DESPERTAR ARCANO! 8 s de poder máximo', 2.5); rumble(1, 400); stats.mp = stats.maxMp ?? 100;
  return true;
}
export function updatePower(dt) {
  // duas mãos abertas e paradas = despertar
  const both = S.hand?.gesture === 'open' && S.hand2?.gesture === 'open' && Math.hypot(S.hand.vel?.x || 0, S.hand.vel?.y || 0) < 1.2;
  awaken.hold = both ? (awaken.hold || 0) + dt : 0; if (awaken.hold > .8) { awaken.hold = 0; tryAwaken(); }
  if (awaken.t > 0) {
    awaken.t -= dt;
    if (Math.random() < .8) { const f = flatForward(), s = camRight(); for (let i = 0; i < 2; i++) { const a = rand(0, 7); glow.add(camera.position.x + f.x * 3 + s.x * Math.cos(a) * 2.2, camera.position.y - 1 + Math.sin(a) * 1.5, camera.position.z + f.z * 3 + s.z * Math.cos(a) * 2.2, 0, 2, 0, .5, .3, .06, [2.4, 1.8, .6], [.6, .3, .1], 1, 0, 0); } }
    if (awaken.t <= 0 && awaken.boost) { awaken.boost = false; mods.dmg /= 1.5; banner('O despertar passou', 1.5); }
  }
  awaken.k += ((awaken.t > 0 ? 1 : 0) - awaken.k) * Math.min(1, dt * 4);
  updateElementHand(dt);
  if (!S.playing) { if (awaken.boost) { awaken.boost = false; mods.dmg /= 1.5; } awaken.t = 0; awaken.meter = 0; }
}
// mão elemental: o bracelete brilha com a cor do elemento da última magia por 3 s
const ELEM = { meteor: [4, 1.4, .3], ice: [.8, 2.6, 4], storm: [2.2, 2.4, 5], quake: [2.4, 1.4, .5], roots: [1, 3.4, .8], shock: [2.2, 2.2, 2.6], tornado: [1.8, 2.4, 2.4], shield: [1.4, 2.4, 4], tp: [2.6, .9, 4], grab: [2.6, .9, 4], horizon: [2.4, 1.6, .5] };
const hand = { t: 0, col: [1, 1, 1] };
export function elementHand(id) { const c = id === 'slash' ? CUTCOL.rune.map(v => v * 2.2) : ELEM[id]; if (c) { hand.col = c; hand.t = 3; } }
function updateElementHand(dt) {
  const target = awaken.t > 0 ? [3, 2.2, .7] : hand.t > 0 ? hand.col : cosItem('rune').glow; hand.t -= dt;
  const c = handMats.rune.color, k = Math.min(1, dt * 6); c.setRGB(c.r + (target[0] - c.r) * k, c.g + (target[1] - c.g) * k, c.b + (target[2] - c.b) * k);
}
// cicatriz do corte: o plano do corte (quase vertical) cruza o chão numa linha à sua frente.
// Sempre deixa uma marca brilhante; no golpe perfeito ou no Despertar, a linha pega fogo de verdade.
export function cutScar(plane, burn) {
  const n = plane.normal; if (Math.abs(n.y) > .6) return; // corte deitado não toca o chão à frente
  const f = flatForward(); let dx = -n.z, dz = n.x; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; }
  for (let d = 4; d < 34; d += 2.5) {
    const x = camera.position.x + dx * d, z = camera.position.z + dz * d, y = groundY(x, z);
    mark(V(x, y, z), .9, burn ? 1 : .5);
    if (Math.random() < .5) glow.add(x, y + .2, z, rv(1), rand(1, 3), rv(1), rand(.4, .8), .3, .1, CUTCOL.rgb, [.8, .3, .05], 1, .3, 4);
    if (burn && (d | 0) % 5 === 0) ignite(x, z);
  }
}
// golpe perfeito: chamado pelo corte com o traço (pontos e tempo)
export function perfectCut(a, b, ms) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < innerWidth * .6 || ms > 300) return false;
  awaken.perfect = true; // o corte que vem logo em seguida deixa a fenda pegando fogo
  popNumber(camera.position.clone().add(flatForward().multiplyScalar(5)).add(V(0, .5, 0)), 'PERFEITO!', '#fde047');
  S.hitStop = Math.max(S.hitStop || 0, .12); inkFrame(.1); epicMoment(30, 'perfeito'); stat('perfect', 1); rumble(.8);
  return true;
}
