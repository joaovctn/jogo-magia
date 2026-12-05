// Cooperativo básico com WebRTC (conexão direta entre os dois navegadores).
// @imports-begin
import * as THREE from 'three';
import { $, V } from '../core/util.js';
import { savedName } from '../meta/leaderboard.js';
import { banner } from '../ui/hud.js';
import { launchMeteorAt, rootBurst, strike } from '../magic/spells.js';
import { groundY } from '../world/buildings.js';
import { shockRing } from '../fx/spellfx.js';
import { damageEnemy, enemies, hurtArea, killEnemy, spawnEnemy } from '../enemies/enemies.js';
import { S, mods, player, stats } from '../state.js';
import { scene } from '../core/engine.js';
import { glow } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
import { damagePlayer } from '../player.js';
import { battle } from '../enemies/battle.js';
import { animateRig, humanoid, lathe, skinRig } from '../enemies/rig.js';
import { M } from '../core/materials.js';
import { API_URL } from '../config.js';
import { rtcHost, rtcJoin } from './rtc.js';
// @imports-end
// O PeerJS cuida da "apresentação" (sinalização) pelo servidor público dele; depois disso os
// dados vão direto de um aparelho para o outro, sem servidor no meio.
// O que é compartilhado: posição do amigo (ele aparece no seu mundo) e as magias dele, que
// acontecem também no seu mundo e acertam os seus inimigos. Os inimigos ainda não são
// sincronizados: cada um enfrenta os seus. Por isso o cooperativo é no modo livre.
export const coop = { on: false, peer: null, conn: null, code: '', remote: null, avatar: null, sendT: 0, name: 'Amigo', host: false, mode: 'free', score: [0, 0] };
const PREFIX = 'reino-arcano-';
let replaying = false;
const status = t => { $('coopstatus').textContent = t; };
// ===== conexão =====
// Como o cooperativo funciona: os dois jogos se conectam DIRETO (WebRTC). Para isso:
//  1) SINALIZAÇÃO — um servidor (aqui o gratuito do PeerJS) só apresenta um ao outro pelo código da sala.
//     O erro "network" é ele: o aparelho não conseguiu falar com esse servidor.
//  2) STUN — descobre o seu endereço público ("de fora do roteador").
//  3) TURN — se a conexão direta não atravessa os roteadores (comum entre países / 4G / Wi-Fi de empresa),
//     um servidor repassa os dados. Sem TURN, nessas redes a conexão simplesmente não abre.
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'turn:eu-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' },
  { urls: 'turn:us-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' }
];
// TURN extra opcional (Open Relay da Metered, 20 GB/mês grátis): quem tiver uma chave coloca nas opções do cooperativo
async function iceServers() {
  const key = (localStorage.getItem('reino-turnkey') || '').trim();
  if (!key) return ICE;
  try { const r = await fetch(`https://openrelayproject.metered.ca/api/v1/turn/credentials?apiKey=${encodeURIComponent(key)}`); if (r.ok) return [...ICE, ...await r.json()]; } catch { /* sem a chave extra, segue com os padrões */ }
  return ICE;
}
export async function loadPeer() {
  if (window.Peer) return;
  // dois endereços: se um CDN estiver bloqueado na rede da pessoa, tenta o outro
  for (const src of ['https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js', 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js']) {
    try { await new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = err; document.head.appendChild(s); }); if (window.Peer) return; } catch { /* tenta o próximo */ }
  }
  throw new Error('não consegui baixar o PeerJS (a rede bloqueou unpkg e jsdelivr)');
}
const MSG = {
  network: 'não alcancei o servidor de sinalização. Tentando de novo…',
  'server-error': 'o servidor de sinalização não respondeu.',
  'socket-error': 'a conexão com o servidor caiu.', 'socket-closed': 'a conexão com o servidor caiu.',
  'browser-incompatible': 'este navegador não suporta conexão direta (WebRTC).',
  'unavailable-id': 'esse código de sala já está em uso. Crie outra sala.',
  webrtc: 'a conexão direta falhou (roteador/firewall). Veja o diagnóstico.'
};
// cria o Peer e, se o servidor de sinalização cair, tenta de novo até 4 vezes (1 s, 2 s, 4 s, 8 s)
export async function makePeer(id, onOpen, onFatal) {
  const p = id ? new window.Peer(id, { config: { iceServers: await iceServers() } }) : new window.Peer({ config: { iceServers: await iceServers() } });
  let tries = 0;
  p.on('open', () => { tries = 0; onOpen(p); });
  p.on('disconnected', () => { if (!p.destroyed && tries < 4) setTimeout(() => { if (!p.destroyed) p.reconnect(); }, 1000 * 2 ** tries++); });
  p.on('error', e => {
    if (e.type === 'network' && tries < 4) { status('Erro: ' + MSG.network + ` (${tries + 1}/4)`); return; } // o 'disconnected' cuida da nova tentativa
    onFatal(e);
  });
  return p;
}
export async function hostRoom() {
  closeCoop();
  coop.code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
  // 1ª opção: a sua API como sinalização (mais estável). Se não der, cai para o PeerJS.
  if (API_URL) {
    status('Criando sala no servidor do jogo... (se ele estava dormindo, leva até 1 min)');
    try {
      coop.hub = await rtcHost(coop.code, await iceServers(), c => { coop.host = true; setup(c); });
      $('coopcode').textContent = coop.code; status('Sala criada! Passe o código para o seu amigo.'); return;
    } catch { status('Servidor do jogo indisponível, tentando o PeerJS...'); }
  }
  try { await loadPeer(); } catch (e) { status('Erro: ' + e.message); return; }
  status('Criando sala...');
  coop.peer = await makePeer(PREFIX + coop.code,
    () => { $('coopcode').textContent = coop.code; status('Sala criada! Passe o código para o seu amigo.'); },
    e => status('Erro: ' + (MSG[e.type] || e.type || e.message) + (e.type === 'network' ? ' Rode o diagnóstico abaixo.' : '')));
  coop.peer.on('connection', c => { coop.host = true; setup(c); });
}
export async function joinRoom(code) {
  code = (code || '').trim().toUpperCase(); if (code.length !== 4) { status('O código tem 4 letras'); return; }
  closeCoop();
  if (API_URL) {
    status('Conectando pelo servidor do jogo... (se ele estava dormindo, leva até 1 min)');
    try {
      const c = await rtcJoin(code, await iceServers());
      if (c) {
        coop.host = false; setup(c); coop.hub = c.hub;
        status('Sala encontrada! Conectando...');
        return;
      }
      // não achou a sala no servidor do jogo: pode ser uma sala criada pelo PeerJS (versão antiga) → tenta lá
    } catch { /* servidor indisponível → PeerJS */ }
  }
  try { await loadPeer(); } catch (e) { status('Erro: ' + e.message); return; }
  status('Conectando...');
  coop.peer = await makePeer(null, p => {
    coop.host = false; const c = p.connect(PREFIX + code, { reliable: true }); setup(c);
    // se em 15 s a conexão direta não abriu, quase sempre é roteador/firewall sem TURN que funcione
    setTimeout(() => { if (coop.conn === c && !c.open) status('A sala existe, mas a conexão direta não abriu em 15 s. Rode o diagnóstico abaixo (provável bloqueio de rede).'); }, 15000);
  }, e => status(e.type === 'peer-unavailable' ? 'Sala não encontrada (confira o código e se a sala ainda está aberta)' : 'Erro: ' + (MSG[e.type] || e.type || e.message) + (e.type === 'network' ? ' Rode o diagnóstico abaixo.' : '')));
}

