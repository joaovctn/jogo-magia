// Mão do mago em malha contínua: dedos são tubos que seguem curvas suaves pelas
// @imports-begin
import { settings } from '../core/settings.js';
// @imports-end
// articulações, e a palma é uma forma "costurada" entre o pulso e os nós dos dedos.
import * as THREE from 'three';
import { S } from '../state.js';
import { V, UP, clamp, rv, rand } from '../core/util.js';
import { handScene, handCam } from '../core/engine.js';
import { TEX } from '../core/textures.js';
import { M } from '../core/materials.js';
import { Particles, FIRE0, FIRE1, ICE, ELEC, CUT } from '../fx/particles.js';

const key = new THREE.DirectionalLight('#fff2df', 2.6); key.position.set(4, 7, 6);
const rimL = new THREE.DirectionalLight('#a78bfa', 2); rimL.position.set(-6, 3, -5);
handScene.add(key, rimL, new THREE.HemisphereLight('#c7d8ff', '#3b2a1c', .6));

const ALONG = 18, AROUND = 12, PL = 12, PA = 20;
const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const WIDTH = [1, 1, 1.04, .96, .82];
const PROFILE = [[1.7, 1.45, 1.15, 1, .85], [1.15, 1.08, .98, .86, .76]]; // polegar e demais dedos
const NV = 5 * ALONG * AROUND + PL * PA;

const skin = new THREE.MeshPhysicalMaterial({
  vertexColors: true, roughness: .5, sheen: .6, sheenRoughness: .5, sheenColor: new THREE.Color('#ff8f70'),
  side: THREE.DoubleSide, clearcoat: .04, normalMap: TEX.skinN, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: .65
});
// "subsurface" barato: nas bordas (onde a normal fica de lado para a câmera) a pele ganha um
// brilho quente, como a luz que atravessa a orelha ou a ponta dos dedos contra o sol
skin.onBeforeCompile = sh => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);\n  totalEmissiveRadiance += vec3(.9, .32, .18) * rim * .22;');
};
const geo = new THREE.BufferGeometry();
const pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2), col = new Float32Array(NV * 3), idx = [];
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
// cores da pele (lineares): dorso, palma mais clara, nós e pontas mais avermelhados
const BASE = [.5, .24, .13], PALM = [.62, .34, .23], RED = [.55, .18, .12];
const setCol = (v, c) => col.set(c, v * 3);
const blend = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
function tubeIndices(base, rows, around) {
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < around; j++) {
    const a = base + i * around + j, b = base + i * around + (j + 1) % around;
    idx.push(a, b, a + around, b, b + around, a + around);
  }
}
for (let f = 0; f < 5; f++) {
  const base = f * ALONG * AROUND;
  tubeIndices(base, ALONG, AROUND);
  for (let i = 0; i < ALONG; i++) for (let j = 0; j < AROUND; j++) {
    const v = base + i * AROUND + j, t = i / (ALONG - 1), c = Math.cos(j / AROUND * Math.PI * 2);
    uv[v * 2] = j / AROUND; uv[v * 2 + 1] = t * 3;
    let k = c < -.2 ? PALM : BASE;
    for (const tj of [.25, .5, .75]) k = blend(k, RED, Math.exp(-(((t - tj) / .045) ** 2)) * (c > 0 ? .55 : .15));
    if (t > .86) k = blend(k, RED, .35);
    setCol(v, k);
  }
}
const pBase = 5 * ALONG * AROUND;
tubeIndices(pBase, PL, PA);
for (let i = 0; i < PL; i++) for (let j = 0; j < PA; j++) {
  const v = pBase + i * PA + j, s = Math.sin(j / PA * Math.PI * 2);
  uv[v * 2] = j / PA; uv[v * 2 + 1] = i / PL * 2;
  setCol(v, s < -.3 ? PALM : BASE);
}
geo.setIndex(idx);

