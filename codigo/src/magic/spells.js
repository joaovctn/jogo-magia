// Magias: registro, mana, recarga, entrada pela mão e todos os efeitos ativos
// @imports-begin
import * as THREE from 'three';
import { M, std } from '../core/materials.js';
import { TEX } from '../core/textures.js';
import { camera, scene } from '../core/engine.js';
import { UP, V, d2, distXZ, prune } from '../core/util.js';
import { clamp, lerp, rand, rv } from '../core/math.js';
import { bolts, crescents, cutGroup, emitters, hitThings, meteors, shatter, throwDebris, topple, waves } from '../fx/destruction.js';
import { nz, sound } from '../core/audio.js';
import { CUT, ELEC, ICE, SPARK, dust, fire, flashLight, glow, meteorLight, smk, smoke, sparks } from '../fx/particles.js';
import { S, mods, player, stats } from '../state.js';
import { carve, flagAt, heightAt } from '../world/terrain.js';
import { claim, effR, near, pushOut } from '../world/things.js';
import { damageEnemy, enemies, hitKind, hurtArea, killEnemy } from '../enemies/enemies.js';
import { scare, sheep } from '../world/life.js';
import { damagePlayer, keys } from '../player.js';
import { groundY } from '../world/buildings.js';
import { aimPoint, assist, groundHit, rayAt, reticle, screenPick, segDist2D, toScreen } from '../aim.js';
import { EDGE, F_WATER, WATER } from '../world/mapdata.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spellPop, vibrate } from '../ui/feedback.js';
import { ignite, igniteArea, mark } from '../world/extras.js';
import { stat } from '../meta/stats.js';
import { beam, embers, frostMark, implode, punch, shockRing, spike } from '../fx/spellfx.js';
import { closedness, recognize } from './runes.js';
import { elemMul, react } from './elements.js';
import { banner, popNumber } from '../ui/hud.js';
import { track } from '../meta/telemetry.js';
import { shareCast } from '../net/coop.js';
import { recCombo } from '../meta/replay.js';
import { toast } from '../meta/achievements.js';
import { mCast, match } from '../meta/matchstats.js';
import { UNLOCKS, isLocked } from '../meta/grimoire.js';
import { ALTS, altOf, castBlackHole, castClone, castEmbers, castIceWall, castPhoenix, castPrison, castTempest, castTotem, fireCombos } from './alts.js';
import { bigHit, chargeSet, chargeStart, chargeStop, impact, runeBurst } from '../fx/impact.js';
import { castTimeStop, storeCut, timeStop } from './timestop.js';
import { updateHorizon } from './horizon.js';
import { settings } from '../core/settings.js';
import { summonGolem } from './golem.js';
import { learned, lockedMsg } from '../world/ancient.js';
import { slashGuard } from '../enemies/variety.js';
import { weatherFreeze } from '../core/weatherfx.js';
import { iceAt } from '../fx/icefloor.js';
import { awaken, countCast, cutScar, elementHand, masteryCd, masteryCost, perfectCut } from './power.js';
import { learn } from '../meta/book.js';
import { lastSlash, noteElement } from './combat2.js';
import { areaHit } from '../world/dungeon2.js';
// @imports-end
// @exported
export const meteorGeo = new THREE.DodecahedronGeometry(1, 1);
export const meteorCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .7, .12), transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false });
// cauda: cone aberto com degradê (branco-amarelo na pedra, vermelho e transparente no fim)
export const tailGeo = new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, .5, 0); // base larga na pedra, ponta lá atrás
export const tailMat = new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform float time; varying vec2 vUv; void main(){ float t = 1.0 - vUv.y; float n = .75 + .25 * sin(vUv.x * 40.0 + time * 30.0 + t * 12.0); vec3 c = mix(vec3(3.0, .5, .05), vec3(6.0, 4.5, 1.8), t); gl_FragColor = vec4(c * n * pow(t, 1.4), 1.0); }',
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
});
export const meteorMat = std({ color: '#2b1a12', map: TEX.lava, emissive: new THREE.Color(3.5, 1.2, .25), emissiveMap: TEX.lava, roughness: .9 });
export function launchMeteor(target) {
  const rock = new THREE.Mesh(meteorGeo, meteorMat); rock.scale.setScalar(5);
  const start = camera.position.clone().lerp(target, .25).add(V(rv(40), 170, rv(40)));
  rock.position.copy(start); scene.add(rock);
  const core = new THREE.Mesh(meteorGeo, meteorCore); core.scale.setScalar(1.18); rock.add(core); // casca de calor em volta da pedra
  const tail = new THREE.Mesh(tailGeo, tailMat.clone()); scene.add(tail);
  meteors.push({ rock, tail, target: target.clone(), v: target.clone().sub(start).divideScalar(1.4 * (window.__fxSlow || 1)) });
  shockRing(target, [4, .6, .2], 22, 4, 1.4, .4); // aviso no chão: o anel fecha até o ponto do impacto
  sound.meteor(); impact.darkT = Math.max(impact.darkT, 1.5); // o céu escurece enquanto ele cai
}
// marca o elemento da magia enquanto ela causa dano (elementais leem isso) e sempre desmarca
export function withKind(k, fn) { const prev = hitKind.k; hitKind.k = k; try { return fn(); } finally { hitKind.k = prev; } }
export const explode = p => withKind('fire', () => { // meteoro = fogo
  const mult = fireCombos(p); // parede de gelo perto → névoa; dentro do buraco negro → supernova (dano ×2)
  mods.dmg *= mult; try { explodeCore(p); } finally { mods.dmg /= mult; }
});
function explodeCore(p) {
  flashLight(p.clone().add(V(0, 8, 0)), '#ffb066', 2200, 1.2); S.screenFlash = .55; S.shake = 2.8;
  shockRing(p, [6, 5, 4], 2, 70, .5); shockRing(p, [5, 1.6, .4], 2, 38, 1.3); beam(p, [6, 2.2, .6], 90, 7, .9); embers(p, 60, 8); punch(.014, 1.1);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; spike(p.x + Math.cos(a) * 9, p.z + Math.sin(a) * 9, rand(.8, 1.4), .6); }
  fire(p, 80, 5, 16, 3.5, 1.3); fire(p.clone().add(V(0, 6, 0)), 30, 3, 6, 4, 2.2);
  for (let i = 0; i < 40; i++) glow.add(p.x, p.y + 2, p.z, rv(30), rand(5, 35), rv(30), rand(1, 2.2), .6, .2, SPARK, [2, .4, .1], 1, .3, 14);
  smoke(p.clone().add(V(0, 4, 0)), 55, 9, 6, 7, .09); dust(p, 25, 14, 4);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2, .5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  ring.position.copy(p).add(V(0, .5, 0)); scene.add(ring);
  waves.push({ ring, center: p.clone(), r: 1, prev: -100, max: 45, speed: 70, dome: null, hits: false });
  carve([{ x: p.x, z: p.z, r: 13, depth: 5, burn: 1 }]);
  mark(p, 9, mods.craterBurn ? 40 : 16); igniteArea(p, 16, mods.craterBurn ? 22 : 10); // brasa na cratera e fogo na grama em volta
  for (const e of enemies) if (e.alive && distXZ(e.pos, p) < 14 + e.radius) react(e, 'fire', p);
  for (const t of near(p.x, p.z, 30)) {
    if (t.dead) continue;
    const d = distXZ(t.pos, p) - effR(t);
    if (d < 16) shatter(t, p, 1.4, Math.random() < .4);
    else if (d < 28) t.kind === 'tree' ? topple(t, p) : ((t.hp -= 2) <= 0 && shatter(t, p, 1));
  }
  withKind('fire', () => hurtArea(p, 18, 14 * mods.dmg, 26, true)); scare(p, 80);
  if (distXZ(player, p) < 10) damagePlayer(15);
  for (let i = 0; i < 6; i++) emitters.push({ p: p.clone().add(V(rv(11), 0, rv(11))), life: rand(5, 10), spread: 2.5 });
  sound.boom(p);
  bigHit(V(p.x, groundY(p.x, p.z) + .2, p.z), 1, { ground: true, size: 34, colors: ['#3b0d0a', '#ffd38a'], runeColor: [2.2, .9, .25], sound: false });
}
export const domeMat = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(2, 5, 7) }, opacity: { value: 1 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 color; uniform float opacity; varying vec3 vN; varying vec3 vV;
    void main() { float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(color * f * opacity, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
});
export function shockwave() {
  const center = V(player.x, groundY(player.x, player.z), player.z);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), domeMat.clone());
  dome.position.copy(center); scene.add(dome);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 6, 128).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 4, 6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  ring.position.copy(center).add(V(0, .6, 0)); scene.add(ring);
  waves.push({ ring, dome, center, r: 0, prev: -100, max: 85, speed: 60, hits: true });
  S.shake = 1.2; S.screenFlash = .3; scare(center, 100); sound.wave();
  shockRing(center, [3, 5.5, 7], 4, 90, 1.1, .35); shockRing(center, [1.5, 2.2, 3], 3, 50, .7, .2); punch(.012, .8);
}
export const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 8, 14), fog: false });
export const boltHalo = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, .7, 2.2), transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
export function zigzag(from, to, segs, jitter) {
  const pts = [];
  for (let i = 0; i <= segs; i++) { const t = i / segs, p = from.clone().lerp(to, t); if (i > 0 && i < segs) { const j = jitter * Math.sin(t * Math.PI); p.x += rv(j); p.z += rv(j); p.y += rv(j * .3); } pts.push(p); }
  return pts;
}
export const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), pts.length * 3, r, 5, false);
export function strike(target) {
  const top = target.clone().add(V(rv(18), 80, rv(18))), main = zigzag(top, target, 16, 8), geos = [tube(main, .35)];
  for (let b = 0; b < 3; b++) { const s = main[rand(3, 11) | 0]; geos.push(tube(zigzag(s, s.clone().add(V(rv(16), -rand(10, 24), rv(16))), 7, 3), .14)); }
  const mesh = new THREE.Mesh(mergeGeometries(geos), boltMat); geos.forEach(g => g.dispose());
  const halo = new THREE.Mesh(tube(main, 1.6), boltHalo); mesh.add(halo); // brilho largo em volta do núcleo
  scene.add(mesh); bolts.push({ mesh, life: .24 * (window.__fxSlow || 1), flicker: true }); // __fxSlow: só para fotografar nos testes
  for (let i = 0; i < 16; i++) { const p = main.at(Math.floor(Math.random() * main.length)); glow.add(p.x, p.y, p.z, rv(3), rv(3), rv(3), rand(.2, .4), .6, .1, ELEC, [.4, .5, 1.4], 1, 0, 0); }
  flashLight(target.clone().add(V(0, 6, 0)), '#bcc8ff', 1200, .3); S.screenFlash = Math.max(S.screenFlash, .18); S.shake = Math.max(S.shake, .5);
  sparks(target.clone().add(V(0, .5, 0)), 30, ELEC, 14); smoke(target, 3, 1, 3, 2.5, .2);
  carve([{ x: target.x, z: target.z, r: 2.8, depth: .7, burn: 1 }]);
  for (const e of enemies) if (e.alive && distXZ(e.pos, target) < 6 + e.radius) react(e, 'bolt', target);
  hitThings(target, 6, 1, 'bolt'); hitKind.k = 'bolt'; hurtArea(target, 6, 3 * mods.dmg * mods.boltDmg * elemMul('bolt'), 8, true, true); scare(target, 40); chainLightning(target); hitKind.k = '';
  sound.thunder(target);
  mark(target, 2.2, 4); if (Math.random() < .3) ignite(target.x, target.z); shareCast('strike', target);
  shockRing(target, [3, 4, 9], 1, 10, .35, .3); beam(target, [3, 4, 9], 60, 1.8, .22); punch(.004, .12);
  for (let i = 0; i < 14; i++) glow.add(target.x, target.y + .5, target.z, rv(5), rand(6, 16), rv(5), rand(.3, .6), .3, .05, ELEC, [.5, .6, 1.5], 1, .2, 12);
}
export function slash(a, b, max = 0) { // max: limite de objetos cortados (o Corte do Horizonte usa 20, os mais perto)
  const A = rayAt(a.x, a.y), B = rayAt(b.x, b.y);
  Object.assign(lastSlash, { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, t: performance.now() }); // pontos fracos
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(A.direction.clone().cross(B.direction).normalize(), camera.position);
  const side = V().setFromMatrixColumn(camera.matrixWorld, 0);
  // testa colunas de pontos de cada objeto (várias ao longo de muralhas compridas)
  const hits = (base, r, h, cols) => {
    for (const off of cols) for (let k = 0; k <= 10; k++) {
      const p = V(base.x + off.x, base.y + h * k / 10, base.z + off.z), s = toScreen(p);
      if (!s.front) continue;
      const reach = Math.abs(toScreen(side.clone().multiplyScalar(r).add(p)).x - s.x) + 10;
      if (segDist2D(s, a, b) < reach && Math.abs(plane.distanceToPoint(p)) < r + 1.5) return true;
    }
    return false;
  };
  cutScar(plane, awaken.t > 0 || awaken.perfect); awaken.perfect = false; // fenda no chão; pega fogo no golpe perfeito/Despertar (magic/power.js)
  let cuts = 0, n = 0;
  let list = near(camera.position.x, camera.position.z, 170);
  if (max) list = list.filter(t => !t.dead).sort((p, q) => p.pos.distanceToSquared(camera.position) - q.pos.distanceToSquared(camera.position));
  for (const t of list) {
    if (max && n >= max) break;
    if (t.dead || t.pos.distanceTo(camera.position) > 170) continue;
    let cols = [V()], r = effR(t);
    if (t.box && t.box.hw > 4) { const c = Math.cos(t.rot), s = Math.sin(t.rot); cols = [-1, -.5, 0, .5, 1].map(f => V(f * t.box.hw * c, 0, -f * t.box.hw * s)); r = Math.min(r, t.box.hd + 2); }
    if (hits(t.pos, r, t.height, cols)) { n++; const g = claim(t); cuts += t.height > 6 ? 2 : 1; if (g) cutGroup(g, t.pos.clone().setY(t.pos.y + t.height / 2), t.pos.y + t.height * .12, plane, effR(t), t.height, t.kind); }
  }
  for (const e of enemies) if (e.alive && e.pos.distanceTo(camera.position) < 170 && hits(e.pos, e.radius, e.height, [V()])) {
    if (e.huge) { withKind('blade', () => damageEnemy(e, 25 * mods.dmg, camera.position, 0)); continue; } // chefões não partem ao meio
    if (slashGuard(e)) continue; // espelho reflete; harpia desvia; escavador enterrado (enemies/variety.js)
    if (timeStop.t > 0) { storeCut(e, plane); cuts++; continue; } // tempo parado: o corte fica guardado (magic/timestop.js)
    killEnemy(e, camera.position, 0, true); cuts++;
    cutGroup(e.g, e.pos.clone().setY(e.pos.y + e.height / 2), e.pos.y, plane, e.radius, e.height);
  }
  const marks = [];
  for (let i = 0; i <= 40; i++) {
    const hit = groundHit(rayAt(a.x + (b.x - a.x) * i / 40, a.y + (b.y - a.y) * i / 40), 150); if (!hit) continue;
    if (!marks.length || Math.hypot(hit.x - marks[marks.length - 1].x, hit.z - marks[marks.length - 1].z) > 2.2) {
      marks.push({ x: hit.x, z: hit.z, r: 1.8, depth: 1.1, burn: .8 });
      for (let j = 0; j < 4; j++) glow.add(hit.x, hit.y + .3, hit.z, rv(2), rand(2, 7), rv(2), rand(.5, 1.2), 1.2, .2, CUT, [.2, .8, 1.5], 1, 1, 4);
    }
  }
  if (marks.length) carve(marks);
  if (mods.slashFire) marks.forEach((m, i) => i % 2 || (emitters.push({ p: V(m.x, heightAt(m.x, m.z), m.z), life: rand(3, 6), spread: 1.2 }), ignite(m.x, m.z)));
  const mid = rayAt((a.x + b.x) / 2, (a.y + b.y) / 2), ang = Math.atan2(-(b.y - a.y), b.x - a.x);
  const halfAng = Math.hypot(b.x - a.x, b.y - a.y) / 2 / (innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  const mesh = new THREE.Mesh(new THREE.RingGeometry(.62, 1, 64, 4, -1.15, 2.3), crescentMat.clone());
  mesh.quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), ang - Math.PI / 2));
  scene.add(mesh);
  crescents.push({ mesh, dir: mid.direction.clone(), origin: camera.position.clone(), d: 4, halfAng, life: .6 });
  S.lastSlash = { a, b, t: .35 }; S.screenFlash = Math.max(S.screenFlash, .25);
  sound.slash();
  // encenação: quanto maior o traço e mais coisas cortadas, maior o golpe (runas, tinta, pausa, respiro)
  const len = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(innerWidth, innerHeight), k = Math.min(1, .25 + len * .9 + cuts * .2);
  const hitP = camera.position.clone().addScaledVector(mid.direction, 18);
  bigHit(hitP, k, { size: 7 + 11 * k });
  return cuts;
}

