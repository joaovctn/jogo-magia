// Variantes de magia: cada gesto pode lançar a magia original OU uma variante conquistada no Grimório.
// @imports-begin
import * as THREE from 'three';
import { meta, saveMeta } from '../meta/talents.js';
import { S, mods, player, stats } from '../state.js';
import { settings } from '../core/settings.js';
import { SPELL, boltMat, cd, crystalCluster, flatForward, freezeEnemy, notifyCast, now0, ready, steamBurst, tube, withKind, zigzag } from './spells.js';
import { sound } from '../core/audio.js';
import { std } from '../core/materials.js';
import { V, distXZ, prune } from '../core/util.js';
import { camera, scene } from '../core/engine.js';
import { rand, rv } from '../core/math.js';
import { groundY } from '../world/buildings.js';
import { implode, punch, shockRing } from '../fx/spellfx.js';
import { damageEnemy, enemies, hurtArea, shots } from '../enemies/enemies.js';
import { popNumber } from '../ui/hud.js';
import { bolts } from '../fx/destruction.js';
import { fire, glow, smk, sparks } from '../fx/particles.js';
import { stat } from '../meta/stats.js';
import { toast } from '../meta/achievements.js';
import { bigHit, inkFrame, runeBurst } from '../fx/impact.js';
// @imports-end
// Assim dá para montar um estilo de mago (gelo controla, fogo explode, raio encadeia, arcano engana)
// sem decorar gestos novos. Os combos entre estilos estão no fim do arquivo.
export const ALTS = {
  icewall: { slot: 'ice', icon: '🧊', name: 'Parede de gelo', style: 'Gelo', how: 'Chifrinho: ergue uma muralha à frente que segura inimigos e flechas por 10 s.', cost: 30, cd: 8000, level: 6, pts: 1 },
  prison: { slot: 'roots', icon: '💠', name: 'Prisão de cristal', style: 'Gelo', how: 'Hang loose: congela todos os inimigos numa área de 9 m.', cost: 35, cd: 9000, level: 7, pts: 1 },
  embers: { slot: 'meteor', icon: '🔥', name: 'Chuva de brasas', style: 'Fogo', how: 'Punho: brasas caem numa área por 5 s, queimando tudo.', cost: 35, cd: 6000, level: 8, pts: 2 },
  phoenix: { slot: 'blink', icon: '🐦‍🔥', name: 'Fênix', style: 'Fogo', how: 'Três dedos: voo rápido de 24 m queimando quem estiver no caminho.', cost: 25, cd: 5000, level: 9, pts: 1 },
  totem: { slot: 'storm', icon: '🗿', name: 'Totem elétrico', style: 'Raio', how: 'Dois dedos: finca um totem que dá choque no inimigo mais perto por 10 s.', cost: 30, cd: 9000, level: 10, pts: 2 },
  tempest: { slot: 'tornado', icon: '🌩️', name: 'Tempestade pessoal', style: 'Raio', how: 'Varrer de lado: uma nuvem segue você por 12 s lançando raios ao redor.', cost: 40, cd: 14000, level: 11, pts: 2 },
  clone: { slot: 'shield', icon: '👥', name: 'Clone ilusório', style: 'Arcano', how: 'Joinha: um clone atrai os inimigos por 8 s.', cost: 30, cd: 12000, level: 6, pts: 1 },
  blackhole: { slot: 'quake', icon: '🕳️', name: 'Buraco negro', style: 'Arcano', how: 'Bater para baixo: puxa todos para o centro e implode. Meteoro dentro = Supernova.', cost: 45, cd: 12000, level: 12, pts: 2 }
};
meta.lvl ??= { xp: 0, level: 1, points: 0, evo: [] };
meta.lvl.alt ??= {}; // gesto → variante escolhida
// variante ativa de um gesto (ou null = magia original). No modo livre e com "todas liberadas" vale a escolha mesmo sem ter conquistado.
export function altOf(slot) {
  const id = meta.lvl.alt[slot]; if (!id || !ALTS[id]) return null;
  return meta.lvl.spells?.includes(id) || S.mode === 'free' || settings.allSpells ? id : null;
}
export const canUnlockAlt = id => { const a = ALTS[id]; return a && !meta.lvl.spells.includes(id) && meta.lvl.level >= a.level && meta.lvl.points >= a.pts; };
export function unlockAlt(id) { if (!canUnlockAlt(id)) return false; meta.lvl.points -= ALTS[id].pts; meta.lvl.spells.push(id); meta.lvl.alt[ALTS[id].slot] = id; saveMeta(); return true; }
export function chooseAlt(slot, id) { meta.lvl.alt[slot] = id; saveMeta(); }
// como lançar uma variante: ela usa o MESMO gesto (e a mesma tecla) da magia original do encaixe
export function altHow(id) {
  const a = ALTS[id], b = SPELL[a.slot];
  return { base: b, gesture: b.how.split('.')[0], key: b.key.replace(' (segure)', ', segurando'), effect: a.how.replace(/^[^:]+:\s*/, '') };
}
// aviso único na primeira partida com a variante ativa (para ninguém ficar sem saber como usar)
meta.altSeen ??= {};
export function announceAlts() {
  for (const id of Object.values(meta.lvl.alt || {})) {
    if (!id || meta.altSeen[id] || !ALTS[id]) continue;
    meta.altSeen[id] = true; saveMeta();
    const h = altHow(id);
    toast(`${ALTS[id].icon} ${ALTS[id].name} está no lugar de ${h.base.icon} ${h.base.name}`, `Gesto: ${h.gesture} · tecla ${h.key}. ${h.effect}`);
    return; // um por partida, para não encher a tela
  }
}

