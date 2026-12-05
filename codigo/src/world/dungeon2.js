// Masmorra 2.0 (v25): armadilhas de espinhos, enigma dos pilares de runa e baú final.
// @imports-begin
import * as THREE from 'three';
import { FLOOR_Y, dungeon } from './dungeon.js';
import { M } from '../core/materials.js';
import { scene } from '../core/engine.js';
import { banner, popNumber } from '../ui/hud.js';
import { V } from '../core/util.js';
import { shockRing } from '../fx/spellfx.js';
import { sound } from '../core/audio.js';
import { stat } from '../meta/stats.js';
import { learn } from '../meta/book.js';
import { vibrate } from '../ui/feedback.js';
import { glow } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
import { earn, meta, saveMeta } from '../meta/talents.js';
import { rollItem } from '../meta/gear.js';
import { player } from '../state.js';
import { damagePlayer } from '../player.js';
import { mission } from '../meta/missions.js';
// @imports-end
//
// ARMADILHAS — placas no chão de algumas salas. Ciclo de 3 s: a placa brilha em vermelho (aviso),
//   os espinhos sobem e machucam quem estiver em cima, depois descem. Dá para ler o ritmo e passar.
// ENIGMA — a sala do tesouro tem 3 pilares: 🔥 fogo, ⚡ raio e 🪨 terra. Acerte cada um com o seu
//   elemento (meteoro/pilares, tempestade, terremoto). Os 3 acesos abrem o baú do enigma.
//   Como sabemos o elemento? hurtArea e o terremoto avisam aqui (areaHit) onde e com que tipo bateram.
// BAÚ FINAL — ao vencer o chefe aparece um baú dourado: cristais + um item (pelo menos raro).

const D = { traps: [], pillars: [], chests: [], group: null, solved: false };
const SPIKE_CYCLE = 3;
let spikeGeo, plateGeo, plateMat, spikeMat, pillarGeo, runeGeo;
const ELEM = [['fire', '🔥', [4, 1.2, .3]], ['bolt', '⚡', [3.5, 3, .6]], ['earth', '🪨', [2.2, 1.4, .6]]];

function mats() {
  if (spikeGeo) return;
  spikeGeo = new THREE.ConeGeometry(.22, 1.3, 6).translate(0, .65, 0);
  plateGeo = new THREE.BoxGeometry(3.6, .12, 3.6);
  plateMat = new THREE.MeshStandardMaterial({ color: '#3a3330', roughness: .9, emissive: '#000000' });
  spikeMat = new THREE.MeshStandardMaterial({ color: '#9aa0a8', metalness: .8, roughness: .35 });
  pillarGeo = new THREE.CylinderGeometry(.7, .85, 3.4, 8).translate(0, 1.7, 0);
  runeGeo = new THREE.OctahedronGeometry(.45);
}
function makeChest(x, z, gold) {
  const g = new THREE.Group(); g.position.set(x, FLOOR_Y, z);
  const wood = M.wood, trim = new THREE.MeshStandardMaterial({ color: gold ? '#e0a93b' : '#8a8f99', metalness: 1, roughness: .3 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, .9, 1, 2, 1, 1), wood); base.position.y = .45; g.add(base);
  for (const sx of [-.7, .7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.12, .95, 1.06), trim); b.position.set(sx, .47, 0); g.add(b); }
  const lid = new THREE.Group(); lid.position.set(0, .9, -.5); g.add(lid);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 1.6, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood); top.position.z = .5; lid.add(top);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(.25, .3, .1), trim); lock.position.set(0, .75, .52); g.add(lock);
  D.group.add(g);
  return { g, lid, open: 0, opened: false, gold };
}

