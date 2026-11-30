// Reações entre elementos (como em vários RPGs): o estado do inimigo muda o efeito da magia.
// @imports-begin
import * as THREE from 'three';
import { weather } from '../core/weather.js';
import { popNumber } from '../ui/hud.js';
import { V, distXZ } from '../core/util.js';
import { ELEC, glow, smoke, sparks } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
import { damageEnemy, enemies } from '../enemies/enemies.js';
import { sound } from '../core/audio.js';
import { S, mods, player } from '../state.js';
import { stat } from '../meta/stats.js';
import { boltMat, strike, tube, zigzag } from './spells.js';
import { scene } from '../core/engine.js';
import { bolts } from '../fx/destruction.js';
import { flagAt } from '../world/terrain.js';
import { F_WATER } from '../world/mapdata.js';
import { shockRing } from '../fx/spellfx.js';
import { damagePlayer } from '../player.js';
// @imports-end
//   gelo + fogo   → VAPOR: descongela com dano e a nuvem cega quem está perto
//   água + raio   → ELETROCUTADO: dano extra e o choque pula para todos os molhados perto
//   água + gelo   → congela mais fundo (dura quase o dobro)
//   água + fogo   → apaga o fogo (só vapor)
// E o clima entra na conta: na chuva todo mundo fica molhado, o raio fica mais forte e o fogo mais fraco.
export function elemMul(el) {
  const r = weather.k.rain;
  if (el === 'bolt') return 1 + r * .5;
  if (el === 'fire') return 1 - r * .4;
  return 1;
}
const say = (e, txt, col) => popNumber(e.pos.clone().add(V(0, e.height + 1, 0)), txt, col);
export function steam(p, r) {
  smoke(p.clone().add(V(0, 1.5, 0)), 30, r * .5, 3, 5, .12);
  for (let i = 0; i < 20; i++) glow.add(p.x + rv(r * .5), p.y + rand(0, 2), p.z + rv(r * .5), rv(2), rand(2, 5), rv(2), rand(1, 2), .9, 2.4, [1.6, 1.6, 1.7], [.6, .6, .65], .35, .6, -1);
  for (const e of enemies) if (e.alive && distXZ(e.pos, p) < r) e.blind = 3; // não enxergam por 3 s
  sound.freeze?.(p);
}
export function react(e, el, at = e.pos) {
  if (!e.alive) return;
  if (el === 'fire') {
    if (e.frozen > 0) { e.frozen = 0; if (e.shell) e.shell.visible = false; say(e, 'VAPOR!', '#e2e8f0'); steam(e.pos, 9); damageEnemy(e, 4 * mods.dmg, at, 0, true); stat('reactions', 1); }
    else if (e.wet > 0) { e.wet = 0; steam(e.pos, 3); }
  } else if (el === 'bolt') {
    if (e.wet > 0) {
      say(e, 'ELETROCUTADO!', '#93c5fd'); stat('reactions', 1);
      damageEnemy(e, 4 * mods.dmg, at, 0, true); e.stun = Math.max(e.stun, 1.2);
      for (const o of enemies) {
        if (o === e || !o.alive || !(o.wet > 0) || distXZ(o.pos, e.pos) > 14 || o.shockT > 0) continue;
        o.shockT = .6; o.stun = Math.max(o.stun, 1.2); damageEnemy(o, 4 * mods.dmg, e.pos, 0, true);
        const a = e.pos.clone().add(V(0, e.height * .6, 0)), b = o.pos.clone().add(V(0, o.height * .6, 0));
        const mesh = new THREE.Mesh(tube(zigzag(a, b, 7, 1.2), .1), boltMat); scene.add(mesh); bolts.push({ mesh, life: .15 });
        sparks(b, 10, ELEC, 6);
      }
    }
  } else if (el === 'water') {
    e.wet = 8; if (e.burnT > 0) { e.burnT = 0; steam(e.pos, 3); }
  }
}
// por quadro: molhado pela chuva ou pelo lago, gotas caindo, choque some
export function updateElements(dt) {
  const rain = weather.k.rain > .45;
  for (const e of enemies) {
    if (!e.alive) continue;
    if (rain || flagAt(e.pos.x, e.pos.z) & F_WATER) e.wet = Math.max(e.wet || 0, 1.5);
    if (e.wet > 0) { e.wet -= dt; if (Math.random() < .15) glow.add(e.pos.x + rv(e.radius), e.pos.y + rand(0, e.height), e.pos.z + rv(e.radius), 0, -3, 0, .5, .12, .05, [.8, 1.4, 2.4], [.3, .5, 1], .7, 0, 6); }
    if (e.shockT > 0) e.shockT -= dt;
    if (e.blind > 0) e.blind -= dt;
  }
}

// raio da tempestade (clima): aviso no chão por 1 s e depois cai — acerta inimigos e você
export function stormBolt(p) {
  shockRing(p, [3, 3.5, 6], 6, 1, 1, .3);
  setTimeout(() => {
    if (!S.playing) return;
    strike(p.clone());
    if (Math.hypot(player.x - p.x, player.z - p.z) < 5) damagePlayer(14, { pos: p });
  }, 1000);
}
