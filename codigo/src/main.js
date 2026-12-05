// Ponto de entrada: carrega o mundo (com workers), mostra o menu e roda o laço do jogo.
// @imports-begin
import { damageEnemy, dropOrb, enemies, enemyTypes, killEnemy, makeElite, spawnEnemy } from './enemies/enemies.js';
import { aimPoint, toScreen } from './aim.js';
import { castBlink, castClap, castMeteor, castQuake, castRoots, castRune, castTidal, castTornado, castWave, dash, explode, forced, freezeEnemy, roots, rune, slash, strike, styleBreak, updateShards, withKind } from './magic/spells.js';
import { things } from './world/things.js';
import { MISSIONS, abortMission, mission, onMissionEnd, rushDone, startMission, updateMission } from './meta/missions.js';
import { applyTalents, earn, meta, storyDone } from './meta/talents.js';
import { hasCalib } from './magic/calib.js';
import { startTutorial, updateTutorial } from './ui/tutorial.js';
import { gameOver, pauseHooks, showEnd, togglePause } from './ui/hud.js';
import { setWeather, updateWeather, weather } from './core/weather.js';
import { updateWater } from './world/water.js';
import { fam, resetFamiliar, updateFamiliar } from './magic/familiar.js';
import { buff, buildExtras, cheerPeople, chests, clearBuff, clearFires, igniteArea, shrines, updateExtras, villagers } from './world/extras.js';
import { day } from './core/daynight.js';
import { applyDaily, resetDaily, saveDaily } from './meta/daily.js';
import { startMusic, updateMusic } from './core/music.js';
import { distXZ } from './core/util.js';
import { photo, takePhotoNow } from './ui/photo.js';
import { stat, statMax, stats2 } from './meta/stats.js';
import { toast } from './meta/achievements.js';
import { updateSpellFx } from './fx/spellfx.js';
import { saveSettings, settings } from './core/settings.js';
import { setVoice, voice } from './magic/voice.js';
import { toggleDiag, updateDiag } from './ui/diag.js';
import { dismount, mount, toggleMount, toggleWolf, updateMount, updateWolf, wolf } from './world/mount.js';
import { updateBossFx } from './enemies/bosses.js';
import { react, updateElements } from './magic/elements.js';
import { dungeon, dungeonLight, enterDungeon, leaveDungeon, updateDungeon } from './world/dungeon.js';
import { clearBuilds, placeBuild, updateBuilds } from './world/towers.js';
import { ev, startEvent, stopEvent, updateEvents } from './world/events.js';
import { applyCosmetics, buyOrWear } from './meta/cosmetics.js';
import { ar, arAfterLight, toggleAR, updateAR } from './world/ar.js';
import { updateTouch } from './ui/touch.js';
import { clip, recordClip, updateClip } from './ui/clip.js';
import { initDialog, updateNpc } from './world/npc.js';
import { track } from './meta/telemetry.js';
import { startSession } from './meta/leaderboard.js';
import { initI18n } from './ui/i18n.js';
import { coop, duelPlace, onData, setCoopStarter, updateCoop, updateCoopNet } from './net/coop.js';
import { setupPostFx, updatePostFx } from './core/postfx.js';
import { bloom, grade, shadowCalm, sky, sun, sunDir } from './core/engine.js';
import { applyEvolutions } from './meta/progress.js';
import { applyAccess, updateAccess, updateGamepad, wrapCaptions } from './ui/access.js';
import { prefetchTracking, stopTracking } from './hand/tracking.js';
import { startReplay, stopReplay } from './meta/replay.js';
import { autoSave, initAccountUi } from './meta/account.js';
import { fxq } from './fx/particles.js';
import { resetMatch } from './meta/matchstats.js';
import { buildRegions, region, resetRegions, updateRegions } from './world/regions.js';
import { applyGear } from './meta/gear.js';
import { initQuests } from './meta/quests.js';
import { startLive } from './net/live.js';
import { RtcConn } from './net/rtc.js';
import { VERSION } from './config.js';
import { resetDirector, updateDirector } from './enemies/director.js';
import { updateObjectives } from './meta/objectives.js';
import { altCounts, announceAlts, resetAlts, updateAlts } from './magic/alts.js';
import { CUTCOL, bigHit, impact, impactCounts, inkFrame, updateImpact } from './fx/impact.js';
import { sound } from './core/audio.js';
import { addBox, loadPhysics, physCounts, updatePhysics } from './fx/physics.js';
import { heightAt } from './world/terrain.js';
import { gpuGrass, refreshGrassGPU, updateGrassGPU, updateGrassWave } from './world/grassgpu.js';
import { timeStop, updateTimeStop } from './magic/timestop.js';
import { golem, updateGolem } from './magic/golem.js';
import { ANCIENT, buildAncient, updateAncient } from './world/ancient.js';
import { pieces, shatter } from './fx/destruction.js';
import { closeTrainer, openTrainer, updateTrainer } from './ui/trainer.js';
import { ngReward } from './meta/ngplus.js';
import { blood, updateBloodMoon } from './world/bloodmoon.js';
import { updateWeatherFx } from './core/weatherfx.js';
import { openBestiary } from './meta/bestiary.js';
import { clearIce, updateIce } from './fx/icefloor.js';
import { introSeek, playIntro, updateIntro } from './ui/intro.js';
import { highlightsStart, highlightsStop } from './ui/highlights.js';
import { skyLife, updateSky } from './world/sky.js';
import { updateCine } from './fx/cinema.js';
import { awaken, masteryLvl, perfectCut, tryAwaken, updatePower } from './magic/power.js';
import { openMyGestures } from './ui/mygestures.js';
import { featureOf, thresholdOf } from './magic/customgest.js';
import { nemesisMatchEnd, nemesisOnDeath, noteHitter, spawnNemesisNow, updateNemesis } from './meta/nemesis.js';
import { castForged, openForge } from './magic/forge.js';
import { openWandHost, startWandPhone, wandCode, wandMsg } from './net/wand.js';
import { enterLandscape, leaveLandscape } from './ui/orient.js';
import { freeDebug, updateFreeplay } from './world/freeplay.js';
import { CAMPS, buildCamps, updateCamps } from './world/camps.js';
import { chRew } from './meta/chapterdiff.js';
import { aldricSay, updateAldric } from './meta/aldric.js';
import { toggleBigMap } from './ui/bigmap.js';
import { updateQuickbar } from './ui/quickbar.js';
import { openBook, updateBook } from './meta/book.js';
import { combatMul, counter, lastAim, lastSlash, noteElement, perfectDodge, updateWeakPoints } from './magic/combat2.js';
import { brew, drink, herbList, openHouse, openPotions, requestMarks, updateVillage2, wizHouse } from './world/village2.js';
import { rubbleStats } from './fx/rubble.js';
import { updateWeatherVis, weatherVis } from './fx/weathervis.js';
import { pet, updatePet } from './meta/pet.js';
import { firstRun, startFirstRun, updateFirstRun } from './meta/firstrun.js';
import { areaHit, dungeon2 } from './world/dungeon2.js';
// @imports-end
import { model } from './enemies/enemies.js'; // manual: o gerador pula o nome "model"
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
onCarve(() => { updateGrass(true); refreshGrassGPU(); });

