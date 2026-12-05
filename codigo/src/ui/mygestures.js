// Tela "Meus gestos": gravar um gesto seu e ligar a uma magia. Também o gancho de reconhecimento.
// @imports-begin
import { meta, saveMeta } from '../meta/talents.js';
import { featureOf, matchCustom, thresholdOf } from '../magic/customgest.js';
import { S } from '../state.js';
import { tryAwaken } from '../magic/power.js';
import { castRune } from '../magic/spells.js';
import { sound } from '../core/audio.js';
import { castForged } from '../magic/forge.js';
// @imports-end
// Um gesto personalizado funciona como APELIDO: quando ele é reconhecido, o jogo finge que você fez
// o gesto original daquela magia (ex.: seu gesto → "punho" → meteoro carregando). Assim tudo que já
// existe (segurar, carregar, empurrar) funciona com ele. Ações únicas (Tempo, Golem...) disparam direto.

export const TARGETS = [
  ['fist', '☄️ Meteoro (segure)'], ['bolt', '⚡ Tempestade'], ['horns', '❄️ Nevasca'], ['thumb', '🛡️ Escudo'],
  ['three', '✨ Teleporte'], ['shaka', '🌿 Raízes'], ['pinch', '🗡️ Corte / telecinese (pinça)'], ['open', '💨 Onda / terremoto / tornado (com movimento)'],
  ['act:hourglass', '⌛ Parar o tempo'], ['act:golem', '🗿 Golem'], ['act:awaken', '✨ Despertar'], ['act:circle', '💚 Cura'],
  ['act:triangle', '🔺 Pilares de fogo'], ['act:zigzag', '⚡ Fúria do trovão'], ['act:square', '🧱 Muralha'],
  ['act:forge0', '⚗️ Magia forjada 1 (Z)'], ['act:forge1', '⚗️ Magia forjada 2 (H)'], ['act:forge2', '⚗️ Magia forjada 3 (J)']
];
meta.customG ??= [];
const R = { rec: null, held: 0, last: 0, actCd: 0 };
// chamado a cada leitura da mão (magic/gestures.js): devolve o gesto "apelido" ou null
export function customAlias(raw) {
  if (!meta.customG.length || R.rec) return null;
  const m = matchCustom(raw, meta.customG); if (!m) { R.held = 0; R.last = 0; return null; }
  const t = m.g.target;
  if (t.startsWith('act:')) { // ação única: segure 0,35 s; depois espera 1,2 s
    const now = performance.now(); R.held += now - (R.last || now); R.last = now;
    if (R.held > 350 && now > R.actCd && S.playing) { R.actCd = now + 1200; R.held = 0; const a = t.slice(4); if (a === 'awaken') tryAwaken(); else if (a.startsWith('forge')) castForged(+a.slice(5)); else castRune(a); }
    return 'none';
  }
  return t;
}
export function feedRecorder(raw) { if (R.rec && raw) { R.rec.frames.push(featureOf(raw)); } }
let el = null;
export function openMyGestures() {
  if (!el) { el = document.createElement('div'); el.id = 'mygest'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:6vh 50% auto auto;transform:translateX(50%);z-index:76;width:min(480px,94vw);max-height:86vh;overflow:auto;padding:16px 18px;border-radius:16px;background:rgba(14,10,30,.95);border:1px solid #6d5bd0;color:#fff;font:14px/1.4 system-ui';
  el.hidden = false; render();
}
function render(msg = '') {
  const list = meta.customG.map((g, i) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-top:1px solid #ffffff18"><span>✋ Gesto ${i + 1} → <b>${(TARGETS.find(t => t[0] === g.target) || [, g.target])[1]}</b></span><button data-del="${i}" class="alt">Apagar</button></div>`).join('') || '<div style="opacity:.6">Nenhum gesto seu ainda.</div>';
  el.innerHTML = `<b style="font-size:19px">✋ Meus gestos</b><div style="opacity:.8;margin:4px 0 10px">Invente um gesto e ligue a uma magia. Útil quando a câmera não pega bem um gesto padrão.</div>${list}
    <div style="margin-top:12px;display:flex;gap:6px"><select id="mgT" style="flex:1">${TARGETS.map(t => `<option value="${t[0]}">${t[1]}</option>`).join('')}</select><button id="mgRec">⏺️ Gravar</button></div>
    <div id="mgMsg" style="margin-top:10px;min-height:22px;color:#fde68a">${msg}</div><button id="mgClose" style="width:100%;margin-top:8px">Fechar</button>`;
  el.querySelector('#mgClose').onclick = () => { el.hidden = true; };
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { meta.customG.splice(+b.dataset.del, 1); saveMeta(); render('Gesto apagado.'); });
  el.querySelector('#mgRec').onclick = () => record(el.querySelector('#mgT').value);
}
function record(target) {
  if (!S.landmarker) { render('Abra a câmera primeiro (comece uma partida e abra pela pausa).'); return; }
  if (meta.customG.length >= 8) { render('Máximo de 8 gestos. Apague um.'); return; }
  const msg = t => { const m = el.querySelector('#mgMsg'); if (m) m.textContent = t; };
  let n = 3; msg(`Prepare o gesto… ${n}`);
  const tick = setInterval(() => {
    if (--n > 0) { msg(`Prepare o gesto… ${n}`); return; }
    clearInterval(tick); R.rec = { frames: [] }; msg('🔴 Gravando: segure o gesto e mexa a mão um pouco (2 s)…');
    setTimeout(() => {
      const fr = R.rec.frames; R.rec = null;
      if (fr.length < 10) { render('A câmera não viu a mão. Tente com mais luz e a mão inteira na tela.'); return; }
      const samples = fr.filter((_, i) => i % Math.max(1, Math.floor(fr.length / 24)) === 0).slice(0, 24).map(v => v.map(x => Math.round(x * 1000) / 1000));
      meta.customG.push({ target, samples, th: thresholdOf(samples) }); saveMeta(); sound.perk?.();
      render('✅ Gesto salvo! Faça ele na partida para usar a magia.');
    }, 2000);
  }, 700);
}
