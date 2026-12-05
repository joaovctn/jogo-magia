// Jogador: controles (teclado, mouse, toque), movimento, dano e mana.
// @imports-begin
import { castRoots, castRune, dash, styleBreak } from './magic/spells.js';
import { D, MOBILE } from './config.js';
import { toggleMount, toggleWolf, wolfSpeed } from './world/mount.js';
import { touchDown, touchMove, touchOn, touchUp } from './ui/touch.js';
import { pad } from './ui/access.js';
import { duelRound } from './net/coop.js';
import { banner } from './ui/hud.js';
import { settings } from './core/settings.js';
import { match } from './meta/matchstats.js';
import { weather } from './core/weather.js';
import { tryAwaken } from './magic/power.js';
import { noteHitter } from './meta/nemesis.js';
import { castForged } from './magic/forge.js';
import { toggleBigMap } from './ui/bigmap.js';
import { closeTrainer } from './ui/trainer.js';
import { perfectDodge } from './magic/combat2.js';
import { openPotions, speedBuff } from './world/village2.js';
import { togglePet } from './meta/pet.js';
import { closeDialog, dialogOpen } from './world/npc.js';
// @imports-end
import { S, player, stats, mods } from './state.js';
import { $, clamp, rv } from './core/util.js';
import { camera } from './core/engine.js';
import { sound } from './core/audio.js';
import { EDGE } from './world/mapdata.js';
import { groundY } from './world/buildings.js';
import { pushOut } from './world/things.js';
import { aimPoint, assist } from './aim.js';
import { castMeteor, castWave, castQuake, castTornado, castBlink, strokeDown, strokeMove, strokeUp } from './magic/spells.js';
import { gameOver, togglePause } from './ui/hud.js';

export const keys = {};
let move = null, look = null;
export const touch = { get move() { return move; } };
const center = () => ({ x: innerWidth / 2, y: innerHeight / 2 });

