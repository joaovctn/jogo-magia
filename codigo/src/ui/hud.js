// Interface: menus, grimório, cartas de melhoria, barra de magias, minimapa e desenhos sobre a tela.
// @imports-begin
import { tracking } from '../hand/tracking.js';
// @imports-end
import { MOBILE, LEVELS, level, cycleQuality } from '../config.js';
import { S, player, stats } from '../state.js';
import { $, clamp, distXZ } from '../core/util.js';
import { camera } from '../core/engine.js';
import { SFX, setSound } from '../core/audio.js';
import { day } from '../core/daynight.js';
import { toScreen } from '../aim.js';
import { SPELLS, cdFrac, costOf, forced, castMeteor, castWave, castQuake, castTornado, castBlink } from '../magic/spells.js';
import { aimPoint, assist } from '../aim.js';
import { enemies, orbs } from '../enemies/enemies.js';
import { battle } from '../enemies/battle.js';
import { colors, G, G1, heights } from '../world/terrain.js';
import { HALF, SIZE, LAKE, RIVERS, ROAD_SEGS } from '../world/mapdata.js';
import { touch } from '../player.js';

const fx = $('fx'), g2d = fx.getContext('2d');
const NAMES = { pinch: '🤏 Pinça', fist: '✊ Meteoro', open: '✋ Pronto (empurre, bata ou varra)', bolt: '✌️ Tempestade', point: '☝️ Andando', thumb: '👍 Escudo', horns: '🤘 Nevasca', three: '✨ Teleporte', none: '✨' };
let bannerT = 0;
const nums = []; // números de dano flutuando

// ---------- tela de carregamento e menus ----------
export function setProgress(p, text) { $('loadbar').style.width = Math.round(p * 100) + '%'; if (text !== undefined) $('status').textContent = text && p < 1 ? `${text} ${Math.round(p * 100)}%` : text; }
export function initMenus(actions) {
  if (!MOBILE) document.body.classList.add('desktop');
  $('quality').textContent = `Gráficos: ${LEVELS[level]}`;
  $('quality').onclick = cycleQuality;
  const snd = () => $('sound').textContent = SFX.on ? '🔊 Som' : '🔇 Mudo';
  snd(); $('sound').onclick = () => { setSound(!SFX.on); snd(); };
  const dc = () => $('daycycle').textContent = S.dayCycle ? '🌗 Dia e noite' : '☀️ Sempre dia';
  dc(); $('daycycle').onclick = () => { S.dayCycle = !S.dayCycle; dc(); };
  $('battle').onclick = () => actions.start('battle');
  $('free').onclick = () => actions.start('free');
  $('book').onclick = () => $('grimoire').hidden = false;
  $('closebook').onclick = () => $('grimoire').hidden = true;
  $('pausebtn').onclick = togglePause;
  $('resume').onclick = togglePause;
  $('quit').onclick = () => { togglePause(); actions.quit(); };
  // grimório: lista de magias com o gesto de cada uma
  $('spelllist').innerHTML = SPELLS.map(s => `<div class="card"><b>${s.icon} ${s.name}</b><span>${s.how}</span><small>Mana ${s.cost}${s.hold ? '/s' : ''} · teclado: ${s.key}</small></div>`).join('') +
    '<div class="card"><b>☝️ Andar</b><span>Só o indicador levantado anda para frente; mova a mão para os lados para virar.</span><small>teclado: WASD</small></div>';
  // barra de magias: no celular sem câmera, tocar no ícone lança a magia
  $('spells').innerHTML = SPELLS.map(s => `<div class="sp" id="sp-${s.id}" title="${s.name}">${s.icon}<b></b><small></small></div>`).join('');
  for (const s of SPELLS) {
    const el = $('sp-' + s.id);
    el.onpointerdown = e => {
      e.stopPropagation(); if (!S.playing || S.paused) return;
      const c = { x: innerWidth / 2, y: innerHeight / 2 };
      if (s.hold || s.id === 'storm') forced[s.id] = true;
      else if (s.id === 'meteor') castMeteor(assist(aimPoint(c)));
      else if (s.id === 'wave') castWave();
      else if (s.id === 'quake') castQuake();
      else if (s.id === 'tornado') castTornado(Math.random() < .5 ? 1 : -1);
      else if (s.id === 'blink') castBlink(c);
      else banner(s.id === 'slash' ? 'Corte: arraste com a pinça (ou botão direito)' : 'Telecinese: pinça parada sobre o alvo', 2.5);
    };
    el.onpointerup = el.onpointerleave = () => { forced[s.id] = false; };
  }
}
export function showMenu(title, result) {
  $('title').textContent = title; $('result').textContent = result || '';
  $('menu').hidden = false; $('hudwrap').classList.add('hide');
}
export function hideMenu(mode) {
  $('menu').hidden = true; $('hudwrap').classList.remove('hide');
  $('bars').classList.toggle('hide', mode !== 'battle');
}
export function togglePause() {
  if (!S.playing) return;
  S.paused = !S.paused; $('pause').hidden = !S.paused;
}
let quitAction = null;
export const onGameOver = fn => quitAction = fn;
export function gameOver() { S.playing = false; quitAction?.(); }
export function banner(text, t = 2.5) { $('banner').textContent = text; $('banner').style.opacity = 1; bannerT = t; }
export function popNumber(p, value, color) { if (nums.length < 40) nums.push({ p: p.clone(), value, color, t: 1 }); }

