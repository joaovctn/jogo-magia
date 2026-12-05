// Motor gráfico: renderizador, cena, câmera, céu, luz do sol e pós-processamento.
// @imports-begin
import { S } from '../state.js';
// @imports-end
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { Q, level } from '../config.js';
import { $, V } from './util.js';

export const renderer = new THREE.WebGLRenderer({ canvas: $('world'), antialias: !Q.bloom, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio, Q.ratio);
renderer.setPixelRatio(ratio);
renderer.toneMapping = THREE.ACESFilmicToneMapping; // comprime luz forte como uma câmera de cinema
renderer.toneMappingExposure = .62;
renderer.shadowMap.enabled = Q.shadow > 0;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// sombras redesenhadas a cada 2 quadros: o mapa de sombra desenha a cena inteira de novo (vista do sol),
// então isso corta quase metade desse custo. A 30 vezes por segundo a diferença não aparece.
renderer.shadowMap.autoUpdate = false;
let shadowTick = 0;
renderer.localClippingEnabled = true; // necessário para o corte dimensional

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(70, 1, .1, 3200);
camera.rotation.order = 'YXZ';

// ---------- céu físico ----------
export const sky = new Sky();
sky.scale.setScalar(10000);
// limita o brilho do céu: o sol não "vaza" no efeito de brilho e não embaça a cena
sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( min( retColor, vec3( 2.2 ) ), 1.0 );');
Object.entries({ turbidity: 2.2, rayleigh: 2.1, mieCoefficient: .003, mieDirectionalG: .86 }).forEach(([k, v]) => sky.material.uniforms[k].value = v);
scene.add(sky);
scene.fog = new THREE.FogExp2('#a9bfd6', .0011);

// ===== neblina atmosférica =====
// A neblina padrão do three.js é uma cor só, igual em todas as direções e alturas. Troco os
// pedaços de shader ("chunks") que todo material usa para a neblina por uma versão que:
//  • fica DOURADA na direção do sol (luz espalhada pelo ar — "in-scattering", o que dá o ar de cinema)
//  • é mais DENSA perto do chão e rala no alto (neblina de altura: vales enevoados, picos limpos)
// Os uniforms são objetos simples {x,y,z}: o three.js copia Vector3 para cada material, mas objeto
// simples ele compartilha por referência — então mudar fogSun.dir aqui muda em todos de uma vez.
export const fogSun = { dir: { x: 0, y: 1, z: 0 }, col: { x: 0, y: 0, z: 0 } };
for (const k of Object.keys(THREE.ShaderLib)) { const u = THREE.ShaderLib[k].uniforms; if (u?.fogColor) { u.fogSunDir = { value: fogSun.dir }; u.fogSunCol = { value: fogSun.col }; } }
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogView;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth = - mvPosition.z; vFogView = mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; uniform vec3 fogSunDir; uniform vec3 fogSunCol; varying float vFogDepth; varying vec3 vFogView;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
#ifdef FOG_EXP2
  vec3 wDir = (vec4(vFogView, 0.0) * viewMatrix).xyz;      // direção câmera→ponto no mundo (transposta = inversa da rotação)
  float wy = cameraPosition.y + wDir.y;                     // altura do ponto
  float hk = .5 * (exp(-max(cameraPosition.y - 6.0, 0.0) * .016) + exp(-max(wy - 6.0, 0.0) * .016));
  float fd = fogDensity * (.4 + .9 * hk) * vFogDepth;
  float fogFactor = 1.0 - exp(-fd * fd);
  float sunAmt = pow(max(dot(normalize(wDir), fogSunDir), 0.0), 7.0);
  vec3 fc = fogColor + fogSunCol * sunAmt;
#else
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth); vec3 fc = fogColor;
#endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, fogFactor);
#endif`;

// o céu vira "ambiente": ilumina e reflete nos materiais. É refeito de tempos em tempos (dia/noite).
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); envScene.add(sky.clone());
let envRT = null;
export function updateEnvironment() {
  const old = envRT;
  envScene.children[0].material = sky.material;
  envRT = pmrem.fromScene(envScene);
  scene.environment = handScene.environment = envRT.texture;
  old?.dispose();
}

// luz do sol (de noite vira a lua); a sombra acompanha o jogador
export const sunDir = V().setFromSphericalCoords(1, THREE.MathUtils.degToRad(60), THREE.MathUtils.degToRad(215));
export const SH = 62; // meia-largura da área com sombra (m): menor = sombra mais nítida, mas termina mais perto
export const sun = new THREE.DirectionalLight('#fff1dc', 3.2);
scene.add(sun, sun.target);
if (Q.shadow) {
  sun.castShadow = true;
  sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 500 });
  sun.shadow.bias = -.0003; sun.shadow.normalBias = .04;
}
export const ambient = new THREE.HemisphereLight('#bcd2ff', '#2a2418', 0);
scene.add(ambient);

// ---------- cena da mão: desenhada por cima, nunca atravessa paredes ----------
export const handScene = new THREE.Scene();
export const handCam = new THREE.PerspectiveCamera(50, 1, .1, 100);