// ---------- partidas ----------
async function ensureCamera(force = false) {
  if (S.landmarker || (S.noCamera && !force)) return;
  if (settings.noCam && !force) { S.noCamera = true; return; } // "Jogar sem câmera": nem baixa o rastreador
  for (const id of ['battle', 'free', 'story', 'survival']) $(id).disabled = true;
  setProgress(1, 'Abrindo a câmera e carregando a magia...');
  try { await setupTracking(); setProgress(1, ''); }
  catch (err) { S.noCamera = true; setProgress(1, 'Câmera indisponível (' + err.message + '). Use o teclado ou toque nos ícones.'); }
  for (const id of ['battle', 'free', 'story', 'survival']) $(id).disabled = false;
}
// Liga/desliga a câmera da mão NO MEIO da partida (botão na pausa). Antes só dava no menu.
// Desligar: para o vídeo (o modelo fica carregado na memória, então religar é rápido), ativa os
// controles de toque e, no celular, deita a tela. Ligar: abre a câmera de novo e endireita a tela.
const handCamLabel = () => { $('handcambtn').textContent = S.landmarker ? '📵 Jogar sem câmera' : '✋ Jogar com câmera'; $('cambtn').hidden = !S.landmarker; };
pauseHooks.push(handCamLabel);
$('handcambtn').onclick = async () => {
  if (S.landmarker) {
    stopTracking(); S.noCamera = true; settings.noCam = true; saveSettings(); enterLandscape();
    toast('📵 Sem câmera', matchMedia('(pointer: coarse)').matches ? 'Esquerda da tela anda, direita lança magias' : 'Teclado e mouse');
  } else {
    settings.noCam = false; saveSettings(); S.noCamera = false; leaveLandscape();
    $('handcambtn').textContent = '⏳ Abrindo a câmera...';
    await ensureCamera(true);
    if (S.landmarker) toast('✋ Câmera ligada', hasCalib() ? 'Mostre a mão para a câmera' : 'Dica: calibre em "Recalibrar gestos"');
    else toast('📷 Não deu para abrir a câmera', 'Confira a permissão do navegador');
  }
  handCamLabel();
};
// treino de gestos (ui/trainer.js): abre a câmera se ainda não abriu
for (const id of ['bestbtn', 'bestbtn2']) $(id).onclick = openBestiary;
for (const id of ['forgebtn', 'forgebtn2']) $(id).onclick = openForge;
for (const id of ['wandbtn', 'wandbtn2']) $(id).onclick = openWandHost;
for (const id of ['bookbtn', 'bookbtn2']) $(id).onclick = openBook;
for (const id of ['mygbtn', 'mygbtn2']) $(id).onclick = async () => { S.noCamera = false; await ensureCamera(true); openMyGestures(); };
$('introbtn').onclick = () => playIntro(() => showMenu('Reino Arcano'));
$('firstbtn').onclick = () => withTutorial(() => { prepare('free'); startFirstRun(); }); // tutorial jogável (meta/firstrun.js)
$('rushbtn').onclick = () => { $('menu').hidden = true; playMission(99); };
for (const id of ['trainbtn', 'trainbtn2']) $(id).onclick = async () => { S.noCamera = false; await ensureCamera(true); openTrainer(); }; // o treino precisa da câmera mesmo com "sem câmera"
let startedAt = 0;
function prepare(mode) {
  loadPhysics(); // baixa o motor de física em segundo plano na primeira partida
  if (mode !== 'free') toggleAR(false);
  resetDaily(); S.daily = false; S.duel = false; stopReplay(); dismount(); S.ink = 0; leaveDungeon(); clearBuilds(); stopEvent(); S.eventScore = 1;
  clearEnemies(); resetSpells(); resetMods(); resetMatch(stats2.best); styleBreak(); resetRegions(); resetDirector(); resetAlts(); setTimeout(announceAlts, 3500); S.survival = null; abortMission(); resetFamiliar(); clearFires(); clearIce(); clearBuff(); stat('games', 1);
  Object.assign(stats, { hp: 100, maxHp: 100, mp: 100, hurtT: 0 });
  applyTalents(); applyEvolutions(); applyGear(); // talentos e evoluções valem em toda partida
  startMusic(); if (settings.voice && !voice.on) setVoice(true);
  track('session_start', mode);
  Object.assign(S, { mode, playing: true, paused: false, score: 0, kills: 0, combo: 0 });
  battle.on = false; startedAt = performance.now(); S.t0 = startedAt;
  hideMenu(mode); enterLandscape(); nemesisMatchEnd(); highlightsStop(); // celular sem câmera: horizontal (ui/orient.js) setTimeout(highlightsStart, 1500); // melhores momentos (ui/highlights.js)
}
// na primeira vez, o tutorial roda antes de começar
async function withTutorial(go) {
  audioInit(); await ensureCamera();
  if (!hasCalib() && !S.noCamera) { runTutorial(go); return; }
  go();
}
function runTutorial(after) {
  prepare('free'); $('hudwrap').classList.add('hide');
  startTutorial(aborted => { banner(aborted ? 'Tutorial interrompido' : 'Calibração salva! ✨', 2.5); if (after) after(); else hideMenu('free'); });
}
async function start(mode) {
  await withTutorial(() => { prepare(mode); if (mode === 'battle') { startReplay(); startBattle(); startSession(); } else { banner('Modo livre'); if (mode === 'free' && !meta.firstRunDone && !navigator.webdriver) startFirstRun(); } }); // 1ª vez no Livre: primeira aventura
}
async function playDaily() {
  await withTutorial(() => {
    prepare('battle'); S.daily = true; applyDaily();
    banner('📅 Desafio diário: sobreviva a 5 ondas', 3.5);
    startBattle(5, () => {
      S.playing = false; clearEnemies();
      const first = saveDaily(S.score, true), crystals = earn(S.score, first ? 10 : 0);
      showEnd({ title: 'Desafio do dia vencido! 📅', text: `${S.score} pontos${first ? ' · prêmio do dia: +10 💎' : ''}`, score: S.score, wave: 5, mode: 'daily', duration: secs(), crystals, canSave: false });
    });
  });
}
// Sobrevivência noturna: começa no fim da tarde; quanto mais escura a noite, mais fortes os
// inimigos (até +60% de vida e dano). Vence quem chegar vivo ao amanhecer (~5 min).
async function playSurvival() {
  await withTutorial(() => {
    prepare('battle'); S.survival = { night: false }; S.dayCycle = true; day.t = .69;
    startReplay(); startBattle(); startSession();
    banner('🌙 Sobreviva até o amanhecer!', 3.5);
  });
}
export function survivalTick() {
  const sv = S.survival; if (!sv || !S.playing) return;
  if (day.night > .6) sv.night = true;
  if (sv.night && day.t > .26 && day.t < .5) { // amanheceu
    S.survival = null; S.playing = false; battle.on = false; clearEnemies(); stopReplay();
    const crystals = earn(S.score, 25); stat('dawns', 1);
    showEnd({ title: '🌅 Você sobreviveu à noite!', text: `${S.score} pontos · bônus da aurora: +25 💎`, score: S.score, wave: battle.wave, mode: 'survival', duration: secs(), crystals, canSave: true });
  }
}
async function playMission(id) {
  await withTutorial(() => { prepare('story'); startMission(id); });
}
// cooperativo: livre, batalha em dupla (o servidor gera as ondas) ou duelo (sem inimigos)
setCoopStarter(async mode => {
  if (mode === 'duel') { await withTutorial(() => { prepare('free'); S.duel = true; duelPlace(); banner(`⚔️ Duelo contra ${coop.name}! Use suas magias`, 3); }); return; }
  if (mode === 'battle') { await withTutorial(() => { prepare('battle'); if (coop.host) startBattle(); else { battle.on = true; banner(`👥 Batalha em dupla com ${coop.name}`, 3); } }); return; }
  start('free');
});
function quit() { leaveLandscape(); nemesisMatchEnd(); highlightsStop(); S.playing = false; battle.on = false; abortMission(); clearEnemies(); showMenu('Reino Arcano'); }
const secs = () => Math.round((performance.now() - startedAt) / 1000);
onGameOver(() => {
  nemesisOnDeath(); // quem te derrotou vira (ou fica mais forte como) nêmesis (meta/nemesis.js)
  battle.on = false;
  const story = S.mode === 'story', m = mission.cur; abortMission();
  stopReplay(); autoSave();
  if (S.daily) saveDaily(S.score, false);
  track('game_over', S.mode, battle.wave);
  track('death_pos', `${Math.round(player.x / 20)}_${Math.round(player.z / 20)}`, battle.wave); // mapa de calor (célula de 20 m)
  statMax('best', S.score);
  const crystals = earn(S.score);
  showEnd({ title: 'Você caiu!', text: story ? `Missão "${m?.name}" falhou · ${S.score} pontos` : `Onda ${battle.wave} · ${battle.kills} inimigos · ${S.score} pontos`,
    score: S.score, wave: battle.wave, mode: S.mode, duration: secs(), crystals, canSave: S.mode === 'battle' && !S.daily });
});
onMissionEnd((m, win) => {
  S.playing = false; clearEnemies();
  if (win && m.id <= 15) storyDone(m.id); // o Desafio dos chefes (id 99) não conta como capítulo
  if (win && m.id === 99) rushDone();
  const crystals = earn(S.score, win ? Math.round(m.reward * ngReward() * chRew()) : 0);
  // história contínua: vitória leva direto ao próximo capítulo (botão + contagem); derrota oferece tentar de novo
  const nextId = win && m.id < 15 ? m.id + 1 : !win && m.id <= 15 ? m.id : null;
  showEnd({ title: win ? `Missão cumprida! ${m.icon}` : 'Missão falhou', text: `${m.name} · ${S.score} pontos`, score: S.score, wave: 0, mode: 'story', duration: secs(), crystals, canSave: false,
    next: nextId ? { label: win ? `▶ Próximo capítulo: ${MISSIONS[nextId - 1].icon} ${MISSIONS[nextId - 1].name}` : '🔁 Tentar de novo', auto: win, go: () => playMission(nextId) } : null });
});

