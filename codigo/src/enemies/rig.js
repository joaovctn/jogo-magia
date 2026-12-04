// Esqueleto humanoide articulado (usado pelos inimigos e pelo mago do amigo no cooperativo).
// @imports-begin
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// @imports-end
//
// Por que um "rig" e não um modelo pronto: o jogo é um arquivo só, sem baixar modelos 3D.
// Então o corpo é montado com formas arredondadas (cápsulas, esferas e superfícies de revolução)
// presas numa hierarquia de "pivôs" — grupos que funcionam como articulações:
//
//   quadril ─► coxa ─► JOELHO ─► canela ─► pé
//   ombro   ─► braço ─► COTOVELO ─► antebraço ─► MÃO (onde a arma é presa)
//
// Girar o pivô do quadril leva a perna inteira junto; girar o joelho dobra só a canela.
// É exatamente como um esqueleto de animação de Unreal/Unity funciona, só que montado à mão.

// geometrias reaproveitadas: criar uma vez e compartilhar economiza memória de vídeo
const cache = new Map();
const geo = (key, make) => cache.get(key) || (cache.set(key, make()), cache.get(key));
// divisões baixas de propósito: um boneco ocupa poucos pixels na tela, e ~30 peças com 22×14 divisões
// davam ~16 mil triângulos por personagem (desenhados duas vezes: imagem e sombra). Com estes valores
// cai para menos da metade e a diferença não aparece nessa distância (o sombreamento suave esconde).
export const capsule = (r, len) => geo(`c${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 3, 9));
export const ball = (r) => geo(`b${r}`, () => new THREE.SphereGeometry(r, 12, 8));
// superfície de revolução: gira um perfil 2D em volta do eixo Y (bom para túnicas, capuzes, elmos)
export const lathe = (key, pts, seg = 14) => geo(`l${key}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));

// spec: { mats: { torso, arm, leg, boot, head, hand }, s, bulk, robe, hood, ... }
// helpers: { own, part } vindos de model() — own() clona material para piscar sozinho ao levar dano
export function humanoid(spec, helpers) {
  const { part } = helpers, s = spec.s || 1, b = spec.bulk || 1, m = spec.mats;
  const g = helpers.g;
  const piv = (parent, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };
  const hipY = .98 * s, shY = 1.6 * s;
  // --- tronco: pelve + peito (esfera achatada e cápsula larga), com leve inclinação para frente
  const torso = piv(g, 0, hipY, 0);
  part(ball(.2 * s * b), m.leg, 0, .02 * s, 0, torso).scale.set(1.15, .8, .85);
  const chest = part(capsule(.2 * s * b, .3 * s), m.torso, 0, .38 * s, 0, torso); chest.scale.set(1.18, 1, .78); chest.rotation.x = .05;
  part(capsule(.06 * s, .08 * s), m.head, 0, .64 * s, 0, torso); // pescoço
  // --- cabeça
  const head = piv(torso, 0, .82 * s, .01 * s);
  if (!spec.noHead) part(ball(.16 * s), m.head, 0, 0, 0, head).scale.set(.95, 1.08, 1);
  // --- pernas
  const legs = [], knees = [], feet = [];
  for (const side of [-1, 1]) {
    const hip = piv(g, side * .12 * s * b, hipY, 0);
    part(capsule(.085 * s * b, .3 * s), m.leg, 0, -.22 * s, 0, hip);
    const knee = piv(hip, 0, -.46 * s, 0);
    part(ball(.075 * s * b), m.leg, 0, 0, 0, knee); // joelho arredondado (esconde a emenda)
    part(capsule(.07 * s * b, .3 * s), m.leg, 0, -.21 * s, 0, knee);
    const foot = part(capsule(.06 * s, .14 * s), m.boot, 0, -.44 * s, .06 * s, knee); foot.rotation.x = Math.PI / 2; foot.scale.set(1.15, 1, .8);
    legs.push(hip); knees.push(knee); feet.push(foot);
  }
  // --- braços
  const arms = [], elbows = [], hands = [];
  for (const side of [-1, 1]) {
    const sh = piv(torso, side * .27 * s * b, shY - hipY, 0); // preso ao tronco: acompanha a respiração
    part(ball(.085 * s * b), m.torso, 0, 0, 0, sh); // ombro
    part(capsule(.062 * s * b, .22 * s), m.arm, 0, -.17 * s, 0, sh);
    const el = piv(sh, 0, -.34 * s, 0);
    part(ball(.058 * s * b), m.arm, 0, 0, 0, el);
    part(capsule(.055 * s * b, .2 * s), m.arm, 0, -.15 * s, 0, el);
    const hand = piv(el, 0, -.31 * s, .01 * s);
    part(ball(.06 * s), m.hand, 0, 0, 0, hand).scale.set(.9, 1.1, .75);
    arms.push(sh); elbows.push(el); hands.push(hand);
  }
  // túnica longa (xamã, necromante): saia em forma de sino que cobre as pernas
  if (spec.robe) {
    const r = spec.robe;
    part(lathe(`robe${s}${b}`, [[.17, .1], [.24, 0], [.32, -.35], [.42, -.75], [.47, -.98], [.44, -1]].map(([x, y]) => [x * s * b, y * s])), r, 0, hipY + .08 * s, 0);
  }
  // capuz (assassino, necromante, xamã): concha aberta na frente
  if (spec.hood) {
    const hd = part(new THREE.SphereGeometry(.2 * s, 20, 14, Math.PI * .15, Math.PI * 1.7, 0, Math.PI * .62), spec.hood, 0, .02 * s, -.01 * s, head);
    hd.rotation.y = Math.PI;
    part(lathe(`hoodtip${s}`, [[0, .28 * s], [.07 * s, .12 * s], [.16 * s, 0]], 14), spec.hood, 0, .05 * s, -.08 * s, head).rotation.x = -.5;
  }
  torso.userData.y0 = hipY; for (const L of legs) L.userData.y0 = hipY;
  return { torso, head, legs, knees, feet, arms, elbows, hands };
}

