// Clima: alterna entre céu limpo, nublado, chuva e neblina. Muda devagar, como na vida real.
// Ele mexe nos mesmos parâmetros do dia/noite (névoa, sol, céu), então roda logo depois dele.
import * as THREE from 'three';
import { Q } from '../config.js';
import { S, player } from '../state.js';
import { rand } from './math.js';
import { scene, sky, sun, renderer, grade, camera } from './engine.js';
import { sound, rainLevel } from './audio.js';
import { terrainMat } from '../world/terrain.js';
import { clouds } from '../world/life.js';

const KINDS = { clear: { rain: 0, fog: 0, cloud: 0 }, cloudy: { rain: 0, fog: .25, cloud: .7 }, rain: { rain: 1, fog: .55, cloud: 1 }, fog: { rain: 0, fog: 1, cloud: .45 } };
export const weather = { kind: 'clear', k: { rain: 0, fog: 0, cloud: 0 }, t: rand(80, 160), thunder: 10 };
export function setWeather(kind) { weather.kind = kind; weather.t = rand(90, 200); }

// chuva: traços curtos que caem numa caixa ao redor da câmera
const N = [400, 900, 1600][Q.cells > 60 ? 2 : Q.cells > 40 ? 1 : 0], R = 40, H = 30;
const drops = new Float32Array(N * 6);
for (let i = 0; i < N; i++) { const x = rand(-R, R), y = rand(0, H), z = rand(-R, R); drops.set([x, y, z, x - .1, y - .9, z], i * 6); }
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(drops, 3).setUsage(THREE.DynamicDrawUsage));
const rainMat = new THREE.LineBasicMaterial({ color: '#b8c4d6', transparent: true, opacity: 0, depthWrite: false, fog: false });
const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
const cloudWhite = new THREE.Color('#ffffff'), cloudGray = new THREE.Color('#5d6470');

export function updateWeather(dt) {
  if ((weather.t -= dt) <= 0) { // sorteia o próximo clima (céu limpo é o mais comum)
    const r = Math.random();
    setWeather(r < .45 ? 'clear' : r < .7 ? 'cloudy' : r < .9 ? 'rain' : 'fog');
  }
  const k = weather.k, want = KINDS[weather.kind], a = Math.min(1, dt * .08);
  for (const key in k) k[key] += (want[key] - k[key]) * a;
  // aplica por cima do que o dia/noite calculou neste quadro
  scene.fog.density *= 1 + k.fog * 1.8 + k.rain * .6;
  sun.intensity *= 1 - k.cloud * .65;
  sky.material.uniforms.turbidity.value = 3.5 + k.cloud * 8;
  sky.material.uniforms.rayleigh.value = 1.1 - k.cloud * .6;
  renderer.toneMappingExposure *= 1 - k.cloud * .1;
  grade.uniforms.saturation.value = 1.08 - k.cloud * .25;
  terrainMat.roughness = .96 - k.rain * .45; // chão molhado brilha
  for (const c of clouds) { c.material.color.copy(cloudWhite).lerp(cloudGray, k.cloud); c.material.opacity = Math.min(1, c.userData.op + k.cloud * .4); }
  rainLevel(k.rain);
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
