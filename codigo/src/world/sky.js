// Céu vivo: aurora boreal à noite e uma baleia celeste que cruza o céu de vez em quando.
// @imports-begin
import * as THREE from 'three';
import { scene } from '../core/engine.js';
import { rand } from '../core/math.js';
import { V } from '../core/util.js';
import { day } from '../core/daynight.js';
import { S, player } from '../state.js';
// @imports-end
// Ninguém precisa disto para jogar — é o que faz a pessoa parar e olhar.
// Aurora: faixas longas e curvas lá no norte, com um shader de listras verticais que ondulam no
//   tempo; soma luz (aditivo) e ignora a neblina, então aparece de longe. Só de noite.
// Baleia: corpo de elipsoides escuros com pintas que brilham; cruza o céu alto, longe de você,
//   a cada 3 a 6 minutos, batendo a cauda devagar. Também ignora a neblina (silhueta no céu).

const auroraMat = new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, a: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  vertexShader: `uniform float t; varying vec2 vU; void main(){ vU = uv; vec3 p = position; p.z += sin(p.x * .006 + t * .25) * 60.0 + sin(p.x * .017 - t * .4) * 18.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
  fragmentShader: `uniform float t, a; varying vec2 vU;
    void main(){
      float rays = .55 + .45 * sin(vU.x * 140.0 + t * 1.3) * sin(vU.x * 37.0 - t * .7);   // listras verticais
      float fade = smoothstep(0.0, .25, vU.y) * (1.0 - smoothstep(.45, 1.0, vU.y));      // some em cima e embaixo
      float edge = smoothstep(0.0, .08, vU.x) * (1.0 - smoothstep(.92, 1.0, vU.x));
      vec3 c = mix(vec3(.1, 1.0, .45), vec3(.65, .25, 1.0), smoothstep(.35, .95, vU.y));   // verde embaixo, roxo em cima
      gl_FragColor = vec4(c * rays * fade * edge * a * .9, 1.0);
    }`
});
const aurora = new THREE.Group();
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1400, 260, 90, 1), auroraMat);
  m.position.set(-500 + i * 450, 330 + i * 30, -1500 - i * 120); m.rotation.y = (i - 1) * .35; aurora.add(m);
}
aurora.visible = false; scene.add(aurora);

// baleia celeste
const whale = new THREE.Group(); whale.visible = false;
{
  const skin = new THREE.MeshBasicMaterial({ color: '#2c3550', fog: false, transparent: true, opacity: .92 });
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(.6, 1.4, 2.2), fog: false });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), skin); body.scale.set(34, 11, 12); whale.add(body);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), skin); f.scale.set(14, 1.2, 5); f.position.set(6, -4, s * 13); f.rotation.y = s * .5; f.rotation.x = s * .3; whale.add(f); }
  const tail = new THREE.Group(); tail.position.set(-32, 0, 0); whale.add(tail); whale.userData.tail = tail;
  const tb = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), skin); tb.scale.set(14, 5, 6); tb.position.x = -10; tail.add(tb);
  const fl = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), skin); fl.scale.set(5, 1, 16); fl.position.x = -22; tail.add(fl);
  for (let i = 0; i < 14; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.9, 8, 6), glowM); d.position.set(rand(-26, 24), rand(2, 9), rand(-9, 9)); whale.add(d); }
}
scene.add(whale);
const W = { next: rand(60, 120), t: 0, dur: 0, from: V(), to: V() };
export function updateSky(dt, now) {
  // aurora: de noite (e mais forte nos Picos Gelados, que ficam no norte)
  const want = day.night > .55 ? (player.z < -200 ? 1 : .6) : 0;
  auroraMat.uniforms.a.value += (want - auroraMat.uniforms.a.value) * Math.min(1, dt * .3);
  aurora.visible = auroraMat.uniforms.a.value > .02;
  if (aurora.visible) { auroraMat.uniforms.t.value = now / 1000; aurora.position.set(player.x * .9, 0, player.z * .9); } // acompanha você: sempre no horizonte norte
  // baleia: atravessa o céu de vez em quando (não aparece na masmorra)
  if (!whale.visible && (W.next -= dt) <= 0 && !S.dungeon && day.night < .45) { // de dia/entardecer: silhueta escura contra o céu claro
    const a = rand(0, Math.PI * 2), side = V(Math.cos(a), 0, Math.sin(a)), dir = V(-side.z, 0, side.x);
    const c = V(player.x, 0, player.z).addScaledVector(side, rand(380, 560));
    W.from.copy(c).addScaledVector(dir, -900).setY(rand(230, 300)); W.to.copy(c).addScaledVector(dir, 900).setY(W.from.y + rand(-30, 30));
    W.t = 0; W.dur = rand(80, 110); whale.visible = true; whale.rotation.y = Math.atan2(-dir.z, dir.x);
  }
  if (whale.visible) {
    W.t += dt; const u = W.t / W.dur;
    whale.position.lerpVectors(W.from, W.to, u); whale.position.y += Math.sin(now / 3000) * 6;
    whale.userData.tail.rotation.z = Math.sin(now / 1100) * .35; whale.rotation.z = Math.sin(now / 2600) * .06;
    if (u >= 1) { whale.visible = false; W.next = rand(180, 360); }
  }
}
export const skyLife = { whale, W }; // para testes
