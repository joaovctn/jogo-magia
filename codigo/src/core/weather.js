// Clima: alterna entre céu limpo, nublado, chuva e neblina. Muda devagar, como na vida real.
// @imports-begin
import { heightAt } from '../world/terrain.js';
// @imports-end
// Ele mexe nos mesmos parâmetros do dia/noite (névoa, sol, céu), então roda logo depois dele.
import * as THREE from 'three';
import { Q } from '../config.js';
import { S, player } from '../state.js';
import { rand } from './math.js';
import { scene, sky, sun, renderer, grade, camera } from './engine.js';
import { sound, rainLevel } from './audio.js';
import { terrainMat } from '../world/terrain.js';
import { clouds } from '../world/life.js';
import { stormBolt } from '../magic/elements.js';

const KINDS = { clear: { rain: 0, fog: 0, cloud: 0 }, cloudy: { rain: 0, fog: .25, cloud: .7 }, rain: { rain: 1, fog: .55, cloud: 1 }, fog: { rain: 0, fog: 1, cloud: .45 } , snow: { rain: 0, fog: .45, cloud: .85, snow: 1 }, storm: { rain: 1, fog: .4, cloud: 1, storm: 1 } };
export const weather = { kind: 'clear', k: { rain: 0, fog: 0, cloud: 0, snow: 0, storm: 0 }, t: rand(80, 160), thunder: 10, wind: { x: 0, z: 0 }, boltT: 6 };
export function setWeather(kind) { weather.kind = kind; weather.t = rand(90, 200); }

// chuva: traços curtos que caem numa caixa ao redor da câmera
const N = [400, 900, 1600][Q.cells > 60 ? 2 : Q.cells > 40 ? 1 : 0], R = 40, H = 30;
const drops = new Float32Array(N * 6);
for (let i = 0; i < N; i++) { const x = rand(-R, R), y = rand(0, H), z = rand(-R, R); drops.set([x, y, z, x - .1, y - .9, z], i * 6); }
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(drops, 3).setUsage(THREE.DynamicDrawUsage));
const rainMat = new THREE.LineBasicMaterial({ color: '#b8c4d6', transparent: true, opacity: 0, depthWrite: false, fog: false });
const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
// flocos de neve: pontos brancos numa caixa em volta da câmera (como a chuva)
const SN = [300, 700, 1200][Q.cells > 60 ? 2 : Q.cells > 40 ? 1 : 0];
const snowGeo = new THREE.BufferGeometry(); { const a = new Float32Array(SN * 3); for (let i = 0; i < SN; i++) a.set([rand(-R, R), rand(0, H), rand(-R, R)], i * 3); snowGeo.setAttribute('position', new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage)); }
const snowMat = new THREE.PointsMaterial({ color: '#ffffff', size: .16, transparent: true, opacity: 0, depthWrite: false, fog: false });
const snow = new THREE.Points(snowGeo, snowMat); snow.frustumCulled = false; snow.visible = false; scene.add(snow);
export const snowU = { value: 0 }; // quanto de neve cobre o chão (lido pelo shader do terreno)
const cloudWhite = new THREE.Color('#ffffff'), cloudGray = new THREE.Color('#5d6470');

export function updateWeather(dt) {
  if ((weather.t -= dt) <= 0) { // sorteia o próximo clima (céu limpo é o mais comum)
    const r = Math.random();
    setWeather(r < .42 ? 'clear' : r < .64 ? 'cloudy' : r < .82 ? 'rain' : r < .92 ? 'fog' : 'storm');
  }
  const k = weather.k, want = KINDS[weather.kind], a = Math.min(1, dt * .08);
  for (const key in k) k[key] += ((want[key] || 0) - k[key]) * a;
  // aplica por cima do que o dia/noite calculou neste quadro
  scene.fog.density *= 1 + k.fog * 1.8 + k.rain * .6;
  sun.intensity *= 1 - k.cloud * .65;
  // céu de desenho animado: mais azul (rayleigh alto) e mais limpo (turbidez baixa) no tempo bom
  sky.material.uniforms.turbidity.value = 2.2 + k.cloud * 9;
  sky.material.uniforms.rayleigh.value = 2.1 - k.cloud * 1.4;
  renderer.toneMappingExposure *= 1 - k.cloud * .1;
  grade.uniforms.saturation.value = 1.2 - k.cloud * .3; // cores mais vivas (visual pintado), apagadas com nuvens
  terrainMat.roughness = .96 - k.rain * .45; // chão molhado brilha
  for (const c of clouds) { c.material.color.copy(cloudWhite).lerp(cloudGray, k.cloud); c.material.opacity = Math.min(1, c.userData.op + k.cloud * .4); }
  rainLevel(k.rain);
  // vento: gira devagar; mais forte na tempestade e na neve. Empurra flechas e partículas.
  { const t = performance.now() / 20000, f = 2 + k.storm * 9 + k.snow * 3 + k.cloud * 2; weather.wind.x = Math.cos(t) * f; weather.wind.z = Math.sin(t * 1.3) * f; }
  // neve: flocos que caem devagar e balançam; o chão vai ficando branco (terrainSnow)
  snow.visible = k.snow > .03; snowU.value = Math.max(snowU.value * .999, k.snow * .85);
  if (snow.visible) {
    snowMat.opacity = k.snow; snow.position.set(player.x, camera.position.y - H * .4, player.z);
    const sp = snowGeo.attributes.position.array, tt = performance.now() / 1000;
    for (let i = 0; i < SN; i++) { const o = i * 3; sp[o + 1] -= (2.2 + (i % 5) * .3) * dt; sp[o] += (Math.sin(tt + i) * .6 + weather.wind.x * .15) * dt; sp[o + 2] += (Math.cos(tt * .8 + i) * .6 + weather.wind.z * .15) * dt;
      if (sp[o + 1] < 0) { sp[o] = rand(-R, R); sp[o + 1] = H; sp[o + 2] = rand(-R, R); } }
    snowGeo.attributes.position.needsUpdate = true;
  }
  // tempestade: raios caem no campo perto de você, com aviso no chão 1 s antes. Machucam todo mundo.
  if (k.storm > .7 && S.playing && !S.dungeon && (weather.boltT -= dt) <= 0) {
    weather.boltT = rand(4, 8);
    const p = new THREE.Vector3(player.x + rand(-35, 35), 0, player.z + rand(-35, 35)); p.y = heightAt(p.x, p.z);
    stormBolt(p);
  }
  rain.visible = k.rain > .03;
  if (rain.visible) {
    rainMat.opacity = k.rain * .7;
    rain.position.set(player.x, camera.position.y - H * .4, player.z);
    const fall = (28 + rand(0, 4)) * dt;
    for (let i = 0; i < N; i++) {
      const o = i * 6; drops[o + 1] -= fall; drops[o + 4] -= fall; drops[o] -= fall * .1; drops[o + 3] -= fall * .1;
      if (drops[o + 4] < 0) { const x = rand(-R, R), z = rand(-R, R); drops.set([x, H, z, x - .1, H - .9, z], o); }
    }
    rainGeo.attributes.position.needsUpdate = true;
    if (k.rain > .7 && (weather.thunder -= dt) <= 0) { // relâmpago ao longe
      weather.thunder = rand(8, 20); S.screenFlash = Math.max(S.screenFlash, .35);
      setTimeout(() => sound.thunder(camera.position.clone().add(new THREE.Vector3(rand(-300, 300), 0, rand(-300, 300)))), rand(400, 1500));
    }
  }
}
