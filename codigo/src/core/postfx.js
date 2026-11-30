// Pós-processamento extra (só nos gráficos Médio e Alto):
// @imports-begin
import * as THREE from 'three';
import { MOBILE, level } from '../config.js';
import { camera, composer, onResize, scene, sunDir } from './engine.js';
import { S } from '../state.js';
import { weather } from './weather.js';
// @imports-end
//  • raios de sol ("god rays"): para cada pixel, andamos em direção ao sol na tela somando
//    o que é muito claro. Onde uma árvore tapa o céu, a soma cai: aparecem os feixes.
//  • reflexo de lente no sol (Lensflare), que some quando algo tapa o sol.
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const N = level === 2 ? 40 : 24;
export const rays = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector2(.5, .5) }, strength: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 sun; uniform float strength; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      if (strength <= .001) { gl_FragColor = c; return; }
      vec2 d = (vUv - sun) * (.85 / ${N}.0), uv = vUv; float decay = 1.0; vec3 acc = vec3(0.0);
      for (int i = 0; i < ${N}; i++) { uv -= d; vec3 s = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb; acc += min(s, vec3(3.0)) * max(0.0, dot(s, vec3(.3, .59, .11)) - 1.7) * decay; decay *= .94; }
      float nearSun = exp(-length((vUv - sun) * vec2(1.6, 1.0)) * 2.5); // os feixes nascem perto do sol
      gl_FragColor = vec4(c.rgb + acc * strength * nearSun * (1.2 / ${N}.0) * vec3(1.0, .88, .7), c.a);
    }`
});
let flareLight = null;
export function setupPostFx() {
  if (!composer) return;
  const passes = composer.passes;
  // (testei a oclusão de ambiente GTAO: deixava manchas pretas no céu, então ficou de fora)
  const outIdx = passes.findIndex(p => p.constructor.name === 'OutputPass');
  passes.splice(outIdx < 0 ? passes.length : outIdx, 0, rays); // em HDR, antes de converter as cores
  // reflexo de lente: luz "fantasma" (intensidade 0) longe, na direção do sol.
  // O Lensflare lê a tela para saber se o sol está tapado, e isso não funciona com antisserrilhado
  // por amostras (MSAA, usado no Alto). Por isso ele só liga no Médio.
  if (level === 2) return;
  const tex = (draw, size = 128) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); return new THREE.CanvasTexture(c); };
  const glowT = tex((g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(.25, 'rgba(255,220,170,.5)'); gr.addColorStop(1, 'rgba(255,200,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }, 256);
  const ringT = tex((g, s) => { g.strokeStyle = 'rgba(180,220,255,.35)'; g.lineWidth = 6; g.beginPath(); g.arc(s / 2, s / 2, s * .4, 0, 7); g.stroke(); });
  const hexT = tex((g, s) => { g.fillStyle = 'rgba(200,170,255,.25)'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.lineTo(s / 2 + Math.cos(a) * s * .45, s / 2 + Math.sin(a) * s * .45); } g.fill(); });
  flareLight = new THREE.PointLight('#ffffff', 0, 1);
  const lf = new Lensflare();
  lf.addElement(new LensflareElement(glowT, 150, 0, new THREE.Color(.8, .75, .65)));
  lf.addElement(new LensflareElement(hexT, 70, .45)); lf.addElement(new LensflareElement(ringT, 120, .7)); lf.addElement(new LensflareElement(hexT, 50, .9)); lf.addElement(new LensflareElement(ringT, 200, 1.1));
  flareLight.add(lf); scene.add(flareLight); flareLight.userData.keepAR = false;
}
const tmp = new THREE.Vector3();
export function updatePostFx() {
  if (!composer) return;
  const up = sunDir.y > .02 && !S.dungeon && !S.ar;
  tmp.copy(camera.position).addScaledVector(sunDir, 3000);
  if (flareLight) { flareLight.position.copy(tmp); flareLight.visible = up && weather.k.cloud < .6; }
  // posição do sol na tela (0..1) e força dos raios: de frente para o sol, de dia e com pouca nuvem
  const fwd = camera.getWorldDirection(new THREE.Vector3()), facing = fwd.dot(sunDir);
  tmp.project(camera);
  rays.uniforms.sun.value.set(tmp.x * .5 + .5, tmp.y * .5 + .5);
  const s = up ? Math.max(0, facing) ** 1.5 * Math.min(1, sunDir.y * 6) * (1 - weather.k.cloud * .8) * (1 - weather.k.fog * .5) : 0;
  rays.uniforms.strength.value = s * (level === 2 ? 1 : .8);
  rays.enabled = s > .01;
}