// ---------- cartas de melhoria ----------
let perkPick = null, perkCards = [], perkHold = { g: null, t: 0 };
export function showPerks(cards, onPick) {
  perkCards = cards; perkPick = onPick;
  $('perkcards').innerHTML = cards.map((c, i) => `<button class="perk" data-i="${i}"><i>${i + 1}</i><b>${c.icon} ${c.name}</b><span>${c.desc}</span></button>`).join('');
  [...$('perkcards').children].forEach(b => b.onclick = () => choosePerk(+b.dataset.i));
  $('perks').hidden = false;
}
function choosePerk(i) { if (!perkPick || !perkCards[i]) return; const f = perkPick; perkPick = null; $('perks').hidden = true; f(perkCards[i]); }
addEventListener('keydown', e => { if (perkPick && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) choosePerk(+e.code.slice(-1) - 1); });
// escolher com a mão: 1, 2 ou 3 dedos levantados por um segundo
function perkByHand(dt) {
  if (!perkPick) return;
  const g = S.hand?.gesture, idx = { point: 0, bolt: 1, three: 2 }[g];
  if (idx === undefined) { perkHold = { g: null, t: 0 }; }
  else if (perkHold.g === g) { perkHold.t += dt; if (perkHold.t > 1) { choosePerk(idx); perkHold = { g: null, t: 0 }; } }
  else perkHold = { g, t: 0 };
  [...$('perkcards').children].forEach((b, i) => b.style.setProperty('--fill', i === idx ? Math.min(1, perkHold.t) * 100 + '%' : '0%'));
}

// ---------- minimapa ----------
let mapBase = null, mapT = 0;
export function buildMapBase() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = Math.round(x / N * G), j = Math.round(y / N * G), k = j * G1 + i, o = (y * N + x) * 4;
    const k2 = Math.max(0, j - 1) * G1 + Math.max(0, i - 1), shade = .85 + clamp((heights[k] - heights[k2]) * .08, -.25, .25);
    for (let e = 0; e < 3; e++) img.data[o + e] = Math.pow(colors[k * 3 + e], 1 / 2.2) * 255 * shade;
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const P = ([x, z]) => [(x + HALF) / SIZE * N, (z + HALF) / SIZE * N];
  g.fillStyle = '#2d6f8f'; g.beginPath(); g.arc(...P([LAKE.x, LAKE.z]), LAKE.r / SIZE * N, 0, 7); g.fill();
  g.strokeStyle = '#2d6f8f'; g.lineWidth = 2.5; for (const r of RIVERS) { g.beginPath(); r.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...P(p))); g.stroke(); }
  g.strokeStyle = '#c9a874'; g.lineWidth = 1.4; for (const [a, b] of ROAD_SEGS) { g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke(); }
  g.fillStyle = '#e5e7eb'; for (const p of [[0, -280], [450, 170], [-520, -420]]) { const [x, y] = P(p); g.fillRect(x - 3, y - 3, 6, 6); }
  mapBase = c;
}
function drawMap(dt) {
  if ((mapT -= dt) > 0 || !mapBase) return; mapT = .12;
  const cv = $('map'), g = cv.getContext('2d'), W = cv.width, view = 520, k = W / view, src = view / SIZE * 256;
  g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.clip();
  g.drawImage(mapBase, (player.x + HALF) / SIZE * 256 - src / 2, (player.z + HALF) / SIZE * 256 - src / 2, src, src, 0, 0, W, W);
  if (day.night > .3) { g.fillStyle = `rgba(5,10,30,${day.night * .5})`; g.fillRect(0, 0, W, W); }
  for (const o of orbs) { g.fillStyle = o.kind === 'hp' ? '#4ade80' : '#60a5fa'; g.fillRect(W / 2 + (o.m.position.x - player.x) * k - 2, W / 2 + (o.m.position.z - player.z) * k - 2, 4, 4); }
  for (const e of enemies) if (e.alive) {
    g.fillStyle = e.type === 'boss' ? '#f97316' : e.role === 'ranged' || e.role === 'support' ? '#facc15' : '#ef4444';
    g.beginPath(); g.arc(W / 2 + (e.pos.x - player.x) * k, W / 2 + (e.pos.z - player.z) * k, e.type === 'boss' ? 8 : e.type === 'golem' ? 6 : 4, 0, 7); g.fill();
  }
  g.translate(W / 2, W / 2); g.rotate(-player.yaw); g.fillStyle = '#facc15';
  g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.fill();
  g.restore(); g.strokeStyle = '#ffffff66'; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.stroke();
}