addEventListener('keydown', e => {
  if (e.repeat) { keys[e.code] = true; return; }
  keys[e.code] = true;
  if (e.code === 'Escape') { // Esc fecha primeiro a janela aberta (mapa, livro, forja...); só depois pausa
    if (dialogOpen()) { closeDialog(); return; } // fala do Aldric aberta: Esc fecha a fala (antes pausava por baixo dela)
    const open = ['bigmap', 'bookov', 'forge', 'mygest', 'trainer', 'bestiary', 'wandov', 'diffpick', 'learnCard', 'potionov', 'houseov'].map(id => document.getElementById(id)).find(el => el && !el.hidden && el.style.opacity !== '0');
    if (open) { if (open.id === 'trainer') closeTrainer(); else open.hidden = true; return; }
  }
  if (e.code === 'Escape' && S.playing && performance.now() - lockLostAt > 400) togglePause(); // o Esc que soltou o mouse já pausou
  if (!S.playing || S.paused) return;
  const c = center();
  if (e.code === 'Digit1') castMeteor(assist(aimPoint(c)));
  if (e.code === 'Digit2') castWave();
  if (e.code === 'Digit3') castQuake();
  if (e.code === 'Digit4') castTornado(Math.random() < .5 ? 1 : -1);
  if (e.code === 'Digit8') castBlink(c);
  if (e.code === 'Digit9') castRoots(assist(aimPoint(c)));
  if (e.code === 'KeyF') toggleMount();
  if (e.code === 'KeyT') castRune('hourglass');
  if (e.code === 'KeyX') tryAwaken(); // Q já é o dash
  if (e.code === 'KeyK') toggleWolf(); // lobo espectral
  if (e.code === 'KeyM') toggleBigMap(); // mapa grande
  if (e.code === 'KeyP') openPotions(); // poções (world/village2.js)
  if (e.code === 'KeyL') togglePet(); // Faísca, o pet (meta/pet.js)
  if (e.code === 'KeyZ') castForged(0); if (e.code === 'KeyH') castForged(1); if (e.code === 'KeyJ') castForged(2); // magias da Forja
  if (e.code === 'KeyC') castRune('circle'); if (e.code === 'KeyV') castRune('triangle'); if (e.code === 'KeyB') castRune('zigzag'); if (e.code === 'KeyN') castRune('square'); if (e.code === 'KeyG') castRune('golem');
  if (e.code === 'KeyQ') { const y = player.yaw, f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); dash(-Math.sin(y) * f + Math.cos(y) * s, -Math.cos(y) * f - Math.sin(y) * s); }
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

const world = $('world');
world.addEventListener('contextmenu', e => e.preventDefault());
// ===== mouse estilo FPS (Pointer Lock) =====
// Com o ponteiro "travado" o navegador esconde a seta e manda só o quanto o mouse andou
// (movementX/Y), sem limite de borda de tela. É assim que o CS faz: mexeu, a câmera vira.
// O navegador exige um clique para travar (segurança: um site não pode sequestrar seu mouse
// sozinho) e o Esc sempre destrava. Por isso: clicou no jogo → trava; Esc → destrava e pausa.
const locked = () => document.pointerLockElement === world;
let lockLostAt = -1e9, vc = null, lockHint = false; // vc: "seta virtual" para desenhar magia com o botão direito
const MOUSE_SENS = .0022;
function tryLock() {
  if (MOBILE || locked() || !S.playing || S.paused || S.tutorial || !world.requestPointerLock) return;
  try { world.requestPointerLock()?.catch?.(() => { /* recusado: segue no modo arrastar */ }); } catch { /* sem suporte */ }
}
document.addEventListener('pointerlockchange', () => {
  if (locked()) { $('world').classList.add('locked'); if (!lockHint) { lockHint = true; banner('🖱️ Mouse no jogo · botão direito desenha magia · Esc pausa', 3); } return; }
  $('world').classList.remove('locked'); lockLostAt = performance.now();
  if (vc) { strokeUp(); vc = null; }
  if (S.playing && !S.paused && !S.tutorial) togglePause(); // soltou o mouse no meio do jogo = pausa (igual jogo de PC)
});
world.onpointerdown = e => {
  if (e.pointerType === 'mouse' && locked()) { // já travado: botão direito desenha magia a partir do centro
    if (e.button === 2) { vc = { x: innerWidth / 2, y: innerHeight / 2 }; strokeDown({ ...vc }, performance.now(), 'mouse'); }
    return;
  }
  if (e.pointerType === 'mouse' && !MOBILE && S.playing && !S.paused) tryLock();
  try { world.setPointerCapture(e.pointerId); } catch { /* evento sintético */ }
  if (touchOn() && e.pointerType !== 'mouse' && e.clientX >= innerWidth / 2) { touchDown(e); return; } // modo toque: lado direito desenha magias
  const t = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
  if (e.pointerType === 'mouse') { if (e.button === 2) strokeDown({ x: e.clientX, y: e.clientY }, performance.now(), 'mouse'); else look = t; }
  else if (e.clientX < innerWidth / 2) move = t; else look = t;
};
world.onpointermove = e => {
  if (e.pointerType === 'mouse' && locked()) {
    if (vc) { // desenhando: a seta virtual anda pelo movimento do mouse e a câmera fica parada
      vc.x = clamp(vc.x + e.movementX, 0, innerWidth); vc.y = clamp(vc.y + e.movementY, 0, innerHeight);
      strokeMove({ ...vc }, performance.now());
    } else {
      player.yaw -= e.movementX * MOUSE_SENS * (settings.mouseSens || 1);
      player.pitch = clamp(player.pitch - e.movementY * MOUSE_SENS * (settings.mouseSens || 1), -1.2, 1.1);
    }
    return;
  }
  if (move?.id === e.pointerId) { move.x = e.clientX; move.y = e.clientY; }
  if (touchMove(e)) return;
  if (look?.id === e.pointerId) {
    const sens = e.pointerType === 'mouse' ? .0045 : .006;
    player.yaw -= (e.clientX - look.x) * sens;
    player.pitch = clamp(player.pitch - (e.clientY - look.y) * sens * .7, -1.2, 1.1);
    look.x = e.clientX; look.y = e.clientY;
  }
  if (e.pointerType === 'mouse' && (e.buttons & 2)) strokeMove({ x: e.clientX, y: e.clientY }, performance.now());
};
world.onpointerup = world.onpointercancel = e => {
  if (e.pointerType === 'mouse' && locked()) { if (e.button === 2 && vc) { strokeUp(); vc = null; } return; }
  touchUp(e);
  if (move?.id === e.pointerId) move = null;
  if (look?.id === e.pointerId) look = null;
  if (e.pointerType === 'mouse' && e.button === 2) strokeUp();
};

export function updatePlayer(dt) {
  if (locked() && (!S.playing || S.paused || S.tutorial)) document.exitPointerLock(); // menus precisam da seta
  let f = 0, s = 0, speed = (keys.ShiftLeft || keys.ShiftRight ? 20 : 9) * wolfSpeed() * (speedBuff.t > 0 ? 1.6 : 1); // lobo: 2,6x · poção de velocidade: 1,6x
  if (S.playing && !S.paused) {
    if (keys.KeyW || keys.ArrowUp) f++;
    if (keys.KeyS || keys.ArrowDown) f--;
    if (keys.KeyD || keys.ArrowRight) s++;
    if (keys.KeyA || keys.ArrowLeft) s--;
    if (pad.active && (pad.x || pad.y)) { s = pad.x; f = -pad.y; speed = 12; } // analógico do controle
    if (move) { s = clamp((move.x - move.x0) / 60, -1, 1); f = clamp((move.y0 - move.y) / 60, -1, 1); speed = 14; if (touchOn()) { player.yaw -= s * 2.2 * dt; s = 0; } } // modo toque: joystick gira
    // ☝️ só o indicador: anda para frente; a posição da mão na tela vira a câmera
    if (S.hand && S.hand.gesture === 'point') { f = 1; speed = 9; player.yaw -= (S.hand.pts[8].x / innerWidth - .5) * 2.4 * dt; }
  }
  if (player.rooted > 0) { player.rooted -= dt; f = s = 0; } // preso pelas raízes do duelo
  const len = Math.hypot(f, s); if (len > 1) { f /= len; s /= len; }
  speed *= 1 - weather.k.snow * .2; // andar na neve cansa
  if (player.slowT > 0) { player.slowT -= dt; speed *= .6; } // golpe do elemental de gelo
  const { yaw } = player, ox = player.x, oz = player.z;
  // empurrões (pancada do golem, chefão) decaem com o tempo
  player.x += ((-Math.sin(yaw) * f + Math.cos(yaw) * s) * speed) * dt;
  player.z += ((-Math.cos(yaw) * f - Math.sin(yaw) * s) * speed) * dt;
  player.x += (player.pushX || 0) * dt; player.z += (player.pushZ || 0) * dt;
  const decay = Math.pow(.02, dt); player.pushX = (player.pushX || 0) * decay; player.pushZ = (player.pushZ || 0) * decay;
  player.x = clamp(player.x, -EDGE, EDGE); player.z = clamp(player.z, -EDGE, EDGE);
  if (!(player.fly > 4)) pushOut(player, .5); // voando, passa por cima das casas
  // velocidade real (os arqueiros usam para mirar na frente de quem corre)
  const k = 1 - Math.pow(.01, dt);
  player.vx += ((player.x - ox) / Math.max(dt, .001) - player.vx) * k;
  player.vz += ((player.z - oz) / Math.max(dt, .001) - player.vz) * k;
  if (keys.Space && player.jump === 0 && S.playing) player.vy = 7.5;
  player.jump = Math.max(0, player.jump + player.vy * dt); player.vy = player.jump > 0 ? player.vy - 22 * dt : 0;
  player.invuln = Math.max(0, player.invuln - dt);
  // câmera com "peso": balança de leve ao andar (head bob), inclina ao andar de lado e abre o
  // campo de visão ao correr — o cérebro lê isso como velocidade. Tudo suavizado para não enjoar.
  const spd = Math.hypot(player.vx, player.vz), walking = spd > 1 && player.jump === 0 && !(player.fly > 0);
  player.bobT = (player.bobT || 0) + dt * spd * .9; const bob = walking && !settings.calm ? Math.sin(player.bobT) * .045 * Math.min(1, spd / 9) : 0;
  const sk = 1 - Math.pow(.005, dt);
  player.roll = (player.roll || 0) + ((settings.calm ? 0 : -s * .022) - (player.roll || 0)) * sk;
  player.sprintK = (player.sprintK || 0) + ((speed > 15 && f > 0 && !settings.calm ? 1 : 0) - (player.sprintK || 0)) * sk;
  camera.position.set(player.x + rv(S.shake) * .3, groundY(player.x, player.z) + 1.75 + player.jump + (player.fly || 0) + (player.ride || 0) + bob + rv(S.shake) * .3, player.z);
  camera.rotation.set(player.pitch + rv(S.shake) * .01, yaw, player.roll);
  camera.updateMatrixWorld();
  S.shake *= Math.pow(.03, dt);
  stats.hurtT = Math.max(0, stats.hurtT - dt);
  if (S.playing) stats.mp = Math.min(100, stats.mp + (S.mode === 'free' && !S.dungeon ? 22 : 9) * mods.manaRegen * dt); // livre: recupera 2,4× mais rápido
}

export function damagePlayer(n, src) {
  noteHitter(src); // para saber quem te derrotou (meta/nemesis.js)
  if (!(S.mode === 'battle' || S.mode === 'story' || S.dungeon || S.duel) || !S.playing) return;
  if (player.invuln > 0) { perfectDodge(src); return; } // golpe no começo do dash = esquiva perfeita (magic/combat2.js)
  if (stats.shield) { // o escudo absorve, gastando um pouco de mana
    stats.mp = Math.max(0, stats.mp - n * .4 * mods.shieldCost); stats.blockT = .3; sound.block(); return;
  }
  n *= D().dmg * (mods.armor || 1); // capa equipada reduz o dano
  stats.hp -= n; match.hurt += n; styleBreak('hit'); stats.hurtT = .6; stats.lastHurt = performance.now(); S.shake = Math.max(S.shake, .6); sound.hurt();
  if (src?.pos) S.hurtFrom = Math.atan2(src.pos.x - player.x, src.pos.z - player.z);
  if (stats.hp <= 0) { if (S.duel) { stats.hp = 1; player.invuln = 3; duelRound(false); } else gameOver(); }
}
