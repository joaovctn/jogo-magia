// Golem aliado: voz "golem" ou tecla G. Sobe da terra, luta 25 s do seu lado e desmorona.
// @imports-begin
import { flatForward } from './spells.js';
import { V, distXZ } from '../core/util.js';
import { S, mods, player } from '../state.js';
import { groundY } from '../world/buildings.js';
import { scene } from '../core/engine.js';
import { dust, glow } from '../fx/particles.js';
import { sound } from '../core/audio.js';
import { runeBurst } from '../fx/impact.js';
import { damageEnemy, enemies } from '../enemies/enemies.js';
import { shockRing } from '../fx/spellfx.js';
import { rand, rv } from '../core/math.js';
// @imports-end
import { model } from '../enemies/enemies.js'; // fora do bloco: o gerador de imports não pega este nome
// Reaproveita o modelo do golem inimigo (model('golem') em enemies.js), com runas azuis brilhando
// para ficar claro que é seu. A inteligência é simples de propósito (barata por quadro):
//   • alvo = inimigo vivo mais perto de VOCÊ (até 35 m), para ele te proteger e não sair longe;
//   • anda até o alvo; ao alcançar, ergue os braços e soca o chão (dano em área + poeira);
//   • sem alvo, segue você a uns 4 m, atrás e à direita.
// Ele continua andando com o tempo parado (é aliado); os socos ficam guardados como os seus.

export const golem = { e: null };
const LIFE = 25, SPEED = 4.2, REACH = 3.6;

export function summonGolem() {
  if (golem.e) dismiss(); // só um por vez: chamar de novo troca por um novo
  const m = model('golem'), f = flatForward();
  const pos = V(player.x + f.x * 6, 0, player.z + f.z * 6); pos.y = groundY(pos.x, pos.z);
  for (const mat of m.mats) if (mat.emissive) mat.emissive.setRGB(.05, .25, .6); // runas azuis: aliado
  m.g.position.copy(pos); m.g.position.y -= 4.6; scene.add(m.g);
  golem.e = { ...m, pos, life: LIFE, rise: 1, cd: .5, swing: 0, walk: 0, target: null };
  dust(pos, 30, 4, 5); S.shake = Math.max(S.shake, .8); sound.crumble?.(pos);
  runeBurst(pos.clone().setY(pos.y + .15), { size: 9, ground: true, color: [.6, 1.2, 2.2] });
  return true;
}
function dismiss() {
  const e = golem.e; if (!e) return;
  dust(e.pos.clone().setY(e.pos.y + 1.5), 40, 3, 5); sound.crumble?.(e.pos);
  scene.remove(e.g); e.mats.forEach(m => m.dispose?.()); golem.e = null;
}
function pickTarget() {
  let best = null, bd = 35;
  for (const x of enemies) if (x.alive && !x.cloak && !(x.rise > 0) && !x.flying) { const d = distXZ(x.pos, player); if (d < bd) { bd = d; best = x; } }
  return best;
}
export function updateGolem(dt) {
  const e = golem.e; if (!e) return;
  if (!S.playing) { dismiss(); return; }
  e.life -= dt;
  if (e.life <= 0) { dismiss(); return; }
  const gy = groundY(e.pos.x, e.pos.z);
  if (e.rise > 0) { // saindo da terra
    e.rise = Math.max(0, e.rise - dt * .8); e.g.position.set(e.pos.x, gy - e.rise * 4.6, e.pos.z);
    if (Math.random() < .5) dust(e.pos, 1, 1.5, 2);
    return;
  }
  if (!e.target?.alive || Math.random() < dt) e.target = pickTarget(); // reavalia ~1x por segundo
  e.cd -= dt;
  let goal, d = 0;
  if (e.target) { goal = e.target.pos; d = distXZ(goal, e.pos); }
  else { const f = flatForward(); goal = V(player.x - f.x * 4 + f.z * 2.5, 0, player.z - f.z * 4 - f.x * 2.5); d = distXZ(goal, e.pos); }
  const reach = REACH + (e.target?.radius || 0);
  const moving = e.swing <= 0 && (e.target ? d > reach * .8 : d > 2);
  if (moving) {
    const k = Math.min(1, SPEED * dt / (d || 1)); e.pos.x += (goal.x - e.pos.x) * k; e.pos.z += (goal.z - e.pos.z) * k;
    e.walk += dt * 5;
  }
  if (d > .1) e.g.rotation.y = Math.atan2(goal.x - e.pos.x, goal.z - e.pos.z);
  // soco: ergue os braços (0,45 s) e bate no chão
  if (e.target && d < reach && e.cd <= 0 && e.swing <= 0) e.swing = .7;
  if (e.swing > 0) {
    const before = e.swing; e.swing -= dt;
    const t = 1 - e.swing / .7, lift = t < .65 ? t / .65 : 1 - (t - .65) / .35;
    e.arms.forEach(a => { a.rotation.x = -lift * 2.6; });
    if (before > .25 && e.swing <= .25) { // impacto
      const f = V(Math.sin(e.g.rotation.y), 0, Math.cos(e.g.rotation.y)), p = e.pos.clone().addScaledVector(f, 2.6); p.y = groundY(p.x, p.z);
      for (const x of enemies) if (x.alive && distXZ(x.pos, p) < 3.4 + x.radius) damageEnemy(x, 4 * mods.dmg, p, x.huge ? 0 : 9, true);
      dust(p, 14, 3, 3); shockRing(p, [1.2, 2, 3.5], 1, 8, .4, .3); S.shake = Math.max(S.shake, .35);
      sound.crumble?.(p); e.cd = 1.4;
    }
  } else {
    const s = moving ? Math.sin(e.walk) : 0;
    e.legs.forEach((l, i) => { l.rotation.x = s * .5 * (i ? 1 : -1); });
    e.arms.forEach((a, i) => { a.rotation.x = -s * .35 * (i ? 1 : -1); });
  }
  e.pos.y = gy; e.g.position.copy(e.pos);
  if (Math.random() < .3) glow.add(e.pos.x + rv(1), e.pos.y + rand(1, 4), e.pos.z + rv(1), 0, 1, 0, .4, .4, .05, [.6, 1.2, 2.2], [.1, .3, .6], 1, 0, 0);
  if (e.life < 3 && Math.random() < .4) dust(e.pos.clone().setY(e.pos.y + rand(0, 4)), 1, 1, 1); // rachando antes de cair
}
