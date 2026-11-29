// Ponto de entrada: carrega o mundo (com workers), mostra o menu e roda o laço do jogo.
// @imports-begin
import { enemies, spawnEnemy } from './enemies/enemies.js';
import { aimPoint } from './aim.js';
import { castBlink, castMeteor, castQuake, castTornado, castWave, forced, slash, strike } from './magic/spells.js';
import { things } from './world/things.js';
// @imports-end
//
// Ordem de cada quadro:
//   mão -> jogador -> magias -> inimigos -> mundo -> efeitos -> dia/noite -> desenho -> interface
import * as THREE from 'three';
import { Q } from './config.js';
import { S, player, stats, resetMods } from './state.js';
import { $, V } from './core/util.js';
import { renderer, scene, camera, handScene, handCam, render, resize, onResize, getRatio, setRatio } from './core/engine.js';
import { updateDayNight } from './core/daynight.js';
import { audioInit } from './core/audio.js';
import { M } from './core/materials.js';
import { generateTerrain, initChunks, updateTerrain, onCarve } from './world/terrain.js';
import { buildWorld, updateAmbient } from './world/world.js';
import { rebuildBatches } from './world/things.js';
import { updateTrees, updateGrass } from './world/vegetation.js';
import { updateLife } from './world/life.js';
import { updateFx, resizeParticles } from './fx/particles.js';
import { updateDestruction } from './fx/destruction.js';
import { updateSpells, resetSpells, meteorMat, boltMat, domeMat } from './magic/spells.js';
import { updateHandInput } from './magic/gestures.js';
import { setupTracking } from './hand/tracking.js';
import { updateHand, handFx } from './hand/handmesh.js';
import { updateEnemies, clearEnemies } from './enemies/enemies.js';
import { battle, startBattle, updateBattle } from './enemies/battle.js';
import { updatePlayer } from './player.js';
import { initMenus, setProgress, showMenu, hideMenu, banner, buildMapBase, updateHud, resizeOverlay, onGameOver } from './ui/hud.js';

// mostra qualquer erro na tela (no celular não dá para abrir o console)
export function showError(where, err) {
  const box = document.getElementById('err');
  box.hidden = false;
  box.textContent = `Erro (${where}): ${err?.message || err}\n${(err?.stack || '').split('\n').slice(1, 4).join('\n')}`;
}
addEventListener('error', e => showError('página', e.error || e.message));
addEventListener('unhandledrejection', e => showError('carregamento', e.reason));
onResize(r => { resizeParticles(r, camera, handCam, handFx); resizeOverlay(); });
onCarve(() => updateGrass(true));

// ---------- partidas ----------
async function start(mode) {
  audioInit();
  if (!S.landmarker && !S.noCamera) {
    for (const id of ['battle', 'free']) $(id).disabled = true;
    setProgress(1, 'Abrindo a câmera e carregando a magia...');
    try { await setupTracking(); setProgress(1, ''); }
    catch (err) { S.noCamera = true; setProgress(1, 'Câmera indisponível (' + err.message + '). Use o teclado ou toque nos ícones.'); }
    for (const id of ['battle', 'free']) $(id).disabled = false;
  }
  clearEnemies(); resetSpells(); resetMods();
  Object.assign(stats, { hp: 100, maxHp: 100, mp: 100, hurtT: 0 });
  Object.assign(S, { mode, playing: true, paused: false, score: 0, kills: 0, combo: 0 });
  battle.on = false;
  hideMenu(mode);
  if (mode === 'battle') startBattle(); else banner('Modo livre');
}
function quit() { S.playing = false; battle.on = false; clearEnemies(); showMenu('Reino Arcano'); }
onGameOver(() => { battle.on = false; showMenu('Você caiu!', `Onda ${battle.wave} · ${battle.kills} inimigos · ${S.score} pontos`); });

// ---------- desempenho: a resolução desce e volta a subir conforme o aparelho aguenta ----------
let frames = 0, fpsClock = 0, good = 0;
export const perf = { fps: 60 };
function adapt(dt) {
  frames++; fpsClock += dt;
  if (fpsClock < 2) return;
  perf.fps = frames / fpsClock; frames = 0; fpsClock = 0;
  const r = getRatio(), max = Math.min(devicePixelRatio, Q.ratio);
  if (perf.fps < 28 && r > .55) { setRatio(Math.max(.55, r - .15)); good = 0; }
  else if (perf.fps > 55 && r < max && ++good >= 2) { setRatio(Math.min(max, r + .1)); good = 0; }
}

// compila os efeitos antes de jogar: a primeira magia não dá "engasgo"
function warmUp() {
  const g = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), cut = [new THREE.Plane(V(1, 0, 0), 0)];
  const mats = [meteorMat, boltMat, domeMat, M.golem, M.armor, M.cloak, ...[M.timber, M.roof, M.stone, M.wood, M.glass, M.lit, M.slate, M.thatch, M.plaster, M.bark, M.leaves, M.pine, M.armor, M.golem]
    .map(m => { const c = m.clone(); c.clippingPlanes = cut; return c; }), new THREE.MeshBasicMaterial({ side: THREE.BackSide, clippingPlanes: cut })];
  mats.forEach(m => g.add(new THREE.Mesh(box, m)));
  g.position.set(player.x, -500, player.z); scene.add(g);
  renderer.compile(scene, camera); renderer.compile(handScene, handCam);
  scene.remove(g);
}

// ---------- laço principal ----------
let last = performance.now();
let loopFailed = false, handErr = false;
function loop(now) {
  try { frame(now); } catch (err) { if (!loopFailed) showError('quadro', err); loopFailed = true; }
  requestAnimationFrame(loop);
}
function frame(now) {
  const real = Math.min((now - last) / 1000, .05); last = now;
  // "hit stop": um instante em câmera lenta nos golpes fortes
  S.hitStop = Math.max(0, S.hitStop - real);
  const dt = S.paused ? 0 : real * (S.hitStop > 0 ? .25 : 1);
  try { updateHandInput(now); } catch (err) { S.hand = null; if (!handErr) { handErr = true; console.warn(err); } }
  updatePlayer(dt);
  if (S.playing && !S.paused) { updateSpells(dt, now); updateEnemies(dt, now); updateBattle(dt, now); }
  updateTerrain(); updateTrees(); updateGrass();
  updateLife(dt, now); updateAmbient(dt, now);
  updateDestruction(dt); updateFx(dt);
  updateDayNight(dt);
  updateHand(real, now);
  rebuildBatches();
  render();
  updateHud(real, now);
  adapt(real);
}

// ---------- inicialização ----------
async function boot() {
  initMenus({ start, quit });
  setProgress(.02, 'Gerando o reino...');
  resize();
  const t0 = performance.now();
  await generateTerrain(setProgress);
  setProgress(.8, 'Construindo vilas e castelos...');
  await new Promise(r => setTimeout(r, 20)); // deixa a tela atualizar a barra
  initChunks(); buildWorld(); buildMapBase();
  rebuildBatches(); updatePlayer(0); updateTerrain(); updateTrees(); updateGrass(true); updateDayNight(0);
  warmUp();
  console.log('mundo gerado em', Math.round(performance.now() - t0), 'ms');
  setProgress(1, ''); $('loading').classList.add('done');
  for (const id of ['battle', 'free']) $(id).disabled = false;
  // gancho para depuração e testes automáticos
  window.__reino = { S, player, stats, battle, perf, renderer, enemies, spawnEnemy, aimPoint, castMeteor, castWave, castQuake, castTornado, castBlink, slash, strike, forced, things };
  requestAnimationFrame(loop);
}
boot().catch(err => showError('inicialização', err));