// ---------- desempenho: a resolução desce e volta a subir conforme o aparelho aguenta ----------
let frames = 0, fpsClock = 0, good = 0, bad = 0;
export const perf = { fps: 60, tier: 0 };
// Mede com o relógio de verdade (performance.now), não com o dt do jogo: o dt é limitado a 0,05 s
// para a física não "pular", e somar esse valor fazia um aparelho a 10 FPS parecer ter 20 — e a
// medição demorava dezenas de segundos para sair. Agora: 1 medição por segundo, com o tempo real.
let fpsT0 = performance.now();
function adapt() {
  if (window.__noAdapt) return; // só nos testes automáticos (máquina de teste roda a ~1 FPS)
  frames++; const t = performance.now(); fpsClock = (t - fpsT0) / 1000;
  if (fpsClock < 1) return;
  perf.fps = S.fps = frames / fpsClock; frames = 0; fpsT0 = t;
  const r = getRatio(), max = Math.min(devicePixelRatio, Q.ratio);
  // Escada de ajuste: primeiro a resolução (mais barato de perceber), depois os efeitos.
  // Para subir de volta exige 5 medições boas seguidas — senão ficaria piscando entre níveis.
  if (perf.fps < 28 && ++bad >= 2) { // 2 segundos ruins seguidos (1 só pode ser um engasgo isolado)
    good = 0; bad = 0;
    if (r > .55) setRatio(Math.max(.55, r - .15));
    else if (perf.tier < 3) setTier(perf.tier + 1);
  } else if (perf.fps >= 28) bad = 0;
  if (perf.fps <= 52) good = 0;
  else if (++good >= 5) {
    good = 0;
    if (perf.tier > 0) setTier(perf.tier - 1); else if (r < max) setRatio(Math.min(max, r + .1));
  }
}
// nível 0: tudo ligado · 1: menos partículas e vegetação sem sombra · 2: sem sombras · 3: sem brilho (bloom)
let vegShadow = null; // árvores/pedras/arbustos instanciados que fazem sombra (a maior parte do custo do passe de sombra)
function setTier(t) {
  perf.tier = t;
  if (!vegShadow) { vegShadow = []; scene.traverse(o => { if (o.isInstancedMesh && o.castShadow) vegShadow.push(o); }); }
  for (const o of vegShadow) o.castShadow = t < 1; // casas, personagens e chefes continuam com sombra até o nível 2
  fxq.keep = [1, .6, .45, .35][t]; fxq.maxPx = [300, 190, 150, 120][t];
  sun.castShadow = Q.shadow > 0 && t < 2;
  gpuGrass.rings.forEach((r, i) => { r.want = (i === 0 ? t < 3 : t < 2) ? 1 : 0; }); // grama: o anel de longe sai primeiro, encolhendo devagar (grassgpu.js)
  if (bloom) bloom.enabled = t < 3;
  if (t > 0 && S.playing) toast(`⚙️ Gráfico ajustado (nível ${t})`, 'para manter a fluidez');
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

// Pré-compila os shaders de todos os inimigos enquanto você está no menu.
// Por quê: a placa de vídeo só sabe desenhar um material depois de "compilar" o programa dele
// (o shader). Sem isso, a compilação acontece na primeira vez que o inimigo aparece, e o jogo
// trava por um instante. Aqui criamos um de cada, longe da vista, e pedimos a compilação.
// compileAsync usa a extensão de compilação paralela quando existe: o menu não congela.
// Os materiais NÃO são descartados de propósito: descartar soltaria o programa compilado.
function warmEnemies() {
  const g = new THREE.Group(); g.position.set(player.x, -500, player.z);
  for (const t of enemyTypes()) { try { g.add(model(t).g); } catch (err) { console.warn('aquecer', t, err); } }
  scene.add(g);
  const done = () => scene.remove(g);
  const t0 = performance.now();
  (renderer.compileAsync ? renderer.compileAsync(g, camera, scene) : Promise.resolve(renderer.compile(g, camera, scene))).then(() => { done(); console.log('shaders dos inimigos prontos em', Math.round(performance.now() - t0), 'ms'); }, done);
}

// ---------- laço principal ----------
let last = performance.now();
let loopFailed = false, handErr = false;
// ===== cada sistema isolado =====
// Antes: o quadro inteiro estava num único try. Um erro em QUALQUER sistema pulava o resto do
// quadro — inclusive o desenho da tela. Erro repetido = imagem congelada (o "parou do nada").
// Agora cada sistema roda protegido: se o clima quebrar, só o clima para; o jogo segue.
// Um sistema que erra 5 vezes seguidas descansa 10 s e tenta de novo (às vezes era um estado
// passageiro, como um inimigo que sumiu no meio da conta). Tudo fica anotado no diagnóstico.
export const sysErr = {};
export const sysTime = {}; // custo médio de cada sistema em ms (diagnóstico de desempenho)
function sys(name, fn) {
  const st = sysErr[name];
  if (st && st.off > performance.now()) return;
  const t0 = performance.now();
  try { fn(); sysTime[name] = (sysTime[name] || 0) * .9 + (performance.now() - t0) * .1; if (st && st.n > 0) st.n -= .02; }
  catch (err) {
    const s = sysErr[name] ??= { n: 0, off: 0, total: 0, last: '' };
    s.n++; s.total++; s.last = String(err?.message || err).slice(0, 160);
    if (s.total === 1) { console.warn(`[sistema ${name}]`, err); track('error', name.slice(0, 24)); toast(`⚠️ Falha em "${name}"`, 'O jogo continua; mande o diagnóstico se repetir'); }
    if (s.n >= 5) { s.n = 0; s.off = performance.now() + 10000; }
  }
}
function loop(now) {
  if (window.__simOnly) { requestAnimationFrame(loop); return; } // robô de testes controlando o tempo
  try { frame(now); } catch (err) { if (!loopFailed) showError('quadro', err); loopFailed = true; }
  requestAnimationFrame(loop);
}
let lastDt = 0;
// avança a lógica do jogo um passo (separado do desenho: o robô de testes usa isso sem desenhar)
export function stepWorld(dt, real, now) {
  sys('mão', () => updateHandInput(now));
  sys('jogador', () => updatePlayer(dt));
  if (S.playing && !S.paused) {
    // durante o tutorial o mundo congela: recalibrar no meio de uma partida não estraga a partida
    if (S.tutorial) sys('tutorial', () => updateTutorial(dt));
    else {
      sys('combate', () => updateWeakPoints(dt, now)); sys('vila viva', () => updateVillage2(dt, now)); sys('clima visível', () => updateWeatherVis(dt, now)); sys('pet', () => updatePet(dt, now)); sys('cristais', () => updateShards(dt)); sys('magias', () => updateSpells(dt, now)); sys('inimigos', () => updateEnemies(dt, now));
      sys('batalha', () => updateBattle(dt, now)); sys('missão', () => updateMission(dt)); sys('familiar', () => updateFamiliar(dt, now)); sys('golem', () => updateGolem(dt)); sys('poder', () => updatePower(dt)); sys('nêmesis', () => updateNemesis(dt)); sys('livre', () => updateFreeplay(dt)); sys('acampamentos', () => updateCamps(dt, now)); sys('lobo', () => updateWolf(dt)); sys('aldric', () => updateAldric(dt)); sys('ações', () => updateQuickbar(real)); sys('livro', () => updateBook(real)); sys('gelo', () => updateIce(dt));
  sys('sombra', () => { // câmera parada e sem inimigos andando perto = sombra pode atualizar menos
    const c = camera.position, moved = c.distanceToSquared(shadowCalm.last) > .0004 || Math.abs(camera.rotation.y - shadowCalm.lastY) > .002;
    shadowCalm.last.copy(c); shadowCalm.lastY = camera.rotation.y;
    shadowCalm.on = !moved && !enemies.some(e => e.alive && distXZ(e.pos, player) < 70) && !pieces.some(p => !p.fixed);
  });
      sys('ritmo', () => updateDirector(dt)); sys('objetivos', () => updateObjectives(dt, now)); sys('variantes', () => updateAlts(dt, now));
    }
  }
  sys('terreno', () => { updateTerrain(); updateTrees(); updateGrass(); updateGrassGPU(dt); updateGrassWave(dt); });
  sys('vida', () => updateLife(dt, now)); sys('santuários', () => updateAncient(dt, now)); sys('aldeões', () => updateExtras(dt, now)); sys('efeitos', () => updateSpellFx(dt, now));
  sys('chefes', () => updateBossFx(dt)); sys('montaria', () => updateMount(dt, now)); sys('masmorra', () => updateDungeon(dt, now)); sys('eventos', () => updateEvents(dt));
  if (S.playing && !S.paused) sys('construções', () => updateBuilds(dt, now));
  sys('música', () => { // quanto mais inimigos perto, mais intensa
    let n = 0; if (S.playing) for (const e of enemies) if (e.alive && distXZ(e.pos, player) < 70) n++;
    updateMusic(real, !S.playing || S.tutorial ? 0 : battle.boss ? 1 : Math.min(1, n / 3));
  });
  sys('ambiente', () => updateAmbient(dt, now)); sys('física', () => updatePhysics(dt)); sys('destruição', () => updateDestruction(dt)); sys('partículas', () => updateFx(dt));
  sys('regiões', () => { updateRegions(dt, now); survivalTick(); }); sys('céu', () => { updateDayNight(dt); updateBloodMoon(dt); updateWeatherFx(dt); updateSky(dt, now); updateWeather(dt); updateWater(dt); });
  // estes rodam mesmo com o jogo pausado (o diálogo do Aldric pausa o jogo e precisa continuar escrevendo)
  if (S.playing && !S.paused) sys('elementos', () => updateElements(dt));
  sys('impacto', () => updateImpact(dt, real)); sys('tempo', () => updateTimeStop(real));
  sys('primeira aventura', () => updateFirstRun(real)); // fora do bloco da partida: percebe quando você sai e esconde o painel
  sys('mestre', () => updateNpc(real, now)); sys('diagnóstico', () => updateDiag(real)); voice.heardT -= real;
  sys('toque', () => updateTouch()); sys('gravação', () => updateClip(real)); sys('controle', () => updateGamepad(real));
  sys('acessibilidade', () => updateAccess(real)); sys('cooperativo', () => { updateCoop(real); updateCoopNet(real); }); sys('ar', () => updateAR(real));
}
function frame(now) {
  const real = Math.min((now - last) / 1000, .05); last = now;
  if (gl.lost) return; // placa de vídeo reiniciando: espera o contexto voltar
  // "hit stop": um instante em câmera lenta nos golpes fortes
  S.hitStop = Math.max(0, S.hitStop - real);
  S.slowmo = Math.max(0, (S.slowmo || 0) - real);
  // câmera lenta: 20% da velocidade e, nos últimos 0,3 s, volta suave ao normal
  const slow = S.slowmo > .3 ? .2 : S.slowmo > 0 ? .2 + .8 * (1 - S.slowmo / .3) : 1;
  const dt = S.paused ? 0 : real * (S.hitStop > 0 ? .25 : 1) * slow; lastDt = dt;
  stepWorld(dt, real, now);
  sys('luz', () => { dungeonLight(); arAfterLight(); updatePostFx(); grade.uniforms.time.value = now % 1000; });
  sys('mão 3D', () => updateHand(real, now));
  sys('lotes', () => rebuildBatches());
  sys('abertura', () => { updateIntro(real); updateCine(real); }); // depois do jogador: abertura e finalização comandam a câmera
  sys('desenho', () => render());
  sys('foto', () => { if (photo.want) takePhotoNow(renderer.domElement); if (clip.want) { clip.want = false; recordClip(renderer.domElement); } });
  sys('interface', () => updateHud(real, now));
  sys('treino', () => updateTrainer(real));
  adapt();
  sys('memória', () => watchMemory(now));
}

// ===== perda do contexto 3D =====
// Quando o celular troca de app, a tela desliga ou o driver da placa reinicia, o navegador pode
// "tirar" o WebGL do jogo. O three.js sabe recriar texturas e shaders quando o contexto volta;
// o que faltava era: não desenhar nesse meio-tempo, pausar a partida e avisar.
const gl = { lost: false };
renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault(); gl.lost = true; // preventDefault = "eu quero o contexto de volta"
  if (S.playing && !S.paused) togglePause();
  banner('🖥️ A placa de vídeo reiniciou — restaurando os gráficos...', 4);
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  gl.lost = false; rebuildBatches(); warmUp();
  banner('✅ Gráficos restaurados. Toque em Continuar.', 3);
});