// raios em corrente (melhoria "Corrente"): saltam do alvo para inimigos próximos
export function chainLightning(from) {
  let origin = from.clone(); const hit = new Set();
  for (let i = 0; i < mods.chain; i++) {
    let best = null, bd = 16;
    for (const e of enemies) if (e.alive && !hit.has(e)) { const d = distXZ(e.pos, origin); if (d < bd && d > 1) { bd = d; best = e; } }
    if (!best) break;
    hit.add(best);
    const to = best.pos.clone().add(V(0, best.height * .6, 0)), geo = tube(zigzag(origin.clone().add(V(0, 1, 0)), to, 8, 1.5), .12);
    const mesh = new THREE.Mesh(geo, boltMat); scene.add(mesh); bolts.push({ mesh, life: .14 });
    damageEnemy(best, 2 * mods.dmg, origin, 4); origin = best.pos.clone();
  }
}

export const storm = { on: 0, center: V(), next: 0 };
// ======================= registro das magias =======================
export const SPELLS = [
  { id: 'slash', icon: '🤏', name: 'Corte dimensional', how: 'Pinça e arraste rápido; solte para cortar. Corta construções e inimigos ao meio.', cost: 12, cd: 350, key: 'Botão direito arrastando' },
  { id: 'grab', icon: '🫴', name: 'Telecinese', how: 'Pinça parada sobre algo por meio segundo, mova a mão e solte para arremessar.', cost: 15, key: 'Botão direito parado sobre o alvo' },
  { id: 'meteor', icon: '☄️', name: 'Meteoro', how: 'Feche o punho e segure até o anel encher.', cost: 35, cd: 2200, key: '1' },
  { id: 'wave', icon: '💥', name: 'Onda de choque', how: 'Mão aberta empurrando rápido para a câmera.', cost: 28, cd: 2200, key: '2' },
  { id: 'quake', icon: '🌋', name: 'Terremoto', how: 'Mão aberta batendo rápido para baixo. Abre uma fenda à sua frente.', cost: 35, cd: 5000, key: '3' },
  { id: 'tornado', icon: '🌪️', name: 'Tornado', how: 'Mão aberta varrendo rápido para o lado. O tornado anda para onde você varreu.', cost: 40, cd: 6000, key: '4' },
  { id: 'storm', icon: '⚡', name: 'Tempestade', how: 'Dois dedos (✌️) e aponte. Raios caem onde você mira.', cost: 5, key: '5' },
  { id: 'ice', icon: '❄️', name: 'Nevasca', how: 'Chifrinho (🤘, indicador e mindinho). Congela quem estiver no cone.', cost: 14, key: '6 (segure)', hold: true },
  { id: 'shield', icon: '🛡️', name: 'Escudo', how: 'Joinha (👍) segurado. Bloqueia dano e devolve flechas.', cost: 12, key: '7 (segure)', hold: true },
  { id: 'blink', icon: '✨', name: 'Teleporte', how: 'Três dedos (indicador, médio e anelar). Teleporta para onde aponta.', cost: 20, cd: 3000, key: '8' },
  { id: 'roots', icon: '🌿', name: 'Raízes', how: 'Hang loose (🤙, polegar e mindinho). Raízes brotam onde você mira e prendem os inimigos.', cost: 25, cd: 4000, key: '9' },
  { id: 'horizon', icon: '🌅', name: 'Corte do Horizonte', how: 'As DUAS mãos em pinça ao mesmo tempo: segure até brilhar e solte. Corta tudo na altura dos olhos até 170 m; chefões levam dano extra.', cost: 60, cd: 15000, key: 'R (segure e solte)' }
];
export const SPELL = Object.fromEntries(SPELLS.map(s => [s.id, s]));
// combos: duas magias em sequência rápida viram uma terceira, mais forte
export const COMBOS = [
  { id: 'rain', a: 'meteor', b: 'wave', icon: '🌠', name: 'Chuva de meteoros', how: 'Meteoro e, em até 2,5 s, a onda (empurrar). Caem 6 meteoros.' },
  { id: 'glacial', a: 'ice', b: 'storm', icon: '🌨️', name: 'Tempestade glacial', how: 'Nevasca e, logo depois, a tempestade: os raios congelam.' },
  { id: 'nova', a: 'shield', b: 'blink', icon: '💫', name: 'Salto explosivo', how: 'Escudo e, logo depois, o teleporte: explode na saída e na chegada.' },
  { id: 'burn', a: 'roots', b: 'meteor', icon: '🔥', name: 'Raízes em chamas', how: 'Raízes e, logo depois, o meteoro: quem está preso pega fogo.' },
  { id: 'thorns', a: 'roots', b: 'wave', icon: '🌵', name: 'Chuva de espinhos', how: 'Raízes e, logo depois, a onda: espinhos brotam em volta de você.' }
];
let lastCast = { id: null, t: 0 };
export const frost = { t: 0 };
// ===== estilo: variar as magias multiplica os pontos =====
// Cada magia DIFERENTE lançada em sequência (sem tomar dano, sem ficar 6 s parado) soma +0,25×.
// Repetir a mesma não soma nada — o jogo premia criatividade, não o meteoro em loop.
export const style = { list: [], t: 0, mult: 1, pop: 0 };
export function styleCast(id) {
  if (!(S.mode === 'battle' || S.mode === 'story' || S.dungeon)) return;
  style.t = 6;
  if (!style.list.includes(id)) { style.list.push(id); style.pop = 1; }
  style.mult = Math.min(3, 1 + .25 * (style.list.length - 1)); match.maxStyle = Math.max(match.maxStyle, style.mult);
}
export function styleBreak(reason) {
  if (reason && style.list.length >= 3) toast(reason === 'hit' ? '💔 Estilo perdido (tomou dano)' : '⌛ Estilo acabou');
  style.list = []; style.mult = 1; style.t = 0;
}
export function notifyCast(id) {
  styleCast(id); mCast(id); countCast(id); elementHand(id); learn('spell:' + id); // Livro do Aprendiz
  const now = performance.now(), combo = COMBOS.find(c => c.b === id && lastCast.id === c.a && now - lastCast.t < 2500);
  lastCast = combo ? { id: null, t: 0 } : { id, t: now }; stat('casts', 1); if (combo) stat('combos', 1);
  if (!combo) { const sp = SPELL[id] || ALTS[id]; spellPop(sp.icon, sp.name); return null; } // ALTS: variantes do Grimório
  spellPop(combo.icon, 'Combo: ' + combo.name, true); sound.perk(); S.score += 50; recCombo();
  { const g = V(player.x, groundY(player.x, player.z), player.z); shockRing(g, [5, 4, 1.2], 1, 30, .8, .4); punch(.022, 1.2); S.screenFlash = Math.max(S.screenFlash, .5); }
  if (combo.id === 'rain') { const base = aimPoint({ x: innerWidth / 2, y: innerHeight / 2 }); for (let i = 0; i < 6; i++) setTimeout(() => launchMeteor(base.clone().add(V(rv(18), 0, rv(18)))), i * 220); }
  if (combo.id === 'glacial') frost.t = 5;
  if (combo.id === 'burn') for (const e of enemies) if (e.alive && e.rootT > 0) { e.burnT = 6; e.burnTick = 0; }
  if (combo.id === 'thorns') { const c = V(player.x, 0, player.z); [7, 13, 19].forEach((r, i) => setTimeout(() => thornRing(c, r), i * 180)); }
  return combo;
}
function nova(p) {
  hurtArea(p, 9, 5 * mods.dmg, 22); fire(p, 40, 3, 10, 2.5, 1); sparks(p.clone().add(V(0, 1, 0)), 30, [3, 1.2, 5], 12);
  dust(p, 10, 4, 3); sound.boom(p);
}
export const cd = {}, forced = {}, dangers = [], quakes = [], tornados = [], thrown = [];
export const now0 = () => performance.now();
export const ready = id => now0() >= (cd[id] || 0) - (SPELL[id] ? SPELL[id].cd * (1 - masteryCd(id)) : 0); // maestria/Despertar encurtam a recarga
// ===== memória curta de gesto =====
// Gesto feito nos últimos 0,7 s da recarga não se perde: fica na fila e a magia sai sozinha
// quando a recarga acaba (até 0,9 s depois). Jogos de luta chamam isso de "input buffer" —
// é o que faz o controle parecer que "entende" você, em vez de engolir comandos.
export const queued = { id: null, fn: null, until: 0 };
export function tryCast(id, fn) {
  if (ready(id)) { fn(); return; }
  const left = (cd[id] || 0) - now0();
  if (left < 700) { queued.id = id; queued.fn = fn; queued.until = (cd[id] || 0) + 900; }
}
function runQueue() {
  if (!queued.id) return;
  if (now0() > queued.until) { queued.id = null; return; }
  if (ready(queued.id)) { const f = queued.fn; queued.id = null; f(); }
}
export function cdFrac(id, now) { const s = SPELL[id]; return s.cd ? clamp(((cd[id] || 0) - now) / s.cd, 0, 1) : 0; }
export const costOf = (id, amount) => (amount ?? SPELL[id].cost) * mods.cost * masteryCost(id); // maestria e Despertar (magic/power.js)
export function spend(id, amount) {
  if (isLocked(id)) { // magia ainda não conquistada no grimório
    if (now0() > (cd.lockMsg || 0)) { cd.lockMsg = now0() + 2500; const u = UNLOCKS[id]; banner(`🔒 ${SPELL[id].name}: libera no nível ${u.level} (Grimório no menu)`, 2.2); sound.nomana(); }
    return false;
  }
  if (S.ar) return true; // realidade aumentada: só brincar
  const c = costOf(id, amount); // agora o modo livre também gasta mana (e recupera mais rápido)
  if (stats.mp < c) { if (now0() > (cd.nomana || 0)) { sound.nomana(); cd.nomana = now0() + 600; S.noMana = .35; } return false; }
  stats.mp -= c; return true;
}
export const flatForward = () => { const f = V(); camera.getWorldDirection(f); f.y = 0; return f.normalize(); };
export const camRight = () => V().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
export const center = () => ({ x: innerWidth / 2, y: innerHeight / 2 });