// ---------- textos, barras e desenhos sobre a tela ----------
export function resizeOverlay() { fx.width = innerWidth; fx.height = innerHeight; }
export function updateHud(dt, now) {
  if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').style.opacity = 0;
  const lines = [];
  if (S.mode === 'battle') lines.push(`Onda ${battle.wave} · Inimigos ${enemies.filter(e => e.alive).length + Math.max(0, battle.toSpawn)}`);
  lines.push(`Pontos ${S.score}`);
  const h = Math.floor(day.t * 24), m = Math.floor((day.t * 24 - h) * 60);
  lines.push(`${day.night > .5 ? '🌙' : '☀️'} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  lines.push(tracking.status || (S.hand ? NAMES[S.hand.gesture] || '' : S.landmarker ? 'Mostre sua mão' : ''));
  $('hud').textContent = lines.join('\n');
  $('hp').style.width = stats.hp / stats.maxHp * 100 + '%'; $('mp').style.width = stats.mp + '%';
  $('mpbar').classList.toggle('flash', (S.noMana = Math.max(0, (S.noMana || 0) - dt)) > 0);
  $('hurt').style.opacity = Math.max(stats.hurtT * 1.2, S.mode === 'battle' && stats.hp < stats.maxHp * .3 ? .25 + Math.sin(now / 200) * .1 : 0);
  const boss = battle.boss;
  $('bossbar').classList.toggle('hide', !boss); if (boss) $('bosshp').style.width = Math.max(0, boss.hp / boss.maxHp) * 100 + '%';
  $('combo').textContent = S.combo >= 2 && S.comboT > 0 ? `Combo x${S.combo}` : '';
  S.comboT = Math.max(0, S.comboT - dt); if (S.comboT <= 0) S.combo = 0;
  const g = S.hand?.gesture, act = { pinch: S.held ? 'grab' : 'slash', fist: 'meteor', bolt: 'storm', horns: 'ice', thumb: 'shield', three: 'blink' }[g];
  for (const s of SPELLS) {
    const el = $('sp-' + s.id); if (!el) continue;
    el.querySelector('b').style.height = cdFrac(s.id, now) * 100 + '%';
    el.querySelector('small').textContent = S.mode === 'battle' ? Math.round(costOf(s.id)) : '';
    el.classList.toggle('off', S.mode === 'battle' && stats.mp < costOf(s.id));
    el.classList.toggle('on', !!(act === s.id || forced[s.id]));
  }
  perkByHand(dt);
  drawMap(dt);
  drawOverlay(dt);
}
function drawOverlay(dt) {
  g2d.clearRect(0, 0, fx.width, fx.height);
  if (S.screenFlash > 0) { g2d.fillStyle = `rgba(255,244,230,${S.screenFlash * .45})`; g2d.fillRect(0, 0, fx.width, fx.height); }
  g2d.lineCap = g2d.lineJoin = 'round';
  const line = (pts, width, color) => { g2d.lineWidth = width; g2d.strokeStyle = color; g2d.beginPath(); pts.forEach((p, i) => i ? g2d.lineTo(p.x, p.y) : g2d.moveTo(p.x, p.y)); g2d.stroke(); };
  const trail = S.stroke;
  if (trail && trail.length > 1) {
    line(trail, 22, '#22d3ee33'); line(trail, 8, '#67e8f9'); line(trail, 2.5, '#fff');
    g2d.setLineDash([6, 8]); line([trail[0], trail[trail.length - 1]], 1.5, '#ffffffaa'); g2d.setLineDash([]);
  }
  if (S.lastSlash) {
    const k = S.lastSlash.t / .35, { a, b } = S.lastSlash, dx = b.x - a.x, dy = b.y - a.y, ext = .6 * (1 - k);
    const p0 = { x: a.x - dx * ext, y: a.y - dy * ext }, p1 = { x: b.x + dx * ext, y: b.y + dy * ext };
    line([p0, p1], 30 * k, `rgba(103,232,249,${k * .4})`); line([p0, p1], 4 * k + 1, `rgba(255,255,255,${k})`);
    if ((S.lastSlash.t -= dt) <= 0) S.lastSlash = null;
  }
  if (S.fistTime > 0 && S.hand) { const p = S.hand.pts[9]; g2d.lineWidth = 5; g2d.strokeStyle = '#fb923c'; g2d.beginPath(); g2d.arc(p.x, p.y, 60, -Math.PI / 2, -Math.PI / 2 + Math.min(1, S.fistTime / .7) * Math.PI * 2); g2d.stroke(); }
  const move = touch.move;
  if (move) {
    g2d.fillStyle = '#ffffff22'; g2d.beginPath(); g2d.arc(move.x0, move.y0, 58, 0, 7); g2d.fill();
    g2d.fillStyle = '#ffffff55'; g2d.beginPath(); g2d.arc(move.x0 + clamp(move.x - move.x0, -58, 58), move.y0 + clamp(move.y - move.y0, -58, 58), 24, 0, 7); g2d.fill();
  }
  // barras de vida dos inimigos e setas para quem está fora da tela
  for (const e of enemies) {
    if (!e.alive || e.type === 'boss') continue;
    const s = toScreen(e.pos.clone().setY(e.pos.y + e.height + .4));
    if (s.front && s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight) {
      if (e.hp < e.maxHp) { g2d.fillStyle = '#000a'; g2d.fillRect(s.x - 20, s.y, 40, 5); g2d.fillStyle = e.frozen > 0 ? '#7dd3fc' : '#ef4444'; g2d.fillRect(s.x - 20, s.y, 40 * Math.max(0, e.hp) / e.maxHp, 5); }
    } else if (distXZ(e.pos, player) < 45) {
      const a = player.yaw + Math.PI - Math.atan2(e.pos.x - player.x, e.pos.z - player.z), r = Math.min(innerWidth, innerHeight) * .38;
      g2d.save(); g2d.translate(innerWidth / 2 + Math.sin(a) * r, innerHeight / 2 - Math.cos(a) * r); g2d.rotate(a);
      g2d.fillStyle = e.role === 'ranged' ? '#facc15cc' : '#ef4444cc'; g2d.beginPath(); g2d.moveTo(0, -14); g2d.lineTo(10, 6); g2d.lineTo(-10, 6); g2d.fill(); g2d.restore();
    }
  }
  // direção de onde veio o último golpe
  if (stats.hurtT > 0 && S.hurtFrom !== undefined) {
    const a = player.yaw + Math.PI - S.hurtFrom, r = Math.min(innerWidth, innerHeight) * .3;
    g2d.save(); g2d.translate(innerWidth / 2, innerHeight / 2); g2d.rotate(a); g2d.strokeStyle = `rgba(239,68,68,${stats.hurtT})`; g2d.lineWidth = 8;
    g2d.beginPath(); g2d.arc(0, 0, r, -Math.PI / 2 - .35, -Math.PI / 2 + .35); g2d.stroke(); g2d.restore();
  }
  g2d.textAlign = 'center'; g2d.font = 'bold 18px system-ui';
  for (const n of nums) {
    n.t -= dt; n.p.y += dt * 1.5;
    const s = toScreen(n.p); if (!s.front) continue;
    g2d.globalAlpha = Math.max(0, n.t); g2d.fillStyle = '#000'; g2d.fillText(n.value, s.x + 1, s.y + 1); g2d.fillStyle = n.color; g2d.fillText(n.value, s.x, s.y);
  }
  g2d.globalAlpha = 1;
  for (let i = nums.length - 1; i >= 0; i--) if (nums[i].t <= 0) nums.splice(i, 1);
  if (!MOBILE && !S.hand && S.playing) { g2d.fillStyle = '#ffffffaa'; g2d.fillRect(innerWidth / 2 - 1, innerHeight / 2 - 1, 3, 3); }
  void camera;
}