// ===== diagnóstico =====
// Testa cada etapa separada, no aparelho de quem está com problema, e mostra um resumo para mandar.
export async function diagnose() {
  const out = [], line = (ok, t) => { out.push(`${ok ? '✅' : '❌'} ${t}`); $('coopdiag').textContent = out.join('\n'); };
  $('coopdiag').hidden = false; $('coopdiag').textContent = 'Testando…';
  line(!!window.RTCPeerConnection, 'Navegador com WebRTC');
  if (API_URL) { try { const t0 = performance.now(), r = await fetch(API_URL + '/health', { cache: 'no-store' }); line(r.ok, `Servidor do jogo (${Math.round(performance.now() - t0)} ms)`); } catch { line(false, 'Servidor do jogo: sem resposta (pode estar acordando, tente de novo em 1 min)'); } }
  try { const t0 = performance.now(), r = await fetch('https://0.peerjs.com/peerjs/id?ts=' + Date.now(), { cache: 'no-store' }); line(r.ok, `Servidor de sinalização (${Math.round(performance.now() - t0)} ms)`); }
  catch { line(false, 'Servidor de sinalização: bloqueado ou fora do ar → troque de rede (ex.: 4G) ou tente mais tarde'); }
  // junta os "candidatos" de conexão: srflx = STUN funcionou, relay = TURN funcionou
  const gather = servers => new Promise(res => {
    const pc = new RTCPeerConnection({ iceServers: servers }), types = new Set();
    pc.createDataChannel('t'); pc.onicecandidate = e => { if (e.candidate) types.add(e.candidate.type || (/ typ (\w+)/.exec(e.candidate.candidate) || [])[1]); else { pc.close(); res(types); } };
    pc.createOffer().then(o => pc.setLocalDescription(o)); setTimeout(() => { try { pc.close(); } catch { /* ok */ } res(types); }, 8000);
  });
  const all = await iceServers();
  const stun = await gather(all.filter(s => String(s.urls).includes('stun:')));
  line(stun.has('srflx'), 'STUN (endereço público descoberto)');
  const turn = await gather(all.filter(s => String(s.urls).includes('turn')));
  line(turn.has('relay'), turn.has('relay') ? 'TURN (repasse disponível se a conexão direta falhar)' : 'TURN indisponível → entre países/4G a conexão pode não abrir. Coloque uma chave do Open Relay abaixo.');
  out.push('', `Navegador: ${navigator.userAgent.slice(0, 120)}`); $('coopdiag').textContent = out.join('\n');
}
function setup(c) {
  coop.conn = c;
  c.on('open', () => { coop.on = true; status((coop.host ? 'Conectado! Escolha o modo abaixo.' : 'Conectado! Espere quem criou a sala escolher o modo.') + (c.via === 'servidor' ? ' (pelo servidor do jogo)' : '')); send({ hello: savedName() || 'Mago' }); });
  c.on('data', onData);
  c.on('close', () => { coop.on = false; removeAvatar(); banner('👥 Seu amigo saiu', 2); status('Desconectado'); });
}
export function closeCoop() { try { coop.conn?.close(); coop.peer?.destroy(); coop.hub?.stop(); } catch { /* ok */ } coop.on = false; coop.conn = coop.peer = coop.hub = null; removeAvatar(); }
const send = o => { if (coop.conn?.open) try { coop.conn.send(o); } catch { /* ok */ } };
export const coopSend = send;
// toda magia "compartilhável" passa por aqui; ao repetir a magia do amigo, não reenvia (evita eco infinito)
export function shareCast(kind, p) { if (coop.on && !replaying) send({ c: kind, t: [p.x, p.y, p.z] }); }
export function onData(d) {
  if (d.start && !coop.host) { coop.mode = d.start; $('coopov').hidden = true; startCoop?.(d.start); }
  if (d.e && !coop.host) applySnapshot(d);
  if (d.hit && coop.host) { const e = enemies.find(o => o.netId === d.hit[0] && o.alive); if (e) damageEnemy(e, d.hit[1], coop.avatar?.position || e.pos, d.hit[2] || 0, true); }
  if (d.hurt) damagePlayer(d.hurt);
  if (d.lost) duelRound(true);
  if (d.hello) { coop.name = String(d.hello).slice(0, 16); banner(`👥 ${coop.name} entrou no seu mundo!`, 3); }
  if (d.gear && coop.avatar) coop.avatar.userData.robe.color.set(d.gear); // cor da capa equipada pelo amigo
  if (d.p) { const s = { x: d.p[0], z: d.p[1], yaw: d.p[2], fly: d.p[3] || 0, t: performance.now() }; coop.remote = s; push(coop.buf ||= [], s); if (!coop.avatar) buildAvatar(); }
  if (d.c) {
    const t = V(d.t[0], d.t[1], d.t[2]); replaying = true;
    if (coop.mode === 'duel') duelHit(d.c, t);
    try {
      if (d.c === 'meteor') launchMeteorAt(t);
      else if (d.c === 'strike') strike(t);
      else if (d.c === 'roots') rootBurst(t, 10, 4);
      else if (d.c === 'wave' || d.c === 'nova') { const g = V(t.x, groundY(t.x, t.z), t.z); shockRing(g, d.c === 'nova' ? [4, 2.4, 6.5] : [3, 5.5, 7], 3, d.c === 'nova' ? 40 : 70, .9, .35); hurtArea(g, d.c === 'nova' ? 18 : 25, 6 * mods.dmg, 18, true, true); }
    } finally { replaying = false; }
  }
}
function buildAvatar() {
  // o mago do amigo: mesmo esqueleto articulado dos inimigos, com túnica, chapéu de aba, barba e cajado
  const g = new THREE.Group(), robe = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: .8 }), trim = new THREE.MeshStandardMaterial({ color: '#e0a93b', metalness: 1, roughness: .3 });
  const skin = new THREE.MeshStandardMaterial({ color: '#d6a27a', roughness: .6 }), beard = new THREE.MeshStandardMaterial({ color: '#e5e2da', roughness: .9 });
  const part = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const rig = humanoid({ mats: { torso: robe, arm: robe, leg: robe, boot: M.hide, head: skin, hand: skin }, robe, bulk: 1.05 }, { g, part });
  part(lathe('what', [[0, .62], [.05, .5], [.1, .3], [.15, .12], [.19, .04], [.4, .02], [.42, 0], [.18, -.01]], 28), robe, 0, .1, 0, rig.head).rotation.z = .08; // chapéu pontudo
  part(new THREE.TorusGeometry(.18, .02, 8, 24), trim, 0, .13, 0, rig.head).rotation.x = Math.PI / 2;
  part(lathe('beard', [[.11, .02], [.12, -.08], [.08, -.2], [0, -.28]], 16), beard, 0, -.06, .07, rig.head);
  part(new THREE.CylinderGeometry(.025, .03, 1.9, 8), M.wood, 0, .25, .1, rig.hands[1]);
  const orb = part(new THREE.SphereGeometry(.12, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2, .6) }), 0, 1.25, .1, rig.hands[1]);
  rig.arms[1].rotation.x = -.35;
  skinRig(g, rig, [orb]);
  g.userData = { rig, orb, robe, ph: 0, last: null };
  scene.add(g); coop.avatar = g;
}
// ===== interpolação com atraso (v24.6) =====
// Pela rede as posições chegam "aos trancos": às vezes 3 juntas, às vezes nenhuma por 300 ms
// (principalmente pela ponte do servidor). Antes o boneco corria atrás da ÚLTIMA posição, então cada
// tranco virava um pulo. Agora guardamos as últimas posições com a hora em que chegaram e mostramos
// o boneco um pouquinho NO PASSADO (ex.: 200 ms atrás), sempre ENTRE duas posições conhecidas.
// É o mesmo truque dos jogos online: troca um atraso pequeno e fixo por movimento liso.
const push = (buf, s) => { buf.push(s); if (buf.length > 24) buf.shift(); };
export const netDelay = () => coop.conn?.via === 'servidor' ? 260 : 120;
function sampleAt(buf, t) {
  if (!buf?.length) return null;
  if (t <= buf[0].t) return buf[0];
  for (let i = buf.length - 1; i > 0; i--) {
    const a = buf[i - 1], b = buf[i];
    if (t >= a.t) { if (t >= b.t) return b; const k = (t - a.t) / Math.max(1, b.t - a.t), o = {}; for (const key in b) o[key] = typeof b[key] === 'number' && typeof a[key] === 'number' ? a[key] + (b[key] - a[key]) * k : b[key]; if (Math.abs(b.yaw - a.yaw) > Math.PI) o.yaw = b.yaw; return o; }
  }
  return buf[buf.length - 1];
}
function removeAvatar() { if (coop.avatar) { scene.remove(coop.avatar); coop.avatar = null; } coop.remote = null; coop.buf = []; }
export function updateCoop(dt) {
  if (!coop.on) return;
  if ((coop.sendT -= dt) <= 0) { coop.sendT = .1; send({ p: [+player.x.toFixed(2), +player.z.toFixed(2), +player.yaw.toFixed(3), +(player.fly || 0).toFixed(1)] }); } // 10x por segundo
  const a = coop.avatar, r = sampleAt(coop.buf, performance.now() - netDelay()); if (!r || !a) return;
  const k = 1 - Math.pow(.00001, dt); // já vem suave do buffer: só um alisamento final leve
  a.position.x += (r.x - a.position.x) * k; a.position.z += (r.z - a.position.z) * k;
  a.position.y = groundY(a.position.x, a.position.z) + r.fly;
  a.rotation.y = r.yaw + Math.PI;
  { // anda com as pernas de verdade: a velocidade sai de quanto o boneco se moveu neste quadro
    const u = a.userData, last = u.last || a.position.clone(), sp = Math.hypot(a.position.x - last.x, a.position.z - last.z) / Math.max(dt, 1e-3);
    u.last = a.position.clone(); const mv = Math.min(1, sp / 6); u.ph += dt * 7 * Math.min(1.5, mv * 1.5);
    const sw = Math.sin(u.ph) * .7 * mv; u.rig.legs[0].rotation.x = sw; u.rig.legs[1].rotation.x = -sw; u.rig.arms[0].rotation.x = -sw * .7;
    animateRig({ rig: u.rig, swing: 0, phase: 0 }, sw, mv, dt);
    const o = u.orb.getWorldPosition(V());
    if (Math.random() < .3) glow.add(o.x, o.y, o.z, rv(.3), rand(0, 1), rv(.3), .5, .3, .05, [4, 2, .6], [1, .3, 0], 1, 0, 0);
  }
}
// nome do amigo em cima da cabeça (desenhado na camada 2D)
export function drawCoopName(g2d, toScreen) {
  if (!coop.avatar) return;
  const s = toScreen(coop.avatar.position.clone().add(V(0, 2.9, 0)));
  if (!s.front) return;
  g2d.font = 'bold 13px system-ui'; g2d.textAlign = 'center'; g2d.fillStyle = '#000a'; g2d.fillText(`👥 ${coop.name}`, s.x + 1, s.y + 1); g2d.fillStyle = '#fde68a'; g2d.fillText(`👥 ${coop.name}`, s.x, s.y);
}

