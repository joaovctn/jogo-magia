// Masmorra gerada na hora (BSP: "binary space partitioning").
// @imports-begin
import * as THREE from 'three';
import { F_BUILD } from './mapdata.js';
import { ambient, scene, sun } from '../core/engine.js';
import { M, boxGeo } from '../core/materials.js';
import { earn, meta, saveMeta } from '../meta/talents.js';
import { S, player } from '../state.js';
import { clearEnemies, spawnEnemy } from '../enemies/enemies.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { fire, glow } from '../fx/particles.js';
import { battle } from '../enemies/battle.js';
import { statMax } from '../meta/stats.js';
import { mission } from '../meta/missions.js';
import { heightAt } from './terrain.js';
import { rv } from '../core/math.js';
import { bossChest, buildDungeon2, clearDungeon2, updateDungeon2 } from './dungeon2.js';
// @imports-end
// Algoritmo: pega um retângulo grande e corta em dois, de novo e de novo (como uma árvore).
// Cada pedaço final ganha uma sala; salas "irmãs" são ligadas por um corredor em L.
// Assim toda sala é alcançável e o mapa muda a cada andar (a semente é o número do andar).
// A masmorra fica embaixo da terra (y = -300): o chão dela "substitui" o terreno ali dentro.
export const dungeon = { on: false, floor: 1, rooms: [], grid: null, start: null, portal: null, done: false };
const N = 30, CELL = 4, OX = 300, OZ = 500, H = 6;
export const FLOOR_Y = -300;
const inside = (x, z) => x >= OX && x < OX + N * CELL && z >= OZ && z < OZ + N * CELL;
const cellOf = (x, z) => [Math.floor((x - OX) / CELL), Math.floor((z - OZ) / CELL)];
export function dungeonGround(x, z) { return dungeon.on && inside(x, z) ? FLOOR_Y : null; }
export function dungeonFlag(x, z) {
  if (!dungeon.on || !inside(x, z)) return -1;
  const [i, j] = cellOf(x, z); return dungeon.grid[j * N + i] ? 0 : F_BUILD;
}
// colisão simples com as paredes: empurra para fora da célula de parede mais próxima
export function dungeonCollide(p, r) {
  if (!dungeon.on || !inside(p.x, p.z)) return;
  for (let k = 0; k < 2; k++) for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
    const [i, j] = cellOf(p.x + dx, p.z + dz);
    if (i < 0 || j < 0 || i >= N || j >= N || !dungeon.grid[j * N + i]) {
      if (dx > 0) p.x = OX + i * CELL - r - .01; else if (dx < 0) p.x = OX + (i + 1) * CELL + r + .01;
      if (dz > 0) p.z = OZ + j * CELL - r - .01; else if (dz < 0) p.z = OZ + (j + 1) * CELL + r + .01;
    }
  }
}
function generate(seed) {
  let s = seed * 9301 + 49297; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const grid = new Uint8Array(N * N), rooms = [];
  const carve = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i > 0 && j > 0 && i < N - 1 && j < N - 1) grid[j * N + i] = 1; };
  const corridor = (a, b) => { // L: anda em x e depois em z, com 2 células de largura
    const [x1, y1] = a, [x2, y2] = b;
    for (let i = Math.min(x1, x2); i <= Math.max(x1, x2); i++) carve(i, y1, 1, 2);
    for (let j = Math.min(y1, y2); j <= Math.max(y1, y2); j++) carve(x2, j, 2, 1);
  };
  function split(x, y, w, h, depth) {
    if (depth >= 4 || (w < 12 && h < 12)) {
      const rw = Math.max(4, Math.floor(w * (.5 + r() * .35))), rh = Math.max(4, Math.floor(h * (.5 + r() * .35)));
      const rx = x + 1 + Math.floor(r() * Math.max(1, w - rw - 1)), ry = y + 1 + Math.floor(r() * Math.max(1, h - rh - 1));
      carve(rx, ry, rw, rh); const c = [rx + (rw >> 1), ry + (rh >> 1)];
      rooms.push({ x: rx, y: ry, w: rw, h: rh, c }); return c;
    }
    const horiz = w > h ? false : h > w ? true : r() < .5, cut = .4 + r() * .2;
    let a, b;
    if (horiz) { const h1 = Math.floor(h * cut); a = split(x, y, w, h1, depth + 1); b = split(x, y + h1, w, h - h1, depth + 1); }
    else { const w1 = Math.floor(w * cut); a = split(x, y, w1, h, depth + 1); b = split(x + w1, y, w - w1, h, depth + 1); }
    corridor(a, b); return r() < .5 ? a : b;
  }
  split(0, 0, N, N, 0);
  return { grid, rooms };
}
export const toWorld = (i, j) => ({ x: OX + (i + .5) * CELL, z: OZ + (j + .5) * CELL });
let group = null, torchLight = null;
const wallMat = (M.stone || M.rock).clone(); wallMat.color.set('#6e6560'); // pedra mais escura e úmida
const torches = [];
function build() {
  if (group) { scene.remove(group); group.traverse(o => o.geometry?.dispose?.()); }
  group = new THREE.Group(); torches.length = 0;
  const { grid } = dungeon, walls = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (grid[j * N + i]) continue;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => grid[(j + b) * N + i + a]);
    if (nb) walls.push([i, j]);
  }
  const wallMesh = new THREE.InstancedMesh(boxGeo(CELL, H, CELL), wallMat, walls.length), m4 = new THREE.Matrix4();
  walls.forEach(([i, j], k) => { const w = toWorld(i, j); m4.makeTranslation(w.x, FLOOR_Y + H / 2, w.z); wallMesh.setMatrixAt(k, m4); });
  wallMesh.receiveShadow = true; group.add(wallMesh);
  const size = N * CELL, floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), M.rock); floor.position.set(OX + size / 2, FLOOR_Y, OZ + size / 2); floor.receiveShadow = true; group.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(size + 40, size + 40).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#15121a', roughness: 1, side: THREE.DoubleSide })); ceil.position.set(OX + size / 2, FLOOR_Y + H, OZ + size / 2); ceil.castShadow = true; group.add(ceil);
  // tochas: na parede de cada sala
  const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1, .3) });
  for (const room of dungeon.rooms) for (const [i, j] of [[room.x, room.y], [room.x + room.w - 1, room.y + room.h - 1]]) {
    const w = toWorld(i, j), t = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 6), flame); t.position.set(w.x, FLOOR_Y + 3, w.z); group.add(t); torches.push(t.position);
  }
  // portal de saída na sala inicial
  const st = toWorld(...dungeon.start.c);
  dungeon.portal = makePortal(st.x, FLOOR_Y, st.z, [1.4, .6, 4]); group.add(dungeon.portal);
  scene.add(group);
  if (!torchLight) { torchLight = new THREE.PointLight('#ffb070', 0, 34, 1.4); scene.add(torchLight); }
}
export function makePortal(x, y, z, col) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, .18, 10, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(...col) }));
  ring.position.y = 2.6; g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(col[0] * .3, col[1] * .3, col[2] * .3), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  disc.position.y = 2.6; g.add(disc); g.userData = { ring, disc, col };
  return g;
}
const saved = { x: 0, z: 0 };
export function enterDungeon(floor = meta.dungeon || 1) {
  if (dungeon.on) return;
  Object.assign(saved, { x: player.x, z: player.z });
  clearEnemies();
  const gen = generate(floor * 7919 + 13);
  Object.assign(dungeon, { on: true, floor, grid: gen.grid, rooms: gen.rooms.map(r => ({ ...r, state: 'new' })), done: false });
  // sala inicial = a primeira; chefe = a mais longe dela; tesouro = outra qualquer
  dungeon.start = dungeon.rooms[0]; dungeon.start.state = 'clear';
  const far = [...dungeon.rooms].sort((a, b) => Math.hypot(b.c[0] - dungeon.start.c[0], b.c[1] - dungeon.start.c[1]) - Math.hypot(a.c[0] - dungeon.start.c[0], a.c[1] - dungeon.start.c[1]));
  far[0].boss = true; if (far[1] && far[1] !== dungeon.start) far[1].treasure = true;
  build(); buildDungeon2(dungeon.rooms, floor, toWorld); // armadilhas, enigma e baús (world/dungeon2.js)
  const st = toWorld(dungeon.start.c[0] + 1, dungeon.start.c[1]);
  Object.assign(player, { x: st.x, z: st.z }); S.dungeon = true; S.dayCycle = S.dayCycle; // continua o ciclo lá fora
  banner(`🕳️ Masmorra · andar ${floor}`, 3); sound.roar?.();
}
export function leaveDungeon(reward = 0) {
  if (!dungeon.on) return;
  clearEnemies(); dungeon.on = false; S.dungeon = false;
  if (group) { scene.remove(group); group = null; } if (torchLight) torchLight.intensity = 0; clearDungeon2();
  Object.assign(player, { x: saved.x, z: saved.z + 6 });
  if (reward) { const n = earn(0, reward); banner(`Você saiu da masmorra · +${n} 💎`, 3); }
}
const POOL = [['knight', 'skeleton', 'archer'], ['knight', 'skeleton', 'archer', 'shaman', 'assassin'], ['golem', 'necro', 'assassin', 'archer', 'knight']];
function roomOf(x, z) { const [i, j] = cellOf(x, z); return dungeon.rooms.find(r => i >= r.x && i < r.x + r.w && j >= r.y && j < r.y + r.h); }
export function updateDungeon(dt, now) {
  // portal do mundo (fica ao lado da vila) e o de dentro
  updateWorldPortal(dt, now);
  if (!dungeon.on) return;
  if (!S.playing) { leaveDungeon(); return; }
  // ambiente escuro: luz de tocha seguindo o jogador
  torchLight.intensity = 26 + Math.sin(now / 90) * 4; torchLight.position.set(player.x, FLOOR_Y + 4.8, player.z);
  for (const t of torches) if (Math.hypot(t.x - player.x, t.z - player.z) < 40 && Math.random() < .3) fire(t, 1, .1, .3, .6, .25);
  const pd = dungeon.portal.userData; pd.ring.rotation.z += dt; pd.disc.material.opacity = .45 + Math.sin(now / 200) * .1;
  if (Math.hypot(player.x - dungeon.portal.position.x, player.z - dungeon.portal.position.z) < 1.8 && (dungeon.done || dungeon.leaveOk)) { leaveDungeon(dungeon.done ? 4 + dungeon.floor * 3 : 0); return; }
  if (Math.hypot(player.x - dungeon.portal.position.x, player.z - dungeon.portal.position.z) > 4) dungeon.leaveOk = true;
  const room = roomOf(player.x, player.z);
  if (room && room.state === 'new') { // entrou numa sala nova: inimigos aparecem
    room.state = 'fight'; room.mobs = [];
    const pool = POOL[Math.min(2, Math.floor((dungeon.floor - 1) / 2))], n = room.boss ? 3 : 2 + Math.min(4, dungeon.floor);
    const spot = () => { const w = toWorld(room.x + 1 + Math.floor(Math.random() * (room.w - 2)), room.y + 1 + Math.floor(Math.random() * (room.h - 2))); return w; };
    if (room.boss) { const b = spawnEnemy(dungeon.floor % 2 ? 'boss' : 'lich', spot()); if (b) { b.hp = b.maxHp = b.maxHp * (.5 + dungeon.floor * .15); room.mobs.push(b); battle.boss = b; } banner('A sala do chefe!', 2.5); }
    for (let i = 0; i < n; i++) { const e = spawnEnemy(pool[Math.floor(Math.random() * pool.length)], spot()); if (e) room.mobs.push(e); }
  }
  for (const r of dungeon.rooms) if (r.state === 'fight' && r.mobs.every(e => !e.alive)) {
    r.state = 'clear';
    if (r.treasure || r.boss) { const n = earn(0, r.boss ? 3 + dungeon.floor * 2 : 2 + dungeon.floor); banner(`${r.boss ? '👑 Chefe derrotado' : '🧰 Tesouro'}: +${n} 💎`, 3); sound.perk(); }
    if (r.boss) { bossChest(r, toWorld); dungeon.done = true; battle.boss = null; meta.dungeon = Math.max(meta.dungeon || 1, dungeon.floor + 1); saveMeta(); statMax('dungeon', dungeon.floor); banner('Andar concluído! Volte ao portal azul para sair', 4); }
  }
  const left = dungeon.rooms.filter(r => r.state !== 'clear').length;
  mission.text = dungeon.done ? '🌀 Volte ao portal para sair (recompensa)' : `Andar ${dungeon.floor} · salas restantes: ${left}`;
  updateDungeon2(dt, now);
}
// portal na superfície, perto da vila
let worldPortal = null;
const WP = { x: 70, z: -70 };
function updateWorldPortal(dt, now) {
  if (!worldPortal) { worldPortal = makePortal(WP.x, heightAt(WP.x, WP.z), WP.z, [3, .8, 4.5]); scene.add(worldPortal); }
  const u = worldPortal.userData; u.ring.rotation.z += dt * 1.5; u.disc.material.opacity = .4 + Math.sin(now / 250) * .12;
  worldPortal.rotation.y = Math.atan2(player.x - WP.x, player.z - WP.z);
  if (Math.hypot(player.x - WP.x, player.z - WP.z) < 30 && Math.random() < .4) glow.add(WP.x + rv(2), worldPortal.position.y + 2.6 + rv(2), WP.z + rv(2), rv(1), rv(1), rv(1), 1, .4, .05, [3, .8, 4.5], [.6, .1, 1], 1, 0, 0);
  if (!dungeon.on && S.playing && S.mode === 'free' && !mission.cur && Math.hypot(player.x - WP.x, player.z - WP.z) < 1.8) enterDungeon();
}
export const worldPortalAt = WP;
// escuridão lá embaixo: roda depois do dia/noite e do clima, que recalculam a luz a cada quadro
export function dungeonLight() { if (!dungeon.on) return; sun.intensity *= .06; ambient.intensity *= .2; scene.fog.color.setRGB(.02, .015, .03); scene.fog.density = Math.max(scene.fog.density, .045); }
