// Lua de Sangue: evento raro de noite. O céu fica vermelho, os inimigos ficam mais fortes e
// @imports-begin
import { S } from '../state.js';
import { day } from '../core/daynight.js';
import { camera, grade } from '../core/engine.js';
import { battle } from '../enemies/battle.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { meta, saveMeta } from '../meta/talents.js';
// @imports-end
// aparecem mais, e cada cristal ganho vale o dobro. Sobreviver até o amanhecer desbloqueia a
// cor de corte "Lua de sangue" (Visual do mago).
// Como "sabe" que a noite começou: day.night vai de 0 (dia) a 1 (noite fechada). Quando passa de
// 0,6 subindo, sorteia (18%). Quando cai abaixo de 0,2, amanheceu: acabou.
// Fica fora do desafio diário, do duelo e da história (lá a dificuldade é a da missão).

export const blood = { on: false, armed: true, kills0: 0 };
const allowed = () => S.playing && !S.daily && !S.duel && S.mode !== 'story' && !S.dungeon;
export const bloodHp = () => blood.on ? 1.4 : 1;
export const bloodDmg = () => blood.on ? 1.3 : 1;
export function updateBloodMoon(dt) {
  const n = day.night;
  if (!blood.on && blood.armed && n > .6 && allowed()) {
    blood.armed = false;
    if (Math.random() < .18 || window.__forceBlood) start();
  }
  if (n < .2) { if (blood.on) finish(true); blood.armed = true; }
  if (blood.on && !allowed()) finish(false);
  // céu e tela avermelhados, entrando e saindo devagar
  const want = blood.on ? 1 : 0; blood.k = (blood.k || 0) + (want - (blood.k || 0)) * Math.min(1, dt * .6);
  if (blood.k > .01) { const t = grade.uniforms.tint.value; t.x += .25 * blood.k; t.y -= .12 * blood.k; t.z -= .14 * blood.k; }
}
function start() {
  blood.on = true; blood.kills0 = battle.kills || 0;
  banner('🩸 LUA DE SANGUE! Inimigos mais fortes — pontos e cristais em dobro até o amanhecer', 4.5);
  sound.roar?.(camera.position); S.shake = Math.max(S.shake, .6);
}
function finish(survived) {
  blood.on = false;
  if (!survived) return;
  const first = !meta.bloodMoon; meta.bloodMoon = true; saveMeta();
  banner(first ? '🌅 Você sobreviveu à Lua de Sangue! Nova cor de corte desbloqueada' : '🌅 Você sobreviveu à Lua de Sangue!', 4);
  sound.perk();
}
