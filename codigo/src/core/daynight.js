// Ciclo de dia e noite: posição do sol, cor do céu e da névoa, estrelas e luzes acesas à noite.
// @imports-begin
import { fogSun } from './engine.js';
import { settings } from './settings.js';
// @imports-end
import * as THREE from 'three';
import { Q } from '../config.js';
import { S, player } from '../state.js';
import { clamp, lerp, smooth } from './math.js';
import { scene, sky, sun, sunDir, ambient, renderer, grade, updateEnvironment } from './engine.js';
import { M } from './materials.js';

const DAY_SECONDS = 480; // um dia inteiro em 8 minutos
export const day = { t: .3, night: 0, k: 1 };
let envTimer = 0, lastK = -1;
const fogDay = new THREE.Color('#a9bfd6'), fogDusk = new THREE.Color('#d6a07c'), fogNight = new THREE.Color('#0d1524');
const fogAdv = new THREE.Color(), fogAdvDay = new THREE.Color('#a8cdf0');
const sunWarm = new THREE.Color('#ffb070'), sunWhite = new THREE.Color('#fff1dc'), moon = new THREE.Color('#8fa8ff');

// estrelas: pontos fixos numa esfera enorme, que aparecem quando escurece
const starGeo = new THREE.BufferGeometry(), sp = [];
for (let i = 0; i < 1600; i++) {
  const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
  if (u < .05) continue;
  sp.push(Math.cos(a) * r * 2600, u * 2600, Math.sin(a) * r * 2600);
}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
const starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat);
stars.frustumCulled = false;
scene.add(stars);

export function updateDayNight(dt) {
  if (day.force != null) day.t = day.force; // abertura cinematográfica fixa a hora (ui/intro.js)
  else if (S.dayCycle) day.t = (day.t + dt / DAY_SECONDS) % 1; else day.t = .36;
  const elev = Math.sin((day.t - .25) * Math.PI * 2);           // -1 meia-noite, 1 meio-dia
  const angle = elev * THREE.MathUtils.degToRad(64);
  const az = day.t * Math.PI * 2 + 1.2;
  sunDir.set(Math.cos(az) * Math.cos(angle), Math.sin(angle), Math.sin(az) * Math.cos(angle)).normalize();
  sky.material.uniforms.sunPosition.value.copy(sunDir);
  const k = smooth(-.12, .18, elev);                            // 0 noite, 1 dia
  const dusk = Math.max(0, 1 - Math.abs(elev) / .3) * k;        // amanhecer e entardecer
  day.k = k; day.night = 1 - k;
  // de noite a luz principal vira a lua, do lado oposto
  const light = elev > -.05 ? sunDir : sunDir.clone().negate();
  sun.userData.dir = light;
  sun.color.copy(sunWhite).lerp(sunWarm, dusk);
  if (elev <= -.05) sun.color.copy(moon);
  sun.intensity = elev > -.05 ? 3.2 * smooth(-.05, .25, elev) : .5 * smooth(.05, .3, -elev);
  ambient.intensity = lerp(0, .45, day.night);
  const fog = scene.fog;
  fog.color.copy(fogNight).lerp(fogDay, k).lerp(fogDusk, dusk * .7);
  fog.density = lerp(.0019, .0011, k);
  if (settings.visual === 'aventura') { // perspectiva atmosférica: o longe fica azul-claro (sensação de mundo enorme)
    fog.color.lerp(fogAdv.copy(fogNight).lerp(fogAdvDay, k), .7 * k); fog.density *= 1.35;
    sun.intensity *= 1.08; sun.color.lerp(sunWarm, .12 * k);
  }
  grade.uniforms.style.value = settings.visual === 'aventura' ? 1 : 0;
  // brilho da neblina contra o sol: dourado forte no entardecer, suave ao meio-dia, nada de noite
  { const a = (elev > -.05 ? 1 : 0) * (.35 + dusk * 1.1) * k; fogSun.dir.x = sunDir.x; fogSun.dir.y = sunDir.y; fogSun.dir.z = sunDir.z; fogSun.col.x = 1.0 * a; fogSun.col.y = .72 * a; fogSun.col.z = .42 * a; }
  renderer.toneMappingExposure = lerp(.95, .62, k);
  starMat.opacity = clamp(1 - k * 1.6, 0, 1);
  stars.position.set(player.x, 0, player.z);
  M.lantern.emissiveIntensity = lerp(.6, 3.5, day.night);
  M.lit.emissiveIntensity = lerp(.4, 2.2, day.night);
  grade.uniforms.tint.value.set(lerp(.9, 1.02, k) + dusk * .05, lerp(.96, 1, k), lerp(1.12, .97, k) - dusk * .04);
  // o ambiente (reflexos e luz indireta) é caro de refazer: só de tempos em tempos
  envTimer -= dt;
  if (envTimer <= 0 || Math.abs(k - lastK) > .2) { envTimer = Q.envEvery; lastK = k; updateEnvironment(); }
}
