// Cooperativo básico com WebRTC (conexão direta entre os dois navegadores).
// @imports-begin
import * as THREE from 'three';
import { $, V } from '../core/util.js';
import { savedName } from '../meta/leaderboard.js';
import { banner } from '../ui/hud.js';
import { launchMeteorAt, rootBurst, strike } from '../magic/spells.js';
import { groundY } from '../world/buildings.js';
import { shockRing } from '../fx/spellfx.js';
import { hurtArea } from '../enemies/enemies.js';
import { mods, player } from '../state.js';
import { scene } from '../core/engine.js';
import { glow } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
// @imports-end
// O PeerJS cuida da "apresentação" (sinalização) pelo servidor público dele; depois disso os
// dados vão direto de um aparelho para o outro, sem servidor no meio.
// O que é compartilhado: posição do amigo (ele aparece no seu mundo) e as magias dele, que
// acontecem também no seu mundo e acertam os seus inimigos. Os inimigos ainda não são
// sincronizados: cada um enfrenta os seus. Por isso o cooperativo é no modo livre.
export const coop = { on: false, peer: null, conn: null, code: '', remote: null, avatar: null, sendT: 0, name: 'Amigo' };
const PREFIX = 'reino-arcano-';
let replaying = false;
const status = t => { $('coopstatus').textContent = t; };
async function loadPeer() {
  if (window.Peer) return;
  await new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'; s.onload = ok; s.onerror = () => err(new Error('não consegui carregar o PeerJS')); document.head.appendChild(s); });
}
export async function hostRoom() {
  try { await loadPeer(); } catch (e) { status('Erro: ' + e.message); return; }
  closeCoop();
  coop.code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
  coop.peer = new window.Peer(PREFIX + coop.code);
  status('Criando sala...');
  coop.peer.on('open', () => { $('coopcode').textContent = coop.code; status('Sala criada! Passe o código para o seu amigo.'); });
  coop.peer.on('connection', c => setup(c));
  coop.peer.on('error', e => status('Erro: ' + (e.type || e.message)));
}
export async function joinRoom(code) {
  code = (code || '').trim().toUpperCase(); if (code.length !== 4) { status('O código tem 4 letras'); return; }
  try { await loadPeer(); } catch (e) { status('Erro: ' + e.message); return; }
  closeCoop();
  coop.peer = new window.Peer(); status('Conectando...');
  coop.peer.on('open', () => setup(coop.peer.connect(PREFIX + code, { reliable: true })));
  coop.peer.on('error', e => status(e.type === 'peer-unavailable' ? 'Sala não encontrada' : 'Erro: ' + (e.type || e.message)));
}
function setup(c) {
  coop.conn = c;
  c.on('open', () => { coop.on = true; status('Conectado! Toquem em "Jogar juntos".'); send({ hello: savedName() || 'Mago' }); });
  c.on('data', onData);
  c.on('close', () => { coop.on = false; removeAvatar(); banner('👥 Seu amigo saiu', 2); status('Desconectado'); });
}
export function closeCoop() { try { coop.conn?.close(); coop.peer?.destroy(); } catch { /* ok */ } coop.on = false; coop.conn = coop.peer = null; removeAvatar(); }
const send = o => { if (coop.conn?.open) try { coop.conn.send(o); } catch { /* ok */ } };
// toda magia "compartilhável" passa por aqui; ao repetir a magia do amigo, não reenvia (evita eco infinito)
export function shareCast(kind, p) { if (coop.on && !replaying) send({ c: kind, t: [p.x, p.y, p.z] }); }
export function onData(d) {
  if (d.hello) { coop.name = String(d.hello).slice(0, 16); banner(`👥 ${coop.name} entrou no seu mundo!`, 3); }
  if (d.p) { coop.remote = { x: d.p[0], z: d.p[1], yaw: d.p[2], fly: d.p[3] || 0, t: performance.now() }; if (!coop.avatar) buildAvatar(); }
  if (d.c) {
    const t = V(d.t[0], d.t[1], d.t[2]); replaying = true;
    try {
      if (d.c === 'meteor') launchMeteorAt(t);
      else if (d.c === 'strike') strike(t);
      else if (d.c === 'roots') rootBurst(t, 10, 4);
      else if (d.c === 'wave' || d.c === 'nova') { const g = V(t.x, groundY(t.x, t.z), t.z); shockRing(g, d.c === 'nova' ? [4, 2.4, 6.5] : [3, 5.5, 7], 3, d.c === 'nova' ? 40 : 70, .9, .35); hurtArea(g, d.c === 'nova' ? 18 : 25, 6 * mods.dmg, 18, true, true); }
    } finally { replaying = false; }
  }
}
function buildAvatar() {
  const g = new THREE.Group(), robe = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: .85 }), skin = new THREE.MeshStandardMaterial({ color: '#d6a27a' });
  g.add(new THREE.Mesh(new THREE.ConeGeometry(.55, 1.8, 12), robe).translateY(.9));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10), skin).translateY(1.9));
  const hat = new THREE.Mesh(new THREE.ConeGeometry(.32, .9, 12), robe); hat.position.y = 2.35; g.add(hat);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2, .6) })); orb.position.set(.45, 1.5, .3); g.add(orb);
  scene.add(g); coop.avatar = g;
}
function removeAvatar() { if (coop.avatar) { scene.remove(coop.avatar); coop.avatar = null; } coop.remote = null; }
export function updateCoop(dt) {
  if (!coop.on) return;
  if ((coop.sendT -= dt) <= 0) { coop.sendT = .1; send({ p: [+player.x.toFixed(2), +player.z.toFixed(2), +player.yaw.toFixed(3), +(player.fly || 0).toFixed(1)] }); } // 10x por segundo
  const r = coop.remote, a = coop.avatar; if (!r || !a) return;
  // interpolação: anda suave até a última posição recebida (a rede chega aos pulinhos)
  const k = 1 - Math.pow(.001, dt);
  a.position.x += (r.x - a.position.x) * k; a.position.z += (r.z - a.position.z) * k;
  a.position.y = groundY(a.position.x, a.position.z) + r.fly;
  a.rotation.y = r.yaw + Math.PI;
  if (Math.random() < .3) glow.add(a.position.x + .45, a.position.y + 1.5, a.position.z, rv(.3), rand(0, 1), rv(.3), .5, .3, .05, [4, 2, .6], [1, .3, 0], 1, 0, 0);
}
// nome do amigo em cima da cabeça (desenhado na camada 2D)
export function drawCoopName(g2d, toScreen) {
  if (!coop.avatar) return;
  const s = toScreen(coop.avatar.position.clone().add(V(0, 2.9, 0)));
  if (!s.front) return;
  g2d.font = 'bold 13px system-ui'; g2d.textAlign = 'center'; g2d.fillStyle = '#000a'; g2d.fillText(`👥 ${coop.name}`, s.x + 1, s.y + 1); g2d.fillStyle = '#fde68a'; g2d.fillText(`👥 ${coop.name}`, s.x, s.y);
}
