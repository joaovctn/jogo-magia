// Clima que se vê no mundo (v25): poças e respingos na chuva, neve nos telhados, folhas no vento.
// @imports-begin
import * as THREE from 'three';
import { snowU, weather } from '../core/weather.js';
import { M } from '../core/materials.js';
import { V, distXZ } from '../core/util.js';
import { rand, rv } from '../core/math.js';
import { camera, scene } from '../core/engine.js';
import { S, player } from '../state.js';
import { flagAt, heightAt } from '../world/terrain.js';
import { F_BUILD, F_ROAD, F_WATER } from '../world/mapdata.js';
// @imports-end
//
// NEVE NOS TELHADOS — os materiais de telhado ganham um pedacinho no shader (onBeforeCompile):
//   onde a superfície aponta para cima (normal com y alto), a cor vai para o branco conforme a
//   neve acumulada (snowU, a mesma que já pinta o chão). Custa quase nada: é uma conta por pixel.
// POÇAS — discos escuros e brilhantes no chão perto de você. Aparecem devagar com a chuva e
//   secam devagar depois dela (a variável "wet"). Respingos: anéis que crescem e somem.
// FOLHAS — folhinhas que voam com o vento (weather.wind), mais no vento forte e na tempestade.
// Tudo em InstancedMesh: poças, respingos e folhas são 3 desenhos no total, juntos.

// ---------- neve nos telhados ----------
function snowPatch(mat) {
  if (!mat || mat.userData.snowy) return;
  mat.userData.snowy = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.uSnow = snowU;
    sh.vertexShader = 'varying float vUpN;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  vUpN = normalize(mat3(modelMatrix) * objectNormal).y;');
    sh.fragmentShader = 'uniform float uSnow;\nvarying float vUpN;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .96, 1.), smoothstep(.45, .8, vUpN) * clamp(uSnow * 1.6, 0., .92));');
  };
  mat.customProgramCacheKey = () => 'snowy' + (mat.uuid);
  mat.needsUpdate = true;
}
let patched = false;
function patchRoofs() { patched = true; for (const m of [M.roof, M.thatch, M.slate]) snowPatch(m); }