export const avatar = new THREE.Group(); avatar.visible = false; handScene.add(avatar);
const skinMesh = new THREE.Mesh(geo, skin); skinMesh.frustumCulled = false; avatar.add(skinMesh);
const sphereG = new THREE.SphereGeometry(1, 16, 10);
const nailMat = new THREE.MeshPhysicalMaterial({ color: '#efc8b8', roughness: .2, clearcoat: 1, envMapIntensity: .8 });
const nails = new THREE.InstancedMesh(sphereG, nailMat, 5); nails.frustumCulled = false; avatar.add(nails);
const leather = new THREE.MeshStandardMaterial({ map: TEX.leather, bumpMap: TEX.leather, bumpScale: 3, roughness: .7 });
const cloth = new THREE.MeshStandardMaterial({ map: TEX.cloth, roughness: .95 });
const runeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .8, 4) });
const mk = (g, m) => { const me = new THREE.Mesh(g, m); avatar.add(me); return me; };
const bracer = mk(new THREE.CylinderGeometry(1.12, 1, 1, 24, 1, true), leather);
const sleeve = mk(new THREE.CylinderGeometry(1, 1.25, 1, 24, 1, true), cloth);
const torusG = new THREE.TorusGeometry(1, .11, 10, 32);
const ringMat = M.gold.clone(); // trocado pelo anel equipado (gear.js)
const rings = [mk(torusG, ringMat), mk(torusG, ringMat), mk(new THREE.TorusGeometry(1, .06, 8, 32), runeMat)];
const gem = mk(new THREE.OctahedronGeometry(1), runeMat);
const orbMat = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const orb = new THREE.Mesh(sphereG, orbMat); orb.visible = false; handScene.add(orb);
const shieldOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, .6), wireframe: true, transparent: true, blending: THREE.AdditiveBlending }));
shieldOrb.visible = false; handScene.add(shieldOrb);
export const handFx = new Particles(500, true, handScene, TEX.dot);

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _p = V(), T = V(), B = V(), SD = V(), P = V();
function stretch(mesh, a, b, thick) {
  const dir = b.clone().sub(a), len = dir.length();
  _q.setFromUnitVectors(UP, dir.divideScalar(len || 1));
  mesh.position.copy(a).lerp(b, .5); mesh.quaternion.copy(_q); mesh.scale.set(thick, len, thick);
}
function orient(mesh, at, axis, r) { mesh.position.copy(at); mesh.quaternion.setFromUnitVectors(V(0, 0, 1), axis); mesh.scale.setScalar(r); }
function zig(a, b, segs, j) { const out = []; for (let i = 0; i <= segs; i++) { const p = a.clone().lerp(b, i / segs); if (i && i < segs) p.add(V(rv(j), rv(j), rv(j))); out.push(p); } return out; }
// Halo na palma (cresce enquanto você segura o gesto) e um anel que "estoura" quando o gesto
// é reconhecido. É o retorno visual de "entendi, essa é a magia X" antes de ela sair.
const haloMat = new THREE.SpriteMaterial({ map: TEX.dot, color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
const halo = new THREE.Sprite(haloMat); halo.visible = false; halo.renderOrder = 4; handScene.add(halo);
const popMat = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
const pop = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48), popMat); pop.visible = false; pop.renderOrder = 4; handScene.add(pop);
let lastG = 'none', gT = 0, popT = 0;
const AURA = { pinch: [.3, 2.4, 3.2], fist: [4.5, 1.5, .3], open: [1.4, 2.8, 3.8], bolt: [1.6, 1.6, 4.5], point: [2.5, 2.2, 1], thumb: [4, 3, .8], horns: [1.2, 3, 4.5], three: [3, 1.2, 4], none: [1.4, .7, 3] };
let fade = 0;