// pose por quadro: recebe a fase da caminhada e o quanto está andando (0..1)
// e dobra joelhos/cotovelos de forma coerente com o balanço das coxas e dos braços.
export function animateRig(e, sw, moving, dt) {
  const r = e.rig; if (!r) return;
  const k = Math.min(1, moving);
  for (let i = 0; i < 2; i++) {
    const thigh = r.legs[i].rotation.x;
    // o joelho dobra quando a perna vai para trás (fase de "recolher" o passo) + um pouco sempre
    r.knees[i].rotation.x = .08 + Math.max(0, thigh) * 1.25 * k + (r.crouch || 0) * 1.6;
  }
  if (e.swing <= 0) for (let i = 0; i < 2; i++) r.elbows[i].rotation.x = -(.25 + Math.max(0, -r.arms[i].rotation.x) * .7);
  else r.elbows[1].rotation.x = -.3; // braço do golpe estica
  // respiração e balanço do tronco ao andar
  const t = performance.now() / 1000 + (e.phase || 0);
  const drop = (r.crouch || 0) * .32; // agachado: quadril desce para os pés continuarem no chão
  for (const L of r.legs) L.position.y = L.userData.y0 - drop;
  r.torso.position.y = r.torso.userData.y0 - drop + Math.sin(t * 2.2) * .012 + Math.abs(sw) * .04 * k;
  r.torso.rotation.x = (r.crouch || 0) * .5;
  r.torso.rotation.y = sw * .12 * k;
  r.head.rotation.y = -sw * .1 * k;
  // reação ao golpe: tronco e cabeça jogados para trás, braços abrem
  if (e.hitT > 0) {
    e.hitT -= dt; const h = Math.max(0, e.hitT / .35);
    r.torso.rotation.x -= h * .65; r.head.rotation.x = -h * .45; r.arms[0].rotation.z = -h * .7; r.arms[1].rotation.z = h * .7; r.elbows[0].rotation.x = r.elbows[1].rotation.x = -h * .9;
  } else { r.head.rotation.x = 0; r.arms[0].rotation.z = r.arms[1].rotation.z = 0; }
  // defesa: braço do escudo sobe na frente do peito
  if (e.blockT > 0) { e.blockT -= dt; r.arms[0].rotation.x = -1.3; r.arms[0].rotation.y = .55; r.elbows[0].rotation.x = -1.15; }
  else r.arms[0].rotation.y = 0;
}

// ===== uma malha só: "skinning" =====
// Até aqui o boneco tem ~30 Meshes (cada uma = 1 chamada de desenho para a placa de vídeo).
// Aqui elas viram UMA SkinnedMesh: cada vértice é "colado" ao osso (articulação) que o carregava,
// os pedaços que usam o mesmo material são fundidos, e a placa de vídeo move cada vértice pela
// matriz do seu osso. Resultado: ~30 chamadas viram ~5 (uma por material), com a mesma animação —
// porque os ossos são os mesmos grupos que o código já gira (quadril, joelho, cotovelo...).
// keep: Meshes que precisam continuar soltas (ex.: a bolha do guardião, que pisca sozinha).
export function skinRig(g, rig, keep = []) {
  const bones = [g, rig.torso, rig.head, ...rig.legs, ...rig.knees, ...rig.arms, ...rig.elbows, ...rig.hands];
  const index = new Map(bones.map((b, i) => [b, i]));
  g.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M4 = new THREE.Matrix4();
  const byMat = new Map(), dead = [];
  g.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || keep.includes(o)) return;
    dead.push(o);
    if (!o.visible) return;
    let b = o.parent; while (b && !index.has(b)) b = b.parent;
    const bi = index.get(b) ?? 0;
    const geo = o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    geo.applyMatrix4(M4.multiplyMatrices(rootInv, o.matrixWorld)); // para o espaço do boneco (pose de repouso)
    const n = geo.attributes.position.count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).map((_, i) => i % 4 ? 0 : bi), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 ? 0 : 1), 4));
    geo.clearGroups();
    (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(geo);
  });
  for (const o of dead) o.parent.remove(o);
  const mats = [...byMat.keys()], parts = mats.map(m => { const list = byMat.get(m), one = mergeGeometries(list); list.forEach(x => x.dispose()); return one; });
  const geo = mergeGeometries(parts, true); parts.forEach(x => x.dispose());
  const mesh = new THREE.SkinnedMesh(geo, mats);
  mesh.castShadow = true;
  g.add(mesh); g.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones), g.matrixWorld);
  // recorte por visão: antes era frustumCulled = false (a esfera da pose de repouso não acompanha
  // braços e pernas animados), e TODO boneco era desenhado mesmo atrás da câmera. Agora uma esfera
  // fixa, 60% maior que a da pose de repouso, cobre qualquer pose: o three.js pula quem está fora
  // da câmera (e fora da área da sombra), sem recalcular nada por quadro.
  geo.computeBoundingSphere(); mesh.boundingSphere = geo.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.6;
  return mesh;
}
