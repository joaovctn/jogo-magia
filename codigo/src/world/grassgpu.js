// Grama densa calculada na placa de vídeo (GPU).
// @imports-begin
import * as THREE from 'three';
import { Q, level } from '../config.js';
import { camera, scene, sun } from '../core/engine.js';
import { G, G1, STEP, flags, heights } from './terrain.js';
import { F_BUILD, F_BURN, F_FIELD, F_ROAD, F_WATER, GF, GN, HALF } from './mapdata.js';
import { REGIONS } from './regions.js';
import { player } from '../state.js';
import { windU } from '../core/materials.js';
// @imports-end
// A grama antiga era montada pela CPU: tufos espalhados, recalculados a cada 25 m andados.
// Aqui a CPU não faz nada por quadro: existe UMA malha com milhares de cópias (instâncias) de um
// tufo, e o vertex shader decide sozinho onde cada cópia fica:
//   • instância nº i → uma casa de uma grade em volta da câmera (a grade anda junto, presa a
//     múltiplos do espaçamento, então cada tufo continua sempre no mesmo ponto do mundo);
//   • altura do chão: lida de uma textura com as alturas do terreno (a mesma grade da CPU);
//   • onde não pode ter grama (estrada, água, casa, chão queimado, plantação): lida de uma textura
//     com as marcas do mapa — o tufo vira tamanho zero;
//   • vento: ondas que atravessam o campo (rajadas), mais forte na ponta da folha;
//   • você: as folhas perto do jogador deitam para longe dele;
//   • longe: os tufos encolhem até sumir no raio máximo (sem "borda" visível).
// São dois anéis: perto, tufos de 3 folhas curvas (3 segmentos); longe, folhas simples e mais largas.

// onda na grama (golpes grandes): bigHit chama grassWave; updateGrassWave faz o anel crescer e enfraquecer
export const grassWaveU = new THREE.Vector4(0, 0, 0, 0);
export function grassWave(p, k = 1) { if (k < grassWaveU.w * .7) return; grassWaveU.set(p.x, p.z, 1, Math.min(1.2, k)); }
export function updateGrassWave(dt) { if (grassWaveU.w <= 0) return; grassWaveU.z += 38 * dt; grassWaveU.w = Math.max(0, grassWaveU.w - dt * .9); }
export const gpuGrass = { on: false, rings: [], hTex: null, fTex: null };
const PROFILES = [null, [{ R: 18, S: .5, seg: 3, blades: 3 }, { R: 42, S: 1.25, seg: 1, blades: 3 }], [{ R: 24, S: .4, seg: 3, blades: 3 }, { R: 62, S: 1.05, seg: 1, blades: 3 }]];

// tufo: folhas finas e curvas, cada uma com "seg" segmentos (mais segmentos = curva mais suave)
function clumpGeo(blades, seg) {
  const pos = [], uv = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = b / blades * Math.PI * 2 + .4, ox = Math.cos(a) * .08, oz = Math.sin(a) * .08, w = seg > 1 ? .055 : .09;
    const base = pos.length / 3, dx = Math.cos(a + Math.PI / 2), dz = Math.sin(a + Math.PI / 2);
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, ww = w * (1 - t * .85);
      if (s < seg) { pos.push(ox - dx * ww, t, oz - dz * ww, ox + dx * ww, t, oz + dz * ww); uv.push(b, t, b, t); }
      else { pos.push(ox, 1, oz); uv.push(b, 1); }
    }
    for (let s = 0; s < seg; s++) {
      const i = base + s * 2;
      if (s < seg - 1) idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); else idx.push(i, i + 1, i + 2);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