// ======================= lançamentos (mão, teclado e botões usam os mesmos) =======================
export function launchMeteorAt(p) { launchMeteor(p); } // usado pela chuva de estrelas (sem custo)
export function castMeteor(target) {
  if (altOf('meteor') === 'embers') return castEmbers(target); // variante escolhida no Grimório
  if (!ready('meteor') || !spend('meteor')) return;
  cd.meteor = now0() + SPELL.meteor.cd;
  notifyCast('meteor'); launchMeteor(target); shareCast('meteor', target);
  dangers.push({ x: target.x, z: target.z, r: 20, t: 1.5 });
  if (mods.meteors > 1) setTimeout(() => launchMeteor(target.clone().add(V(rv(10), 0, rv(10)))), 350);
}
export function castWave() {
  if (!ready('wave') || !spend('wave')) return;
  cd.wave = now0() + SPELL.wave.cd; notifyCast('wave'); shareCast('wave', V(player.x, 0, player.z)); shockwave();
  bigHit(V(player.x, groundY(player.x, player.z) + .2, player.z), .55, { ground: true, size: 26, ink: false, runeColor: [.6, 1.4, 2.4], sound: false });
  if (mods.echo) setTimeout(shockwave, 600);
}
export function castQuake() {
  if (altOf('quake') === 'blackhole') return castBlackHole(assist(aimPoint(center())));
  if (!ready('quake') || !spend('quake')) return;
  cd.quake = now0() + SPELL.quake.cd; notifyCast('quake');
  quakes.push({ o: V(player.x, 0, player.z), dir: flatForward(), d: 3, hit: new Set() });
  S.shake = Math.max(S.shake, 1.5); sound.quake(); punch(.008, .5);
  { const f = flatForward(), c = V(player.x + f.x * 9, 0, player.z + f.z * 9); bigHit(V(c.x, groundY(c.x, c.z) + .2, c.z), .75, { ground: true, size: 20, colors: ['#1c0d05', '#ffb067'], runeColor: [2, 1, .35], sound: false }); }
}
export const tornadoMat = new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, opacity: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float time; uniform float opacity; varying vec2 vUv;
    void main() { float s = sin(vUv.x * 31.4 + vUv.y * 14.0 - time * 9.0) * .5 + .5; float n = sin(vUv.x * 80.0 - time * 5.0 + vUv.y * 40.0) * .5 + .5;
      float a = (s * .6 + n * .25) * smoothstep(0., .15, vUv.y) * (1. - vUv.y * .4) * opacity;
      gl_FragColor = vec4(vec3(.55, .5, .43) * (.7 + s * .4), a * .55);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide
});
export const tornadoGeo = new THREE.CylinderGeometry(10, 1.4, 42, 28, 10, true).translate(0, 21, 0);
export function castTornado(sign) {
  if (altOf('tornado') === 'tempest') return castTempest();
  if (!ready('tornado') || !spend('tornado')) return;
  cd.tornado = now0() + SPELL.tornado.cd; notifyCast('tornado');
  const f = flatForward(), r = camRight(), pos = V(player.x, 0, player.z).addScaledVector(f, 16);
  const mesh = new THREE.Mesh(tornadoGeo, tornadoMat.clone()); scene.add(mesh);
  tornados.push({ pos, vel: r.multiplyScalar(sign * 7).addScaledVector(f, 4), life: mods.tornado, max: mods.tornado, mesh, orbit: [], dmgT: 0 });
  sound.tornado(); runeBurst(V(pos.x, groundY(pos.x, pos.z) + .2, pos.z), { ground: true, size: 18, color: [1, 1.3, 1.1] });
}
export function castStorm(target, dur = .3) { if (altOf('storm') === 'totem') return castTotem(target); if (storm.on <= 0) notifyCast('storm'); storm.on = Math.max(storm.on, dur); storm.center.lerp(target, storm.on > dur ? .15 : 1); }
export function castBlink(pt) {
  if (altOf('blink') === 'phoenix') return castPhoenix();
  if (!ready('blink') || !spend('blink')) return;
  cd.blink = now0() + SPELL.blink.cd;
  const combo = notifyCast('blink');
  let to = groundHit(rayAt(pt.x, pt.y), 32);
  const from = V(player.x, camera.position.y - 1, player.z);
  if (!to || distXZ(to, player) > 30) { const f = flatForward(); to = V(player.x + f.x * 24, 0, player.z + f.z * 24); }
  to.x = clamp(to.x, -EDGE, EDGE); to.z = clamp(to.z, -EDGE, EDGE);
  for (let i = 0; i < 40; i++) { const p = from.clone().lerp(V(to.x, groundY(to.x, to.z) + 1, to.z), i / 40); glow.add(p.x + rv(.4), p.y + rv(.4), p.z + rv(.4), rv(1), rv(1), rv(1), rand(.4, .9), 1.2, .1, [3, 1.2, 5], [.5, .2, 1], 1, 1, 0); }
  if (combo?.id === 'nova') nova(V(player.x, groundY(player.x, player.z), player.z));
  { const o = V(player.x, groundY(player.x, player.z), player.z); implode(o.clone().setY(o.y + .4), [3, 1.2, 5], 28, 3.5, .3, .25); beam(o, [3, 1.2, 5], 25, 1.4, .5); } // coluna fica no lugar de onde você saiu // origem: tudo é puxado para dentro
  player.x = to.x; player.z = to.z; pushOut(player, .5);
  { const g = V(to.x, groundY(to.x, to.z), to.z); shockRing(g, [3, 1.2, 5], 2, 12, .5, .2); punch(.012, .7); }
  if (combo?.id === 'nova') nova(V(to.x, groundY(to.x, to.z), to.z));
  player.invuln = .5; S.screenFlash = Math.max(S.screenFlash, .3); sound.blink();
}

