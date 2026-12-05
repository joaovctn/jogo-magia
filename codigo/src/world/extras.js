// Mundo vivo: baús escondidos, santuários, aldeões, fogo que se espalha,
// @imports-begin
import * as THREE from 'three';
import { flagAt, heightAt } from './terrain.js';
import { EDGE, F_BUILD, F_ROAD, F_WATER } from './mapdata.js';
import { M, boxGeo } from '../core/materials.js';
import { camera, scene } from '../core/engine.js';
import { S, mods, player, stats } from '../state.js';
import { fire, glow, smoke } from '../fx/particles.js';
import { clamp, rand, rv } from '../core/math.js';
import { earn, meta, saveMeta } from '../meta/talents.js';
import { V, distXZ, prune } from '../core/util.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { vibrate } from '../ui/feedback.js';
import { groundY } from './buildings.js';
import { damageEnemy, enemies, spawnEnemy } from '../enemies/enemies.js';
import { near, pushOut } from './things.js';
import { weather } from '../core/weather.js';
import { damagePlayer } from '../player.js';
import { topple } from '../fx/destruction.js';
import { MOBILE, Q } from '../config.js';
import { TEX } from '../core/textures.js';
import { day } from '../core/daynight.js';
import { flushStats, stat, stats2 } from '../meta/stats.js';
import { elemMul, react } from '../magic/elements.js';
import { animateRig, ball, humanoid, lathe, skinRig } from '../enemies/rig.js';
import { mergeStatic } from '../core/merge.js';
// @imports-end
// marcas no chão (queimado e brasa) e vaga-lumes e estrelas cadentes à noite.
import { level as tLevel } from '../meta/talents.js';

// sorteio com semente fixa: os baús ficam sempre no mesmo lugar para todo mundo
function seeded(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296); }
const okGround = (x, z) => !(flagAt(x, z) & (F_WATER | F_BUILD | F_ROAD));
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignora */ } };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };

// ======================= baús =======================
export const chests = [];
const opened = new Set(load('reino-baus', []));
function buildChests() {
  const r = seeded(1234);
  const base = boxGeo(1.1, .6, .7), lidG = boxGeo(1.12, .25, .72).translate(0, .12, .36), band = boxGeo(1.14, .64, .08);
  while (chests.length < 16) {
    const x = (r() - .5) * 1500, z = (r() - .5) * 1500;
    if (!okGround(x, z) || Math.hypot(x, z) < 60) continue;
    const g = new THREE.Group(), lid = new THREE.Group();
    g.add(new THREE.Mesh(base, M.wood)); for (const s of [-.35, .35]) g.add(new THREE.Mesh(band, M.gold).translateX(s));
    lid.position.set(0, .3, -.36); lid.add(new THREE.Mesh(lidG, M.wood)); g.add(lid);
    g.children.forEach(m => m.position.y += .3);
    mergeStatic(g, [lid]); // caixa + faixas: 2 chamadas (madeira, ouro) em vez de 3; a tampa abre, fica solta
    g.position.set(x, heightAt(x, z), z); g.rotation.y = r() * 7; g.scale.setScalar(1.35); scene.add(g);
    const id = chests.length, open = opened.has(id);
    if (open) lid.rotation.x = -1.9;
    chests.push({ id, g, lid, open, x, z, t: 0 });
  }
}
function updateChests(dt) {
  for (const c of chests) {
    const d = Math.hypot(player.x - c.x, player.z - c.z);
    if (c.open) { if (c.t > 0) { c.t -= dt; c.lid.rotation.x = Math.max(-1.9, c.lid.rotation.x - dt * 5); } continue; }
    if (d < 40 && Math.random() < .35) glow.add(c.x + rv(.6), c.g.position.y + 1.2, c.z + rv(.6), rv(.3), rand(1, 2.5), rv(.3), .9, .35, .05, [5, 4, 1.2], [1, .6, .1], 1, 0, 0);
    if (d < 2.6 && S.playing) {
      if (Math.random() < .18 && S.mode !== 'free') { // 18%: era um mímico! (o baú vira o inimigo; a recompensa sai quando ele cair)
        c.open = true; c.g.visible = false; opened.add(c.id); save('reino-baus', [...opened]);
        const m = spawnEnemy('mimic', { x: c.x, z: c.z }); if (m) { m.cdT = .6; m.g.rotation.y = Math.atan2(player.x - c.x, player.z - c.z); }
        banner('😱 Era um MÍMICO!', 2.5); sound.roar?.(V(c.x, 0, c.z)); S.shake = .6; stat('mimics', 1); continue;
      }
      c.open = true; c.t = 1; opened.add(c.id); save('reino-baus', [...opened]);
      const n = 3 + (c.id * 7 % 6), got = earn(0, n);
      const p = c.g.position.clone().add(V(0, 1, 0));
      for (let i = 0; i < 30; i++) glow.add(p.x, p.y + .4, p.z, rv(3), rand(4, 8), rv(3), rand(.8, 1.3), .22, .08, [4, 3.2, 1], [1, .6, .1], 1, 1, 12);
      banner(`💎 Baú encontrado! +${got} cristais (${opened.size}/${chests.length})`, 3); sound.perk(); vibrate(60);
      stat('chests', 1);
    }
  }
}