const VERT = /* glsl */`
  uniform sampler2D hTex, fTex; uniform vec2 center; uniform float S, R, N, time, G, HALF, STEP, GN, GF, inner;
  uniform vec3 me; uniform vec3 reg[3]; uniform vec2 fwd; uniform vec4 wave; // wave: centro xz, raio, força
  varying float vT, vTint, vField, vLight; varying vec3 vRegion;
  #include <common>
  #include <fog_pars_vertex>
  float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float hAt(vec2 w) { // altura do terreno com interpolação bilinear (igual ao heightAt da CPU)
    vec2 g = clamp((w + HALF) / STEP, vec2(0.0), vec2(G - .001)); vec2 i = floor(g), f = g - i;
    float a = texture2D(hTex, (i + .5) / (G + 1.0)).r, b = texture2D(hTex, (i + vec2(1.5, .5)) / (G + 1.0)).r;
    float c = texture2D(hTex, (i + vec2(.5, 1.5)) / (G + 1.0)).r, d = texture2D(hTex, (i + 1.5) / (G + 1.0)).r;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  void main() {
    float id = float(gl_InstanceID), ix = mod(id, N), iz = floor(id / N);
    vec2 cell = floor(center / S) + vec2(ix, iz) - floor(N * .5);
    vec2 w = (cell + vec2(hsh(cell), hsh(cell + 17.3))) * S;          // posição no mundo (com sorteio estável)
    float d = distance(w, cameraPosition.xz);
    float fl = texture2D(fTex, (floor((w + HALF) / GF) + .5) / GN).r * 255.0;
    float blocked = mod(floor(fl / ${F_ROAD}.0), 2.0) + mod(floor(fl / ${F_WATER}.0), 2.0) + mod(floor(fl / ${F_BUILD}.0), 2.0) + mod(floor(fl / ${F_BURN}.0), 2.0);
    vField = mod(floor(fl / ${F_FIELD}.0), 2.0);
    float fade = 1.0 - smoothstep(R * .72, R, d);
    // tufos bem atrás da câmera viram tamanho zero: a placa não gasta pintando o que você não vê
    // (com folga de 4 m e ângulo de 120°, para nada "nascer" na borda da tela ao girar)
    vec2 toW = w - cameraPosition.xz; float behind = (d > 4.0 && dot(toW, fwd) < -.5 * d) ? 1.0 : 0.0;
    float scl = (blocked > .5 || vField > .5 || d < inner || d > R || behind > .5) ? 0.0 : fade * (.75 + hsh(cell + 3.1) * .7);
    float rot = hsh(cell + 9.7) * 6.2832, cr = cos(rot), sr = sin(rot);
    vec3 p = position; p.xz = mat2(cr, -sr, sr, cr) * p.xz;
    float hgt = (.26 + hsh(cell + 5.5) * .32) * scl; // 26 a 58 cm: na altura do joelho
    p.xz *= scl * 1.4; p.y *= hgt;
    // vento: rajadas que atravessam o campo + tremido fino; dobra mais na ponta (t²)
    float t = uv.y; vT = t;
    float gust = sin(dot(w, vec2(.07, .045)) - time * 1.6) * .5 + .5;
    float sway = (gust * .9 + .25) * (sin(time * 2.3 + w.x * .9 + w.y * .6) * .25 + .75);
    vec2 bend = vec2(.85, .5) * sway * .55 * t * t * hgt;
    // o jogador empurra as folhas para longe
    vec2 away = w - me.xz; float dm = length(away);
    bend += (dm < 2.2 && dm > .01) ? normalize(away) * (1.0 - dm / 2.2) * .9 * t * hgt : vec2(0.0);
    // onda de impacto: um anel que se espalha a partir do golpe e deita a grama para fora
    if (wave.w > .01) { vec2 aw = w - wave.xy; float dw = length(aw), ringW = exp(-pow((dw - wave.z) / 2.5, 2.0)); if (dw > .01) bend += normalize(aw) * ringW * wave.w * 1.6 * t * hgt; }
    p.xz += bend; p.y -= dot(bend, bend) * .35; // folha dobrada fica mais baixa
    vec3 wp = vec3(w.x + p.x, hAt(w) + p.y - .04, w.y + p.z);
    vTint = hsh(cell + 1.7);
    // tinta das regiões (neve: esbranquiçada; pântano: oliva escuro)
    vRegion = vec3(0.0);
    for (int k = 0; k < 3; k++) { float rd = distance(w, reg[k].xy); vRegion[k] = 1.0 - smoothstep(reg[k].z * .65, reg[k].z, rd); }
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */`
  uniform vec3 sunCol, skyCol; uniform float sunK;
  varying float vT, vTint, vField; varying vec3 vRegion;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec3 base = mix(vec3(.035, .12, .025), vec3(.05, .15, .03), vTint);
    vec3 tip = mix(vec3(.26, .55, .08), vec3(.40, .62, .10), vTint);   // pontas mais claras e amareladas: visual pintado
    vec3 c = mix(base, tip, pow(vT, 1.3));
    c = mix(c, vec3(.78, .84, .88), vRegion.x * .8);                    // neve
    c = mix(c, vec3(.20, .24, .10), vRegion.y * .7);                    // pântano
    c = mix(c, c * vec3(.85, 1.0, .8), vRegion.z * .6);                 // floresta antiga: verde mais fundo
    vec3 light = skyCol * .5 + sunCol * sunK * (.3 + .55 * vT);       // a ponta pega mais sol que a base
    gl_FragColor = vec4(c * light, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export function initGrassGPU() {
  const prof = PROFILES[level];
  if (!prof || !heights || !flags || window.__noGpuGrass) return false;
  // texturas com as grades da CPU (alturas em float; marcas em 1 byte)
  gpuGrass.hTex = new THREE.DataTexture(heights, G1, G1, THREE.RedFormat, THREE.FloatType); gpuGrass.hTex.needsUpdate = true;
  gpuGrass.fTex = new THREE.DataTexture(flags, GN, GN, THREE.RedFormat, THREE.UnsignedByteType); gpuGrass.fTex.needsUpdate = true;
  const reg = REGIONS.map(r => new THREE.Vector3(r.x, r.z, r.r));
  let inner = 0;
  for (const ring of prof) {
    // grade quadrada centrada na câmera cobrindo o raio inteiro (2R + folga). Antes ela cobria 1,6R e
    // andava para a frente da câmera: atrás e dos lados acabava antes do raio, e ao girar a grama "piscava"
    const N = Math.ceil(ring.R * 2 / ring.S) + 2;
    const geo = clumpGeo(ring.blades, ring.seg); geo.instanceCount = N * N;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        hTex: { value: gpuGrass.hTex }, fTex: { value: gpuGrass.fTex }, center: { value: new THREE.Vector2() }, S: { value: ring.S }, R: { value: ring.R }, N: { value: N },
        G: { value: G }, HALF: { value: HALF }, STEP: { value: STEP }, GN: { value: GN }, GF: { value: GF }, inner: { value: inner },
        me: { value: new THREE.Vector3() }, wave: { value: grassWaveU }, fwd: { value: new THREE.Vector2(0, -1) }, reg: { value: reg }, sunCol: { value: new THREE.Color() }, skyCol: { value: new THREE.Color('#9fb7d8') }, sunK: { value: 1 }, time: windU
      }]),
      vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide
    });
    mat.uniforms.time = windU; // mesmo relógio de vento das árvores
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = -1;
    scene.add(mesh); gpuGrass.rings.push({ mesh, mat, ring, N, k: 1, want: 1 }); // k: quanto do raio está ligado (0 a 1)
    inner = ring.R * .62; // o anel de fora começa onde o de dentro já está sumindo
  }
  gpuGrass.on = true;
  return true;
}
const fwd = new THREE.Vector3();
export function updateGrassGPU(dt = .016) {
  if (!gpuGrass.on) return;
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const night = Math.min(1, sun.intensity / 3.2);
  for (const r of gpuGrass.rings) {
    const u = r.mat.uniforms;
    u.center.value.set(camera.position.x, camera.position.z);
    u.fwd.value.set(fwd.x, fwd.z);
    // ligar/desligar suave: em vez de sumir de uma vez, o raio encolhe (ou cresce) em ~1,5 s
    r.k += Math.sign(r.want - r.k) * Math.min(Math.abs(r.want - r.k), dt * .7);
    r.mesh.visible = r.k > .02; u.R.value = r.ring.R * Math.max(.05, r.k);
    u.me.value.set(player.x, 0, player.z);
    u.sunCol.value.copy(sun.color); u.sunK.value = .25 + night * .75;
    u.skyCol.value.setRGB(.35 + .3 * night, .42 + .3 * night, .55 + .25 * night);
  }
}
// crateras e queimadas mudam o chão: reenvia as grades para a placa de vídeo
export function refreshGrassGPU() { if (gpuGrass.hTex) { gpuGrass.hTex.needsUpdate = true; gpuGrass.fTex.needsUpdate = true; } }