// pagar mana e recarga das variantes (mesmas regras das magias normais)
function pay(id) {
  const a = ALTS[id]; if (!ready(id)) return false;
  const c = a.cost * mods.cost; if (stats.mp < c) { sound.nomana(); return false; } stats.mp -= c;
  cd[id] = now0() + a.cd; notifyCast(id); return true;
}
const live = { walls: [], zones: [], totems: [], clouds: [], holes: [], fogs: [], phoenix: null };
export const decoy = { alive: false, x: 0, z: 0, y: 0, radius: 1, hit() {} };

// ---------- GELO ----------
const iceMat = std({ color: '#cfefff', emissive: new THREE.Color(.25, .6, 1.1), roughness: .05, metalness: .1, transparent: true, opacity: .82 });
const blockGeo = new THREE.BoxGeometry(1, 1, 1);
export function castIceWall() {
  if (!pay('icewall')) return;
  const f = flatForward(), r = V(-f.z, 0, f.x), c = V(player.x + f.x * 7, 0, player.z + f.z * 7);
  const g = new THREE.Group(); scene.add(g);
  for (let i = -5; i <= 5; i++) {
    const p = c.clone().addScaledVector(r, i * 1.05), h = rand(2.6, 3.6), b = new THREE.Mesh(blockGeo, iceMat);
    b.position.set(p.x, groundY(p.x, p.z) + h / 2 - .2, p.z); b.scale.set(1.1, h, 1.2); b.rotation.y = Math.atan2(r.x, r.z) + rv(.15); b.castShadow = true; g.add(b);
    if (i % 3 === 0) crystalCluster(p, .4, 10); // cristais pequenos na base
  } shockRing(V(c.x, groundY(c.x, c.z), c.z), [1.5, 3, 5], 1, 8, .6, .3); sound.icewall(c); S.shake = .7; S.hitStop = Math.max(S.hitStop, .06);
  live.walls.push({ g, c, r, f, life: 10, grow: 0 });
}
export function castPrison(target) {
  if (!pay('prison')) return;
  shockRing(target, [2, 3.5, 6], 1, 9.5, .7, .3); implode(target.clone().add(V(0, 1, 0)), [1.5, 2.8, 5], 40, 9);
  let n = 0;
  for (const e of enemies) if (e.alive && distXZ(e.pos, target) < 9) { freezeEnemy(e); crystalCluster(e.pos, e.radius + .5, e.frozen || 2); n++; }
  if (n >= 3) popNumber(target.clone().add(V(0, 3, 0)), `${n} CONGELADOS!`, '#bae6fd');
  sound.freeze(target); sound.icewall(target); runeBurst(V(target.x, groundY(target.x, target.z) + .2, target.z), { ground: true, size: 20, color: [.8, 1.6, 2.6] });
}
// ---------- FOGO ----------
export function castEmbers(target) {
  if (!pay('embers')) return;
  live.zones.push({ p: target.clone(), r: 9, life: 5, tick: 0 });
  shockRing(target, [5, 2, .4], 2, 9, .5, .3); sound.burn(target); runeBurst(V(target.x, groundY(target.x, target.z) + .2, target.z), { ground: true, size: 20, color: [2.4, .8, .2] });
}
export function castPhoenix() {
  if (!pay('phoenix')) return;
  const f = flatForward();
  live.phoenix = { f, t: .5, hit: new Set() };
  player.pushX = f.x * 48; player.pushZ = f.z * 48; player.invuln = Math.max(player.invuln, .7);
  sound.whoosh(); punch(.012, .7); inkFrame(.06, '#3a0c02', '#ffcf7a');
}
// ---------- RAIO ----------
const totemMat = std({ color: '#3b3346', roughness: .8 });
const crystalTop = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.5, 7) });
export function castTotem(target) {
  if (!pay('totem')) return;
  const g = new THREE.Group(), y = groundY(target.x, target.z);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.35, .5, 2.2, 8), totemMat); base.position.y = 1.1; base.castShadow = true; g.add(base);
  const top = new THREE.Mesh(new THREE.OctahedronGeometry(.4, 0), crystalTop); top.position.y = 2.6; g.add(top);
  g.position.set(target.x, y, target.z); scene.add(g);
  live.totems.push({ g, top, life: 10, zap: 0 });
  shockRing(V(target.x, y, target.z), [2, 2, 6], 1, 5, .5, .3); sound.thunder(target); runeBurst(V(target.x, y + .2, target.z), { ground: true, size: 12, color: [.8, 1.1, 2.8] });
}
export function castTempest() {
  if (!pay('tempest')) return;
  live.clouds.push({ life: 12, zap: .5 }); sound.thunder?.(V(player.x, 0, player.z));
}
// raio pequeno de A até B (reaproveita o visual do raio em cadeia)
export function zap(from, to) { sound.zap(to);
  const geo = tube(zigzag(from, to, 8, 1.2), .1), m = new THREE.Mesh(geo, boltMat); scene.add(m); bolts.push({ mesh: m, life: .14 });
  sparks(to, 8, [2.5, 2.5, 7], 5);
}
// ---------- ARCANO ----------
export function castClone() {
  if (!pay('clone')) return;
  const f = flatForward(), p = V(player.x + f.x * 4, 0, player.z + f.z * 4);
  // o clone é uma silhueta brilhante do mago (cajado + manto) que pisca enquanto atrai os inimigos
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, .8, 2.4), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false });
  const robe = new THREE.Mesh(new THREE.ConeGeometry(.5, 1.6, 16), mat); robe.position.y = .8; g.add(robe);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), mat); head.position.y = 1.8; g.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(.3, .6, 14), mat); hat.position.y = 2.2; g.add(hat);
  g.position.set(p.x, groundY(p.x, p.z), p.z); scene.add(g);
  Object.assign(decoy, { alive: true, x: p.x, z: p.z, y: g.position.y, g, life: 8, hp: 60, hit(d) { this.hp -= d; sparks(V(this.x, this.y + 1, this.z), 6, [2, 1.2, 4], 4); if (this.hp <= 0) this.life = 0; } });
  implode(V(p.x, g.position.y + 1, p.z), [1.5, 1, 3], 30, 3); sound.clone();
}
const holeMat = new THREE.MeshBasicMaterial({ color: '#000000' });
const holeRing = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, .8, 4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
export function castBlackHole(target) {
  if (!pay('blackhole')) return;
  const p = target.clone().add(V(0, 2.5, 0));
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), holeMat); core.position.copy(p); scene.add(core);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.4, 48), holeRing); ring.position.copy(p); scene.add(ring);
  live.holes.push({ p, core, ring, life: 3.5 }); sound.implode(p); S.shake = .8; inkFrame(.05, '#05010d', '#d8b4fe');
}

