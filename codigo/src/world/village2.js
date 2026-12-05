// Vila viva (v24): pedidos feitos em pessoa, ervas e poções, e a Casa do Mago com troféus.
// @imports-begin
import * as THREE from 'three';
import { S, player, stats } from '../state.js';
import { mission } from '../meta/missions.js';
import { cheerPeople, villagers } from './extras.js';
import { R_VILLAGE, claimVillage, progress, villageRequests } from '../meta/quests.js';
import { meta, saveMeta } from '../meta/talents.js';
import { dialogOpen, npc, say } from './npc.js';
import { V, distXZ } from '../core/util.js';
import { stat, stats2 } from '../meta/stats.js';
import { scene } from '../core/engine.js';
import { rand, rv } from '../core/math.js';
import { EDGE, F_BUILD, F_WATER } from './mapdata.js';
import { flagAt } from './terrain.js';
import { groundY } from './buildings.js';
import { banner, popNumber } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { learn } from '../meta/book.js';
import { glow } from '../fx/particles.js';
import { blocked, near } from './things.js';
import { Q } from '../config.js';
import { M } from '../core/materials.js';
import { achCount } from '../meta/achievements.js';
import { mergeStatic } from '../core/merge.js';
// @imports-end
//
// PEDIDOS EM PESSOA — os 2 pedidos do dia (meta/quests.js) agora têm dono andando pela vila.
//   Um "!" flutua sobre a cabeça. Chegue perto: ele conta o problema. Quando o pedido estiver
//   cumprido, o "!" vira "?" dourado: volte nele para receber os cristais e um agradecimento.
// ERVAS E POÇÕES — ervas brilhantes nascem pelo mapa perto de você (vermelha, azul, verde).
//   3 ervas iguais viram 1 poção: vida, mana ou velocidade. Botão 🧪 na barra do topo, ou P.
// CASA DO MAGO — torre perto do Mestre Aldric com um pedestal por chefe. Cada chefe derrotado
//   acende o seu troféu. Entrando pela porta, abre o painel com troféus e números da jornada.
// Tudo isso só no modo Livre (é onde dá para passear pela vila com calma).

const free = () => S.playing && S.mode === 'free' && !S.dungeon && !mission.cur && !S.ar;

// ---------- placas flutuantes ("!" e "?") ----------
function signTex(ch, col) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#000a'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill();
  g.font = 'bold 44px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(ch, 32, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let TEX_ASK, TEX_DONE;
const THANKS = [
  'Muito obrigado, mago! A vila inteira vai saber disso.', 'Eu sabia que podia contar com você!',
  'Que alívio! Tome, você mereceu cada cristal.', 'Incrível! Vou contar essa história para os meus netos.'
];
const req = { list: [], cool: 0 };
function pickRequesters() {
  const vil = villagers().filter(p => p.home.x === 0 && p.home.z === 0); // vila principal
  const reqs = villageRequests();
  req.list = reqs.map((m, i) => {
    const p = vil[(meta.quests.day * 7 + i * 5) % vil.length];
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_ASK, depthWrite: false, fog: false }));
    s.scale.setScalar(.7); s.position.y = 2.6; s.renderOrder = 6; p.g.add(s);
    return { p, m, i, s, met: false };
  });
  req.day = meta.quests.day;
}
function updateRequests(dt) {
  if (!TEX_ASK) { TEX_ASK = signTex('!', '#fde047'); TEX_DONE = signTex('?', '#fbbf24'); }
  if (!villagers().length) return;
  if (req.day !== meta.quests?.day) { for (const r of req.list) r.p.g.remove(r.s); pickRequesters(); }
  req.cool = Math.max(0, req.cool - dt);
  for (const r of req.list) {
    const m = meta.quests.village[r.i]; r.m = m;
    const done = progress(m) >= m.goal;
    r.s.visible = !m.claimed && S.mode === 'free';
    r.s.material.map = done ? TEX_DONE : TEX_ASK;
    r.s.position.y = 2.6 + Math.sin(performance.now() / 300 + r.i) * .12;
    if (m.claimed || !free() || dialogOpen() || req.cool > 0) continue;
    if (distXZ(r.p.pos, player) > 3) continue;
    r.p.wait = 3; r.p.target = null; // para de andar enquanto conversa
    req.cool = 6;
    if (done) {
      claimVillage(r.i);
      say([`${m.who}: ${THANKS[(r.i + meta.quests.day) % THANKS.length]}`, `+ 💎 ${R_VILLAGE} cristais`]);
      cheerPeople(r.p.pos, 25); stat('helped', 1);
    } else say([`${m.who}: ${m.text}!`, `Progresso: ${progress(m)} de ${m.goal}. Volte aqui quando terminar.`]);
  }
}
export const requestMarks = () => req.list.filter(r => !r.m?.claimed).map(r => ({ x: r.p.pos.x, z: r.p.pos.z, done: progress(r.m) >= r.m.goal }));