// ---------- pós-processamento ----------
// correção de cor: um pouco mais de contraste e saturação, mais vinheta nas bordas
const GradeShader = {
  uniforms: { style: { value: 0 }, still: { value: 0 }, dark: { value: 0 }, ink: { value: 0 }, inkA: { value: new THREE.Color('#2b1259') }, inkB: { value: new THREE.Color('#ffe6b0') }, tDiffuse: { value: null }, cmat: { value: new THREE.Matrix3() }, aberr: { value: 0 }, vig: { value: .32 }, grain: { value: .022 }, time: { value: 0 }, contrast: { value: 1.06 }, saturation: { value: 1.08 }, tint: { value: new THREE.Vector3(1.02, 1, .97) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform mat3 cmat; uniform float aberr; uniform float vig; uniform float grain; uniform float time; uniform float contrast; uniform float saturation; uniform vec3 tint; uniform float dark; uniform float style; uniform float still; uniform float ink; uniform vec3 inkA; uniform vec3 inkB; varying vec2 vUv;
    void main() { vec4 c = texture2D(tDiffuse, vUv);
      if (aberr > .0005) { vec2 d = (vUv - .5) * aberr; c.r = texture2D(tDiffuse, vUv + d).r; c.b = texture2D(tDiffuse, vUv - d).b; } // cores separadas nas bordas
      vec3 col = (c.rgb - .5) * contrast + .5;
      float l = dot(col, vec3(.299, .587, .114)); col = mix(vec3(l), col, saturation) * tint;
      col = cmat * col; // correção para daltonismo (identidade = sem mudança)
      if (style > .01) { // visual Aventura (estilo pintado, tipo Zelda BotW)
        float L = dot(col, vec3(.299, .587, .114));
        float band = (floor(L * 3.0) + smoothstep(.0, 1.0, fract(L * 3.0)) * .6 + .2) / 3.0; // 3 faixas de luz com borda macia
        col *= mix(1.0, band / max(L, .02), .35 * style);                                     // mistura só 35%: pintura, não desenho chapado
        float L2 = dot(col, vec3(.299, .587, .114));
        col = mix(vec3(L2), col, 1.0 + .22 * style);                                           // cores mais vivas
        col += (vec3(.06, .03, -.04) * smoothstep(.45, 1.0, L2) + vec3(-.035, .0, .055) * (1.0 - smoothstep(.0, .45, L2))) * style; // luz dourada, sombra azulada
      }
      { float ls = dot(col, vec3(.299, .587, .114)); col = mix(col, vec3(ls) * vec3(.72, .9, 1.3), still * .85); } // tempo parado: azulado e quase sem cor
      col *= mix(vec3(1.0), vec3(.5, .4, .48) * (1.0 + .5 * smoothstep(.6, 1.0, dot(col, vec3(.33)))), dark); // céu escurece; o que brilha continua brilhando
      if (ink > .5) { // quadro de impacto: cada pixel vira uma de duas cores pelo brilho (borda serrilhada de tinta)
        float l2 = dot(col, vec3(.299, .587, .114)), n = fract(sin(dot(floor(vUv * vec2(220., 124.)), vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(l2 > .8 + (n - .5) * .08 ? inkB : inkA, 1.0); return; }
      col *= mix(1.0, smoothstep(.95, .3, length((vUv - .5) * vec2(1.25, 1.0))), vig); // vinheta: bordas um pouco mais escuras
      col += (fract(sin(dot(vUv * 1000.0 + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * grain; // granulação de filme
      gl_FragColor = vec4(clamp(col, 0., 1.), c.a); }`
};
export let composer = null, bloom = null;
let handPass = null; // declarada antes do compositor (que é montado aqui mesmo, ao carregar o módulo)
let fxaa = null;
export const grade = new ShaderPass(GradeShader);
if (Q.bloom) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: level === 2 ? 4 : 0 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const hp = new RenderPass(handScene, handCam); hp.clear = false; hp.clearDepth = true; handPass = hp;
  composer.addPass(hp);
  // Higienização: o buffer é "meio float" (máximo ~65 mil). Muitas partículas de fogo somando luz
  // no mesmo pixel estouravam esse limite → virava infinito/NaN, e o bloom espalhava isso pela tela
  // inteira (o "escurecer" ao soltar magias em sequência). Aqui todo pixel inválido vira 0 e o
  // brilho é limitado a 48 — bem acima do que o olho distingue depois do tone mapping.
  // O truque (x < 48.0) é falso tanto para NaN quanto para infinito, então pega os dois sem isnan().
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      float safe(float x){ return x < 48.0 ? max(x, 0.0) : (x >= 48.0 ? 48.0 : 0.0); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(safe(c.r), safe(c.g), safe(c.b), 1.0); }`
  }));
  composer.addPass(bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .4, 2.6)); // limiar alto: só magia brilha
  composer.addPass(new OutputPass());
  composer.addPass(grade);
  if (Q.fxaa) { fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa); } // suaviza serrilhado sem custo de MSAA
}

const resizeHooks = [];
export const onResize = fn => resizeHooks.push(fn);
export function getRatio() { return ratio; }
export function setRatio(r) { ratio = r; renderer.setPixelRatio(r); resize(); }
export function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer?.setPixelRatio(ratio); composer?.setSize(innerWidth, innerHeight);
  fxaa?.material.uniforms.resolution.value.set(1 / (innerWidth * ratio), 1 / (innerHeight * ratio));
  for (const c of [camera, handCam]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
  resizeHooks.forEach(fn => fn(ratio));
}
addEventListener('resize', resize);
export const shadowCalm = { on: false, last: new THREE.Vector3(), lastY: 0 };
export function render() {
  // sombra: redesenhada a cada 2 quadros; com a câmera parada e nada se mexendo perto, a cada 6
  // (shadowCalm é ligado pelo laço principal). A sombra é um segundo desenho da cena inteira.
  if (renderer.shadowMap.enabled && shadowTick++ % (shadowCalm.on ? 6 : 2) === 0) renderer.shadowMap.needsUpdate = true;
  if (composer) { if (handPass) handPass.enabled = !S.intro && !S.cine; composer.render(); return; } // abertura: sem a mão 3D
  renderer.autoClear = true; renderer.render(scene, camera);
  if (!S.intro && !S.cine) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(handScene, handCam); }
  renderer.autoClear = true;
}
