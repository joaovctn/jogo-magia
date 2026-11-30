// Efeitos especiais das magias: anéis de choque, colunas de luz, espinhos de pedra,
// @imports-begin
import * as THREE from 'three';
import { camera, grade, scene } from '../core/engine.js';
import { M } from '../core/materials.js';
import { heightAt } from '../world/terrain.js';
import { rand, rv } from '../core/math.js';
import { Q } from '../config.js';
import { V, prune } from '../core/util.js';
import { glow } from './particles.js';
import { player, stats } from '../state.js';
import { groundY } from '../world/buildings.js';
// @imports-end
// implosão, círculo de runas, gelo no chão e "pancada na lente".
// Pancada na lente = o campo de visão abre por um instante (parece um impacto na câmera)
// e as cores se separam nas bordas (aberração cromática). Os dois somem sozinhos.
export const lens = { aberr: 0, kick: 0 };
export function punch(aberr, kick) { lens.aberr = Math.max(lens.aberr, aberr); lens.kick = Math.max(lens.kick, kick); }

const live = [];
const additive = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
const ringGeo = new THREE.RingGeometry(.9, 1, 96).rotateX(-Math.PI / 2);
// anel no chão que cresce (ou encolhe, se r1 < r0) e apaga
export function shockRing(p, color, r0, r1, life, y = .5) {
  const m = new THREE.Mesh(ringGeo, additive(new THREE.Color(...color))); m.position.set(p.x, p.y + y, p.z); scene.add(m);
  live.push({ m, life, max: life, kind: 'ring', r0, r1 });
}
// coluna de luz: cilindro aberto com brilho que some para cima
const beamMat = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color() }, opacity: { value: 1 }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform vec3 color; uniform float opacity; uniform float time; varying vec2 vUv;
    void main(){ float a = pow(1.0 - vUv.y, 1.6) * (.75 + .25 * sin(vUv.x * 50.0 + vUv.y * 20.0 - time * 14.0)); gl_FragColor = vec4(color * a * opacity, 1.0); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
});
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, .5, 0);
export function beam(p, color, h, r, life) {
  const mat = beamMat.clone(); mat.uniforms.color.value.setRGB(...color);
  const m = new THREE.Mesh(beamGeo, mat); m.position.copy(p); m.scale.set(r, h, r); scene.add(m);
  live.push({ m, life, max: life, kind: 'beam', r });
}
// espinhos de pedra que furam o chão e voltam
const spikeGeo = (() => { const g = new THREE.ConeGeometry(.7, 4, 6, 3).translate(0, 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { p.setX(i, p.getX(i) * (1 + Math.sin(i * 12.9) * .15)); p.setZ(i, p.getZ(i) * (1 + Math.cos(i * 7.3) * .15)); } g.computeVertexNormals(); return g; })();
export function spike(x, z, s, lean = .25, life = 0) {
  const m = new THREE.Mesh(spikeGeo, M.rock); m.position.set(x, heightAt(x, z) - .4, z);
  m.rotation.set(rv(lean), rand(0, 7), rv(lean)); m.scale.set(s, .01, s); m.castShadow = !!Q.shadow; scene.add(m);
  live.push({ m, life: life || rand(1.6, 2.4), max: 2, kind: 'spike', s, t: 0 });
}
// implosão: partículas vêm de uma esfera e caem no centro
export function implode(p, color, n, r, life = .35, size = .5) {
  for (let i = 0; i < n; i++) {
    const d = V(rv(1), rv(1), rv(1)).normalize().multiplyScalar(r), q = p.clone().add(d);
    glow.add(q.x, q.y, q.z, -d.x / life, -d.y / life, -d.z / life, life, size, size * .2, color, [color[0] * .3, color[1] * .3, color[2] * .3], 1, 0, 0);
  }
}
// brasas subindo devagar (depois de explosões)
export function embers(p, n, spread) {
  for (let i = 0; i < n; i++) glow.add(p.x + rv(spread), p.y + rand(0, 3), p.z + rv(spread), rv(2), rand(3, 9), rv(2), rand(1.5, 3), .25, .08, [4, 1.6, .4], [1, .2, 0], 1, .6, -1.5);
}
// gelo no chão: mancha azul-clara que derrete
const frostTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62); gr.addColorStop(0, 'rgba(220,245,255,.9)'); gr.addColorStop(.6, 'rgba(170,220,255,.6)'); gr.addColorStop(1, 'rgba(170,220,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) { const a = Math.random() * 7; g.beginPath(); g.moveTo(64, 64); let x = 64, y = 64; for (let k = 0; k < 5; k++) { x += Math.cos(a + rv(.5)) * 11; y += Math.sin(a + rv(.5)) * 11; g.lineTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const frostMat = new THREE.MeshBasicMaterial({ map: frostTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const flatGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
let frostCount = 0;
export function frostMark(p, r, y = null) {
  if (frostCount > 40) return; frostCount++;
  const m = new THREE.Mesh(flatGeo, frostMat.clone()); m.position.set(p.x, y ?? heightAt(p.x, p.z) + .07, p.z); m.rotation.y = rand(0, 7); m.scale.set(r * 2, 1, r * 2); scene.add(m);
  live.push({ m, life: 9, max: 9, kind: 'decal' });
}
// círculo de runas embaixo do jogador enquanto o escudo está ativo
const runeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.translate(128, 128); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 3;
  for (const r of [120, 100, 58]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  g.font = 'bold 18px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒ';
  for (let i = 0; i < 18; i++) { g.save(); g.rotate(i / 18 * Math.PI * 2); g.fillText(runes[i], 0, -110); g.restore(); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = (i + 2) / 6 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 98, Math.sin(a) * 98); g.lineTo(Math.cos(b) * 98, Math.sin(b) * 98); g.stroke(); }
  return new THREE.CanvasTexture(c);
})();
const runeCircle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeTex, color: new THREE.Color(1.5, 1.1, .3), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
runeCircle.scale.set(7, 1, 7); scene.add(runeCircle);