// ===== vigia de memória =====
// A cada 20 s olha quantas geometrias/texturas estão na placa de vídeo. Se só sobem ao longo
// da partida, algo está sendo criado e nunca liberado (vazamento) — fica no diagnóstico.
export const memWatch = { samples: [], t: 0 };
function watchMemory(now) {
  if (now - memWatch.t < 20000) return; memWatch.t = now;
  const m = renderer.info.memory; memWatch.samples.push({ t: Math.round(now / 1000), geo: m.geometries, tex: m.textures, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null });
  if (memWatch.samples.length > 90) memWatch.samples.shift();
}

// ---------- inicialização ----------
async function boot() {
  initI18n(); $('ver').textContent = VERSION;
  initMenus({ start, quit, survival: playSurvival, dungeon: async () => { await start('free'); enterDungeon(); }, daily: playDaily, mission: playMission, tutorial: async inMatch => {
    audioInit(); await ensureCamera();
    if (inMatch && S.playing) { startTutorial(aborted => banner(aborted ? 'Tutorial interrompido' : 'Calibração salva! A partida continua ✨', 2.5)); return; } // recalibra sem reiniciar a partida
    $('menu').hidden = true; runTutorial(null);
  } });
  setProgress(.02, 'Gerando o reino...');
  resize();
  const t0 = performance.now();
  await generateTerrain(setProgress);
  setProgress(.8, 'Construindo vilas e castelos...');
  await new Promise(r => setTimeout(r, 20)); // deixa a tela atualizar a barra
  initQuests(); startLive(); initChunks(); buildWorld(); buildExtras(); buildRegions(); buildAncient(); buildCamps(); buildMapBase(); applyCosmetics(); initDialog(); initAccountUi(); setupPostFx(); applyAccess(); wrapCaptions(); prefetchTracking();
  rebuildBatches(); updatePlayer(0); updateTerrain(); updateTrees(); updateGrass(true); updateDayNight(0);
  warmUp(); setTimeout(warmEnemies, 1200); // depois que o menu aparece
  console.log('mundo gerado em', Math.round(performance.now() - t0), 'ms');
  setProgress(1, ''); $('loading').classList.add('done');
  if (!meta.introSeen && !window.__fakeLandmarks && !navigator.webdriver) playIntro(() => showMenu('Reino Arcano')); // primeira visita: abertura (testes automáticos pulam)
  for (const id of ['battle', 'free', 'story', 'survival']) $(id).disabled = false;
  // gancho para depuração e testes automáticos
  window.__reino = { startFirstRun, firstRun, pet, herbList, weatherVis, dungeon2, areaHit, shatter, rubbleStats, toScreen, lastAim, region, counter, perfectDodge, combatMul, noteElement, lastSlash, wizHouse, openHouse, openPotions, brew, drink, villagers, requestMarks, warmEnemies, ar, scene, castRune, clearEnemies, sunDir, coop, onData, toggleAR, settings, enterDungeon, dungeon, ev, placeBuild, toggleMount, mount, react, rune, toggleDiag, castClap, castTidal, toast, chests, shrines, buff, igniteArea, day, stats2, fam, meta, killEnemy, castRoots, roots, setWeather, weather, startMission, mission, S, player, stats, battle, perf, renderer, enemies, spawnEnemy, aimPoint, castMeteor, castWave, castQuake, castTornado, castBlink, slash, strike, dash, gameOver, forced, things, stepWorld, sysErr, memWatch, render, damageEnemy, withKind, freezeEnemy, explode, altCounts, impactCounts, impact, inkFrame, bigHit, audioInit, sound, physCounts, loadPhysics, addBox, heightAt, camera, sysTime, gpuGrass, startEvent, stopEvent, abortMission, makeElite, dropOrb, timeStop, ANCIENT, golem, shadowCalm, buyOrWear, CUTCOL, blood, openTrainer, closeTrainer, playIntro, introSeek, skyLife, awaken, tryAwaken, perfectCut, cheerPeople, masteryLvl, featureOf, thresholdOf, noteHitter, nemesisOnDeath, spawnNemesisNow, castForged, wandMsg, enterLandscape, freeDebug, showEnd, CAMPS, toggleWolf, wolf, toggleBigMap, aldricSay, actions: { start, quit, survival: playSurvival, mission: playMission } };
  requestAnimationFrame(loop);
}
// ?wand=CÓDIGO: este aparelho é a varinha (tela leve, sem gerar o mundo)
if (wandCode()) startWandPhone(wandCode()); else boot().catch(err => showError('inicialização', err));

// PWA: só registra em https (o GitHub Pages é https; no arquivo local não existe service worker)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW:', err)));
}