// ======================= santuários =======================
// Pise no círculo: ganha um poder por 30 s. Depois o santuário recarrega por 90 s.
export const BUFFS = {
  furia: { icon: '🔥', name: 'Fúria', on: () => { mods.dmg *= 1.6; }, off: () => { mods.dmg /= 1.6; } },
  fonte: { icon: '💧', name: 'Fonte sem fim', on: () => { mods.cost *= .25; }, off: () => { mods.cost /= .25; } },
  vida: { icon: '💚', name: 'Vida', on: () => {}, off: () => {}, tick: dt => { stats.hp = Math.min(stats.maxHp, stats.hp + 5 * dt); } }
};
export const buff = { id: null, t: 0 };
export const shrines = [];
const SHRINE_AT = [[150, 120, 'furia'], [-260, -120, 'fonte'], [300, -120, 'vida'], [-150, 420, 'furia'], [-420, 60, 'vida']];
function buildShrines() {
  const stone = M.stone || M.golem;
  for (const [x0, z0, kind] of SHRINE_AT) {
    let x = x0, z = z0; for (let k = 0; k < 20 && !okGround(x, z); k++) { x += 9; z += 5; }
    const y = heightAt(x, z), g = new THREE.Group(); g.position.set(x, y, z);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, .4, 24), stone).translateY(.2));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(new THREE.Mesh(boxGeo(.6, 3.2, .6), stone).translateX(Math.cos(a) * 3.6).translateZ(Math.sin(a) * 3.6).translateY(1.8)); }
    const col = kind === 'furia' ? new THREE.Color(5, 1.4, .4) : kind === 'fonte' ? new THREE.Color(1, 2.4, 6) : new THREE.Color(1.2, 5, 1.6);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.8, 0), new THREE.MeshBasicMaterial({ color: col.clone() }));
    gem.position.y = 3; g.add(gem);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.9, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(.5), transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.position.y = .45; g.add(ring);
    mergeStatic(g, [gem, ring]); // base + 6 pilares = 1 chamada de desenho (core/merge.js)
    scene.add(g); shrines.push({ x, z, kind, g, gem, ring, col, cd: 0 });
  }
}
function updateShrines(dt, now) {
  for (const s of shrines) {
    s.cd = Math.max(0, s.cd - dt);
    const ready = s.cd <= 0, k = ready ? 1 : .15;
    s.gem.rotation.y += dt * (ready ? 1.5 : .3); s.gem.position.y = 3 + Math.sin(now / 500) * .3;
    s.gem.material.color.copy(s.col).multiplyScalar(k); s.ring.material.opacity = ready ? .5 + Math.sin(now / 300) * .2 : .1;
    if (ready && Math.random() < .3) glow.add(s.x + rv(3), s.g.position.y + .5, s.z + rv(3), 0, rand(1, 3), 0, 1, .3, .05, s.col.toArray(), [s.col.r * .2, s.col.g * .2, s.col.b * .2], 1, 0, 0);
    if (ready && S.playing && Math.hypot(player.x - s.x, player.z - s.z) < 3.6) {
      if (buff.id) BUFFS[buff.id].off();
      buff.id = s.kind; buff.t = 30; BUFFS[s.kind].on(); s.cd = 90;
      const p = V(s.x, s.g.position.y + 3, s.z);
      for (let i = 0; i < 60; i++) glow.add(p.x, p.y, p.z, rv(8), rv(6), rv(8), rand(.6, 1.2), .7, .1, s.col.toArray(), [.3, .3, .3], 1, 0, 4);
      banner(`${BUFFS[s.kind].icon} Santuário: ${BUFFS[s.kind].name} por 30 s`, 3); sound.perk(); vibrate(80); stat('shrines', 1);
    }
  }
  if (buff.id) {
    buff.t -= dt; BUFFS[buff.id].tick?.(dt);
    if (buff.t <= 0 || !S.playing) { BUFFS[buff.id].off(); buff.id = null; }
  }
}
export function clearBuff() { if (buff.id) { BUFFS[buff.id].off(); buff.id = null; } }