// Cada mão desenhada é um "rig": malha da pele, unhas, bracelete, manga e anéis.
// A segunda mão é uma cópia (mesma geometria inicial e materiais) com a manga vindo do outro lado.
function makeRig(av, g, nl, parts) { return { avatar: av, geo: g, pos: g.attributes.position.array, nails: nl, ...parts, shown: Array.from({ length: 21 }, () => V()), target: Array.from({ length: 21 }, () => V()), curves: FINGERS.map(() => new THREE.CatmullRomCurve3([V(), V(), V(), V(), V()], false, 'centripetal')), fade: 0 }; }
const rigA = makeRig(avatar, geo, nails, { bracer, sleeve, rings, gem });
const avatar2 = new THREE.Group(); avatar2.visible = false; handScene.add(avatar2);
const geo2 = geo.clone(); { const m = new THREE.Mesh(geo2, skin); m.frustumCulled = false; avatar2.add(m); }
const nails2 = nails.clone(); avatar2.add(nails2);
const cl = m => { const c = m.clone(); avatar2.add(c); return c; };
const rigB = makeRig(avatar2, geo2, nails2, { bracer: cl(bracer), sleeve: cl(sleeve), rings: rings.map(cl), gem: cl(gem) });
function poseRig(R, hand, dt, now, primary) {
  const { avatar, geo, pos, nails, bracer, sleeve, rings, gem, shown, target, curves } = R;
  const DEPTH = 10, tan = Math.tan(THREE.MathUtils.degToRad(handCam.fov / 2));
  hand.pts.forEach((p, i) => { const d = DEPTH + (hand.depth ? hand.depth[i] : 0) * 9; target[i].set((p.x / innerWidth * 2 - 1) * tan * handCam.aspect * d, (1 - p.y / innerHeight * 2) * tan * d, -d); });
  const k = avatar.visible ? 1 - Math.pow(1e-6, dt) : 1; // suavização exponencial
  shown.forEach((p, i) => p.lerp(target[i], k));
  avatar.visible = true;
  const Sx = shown, r = Math.max(Sx[0].distanceTo(Sx[9]) * .1, Sx[5].distanceTo(Sx[17]) * .15);
  // costas da mão: o lado virado para o jogador (a palma aponta para a webcam)
  const back = Sx[5].clone().sub(Sx[0]).cross(Sx[17].clone().sub(Sx[0])).normalize();
  if (back.z < 0) back.negate();
  // ---------- dedos ----------
  FINGERS.forEach((ids, f) => {
    const cv = curves[f], pts = cv.points, prof = PROFILE[f ? 1 : 0];
    if (f === 0) pts[0].copy(Sx[0]).lerp(Sx[1], .35); else pts[0].copy(Sx[ids[0]]).lerp(Sx[0], .32);
    for (let i = 0; i < 4; i++) pts[i + 1].copy(Sx[ids[i]]);
    const side = Sx[5].clone().sub(Sx[17]).normalize();
    const ref = f === 0 ? back.clone().lerp(side, .65).normalize() : back;
    for (let i = 0; i < ALONG; i++) {
      const t = i / (ALONG - 1), seg = t * 4, s0 = Math.min(3, Math.floor(seg)), fr = seg - s0;
      let rad = r * WIDTH[f] * (prof[s0] + (prof[s0 + 1] - prof[s0]) * fr);
      if (t > .88) rad *= Math.sqrt(Math.max(0, 1 - ((t - .88) / .12) ** 2)); // ponta arredondada
      cv.getPoint(t, P); cv.getTangent(t, T);
      B.copy(ref).addScaledVector(T, -ref.dot(T)).normalize(); SD.crossVectors(T, B);
      for (let j = 0; j < AROUND; j++) {
        const a = j / AROUND * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const pad = c < 0 && t > .7 ? 1.08 : 1; // polpa do dedo um pouco mais cheia
        const v = (f * ALONG * AROUND + i * AROUND + j) * 3;
        pos[v] = P.x + B.x * c * rad * .9 * pad + SD.x * s * rad * 1.06;
        pos[v + 1] = P.y + B.y * c * rad * .9 * pad + SD.y * s * rad * 1.06;
        pos[v + 2] = P.z + B.z * c * rad * .9 * pad + SD.z * s * rad * 1.06;
      }
      if (i === ALONG - 3) { // unha: no dorso, perto da ponta
        _q.setFromRotationMatrix(_m.makeBasis(SD, B, T));
        nails.setMatrixAt(f, _m.compose(_p.copy(P).addScaledVector(B, rad * .78), _q, _s.set(rad * .8, rad * .22, rad * 1.05)));
      }
    }
  });
  // ---------- palma ----------
  const kc = V().add(Sx[5]).add(Sx[9]).add(Sx[13]).add(Sx[17]).multiplyScalar(.25);
  const A = kc.clone().sub(Sx[0]).normalize(), L = Sx[5].clone().sub(Sx[17]).normalize();
  const flip = A.clone().cross(L).dot(back) < 0 ? -1 : 1; // mantém as faces viradas para fora
  const span = Sx[5].distanceTo(Sx[17]);
  for (let i = 0; i < PL; i++) {
    const t = i / (PL - 3), close = i >= PL - 2 ? (i === PL - 2 ? .7 : .25) : 1; // dois anéis finais fecham a ponta
    const c = Sx[0].clone().lerp(kc, Math.min(t, 1.06));
    const w = span * (.42 + .2 * Math.min(1, t)) * close, th = r * (1 + .3 * Math.sin(Math.min(1, t) * Math.PI)) * close;
    for (let j = 0; j < PA; j++) {
      const a = j / PA * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a) * flip;
      const X = Math.sign(ca) * Math.abs(ca) ** .6 * w, Y = Math.sign(sa) * Math.abs(sa) ** .8 * th; // seção achatada e arredondada
      const v = (pBase + i * PA + j) * 3;
      pos[v] = c.x + L.x * X + back.x * Y; pos[v + 1] = c.y + L.y * X + back.y * Y; pos[v + 2] = c.z + L.z * X + back.z * Y;
    }
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
  nails.instanceMatrix.needsUpdate = true;
  // ---------- braço ----------
  const elbow = V(tan * handCam.aspect * 10 * ((settings.left ? -1 : 1) * (primary ? 1 : -1)), -tan * 19, -10), arm = elbow.clone().sub(Sx[0]).normalize();
  const w0 = Sx[0].clone().addScaledVector(arm, r * .6), w1 = Sx[0].clone().addScaledVector(arm, r * 7.5);
  stretch(bracer, w0, w1, r * 2.3); stretch(sleeve, w1.clone().addScaledVector(arm, -r * .4), elbow, r * 2.9);
  orient(rings[0], w0.clone().addScaledVector(arm, r * .3), arm, r * 2.45);
  orient(rings[1], w1.clone().addScaledVector(arm, -r * .5), arm, r * 2.7);
  orient(rings[2], Sx[0].clone().addScaledVector(arm, r * 4), arm, r * 2.5);
  gem.position.copy(Sx[0]).addScaledVector(arm, r * 2.5).add(V(0, 0, r * 2.3)); gem.scale.setScalar(r * .55); gem.rotation.y = now / 600;
  return { Sx, r };
}
export function updateHand(dt, now) {
  const hand = S.hand;
  fade = clamp(fade + (hand ? dt : -dt) * 6, 0, 1);
  // segunda mão: aparece quando a câmera vê as duas
  if (S.hand2) { poseRig(rigB, S.hand2, dt, now, false); const h2 = rigB.shown; for (const i of [4, 8, 12, 16, 20]) if (Math.random() < .5) handFx.add(h2[i].x, h2[i].y, h2[i].z, 0, .2, 0, .4, .25, .05, [.8, 2.4, 3.6], [.2, .6, 1], 1, 0, 0); }
  else avatar2.visible = false;
  if (!hand) { if (fade <= 0) avatar.visible = orb.visible = shieldOrb.visible = halo.visible = pop.visible = false; handFx.update(dt); return; }
  const { Sx, r } = poseRig(rigA, hand, dt, now, true);
  // ---------- brilho e efeitos de cada gesto ----------
  const g = hand.gesture, aura = AURA[g] || AURA.none, pulse = 1 + Math.sin(now / 160) * .25;
  runeMat.color.setRGB(aura[0] * pulse, aura[1] * pulse, aura[2] * pulse);
  skin.emissive.setRGB(aura[0] * .015, aura[1] * .015, aura[2] * .015);
  orb.visible = shieldOrb.visible = false;
  const palmC = V(); [0, 5, 9, 13, 17].forEach(i => palmC.add(Sx[i])); palmC.divideScalar(5);
  if (g !== lastG) { // gesto novo reconhecido: estoura o anel + faíscas na cor da magia
    lastG = g; gT = 0;
    if (g !== 'none') { popT = .35; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; handFx.add(palmC.x, palmC.y, palmC.z, Math.cos(a) * r * 9, Math.sin(a) * r * 9, 0, .35, r * .9, r * .1, aura.map(c => c * .8), [.2, .2, .6], 1, 3, 0); } }
  }
  gT += dt;
  const hold = Math.min(gT / 1.2, 1); // 0 → 1 em 1,2 s segurando o gesto
  halo.visible = g !== 'none'; halo.position.copy(palmC); halo.scale.setScalar(r * (4 + hold * 4) * (1 + Math.sin(now / 90) * .05));
  haloMat.color.setRGB(aura[0] * .16, aura[1] * .16, aura[2] * .16); haloMat.opacity = .35 + hold * .45;
  popT = Math.max(0, popT - dt); pop.visible = popT > 0;
  if (pop.visible) { const k = 1 - popT / .35; pop.position.copy(palmC); pop.scale.setScalar(r * (1.5 + k * 6)); popMat.color.setRGB(aura[0] * (1 - k), aura[1] * (1 - k), aura[2] * (1 - k)); }
  if (g === 'pinch') {
    const p = Sx[4].clone().lerp(Sx[8], .5), held = !!S.held;
    orb.visible = true; orb.position.copy(p); orb.scale.setScalar(r * (held ? 1.2 : .7) * (1 + Math.sin(now / 60) * .12));
    held ? orbMat.color.setRGB(3, 1.2, 5) : orbMat.color.setRGB(1, 4, 6);
    for (let i = 0; i < 3; i++) handFx.add(p.x + rv(r * .3), p.y + rv(r * .3), p.z + rv(r * .3), rv(r * 2), rv(r * 2), rv(r * 2), rand(.25, .5), r * 1.2, r * .2, held ? [2, .8, 4] : CUT, [.4, 1.5, 2], 1, 1, 0);
  } else if (g === 'fist') {
    const charge = clamp(S.fistTime / .7, 0, 1), p = palmC.clone().add(V(0, r * 1.5, -r * 2));
    orb.visible = true; orb.position.copy(p); orb.scale.setScalar(r * (1 + charge * 2.6) * (1 + Math.sin(now / 50) * .06)); orbMat.color.setRGB(5, 1.8, .4);
    for (let i = 0; i < 4; i++) { const a = rand(0, 7), d = r * (1.5 + charge * 3); handFx.add(p.x + Math.cos(a) * d, p.y + rv(d), p.z + Math.sin(a) * d, -Math.cos(a) * d * 2, r * 3, -Math.sin(a) * d * 2, .5, r * 1.6, r * .4, FIRE0, FIRE1, 1, 1, -r * 4); }
  } else if (g === 'open') {
    for (const i of [8, 12, 16, 20]) handFx.add(Sx[i].x, Sx[i].y, Sx[i].z, rv(r), rv(r) + r, -r * 2, rand(.6, 1.2), r * .9, r * .1, ICE.map(c => c * .6), [.4, .8, 1.2], 1, .5, 0);
  } else if (g === 'bolt') {
    const ext = (t, b) => Sx[t].clone().add(Sx[t].clone().sub(Sx[b]).multiplyScalar(1.6));
    for (const [a, b] of [[Sx[8], Sx[12]], [Sx[8], ext(8, 7)], [Sx[12], ext(12, 11)]]) zig(a, b, 8, r * .8).forEach(p => handFx.add(p.x, p.y, p.z, 0, 0, 0, .07, r * .55, r * .4, ELEC, ELEC, 1, 0, 0));
  } else if (g === 'thumb') {
    shieldOrb.visible = true; shieldOrb.position.copy(palmC); shieldOrb.scale.setScalar(r * 4); shieldOrb.rotation.y = now / 400; shieldOrb.rotation.x = now / 700;
  } else if (g === 'horns') {
    for (const i of [8, 20]) for (let n = 0; n < 2; n++) handFx.add(Sx[i].x, Sx[i].y, Sx[i].z, rv(r), rv(r), -r * 6, rand(.4, .8), r * 1.1, r * .3, ICE, [.6, 1.2, 2], 1, .2, 0);
  } else if (g === 'three') {
    for (const i of [8, 12, 16]) handFx.add(Sx[i].x, Sx[i].y, Sx[i].z, rv(r * .5), r * 2, rv(r * .5), .5, r * .8, r * .1, [3, 1.2, 4], [.6, .2, 1], 1, 1, 0);
  } else if (Math.random() < .3) handFx.add(Sx[9].x, Sx[9].y, Sx[9].z, rv(r), rv(r), rv(r), 1, r * .5, r * .1, [1.2, .6, 3], [.3, .2, .8], 1, 1, 0);
  handFx.update(dt);
}

export const handMats = { cloth, rune: runeMat, ring: ringMat }; // o visual do mago troca as cores destes materiais