// ---------- atualização de tudo que fica no mundo ----------
export function updateAlts(dt, now) {
  // paredes de gelo: crescem, empurram inimigos para fora, bloqueiam flechas, derretem
  for (const w of live.walls) {
    w.life -= dt; w.grow = Math.min(1, w.grow + dt * 5); w.g.scale.y = w.grow * (w.life < 1 ? w.life : 1);
    for (const e of enemies) {
      if (!e.alive || e.fly) continue;
      const dx = e.pos.x - w.c.x, dz = e.pos.z - w.c.z, along = dx * w.r.x + dz * w.r.z, across = dx * w.f.x + dz * w.f.z;
      if (Math.abs(along) < 6 && Math.abs(across) < e.radius + .8) { const s = Math.sign(across) || 1; e.pos.x += w.f.x * s * (e.radius + .8 - Math.abs(across)); e.pos.z += w.f.z * s * (e.radius + .8 - Math.abs(across)); }
    }
    for (const s of shots) if (!s.friendly) { const p = s.mesh.position, dx = p.x - w.c.x, dz = p.z - w.c.z; if (Math.abs(dx * w.r.x + dz * w.r.z) < 6 && Math.abs(dx * w.f.x + dz * w.f.z) < 1 && p.y < groundY(p.x, p.z) + 3.5) { s.life = 0; sparks(p.clone(), 6, [1.5, 3, 5], 4); } }
    if (w.life <= 0) { scene.remove(w.g); for (let i = 0; i < 20; i++) glow.add(w.c.x + rv(5), w.c.y + rand(0, 3), w.c.z + rv(5), rv(2), rand(-1, 2), rv(2), .8, .4, .1, [1.5, 3, 4], [.4, .8, 1], 1, .5, 6); }
  }
  prune(live.walls, w => w.life > 0);
  // chuva de brasas
  for (const z of live.zones) {
    z.life -= dt; z.tick -= dt;
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * z.r; glow.add(z.p.x + Math.cos(a) * d, z.p.y + rand(8, 16), z.p.z + Math.sin(a) * d, rv(1), -rand(14, 22), rv(1), rand(.5, .9), .3, .1, [5, 2, .4], [1.2, .3, 0], 1, 0, 0); }
    if (Math.random() < .5) fire(z.p.clone().add(V(rv(z.r * .7), 0, rv(z.r * .7))), 3, .4, 1.5, 1.2);
    if (z.tick <= 0) { z.tick = .5; withKind('fire', () => hurtArea(z.p, z.r, .9 * mods.dmg, 1)); for (const e of enemies) if (e.alive && distXZ(e.pos, z.p) < z.r) e.burnT = Math.max(e.burnT || 0, 1.5); }
  }
  prune(live.zones, z => z.life > 0);
  // fênix: rastro de fogo queimando quem estiver no caminho
  const ph = live.phoenix;
  if (ph) {
    ph.t -= dt; const p = V(player.x, groundY(player.x, player.z) + 1, player.z);
    for (let i = 0; i < 14; i++) glow.add(p.x + rv(1.2), p.y + rv(.8), p.z + rv(1.2), -ph.f.x * rand(4, 12) + rv(3), rand(0, 4), -ph.f.z * rand(4, 12) + rv(3), rand(.4, .8), .5, .1, [5, 2.2, .4], [1.2, .3, 0], 1, 0, 0);
    withKind('fire', () => { for (const e of enemies) if (e.alive && !ph.hit.has(e) && distXZ(e.pos, p) < 3 + e.radius) { ph.hit.add(e); damageEnemy(e, 2.5 * mods.dmg, p, 8); e.burnT = Math.max(e.burnT || 0, 3); } });
    if (ph.t <= 0) live.phoenix = null;
  }
  // totens: choque no inimigo mais perto a cada 0,8 s
  for (const t of live.totems) {
    t.life -= dt; t.zap -= dt; t.top.rotation.y += dt * 3; t.top.position.y = 2.6 + Math.sin(now / 200) * .1;
    if (t.zap <= 0) {
      t.zap = .8; let best = null, bd = 16;
      for (const e of enemies) if (e.alive) { const d = distXZ(e.pos, t.g.position); if (d < bd) { bd = d; best = e; } }
      if (best) { const from = t.top.getWorldPosition(V()); zap(from, best.pos.clone().add(V(0, best.height * .6, 0))); withKind('bolt', () => damageEnemy(best, 1.2 * mods.dmg, from, 2)); if (best.wet > 0) best.stun = Math.max(best.stun, .6); }
    }
    if (t.life <= 0) { scene.remove(t.g); t.g.traverse(o => o.geometry?.dispose()); }
  }
  prune(live.totems, t => t.life > 0);
  // tempestade pessoal: nuvem sobre você, raio num inimigo próximo a cada ~1 s
  for (const c of live.clouds) {
    c.life -= dt; c.zap -= dt;
    const top = V(player.x, groundY(player.x, player.z) + 13, player.z);
    for (let i = 0; i < 2; i++) smk.add(top.x + rv(5), top.y + rv(1), top.z + rv(5), rv(1), rv(.3), rv(1), rand(2.5, 4), .5, .5, [.22, .22, .3], [.18, .18, .25], 1, 0, 3);
    if (c.zap <= 0) {
      c.zap = rand(.8, 1.3);
      const near = enemies.filter(e => e.alive && distXZ(e.pos, player) < 20);
      const e = near[Math.floor(Math.random() * near.length)];
      if (e) { const to = e.pos.clone().add(V(0, e.height * .5, 0)); zap(top.clone().add(V(rv(3), 0, rv(3))), to); withKind('bolt', () => hurtArea(e.pos, 3, 1.6 * mods.dmg, 3)); S.screenFlash = Math.max(S.screenFlash, .12); }
    }
  }
  prune(live.clouds, c => c.life > 0);
  // clone ilusório: pisca; os inimigos o escolhem como alvo (chooseTarget em enemies.js)
  if (decoy.alive) {
    decoy.life -= dt; decoy.g.rotation.y += dt; decoy.g.children.forEach(m => { m.material.opacity = .35 + Math.sin(now / 120) * .2; });
    if (decoy.life <= 0) { decoy.alive = false; scene.remove(decoy.g); decoy.g.traverse(o => o.geometry?.dispose()); decoy.g.children[0].material.dispose(); implode(V(decoy.x, decoy.y + 1, decoy.z), [1.5, 1, 3], 20, 2); }
  }
  // buraco negro: puxa, gira partículas para dentro e implode no fim
  for (const h of live.holes) {
    h.life -= dt; h.ring.lookAt(camera.position); h.ring.rotation.z += dt * 4;
    const k = Math.min(1, (3.5 - h.life) * 3); h.core.scale.setScalar(k * (1 + Math.sin(now / 60) * .05)); h.ring.scale.setScalar(k);
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, d = rand(6, 14), q = h.p.clone().add(V(Math.cos(a) * d, rv(3), Math.sin(a) * d)); const v = h.p.clone().sub(q).multiplyScalar(2.5); glow.add(q.x, q.y, q.z, v.x, v.y, v.z, .4, .35, .05, [2, .8, 4], [.6, .2, 1.2], 1, 0, 0); }
    for (const e of enemies) {
      if (!e.alive || e.huge) continue;
      const dx = h.p.x - e.pos.x, dz = h.p.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < 18 && d > .8) { const pull = 14 * (1 - d / 18) + 3; e.pos.x += dx / d * pull * dt; e.pos.z += dz / d * pull * dt; e.stun = Math.max(e.stun, .2); }
    }
    if (h.life <= 0) {
      scene.remove(h.core, h.ring); h.core.geometry.dispose(); h.ring.geometry.dispose();
      withKind('arcane', () => hurtArea(h.p, 6, 4 * mods.dmg, 16)); shockRing(V(h.p.x, groundY(h.p.x, h.p.z), h.p.z), [3, 1.5, 5], 1, 14, .6, .3);
      for (let i = 0; i < 40; i++) glow.add(h.p.x, h.p.y, h.p.z, rv(20), rv(14), rv(20), rand(.4, .8), .5, .1, [3, 1.4, 5], [.8, .3, 1.4], 1, .5, 10);
      S.screenFlash = .4; bigHit(h.p, .9, { colors: ['#05010d', '#e9d5ff'], runeColor: [1.6, .7, 2.6], sound: false });
    }
  }
  prune(live.holes, h => h.life > 0);
  // névoa cegante (combo): inimigos dentro ficam lentos e erram
  for (const f of live.fogs) {
    f.life -= dt;
    if (Math.random() < .8) smk.add(f.p.x + rv(f.r), f.p.y + rand(.5, 3), f.p.z + rv(f.r), rv(1), rand(0, .5), rv(1), rand(2.5, 4), .6, .55, [.85, .9, .95], [.8, .85, .9], 1, 0, 3);
    for (const e of enemies) if (e.alive && distXZ(e.pos, f.p) < f.r) e.blindT = .5;
  }
  prune(live.fogs, f => f.life > 0);
}