// ---------- ervas ----------
export const HERBS = { red: { icon: '🌺', name: 'Flor-de-sangue', col: [4, .5, .6] }, blue: { icon: '💠', name: 'Lírio-de-mana', col: [.6, 1.6, 5] }, green: { icon: '🍃', name: 'Folha-ligeira', col: [.8, 4, 1] } };
export const POTIONS = {
  red: { icon: '❤️', name: 'Poção de vida', desc: 'Cura 50 de vida' },
  blue: { icon: '💧', name: 'Poção de mana', desc: 'Enche 60 de mana' },
  green: { icon: '💨', name: 'Poção de velocidade', desc: 'Corre 60% mais rápido por 15 s' }
};
const COST = 3, MAXP = 5;
meta.herbs ??= { red: 0, blue: 0, green: 0 }; meta.potions ??= { red: 0, blue: 0, green: 0 };
// 12 ervas = 2 desenhos (v24.6): talos num InstancedMesh e bulbos em outro, com a cor de cada
// erva guardada por cópia (setColorAt). Antes cada erva eram 2 objetos: 24 desenhos por quadro.
const herbs = [], HN = 12, KINDS = ['red', 'blue', 'green'];
let stemI = null, bulbI = null;
const _o = new THREE.Object3D(), _c = new THREE.Color();
function buildHerbs() {
  stemI = new THREE.InstancedMesh(new THREE.CylinderGeometry(.03, .04, .6, 5).translate(0, .3, 0), new THREE.MeshStandardMaterial({ color: '#3f6b2a', roughness: .9 }), HN);
  bulbI = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.22, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), HN);
  for (const m of [stemI, bulbI]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
  for (let i = 0; i < HN; i++) { const kind = KINDS[i % 3]; herbs.push({ i, kind, pos: V(), alive: false }); bulbI.setColorAt(i, _c.setRGB(...HERBS[kind].col)); }
  bulbI.instanceColor.needsUpdate = true;
}
// coleta uma erva (você passando por cima, ou o pet buscando — meta/pet.js)
export function collectHerb(h) {
  if (!h.alive) return;
  h.alive = false; meta.herbs[h.kind]++; saveMeta();
  popNumber(h.pos.clone().add(V(0, 1.4, 0)), `+1 ${HERBS[h.kind].icon}`, '#bbf7d0'); sound.pickup(); stat('herbs', 1);
  if (!meta.seenHerb) { meta.seenHerb = true; banner(`${HERBS[h.kind].icon} Erva coletada! 3 iguais viram uma poção (🧪 no topo ou P)`, 4); }
  learn('potions');
}
export const herbList = () => herbs;
function placeHerb(h) {
  for (let k = 0; k < 20; k++) {
    const a = Math.random() * 7, d = rand(25, 95), x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d;
    if (Math.abs(x) > EDGE || Math.abs(z) > EDGE || flagAt(x, z) & (F_WATER | F_BUILD)) continue;
    h.pos.set(x, groundY(x, z), z); h.alive = true; return;
  }
}
function updateHerbs(dt, now) {
  const on = S.playing && !S.dungeon && !S.ar && (S.mode === 'free' || S.mode === 'story');
  if (!stemI) { if (!on) return; buildHerbs(); }
  stemI.visible = bulbI.visible = on; if (!on) return;
  for (const h of herbs) {
    if (!h.alive || distXZ(h.pos, player) > 160) placeHerb(h);
    if (h.alive && distXZ(h.pos, player) < 2.2) collectHerb(h);
    const sc = h.alive ? 1 : 0;
    _o.position.copy(h.pos); _o.rotation.set(0, 0, 0); _o.scale.setScalar(sc); _o.updateMatrix(); stemI.setMatrixAt(h.i, _o.matrix);
    _o.position.y += .7 + Math.sin(now / 400 + h.pos.x) * .08; _o.rotation.y = now / 500 + h.i; _o.updateMatrix(); bulbI.setMatrixAt(h.i, _o.matrix);
  }
  stemI.instanceMatrix.needsUpdate = bulbI.instanceMatrix.needsUpdate = true;
}