// ======================= telecinese e corte compartilham o "arrasto" =======================
export const ptr = { active: false, src: null, pts: [], t0: 0, still: true, held: null, last: null, vel: { x: 0, y: 0 }, lastT: 0 };
export function strokeDown(p, now, src) { Object.assign(ptr, { active: true, src, pts: [p], t0: now, still: true, held: null, last: p, vel: { x: 0, y: 0 }, lastT: now }); S.stroke = null; }
export function strokeMove(p, now) {
  if (!ptr.active) return;
  const dt = Math.max(.016, (now - ptr.lastT) / 1000);
  ptr.vel = { x: lerp(ptr.vel.x, (p.x - ptr.last.x) / dt, .4), y: lerp(ptr.vel.y, (p.y - ptr.last.y) / dt, .4) }; ptr.last = p; ptr.lastT = now;
  if (ptr.held) { holdTarget(p); return; }
  if (ptr.still && d2(p, ptr.pts[0]) > 28) ptr.still = false;
  // parado por 0,38 s sobre algo = segurar; senão, vira corte
  if (ptr.still && now - ptr.t0 > 380) {
    const t = screenPick(p, near(player.x, player.z, 80), enemies);
    if (t && spend('grab')) grab(t, p); else ptr.still = false;
    return;
  }
  if (!ptr.still) {
    if (d2(p, ptr.pts[ptr.pts.length - 1]) > 8) ptr.pts.push(p);
    if (ptr.pts.length > 60) ptr.pts.shift();
    S.stroke = ptr.pts;
    // preparação do golpe: som subindo e cores se separando conforme o traço cresce
    if (ptr.pts.length > 2 && ready('slash')) { chargeStart(); chargeSet(Math.min(1, Math.sqrt(d2(ptr.pts[0], p)) / (Math.max(innerWidth, innerHeight) * .45))); }
  }
}
export function strokeUp() {
  chargeStop();
  if (!ptr.active) return;
  if (ptr.held) throwHeld();
  else if (!ptr.still && ptr.pts.length > 1 && d2(ptr.pts[0], ptr.pts[ptr.pts.length - 1]) > 70 && ready('slash') && spend('slash')) {
    notifyCast('slash'); const perfect = perfectCut(ptr.pts[0], ptr.pts[ptr.pts.length - 1], performance.now() - ptr.t0);
    slash(ptr.pts[0], ptr.pts[ptr.pts.length - 1]); if (perfect) cd.slash = 0; else cd.slash = now0() + SPELL.slash.cd; // perfeito: sem recarga
  }
  ptr.active = false; S.stroke = null; S.held = null;
}
export function grab(target, p) {
  const h = { pos: V(), want: V(), vel: V(), spin: V(rv(1.5), rv(1.5), rv(1.5)) };
  if (target.enemy) { const e = target.enemy; e.held = true; h.enemy = e; h.g = e.g; h.pos.copy(e.pos); }
  else { const t = target.thing, g = claim(t); if (!g) return; h.thing = t; h.g = g; h.pos.copy(t.pos); }
  h.dist = clamp(h.pos.distanceTo(camera.position), 6, 40);
  h.want.copy(h.pos); ptr.held = h; S.held = h;
  holdTarget(p); sound.grab(); notifyCast('grab');
  sparks(h.pos.clone().add(V(0, 1, 0)), 20, [2, .8, 4], 5);
}
export function holdTarget(p) {
  const h = ptr.held, w = rayAt(p.x, p.y).at(h.dist, V());
  w.y = Math.max(w.y, groundY(w.x, w.z) + 1.2);
  h.want.copy(w);
}
export function throwHeld() {
  const h = ptr.held, k = h.dist * 1.4 / innerHeight;
  const v = camRight().multiplyScalar(ptr.vel.x * k).addScaledVector(V(0, 1, 0), -ptr.vel.y * k).addScaledVector(flatForward(), 10);
  if (v.length() > 60) v.setLength(60);
  if (h.enemy) { const e = h.enemy; e.held = false; e.air = true; e.vel.copy(v); e.thrown = true; }
  else thrown.push({ h, vel: v, life: 6 });
  sound.throw();
}