// ---------- combos entre estilos ----------
// chamado a cada explosão de fogo (meteoro): parede de gelo perto vira névoa; dentro do buraco negro = supernova
export function fireCombos(p) {
  let mult = 1;
  for (const w of live.walls) if (distXZ(w.c, p) < 9) {
    w.life = 0; live.fogs.push({ p: w.c.clone().setY(groundY(w.c.x, w.c.z)), r: 12, life: 6 });
    popNumber(w.c.clone().add(V(0, 4, 0)), 'NÉVOA CEGANTE!', '#e2e8f0'); stat('combos', 1); steamBurst(w.c);
  }
  for (const h of live.holes) if (h.p.distanceTo(p) < 9) { mult = 2; popNumber(h.p.clone().add(V(0, 3, 0)), 'SUPERNOVA!', '#f0abfc'); S.screenFlash = .7; stat('combos', 1); sound.supernova(); inkFrame(.18, '#000000', '#ffffff'); S.slowmo = Math.max(S.slowmo || 0, .8); }
  return mult;
}
export function resetAlts() {
  for (const w of live.walls) scene.remove(w.g);
  for (const t of live.totems) scene.remove(t.g);
  for (const h of live.holes) scene.remove(h.core, h.ring);
  if (decoy.alive) { scene.remove(decoy.g); decoy.alive = false; }
  for (const k of Object.keys(live)) if (Array.isArray(live[k])) live[k].length = 0;
  live.phoenix = null;
}
// contagem do que está ativo (diagnóstico e testes)
export const altCounts = () => Object.fromEntries(Object.entries(live).map(([k, v]) => [k, Array.isArray(v) ? v.length : v ? 1 : 0]));