// ======================= aldeões =======================
const people = [];
export const villagers = () => people; // usado pelos pedidos em pessoa (world/village2.js)
const TUNICS = ['#7a3b2e', '#2e5b7a', '#5b7a2e', '#7a6a2e', '#5a2e7a', '#8a8a8a'];
function buildPeople() {
  const skin = new THREE.MeshStandardMaterial({ color: '#d6a27a', roughness: .8 });
  for (const v of [{ x: 0, z: 0, r: 70, n: 12 }, { x: 400, z: -330, r: 50, n: 7 }]) for (let i = 0; i < v.n; i++) {
    const tunic = new THREE.MeshStandardMaterial({ color: TUNICS[i % TUNICS.length], roughness: .9 });
    // aldeão no mesmo esqueleto articulado dos inimigos (joelhos, cotovelos, mãos)
    const g = new THREE.Group(), pants = i % 2 ? M.hide : tunic;
    const part = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !!Q.shadow; parent.add(m); return m; };
    const rig = humanoid({ mats: { torso: tunic, arm: tunic, leg: pants, boot: M.hide, head: skin, hand: skin }, s: .92 + (i % 4) * .03, bulk: .95 + (i % 3) * .08, robe: i % 4 === 1 ? tunic : null }, { g, part });
    const legs = rig.legs;
    part(lathe('vtunic', [[.21, .5], [.25, .15], [.28, -.15]]), tunic, 0, 0, 0, rig.torso); // barra da túnica
    if (i % 3 === 0) { part(lathe('vhat', [[0, .2], [.12, .17], [.15, .05], [.27, .03], [.27, 0]]), M.hide, 0, .08, 0, rig.head); } // chapéu de aba
    else part(new THREE.SphereGeometry(.165, 16, 10, 0, Math.PI * 2, 0, Math.PI * .55), i % 2 ? M.hide : M.dark, 0, .02, -.01, rig.head); // cabelo
    for (const x of [-1, 1]) part(ball(.018), M.dark, x * .055, .03, .145, rig.head);
    skinRig(g, rig);
    let x, z, k = 0; do { const a = Math.random() * 7, d = Math.random() * v.r; x = v.x + Math.cos(a) * d; z = v.z + Math.sin(a) * d; } while (flagAt(x, z) & F_BUILD && ++k < 30);
    g.position.set(x, groundY(x, z), z); scene.add(g);
    people.push({ g, legs, rig, swing: 0, phase: Math.random() * 7, pos: g.position, home: v, target: null, wait: Math.random() * 4, flee: 0, ph: Math.random() * 7 });
  }
}
function updatePeople(dt) {
  for (const p of people) {
    const far = distXZ(p.pos, player);
    p.g.visible = !p.inside && far < (MOBILE ? 70 : 110); // cada aldeão são ~30 peças (chamadas de desenho): de longe, some
    if (far > 220) continue; // longe: nem calcula
    let threat = null, td = 22;
    for (const e of enemies) if (e.alive && !e.cloak) { const d = distXZ(e.pos, p.pos); if (d < td) { td = d; threat = e; } }
    // rotina: de noite ou com inimigo por perto, vai para a casa mais próxima e entra;
    // de manhã, sem perigo, sai de novo (a janela continua acesa enquanto tem gente dentro)
    const wantHome = day.night > .62 || threat;
    if (p.inside) { if (!wantHome && Math.random() < dt * .3) { p.inside = false; p.house = null; } continue; }
    if (wantHome && !p.house) { let best = null, bd = 45; for (const t of near(p.pos.x, p.pos.z, 45)) if (t.kind === 'building' && !t.dead) { const d = distXZ(t.pos, p.pos); if (d < bd) { bd = d; best = t; } } p.house = best; }
    if (!wantHome) p.house = null;
    let dir = null, speed = 0;
    if (p.house) { // corre (ou caminha, de noite) até a porta e entra
      const dx = p.house.pos.x - p.pos.x, dz = p.house.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < (p.house.radius || 4) + 1.6) { p.inside = true; p.g.visible = false; continue; }
      dir = V(dx / d, 0, dz / d); speed = threat ? 6.5 : 2.2;
    } else if (threat || p.flee > 0) { // corre para longe do perigo
      if (threat) p.fleeDir = V(p.pos.x - threat.pos.x, 0, p.pos.z - threat.pos.z).normalize();
      p.flee = Math.max(p.flee - dt, threat ? 1.5 : 0); dir = p.fleeDir; speed = 6.5;
    } else if (p.target) {
      const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < .6) { p.target = null; p.wait = rand(2, 8); } else { dir = V(dx / d, 0, dz / d); speed = 1.4; }
    } else if ((p.wait -= dt) <= 0) {
      const a = rand(0, 7), d = rand(0, p.home.r); p.target = { x: p.home.x + Math.cos(a) * d, z: p.home.z + Math.sin(a) * d };
    }
    if (dir) {
      p.pos.x += dir.x * speed * dt; p.pos.z += dir.z * speed * dt; p.g.rotation.y = Math.atan2(dir.x, dir.z);
      if (Math.hypot(p.pos.x - p.home.x, p.pos.z - p.home.z) > p.home.r * 1.6) p.target = { x: p.home.x, z: p.home.z }, p.flee = 0;
    }
    pushOut(p.pos, .4); p.pos.y = groundY(p.pos.x, p.pos.z);
    p.ph += dt * speed * 1.6; const sw = Math.sin(p.ph) * (speed ? .7 : 0);
    p.legs[0].rotation.x = sw; p.legs[1].rotation.x = -sw;
    p.rig.arms[0].rotation.x = -sw * .6; p.rig.arms[1].rotation.x = sw * .6;
    { // animar o esqueleto custa: longe (> 60 m) anima 1 quadro a cada 3; muito longe (> 150 m) nem anima
      const dd = distXZ(p.pos, player); p.animAcc = (p.animAcc || 0) + dt;
      if (dd < 60 || (dd < 150 && (p.animTick = ((p.animTick || 0) + 1) % 3) === 0)) { animateRig(p, sw, speed ? 1 : 0, p.animAcc); p.animAcc = 0; }
    }
    if (p.cheer > 0) { // comemorando: pula e balança os braços para cima, virado para você
      p.cheer -= dt; const j = Math.abs(Math.sin(p.cheer * 7 + p.phase)); p.pos.y += j * .45; p.g.rotation.y = Math.atan2(player.x - p.pos.x, player.z - p.pos.z);
      p.rig.arms[0].rotation.x = p.rig.arms[1].rotation.x = -2.6 - j * .4;
      if (Math.random() < dt * 3) glow.add(p.pos.x, p.pos.y + 2.2, p.pos.z, rv(2), rand(3, 5), rv(2), 1.2, .25, .1, [rand(1, 3), rand(1, 3), rand(1, 3)], [.4, .4, .4], 1, 1, 6);
    }
  }
}
// vila salva: moradores perto comemoram por 4 s (pulos, braços para cima, confete)
export function cheerPeople(c, r = 90) { let n = 0; for (const p of people) if (distXZ(p.pos, c) < r) { p.cheer = rand(3.5, 4.5); p.flee = 0; p.target = null; n++; } return n; }
export function scarePeople(c, r) { for (const p of people) if (distXZ(p.pos, c) < r) { p.flee = 4; p.fleeDir = V(p.pos.x - c.x, 0, p.pos.z - c.z).normalize(); } }