export function updateSpellFx(dt, now) {
  for (const o of live) {
    o.life -= dt; const t = 1 - Math.max(0, o.life) / o.max, m = o.m;
    if (o.kind === 'ring') { const e = 1 - Math.pow(1 - t, 3); m.scale.setScalar(Math.max(.01, o.r0 + (o.r1 - o.r0) * e)); m.material.opacity = 1 - t; }
    else if (o.kind === 'beam') { m.material.uniforms.opacity.value = 1 - t; m.material.uniforms.time.value = now / 1000; const r = o.r * (1 - t * .7); m.scale.x = m.scale.z = r; }
    else if (o.kind === 'spike') { o.t += dt; const up = Math.min(1, o.t / .12), down = Math.min(1, Math.max(0, o.life) / .4); m.scale.y = o.s * Math.max(.01, up * down); }
    else if (o.kind === 'decal') m.material.opacity = Math.min(1, o.life / 3);
    if (o.life <= 0) { scene.remove(m); if (o.kind !== 'spike') m.material.dispose(); if (o.kind === 'decal') frostCount--; o.done = true; }
  }
  prune(live, o => !o.done);
  // escudo: runas giram no chão
  const want = stats.shield ? 1 : 0;
  runeCircle.material.opacity += (want * .75 - runeCircle.material.opacity) * Math.min(1, dt * 8);
  runeCircle.visible = runeCircle.material.opacity > .02;
  if (runeCircle.visible) { runeCircle.position.set(player.x, groundY(player.x, player.z) + .15, player.z); runeCircle.rotation.y += dt * (stats.blockT > 0 ? 6 : 1.2); runeCircle.scale.setScalar(7 + (stats.blockT > 0 ? 1.5 : 0)); }
  // pancada na lente
  lens.aberr *= Math.pow(.015, dt); lens.kick *= Math.pow(.02, dt);
  grade.uniforms.aberr.value = lens.aberr;
  const fov = 70 + lens.kick * 9 + (player.sprintK || 0) * 7; // correndo: a visão abre um pouco
  if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