// ======================= atualização de entrada e efeitos =======================
export const shieldMat = domeMat.clone(); shieldMat.uniforms.color.value = new THREE.Color(4, 3, .8);
export const bubble = new THREE.Mesh(new THREE.SphereGeometry(3.2, 40, 24), shieldMat); bubble.visible = false; scene.add(bubble);
export const shellMat = new THREE.MeshStandardMaterial({ color: '#bfe9ff', emissive: '#2a6c9a', emissiveIntensity: .6, roughness: .08, metalness: .1, transparent: true, opacity: .55 });
export const shellGeo = new THREE.IcosahedronGeometry(1, 1);
export function freezeEnemy(e) {
  if (e.element === 'ice') return; // imune ao próprio elemento
  noteElement(e, 'ice');
  if (e.element === 'fire') { hitKind.k = 'ice'; damageEnemy(e, 3 * mods.dmg, e.pos, 0); hitKind.k = ''; steamBurst(e.pos); return; } // fogo + gelo = vapor
  const deep = e.wet > 0; // molhado congela mais fundo
  e.frozen = 3.5 * mods.freeze * (deep ? 1.8 : 1) * weatherFreeze(); // neve: congela por mais tempo e.chill = 0; e.wet = 0;
  if (deep) { popNumber(e.pos.clone().add(V(0, e.height + 1, 0)), 'CONGELADO!', '#bae6fd'); stat('reactions', 1); }
  frostMark(e.pos, e.radius * 2.5 + 1); crystalCluster(e.pos, e.radius + .6, e.frozen); shockRing(e.pos, [2, 4, 6], 1, e.radius * 4 + 3, .5, .3);
  for (let i = 0; i < 24; i++) glow.add(e.pos.x, e.pos.y + e.height * .5, e.pos.z, rv(6), rand(1, 7), rv(6), rand(.5, 1), .35, .05, [3, 5, 7], [.8, 1.4, 2], 1, .5, 8);
  if (!e.shell) { e.shell = new THREE.Mesh(shellGeo, shellMat); e.shell.scale.set(e.radius * 1.6, e.height * .62, e.radius * 1.6); e.shell.position.y = e.height * .5; e.g.add(e.shell); }
  sound.freeze(e.pos);
}
export let iceHiss = 0;
const holding = { ice: false, shield: false };
export function updateSpells(dt, now) {
  const hand = S.hand, g = hand ? hand.gesture : 'none';
  // ---- entrada pela mão ----
  const bothPinch = g === 'pinch' && S.hand2?.gesture === 'pinch';
  if (bothPinch) { if (ptr.active && ptr.src === 'hand') { ptr.active = false; chargeStop(); } } // duas pinças = Corte do Horizonte (magic/horizon.js)
  else if (g === 'pinch') { const tip = { x: (hand.pts[4].x + hand.pts[8].x) / 2, y: (hand.pts[4].y + hand.pts[8].y) / 2 }; if (!ptr.active) strokeDown(tip, now, 'hand'); else strokeMove(tip, now); }
  else if (ptr.active && ptr.src === 'hand') strokeUp();
  const bothFist = g === 'fist' && S.hand2?.gesture === 'fist';
  // dois punhos fechados juntos por 0,6 s = Parar o tempo (um punho só continua sendo o meteoro)
  S.twoFistT = bothFist ? (S.twoFistT || 0) + dt : 0;
  if (S.twoFistT > .6 && !S.twoFistDone) { S.twoFistDone = true; castRune('hourglass'); }
  if (!bothFist) S.twoFistDone = false;
  S.fistTime = g === 'fist' && !bothFist ? S.fistTime + dt : 0;
  reticle.visible = false;
  if (g === 'fist' && !bothFist) {
    const p = assist(aimPoint(hand.pts[9]));
    reticle.visible = true; reticle.position.copy(p).add(V(0, .3, 0)); reticle.scale.setScalar(16 * (1.2 - Math.min(1, S.fistTime / .7) * .2));
    if (S.fistTime > .7) { castMeteor(p); S.fistTime = 0; }
  }
  runQueue();
  if (hand?.motion === 'push') tryCast('wave', castWave);
  else if (hand?.motion === 'down') tryCast('quake', castQuake);
  else if (hand?.motion === 'left' || hand?.motion === 'right') { const d = hand.motion === 'right' ? 1 : -1; tryCast('tornado', () => castTornado(d)); }
  if (g === 'bolt') castStorm(assist(aimPoint(hand.pts[8])), .3);
  if (g === 'three' && S.lastGesture !== 'three') { const p = { ...hand.pts[8] }; tryCast('blink', () => castBlink(p)); }
  if (g === 'shaka' && S.lastGesture !== 'shaka') { const p = assist(aimPoint(hand.pts[9])); tryCast('roots', () => castRoots(p)); }
  updateRuneStroke(g, hand, now);
  updateTwoHands(now);
  updateHorizon(dt, bothPinch || !!keys.KeyR || !!forced.horizon);
  S.lastGesture = g;
  const aimPt = hand && (g === 'horns') ? hand.pts[8] : center();
  let iceOn = g === 'horns' || keys.Digit6 || forced.ice, shieldOn = g === 'thumb' || keys.Digit7 || forced.shield;
  // variantes de magias "de segurar": disparam uma vez quando o gesto começa
  if (altOf('ice') === 'icewall') { if (iceOn && !holding.icewall) castIceWall(); holding.icewall = iceOn; iceOn = false; }
  if (altOf('shield') === 'clone') { if (shieldOn && !holding.clone) castClone(); holding.clone = shieldOn; shieldOn = false; }

  updateRoots(dt); updateTides(dt, now);
  // ---- telecinese: o objeto segue a mão com uma "mola" ----
  if (ptr.held) {
    const h = ptr.held, prev = h.pos.clone();
    h.pos.lerp(h.want, 1 - Math.pow(.0005, dt)); h.vel.copy(h.pos).sub(prev).divideScalar(Math.max(dt, .001));
    if (h.enemy) { h.enemy.pos.copy(h.pos); h.g.rotation.z = Math.sin(now / 90) * .3; }
    else { h.g.position.copy(h.pos); h.g.rotation.x += h.spin.x * dt; h.g.rotation.z += h.spin.z * dt; }
    if (Math.random() < .5) glow.add(h.pos.x + rv(1), h.pos.y + rv(1), h.pos.z + rv(1), 0, 1, 0, .5, .8, .1, [2, .8, 4], [.4, .2, .8], 1, 0, 0);
  }
  for (const t of thrown) {
    t.life -= dt; t.vel.y -= 22 * dt;
    const g2 = t.h.g; g2.position.addScaledVector(t.vel, dt); g2.rotation.x += t.h.spin.x * 3 * dt; g2.rotation.z += t.h.spin.z * 3 * dt;
    const p = g2.position, gy = groundY(p.x, p.z);
    const hitEnemy = enemies.some(e => e.alive && !e.held && distXZ(e.pos, p) < e.radius + 1.5 && Math.abs(e.pos.y + e.height / 2 - p.y) < e.height);
    const hitWall = near(p.x, p.z, 2).some(o => o.solid && !o.dead && o.kind === 'building' && distXZ(o.pos, p) < effR(o) + 1);
    if (p.y <= gy + .3 || hitEnemy || hitWall || t.life <= 0) {
      t.done = true; scene.remove(g2);
      const tt = t.h.thing, at = p.clone().setY(Math.max(p.y, gy));
      withKind('force', () => hurtArea(at, 4.5, 5 * mods.dmg, 18, true)); hitThings(at, 3.5, 2);
      throwDebris({ pos: at, height: tt.height || 2, kind: tt.kind, mats: tt.mats }, at.clone().sub(t.vel), .6, 8);
      dust(at, 8, 2, 3); S.shake = Math.max(S.shake, .5); sound.crumble(at);
    }
  }
  prune(thrown, t => !t.done);

  // ---- meteoros ----
  meteorLight.intensity = 0;
  for (const o of meteors) {
    o.rock.position.addScaledVector(o.v, dt); o.rock.rotation.x += 4 * dt; o.rock.rotation.z += 3 * dt;
    fire(o.rock.position, 5, 2, 3, 3.2, .7); smoke(o.rock.position, 2, 2, 3, 3, .09);
    for (let i = 0; i < 4; i++) glow.add(o.rock.position.x + rv(3), o.rock.position.y + rv(3), o.rock.position.z + rv(3), rv(4), rand(2, 8), rv(4), rand(.6, 1.2), .5, .1, [5, 2, .5], [1.5, .2, 0], 1, .4, 0); // rastro de brasas
    meteorLight.position.copy(o.rock.position); meteorLight.intensity = 1500;
    reticle.visible = true; reticle.position.copy(o.target).add(V(0, .3, 0)); reticle.scale.setScalar(16 + Math.sin(now / 60) * 1.5);
    { const dir = o.v.clone().normalize(); o.tail.position.copy(o.rock.position); o.tail.quaternion.setFromUnitVectors(UP, dir.negate()); o.tail.scale.set(5.5, 45, 5.5); o.tail.material.uniforms.time.value = now / 1000; }
    if (o.rock.position.y <= o.target.y + 2) { o.done = true; scene.remove(o.rock); scene.remove(o.tail); o.tail.material.dispose(); explode(o.target); }
  }
  prune(meteors, o => !o.done);

  // ---- ondas de choque ----
  for (const w of waves) {
    w.prev = w.r; w.r += w.speed * dt;
    const fade = Math.max(0, 1 - w.r / w.max);
    w.ring.scale.setScalar(Math.max(.01, w.r)); w.ring.material.opacity = fade;
    if (w.dome) { w.dome.scale.set(w.r + .01, (w.r + .01) * .45, w.r + .01); w.dome.material.uniforms.opacity.value = fade; }
    if (w.hits) {
      for (const t of near(w.center.x, w.center.z, w.r)) {
        if (t.dead) continue;
        const d = distXZ(t.pos, w.center) - effR(t);
        if (d < w.prev || d >= w.r) continue; // só o que a frente da onda acabou de alcançar
        if (t.kind === 'tree') topple(t, w.center);
        else if (d < 55 && (t.hp -= 2) <= 0) shatter(t, w.center, 1.2); else dust(t.pos.clone().setY(t.pos.y + 1), 3, 4, 3);
      }
      for (const e of enemies) if (e.alive && !e.held && !e.flying) { const d = distXZ(e.pos, w.center); if (d >= w.prev && d < w.r) { withKind('force', () => damageEnemy(e, 2 * mods.dmg, w.center, e.huge ? 0 : 30, true)); e.stun = Math.max(e.stun, .9); if (mods.waveChill) e.chill = Math.min(.95, (e.chill || 0) + .6); } }
      for (let i = 0; i < 8; i++) { const a = rand(0, 7), x = w.center.x + Math.cos(a) * w.r, z = w.center.z + Math.sin(a) * w.r; dust(V(x, heightAt(x, z), z), 1, 1, 3); }
    }
    if (w.r >= w.max) { scene.remove(w.ring); w.ring.geometry.dispose(); w.ring.material.dispose(); if (w.dome) { scene.remove(w.dome); w.dome.geometry.dispose(); w.dome.material.dispose(); } }
  }
  prune(waves, w => w.r < w.max);

  // ---- tempestade ----
  if (keys.Digit5) castStorm(assist(aimPoint(center())), .3);
  if (forced.storm) castStorm(assist(aimPoint(center())), .3);
  if (storm.on > 0) {
    storm.on -= dt;
    const c = storm.center;
    dangers.push({ x: c.x, z: c.z, r: 13, t: .2 });
    for (let i = 0; i < 3; i++) { const a = rand(0, 7), d = rand(5, 35), k = rand(.04, .08); smk.add(c.x + Math.cos(a) * d, c.y + 55 + rv(4), c.z + Math.sin(a) * d, -Math.sin(a) * 6, 0, Math.cos(a) * 6, rand(2, 3.5), 14, 28, [k, k, k * 1.3], [k, k, k * 1.3], .75, .3, 0); }
    if (now > storm.next) {
      storm.next = now + rand(170, 300);
      if (spend('storm')) {
        const x = c.x + rv(12), z = c.z + rv(12), at = V(x, groundY(x, z), z); strike(at);
        if (frost.t > 0) for (const e of enemies) if (e.alive && !e.frozen && distXZ(e.pos, at) < 7 + e.radius) freezeEnemy(e); // combo glacial
      } else storm.on = 0;
    }
  }
  for (const b of bolts) { b.life -= dt; if (b.flicker) b.mesh.visible = b.life < .08 || Math.random() > .3; if (b.life <= 0) { scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.children.forEach(c => c.geometry.dispose()); } }
  prune(bolts, b => b.life > 0);

  // ---- meia-lua do corte ----
  for (const c of crescents) {
    c.life -= dt; c.d += 110 * dt;
    c.mesh.position.copy(c.origin).addScaledVector(c.dir, c.d);
    c.mesh.scale.setScalar(c.d * Math.tan(c.halfAng) / Math.sin(1.1));
    c.mesh.material.uniforms.opacity.value = Math.max(0, c.life / .6);
    if (Math.random() < .8) { const a = rv(1.1), R = c.mesh.scale.x, p = V(Math.cos(a) * R, Math.sin(a) * R, 0).applyQuaternion(c.mesh.quaternion).add(c.mesh.position); glow.add(p.x, p.y, p.z, rv(3), rv(3), rv(3), .3, .5, .05, [3, 5, 7], [.3, .8, 1.5], 1, 1, 0); } // faíscas no fio
    if (c.life <= 0) { scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh.material.dispose(); }
  }
  prune(crescents, c => c.life > 0);

  // ---- terremoto: a fenda avança 75 m/s ----
  withKind('earth', () => { for (const q of quakes) { // terremoto = terra
    const list = [], end = Math.min(60, q.d + 75 * dt);
    for (; q.d < end; q.d += 3) {
      const p = V(q.o.x + q.dir.x * q.d, 0, q.o.z + q.dir.z * q.d); p.y = heightAt(p.x, p.z);
      list.push({ x: p.x + rv(.8), z: p.z + rv(.8), r: 2.4, depth: 2.2, burn: .35 });
      throwDebris({ pos: p, height: 1.5, kind: 'prop', mats: [M.rock, M.stone] }, p.clone().sub(V(rv(1), 3, rv(1))), .9, 2);
      spike(p.x + rv(2.5), p.z + rv(2.5), rand(.9, 1.7)); if (Math.random() < .6) spike(p.x + rv(3), p.z + rv(3), rand(.5, 1));
      for (let i = 0; i < 5; i++) glow.add(p.x + rv(1.5), p.y + .3, p.z + rv(1.5), rv(2), rand(5, 12), rv(2), rand(.6, 1.2), .45, .1, [5, 1.5, .3], [1, .2, 0], 1, .3, 10);
      dust(p, 3, 2, 3);
      if (Math.random() < .3) areaHit(p, 5, 'earth'); // pilar de terra da masmorra (world/dungeon2.js)
      for (const e of enemies) if (e.alive && !e.held && !e.flying && !q.hit.has(e) && distXZ(e.pos, p) < 5 + e.radius) {
        q.hit.add(e); damageEnemy(e, 5 * mods.dmg, p, 0, true);
        if (e.alive && !e.huge) { e.air = true; e.vel.set(rv(3), e.type === 'golem' ? 7 : 12, rv(3)); }
      }
      for (const t of near(p.x, p.z, 4)) if (!t.dead && distXZ(t.pos, p) - effR(t) < 3.5) { if (t.kind === 'tree') topple(t, q.o); else if ((t.hp -= 3) <= 0) shatter(t, p, 1.2); }
      scare(p, 30);
    }
    if (list.length) carve(list);
    if (q.d >= 60) q.done = true;
  }
  });
  prune(quakes, q => !q.done);

  // ---- tornados ----
  for (const t of tornados) {
    t.life -= dt;
    t.vel.applyAxisAngle(UP, Math.sin(now / 900) * .4 * dt);
    t.pos.addScaledVector(t.vel, dt); t.pos.x = clamp(t.pos.x, -EDGE, EDGE); t.pos.z = clamp(t.pos.z, -EDGE, EDGE);
    t.pos.y = groundY(t.pos.x, t.pos.z);
    const k = Math.min(1, t.life, t.max - t.life);
    t.mesh.position.copy(t.pos); t.mesh.rotation.y += dt * 5; t.mesh.material.uniforms.time.value = now / 1000; t.mesh.material.uniforms.opacity.value = k;
    dangers.push({ x: t.pos.x, z: t.pos.z, r: 12, t: .2 });
    for (let i = 0; i < 6; i++) { const h = rand(0, 38), a = rand(0, 7), rr = 1.5 + h * .22; smk.add(t.pos.x + Math.cos(a) * rr, t.pos.y + h, t.pos.z + Math.sin(a) * rr, -Math.sin(a) * 14, 3, Math.cos(a) * 14, rand(1, 2), 2.5, 7, [.36, .31, .25], [.3, .27, .22], .5 * k, .5, 0); }
    for (let i = 0; i < 3; i++) { const a = now / 200 + i * 2.1, rr = rand(5, 9); dust(V(t.pos.x + Math.cos(a) * rr, t.pos.y, t.pos.z + Math.sin(a) * rr), 1, 1, 3); }
    if (mods.tornadoBolt && Math.random() < dt * 1.2) { const e = enemies.find(o => o.alive && !o.cloak && distXZ(o.pos, t.pos) < 14); if (e) strike(e.pos.clone()); } // evolução: tornado elétrico
    if (Math.random() < dt * 1.5) { // raio dentro do funil
      const h0 = rand(8, 30), a0 = rand(0, 7), p0 = t.pos.clone().add(V(Math.cos(a0) * 3, h0, Math.sin(a0) * 3)), p1 = p0.clone().add(V(rv(6), -rand(5, 10), rv(6)));
      const mesh = new THREE.Mesh(tube(zigzag(p0, p1, 6, 2), .1), boltMat); scene.add(mesh); bolts.push({ mesh, life: .1 }); flashLight(p0, '#bcc8ff', 500, .15);
    }
    t.dmgT -= dt;
    for (const e of enemies) {
      if (!e.alive || e.held) continue;
      const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
      if (e.huge) continue;
      if (d < 6) { e.air = true; e.vel.set(-dz / d * 9 + dx / d * 2, e.type === 'golem' ? 4 : 9, dx / d * 9 + dz / d * 2); if (t.dmgT <= 0) withKind('wind', () => damageEnemy(e, 1.5 * mods.dmg, t.pos, 0, true)); }
      else if (d < 20) e.knock.addScaledVector(V(dx / d, 0, dz / d), 14 * dt);
    }
    if (t.dmgT <= 0) t.dmgT = .5;
    for (const o of near(t.pos.x, t.pos.z, 7)) {
      if (o.dead || distXZ(o.pos, t.pos) - effR(o) > 5) continue;
      if (o.kind === 'building') { if ((o.hp -= 2 * dt) <= 0) shatter(o, t.pos, 1.5); continue; }
      const g2 = claim(o); if (g2) t.orbit.push({ g: g2, a: rand(0, 7), r: rand(4, 8), y: 1, spin: V(rv(4), rv(4), rv(4)), thing: o });
    }
    for (const s of sheep) if (s.alive && distXZ(s.pos, t.pos) < 7) hurtArea(s.pos, 1, 0, 10);
    for (const o of t.orbit) { o.a += dt * 3; o.y = Math.min(o.y + dt * 6, 28); o.g.position.set(t.pos.x + Math.cos(o.a) * o.r, t.pos.y + o.y, t.pos.z + Math.sin(o.a) * o.r); o.g.rotation.x += o.spin.x * dt; o.g.rotation.z += o.spin.z * dt; }
    if (t.life <= 0) {
      for (const o of t.orbit) thrown.push({ h: { g: o.g, thing: o.thing, spin: o.spin }, vel: V(Math.cos(o.a) * 18, 6, Math.sin(o.a) * 18), life: 6 });
      scene.remove(t.mesh); t.mesh.material.dispose();
    }
  }
  prune(tornados, t => t.life > 0);

  // ---- nevasca: cone congelante ----
  frost.t = Math.max(0, frost.t - dt);
  if (style.t > 0 && (style.t -= dt) <= 0) styleBreak('time'); style.pop = Math.max(0, style.pop - dt * 3);
  const iceActive = iceOn && spend('ice', SPELL.ice.cost * dt);
  if (iceActive && !holding.ice) { notifyCast('ice'); sound.freeze(); }
  impact.frost += ((iceActive ? 1 : 0) - impact.frost) * Math.min(1, dt * (iceActive ? 2.5 : 1.2)); // geada nas bordas da tela
  holding.ice = iceActive;
  if (iceActive) {
    const r = rayAt(aimPt.x, aimPt.y), dir = r.direction, o = camera.position.clone().addScaledVector(dir, 2.5).addScaledVector(camRight(), .4).add(V(0, -.6, 0));
    if (Math.random() < .7) addShard(o.clone().add(V(rv(.3), rv(.3), rv(.3))), dir.clone().multiplyScalar(rand(26, 38)).add(V(rv(3), rv(2) + 2, rv(3))), rand(.6, 1), rand(.12, .25));
    if (Math.random() < .5) smoke(o.clone().addScaledVector(dir, rand(4, 14)), 1, 2.5, 3, 1.4, .85); // névoa clara
    for (let i = 0; i < 7; i++) { const v = dir.clone().multiplyScalar(rand(22, 34)).add(V(rv(4), rv(4), rv(4))); glow.add(o.x, o.y, o.z, v.x, v.y, v.z, rand(.6, 1), .25, 1.8, ICE.map(c => c * .5), [.3, .6, 1], .35, .6, 2); }
    for (const e of enemies) {
      if (!e.alive || e.frozen > 0) continue;
      const v = e.pos.clone().add(V(0, e.height / 2, 0)).sub(o), d = v.length();
      if (d < 34 && v.normalize().dot(dir) > Math.cos(.38)) { e.chill = (e.chill || 0) + dt * 1.4 * mods.freeze; e.hp -= .4 * dt; if (e.chill >= 1) freezeEnemy(e); }
    }
    for (const em of emitters) { const v = em.p.clone().sub(o), d = v.length(); if (d < 34 && v.normalize().dot(dir) > Math.cos(.4)) { em.life = 0; smoke(em.p, 4, 1, 2, 2, .5); } }
    if (Math.random() < dt * 6) { const gh = groundHit(r, 34); if (gh && flagAt(gh.x, gh.z) & F_WATER) { frostMark(V(gh.x, WATER, gh.z), rand(2, 4), WATER + .06); iceAt(gh.x, gh.z, rand(3, 4.5)); } } // água congela: dá para andar (fx/icefloor.js)
    if ((iceHiss -= dt) <= 0) { iceHiss = .25; sound.hiss(); }
  }
  // ---- escudo ----
  stats.shield = false;
  const shieldActive = shieldOn && spend('shield', SPELL.shield.cost * dt);
  if (shieldActive && !holding.shield) { notifyCast('shield'); sound.shield(); }
  holding.shield = shieldActive;
  if (shieldActive) {
    stats.shield = true; bubble.visible = true;
    bubble.position.set(player.x, camera.position.y - 1, player.z);
    shieldMat.uniforms.opacity.value = .6 + Math.sin(now / 120) * .15 + (stats.blockT || 0) * 2;
    for (const e of enemies) if (e.alive && !e.held && distXZ(e.pos, player) < 3.6 + e.radius) { e.knock.add(V(e.pos.x - player.x, 0, e.pos.z - player.z).normalize().multiplyScalar(10)); damageEnemy(e, dt, player, 0, true); }
  } else bubble.visible = false;
  stats.blockT = Math.max(0, (stats.blockT || 0) - dt);
  for (const d of dangers) d.t -= dt;
  prune(dangers, d => d.t > 0);
}
// cancela tudo ao recomeçar uma partida
export function resetSpells() { for (const k in cd) delete cd[k]; for (const t of tornados) { t.life = 0; scene.remove(t.mesh); } tornados.length = quakes.length = dangers.length = 0; ptr.active = false; ptr.held = null; S.held = null; storm.on = 0; }