// ======================= modos: livre, batalha em dupla e duelo =======================
let startCoop = null;
export function setCoopStarter(fn) { startCoop = fn; }
export function chooseCoopMode(mode) { // só quem criou a sala escolhe
  if (!coop.on) { status('Conecte primeiro'); return; }
  coop.mode = mode; coop.score = [0, 0]; send({ start: mode }); $('coopov').hidden = true; startCoop?.(mode);
}
// Batalha em dupla: quem criou a sala é o "servidor". Os inimigos só existem de verdade lá;
// o amigo recebe a posição e a vida deles 10x por segundo e mostra "marionetes".
// Quando o amigo acerta uma marionete, ele avisa o servidor, que aplica o dano.
let netSeq = 0;
export function netIdFor(e) { if (!e.netId) e.netId = ++netSeq; return e.netId; }
export const isGuestBattle = () => coop.on && !coop.host && coop.mode === 'battle';
export const isHostBattle = () => coop.on && coop.host && coop.mode === 'battle';
function snapshot() {
  return { e: enemies.filter(e => e.alive).map(e => [netIdFor(e), e.type, +e.pos.x.toFixed(1), +e.pos.y.toFixed(1), +e.pos.z.toFixed(1), +(e.g.rotation.y).toFixed(2), +(e.hp / e.maxHp).toFixed(2), e.frozen > 0 ? 1 : 0]), w: battle.wave, s: S.score };
}
function applySnapshot(d) {
  const seen = new Set();
  for (const [id, type, x, y, z, ry, hp, fr] of d.e) {
    seen.add(id);
    let e = enemies.find(o => o.netId === id && o.alive);
    if (!e) { e = spawnEnemy(type, { x, z }); if (!e) continue; e.netId = id; e.puppet = true; e.pos.set(x, y, z); }
    e.net = { x, y, z, ry }; push(e.netBuf ||= [], { x, y, z, ry, t: performance.now() }); e.hp = hp * e.maxHp; e.frozen = fr ? .2 : 0;
  }
  for (const e of enemies) if (e.puppet && e.alive && !seen.has(e.netId)) killEnemy(e, e.pos, 4); // morreu no servidor
  battle.wave = d.w; S.score = d.s;
}
export function puppetTick(e, dt) { // marionete anda suave até a posição que chegou pela rede
  const n = sampleAt(e.netBuf, performance.now() - netDelay()) || e.net; if (!n) return; const k = 1 - Math.pow(.00001, dt);
  e.pos.x += (n.x - e.pos.x) * k; e.pos.y += (n.y - e.pos.y) * k; e.pos.z += (n.z - e.pos.z) * k; e.g.rotation.y = n.ry;
}
export function puppetHit(e, dmg, knock) { send({ hit: [e.netId, +dmg.toFixed(2), knock] }); e.flash = 1; }
// alvo extra para a IA do servidor: o amigo (o dano chega lá pela rede)
export const remoteTarget = { get x() { return coop.avatar?.position.x ?? 0; }, get z() { return coop.avatar?.position.z ?? 0; }, y: 0, radius: .6, get alive() { return isHostBattle() && !!coop.avatar; }, hit(d) { send({ hurt: d }); } };
// Duelo: cada um calcula o dano que RECEBE das magias do outro (quem apanha decide = menos trapaça e menos atraso)
const ARENA = [{ x: 210, z: 170, yaw: 0 }, { x: 210, z: 130, yaw: Math.PI }];
export function duelPlace() { const a = ARENA[coop.host ? 0 : 1]; Object.assign(player, { x: a.x, z: a.z, yaw: a.yaw }); stats.hp = stats.maxHp; stats.mp = 100; }
function duelHit(kind, t) {
  const d = () => Math.hypot(player.x - t.x, player.z - t.z);
  if (kind === 'meteor') setTimeout(() => { if (d() < 12) damagePlayer(28 * (1 - d() / 14)); }, 1450); // espera o meteoro cair
  else if (kind === 'strike') { if (d() < 6) damagePlayer(10); }
  else if (kind === 'roots') { if (d() < 10) { player.rooted = 2; banner('🌿 Você foi preso!', 1.2); } }
  else if (kind === 'wave' || kind === 'nova') { const r = kind === 'nova' ? 18 : 25; if (d() < r) { damagePlayer(10); const dx = player.x - t.x, dz = player.z - t.z, l = Math.hypot(dx, dz) || 1; player.pushX = dx / l * 25; player.pushZ = dz / l * 25; } }
}
export function duelRound(iWon) {
  coop.score[iWon ? 0 : 1]++;
  banner(iWon ? `🏆 Você venceu a rodada! (${coop.score[0]} × ${coop.score[1]})` : `💀 ${coop.name} venceu a rodada (${coop.score[0]} × ${coop.score[1]})`, 3);
  if (!iWon) send({ lost: 1 });
  setTimeout(duelPlace, 2500);
}
export function updateCoopNet(dt) {
  if (isHostBattle() && (coop.snapT = (coop.snapT || 0) - dt) <= 0) { coop.snapT = .1; send(snapshot()); }
}