// ---------- poções ----------
export const speedBuff = { t: 0 };
export function brew(k) {
  if (meta.herbs[k] < COST || meta.potions[k] >= MAXP) { sound.nomana(); return false; }
  meta.herbs[k] -= COST; meta.potions[k]++; saveMeta(); stat('brewed', 1); sound.heal(); return true;
}
export function drink(k) {
  if (!meta.potions[k] || !S.playing) { sound.nomana(); return false; }
  meta.potions[k]--; saveMeta(); stat('potions', 1);
  if (k === 'red') stats.hp = Math.min(stats.maxHp || 100, stats.hp + 50);
  if (k === 'blue') stats.mp = Math.min(100, stats.mp + 60);
  if (k === 'green') speedBuff.t = 15;
  const p = V(player.x, groundY(player.x, player.z) + 1, player.z), c = HERBS[k].col;
  for (let i = 0; i < 28; i++) glow.add(p.x + rv(.8), p.y + rv(1), p.z + rv(.8), rv(2), rand(2, 5), rv(2), rand(.5, 1), .3, .05, c, c.map(v => v * .3), 1, .5, 0);
  banner(`${POTIONS[k].icon} ${POTIONS[k].name} — ${POTIONS[k].desc}`, 2); sound.heal();
  return true;
}
export function openPotions() {
  let el = document.getElementById('potionov');
  if (!el) { el = document.createElement('div'); el.id = 'potionov'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:8vh 50% auto auto;transform:translateX(50%);z-index:75;width:min(460px,94vw);max-height:84vh;overflow:auto;padding:16px 18px;border-radius:16px;background:rgba(14,10,30,.95);border:1px solid #6d5bd0;color:#fff;font:15px system-ui';
  const row = k => `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #ffffff18">
    <span style="font-size:28px">${POTIONS[k].icon}</span><div style="flex:1"><b>${POTIONS[k].name}</b> <small>× ${meta.potions[k]}</small><br><small style="opacity:.75">${POTIONS[k].desc} · ervas: ${HERBS[k].icon} ${meta.herbs[k]}</small></div>
    <button data-b="${k}" ${meta.herbs[k] < COST || meta.potions[k] >= MAXP ? 'disabled' : ''}>Fazer (${COST} ${HERBS[k].icon})</button>
    <button data-d="${k}" ${meta.potions[k] ? '' : 'disabled'}>Beber</button></div>`;
  el.innerHTML = `<b style="font-size:20px">🧪 Poções</b><p style="margin:6px 0 4px;opacity:.8">Ervas brilhantes nascem pelo mapa no modo Livre e na História. Junte ${COST} iguais para fazer uma poção (até ${MAXP} de cada).</p>`
    + Object.keys(POTIONS).map(row).join('') + '<button id="potClose" style="width:100%;margin-top:10px">Fechar</button>';
  el.hidden = false;
  for (const b of el.querySelectorAll('[data-b]')) b.onclick = () => { brew(b.dataset.b); openPotions(); };
  for (const b of el.querySelectorAll('[data-d]')) b.onclick = () => { if (drink(b.dataset.d)) el.hidden = true; else openPotions(); };
  el.querySelector('#potClose').onclick = () => { el.hidden = true; };
}

// ---------- Casa do Mago ----------
export const TROPHIES = [
  ['boss', '🗿', 'O Colosso', [3, 2, 1]], ['dragon', '🐉', 'O Dragão', [4, 1, .4]], ['lich', '💀', 'O Lich', [1, 3, 4]],
  ['kraken', '🦑', 'O Kraken', [.4, 2, 4]], ['titan', '⛰️', 'O Titã Partido', [4, 3, .6]]
];
export const wizHouse = { x: 0, z: 0, g: null, near: false, peds: [] };
function buildHouse() {
  // lugar livre perto do Mestre Aldric
  const ax = npc.pos.x, az = npc.pos.z;
  for (let k = 0; k < 160; k++) {
    const a = k * 2.4, d = 18 + k * .5, x = ax + Math.cos(a) * d, z = az + Math.sin(a) * d;
    // livre num raio de 9 m (torre + pedestais) e sem casa a menos de 14 m
    let bad = blocked(x, z, 8);
    for (let i = 0; i < 12 && !bad; i++) { const q = i / 12 * 6.283; bad = !!(flagAt(x + Math.cos(q) * 9, z + Math.sin(q) * 9) & (F_WATER | F_BUILD)); }
    if (bad || flagAt(x, z) & (F_WATER | F_BUILD) || near(x, z, 16).some(t => t.kind === 'building' && !t.dead && distXZ(t.pos, { x, z }) < 14 + (t.radius || 0))) continue;
    wizHouse.x = x; wizHouse.z = z; break;
  }
  const g = new THREE.Group(), y = groundY(wizHouse.x, wizHouse.z);
  const stone = new THREE.MeshStandardMaterial({ color: '#8b8fa3', roughness: .95 }), roof = new THREE.MeshStandardMaterial({ color: '#4c1d95', roughness: .8 });
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = !!Q.shadow; g.add(m); return m; };
  add(new THREE.CylinderGeometry(2.6, 3, 6, 16), stone, 0, 3, 0);
  add(new THREE.ConeGeometry(3.4, 4, 16), roof, 0, 8, 0);
  add(new THREE.BoxGeometry(1.3, 2.2, .3), M.dark, 0, 1.1, 2.85); // porta
  const win = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, .9) });
  for (const a of [0.9, -0.9, 2.6]) add(new THREE.BoxGeometry(.6, .8, .2), win, Math.sin(a) * 2.75, 4.2, Math.cos(a) * 2.75).rotation.y = a;
  const star = add(new THREE.OctahedronGeometry(.45), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 5) }), 0, 10.5, 0);
  wizHouse.star = star;
  // pedestais dos troféus em arco na frente da porta
  const pedGeo = new THREE.CylinderGeometry(.45, .55, 1.1, 8), gemGeo = new THREE.OctahedronGeometry(.4);
  TROPHIES.forEach(([type, , , col], i) => {
    const a = (i - 2) * .42, px = Math.sin(a) * 6.5, pz = Math.cos(a) * 6.5;
    add(pedGeo, stone, px, .55, pz);
    const gem = add(gemGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(.15, .15, .2) }), px, 1.6, pz);
    wizHouse.peds.push({ type, gem, col });
  });
  mergeStatic(g, [star, ...wizHouse.peds.map(p => p.gem)]); // peças paradas viram 1 malha por material (17 → 10 desenhos)
  g.position.set(wizHouse.x, y, wizHouse.z); g.rotation.y = Math.atan2(ax - wizHouse.x, az - wizHouse.z); // porta virada para o Aldric
  scene.add(g); wizHouse.g = g;
}
function updateHouse(dt, now) {
  if (!wizHouse.g) { if (!npc.g) return; buildHouse(); }
  wizHouse.g.visible = !S.dungeon && !S.ar;
  if (!wizHouse.g.visible) return;
  wizHouse.star.rotation.y += dt; wizHouse.star.position.y = 10.5 + Math.sin(now / 500) * .2;
  for (const p of wizHouse.peds) { const won = (meta.seen?.[p.type] || 0) > 0 || (p.type === 'titan' && meta.story >= 15); if (won !== p.won) { p.won = won; p.gem.material.color.setRGB(...(won ? p.col : [.15, .15, .2])); } if (won) p.gem.rotation.y += dt * 1.5; }
  // colisão simples: não deixa atravessar a torre
  const dx = player.x - wizHouse.x, dz = player.z - wizHouse.z, d = Math.hypot(dx, dz);
  if (d < 3.4 && d > .01) { player.x = wizHouse.x + dx / d * 3.4; player.z = wizHouse.z + dz / d * 3.4; }
  // porta: abre o painel ao chegar
  const door = wizHouse.g.localToWorld(V(0, 0, 3.6)), atDoor = distXZ(door, player) < 1.8 && free();
  if (atDoor && !wizHouse.near) { openHouse(); learn('wizardhouse'); }
  wizHouse.near = atDoor;
}
export function openHouse() {
  let el = document.getElementById('houseov');
  if (!el) { el = document.createElement('div'); el.id = 'houseov'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:6vh 50% auto auto;transform:translateX(50%);z-index:75;width:min(520px,94vw);max-height:86vh;overflow:auto;padding:16px 18px;border-radius:16px;background:rgba(20,12,40,.96);border:1px solid #a78bfa;color:#fff;font:15px system-ui';
  const s = k => stats2[k] || 0, won = t => (meta.seen?.[t] || 0) + (t === 'titan' && meta.story >= 15 && !meta.seen?.titan ? 1 : 0);
  const tro = TROPHIES.map(([t, ic, nm]) => won(t)
    ? `<div style="text-align:center;padding:8px;border-radius:12px;background:#ffffff12"><div style="font-size:30px">${ic}</div><b>${nm}</b><br><small>${won(t)}× derrotado</small></div>`
    : `<div style="text-align:center;padding:8px;border-radius:12px;background:#ffffff08;opacity:.45"><div style="font-size:30px">❔</div><b>???</b><br><small>ainda não</small></div>`).join('');
  const num = [['⚔️', 'Inimigos derrotados', s('kills')], ['👑', 'Chefes derrotados', s('bosses')], ['📜', 'Capítulos da história', `${meta.story || 0} de 15`],
    ['🔁', 'Nova Jornada+', meta.ng || 0], ['🏆', 'Conquistas', achCount()], ['⭐', 'Melhor pontuação', meta.best || 0],
    ['⚡', 'Esquivas perfeitas', s('perfectDodges')], ['🎯', 'Acertos em ponto fraco', s('weakHits')], ['✨', 'Correntes arcanas', s('arcaneChains')],
    ['🧪', 'Poções feitas', s('brewed')], ['🪧', 'Aldeões ajudados', s('helped')], ['💎', 'Cristais', meta.crystals || 0]];
  el.innerHTML = `<b style="font-size:20px">🏠 Casa do Mago</b><p style="margin:6px 0 10px;opacity:.8">Cada chefe derrotado acende um troféu nos pedestais lá fora.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px">${tro}</div>
    <h3 style="margin:14px 0 6px">Sua jornada</h3>${num.map(([i, n, v]) => `<div style="display:flex;justify-content:space-between;padding:5px 0;border-top:1px solid #ffffff14"><span>${i} ${n}</span><b>${v}</b></div>`).join('')}
    <button id="houseClose" style="width:100%;margin-top:12px">Sair</button>`;
  el.hidden = false; el.querySelector('#houseClose').onclick = () => { el.hidden = true; };
}

export function updateVillage2(dt, now) {
  if (speedBuff.t > 0) speedBuff.t -= dt;
  updateRequests(dt); updateHerbs(dt, now); updateHouse(dt, now);
}
