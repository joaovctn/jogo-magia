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
  // Corpo feito por "torno" (LatheGeometry): desenhamos o perfil de meia baleia (raio ao longo do
  // comprimento) e o three.js gira esse perfil em volta do eixo, como um vaso no torno.
  // Antes eram esferas esticadas (as "4 bolas"); agora a cabeça é redonda e o corpo afina até a cauda.
  // Cor por vértice: dorso azul-escuro, barriga clara com as pregas (sulcos) da baleia-jubarte.
  const TOP = new THREE.Color('#2a3552'), BELLY = new THREE.Color('#71839f'), GROOVE = new THREE.Color('#4a5873');
  const paint = (geo, grooves) => {
    const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const k = THREE.MathUtils.smoothstep(-n.getY(i), .05, .7) * .9; // 0 no dorso, 1 na barriga
      c.copy(TOP).lerp(BELLY, k);
      if (grooves && k > .6 && p.getX(i) > 18 && Math.sin(Math.atan2(p.getZ(i), -p.getY(i)) * 30) > .55) c.lerp(GROOVE, .7);
      c.toArray(col, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
  };
  const lathe = (pts, seg = 28) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.rotateZ(-Math.PI / 2); g.scale(1, .82, 1); g.computeVertexNormals(); return g; };
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65, metalness: .05, emissive: '#0d1222', fog: false });
  const PROF = [[0, 52], [3.4, 51.7], [6.6, 50.8], [9.4, 48.6], [11.4, 45], [12.6, 38], [13, 28], [12, 17], [9.8, 7], [7.2, 0], [6.8, -1]]; // cabeça larga e arredondada (baleia, não peixe) // [raio, posição] — y alto = cabeça
  const radiusAt = x => { for (let i = 1; i < PROF.length; i++) if (x >= PROF[i][1]) { const [r0, y0] = PROF[i - 1], [r1, y1] = PROF[i]; return r1 + (r0 - r1) * (x - y1) / (y0 - y1); } return 6; };
  whale.add(new THREE.Mesh(paint(lathe(PROF.slice().reverse()), true), skin));
  // olhos
  const eyeM = new THREE.MeshBasicMaterial({ color: '#0b0f1a', fog: false });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.7, 10, 8), eyeM); e.position.set(43, -1.8, s * radiusAt(43) * .93); whale.add(e); }
  // nadadeiras: contorno 2D (Shape) com espessura (Extrude), deitado na horizontal
  const flat = (shape, depth = .7) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: .35, bevelThickness: .3, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -depth / 2); return g; };
  const finShape = new THREE.Shape(); finShape.moveTo(0, -2); finShape.bezierCurveTo(9, -3.8, 22, -2.6, 31, .2); finShape.bezierCurveTo(23, 3.4, 9, 3.4, 0, 2); // nadadeira longa da jubarte
  const finGeo = paint(flat(finShape).rotateX(-Math.PI / 2).rotateZ(-.35));
  whale.userData.fins = [];
  for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(35, -6, s * 10); piv.rotation.y = -s * 2.04; piv.add(new THREE.Mesh(finGeo, skin)); whale.add(piv); whale.userData.fins.push(piv); }
  const dorsal = new THREE.Shape(); dorsal.moveTo(3, 0); dorsal.quadraticCurveTo(0, 1, -2.4, 4.2); dorsal.quadraticCurveTo(-2.8, 1.6, -6, 0); dorsal.lineTo(3, 0);
  const dm = new THREE.Mesh(paint(flat(dorsal, .9)), skin); dm.position.set(12, radiusAt(12) * .8, 0); whale.add(dm);
  // cauda: pedúnculo (outro torno) + barbatana em forma de meia-lua. Fica num grupo que balança.
  const tail = new THREE.Group(); tail.position.set(1, 0, 0); whale.add(tail); whale.userData.tail = tail;
  tail.add(new THREE.Mesh(paint(lathe([[.4, -27], [1.8, -25], [3.6, -17], [5.4, -8], [7, 0], [7, 1.5], [0, 2]])), skin));
  const fluke = new THREE.Shape(); fluke.moveTo(1.5, 0);
  fluke.bezierCurveTo(0, 5, -3, 11, -8, 17); fluke.bezierCurveTo(-6.5, 10.5, -6.5, 4, -3.2, 0);
  fluke.bezierCurveTo(-6.5, -4, -6.5, -10.5, -8, -17); fluke.bezierCurveTo(-3, -11, 0, -5, 1.5, 0);
  const fl = new THREE.Mesh(paint(flat(fluke, .8).rotateX(-Math.PI / 2)), skin); fl.position.x = -26; tail.add(fl);
  // manchas que brilham (é uma baleia mágica): duas fileiras pelos lados
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(.7, 1.8, 2.6), fog: false });
  const dot = new THREE.SphereGeometry(.55, 8, 6);
  for (const s of [-1, 1]) for (let x = 6; x <= 40; x += 3.4) { const d = new THREE.Mesh(dot, glowM); const r = radiusAt(x); d.position.set(x, r * .25, s * r * .97); d.scale.setScalar(.7 + Math.sin(x) * .3); whale.add(d); }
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
    whale.userData.tail.rotation.z = Math.sin(now / 1100) * .3; // cauda sobe e desce (como baleia de verdade, não de lado)
    whale.userData.fins.forEach((f, i) => { f.rotation.x = Math.sin(now / 1500 + i * Math.PI) * .12; }); whale.rotation.z = Math.sin(now / 2600) * .06;
    if (u >= 1) { whale.visible = false; W.next = rand(180, 360); }
  }
}
export const skyLife = { whale, W }; // para testes
