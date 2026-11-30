// Partículas (fogo, faíscas, fumaça) e luzes de explosão
// @imports-begin
import * as THREE from 'three';
import { Q } from '../config.js';
import { scene } from '../core/engine.js';
import { TEX } from '../core/textures.js';
import { rand, rv } from '../core/math.js';
import { S } from '../state.js';
// @imports-end
// @exported
export const PVERT = `attribute float size; attribute vec4 pcolor; varying vec4 vColor; uniform float scale; uniform float maxPx;
void main() { vColor = pcolor; vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(size * scale / max(0.1, -mv.z), maxPx); gl_Position = projectionMatrix * mv; }`;
export const PFRAG = `uniform sampler2D map; varying vec4 vColor;
void main() { float a = texture2D(map, gl_PointCoord).a * vColor.a; if (a < 0.004) discard;
  gl_FragColor = vec4(vColor.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// Orçamento de efeitos: o ajuste automático de desempenho baixa isso quando o aparelho engasga.
// keep = fração das partículas novas que realmente nascem; maxPx = tamanho máximo na tela.
// Partícula grande e transparente custa caro porque a placa pinta cada pixel dela várias vezes
// (uma por camada sobreposta) — isso se chama "overdraw", e é o vilão das explosões.
export const fxq = { keep: 1, maxPx: 300 };
export class Particles {
  constructor(max, additive, parent, tex) {
    this.max = max; this.n = 0;
    const F = k => new Float32Array(max * k);
    Object.assign(this, { p: F(3), v: F(3), c0: F(3), c1: F(3), life: F(1), total: F(1), s0: F(1), s1: F(1), a: F(1), drag: F(1), grav: F(1), col: F(4), size: F(1) });
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, scale: { value: 400 }, maxPx: { value: 300 } }, vertexShader: PVERT, fragmentShader: PFRAG,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const pts = new THREE.Points(g, this.mat); pts.frustumCulled = false; pts.renderOrder = additive ? 3 : 2; parent.add(pts);
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, a = 1, drag = 0, grav = 0) {
    if (this.n >= this.max || (fxq.keep < 1 && Math.random() > fxq.keep)) return;
    const i = this.n++, i3 = i * 3;
    this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z; this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.c0.set(c0, i3); this.c1.set(c1, i3);
    this.life[i] = this.total[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a[i] = a; this.drag[i] = drag; this.grav[i] = grav;
  }
  move(from, to) {
    if (from === to) return;
    for (const k of ['p', 'v', 'c0', 'c1']) this[k].copyWithin(to * 3, from * 3, from * 3 + 3);
    for (const k of ['life', 'total', 's0', 's1', 'a', 'drag', 'grav']) this[k][to] = this[k][from];
  }
  update(dt) {
    let n = this.n; const { p, v, c0, c1, col } = this;
    for (let i = 0; i < n;) {
      if ((this.life[i] -= dt) <= 0) { n--; this.move(n, i); continue; }
      const i3 = i * 3, k = Math.max(0, 1 - this.drag[i] * dt);
      v[i3] *= k; v[i3 + 1] = v[i3 + 1] * k - this.grav[i] * dt; v[i3 + 2] *= k;
      p[i3] += v[i3] * dt; p[i3 + 1] += v[i3 + 1] * dt; p[i3 + 2] += v[i3 + 2] * dt;
      const t = 1 - this.life[i] / this.total[i];
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      for (let j = 0; j < 3; j++) col[i * 4 + j] = c0[i3 + j] + (c1[i3 + j] - c0[i3 + j]) * t;
      col[i * 4 + 3] = this.a[i] * Math.min(1, t * 8) * (1 - t);
      i++;
    }
    this.n = n; this.geo.setDrawRange(0, n);
    for (const k of ['position', 'pcolor', 'size']) this.geo.attributes[k].needsUpdate = true;
  }
}
export const glow = new Particles(Q.parts, true, scene, TEX.dot);
export const smk = new Particles(Q.parts >> 1, false, scene, TEX.puff);
export const FIRE0 = [4, 1.7, .45], FIRE1 = [1.1, .18, .04], SPARK = [9, 5, 2], ICE = [1.8, 3.6, 5], ELEC = [3.5, 3.8, 9], CUT = [1.5, 5, 7];
export function fire(p, n, spread, speed, size = 3, life = 1) {
  for (let i = 0; i < n; i++) glow.add(p.x + rv(spread), p.y + rv(spread * .5), p.z + rv(spread), rv(speed), rand(0, speed) + 2, rv(speed), life * rand(.5, 1), size * rand(.6, 1), size * rand(1.4, 2.2), FIRE0, FIRE1, .65, 1.8, -3);
}
export function sparks(p, n, color, speed, life = .9) {
  for (let i = 0; i < n; i++) glow.add(p.x, p.y, p.z, rv(speed), rand(0, speed * 1.2), rv(speed), life * rand(.4, 1), .35, .1, color, color.map(c => c * .3), 1, .4, 16);
}
export function smoke(p, n, spread, size = 5, life = 4, dark = .16) {
  for (let i = 0; i < n; i++) { const c = [dark * rand(.8, 1.2), dark * rand(.8, 1.1), dark]; smk.add(p.x + rv(spread), p.y + rv(spread * .4), p.z + rv(spread), rv(2), rand(1, 4), rv(2), life * rand(.6, 1), size * rand(.5, 1), size * rand(2.5, 4), c, c, .6, .5, -.8); }
}
export function dust(p, n, spread, size = 3) {
  for (let i = 0; i < n; i++) { const c = [.36, .3, .22]; smk.add(p.x + rv(spread), p.y + rand(0, 1), p.z + rv(spread), rv(5), rand(1, 5), rv(5), rand(1.5, 3), size, size * 3.5, c, c, .5, 1.8, -.4); }
}
export const flashes = Array.from({ length: 3 }, () => { const l = new THREE.PointLight('#fff', 0, 150, 1.6); scene.add(l); return { l, t: 0, dur: 1, peak: 0 }; });
export let flashIdx = 0;
export function flashLight(p, color, peak, dur) { const f = flashes[flashIdx++ % 3]; f.l.position.copy(p); f.l.color.set(color); f.peak = peak; f.t = f.dur = dur; }
export const meteorLight = new THREE.PointLight('#ff8a3a', 0, 120, 1.5); scene.add(meteorLight);
export function updateFx(dt) {
  glow.mat.uniforms.maxPx.value = smk.mat.uniforms.maxPx.value = fxq.maxPx;
  for (const f of flashes) { f.t = Math.max(0, f.t - dt); f.l.intensity = f.peak * (f.t / f.dur) ** 2; }
  S.screenFlash = Math.max(0, S.screenFlash - dt * 2.2);
  glow.update(dt); smk.update(dt);
}
export function resizeParticles(ratio, camera, handCam, handFx) {
  const sc = cam => innerHeight * ratio / 2 / Math.tan(cam.fov * Math.PI / 360);
  glow.mat.uniforms.scale.value = smk.mat.uniforms.scale.value = sc(camera);
  handFx.mat.uniforms.scale.value = sc(handCam);
  for (const p of [glow, smk, handFx]) p.mat.uniforms.maxPx.value = innerHeight * ratio * .3;
}
