// Esqueleto humanoide articulado (usado pelos inimigos e pelo mago do amigo no cooperativo).
// @imports-begin
import * as THREE from 'three';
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
export const capsule = (r, len) => geo(`c${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14));
export const ball = (r) => geo(`b${r}`, () => new THREE.SphereGeometry(r, 22, 14));
// superfície de revolução: gira um perfil 2D em volta do eixo Y (bom para túnicas, capuzes, elmos)
export const lathe = (key, pts, seg = 24) => geo(`l${key}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));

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
    r.feet[i].rotation.x = Math.PI / 2 - Math.max(0, thigh) * .5 * k;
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
}
