// Interface: menus, grimório, cartas de melhoria, barra de magias, minimapa e desenhos sobre a tela.
// @imports-begin
import { tracking } from '../hand/tracking.js';
import { D, cycleDifficulty } from '../config.js';
import { RUNES, SPELL, castRoots, cd, dash, queued, rune, style } from '../magic/spells.js';
import { BUFFS, buff } from '../world/extras.js';
import { requestPhoto } from './photo.js';
import { renderAchievements } from '../meta/achievements.js';
import { saveSettings, settings } from '../core/settings.js';
import { dailyMods, dailyRecord } from '../meta/daily.js';
import { VOICE_HELP, setVoice, voice } from '../magic/voice.js';
import { copyDiag, toggleDiag } from './diag.js';
import { mountUnlocked, toggleMount } from '../world/mount.js';
import { BOSS_NAMES } from '../enemies/bosses.js';
import { weather } from '../core/weather.js';
import { BUILDS, buildUi, placeBuild } from '../world/towers.js';
import { cosItem, renderCosmetics } from '../meta/cosmetics.js';
import { worldPortalAt } from '../world/dungeon.js';
import { clip } from './clip.js';
import { toggleAR } from '../world/ar.js';
import { toggleLang, tr } from './i18n.js';
import { chooseCoopMode, coop, diagnose, drawCoopName, hostRoom, joinRoom } from '../net/coop.js';
import { lvl, renderEvolutions } from '../meta/progress.js';
import { COLOR_MODES, applyAccess } from './access.js';
import { match, topSpell } from '../meta/matchstats.js';
import { isLocked } from '../meta/grimoire.js';
import { renderGear } from '../meta/gear.js';
import { renderQuests } from '../meta/quests.js';
import { deleteProfile, hasCalib, profileList, profileName, switchProfile } from '../magic/calib.js';
import { wakeApi } from '../net/rtc.js';
import { ALTS, altHow, altOf } from '../magic/alts.js';
import { mods } from '../state.js';
import { CUT, CUTCOL, impact } from '../fx/impact.js';
import { composer } from '../core/engine.js';
import { ancientMarks } from '../world/ancient.js';
import { startNgPlus } from '../meta/ngplus.js';
import { wfx } from '../core/weatherfx.js';
import { highlightCount, highlightsStop, shareHighlights } from './highlights.js';
import { awaken, masteryLvl } from '../magic/power.js';
import { leaveLandscape } from './orient.js';
import { freeplayText, packMarker } from '../world/freeplay.js';
import { toggleBigMap } from './bigmap.js';
import { campMarks } from '../world/camps.js';
import { pickDifficulty } from '../meta/chapterdiff.js';
import { requestMarks, wizHouse } from '../world/village2.js';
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
import { TALENTS, meta, buy, nextCost, level as tLevel } from '../meta/talents.js';
import { MISSIONS, mission } from '../meta/missions.js';
import { topScores, submitScore, savedName } from '../meta/leaderboard.js';
import { COMBOS } from '../magic/spells.js';
import { vibrationOn, setVibration } from './feedback.js';