// ======================= raízes =======================
// Cada raiz é um cone fino e torto que cresce do chão, segura um tempo e volta para a terra.
export const roots = [];
export const rootGeo = (() => {
  const g = new THREE.ConeGeometry(.32, 3.2, 5, 6).translate(0, 1.6, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 1.4) * .3 * y / 3.2); }
  g.computeVertexNormals(); return g;
})();
export const rootMat = std({ color: '#5b3f26', map: TEX.wood, roughness: .95 });
export function spawnRoot(x, z, s, lean = 0, dir = rand(0, 7)) {
  const m = new THREE.Mesh(rootGeo, rootMat);
  m.position.set(x, heightAt(x, z) - .3, z); m.rotation.order = 'YXZ'; m.rotation.set(lean, dir, 0);
  m.scale.set(s, .01, s); scene.add(m); roots.push({ m, s, t: 0, life: rand(3.6, 4.4) });
}
// prende quem estiver no círculo: "stun" é o mesmo estado de atordoado que a IA já respeita
export function rootBurst(c, r, hold) {
  for (let i = 0; i < 16; i++) { const a = rand(0, 7), d = Math.sqrt(Math.random()) * r; spawnRoot(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, rand(.6, 1.3), rand(-.3, .3)); }
  for (const e of enemies) {
    if (!e.alive || e.flying || distXZ(e.pos, c) > r + e.radius) continue;
    e.rootT = e.huge ? hold * .35 : hold; e.stun = Math.max(e.stun, e.rootT); withKind('nature', () => damageEnemy(e, 3 * mods.dmg, c, 0));
    if (mods.rootLeech) stats.hp = Math.min(stats.maxHp, stats.hp + 3); // evolução: raízes famintas
    for (let k = 0; k < 5; k++) { // raízes inclinadas para dentro, abraçando o inimigo
      const a = k / 5 * Math.PI * 2, x = e.pos.x + Math.cos(a) * e.radius * 1.1, z = e.pos.z + Math.sin(a) * e.radius * 1.1;
      spawnRoot(x, z, e.height * .42, .45, Math.atan2(e.pos.x - x, e.pos.z - z));
    }
  }
  dust(c, 14, r * .6, 3); sound.crumble(c); S.shake = Math.max(S.shake, .6);
  shockRing(c, [1, 4, 1.2], 1, r * 1.3, .6, .3); punch(.005, .25);
  for (let i = 0; i < 40; i++) glow.add(c.x + rv(r), heightAt(c.x, c.z) + rand(0, 2), c.z + rv(r), rv(1.5), rand(1, 4), rv(1.5), rand(1, 2), .3, .1, [1.2, 4, 1], [.3, 1, .2], 1, .8, 2); // folhas e brilho verde
}
export function castRoots(target) {
  if (altOf('roots') === 'prison') return castPrison(target);
  if (!ready('roots') || !spend('roots')) return;
  cd.roots = now0() + SPELL.roots.cd; notifyCast('roots');
  rootBurst(target, 10 * mods.rootSize, 4 * mods.freeze); shareCast('roots', target);
  sound.roots(target); runeBurst(V(target.x, groundY(target.x, target.z) + .2, target.z), { ground: true, size: 16, color: [.5, 1.8, .4] });
  dangers.push({ x: target.x, z: target.z, r: 12, t: 1 });
}
export function thornRing(c, r) {
  const n = Math.round(r * 1.6);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rv(.1), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; spawnRoot(x, z, rand(.8, 1.4), -.35, Math.atan2(x - c.x, z - c.z)); }
  for (const e of enemies) if (e.alive && !e.flying) { const d = distXZ(e.pos, c); if (Math.abs(d - r) < 3.5 + e.radius) withKind('nature', () => damageEnemy(e, 7 * mods.dmg, c, e.huge ? 0 : 14, true)); }
  dust(V(c.x, heightAt(c.x, c.z), c.z), 10, r, 3); sound.crumble(V(c.x, heightAt(c.x, c.z), c.z)); S.shake = Math.max(S.shake, .5);
}
export function updateRoots(dt) {
  for (const o of roots) {
    o.t += dt;
    const grow = Math.min(1, o.t / .22), shrink = Math.min(1, (o.life - o.t) / .5);
    o.m.scale.y = o.s * Math.max(.01, (1 - Math.pow(1 - grow, 3)) * shrink);
    if (o.t >= o.life) { scene.remove(o.m); o.done = true; }
  }
  prune(roots, o => !o.done);
  for (const e of enemies) {
    if (!e.alive) continue;
    if (e.rootT > 0) e.rootT -= dt;
    if (e.burnT > 0) { // combo Raízes em chamas: dano contínuo
      e.burnT -= dt; e.burnTick -= dt;
      if (Math.random() < .5) fire(e.pos.clone().add(V(rv(.5), e.height * .5, rv(.5))), 2, .6, 2, 1.5, .5);
      if (e.burnTick <= 0) { e.burnTick = .5; damageEnemy(e, 2 * mods.dmg * elemMul('fire'), e.pos, 0); }
    }
  }
}

