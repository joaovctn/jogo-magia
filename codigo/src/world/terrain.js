// Terreno: geração paralela em Web Workers, blocos com nível de detalhe e crateras.
// @imports-begin
import { dungeonFlag } from './dungeon.js';
import { S } from '../state.js';
import { snowU } from '../core/weather.js';
// @imports-end
import * as THREE from 'three';
import { Q } from '../config.js';
import { player } from '../state.js';
import { V, clamp } from '../core/util.js';
import { scene } from '../core/engine.js';
import { TEX } from '../core/textures.js';
import { HALF, SIZE, CH, NC, GF, GN, F_BURN, heightFn, terrainColor, groundFlag } from './mapdata.js';

export const CELLS = Q.cells, G = NC * CELLS, G1 = G + 1, STEP = CH / CELLS;
export let heights, colors, rockW, flags;
const tmpN = V();

// ---------- geração: divide as linhas da grade entre vários workers ----------
function makeWorker() {
  // no build, o código do worker vem embutido como texto (um arquivo só para subir no GitHub)
  if (typeof __WORKER_SRC__ !== 'undefined') return new Worker(URL.createObjectURL(new Blob([__WORKER_SRC__], { type: 'text/javascript' })));
  return new Worker(new URL('./gen.worker.js', import.meta.url), { type: 'module' });
}
const run = (w, msg) => new Promise((ok, fail) => {
  const timer = setTimeout(() => fail(new Error('worker sem resposta')), 20000); // não espera para sempre
  w.onmessage = e => { clearTimeout(timer); ok(e.data); };
  w.onerror = e => { clearTimeout(timer); fail(new Error(e.message || 'erro no worker')); };
  w.postMessage(msg);
});
export async function generateTerrain(progress) {
  heights = new Float32Array(G1 * G1); colors = new Float32Array(G1 * G1 * 3); rockW = new Float32Array(G1 * G1); flags = new Uint8Array(GN * GN);
  const n = clamp((navigator.hardwareConcurrency || 2) - 1, 1, 4);
  let pool = [];
  try { pool = Array.from({ length: n }, makeWorker); } catch { pool = []; }
  const split = (rows, fn) => Array.from({ length: pool.length }, (_, i) => fn(Math.floor(rows * i / pool.length), Math.floor(rows * (i + 1) / pool.length), pool[i]));
  try {
    if (!pool.length) throw new Error('sem workers');
    progress(.05, 'Erguendo montanhas...');
    for (const r of await Promise.all(split(G1, (j0, j1, w) => run(w, { task: 'heights', G, STEP, j0, j1 })))) heights.set(r.out, r.j0 * G1);
    progress(.4, 'Pintando o chão...');
    const res = await Promise.all(split(G1, (j0, j1, w) => run(w, { task: 'colors', G, STEP, j0, j1, heights })));
    for (const r of res) { colors.set(r.col, r.j0 * G1 * 3); rockW.set(r.rock, r.j0 * G1); }
    progress(.65, 'Traçando estradas e rios...');
    for (const r of await Promise.all(split(GN, (j0, j1, w) => run(w, { task: 'flags', j0, j1 })))) flags.set(r.out, r.j0 * GN);
  } catch (err) {
    // plano B: calcula na thread principal (mais lento, mas funciona em qualquer lugar)
    console.warn('workers indisponíveis, gerando na thread principal:', err.message);
    progress(.1, 'Gerando o reino (modo compatível)...');
    await new Promise(r => setTimeout(r, 30));
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) heights[j * G1 + i] = heightFn(-HALF + i * STEP, -HALF + j * STEP);
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
      const k = j * G1 + i, c = terrainColor(-HALF + i * STEP, -HALF + j * STEP, heights[k], normalAt(i, j, tmpN).y);
      colors[k * 3] = c[0]; colors[k * 3 + 1] = c[1]; colors[k * 3 + 2] = c[2]; rockW[k] = c[3];
    }
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = -HALF + (i + .5) * GF, z = -HALF + (j + .5) * GF; flags[j * GN + i] = groundFlag(x, z, heightFn(x, z)); }
  }
  pool.forEach(w => { try { w.terminate(); } catch { /* já parado */ } });
}