const fx = $('fx'), g2d = fx.getContext('2d');
const NAMES = { pinch: '🤏 Pinça', fist: '✊ Meteoro', open: '✋ Pronto (empurre, bata ou varra)', bolt: '✌️ Tempestade', point: '☝️ Andando', thumb: '👍 Escudo', horns: '🤘 Nevasca', three: '✨ Teleporte', shaka: '🤙 Raízes', none: '✨' };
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
  $('survival').onclick = () => actions.survival();
  $('gearbtn').onclick = () => { renderGear(); $('gearov').hidden = false; };
  $('questbtn').onclick = () => { renderQuests(); $('questov').hidden = false; };
  $('book').onclick = () => $('grimoire').hidden = false;
  $('story').onclick = () => { renderStory(actions); $('storyov').hidden = false; };
  $('talents').onclick = () => { renderTalents(); $('talentsov').hidden = false; };
  $('board').onclick = () => { renderBoard('boardlist'); $('boardov').hidden = false; };
  $('tutbtn').onclick = () => actions.tutorial();
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { b.closest('.overlay').hidden = true; });
  const vb = () => $('vibbtn').textContent = vibrationOn() ? '📳 Vibração: sim' : '📴 Vibração: não';
  vb(); $('vibbtn').onclick = () => { setVibration(!vibrationOn()); vb(); };
  const cb = () => $('cambtn').textContent = S.camPref ? '📷 Câmera visível' : '📷 Câmera escondida';
  cb(); $('cambtn').onclick = () => { S.camPref = !S.camPref; cb(); };
  $('recal').onclick = () => { togglePause(); actions.tutorial(true); };
  const showDif = () => { const d = D(); $('difbtn').textContent = `${d.icon} ${d.name}`; };
  showDif(); $('difbtn').onclick = () => { cycleDifficulty(); showDif(); };
  $('endclips').onclick = shareHighlights;
  $('map').onclick = () => toggleBigMap(); // tocar no minimapa abre o mapa grande
  $('map').style.pointerEvents = 'auto'; $('map').style.cursor = 'pointer';
  $('setadv').onchange = e => { settings.visual = e.target.checked ? 'aventura' : ''; saveSettings(); };
  $('endmenu').onclick = () => { leaveLandscape(); $('endov').hidden = true; showMenu('Reino Arcano'); };
  updateCrystals();
  $('closebook').onclick = () => $('grimoire').hidden = true;
  $('pausebtn').onclick = togglePause;
  $('photobtn').onclick = e => { e.stopPropagation(); requestPhoto(); };
  $('mountbtn').onclick = e => { e.stopPropagation(); toggleMount(); };
  $('dashbtn').onclick = e => { e.stopPropagation(); dash(); };
  $('clipbtn').onclick = e => { e.stopPropagation(); if (!clip.rec) clip.want = true; };
  $('arbtn').onclick = () => { togglePause(); if (S.mode === 'free') toggleAR(); else banner('A realidade aumentada funciona no modo livre', 2); };
  $('settouch').onchange = e => { settings.touch = e.target.checked; saveSettings(); };
  $('settele').onchange = e => { settings.telemetry = e.target.checked; saveSettings(); };
  $('buildbtn').onclick = e => { e.stopPropagation(); buildUi.open = !buildUi.open; $('buildbar').hidden = !buildUi.open; };
  $('buildbar').innerHTML = Object.entries(BUILDS).map(([k, b]) => `<button data-b="${k}">${b.icon}<small>${b.name} · ${b.cost}</small></button>`).join('');
  for (const b of $('buildbar').querySelectorAll('button')) b.onclick = e => { e.stopPropagation(); placeBuild(b.dataset.b); };
  $('dungeonbtn').onclick = () => actions.dungeon();
  $('coopbtn').onclick = () => { $('coopov').hidden = false; wakeApi(); }; // já acorda o servidor enquanto a pessoa digita o código
  $('evobtn').onclick = () => { renderEvolutions(); $('evoov').hidden = false; };
  const showColor = () => { $('colorbtn').textContent = `🎨 Cores: ${{ normal: 'normal', protan: 'protanopia (vermelho)', deutan: 'deuteranopia (verde)', tritan: 'tritanopia (azul)' }[settings.color || 'normal']}`; };
  showColor(); $('colorbtn').onclick = () => { const i = COLOR_MODES.indexOf(settings.color || 'normal'); settings.color = COLOR_MODES[(i + 1) % COLOR_MODES.length]; saveSettings(); applyAccess(); showColor(); };
  for (const [id, key] of [['setcap', 'captions'], ['setcalm', 'calm'], ['setbig', 'bigText'], ['setnpcvoice', 'npcVoice'], ['setnocam', 'noCam'], ['setclips', 'autoClips']]) $(id).onchange = e => { settings[key] = e.target.checked; saveSettings(); applyAccess(); };
  $('coophost').onclick = () => hostRoom();
  $('coopdiagbtn').onclick = () => diagnose();
  $('coopdiagcopy').onclick = () => { navigator.clipboard?.writeText($('coopdiag').textContent).then(() => banner('📋 Diagnóstico copiado', 1.5)); };
  $('cooptkey').value = localStorage.getItem('reino-turnkey') || '';
  $('cooptkey').onchange = e => { try { localStorage.setItem('reino-turnkey', e.target.value.trim()); } catch { /* ignora */ } banner('🔑 Chave TURN salva (vale na próxima conexão)', 2); };
  $('coopjoin').onclick = () => joinRoom($('coopinput').value);
  $('coopplay').onclick = () => coop.on ? chooseCoopMode('free') : ($('coopov').hidden = true, actions.start('free'));
  $('coopbattle').onclick = () => chooseCoopMode('battle');
  $('coopduel').onclick = () => chooseCoopMode('duel');
  $('cosbtn').onclick = () => { renderCosmetics(); $('cosov').hidden = false; };
  $('dailybtn').onclick = () => { renderDaily(); $('dailyov').hidden = false; };
  $('dailyplay').onclick = () => { $('dailyov').hidden = true; actions.daily(); };
  $('achbtn').onclick = () => { renderAchievements(); $('achov').hidden = false; };
  $('setbtn').onclick = () => { syncSettings(); $('setov').hidden = false; };
  // perfis de calibração (cada pessoa da casa com as próprias medidas da mão)
  const profUI = () => { $('setprof').innerHTML = profileList().map(n => `<option ${n === profileName() ? 'selected' : ''}>${esc(n)}</option>`).join(''); };
  $('setprof').onchange = e => { switchProfile(e.target.value); profUI(); banner(hasCalib() ? `👤 ${profileName()}: calibração carregada` : `👤 ${profileName()}: faça o tutorial para calibrar`, 2.5); };
  $('profnew').onclick = () => { const n = prompt('Nome do novo perfil (ex.: Ana)'); if (n && switchProfile(n)) { profUI(); banner(`👤 Perfil ${profileName()} criado — faça o tutorial para calibrar`, 3); } };
  $('profdel').onclick = () => { // apaga o perfil atual e passa para outro
    const cur = profileName(), others = profileList().filter(n => n !== cur);
    if (!others.length) return banner('Crie outro perfil antes de apagar este', 2);
    if (!confirm(`Apagar o perfil ${cur}?`)) return;
    switchProfile(others[0]); deleteProfile(cur); profUI(); banner(`🗑️ Perfil ${cur} apagado · agora: ${profileName()}`, 2.5);
  };
  profUI();
  for (const [id, key] of [['setmusic', 'music'], ['setsfx', 'sfx'], ['setsens', 'sens'], ['setmouse', 'mouseSens']]) $(id).oninput = e => { settings[key] = +e.target.value; saveSettings(); setSound(SFX.on); syncSettings(); };
  for (const [id, key] of [['setleft', 'left'], ['setfps', 'fps'], ['setall', 'allSpells']]) $(id).onchange = e => { settings[key] = e.target.checked; saveSettings(); };
  $('setvoice').onchange = e => { settings.voice = e.target.checked && setVoice(true); if (!e.target.checked) setVoice(false); saveSettings(); };
  $('setvoicerow').hidden = !voice.supported;
  $('langbtn').onclick = toggleLang;
  $('setdiag').onclick = () => { $('setov').hidden = true; toggleDiag(true); };
  $('diagclose').onclick = () => toggleDiag(false);
  $('diagcopy').onclick = copyDiag;
  addEventListener('keydown', e => { if (e.code === 'F2') toggleDiag(); });
  $('resume').onclick = togglePause;
  $('quit').onclick = () => { if (S.paused) togglePause(); actions.quit(); };
  // grimório: lista de magias com o gesto de cada uma
  $('spelllist').innerHTML = Object.values(RUNES).map(r => `<div class="card rune"><b>${r.icon} Runa: ${r.name}</b><span>${r.how}</span><small>Mana ${r.cost}</small></div>`).join('') +
    `<div class="card two"><b>👏 Duas mãos: Explosão arcana</b><span>Bata palmas com as duas mãos abertas: explosão em volta de você.</span><small>Mana 45</small></div><div class="card two"><b>🌊 Duas mãos: Maremoto</b><span>Empurre as duas mãos abertas para a câmera ao mesmo tempo: uma onda gigante varre tudo à frente.</span><small>Mana 50</small></div>` +
    (voice.supported ? `<div class="card"><b>🎤 Comandos de voz</b><span>${VOICE_HELP}</span><small>Ligue em Configurações</small></div>` : '') +
    COMBOS.map(c => `<div class="card combo"><b>${c.icon} Combo: ${c.name}</b><span>${c.how}</span></div>`).join('') +
    '<div class="card combo"><b>🌫️ Combo: Névoa cegante</b><span>Lance fogo (meteoro, brasas ou fênix) na Parede de gelo: vira névoa e os inimigos dentro erram os golpes.</span></div>' +
    '<div class="card combo"><b>💫 Combo: Supernova</b><span>Lance um meteoro dentro do Buraco negro: a explosão causa o dobro de dano.</span></div>' +
    Object.keys(ALTS).map(id => { const a = ALTS[id], h = altHow(id); return `<div class="card alt"><b>${a.icon} Variante: ${a.name}</b><span>${h.gesture} — mesmo gesto de ${h.base.icon} ${h.base.name}. ${h.effect}</span><small>Ative no 📖 Grimório · teclado: ${h.key}</small></div>`; }).join('') + SPELLS.map(s => `<div class="card"><b>${s.icon} ${s.name}</b><span>${s.how}</span><small>Mana ${s.cost}${s.hold ? '/s' : ''} · teclado: ${s.key}</small></div>`).join('') +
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
      else if (s.id === 'roots') castRoots(assist(aimPoint(c)));
      else banner(s.id === 'slash' ? 'Corte: arraste com a pinça (ou botão direito)' : 'Telecinese: pinça parada sobre o alvo', 2.5);
    };
    el.onpointerup = el.onpointerleave = () => { forced[s.id] = false; };
  }
}
export function updateCrystals() { $('talents').textContent = `🌳 Talentos (💎 ${meta.crystals})`; }
// ---------- telas: história, talentos, placar, fim de partida ----------
function renderStory(actions) {
  const ng = meta.story >= 15 ? `<button class="perk mission" id="ngplus"><i>🔁</i><b>Nova Jornada+ ${meta.ng + 1}</b><span>Recomeça a história com inimigos +${50 * (meta.ng + 1)}% de vida e +${25 * (meta.ng + 1)}% de dano, mais elites e prêmios ×${1 + .5 * (meta.ng + 1)}. Talentos, itens e magias continuam seus.</span><small>Você venceu o Titã${meta.ng ? ` na Jornada+ ${meta.ng}` : ''}</small></button>` : '';
  $('storylist').innerHTML = ng + MISSIONS.map(m => {
    const locked = m.id > meta.story + 1, done = m.id <= meta.story;
    return `<button class="perk mission${locked ? ' locked' : ''}" data-id="${m.id}" ${locked ? 'disabled' : ''}><i>${done ? '✅' : locked ? '🔒' : '▶'}</i><b>${m.icon} ${m.id}. ${m.name}</b><span>${m.desc}</span><small>Prêmio: 💎 ${m.reward}</small></button>`;
  }).join('');
  [...$('storylist').children].forEach(b => { if (b.id !== 'ngplus') b.onclick = () => { const m = MISSIONS.find(x => x.id === +b.dataset.id); pickDifficulty(m, () => { $('storyov').hidden = true; actions.mission(m.id); }); }; }); // escolhe a dificuldade antes
  const ngb = $('ngplus'); if (ngb) ngb.onclick = () => { startNgPlus(); renderStory(actions); };
}
function renderTalents() {
  $('crystals').textContent = `💎 ${meta.crystals} cristais · ganhe jogando (1 a cada 120 pontos) e completando missões`;
  $('talentlist').innerHTML = TALENTS.map(t => {
    const l = tLevel(t.id), c = nextCost(t), max = l >= t.cost.length;
    return `<div class="card talent"><b>${t.icon} ${t.name} <small>${'●'.repeat(l)}${'○'.repeat(t.cost.length - l)}</small></b><span>${t.desc}</span>
      <button class="alt" data-id="${t.id}" ${max || meta.crystals < c ? 'disabled' : ''}>${max ? 'Máximo' : `Comprar · 💎 ${c}`}</button></div>`;
  }).join('');
  $('talentlist').querySelectorAll('button').forEach(b => b.onclick = () => { if (buy(b.dataset.id)) { renderTalents(); updateCrystals(); } });
}
async function renderBoard(el) {
  $(el).innerHTML = '<p class="small">Carregando...</p>';
  const { online, list } = await topScores('battle');
  $(el).innerHTML = `<p class="small">${online ? '🌐 Placar online' : '📱 Placar deste aparelho'}</p>` + (list.length
    ? `<ol class="board">${list.map(e => `<li><b>${esc(e.name)}</b><span>${+e.score || 0} pts · onda ${+e.wave || 0}</span></li>`).join('')}</ol>` : '<p class="small">Ainda sem recordes. Jogue o modo batalha!</p>');
}
export function showEnd({ title, text, score, wave, mode, duration, crystals, canSave, next }) {
  { // história contínua: botão do próximo capítulo, com contagem que começa sozinha na vitória
    let nb = $('endnext'); if (!nb) { nb = document.createElement('button'); nb.id = 'endnext'; nb.className = 'nextch'; $('endstats').after(nb); }
    clearInterval(nb.timer); nb.hidden = !next;
    if (next) {
      let n = 8; const go = () => { clearInterval(nb.timer); $('endov').hidden = true; next.go(); };
      const draw = () => { nb.textContent = next.label + (next.auto ? ` (${n}s)` : ''); };
      draw(); nb.onclick = go;
      if (next.auto) nb.timer = setInterval(() => { if ($('endov').hidden) { clearInterval(nb.timer); return; } if (--n <= 0) go(); else draw(); }, 1000);
    }
  }
  highlightsStop(); $('endclips').hidden = true;
  { // nota da partida: inimigos por minuto e maior combo (só em partidas de verdade, com 1 min ou mais)
    const min = Math.max(1, (duration || 60) / 60), kpm = match.kills / min, c = match.maxCombo || 0;
    const r = kpm >= 14 && c >= 12 ? 'S' : kpm >= 9 && c >= 7 ? 'A' : kpm >= 4 ? 'B' : 'C';
    let st = $('endrank'); if (!st) { st = document.createElement('div'); st.id = 'endrank'; $('endtitle').before(st); }
    st.className = 'rank r' + r; st.textContent = r; st.hidden = !match.kills;
    st.style.animation = 'none'; void st.offsetWidth; st.style.animation = '';
  }
  setTimeout(() => { const n = highlightCount(); $('endclips').hidden = !n; $('endclips').textContent = `🎬 Melhores momentos (${n})`; }, 500); // o último trecho fecha um instante depois
  $('endtitle').textContent = title; $('endtext').textContent = text;
  $('endcrystals').textContent = crystals ? `+ 💎 ${crystals} cristais` : '';
  { // resumo da partida
    const top = topSpell(), m = match, cell = (v, l) => `<div><b>${v}</b><small>${l}</small></div>`;
    const rec = m.prevBest && score != null ? (score > m.prevBest ? `🏆 Novo recorde! (antes: ${m.prevBest})` : `Recorde: ${m.prevBest} · faltaram ${m.prevBest - score}`) : '';
    $('endstats').innerHTML = cell(m.kills, 'inimigos') + cell(Math.round(m.dmg), 'dano causado') + cell(`x${m.maxCombo}`, 'maior combo')
      + cell(`×${+m.maxStyle.toFixed(2)}`, 'maior estilo') + cell(top ? `${(SPELL[top.id] || ALTS[top.id])?.icon || ''} ${top.n}` : '—', 'magia favorita') + cell(Math.round(m.hurt), 'dano sofrido')
      + (rec ? `<div class="rec">${rec}</div>` : '');
  }
  $('endsave').classList.toggle('hide', !canSave);
  $('endname').value = savedName();
  $('endsavebtn').disabled = false;
  $('endsavebtn').onclick = async () => {
    $('endsavebtn').disabled = true;
    const r = await submitScore({ name: $('endname').value, score, wave, mode, duration });
    $('endsavebtn').textContent = r.online ? `Salvo online! (posição ${r.rank ?? '?'})` : 'Salvo neste aparelho';
    renderBoard('endboard');
  };
  $('endsavebtn').textContent = 'Salvar no placar';
  $('endboard').innerHTML = '';
  if (canSave) renderBoard('endboard');
  $('endov').hidden = false; $('hudwrap').classList.add('hide');
  updateCrystals();
}
export function showMenu(title, result) {
  $('title').textContent = title; $('result').textContent = result || '';
  $('menu').hidden = false; $('hudwrap').classList.add('hide');
}
export function hideMenu(mode) {
  $('menu').hidden = true; $('hudwrap').classList.remove('hide');
  $('bars').classList.remove('hide'); // vida e mana aparecem em todos os modos
}
export const pauseHooks = [];
export function togglePause() {
  if (!S.playing) return;
  S.paused = !S.paused; $('pause').hidden = !S.paused;
  if (S.paused) pauseHooks.forEach(f => f()); // ex.: rótulo do botão da câmera (main.js)
  if (!S.paused && !MOBILE) { try { $('world').requestPointerLock()?.catch?.(() => { /* sem clique de verdade: trava no próximo clique */ }); } catch { /* sem suporte */ } } // o clique em Continuar já trava o mouse de novo
}
let quitAction = null;
export const onGameOver = fn => quitAction = fn;
export function gameOver() { S.playing = false; quitAction?.(); }
export function banner(text, t = 2.5) { $('banner').textContent = text; $('banner').style.opacity = 1; bannerT = t; }
export function popNumber(p, value, color) { if (nums.length < 40) nums.push({ p: p.clone(), value: typeof value === 'string' ? tr(value) : value, color, t: 1 }); } // desenhado no canvas: o tradutor da página não enxerga, então traduz aqui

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
export const getMapBase = () => mapBase; // o mapa grande (ui/bigmap.js) usa a mesma imagem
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
  { // portal da masmorra (roxo)
    let px = (worldPortalAt.x - player.x) * k, pz = (worldPortalAt.z - player.z) * k; const l = Math.hypot(px, pz), R = W / 2 - 8;
    if (!S.dungeon && l < R * 3) { if (l > R) { px *= R / l; pz *= R / l; } g.fillStyle = '#c084fc'; g.beginPath(); g.arc(W / 2 + px, W / 2 + pz, 5, 0, 7); g.fill(); }
  }
  for (const c of campMarks()) { let ax = (c.x - player.x) * k, az = (c.z - player.z) * k; if (Math.hypot(ax, az) < W / 2 - 9) { g.fillStyle = c.won ? '#60a5fa' : '#f87171'; g.font = 'bold 13px system-ui'; g.textAlign = 'center'; g.fillText('■', W / 2 + ax, W / 2 + az + 4); } } // acampamentos por perto
  { const pm = packMarker(); if (pm) { let ax = (pm.x - player.x) * k, az = (pm.z - player.z) * k; const l = Math.hypot(ax, az), R = W / 2 - 9; if (l > R) { ax *= R / l; az *= R / l; } g.fillStyle = '#f87171'; g.font = 'bold 15px system-ui'; g.textAlign = 'center'; g.fillText('⚔', W / 2 + ax, W / 2 + az + 5); } } // bando errante
  for (const r of requestMarks()) { const ax = (r.x - player.x) * k, az = (r.z - player.z) * k; if (Math.hypot(ax, az) < W / 2 - 9) { g.fillStyle = r.done ? '#fbbf24' : '#fde047'; g.font = 'bold 15px system-ui'; g.textAlign = 'center'; g.fillText(r.done ? '?' : '!', W / 2 + ax, W / 2 + az + 5); } } // pedidos da vila
  if (wizHouse.g) { const ax = (wizHouse.x - player.x) * k, az = (wizHouse.z - player.z) * k; if (Math.hypot(ax, az) < W / 2 - 9) { g.font = '13px system-ui'; g.textAlign = 'center'; g.fillText('🏠', W / 2 + ax, W / 2 + az + 5); } } // Casa do Mago
  for (const a of ancientMarks()) { // Santuários Antigos (◆ dourado, preso na borda)
    let ax = (a.x - player.x) * k, az = (a.z - player.z) * k; const l = Math.hypot(ax, az), R = W / 2 - 9;
    if (l > R) { ax *= R / l; az *= R / l; }
    g.fillStyle = a.color; g.font = 'bold 16px system-ui'; g.textAlign = 'center'; g.fillText('◆', W / 2 + ax, W / 2 + az + 6);
  }
  if (mission.marker) { // alvo da missão no minimapa (preso na borda se estiver longe)
    let mx = (mission.marker.x - player.x) * k, mz = (mission.marker.z - player.z) * k; const l = Math.hypot(mx, mz), R = W / 2 - 10;
    if (l > R) { mx *= R / l; mz *= R / l; }
    g.fillStyle = '#22d3ee'; g.font = 'bold 20px system-ui'; g.textAlign = 'center'; g.fillText('★', W / 2 + mx, W / 2 + mz + 7);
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
  lines.push(`Pontos ${S.score} · ⭐${lvl.level}`);
  if (buff.id) lines.push(`${BUFFS[buff.id].icon} ${BUFFS[buff.id].name} ${Math.ceil(buff.t)}s`);
  const h = Math.floor(day.t * 24), m = Math.floor((day.t * 24 - h) * 60);
  lines.push(`${day.night > .5 ? '🌙' : '☀️'} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  $('mountbtn').hidden = !(S.playing && mountUnlocked());
  const canBuild = S.playing && S.mode === 'battle'; $('buildbtn').hidden = !canBuild; if (!canBuild && !$('buildbar').hidden) { $('buildbar').hidden = true; buildUi.open = false; }
  $('map').style.visibility = S.dungeon ? 'hidden' : '';
  if (weather.k.rain > .45) lines.push('🌧️ Chuva: raio +50%, fogo −40%, inimigos molhados'); else if (weather.k.fog > .5) lines.push('🌫️ Neblina: arqueiros erram mais');
  if (settings.fps) lines.push(`${Math.round(S.fps || 0)} FPS`);
  { const ft = freeplayText(); if (ft) lines.push(ft); } // contrato do modo Livre
  if (S.playing && (awaken.meter > 0 || awaken.t > 0)) lines.push(awaken.t > 0 ? `✨ DESPERTAR ${Math.ceil(awaken.t)}s` : awaken.meter >= 100 ? (matchMedia('(pointer: coarse)').matches ? '⚡ Despertar: toque 🌟' : '⚡ DESPERTAR PRONTO (X)') : `⚡ Despertar ${Math.floor(awaken.meter)}%`);
  if (wfx.cur && S.playing) lines.push(wfx.cur.txt.split(':')[0]); // ícone e nome do clima que está mudando as magias
  if (voice.on) lines.push(voice.heardT > 0 ? `🎤 ${voice.heard}` : '🎤 ouvindo');
  lines.push(tracking.status || (S.hand ? NAMES[S.hand.gesture] || '' : S.landmarker ? 'Mostre sua mão' : ''));
  if (S.hand && S.hand2) { // indicador de duas mãos: tira a dúvida se o rastreador pegou a segunda mão
    const a = S.hand.gesture, b = S.hand2.gesture;
    lines.push(a === 'pinch' && b === 'pinch' ? '✋✋ Duas pinças → 🌅 Horizonte' : a === 'fist' && b === 'fist' ? '✋✋ Dois punhos → ⌛ Tempo' : `✋✋ Segunda mão: ${NAMES[b] || '…'}`);
  }
  $('hud').textContent = lines.join('\n');
  { // a barra branca "fantasma" fica para trás e desce devagar: mostra quanto você acabou de perder
    const hp = Math.max(0, stats.hp / stats.maxHp * 100), mp = Math.max(0, Math.min(100, stats.mp));
    $('hp').style.width = $('hpg').style.width = hp + '%'; $('mp').style.width = $('mpg').style.width = mp + '%';
    $('hpt').textContent = `${Math.ceil(Math.max(0, stats.hp))} / ${stats.maxHp}`; $('mpt').textContent = `${Math.floor(mp)} / 100`;
    $('hpbar').classList.toggle('low', hp < 30); }
  $('mpbar').classList.toggle('flash', (S.noMana = Math.max(0, (S.noMana || 0) - dt)) > 0);
  $('hurt').style.opacity = Math.max(stats.hurtT * 1.2, S.mode === 'battle' && stats.hp < stats.maxHp * .3 ? .25 + Math.sin(now / 200) * .1 : 0);
  // missão: objetivo, barra do alvo protegido
  $('objective').textContent = mission.text ? `🎯 ${mission.text}` : ''; $('objective').style.top = battle.boss?.alive ? '84px' : '60px';
  $('objbar').classList.toggle('hide', !mission.bar);
  if (mission.bar) { $('objlabel').textContent = mission.bar.label; $('objfill').style.width = Math.max(0, mission.bar.frac) * 100 + '%'; }
  $('cam').classList.toggle('show', !!(S.showCam || S.camPref));
  const boss = battle.boss;
  if (boss) $('bossname').textContent = BOSS_NAMES[boss.type] || 'Chefe';
  $('bossbar').classList.toggle('hide', !boss); if (boss) $('bosshp').style.width = Math.max(0, boss.hp / boss.maxHp) * 100 + '%';
  $('combo').textContent = S.combo >= 2 && S.comboT > 0 ? `Combo x${S.combo}` : '';
  { const el = $('style'), on = style.list.length >= 2; el.classList.toggle('on', on);
    if (on) { el.firstChild.textContent = `ESTILO ×${+style.mult.toFixed(2)}`; el.firstChild.style.transform = `scale(${1 + style.pop * .35})`; el.lastChild.textContent = style.list.slice(-6).map(id => (SPELL[id] || ALTS[id])?.icon || '').join(''); } }
  S.comboT = Math.max(0, S.comboT - dt); if (S.comboT <= 0) S.combo = 0;
  const g = S.hand?.gesture, act = { pinch: S.held ? 'grab' : 'slash', fist: 'meteor', bolt: 'storm', horns: 'ice', thumb: 'shield', three: 'blink', shaka: 'roots' }[g];
  for (const s of SPELLS) {
    const el = $('sp-' + s.id); if (!el) continue;
    const alt = altOf(s.id), A = alt && ALTS[alt]; // com variante ativa, mostra a recarga e o custo DELA
    el.querySelector('b').style.height = (A ? clamp(((cd[alt] || 0) - now) / A.cd, 0, 1) : cdFrac(s.id, now)) * 100 + '%';
    const cost = A ? A.cost * mods.cost : costOf(s.id);
    { const lv = masteryLvl(s.id); el.querySelector('small').textContent = S.ar ? '' : (lv ? '★'.repeat(lv) + ' ' : '') + Math.round(cost); } // custo de mana + estrelas de maestria
    el.classList.toggle('off', !S.ar && stats.mp < cost);
    el.classList.toggle('on', !!(act === s.id || forced[s.id]));
    el.classList.toggle('locked', isLocked(s.id));
    el.classList.toggle('queued', queued.id === s.id); // na fila: sai quando a recarga acabar
    { const alt = altOf(s.id), want = alt ? ALTS[alt].icon : s.icon; if (el.dataset.ic !== want) { el.dataset.ic = want; el.firstChild.textContent = want; el.title = alt ? ALTS[alt].name : s.name; } } // variante ativa
  }
  perkByHand(dt);
  drawMap(dt);
  drawOverlay(dt);
}
function drawOverlay(dt) {
  g2d.clearRect(0, 0, fx.width, fx.height);
  if (S.ink > 0) { // tinta do Kraken: manchas escuras que escorrem
    S.ink -= 1 / 60; const k = Math.min(1, S.ink / 1.5); g2d.save(); g2d.globalAlpha = k * .85; g2d.fillStyle = '#05030a';
    for (let i = 0; i < 7; i++) { const x = ((i * 397) % 100) / 100 * fx.width, y = ((i * 211) % 100) / 100 * fx.height + (3.5 - S.ink) * 20; g2d.beginPath(); g2d.ellipse(x, y, 90 + i * 20, 70 + i * 14, i, 0, 7); g2d.fill(); }
    g2d.restore();
  }
  if (impact.frost > .02) { // geada: bordas brancas-azuladas com cristais, mais fortes nos cantos
    const w = fx.width, h = fx.height, gr = g2d.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.hypot(w, h) * .55);
    gr.addColorStop(0, 'rgba(200,235,255,0)'); gr.addColorStop(1, `rgba(220,242,255,${.55 * impact.frost})`);
    g2d.fillStyle = gr; g2d.fillRect(0, 0, w, h);
    // cristais de gelo (flocos com galhos) presos nas quatro bordas, em posições fixas
    g2d.strokeStyle = `rgba(245,252,255,${.6 * impact.frost})`; g2d.lineWidth = 1.2;
    for (let i = 0; i < 28; i++) {
      const side = i % 4, u = ((i * 97) % 100) / 100, inset = 8 + (i * 29) % 40;
      const cx = side === 0 ? inset : side === 1 ? w - inset : u * w, cy = side < 2 ? u * h : side === 2 ? inset : h - inset;
      const L = (10 + (i * 37) % 22) * impact.frost;
      for (let j = 0; j < 6; j++) {
        const a = j / 6 * Math.PI * 2 + i * .7, ex = cx + Math.cos(a) * L, ey = cy + Math.sin(a) * L;
        g2d.beginPath(); g2d.moveTo(cx, cy); g2d.lineTo(ex, ey);
        for (const sgn of [-1, 1]) { const mx = cx + Math.cos(a) * L * .55, my = cy + Math.sin(a) * L * .55, b2 = a + sgn * .7; g2d.moveTo(mx, my); g2d.lineTo(mx + Math.cos(b2) * L * .35, my + Math.sin(b2) * L * .35); }
        g2d.stroke();
      }
    }
  }
  if (impact.ink && !composer) { g2d.fillStyle = impact.inkA; g2d.globalAlpha = .82; g2d.fillRect(0, 0, fx.width, fx.height); g2d.globalAlpha = 1; }
  if (S.screenFlash > 0) { g2d.fillStyle = `rgba(255,244,230,${S.screenFlash * .45})`; g2d.fillRect(0, 0, fx.width, fx.height); }
  g2d.lineCap = g2d.lineJoin = 'round';
  const line = (pts, width, color) => { g2d.lineWidth = width; g2d.strokeStyle = color; g2d.beginPath(); pts.forEach((p, i) => i ? g2d.lineTo(p.x, p.y) : g2d.moveTo(p.x, p.y)); g2d.stroke(); };
  const trail = S.stroke;
  if (trail && trail.length > 1) {
    // traço dourado com brilho e uma estrela na ponta do dedo (como uma lâmina de luz sendo desenhada)
    line(trail, 26, CUTCOL.css[0]); line(trail, 10, CUTCOL.css[1]); line(trail, 4, CUTCOL.css[2]); // cor do corte (Visual do mago) line(trail, 1.6, '#fff');
    g2d.setLineDash([6, 8]); line([trail[0], trail[trail.length - 1]], 1.5, '#fde68a99'); g2d.setLineDash([]);
    const tip = trail[trail.length - 1], s = 16 + Math.sin(performance.now() / 60) * 4;
    g2d.fillStyle = '#fff8e1'; g2d.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? s * .18 : s, a = i / 8 * Math.PI * 2; g2d.lineTo(tip.x + Math.cos(a) * r, tip.y + Math.sin(a) * r); }
    g2d.fill();
  }
  if (S.lastSlash) {
    const k = S.lastSlash.t / .35, { a, b } = S.lastSlash, dx = b.x - a.x, dy = b.y - a.y, ext = .6 * (1 - k);
    const p0 = { x: a.x - dx * ext, y: a.y - dy * ext }, p1 = { x: b.x + dx * ext, y: b.y + dy * ext };
    line([p0, p1], 34 * k, `rgba(251,191,36,${k * .35})`); line([p0, p1], 5 * k + 1, `rgba(255,248,225,${k})`);
    if ((S.lastSlash.t -= dt) <= 0) S.lastSlash = null;
  }
  if (S.fistTime > 0 && S.hand) { const p = S.hand.pts[9]; g2d.lineWidth = 5; g2d.strokeStyle = '#fb923c'; g2d.beginPath(); g2d.arc(p.x, p.y, 60, -Math.PI / 2, -Math.PI / 2 + Math.min(1, S.fistTime / .7) * Math.PI * 2); g2d.stroke(); }
  const move = touch.move;
  if (move) {
    g2d.fillStyle = '#ffffff22'; g2d.beginPath(); g2d.arc(move.x0, move.y0, 58, 0, 7); g2d.fill();
    g2d.fillStyle = '#ffffff55'; g2d.beginPath(); g2d.arc(move.x0 + clamp(move.x - move.x0, -58, 58), move.y0 + clamp(move.y - move.y0, -58, 58), 24, 0, 7); g2d.fill();
  }
  // barras de vida dos inimigos e setas para quem está fora da tela
  // rastro dourado da runa sendo desenhada com o indicador
  if (rune.pts.length > 1) {
    const tr = cosItem('trail'); g2d.save(); g2d.lineCap = 'round'; g2d.lineJoin = 'round'; g2d.shadowColor = tr.glow; g2d.shadowBlur = 18;
    for (const [w, c] of [[10, tr.c1], [4, tr.c2]]) { g2d.lineWidth = w; g2d.strokeStyle = c; g2d.beginPath(); rune.pts.forEach((p, i) => i ? g2d.lineTo(p.x, p.y) : g2d.moveTo(p.x, p.y)); g2d.stroke(); }
    g2d.restore();
  }
  drawCoopName(g2d, toScreen);
  // segunda mão: um brilho na palma e nas pontas dos dedos
  // estados elementais em cima dos inimigos: o jogador vê a combinação antes de usar
  //   💧 molhado (raio dá choque em cadeia) · ❄️ congelado (fogo faz vapor) · 🔥 queimando · ⚡ eletrizado · 🥶 esfriando
  g2d.save(); g2d.font = '16px system-ui'; g2d.textAlign = 'center';
  for (const e of enemies) {
    if (!e.alive || e.cloak || distXZ(e.pos, player) > (e.elite ? 90 : 55)) continue;
    if (e.elite) { const s = toScreen(e.pos.clone().setY(e.pos.y + e.height + 1.5)); if (s.front) { g2d.fillStyle = '#fde047'; g2d.font = 'bold 13px system-ui'; g2d.fillText(e.eliteName, s.x, s.y); g2d.font = '16px system-ui'; } }
    const ic = (e.wet > 0 ? '💧' : '') + (e.frozen > 0 ? '❄️' : e.chill > .3 ? '🥶' : '') + (e.burnT > 0 ? '🔥' : '') + (e.shockT > 0 ? '⚡' : '');
    if (!ic) continue;
    const s = toScreen(e.pos.clone().setY(e.pos.y + e.height + .9)); if (s.front) g2d.fillText(ic, s.x, s.y);
  }
  g2d.restore();
  // alvo da mira: colchetes em volta do inimigo mais perto do centro (é nele que a magia vai)
  { let best = null, bd = 140 * 140, bs = null; const cx = innerWidth / 2, cy = innerHeight / 2;
    for (const e of enemies) { if (!e.alive || e.cloak) continue; const s = toScreen(e.pos.clone().setY(e.pos.y + e.height * .55)); if (!s.front) continue; const d = (s.x - cx) ** 2 + (s.y - cy) ** 2; if (d < bd) { bd = d; best = e; bs = s; } }
    if (best) { const k = 18 + 6 * Math.sin(performance.now() / 150); g2d.save(); g2d.strokeStyle = '#fde68a'; g2d.lineWidth = 2.5; g2d.shadowColor = '#f59e0b'; g2d.shadowBlur = 8;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g2d.beginPath(); g2d.moveTo(bs.x + sx * k, bs.y + sy * (k - 8)); g2d.lineTo(bs.x + sx * k, bs.y + sy * k); g2d.lineTo(bs.x + sx * (k - 8), bs.y + sy * k); g2d.stroke(); }
      g2d.restore(); } }
  g2d.textAlign = 'center';
  for (const e of enemies) {
    if (!e.alive || e.cloak) continue; // assassino invisível não aparece nem na seta
    const s = toScreen(e.pos.clone().setY(e.pos.y + e.height + .4));
    if (s.front && s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight) {
      if (!e.huge && e.hp < e.maxHp) { g2d.fillStyle = '#000a'; g2d.fillRect(s.x - 20, s.y, 40, 5); g2d.fillStyle = e.frozen > 0 ? '#7dd3fc' : '#ef4444'; g2d.fillRect(s.x - 20, s.y, 40 * Math.max(0, e.hp) / e.maxHp, 5); }
    } else {
      // fora da tela: seta na borda. Mais forte quando perto; pisca quando vai atacar você
      const dist = distXZ(e.pos, player); if (dist > 90) continue;
      const a = player.yaw + Math.PI - Math.atan2(e.pos.x - player.x, e.pos.z - player.z), rx = innerWidth * .42, ry = innerHeight * .34; // elipse: não cobre a barra de magias
      const danger = dist < (e.reach || 2) + 5 || (e.role === 'ranged' && e.cdT < .7 && dist < 60) || e.breath > 0;
      g2d.save(); g2d.translate(innerWidth / 2 + Math.sin(a) * rx, innerHeight * .46 - Math.cos(a) * ry);
      g2d.globalAlpha = danger ? .65 + .35 * Math.sin(performance.now() / 70) : Math.max(.3, 1 - dist / 90);
      g2d.save(); g2d.rotate(a); const k = e.huge ? 1.8 : danger ? 1.3 : 1; g2d.scale(k, k);
      g2d.fillStyle = danger ? '#ff2a2a' : e.role === 'ranged' ? '#facc15' : '#ef4444';
      g2d.beginPath(); g2d.moveTo(0, -14); g2d.lineTo(10, 6); g2d.lineTo(-10, 6); g2d.fill(); g2d.restore();
      g2d.font = 'bold 11px system-ui'; g2d.fillStyle = '#fff'; g2d.fillText(e.huge ? `⚠ ${Math.round(dist)} m` : `${Math.round(dist)} m`, 0, 24);
      g2d.restore(); g2d.globalAlpha = 1;
    }
  }
  // aviso antecipado: inimigo perto e FORA da tela vira uma seta na borda (vermelha se está no golpe)
  for (const e of enemies) {
    if (!e.alive || e.cloak) continue;
    const d = distXZ(e.pos, player); if (d > 16) continue;
    const s = toScreen(e.pos.clone().setY(e.pos.y + 1)); if (s.front && s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight) continue;
    const ang = player.yaw + Math.PI - Math.atan2(e.pos.x - player.x, e.pos.z - player.z), atk = e.swing > 0, R2 = Math.min(innerWidth, innerHeight) * .42;
    g2d.save(); g2d.translate(innerWidth / 2, innerHeight / 2); g2d.rotate(ang); g2d.translate(0, -R2);
    g2d.globalAlpha = (1 - d / 16) * .8 + .2; g2d.fillStyle = atk ? (Math.sin(performance.now() / 60) > 0 ? '#ef4444' : '#fca5a5') : '#fb923c';
    g2d.beginPath(); g2d.moveTo(0, -14); g2d.lineTo(11, 6); g2d.lineTo(-11, 6); g2d.closePath(); g2d.fill(); g2d.restore();
  }
  g2d.globalAlpha = 1;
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
    // v25: o número "estoura" grande e assenta (pop), dano alto e avisos especiais saem maiores
    const big = typeof n.value === 'string' ? 1.25 : Math.min(1.8, 1 + (n.value || 0) / 25), pop = 1 + .7 * Math.max(0, (n.t - .82) / .18);
    g2d.font = `900 ${Math.round(18 * big * pop)}px system-ui`;
    g2d.globalAlpha = Math.max(0, Math.min(1, n.t * 1.6)); g2d.fillStyle = '#000'; g2d.fillText(n.value, s.x + 2, s.y + 2); g2d.fillStyle = n.color; g2d.fillText(n.value, s.x, s.y);
  }
  g2d.globalAlpha = 1; g2d.font = 'bold 18px system-ui';
  for (let i = nums.length - 1; i >= 0; i--) if (nums[i].t <= 0) nums.splice(i, 1);
  if (!MOBILE && !S.hand && S.playing) { g2d.fillStyle = '#ffffffaa'; g2d.fillRect(innerWidth / 2 - 1, innerHeight / 2 - 1, 3, 3); }
  void camera;
}

function syncSettings() {
  $('setmusic').value = settings.music; $('setsfx').value = settings.sfx; $('setsens').value = settings.sens; $('setmouse').value = settings.mouseSens; $('vmouse').textContent = settings.mouseSens.toFixed(2) + '×';
  $('setnocam').checked = !!settings.noCam; $('setadv').checked = settings.visual === 'aventura'; $('setclips').checked = settings.autoClips !== false;
  $('setleft').checked = settings.left; $('setall').checked = !!settings.allSpells; $('setfps').checked = settings.fps; $('setvoice').checked = !!voice.on; $('settouch').checked = !!settings.touch; $('settele').checked = settings.telemetry !== false; $('setcap').checked = !!settings.captions; $('setcalm').checked = !!settings.calm; $('setbig').checked = !!settings.bigText; $('setnpcvoice').checked = settings.npcVoice !== false;
  $('vmusic').textContent = Math.round(settings.music * 100) + '%'; $('vsfx').textContent = Math.round(settings.sfx * 100) + '%'; $('vsens').textContent = settings.sens.toFixed(2) + 'x';
}
function renderDaily() {
  const r = dailyRecord(), d = new Date();
  $('dailyinfo').innerHTML = `<p>${d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>` +
    dailyMods().map(m => `<div class="card"><b>${m.icon} ${m.name}</b><span>${m.desc}</span></div>`).join('') +
    `<p class="small">Meta: sobreviver a 5 ondas. Primeira vitória do dia: <b class="gold">+10 💎</b></p>` +
    `<p class="small">Seu recorde hoje: <b>${r.best}</b> ${r.done ? '· ✅ vencido' : ''}</p>`;
}

// nunca colocar texto de outra pessoa direto no innerHTML: '<' vira '&lt;' e não executa nada
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
