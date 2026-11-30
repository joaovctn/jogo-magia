// Tutorial guiado com calibração: pede cada gesto, mostra se reconheceu e mede a mão
// @imports-begin
import { explain } from '../magic/classify.js';
// @imports-end
// do jogador para ajustar os limites (pinça, empurrar, bater, varrer).
import { S } from '../state.js';
import { $, clamp } from '../core/util.js';
import { sound } from '../core/audio.js';
import { calib, saveCalib } from '../magic/calib.js';
import { DEFAULT_CALIB } from '../magic/classify.js';
import { vibrate } from './feedback.js';

const STEPS = [
  { g: 'open', icon: '✋', text: 'Mostre a mão aberta para a câmera' },
  { g: 'fist', icon: '✊', text: 'Feche o punho' },
  { g: 'pinch', icon: '🤏', text: 'Faça uma pinça: encoste o polegar no indicador' },
  { g: 'point', icon: '☝️', text: 'Levante só o indicador (é assim que você anda)' },
  { g: 'bolt', icon: '✌️', text: 'Dois dedos: indicador e médio' },
  { g: 'three', icon: '🖖', text: 'Três dedos: indicador, médio e anelar' },
  { g: 'horns', icon: '🤘', text: 'Chifrinho: indicador e mindinho' },
  { g: 'thumb', icon: '👍', text: 'Joinha: punho fechado com o polegar para cima' },
  { g: 'shaka', icon: '🤙', text: 'Hang loose: só o polegar e o mindinho abertos' },
  { m: 'push', icon: '💥', text: 'Mão aberta: empurre rápido em direção à câmera' },
  { m: 'down', icon: '🌋', text: 'Mão aberta: bata rápido para baixo' },
  { m: 'side', icon: '🌪️', text: 'Mão aberta: varra rápido para o lado' }
];
const T = { on: false, i: 0, hold: 0, t: 0, done: null, openGap: [], minGap: 1, peak: 0, measured: {}, idx: { fist: [], point: [] } };

export function startTutorial(onDone) {
  Object.assign(T, { on: true, i: 0, hold: 0, t: 0, done: onDone, openGap: [], minGap: 1, peak: 0, measured: {}, idx: { fist: [], point: [] } });
  S.tutorial = true; S.showCam = true;
  $('tutorial').hidden = false; $('cam').classList.add('show');
  $('tutskip').onclick = () => next(true);
  $('tutexit').onclick = () => finish(true);
  render();
}
function render() {
  const s = STEPS[T.i];
  $('tuticon').textContent = s.icon; $('tuttext').textContent = s.text;
  $('tutstep').textContent = `Passo ${T.i + 1} de ${STEPS.length}`;
  $('tutfill').style.width = '0%';
}
function next(skipped) {
  if (!skipped) { sound.pickup(); vibrate(40); }
  T.i++; T.hold = 0; T.t = 0; T.peak = 0;
  if (T.i >= STEPS.length) finish(false); else render();
}
function finish(aborted) {
  T.on = false; S.tutorial = false; S.showCam = false;
  $('tutorial').hidden = true; $('cam').classList.remove('show');
  if (!aborted) {
    // grava só o que foi medido; o resto continua no padrão
    const q = (a, k) => a.length ? [...a].sort((x, y) => x - y).at(Math.floor((a.length - 1) * k)) : null;
    const f90 = q(T.idx.fist, .9), p10 = q(T.idx.point, .1);
    if (f90 && p10 && p10 > f90) T.measured.ext = clamp((f90 + p10) / 2, 1.08, 1.3);
    saveCalib(T.measured);
    sound.perk();
  }
  T.done?.(aborted);
}
export function updateTutorial(dt) {
  if (!T.on) return;
  const s = STEPS[T.i], h = S.hand;
  T.t += dt;
  $('tutskip').hidden = T.t < 6; // depois de 6 s aparece o "pular"
  if (!h) { $('tutfeedback').textContent = 'Não estou vendo sua mão — afaste um pouco e ilumine o rosto/mão'; T.hold = Math.max(0, T.hold - dt); return; }
  const seen = { open: '✋', fist: '✊', pinch: '🤏', point: '☝️', bolt: '✌️', three: '🖖', horns: '🤘', thumb: '👍', shaka: '🤙', none: '❔' }[h.gesture] || '❔';
  $('tutfeedback').textContent = `Estou vendo: ${seen}`;
  if (h.gesture === 'open') { T.openGap.push(h.gap); if (T.openGap.length > 60) T.openGap.shift(); }
  // mede o quanto o SEU indicador estica no punho e no apontar: o limite fica no meio dos dois
  if ((s.g === 'fist' || s.g === 'point') && h.raw) T.idx[s.g].push(explain(h.raw).ext[0]);
  if (s.g) {
    let ok = h.gesture === s.g;
    if (s.g === 'pinch') { // pinça: aceita também uma pinça "quase" e calibra o limite
      const open = T.openGap.length ? T.openGap.reduce((a, b) => a + b) / T.openGap.length : .9;
      T.minGap = Math.min(T.minGap, h.gap);
      if (!ok && h.gap < open * .45) ok = true;
      if (ok) T.measured.pinchIn = clamp(Math.max(T.minGap * 1.7, DEFAULT_CALIB.pinchIn * .8), .25, .55), T.measured.pinchOut = T.measured.pinchIn + .25;
    }
    T.hold = ok ? T.hold + dt : Math.max(0, T.hold - dt * 2);
    $('tutfill').style.width = Math.min(1, T.hold / .8) * 100 + '%';
    if (T.hold > .8) next(false);
  } else if (h.gesture === 'open') {
    // movimentos: guarda o pico e libera quando passar de 55% do limite padrão
    const vx = Math.abs(h.vel.x / innerHeight), vy = h.vel.y / innerHeight;
    const v = s.m === 'push' ? h.growth : s.m === 'down' ? vy : vx;
    const base = s.m === 'push' ? DEFAULT_CALIB.push : s.m === 'down' ? DEFAULT_CALIB.down : DEFAULT_CALIB.side;
    T.peak = Math.max(T.peak, v);
    $('tutfill').style.width = Math.min(1, T.peak / (base * .55)) * 100 + '%';
    if (T.peak > base * .55) {
      T.measured[s.m] = clamp(T.peak * .6, base * .45, base * 1.2); // limite = 60% da sua força
      next(false);
    }
  }
}
export const tutorialActive = () => T.on;
export { calib };
