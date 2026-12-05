// Montaria: depois de derrotar o dragão, você pode chamá-lo e voar (botão 🐉 ou tecla F).
// @imports-begin
import * as THREE from 'three';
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

// ===== Lobo espectral: montaria de chão (tecla K, voz "lobo") =====
// Corre 2,6x mais rápido que a pé e pula; você continua lançando magias. Um corpo azul translúcido
// feito de formas simples (estilizado, combina com o visual Aventura). Fica embaixo da câmera.
export const wolf = { on: false, g: null, legs: [], ph: 0 };
function buildWolf() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: new THREE.Color(.1, .35, .6), transparent: true, opacity: .82, roughness: .4 });
  const part = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
  const sph = new THREE.SphereGeometry(1, 14, 10);
  part(sph, 0, 1.15, 0, .55, .5, 1.25); part(sph, 0, 1.5, 1.25, .38, .36, .48); part(sph, 0, 1.38, 1.7, .18, .16, .3); // corpo, cabeça, focinho
  for (const s of [-1, 1]) part(new THREE.ConeGeometry(.12, .35, 6), s * .2, 1.9, 1.15);
  const tail = part(sph, 0, 1.35, -1.3, .14, .14, .55); tail.rotation.x = -.6;
  const legs = [[-.3, .8], [.3, .8], [-.3, -.75], [.3, -.75]].map(([x, z]) => { const p = new THREE.Group(); p.position.set(x, 1, z); g.add(p); const l = new THREE.Mesh(new THREE.CylinderGeometry(.09, .07, 1, 6), m); l.position.y = -.5; p.add(l); return p; });
  return { g, legs };
}
export function toggleWolf() {
  if (!S.playing) return;
  if (mount.on) { banner('Desça do dragão primeiro', 1.5); return; }
  if (wolf.on) { wolf.on = false; wolf.g.visible = false; player.ride = 0; banner('🐺 Você desceu do lobo', 1.2); return; }
  if (!wolf.g) { const w = buildWolf(); wolf.g = w.g; wolf.legs = w.legs; scene.add(wolf.g); }
  wolf.on = true; wolf.g.visible = true; player.ride = .9;
  dust(V(player.x, groundY(player.x, player.z), player.z), 20, 3, 4); banner('🐺 Lobo espectral! Corra (K para descer)', 2.5); stat('wolf', 1);
}
export const wolfSpeed = () => wolf.on ? 2.6 : 1;
export function updateWolf(dt) {
  if (!wolf.on) return;
  if (!S.playing || mount.on) { wolf.on = false; wolf.g.visible = false; player.ride = 0; return; }
  const f = flatForward(), spd = Math.hypot(player.vx || 0, player.vz || 0), gy = groundY(player.x, player.z);
  wolf.ph += dt * (2 + spd * .35);
  wolf.g.position.set(player.x - f.x * .2, gy + (player.jump || 0) + Math.abs(Math.sin(wolf.ph)) * .08 * (spd > 2 ? 1 : 0), player.z - f.z * .2);
  wolf.g.rotation.y = Math.atan2(f.x, f.z);
  wolf.legs.forEach((l, i) => { l.rotation.x = spd > 1 ? Math.sin(wolf.ph + (i % 2 ? Math.PI : 0) + (i > 1 ? .8 : 0)) * .7 : 0; });
  if (spd > 8 && Math.random() < .4) glow.add(wolf.g.position.x + rv(.6), gy + .3, wolf.g.position.z + rv(.6), 0, .8, 0, .5, .3, .05, [.6, 1.6, 2.6], [.1, .3, .6], 1, 0, 0);
}
