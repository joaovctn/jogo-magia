// Diagnóstico dos gestos: mostra a câmera com os 21 pontos desenhados e os números que o
// @imports-begin
import { $ } from '../core/util.js';
import { S } from '../state.js';
import { calib } from '../magic/calib.js';
import { tracking } from '../hand/tracking.js';
import { explain } from '../magic/classify.js';
import { settings } from '../core/settings.js';
import { banner } from './hud.js';
import { VERSION } from '../config.js';
import { memWatch, perf, sysErr } from '../main.js';
// @imports-end
// classificador usa (com o limite de cada um). Serve para ajustar o jogo com dados reais.
// O botão "Copiar dados" copia um resumo em texto para você colar e me mandar.
export const diag = { on: false };
const hist = [];
export function toggleDiag(on = !diag.on) { diag.on = on; $('diag').hidden = !on; }
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const bar = (label, v, lim, max, ok) => `<div class="dbar"><span>${label}</span><i style="--v:${Math.min(1, v / max) * 100}%;--l:${Math.min(1, lim / max) * 100}%" class="${ok ? 'ok' : ''}"></i><b>${v.toFixed(2)}</b></div>`;
let t = 0;
export function updateDiag(dt) {
  if (!diag.on) return;
  const cv = $('diagcam'), g = cv.getContext('2d'), v = $('cam'), W = cv.width, H = cv.height;
  g.save(); g.scale(-1, 1); g.translate(-W, 0); // espelhado, igual à tela
  if (v.videoWidth) g.drawImage(v, 0, 0, W, H); else { g.fillStyle = '#111'; g.fillRect(0, 0, W, H); }
  g.restore();
  for (const [h, col] of [[S.hand, '#a78bfa'], [S.hand2, '#67e8f9']]) {
    if (!h) continue;
    const P = h.pts.map(p => ({ x: (p.x / innerWidth - .5) / 1.5 * W + W / 2, y: (p.y / innerHeight - .5) / 1.5 * H + H / 2 }));
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); for (const [a, b] of BONES) { g.moveTo(P[a].x, P[a].y); g.lineTo(P[b].x, P[b].y); } g.stroke();
    g.fillStyle = '#fff'; for (const p of P) { g.beginPath(); g.arc(p.x, p.y, 2.5, 0, 7); g.fill(); }
  }
  if ((t -= dt) > 0) return; t = .1; // texto 10x por segundo
  const h = S.hand, C = calib;
  let html = `<p>Leituras: <b>${tracking.rate.toFixed(0)}/s</b> · ${tracking.delegate} · ${tracking.mode === 'worker' ? 'segunda thread' : 'thread principal'} · ${Math.round(tracking.latency)} ms por leitura · mãos: ${S.hand ? 1 : 0}${S.hand2 ? '+1' : ''}</p>`;
  if (h && h.raw) {
    const e = explain(h.raw, C);
    html += `<p>Gesto: <b>${h.gesture}</b> (lendo: ${h.cand} ×${h.candN})${S.hand2 ? ` · 2ª mão: <b>${S.hand2.gesture}</b>` : ''}</p>`;
    html += bar('Pinça (abaixo)', e.gap, C.pinchIn, 1.5, e.gap < C.pinchIn);
    ['Indicador', 'Médio', 'Anelar', 'Mínimo'].forEach((n, i) => { html += bar(n, e.ext[i], e.extLimit, 2, e.ext[i] > e.extLimit); });
    html += bar('Polegar longe', e.thumbFar, .95, 2, e.thumbFar > .95) + bar('Polegar p/ cima', e.thumbLift, C.thumb, 1.5, e.thumbLift > C.thumb) + bar('🤙 abertura', e.shaka, .95, 2, e.shaka > .95);
    const k = settings.sens || 1;
    html += bar('Avanço (empurrar)', Math.max(0, h.growth), C.push / k, 4, h.growth > C.push / k);
    html += bar('Descer', Math.max(0, h.vel.y / innerHeight), C.down / k, 5, h.vel.y / innerHeight > C.down / k);
    html += bar('Lado', Math.abs(h.vel.x / innerHeight), C.side / k, 5, Math.abs(h.vel.x / innerHeight) > C.side / k);
    hist.push({ g: h.gesture, c: h.cand, gap: +e.gap.toFixed(2), ext: e.ext.map(x => +x.toFixed(2)), th: [+e.thumbFar.toFixed(2), +e.thumbLift.toFixed(2)], sk: +e.shaka.toFixed(2), gr: +h.growth.toFixed(2) });
    if (hist.length > 50) hist.shift();
  } else html += '<p>Nenhuma mão na câmera.</p>';
  $('diaginfo').innerHTML = html;
}
export function copyDiag() {
  const txt = JSON.stringify({ versao: VERSION, gpu: GPU, calib, sens: settings.sens, rate: Math.round(tracking.rate), delegate: tracking.delegate, ua: navigator.userAgent, fps: Math.round(perf.fps), nivelGrafico: perf.tier, erros: sysErr, memoria: memWatch.samples.slice(-12), amostras: hist.slice(-30) });
  navigator.clipboard?.writeText(txt).then(() => banner('Dados copiados! Cole na conversa', 2.5)).catch(() => prompt('Copie o texto:', txt));
}