export function heightAt(x, z) {
  const gx = clamp((x + HALF) / STEP, 0, G - .001), gz = clamp((z + HALF) / STEP, 0, G - .001);
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * G1 + i;
  const a = heights[k], b = heights[k + 1], c = heights[k + G1], d = heights[k + G1 + 1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
export function normalAt(i, j, out) {
  const H = (a, b) => heights[clamp(b, 0, G) * G1 + clamp(a, 0, G)];
  return out.set(H(i - 1, j) - H(i + 1, j), 2 * STEP, H(i, j - 1) - H(i, j + 1)).normalize();
}

// ---------- grade do chão ----------
export const fidx = (x, z) => clamp(Math.floor((z + HALF) / GF), 0, GN - 1) * GN + clamp(Math.floor((x + HALF) / GF), 0, GN - 1);
export const flagAt = (x, z) => { const d = dungeonFlag(x, z); return d >= 0 ? d : flags[fidx(x, z)]; }; // dentro da masmorra, as paredes contam como construção
export function markArea(x, z, r, flag, box) {
  const reach = box ? Math.hypot(box.hw, box.hd) : r;
  for (let gz = z - reach; gz <= z + reach; gz += GF) for (let gx = x - reach; gx <= x + reach; gx += GF) {
    if (box) {
      const dx = gx - x, dz = gz - z, c = Math.cos(box.rot), s = Math.sin(box.rot);
      if (Math.abs(dx * c - dz * s) > box.hw + 1 || Math.abs(dx * s + dz * c) > box.hd + 1) continue;
    } else if (Math.hypot(gx - x, gz - z) > r) continue;
    flags[fidx(gx, gz)] |= flag;
  }
}

// ---------- material: mistura textura de rocha nas encostas ----------
export const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX.ground, roughness: .96 });
terrainMat.onBeforeCompile = sh => {
  sh.uniforms.rockMap = { value: TEX.rock }; sh.uniforms.snowK = snowU; // neve caindo cobre o chão aos poucos
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float rock; varying float vRock; varying vec3 vWP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = rock; vWP = (modelMatrix * vec4(position, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D rockMap; uniform float snowK; varying float vRock; varying vec3 vWP;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 rk = texture2D(rockMap, vec2(vWP.x + vWP.y, vWP.z - vWP.y) * 0.09).rgb;
      diffuseColor.rgb = mix(diffuseColor.rgb, rk * 0.95, vRock * 0.85);
      // regiões (mesmos centros de regions.js): picos brancos, pântano lamacento, floresta escura
      float kSnow = 1.0 - smoothstep(195.0, 300.0, distance(vWP.xz, vec2(-540.0, -640.0)));
      float kSwamp = 1.0 - smoothstep(180.0, 280.0, distance(vWP.xz, vec2(600.0, 620.0)));
      float kForest = 1.0 - smoothstep(180.0, 280.0, distance(vWP.xz, vec2(640.0, -620.0)));
      float flatK = 1.0 - vRock;                                     // neve não gruda em rocha íngreme
      float snowCover = clamp(max(kSnow * (.55 + .45 * smoothstep(5.0, 40.0, vWP.y)), snowK) * flatK, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.55, .6, .35) + vec3(.06, .07, .03), kSwamp * .8);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.6, .78, .55), kForest * .7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .96), snowCover);`);
};

// ---------- blocos de 200 m: perto = detalhado, longe = simples ----------
export const chunks = [];
export function buildChunk(cx, cz, k) {
  const n = CELLS / k, i0 = cx * CELLS, j0 = cz * CELLS, nv = (n + 1) * (n + 1), ns = 4 * n, total = nv + ns;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), uv = new Float32Array(total * 2), rk = new Float32Array(total);
  const put = (v, i, j, drop) => {
    const kk = j * G1 + i, x = -HALF + i * STEP, z = -HALF + j * STEP;
    pos[v * 3] = x; pos[v * 3 + 1] = heights[kk] - drop; pos[v * 3 + 2] = z;
    normalAt(i, j, tmpN).toArray(nor, v * 3);
    col[v * 3] = colors[kk * 3]; col[v * 3 + 1] = colors[kk * 3 + 1]; col[v * 3 + 2] = colors[kk * 3 + 2];
    uv[v * 2] = x / 7.5; uv[v * 2 + 1] = z / 7.5; rk[v] = rockW[kk];
  };
  for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) put(b * (n + 1) + a, i0 + a * k, j0 + b * k, 0);
  // "saia": borda que desce e esconde frestas entre blocos de detalhes diferentes
  const per = [];
  for (let a = 0; a < n; a++) per.push([a, 0]);
  for (let b = 0; b < n; b++) per.push([n, b]);
  for (let a = n; a > 0; a--) per.push([a, n]);
  for (let b = n; b > 0; b--) per.push([0, b]);
  per.forEach(([a, b], s) => put(nv + s, i0 + a * k, j0 + b * k, 3 + k * STEP * .6));
  const idx = [];
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const p = b * (n + 1) + a; idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2); }
  for (let s = 0; s < ns; s++) {
    const [a, b] = per[s], [a2, b2] = per[(s + 1) % ns], t1 = b * (n + 1) + a, t2 = b2 * (n + 1) + a2, d1 = nv + s, d2 = nv + (s + 1) % ns;
    idx.push(t1, d1, t2, t2, d1, d2, t1, t2, d1, t2, d2, d1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('rock', new THREE.BufferAttribute(rk, 1)); g.setIndex(idx); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, terrainMat); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  mesh.userData.world = true; if (S.ar) mesh.layers.disable(0);
  scene.add(mesh);
  return mesh;
}
export function initChunks() {
  for (let cz = 0; cz < NC; cz++) for (let cx = 0; cx < NC; cx++)
    chunks.push({ cx, cz, x: -HALF + (cx + .5) * CH, z: -HALF + (cz + .5) * CH, hi: null, lo: buildChunk(cx, cz, Q.lodK), hiDirty: false, loDirty: false });
}
function rebuild(c, which) {
  const old = c[which];
  if (old) { scene.remove(old); old.geometry.dispose(); }
  c[which] = buildChunk(c.cx, c.cz, which === 'hi' ? 1 : Q.lodK); c[which + 'Dirty'] = false;
}
// no máximo um bloco detalhado novo por quadro: espalha o custo e evita travadas
// O bloco grosso (lo) pula pontos do terreno; num vale ele pode ficar ACIMA do chão real.
// Se a câmera estiver embaixo dele, a face de trás não é desenhada e aparece o céu: o "buraco".
// Por isso o bloco onde você está (e os vizinhos) é refeito na hora, sem esperar a fila.
export function updateTerrain() {
  let built = 0;
  const near = c => Math.max(Math.abs(player.x - c.x), Math.abs(player.z - c.z)) < CH * 1.05;
  for (const c of chunks) {
    const d = Math.max(Math.abs(player.x - c.x), Math.abs(player.z - c.z)) - CH / 2, wantHi = d < Q.hiDist;
    if (wantHi && (!c.hi || c.hiDirty) && (built < 1 || near(c))) { rebuild(c, 'hi'); built++; }
    if (c.loDirty) rebuild(c, 'lo');
    const showHi = wantHi && !!c.hi;
    if (c.hi) c.hi.visible = showHi;
    c.lo.visible = !showHi;
  }
}

// ---------- crateras e sulcos ----------
const burnt = [.0089, .0065, .0049]; // marrom queimado em cor linear
const carveHooks = [];
export const onCarve = fn => carveHooks.push(fn);
export function carve(list) {
  const touched = new Set();
  for (const c of list) {
    const reach = c.r * 1.5;
    const i0 = Math.max(0, Math.floor((c.x - reach + HALF) / STEP)), i1 = Math.min(G, Math.ceil((c.x + reach + HALF) / STEP));
    const j0 = Math.max(0, Math.floor((c.z - reach + HALF) / STEP)), j1 = Math.min(G, Math.ceil((c.z + reach + HALF) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = -HALF + i * STEP, z = -HALF + j * STEP, q = Math.hypot(x - c.x, z - c.z) / c.r;
      if (q > 1.5) continue;
      const k = j * G1 + i;
      heights[k] += q < 1 ? -c.depth * (1 - q * q) : c.depth * .3 * Math.sin((q - 1) / .5 * Math.PI); // buraco + borda
      const b = Math.max(0, 1 - q * .8) * (c.burn || 0);
      for (let e = 0; e < 3; e++) colors[k * 3 + e] += (burnt[e] - colors[k * 3 + e]) * b;
    }
    for (let cx = Math.floor((i0 - 1) / CELLS); cx <= Math.floor((i1 + 1) / CELLS); cx++) for (let cz = Math.floor((j0 - 1) / CELLS); cz <= Math.floor((j1 + 1) / CELLS); cz++)
      if (cx >= 0 && cz >= 0 && cx < NC && cz < NC) touched.add(cz * NC + cx);
    if ((c.burn || 0) > .3) markArea(c.x, c.z, c.r * 1.1, F_BURN);
  }
  // cratera grande: refaz já; pequena: refaz aos poucos (um bloco por quadro)
  const big = list.some(c => c.r > 6);
  for (const id of touched) { const ch = chunks[id]; if (ch.hi) { if (big) rebuild(ch, 'hi'); else ch.hiDirty = true; } ch.loDirty = true; }
  carveHooks.forEach(fn => fn(list));
}
export { SIZE };
