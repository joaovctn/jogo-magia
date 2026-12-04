// Montaria: depois de derrotar o dragão, você pode chamá-lo e voar (botão 🐉 ou tecla F).
// @imports-begin
import { stat, stats2 } from '../meta/stats.js';
import { hasAch } from '../meta/achievements.js';
import { S, player } from '../state.js';
import { banner } from '../ui/hud.js';
import { dragonModel } from '../enemies/enemies.js';
import { scene } from '../core/engine.js';
import { dust, glow } from '../fx/particles.js';
import { V } from '../core/util.js';
import { groundY } from './buildings.js';
import { sound } from '../core/audio.js';
import { flatForward } from '../magic/spells.js';
import { keys } from '../player.js';
import { clamp, rv } from '../core/math.js';
import { EDGE } from './mapdata.js';
// @imports-end
// Olhar para baixo desce, olhar para cima sobe; andar para frente acelera.
// O jogador continua lançando magias lá de cima.
export const mount = { on: false, alt: 0, speed: 0, model: null, landing: false, flap: 0 };
export const mountUnlocked = () => (stats2.dragons || 0) >= 1 || hasAch('d1');
export function toggleMount() {
  if (!S.playing) return;
  if (!mountUnlocked()) { banner('Derrote o dragão para poder montá-lo 🐉', 2.5); return; }
  if (mount.on) { mount.landing = true; banner('Pousando...', 1.5); return; }
  if (!mount.model) { mount.model = dragonModel(m => m.clone()); mount.model.g.scale.setScalar(.85); scene.add(mount.model.g); }
  mount.model.g.visible = true; mount.on = true; mount.landing = false; mount.alt = 0; mount.speed = 6;
  dust(V(player.x, groundY(player.x, player.z), player.z), 30, 5, 6); sound.roar(); banner('🐉 Voe! Olhe para cima para subir e para baixo para descer', 3); stat('flights', 1);
}
export function dismount() { if (!mount.on) return; mount.on = false; mount.alt = 0; player.fly = 0; if (mount.model) mount.model.g.visible = false; }
export function updateMount(dt, now) {
  if (!mount.on) return;
  if (!S.playing) { dismount(); return; }
  const f = flatForward(), boost = keys.ShiftLeft || keys.ShiftRight;
  const want = mount.landing ? 4 : boost ? 48 : 30;
  mount.speed += (want - mount.speed) * Math.min(1, dt * 1.2);
  const gy = groundY(player.x, player.z);
  if (mount.landing) { mount.alt = Math.max(0, mount.alt - 14 * dt); if (mount.alt <= 0) { dismount(); dust(V(player.x, gy, player.z), 30, 5, 6); return; } }
  // pitch > 0 = olhando para cima (mesmo sinal da câmera): sobe. Antes o sinal estava invertido.
  else mount.alt = clamp(mount.alt + (player.pitch * 38 + (mount.alt < 12 ? 6 : 0)) * dt, 3, 140);
  player.x = clamp(player.x + f.x * mount.speed * dt, -EDGE, EDGE); player.z = clamp(player.z + f.z * mount.speed * dt, -EDGE, EDGE);
  player.fly = mount.alt;
  // o dragão fica embaixo da câmera, inclinando nas curvas
  const g = mount.model.g, ud = g.userData;
  const dyaw = (player.yaw - (mount.lastYaw ?? player.yaw)) / Math.max(dt, .001); mount.lastYaw = player.yaw;
  g.position.set(player.x - f.x * 4.2, gy + mount.alt - 2.6, player.z - f.z * 4.2); // você senta na base do pescoço
  g.rotation.set(-player.pitch * .5, Math.atan2(f.x, f.z), clamp(-dyaw * .25, -.6, .6), 'YXZ');
  mount.flap += dt * (mount.speed > 35 ? 7 : 4.5);
  ud.wings?.forEach((w, i) => { w.rotation.z = Math.sin(mount.flap) * .7 * (i ? 1 : -1); });
  ud.tail?.forEach((s, i) => { s.position.x = Math.sin(now / 300 - i * .5) * .15 * i; });
  if (Math.random() < .3) glow.add(g.position.x + rv(3), g.position.y, g.position.z + rv(3), 0, -2, 0, .6, .3, .05, [4, 1.5, .4], [1, .2, 0], .8, 0, 0);
}