// ======================= marcas no chão =======================
// decalque = um quadrado deitado sobre o chão com uma textura de mancha
function blotTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, inner); gr.addColorStop(.55, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) { const a = Math.random() * 7, d = Math.random() * 58; g.fillStyle = `rgba(0,0,0,${Math.random() * .25})`; g.fillRect(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const scorchMat = new THREE.MeshBasicMaterial({ map: blotTex('rgba(10,8,6,.85)', 'rgba(10,8,6,0)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const emberMat = new THREE.MeshBasicMaterial({ map: blotTex('rgba(255,120,30,1)', 'rgba(255,60,0,0)'), color: new THREE.Color(3, 1.2, .4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5 });
const decalGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const decals = [], MAXD = 90;
export function mark(p, r, ember = 0) {
  const y = Math.max(heightAt(p.x, p.z), heightAt(p.x + r * .5, p.z), heightAt(p.x - r * .5, p.z), heightAt(p.x, p.z + r * .5), heightAt(p.x, p.z - r * .5)) + .06;
  const make = (mat, life, size) => {
    const m = new THREE.Mesh(decalGeo, mat.clone()); m.position.set(p.x, y, p.z); m.rotation.y = rand(0, 7); m.scale.set(size, 1, size); m.renderOrder = 2; scene.add(m);
    decals.push({ m, life, max: life }); if (decals.length > MAXD) { const o = decals.shift(); scene.remove(o.m); o.m.material.dispose(); }
  };
  make(scorchMat, 70, r * 2);
  if (ember) make(emberMat, ember, r * 1.6);
}
function updateDecals(dt) {
  for (const d of decals) {
    d.life -= dt; const k = d.life / d.max;
    if (d.m.material.blending === THREE.AdditiveBlending) d.m.material.opacity = Math.max(0, k) * (.7 + Math.random() * .3); // brasa tremeluz e apaga
    else d.m.material.opacity = Math.min(1, d.life / 10);
    if (d.life <= 0) { scene.remove(d.m); d.m.material.dispose(); }
  }
  prune(decals, d => d.life > 0);
}

// ======================= fogo que se espalha =======================
// O chão é dividido em células de 3 m. Cada célula queima ~6 s, machuca quem está em cima
// e tenta passar o fogo para vizinhas com grama. Célula queimada não pega fogo de novo por 60 s.
const fires = [], burnt = new Map(), CELL = 3, MAXF = 70;
const key = (i, j) => i * 100003 + j;
export function ignite(x, z) {
  const i = Math.round(x / CELL), j = Math.round(z / CELL), k = key(i, j), now = performance.now();
  if (fires.length >= MAXF || (burnt.get(k) || 0) > now) return;
  const cx = i * CELL, cz = j * CELL;
  if (flagAt(cx, cz) & (F_WATER | F_ROAD | F_BUILD) || cx < -EDGE || cx > EDGE || cz < -EDGE || cz > EDGE) return;
  burnt.set(k, now + 60000); stat('burned', 1);
  fires.push({ x: cx, z: cz, life: rand(5, 7), spread: rand(.6, 1.2), hurt: 0 });
}
export function igniteArea(p, r, n) { for (let i = 0; i < n; i++) { const a = rand(0, 7), d = Math.sqrt(Math.random()) * r; ignite(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d); } }
function updateFires(dt) {
  const wet = weather.k.rain > .4;
  for (const f of fires) {
    f.life -= dt * (wet ? 3 : 1);
    const y = heightAt(f.x, f.z), p = V(f.x, y, f.z);
    if (Math.random() < .7) fire(p, 1, 1.3, 1.6, 1.8, .8);
    if (Math.random() < .12) smoke(p.clone().add(V(0, 2, 0)), 1, 1, 2.5, 4, .1);
    if ((f.hurt -= dt) <= 0) {
      f.hurt = .5;
      for (const e of enemies) if (e.alive && !e.flying && Math.hypot(e.pos.x - f.x, e.pos.z - f.z) < 2.4 + e.radius) { react(e, 'fire', p); damageEnemy(e, 1 * mods.dmg * elemMul('fire'), p, 0); }
      if (Math.hypot(player.x - f.x, player.z - f.z) < 2) damagePlayer(2);
      for (const t of near(f.x, f.z, 3)) if (!t.dead && t.kind === 'tree' && !t.burning) { t.burning = 4; burningTrees.push(t); }
    }
    if (!wet && (f.spread -= dt) <= 0) { f.spread = rand(.8, 1.6); if (Math.random() < .55) { const a = rand(0, 7); ignite(f.x + Math.cos(a) * CELL, f.z + Math.sin(a) * CELL); } }
    if (f.life <= 0) { mark(p, 1.6); f.done = true; }
  }
  prune(fires, f => !f.done);
  for (const t of burningTrees) { // árvore pega fogo pela copa e, no fim, cai
    t.burning -= dt;
    if (Math.random() < .8) fire(t.pos.clone().add(V(rv(1), t.height * rand(.5, .9), rv(1))), 2, 1.2, 2, 2.6, .9);
    if (t.burning <= 0) { if (!t.dead) topple(t, t.pos.clone().add(V(rv(1), 0, rv(1)))); t.done = true; }
  }
  prune(burningTrees, t => !t.done);
}
const burningTrees = [];
export function clearFires() { fires.length = 0; burningTrees.length = 0; }

// ======================= noite: vaga-lumes e estrelas cadentes =======================
const NF = MOBILE ? 120 : 260;
const ffPos = new Float32Array(NF * 3), ffBase = new Float32Array(NF * 3), ffPh = new Float32Array(NF);
const ffGeo = new THREE.BufferGeometry();
ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3).setUsage(THREE.DynamicDrawUsage));
ffGeo.setAttribute('phase', new THREE.BufferAttribute(ffPh, 1));
const ffMat = new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, alpha: { value: 0 }, map: { value: TEX.dot } },
  vertexShader: 'attribute float phase; uniform float time; varying float vB; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vB = pow(max(0.0, sin(time*1.7 + phase*6.28)), 3.0); gl_PointSize = 170.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform sampler2D map; uniform float alpha; varying float vB; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vec3(2.2, 3.0, .6) * a * vB * alpha * .3, 1.0); }',
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
});
const flies = new THREE.Points(ffGeo, ffMat); flies.frustumCulled = false; scene.add(flies);
let ffCenter = null;
function placeFly(i) {
  for (let k = 0; k < 6; k++) {
    const a = rand(0, 7), d = rand(4, 55), x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d;
    if (flagAt(x, z) & (F_BUILD | F_ROAD)) continue;
    ffBase.set([x, heightAt(x, z) + rand(.4, 2.5), z], i * 3); ffPh[i] = Math.random(); return;
  }
}
const shoot = new THREE.Mesh(new THREE.PlaneGeometry(40, .5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
shoot.visible = false; scene.add(shoot);
const star = { t: 0, next: 6, v: V() };
function updateNight(dt, now) {
  const n = day.night;
  flies.visible = n > .3; ffMat.uniforms.alpha.value = clamp((n - .3) * 2, 0, 1); ffMat.uniforms.time.value = now / 1000;
  if (flies.visible) {
    if (!ffCenter || Math.hypot(player.x - ffCenter.x, player.z - ffCenter.z) > 40) { ffCenter = { x: player.x, z: player.z }; for (let i = 0; i < NF; i++) placeFly(i); ffGeo.attributes.phase.needsUpdate = true; }
    const t = now / 1000;
    for (let i = 0; i < NF; i++) { const o = i * 3, ph = ffPh[i] * 6.28; ffPos[o] = ffBase[o] + Math.sin(t * .5 + ph) * 1.5; ffPos[o + 1] = ffBase[o + 1] + Math.sin(t * .9 + ph * 2) * .4; ffPos[o + 2] = ffBase[o + 2] + Math.cos(t * .4 + ph) * 1.5; }
    ffGeo.attributes.position.needsUpdate = true;
  }
  // estrela cadente: risco rápido no céu, de vez em quando
  if (n > .6 && weather.k.cloud < .5 && (star.next -= dt) <= 0 && !shoot.visible) {
    star.next = rand(8, 20); star.t = .9; shoot.visible = true;
    const a = rand(0, 7); shoot.position.set(player.x + Math.cos(a) * 600, rand(380, 520), player.z + Math.sin(a) * 600);
    star.v.set(rv(1), -rand(.2, .45), rv(1)).normalize().multiplyScalar(700);
    shoot.lookAt(camera.position); shoot.rotateZ(Math.atan2(star.v.y, Math.hypot(star.v.x, star.v.z)) * (Math.random() < .5 ? 1 : -1));
  }
  if (shoot.visible) { star.t -= dt; shoot.position.addScaledVector(star.v, dt); shoot.material.opacity = Math.sin(Math.max(0, star.t) / .9 * Math.PI); if (star.t <= 0) shoot.visible = false; }
}

// ======================= ligar tudo =======================
export function buildExtras() { buildChests(); buildShrines(); buildPeople(); }
let saveT = 0;
export function updateExtras(dt, now) {
  updateChests(dt); updateShrines(dt, now); updatePeople(dt); updateFires(dt); updateDecals(dt); updateNight(dt, now);
  if (S.playing && !S.paused) stats2.time += dt;
  if ((saveT -= dt) <= 0) { saveT = 5; flushStats(S.playing); }
}
void tLevel;

// defender a vila: cada 12 inimigos derrotados perto da vila (modo batalha) os aldeões dão um presente
let villageKills = 0;
export function villageKill(e) {
  if (!(S.mode === 'battle' || S.mode === 'story') || Math.hypot(e.pos.x, e.pos.z) > 130) return;
  if (++villageKills % 12 === 0) { meta.crystals += 3; saveMeta(); banner('🏘️ Os aldeões agradecem a proteção: +3 💎', 2.5); sound.pickup(); }
}