// chamado por enterDungeon (dungeon.js) depois de montar o andar
export function buildDungeon2(rooms, floor, toWorld) {
  clearDungeon2(); mats();
  D.group = new THREE.Group(); scene.add(D.group); D.solved = false; D.floor = floor;
  // armadilhas: 1 por sala comum (e mais nos andares altos), longe do centro da sala
  rooms.forEach((r, ri) => {
    if (r === rooms[0] || r.boss || r.treasure || ri % 2) return; // metade das salas tem armadilha
    const n = floor >= 3 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const w = toWorld(r.x + 1 + ((k * 3 + r.w) % Math.max(1, r.w - 2)), r.y + 1 + ((k * 2 + r.h) % Math.max(1, r.h - 2)));
      const g = new THREE.Group(); g.position.set(w.x, FLOOR_Y, w.z);
      const plate = new THREE.Mesh(plateGeo, plateMat.clone()); plate.position.y = .06; g.add(plate);
      const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, 9), m4 = new THREE.Matrix4();
      for (let i = 0; i < 9; i++) spikes.setMatrixAt(i, m4.makeTranslation(((i % 3) - 1) * 1.1, 0, (Math.floor(i / 3) - 1) * 1.1));
      g.add(spikes); D.group.add(g);
      D.traps.push({ g, plate, spikes, ph: (k + r.x) * .7 % SPIKE_CYCLE, hitCd: 0 });
    }
  });
  // enigma na sala do tesouro
  const tr = rooms.find(r => r.treasure);
  if (tr) {
    const c = toWorld(...tr.c);
    ELEM.forEach(([kind, icon, col], i) => {
      const a = i / 3 * Math.PI * 2, x = c.x + Math.cos(a) * 5, z = c.z + Math.sin(a) * 5;
      const g = new THREE.Group(); g.position.set(x, FLOOR_Y, z);
      g.add(new THREE.Mesh(pillarGeo, M.stone));
      const rune = new THREE.Mesh(runeGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(col[0] * .12, col[1] * .12, col[2] * .12) })); rune.position.y = 4; g.add(rune);
      D.group.add(g); D.pillars.push({ kind, icon, col, g, rune, lit: false, x, z });
    });
    D.puzzleChest = { x: c.x, z: c.z, room: tr };
    tr.puzzle = true;
  }
}
export function clearDungeon2() {
  if (D.group) { scene.remove(D.group); D.group.traverse(o => { if (o.material && o.material !== spikeMat && o.material !== M.stone && o.material !== M.wood) o.material.dispose?.(); }); }
  D.group = null; D.traps.length = 0; D.pillars.length = 0; D.chests.length = 0; D.puzzleChest = null;
}
// hurtArea / terremoto avisam onde bateram e com que elemento (enemies.js e spells.js)
export function areaHit(p, r, kind) {
  if (!dungeon.on || !D.pillars.length || D.solved) return;
  for (const pl of D.pillars) {
    if (pl.lit || Math.hypot(pl.x - p.x, pl.z - p.z) > r + 1.2) continue;
    if (pl.kind !== kind) { if (kind && Math.random() < .3) popNumber(V(pl.x, FLOOR_Y + 4.8, pl.z), `precisa de ${pl.icon}`, '#e9d5ff'); continue; }
    pl.lit = true; pl.rune.material.color.setRGB(...pl.col);
    shockRing(V(pl.x, FLOOR_Y + .2, pl.z), pl.col, .5, 5, .6, .2); sound.perk();
    popNumber(V(pl.x, FLOOR_Y + 5, pl.z), `${pl.icon} aceso!`, '#fde68a');
    if (D.pillars.every(q => q.lit)) {
      D.solved = true; banner('✨ Enigma resolvido! Um baú apareceu no meio da sala', 3.5);
      D.chests.push(makeChest(D.puzzleChest.x, D.puzzleChest.z, false)); stat('puzzles', 1); learn('dungeon2');
    }
  }
}
// baú dourado do chefe (dungeon.js chama quando o chefe da sala cai)
export function bossChest(room, toWorld) {
  const c = toWorld(...room.c);
  D.chests.push(makeChest(c.x + 2, c.z, true));
  banner('👑 Um baú dourado apareceu! Chegue perto para abrir', 3);
}
function openChest(ch) {
  ch.opened = true; sound.perk(); vibrate(40);
  const p = ch.g.position.clone().add(V(0, 1.2, 0));
  for (let i = 0; i < 40; i++) glow.add(p.x + rv(.6), p.y + rv(.3), p.z + rv(.6), rv(3), rand(3, 8), rv(3), rand(.6, 1.2), .3, .05, [4, 3, .8], [1, .6, .1], 1, .6, 0);
  const n = earn(0, ch.gold ? 6 + D.floor * 3 : 3 + D.floor * 2);
  let extra = '';
  if (ch.gold && meta.inv.length < 24) { const it = rollItem(null, 1); meta.inv.push(it); saveMeta(); extra = ` + ${it.name}`; }
  if (!ch.gold) { meta.herbs ??= { red: 0, blue: 0, green: 0 }; for (const k of ['red', 'blue', 'green']) meta.herbs[k] += 2; saveMeta(); extra = ' + 6 ervas'; }
  banner(`🧰 Baú aberto: +${n} 💎${extra}`, 3.5); stat('chests', 1);
}
export function updateDungeon2(dt, now) {
  if (!dungeon.on || !D.group) return;
  const t = now / 1000;
  for (const tr of D.traps) {
    const ph = (t + tr.ph) % SPIKE_CYCLE; // 0–0,9 aviso · 0,9–1,6 espinhos em cima · resto: embaixo
    const warn = ph < .9, up = ph >= .9 && ph < 1.6;
    const h = up ? Math.min(1, (ph - .9) / .1) : ph >= 1.6 && ph < 1.9 ? 1 - (ph - 1.6) / .3 : 0;
    tr.spikes.position.y = -1.25 + h * 1.25;
    tr.plate.material.emissive.setRGB(warn ? .5 + Math.sin(now / 60) * .3 : 0, 0, 0);
    tr.hitCd -= dt;
    if (up && h > .6 && tr.hitCd <= 0 && Math.abs(player.x - tr.g.position.x) < 1.9 && Math.abs(player.z - tr.g.position.z) < 1.9) {
      tr.hitCd = .8; damagePlayer(12, { pos: tr.g.position }); popNumber(tr.g.position.clone().add(V(0, 2, 0)), 'ESPINHOS!', '#fca5a5');
    }
  }
  for (const pl of D.pillars) { pl.rune.rotation.y += dt * (pl.lit ? 3 : .8); pl.rune.position.y = 4 + Math.sin(now / 400 + pl.x) * .15; }
  for (const ch of D.chests) {
    if (!ch.opened && Math.hypot(player.x - ch.g.position.x, player.z - ch.g.position.z) < 2.2) openChest(ch);
    if (ch.opened && ch.open < 1) { ch.open = Math.min(1, ch.open + dt * 2); ch.lid.rotation.x = -ch.open * 1.9; }
    if (!ch.opened && Math.random() < .2) { const p = ch.g.position; glow.add(p.x + rv(.8), p.y + 1 + rv(.3), p.z + rv(.5), rv(.3), rand(.5, 1.5), rv(.3), .6, .3, .05, [3, 2.4, .6], [1, .5, .1], 1, 0, 0); }
  }
  // dica do enigma na linha de missão
  const pr = D.puzzleChest?.room;
  if (pr && !D.solved && pr.state === 'clear') mission.text += ` · Enigma: acerte os pilares ${D.pillars.map(p => p.lit ? '✅' : p.icon).join(' ')} com o elemento de cada um`;
}
export const dungeon2 = D;
