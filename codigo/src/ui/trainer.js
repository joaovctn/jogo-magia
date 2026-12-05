// Treino de gestos: mostra, ao vivo, o quanto o jogo tem certeza de cada gesto (0 a 100%),
// @imports-begin
import { calib, saveCalib } from '../magic/calib.js';
import { explain, scores } from '../magic/classify.js';
import { S } from '../state.js';
import { toast } from '../meta/achievements.js';
import { sound } from '../core/audio.js';
// @imports-end
// pede um gesto por vez e, no fim, calibra o limite de "dedo esticado" para a SUA mão.
// Como sai a "certeza": o classificador (magic/classify.js) decide se cada dedo está esticado
// comparando a distância ponta→pulso com a da junta do meio→pulso (razão "ext"). Se a razão passa
// do limite (calib.ext, ~1,15), o dedo conta como esticado. Aqui transformamos "quão longe do
// limite" em nota: bem acima = 100% esticado, bem abaixo = 100% dobrado, perto do limite = 50%
// (é aí que o jogo erra). A nota do gesto é a do PIOR dedo — basta um dedo em dúvida para o gesto falhar.
// Calibração: durante "mão aberta" guardamos as razões dos dedos esticados; durante "punho", as
// dos dobrados. O novo limite fica no meio dos dois grupos — o ponto com mais folga para os dois lados.

const LIST = [
  ['open', '✋', 'Mão aberta'], ['fist', '✊', 'Punho'], ['pinch', '🤏', 'Pinça'], ['point', '☝️', 'Apontar (andar)'],
  ['bolt', '✌️', 'Dois dedos'], ['three', '🤟', 'Três dedos'], ['horns', '🤘', 'Chifrinho'], ['thumb', '👍', 'Joinha'], ['shaka', '🤙', 'Hang loose']
];
const T = { on: false, i: 0, hold: 0, best: {}, openExt: [], fistExt: [], el: null };
export function openTrainer() {
  if (!S.landmarker) { toast('✋ Treino de gestos', 'Abra a câmera primeiro: comece uma partida (Livre) e abra o treino pelo menu de pausa.'); return; }
  T.on = true; T.done = null; T.acc = 1; T.i = 0; T.hold = 0; T.best = {}; T.openExt = []; T.fistExt = [];
  if (!T.el) {
    T.el = document.createElement('div'); T.el.id = 'trainer'; document.body.appendChild(T.el);
    T.el.style.cssText = 'position:fixed;inset:auto 0 0 auto;right:12px;top:12px;z-index:70;width:min(330px,92vw);padding:14px 16px;border-radius:14px;background:rgba(14,10,30,.9);border:1px solid #6d5bd0;color:#fff;font:14px/1.35 system-ui';
  }
  T.el.hidden = false;
}
export function closeTrainer() { T.on = false; if (T.el) T.el.hidden = true; }
function calibrate() {
  if (T.openExt.length < 20 || T.fistExt.length < 20) return null;
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
  const lowUp = q(T.openExt, .15), highDown = q(T.fistExt, .85); // pior caso de cada grupo, sem os 15% mais estranhos
  if (lowUp <= highDown + .04) return { ok: false, lowUp, highDown };
  const ext = Math.max(1.02, Math.min(1.35, (lowUp + highDown) / 2));
  saveCalib({ ext: +ext.toFixed(3) });
  return { ok: true, ext, lowUp, highDown };
}
export function updateTrainer(dt) {
  if (!T.on) return;
  T.acc += dt; if (T.acc < .12) return; dt = T.acc; T.acc = 0; // redesenha ~8x por segundo (botões clicáveis e leve)
  const h = S.hand;
  const [gid, icon, name] = LIST[Math.min(T.i, LIST.length - 1)];
  let rows = '', sc = null;
  if (h?.raw) {
    sc = scores(h.raw, calib);
    for (const [g, ic, nm] of LIST) {
      const v = sc.s[g]; T.best[g] = Math.max(T.best[g] || 0, v);
      const col = v > .75 ? '#4ade80' : v > .5 ? '#facc15' : '#f87171';
      rows += `<div style="display:flex;align-items:center;gap:6px;margin:2px 0;${g === gid && T.i < LIST.length ? 'font-weight:700' : 'opacity:.8'}"><span style="width:22px">${ic}</span><span style="width:110px">${nm}</span><span style="flex:1;height:8px;background:#333;border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:${Math.round(v * 100)}%;background:${col}"></i></span><span style="width:34px;text-align:right">${Math.round(v * 100)}%</span></div>`;
    }
  } else rows = '<div style="opacity:.7">Mostre a mão para a câmera…</div>';
  let head;
  if (T.i < LIST.length) {
    if (sc) {
      if (gid === 'open' && sc.s.open > .5) T.openExt.push(...sc.ext);
      if (gid === 'fist' && sc.s.fist > .4) T.fistExt.push(...sc.ext);
      T.hold = sc.s[gid] > .75 ? T.hold + dt : Math.max(0, T.hold - dt * 2);
      if (T.hold >= 1) { T.i++; T.hold = 0; sound.perk?.(); }
    }
    head = `<b style="font-size:16px">Faça: ${icon} ${name}</b><div style="font-size:12px;opacity:.75;margin:2px 0 8px">Segure com a barra verde por 1 s · ${T.i + 1} de ${LIST.length}</div><div style="height:6px;background:#333;border-radius:3px;margin-bottom:8px"><i style="display:block;height:100%;width:${Math.min(100, T.hold * 100)}%;background:#4ade80;border-radius:3px"></i></div>`;
  } else {
    if (!T.done) { T.done = calibrate() || { ok: false }; }
    const weak = LIST.filter(([g]) => (T.best[g] || 0) < .75).map(([, ic, nm]) => `${ic} ${nm}`);
    const c = T.done;
    head = `<b style="font-size:16px">✅ Treino concluído!</b><div style="margin:6px 0">${c.ok ? `Calibração pessoal salva: dedo esticado a partir de ${c.ext.toFixed(2)} (seus dedos esticados: ${c.lowUp.toFixed(2)} · dobrados: ${c.highDown.toFixed(2)}).` : 'Não deu para calibrar: abra bem a mão e feche bem o punho, com a mão inteira na câmera.'}</div>` +
      `<div style="margin-bottom:8px">${weak.length ? 'Gestos fracos: ' + weak.join(', ') + '. Tente com mais luz e a mão de frente para a câmera.' : 'Todos os gestos ficaram firmes. 👏'}</div>`;
  }
  T.el.innerHTML = head + rows + `<div style="display:flex;gap:6px;margin-top:10px"><button id="trRedo" style="flex:1">Refazer</button><button id="trClose" style="flex:1">Fechar</button></div>`;
  T.el.querySelector('#trRedo').onpointerdown = () => openTrainer();
  T.el.querySelector('#trClose').onpointerdown = closeTrainer;
}
