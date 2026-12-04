// Parar o tempo (runa da ampulheta ⌛ ou tecla T).
// @imports-begin
import { camera, grade } from '../core/engine.js';
import { flatForward } from './spells.js';
import { bigHit, runeBurst } from '../fx/impact.js';
import { S, player } from '../state.js';
import { punch } from '../fx/spellfx.js';
import { duckMusic } from '../core/music.js';
import { sound } from '../core/audio.js';
import { spellPop } from '../ui/feedback.js';
import { stat } from '../meta/stats.js';
import { popNumber } from '../ui/hud.js';
import { V } from '../core/util.js';
import { sparks } from '../fx/particles.js';
import { damageEnemy, killEnemy } from '../enemies/enemies.js';
import { cutGroup } from '../fx/destruction.js';
import { settings } from '../core/settings.js';
// @imports-end
// Como funciona:
//   • enquanto timeStop.t > 0, o laço dos inimigos e o dos projéteis não rodam (enemies.js):
//     todo mundo fica congelado no meio do movimento, inclusive flechas e bolas de fogo no ar;
//   • o dano que você causa não é aplicado na hora: vai para uma lista (storeHit), e o número
//     aparece dourado em cima do inimigo, "guardado";
//   • inimigos cortados pelo Corte dimensional ficam marcados (storeCut) e continuam inteiros;
//   • quando o tempo volta (release), tudo é aplicado de uma vez, com o golpe cinematográfico.
// O mundo (partículas, destruição, você) continua andando: só os inimigos param. Assim você pode
// andar entre eles e preparar a combinação.

export const timeStop = { t: 0, dur: 4, hits: [], cuts: [], k: 0 };
export const timeFrozen = () => timeStop.t > 0;

export function castTimeStop() {
  if (timeStop.t > 0) return false;
  timeStop.t = timeStop.dur; timeStop.hits.length = timeStop.cuts.length = 0;
  const p = camera.position.clone().add(flatForward().multiplyScalar(10));
  runeBurst(p, { size: 26, color: [.6, 1.2, 2.2], life: 1.4 });
  S.shake = Math.max(S.shake, .5); punch(.01, .5); duckMusic(.9, timeStop.dur);
  sound.freeze?.(p);
  spellPop('⌛', 'Tempo parado!', false); stat('casts', 1);
  return true;
}
// dano durante o tempo parado: guarda para depois
export function storeHit(e, dmg, from, knock, area) {
  timeStop.hits.push({ e, dmg, from: from?.clone?.() || e.pos.clone(), knock, area });
  if (dmg >= .5) popNumber(e.pos.clone().add(V(0, e.height + .3, 0)), '⌛' + Math.round(dmg * 10) / 10, '#ffd36b');
  e.flash = 1;
}
export function storeCut(e, plane) {
  if (timeStop.cuts.some(c => c.e === e)) return;
  timeStop.cuts.push({ e, plane: plane.clone() });
  sparks(e.pos.clone().add(V(0, e.height * .5, 0)), 16, [2.2, 1.5, .5], 5);
}
function release() {
  const n = timeStop.hits.length + timeStop.cuts.length;
  for (const h of timeStop.hits) if (h.e.alive) damageEnemy(h.e, h.dmg, h.from, h.knock, h.area);
  for (const c of timeStop.cuts) if (c.e.alive) {
    const e = c.e; killEnemy(e, camera.position, 0, true);
    cutGroup(e.g, e.pos.clone().setY(e.pos.y + e.height / 2), e.pos.y, c.plane, e.radius, e.height);
  }
  timeStop.hits.length = timeStop.cuts.length = 0;
  // quanto mais golpes guardados, maior a explosão de volta
  const k = Math.min(1, .35 + n * .08);
  bigHit(camera.position.clone().add(flatForward().multiplyScalar(14)), k, { size: 12 + 14 * k, runeColor: [.6, 1.2, 2.2] });
  if (n >= 5) popNumber(V(player.x, camera.position.y + 1.5, player.z).add(flatForward().multiplyScalar(6)), `${n} golpes!`, '#ffd36b');
}
export function updateTimeStop(real) {
  // tela azulada e quase sem cor enquanto o tempo está parado (entra rápido, sai rápido)
  const want = timeStop.t > 0 ? 1 : 0;
  timeStop.k += (want - timeStop.k) * Math.min(1, real * (want ? 8 : 5));
  if (grade.uniforms.still) grade.uniforms.still.value = settings.calm ? timeStop.k * .5 : timeStop.k;
  if (timeStop.t <= 0) return;
  if (!S.playing) { timeStop.t = 0; timeStop.hits.length = timeStop.cuts.length = 0; return; }
  timeStop.t -= real;
  if (timeStop.t <= 0) { timeStop.t = 0; release(); }
}