// ======================= runas desenhadas com o indicador =======================
// Com o gesto "apontar" (☝️) o jogo grava o caminho da ponta do dedo. Ao baixar o dedo,
// o reconhecedor $1 compara o desenho com os modelos; se parecer o bastante, lança a runa.
export const RUNES = {
  circle: { icon: '⭕', name: 'Anel de cura', how: 'Diga "cura", aperte C ou desenhe um círculo na tela: cura 35 de vida.', cost: 30 },
  triangle: { icon: '🔺', name: 'Pilares de fogo', how: 'Diga "pilares", aperte V ou desenhe um triângulo na tela: colunas de fogo onde você mira.', cost: 35 },
  zigzag: { icon: '⚡', name: 'Fúria do trovão', how: 'Diga "fúria", aperte B ou desenhe um Z na tela: raios caem nos 8 inimigos mais perto.', cost: 40 },
  square: { icon: '🧱', name: 'Muralha de pedra', how: 'Diga "muralha", aperte N ou desenhe um quadrado na tela: uma muralha de espinhos sobe na sua frente.', cost: 35 },
  golem: { icon: '🗿', name: 'Golem aliado', how: 'Diga "golem" ou aperte G: um golem de pedra sobe da terra e luta do seu lado por 25 s. Recarga de 30 s.', cost: 45 },
  hourglass: { icon: '⌛', name: 'Parar o tempo', how: 'Feche os DOIS punhos juntos por meio segundo, diga "tempo" ou aperte T: os inimigos congelam por 4 s. Golpes nesse tempo ficam guardados e explodem juntos quando o tempo volta. Recarga de 20 s.', cost: 50 }
};
export const rune = { pts: [], t: 0, last: null };
function updateRuneStroke(g, hand, now) {
  // desenhar runa com a mão foi desligado: o indicador levantado é o gesto de ANDAR, e a câmera
  // não pegava bem o desenho. Runas agora: voz, teclas, toque na tela; ampulheta = dois punhos.
  if (!settings.handRunes) { rune.pts.length = 0; return; }
  if (g === 'point') {
    const p = hand.pts[8], last = rune.pts[rune.pts.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 3) rune.pts.push({ x: p.x, y: p.y, t: now });
    while (rune.pts.length && now - rune.pts[0].t > 2500) rune.pts.shift(); // só os últimos 2,5 s
    return;
  }
  if (rune.pts.length >= 12) {
    const pts = rune.pts; let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (len > innerHeight * .35) {
      const r = recognize(pts), closed = closedness(pts) < .18;
      const ok = r.name && r.score > .74 && (r.name === 'zigzag' ? !closed : closed);
      if (ok) castRune(r.name, centroidOf(pts)); else if (len > innerHeight * .6) { spellPop('❔', 'Runa não reconhecida', false); track('rune_fail', r.name || 'nada', r.score); }
    }
  }
  rune.pts.length = 0;
}
const centroidOf = pts => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
export function castRune(name, screenPt) {
  if (RUNES[name] && (!(name === 'golem' || name === 'hourglass') || learned(name))) setTimeout(() => learn('rune:' + name), 50); // Livro do Aprendiz
  const R = RUNES[name];
  if (name === 'hourglass' && (timeStop.t > 0 || now0() < (cd.timestop || 0))) { spellPop('⌛', 'Ampulheta recarregando', false); return; }
  if ((name === 'golem' || name === 'hourglass') && lockedMsg(name)) return; // magias dos Santuários Antigos (world/ancient.js)
  if (name === 'golem' && now0() < (cd.golem || 0)) { spellPop('🗿', 'Golem recarregando', false); return; }
  if (name === 'golem') { if (!spend('rune', R.cost)) return; cd.golem = now0() + 30000; summonGolem(); spellPop(R.icon, R.name, false); stat('casts', 1); return; }
  if (!ready('rune') || !spend('rune', R.cost)) return;
  if (name === 'hourglass') { cd.timestop = now0() + 20000; castTimeStop(); cd.rune = now0() + 1500; return; }
  cd.rune = now0() + 5000; rune.last = { name, t: .8 };
  spellPop(R.icon, R.name, false); stat('casts', 1); stat('runes', 1); vibrate(50);
  const target = assist(aimPoint(screenPt || center())), g = V(player.x, groundY(player.x, player.z), player.z);
  if (name === 'circle') {
    stats.hp = Math.min(stats.maxHp, stats.hp + 35); shockRing(g, [1, 4, 1.4], 1, 14, .8, .3); sound.heal(g);
    for (let i = 0; i < 60; i++) glow.add(g.x + rv(4), g.y + rand(0, 1), g.z + rv(4), rv(1), rand(2, 6), rv(1), rand(1, 1.8), .35, .1, [1.2, 5, 1.6], [.2, 1, .3], 1, .5, -1);
  } else if (name === 'triangle') {
    for (let i = 0; i < 5; i++) setTimeout(() => {
      const a = i / 5 * Math.PI * 2, p = V(target.x + Math.cos(a) * 5, 0, target.z + Math.sin(a) * 5); p.y = heightAt(p.x, p.z);
      beam(p, [6, 2, .5], 35, 2.2, .9); fire(p, 20, 2, 4, 4, .9); embers(p, 15, 2); igniteArea(p, 3, 3);
      for (const e of enemies) if (e.alive && distXZ(e.pos, p) < 5) react(e, 'fire', p);
      hurtArea(p, 4.5, 6 * mods.dmg * elemMul('fire'), 10); shockRing(p, [5, 1.5, .4], 1, 7, .5, .3); flashLight(p.clone().add(V(0, 4, 0)), '#ff8a3a', 900, .4);
      sound.boom?.(p); S.shake = Math.max(S.shake, .8);
    }, i * 140);
    punch(.012, .6);
  } else if (name === 'zigzag') {
    const list = enemies.filter(e => e.alive && !e.cloak && distXZ(e.pos, player) < 55).sort((a, b) => distXZ(a.pos, player) - distXZ(b.pos, player)).slice(0, 8);
    if (!list.length) strike(target);
    list.forEach((e, i) => setTimeout(() => { if (e.alive) strike(e.pos.clone()); }, i * 120));
    punch(.01, .4);
  } else if (name === 'square') {
    const f = flatForward(), side = V(-f.z, 0, f.x), c = V(player.x, 0, player.z).addScaledVector(f, 9);
    for (let i = -7; i <= 7; i++) { const x = c.x + side.x * i * 1.4, z = c.z + side.z * i * 1.4; spike(x, z, rand(1.1, 1.6), .1, 7); }
    for (const e of enemies) {
      if (!e.alive || e.flying) continue;
      const rel = V(e.pos.x - c.x, 0, e.pos.z - c.z), along = rel.dot(side), across = rel.dot(f);
      if (Math.abs(along) < 11 && Math.abs(across) < 3) { damageEnemy(e, 6 * mods.dmg, c, e.huge ? 0 : 18, true); e.stun = Math.max(e.stun, 1.5); }
    }
    dust(c, 20, 10, 3); sound.crumble(c); S.shake = Math.max(S.shake, 1); punch(.008, .5);
  }
}
// ======================= magias de duas mãos =======================
const two = { prevDist: 0, closeT: 0, pushA: 0, pushB: 0 };
function updateTwoHands(now) {
  const a = S.hand, b = S.hand2;
  if (!a || !b) { two.closeT = 0; return; }
  // palmas: as duas palmas se aproximam rápido até quase encostar
  const d = Math.hypot(a.pts[9].x - b.pts[9].x, a.pts[9].y - b.pts[9].y) / innerHeight;
  if (d > .32) two.closeT = now;
  if (d < .14 && now - two.closeT < 450 && a.gesture === 'open' && b.gesture === 'open') { two.closeT = 0; castClap(); }
  // empurrão duplo: as duas mãos abertas avançando para a câmera quase juntas
  if (a.motion === 'push') two.pushA = now;
  if (b.push) two.pushB = now;
  if (two.pushA && two.pushB && Math.abs(two.pushA - two.pushB) < 300) { two.pushA = two.pushB = 0; castTidal(); }
}
export function castClap() {
  if (!ready('clap') || !spend('clap', 45)) return;
  cd.clap = now0() + 8000; shareCast('nova', V(player.x, 0, player.z)); spellPop('👏', 'Explosão arcana', true); stat('casts', 1); stat('twohands', 1); vibrate([40, 30, 80]);
  const g = V(player.x, groundY(player.x, player.z), player.z);
  hurtArea(g, 18, 10 * mods.dmg, 28, true, true);
  shockRing(g, [4, 2.4, 6.5], 3, 45, .7, .4); shockRing(g, [2, 1, 4], 3, 25, 1.1, .2);
  bigHit(V(g.x, g.y + .2, g.z), .85, { ground: true, size: 30, colors: ['#120a2e', '#e9d5ff'], runeColor: [1.6, 1, 2.6] });
  for (let i = 0; i < 70; i++) { const a = rand(0, 7), d = V(Math.cos(a), 0, Math.sin(a)); glow.add(g.x + d.x * 3, g.y + rand(.5, 2.5), g.z + d.z * 3, d.x * rand(15, 30), rand(0, 6), d.z * rand(15, 30), rand(.5, 1), .35, .08, [4, 2, 7], [1, .3, 2], 1, .4, 0); }
  flashLight(g.clone().add(V(0, 3, 0)), '#c4a0ff', 1500, .5); S.screenFlash = .35; S.shake = 2; punch(.025, 1.3); sound.wave(); scare(g, 60);
}
export const tides = [];
const tideMat = new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, opacity: { value: 1 } },
  vertexShader: 'varying vec2 vUv; uniform float time; void main(){ vUv = uv; vec3 p = position; p.y += sin(p.x * .5 + time * 4.0) * .4 * uv.y; p.z += uv.y * uv.y * 2.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }',
  fragmentShader: `uniform float time; uniform float opacity; varying vec2 vUv;
    void main(){ float foam = smoothstep(.75, 1.0, vUv.y) + .25 * sin(vUv.x * 60.0 + time * 6.0) * smoothstep(.5, 1.0, vUv.y);
      vec3 col = mix(vec3(.05, .25, .45), vec3(.9, .97, 1.0), clamp(foam, 0., 1.));
      gl_FragColor = vec4(col, (.55 + foam * .4) * opacity * smoothstep(0., .08, vUv.x) * smoothstep(1., .92, vUv.x));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide
});
const tideGeo = new THREE.PlaneGeometry(34, 7, 40, 8).translate(0, 3.5, 0);
export function castTidal() {
  if (!ready('tidal') || !spend('tidal', 50)) return;
  cd.tidal = now0() + 10000; spellPop('🌊', 'Maremoto', true); stat('casts', 1); stat('twohands', 1); vibrate([60, 40, 60]);
  const f = flatForward(), m = new THREE.Mesh(tideGeo, tideMat.clone());
  const pos = V(player.x, 0, player.z).addScaledVector(f, 4);
  m.rotation.y = Math.atan2(f.x, f.z); scene.add(m);
  tides.push({ m, pos, f, life: 2.2, hit: new Set() }); S.shake = 1.4; punch(.015, .9); sound.wave();
  bigHit(null, .7, { colors: ['#04213b', '#bae6fd'], runes: false }); nz(2.5, { f0: 900, f1: 120, gain: .5, attack: .2, rev: .6 }); // rugido de água
}
export function updateTides(dt, now) {
  for (const t of tides) {
    t.life -= dt; t.pos.addScaledVector(t.f, 30 * dt); t.pos.y = groundY(t.pos.x, t.pos.z) - .3;
    t.m.position.copy(t.pos); t.m.material.uniforms.time.value = now / 1000; t.m.material.uniforms.opacity.value = Math.min(1, t.life * 2);
    const side = V(-t.f.z, 0, t.f.x);
    for (let i = 0; i < 8; i++) { const s = rv(16), p = t.pos.clone().addScaledVector(side, s); glow.add(p.x, p.y + rand(5, 7), p.z, t.f.x * 30 + rv(3), rand(1, 4), t.f.z * 30 + rv(3), rand(.4, .8), .5, .2, [2.4, 2.6, 2.8], [1, 1.1, 1.2], .8, .3, 10); }
    for (const e of enemies) {
      if (!e.alive || t.hit.has(e) || e.flying) continue;
      const rel = V(e.pos.x - t.pos.x, 0, e.pos.z - t.pos.z);
      if (Math.abs(rel.dot(side)) < 17 && Math.abs(rel.dot(t.f)) < 3) { t.hit.add(e); withKind('water', () => damageEnemy(e, 7 * mods.dmg, t.pos, e.huge ? 0 : 30, true)); react(e, 'water'); }
    }
    for (const o of near(t.pos.x, t.pos.z, 14)) if (!o.dead && o.kind !== 'building' && Math.abs(V(o.pos.x - t.pos.x, 0, o.pos.z - t.pos.z).dot(t.f)) < 3) { if (o.kind === 'tree') topple(o, t.pos); }
    if (t.life <= 0) { scene.remove(t.m); t.m.material.dispose(); }
  }
  prune(tides, t => t.life > 0);
}

// ======================= esquiva =======================
// Um pulo rápido de ~9 m para onde você está andando (ou para trás se estiver parado).
// Fica invulnerável por um instante: serve para fugir do golpe que o inimigo avisou.
export function dash(dirX = 0, dirZ = 0) {
  if (!S.playing || S.paused || !ready('dash')) return;
  cd.dash = now0() + 1400; player.dashAt = performance.now(); // para a esquiva perfeita
  let f = V(dirX, 0, dirZ); if (f.lengthSq() < .01) f = flatForward().negate(); f.normalize();
  player.pushX = f.x * 38; player.pushZ = f.z * 38; player.invuln = Math.max(player.invuln, .45);
  const p = V(player.x, groundY(player.x, player.z) + 1, player.z);
  for (let i = 0; i < 26; i++) glow.add(p.x + rv(.6), p.y + rv(.8), p.z + rv(.6), -f.x * rand(6, 14), rand(0, 2), -f.z * rand(6, 14), rand(.25, .5), .35, .05, [2.2, 2.8, 4], [.4, .6, 1.2], 1, .5, 0);
  dust(V(p.x, p.y - 1, p.z), 6, 1.5, 2); punch(.004, .35); sound.blink(); vibrate(25);
}

// ======================= cristais de gelo =======================
// Uma InstancedMesh desenha até 160 cristais numa chamada só: a placa recebe a mesma forma
// uma vez e uma lista de posições/rotações. Criar 160 Meshes separadas custaria 160 chamadas.
const shardGeo = new THREE.OctahedronGeometry(1, 0).scale(.35, 1.6, .35);
const shardMat = std({ color: '#cfefff', emissive: new THREE.Color(.35, .9, 1.6), roughness: .08, metalness: .1, transparent: true, opacity: .85 });
const SHARDS = 160, shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARDS);
shardMesh.frustumCulled = false; shardMesh.count = 0; scene.add(shardMesh);
const shards = []; const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _ss = V(), _se = new THREE.Euler();
// v = velocidade (0 = cristal parado preso no chão/inimigo); life em segundos
export function addShard(p, v, life, size, rot) {
  if (shards.length >= SHARDS) shards.shift();
  shards.push({ p: p.clone(), v: v.clone(), life, max: life, size, rot: rot || V(rand(0, 6), rand(0, 6), rand(0, 6)), spin: v.lengthSq() > 0 ? V(rv(8), rv(8), rv(8)) : V() });
}
// ao congelar: um "ninho" de cristais saindo do chão em volta do inimigo
export function crystalCluster(p, radius, life) {
  const n = 6 + Math.round(radius * 2);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + rv(.3), d = radius * rand(.6, 1.1), q = V(p.x + Math.cos(a) * d, groundY(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d), p.z + Math.sin(a) * d);
    addShard(q, V(), life, rand(.6, 1.3) * (1 + radius * .25), V(Math.sin(a) * .5, 0, -Math.cos(a) * .5)); // inclinado para fora
  }
}
export function updateShards(dt) {
  let n = 0;
  for (const s of shards) {
    s.life -= dt; if (s.life <= 0) continue;
    if (s.v.lengthSq() > 0) { s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); s.rot.x += s.spin.x * dt; s.rot.y += s.spin.y * dt; if (s.p.y < groundY(s.p.x, s.p.z)) s.life = 0; }
    const k = Math.min(1, s.life / Math.min(.4, s.max), (s.max - s.life) / .12 + .2); // nasce crescendo, some encolhendo
    _sm.compose(s.p, _sq.setFromEuler(_se.set(s.rot.x, s.rot.y, s.rot.z)), _ss.setScalar(s.size * k));
    shardMesh.setMatrixAt(n++, _sm);
  }
  prune(shards, s => s.life > 0);
  shardMesh.count = n; shardMesh.instanceMatrix.needsUpdate = true;
}
// ======================= meia-lua do corte (shader) =======================
// O anel é desenhado com um degradê calculado por pixel: borda de fora branca e fina (o "fio"),
// rastro azul que some para dentro, e as pontas afinando. Tudo a partir da posição do pixel no anel.
export const crescentMat = new THREE.ShaderMaterial({
  uniforms: { opacity: { value: 1 }, tint: { value: new THREE.Color(3.2, 1.7, .35) } }, // tint: cor do corte (Visual do mago)
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform float opacity; uniform vec3 tint; varying vec2 vP;
    void main(){
      float r = length(vP), t = clamp((r - .62) / .38, 0.0, 1.0);    // 0 = dentro, 1 = fio
      float a = abs(atan(vP.y, vP.x)) / 1.15;                          // 0 = meio, 1 = ponta
      float ends = 1.0 - pow(clamp(a, 0.0, 1.0), 3.0);
      float edge = pow(t, 14.0) * 3.0, trail = pow(t, 2.2) * .9;
      vec3 c = (vec3(6.0) + tint * 1.2) * edge + tint * trail; // fio quase branco, rastro na cor do corte (dourado = padrão)
      gl_FragColor = vec4(c * ends * opacity, 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
});

// nuvem de vapor (fogo encontrou gelo)
export function steamBurst(p) {
  for (let i = 0; i < 12; i++) smk.add(p.x + rv(1), p.y + rand(.5, 2.5), p.z + rv(1), rv(3), rand(2, 5), rv(3), rand(1.5, 2.5), .55, .6, [.9, .95, 1], [.8, .85, .9], 1, 0, 5);
  sound.freeze?.(p);
}