// ---------- poças e respingos ----------
const PN = 26, RN = 40, LN = 90;
let puddles = null, ripples = null, leaves = null, wet = 0;
const pd = [], rp = [], lf = [];
const _o = new THREE.Object3D();
function build() {
  const pm = new THREE.MeshStandardMaterial({ color: '#1c2633', roughness: .06, metalness: .55, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  puddles = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), pm, PN);
  const rm = new THREE.MeshBasicMaterial({ color: '#cfe3ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  ripples = new THREE.InstancedMesh(new THREE.RingGeometry(.82, 1, 20).rotateX(-Math.PI / 2), rm, RN);
  const lm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(.2, .13), lm, LN);
  const cols = ['#5f8f2e', '#7aa33a', '#c98a2e', '#b5532a', '#d9b443'].map(c => new THREE.Color(c));
  for (let i = 0; i < LN; i++) { leaves.setColorAt(i, cols[i % cols.length]); lf.push({ p: V(), ph: rand(0, 7), spin: rand(2, 6) }); }
  for (const m of [puddles, ripples, leaves]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; scene.add(m); }
  for (let i = 0; i < PN; i++) pd.push({ p: V(), r: 1, s: 1, ok: false });
  for (let i = 0; i < RN; i++) rp.push({ p: V(), t: rand(0, 1), r: 1 });
}
function placePuddle(q) {
  // prefere estrada de terra (onde poça faz sentido e a grama não esconde); sem estrada perto, aceita qualquer chão
  for (let k = 0; k < 24; k++) {
    const a = Math.random() * 7, d = rand(4, 45), x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d, f = flagAt(x, z);
    if (f & (F_WATER | F_BUILD) || (k < 18 && !(f & F_ROAD))) continue;
    q.p.set(x, heightAt(x, z) + .04, z); q.r = rand(.6, 2.2); q.s = rand(.5, 1); q.rot = rand(0, 3); q.ok = true; return;
  }
  q.ok = false;
}
export function updateWeatherVis(dt, now) {
  if (!patched) patchRoofs();
  if (!puddles) build();
  const outside = !S.dungeon && !S.ar;
  const k = weather.k;
  // molhado: sobe com a chuva em ~20 s e seca em ~60 s
  wet = Math.max(0, Math.min(1, wet + (k.rain > .25 ? dt / 20 : -dt / 60)));
  const pOn = outside && wet > .02;
  puddles.visible = pOn; puddles.count = pOn ? PN : 0;
  if (pOn) {
    puddles.material.opacity = .7 * wet;
    for (let i = 0; i < PN; i++) {
      const q = pd[i];
      if (!q.ok || distXZ(q.p, player) > 55) placePuddle(q);
      const grow = Math.min(1, wet * 1.3);
      _o.position.copy(q.p); _o.rotation.set(0, q.rot || 0, 0); _o.scale.set(q.r * grow, 1, q.r * q.s * grow); _o.updateMatrix(); puddles.setMatrixAt(i, _o.matrix);
    }
    puddles.instanceMatrix.needsUpdate = true;
  }
  const rOn = outside && k.rain > .2;
  ripples.visible = rOn; ripples.count = rOn ? RN : 0;
  if (rOn) {
    ripples.material.opacity = .35 * k.rain;
    for (let i = 0; i < RN; i++) {
      const r = rp[i]; r.t += dt * 1.6;
      if (r.t >= 1) { // renasce: metade dentro das poças, metade em qualquer lugar perto
        r.t = 0; const q = pd[(Math.random() * PN) | 0];
        if (Math.random() < .6 && q.ok) r.p.set(q.p.x + rv(q.r * .8), q.p.y + .02, q.p.z + rv(q.r * .8));
        else { const a = Math.random() * 7, d = rand(2, 18); r.p.set(player.x + Math.cos(a) * d, 0, player.z + Math.sin(a) * d); r.p.y = heightAt(r.p.x, r.p.z) + .06; }
        r.r = rand(.15, .35);
      }
      _o.position.copy(r.p); _o.rotation.set(0, 0, 0); _o.scale.setScalar(r.r * (.2 + r.t * 1.4) * (r.t < .9 ? 1 : (1 - r.t) * 10)); _o.updateMatrix(); ripples.setMatrixAt(i, _o.matrix);
    }
    ripples.instanceMatrix.needsUpdate = true;
  }
  // folhas: quantidade cresce com a força do vento
  const wind = Math.hypot(weather.wind.x, weather.wind.z), amt = outside ? Math.min(1, Math.max(0, (wind - 3) / 7) + k.storm * .6) * (1 - k.snow) : 0;
  const n = Math.round(LN * amt);
  leaves.visible = n > 0; leaves.count = n;
  if (n) {
    const c = camera.position, t = now / 1000;
    for (let i = 0; i < n; i++) {
      const L = lf[i];
      if (!L.init || L.p.distanceToSquared(c) > 30 * 30) { L.init = true; L.p.set(c.x + rv(26), c.y + rand(-2, 9), c.z + rv(26)); }
      L.p.x += (weather.wind.x * .9 + Math.sin(t * 2 + L.ph) * .8) * dt;
      L.p.z += (weather.wind.z * .9 + Math.cos(t * 1.7 + L.ph) * .8) * dt;
      L.p.y += (Math.sin(t * 3 + L.ph) * .6 - .5) * dt;
      const g = heightAt(L.p.x, L.p.z) + .1; if (L.p.y < g) L.p.y = c.y + rand(4, 9); // caiu: volta lá para cima
      _o.position.copy(L.p); _o.rotation.set(t * L.spin + L.ph, t * L.spin * .7, Math.sin(t * 4 + L.ph)); _o.scale.setScalar(1); _o.updateMatrix(); leaves.setMatrixAt(i, _o.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
  }
}
export const weatherVis = { get wet() { return wet; }, set wet(v) { wet = v; } };
