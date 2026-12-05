// Melhores momentos automáticos: grava a partida em trechos de 6 s e guarda os 3 mais épicos.
// @imports-begin
import { renderer } from '../core/engine.js';
import { settings } from '../core/settings.js';
import { perf } from '../main.js';
import { SFX } from '../core/audio.js';
import { stat } from '../meta/stats.js';
// @imports-end
// Por que trechos: um vídeo WebM/MP4 só toca se tiver o cabeçalho do começo, então não dá para
// "recortar o fim" de uma gravação longa. Reiniciar o gravador a cada 6 s faz cada trecho ser um
// arquivo completo. Um momento épico (golpe grande, chefe caindo) dá nota ao trecho atual; quando
// o trecho fecha, ele entra na lista se a nota for das 3 maiores. No fim: botão 🎬 no resumo.
// Custo: codificar vídeo sem parar. Por isso só liga sozinho em máquinas no nível máximo de
// qualidade, e dá para desligar em Configurações (settings.autoClips = false).

const H = { rec: null, chunks: [], score: 0, best: [], timer: 0, type: '', on: false };
const canRecord = () => !!(window.MediaRecorder && renderer.domElement.captureStream);
export function highlightsStart() {
  H.best = []; H.on = false;
  if (!canRecord() || settings.autoClips === false || (settings.autoClips !== true && perf.tier > 0) || window.__fakeLandmarks) return;
  H.type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  H.stream = renderer.domElement.captureStream(30);
  if (SFX.ctx && SFX.out) { try { H.dest = SFX.ctx.createMediaStreamDestination(); SFX.out.connect(H.dest); H.dest.stream.getAudioTracks().forEach(t => H.stream.addTrack(t)); } catch { /* sem som no clipe */ } }
  H.on = true; segment();
}
function segment() {
  if (!H.on) return;
  const rec = new MediaRecorder(H.stream, { mimeType: H.type, videoBitsPerSecond: 3_000_000 }), chunks = [], my = { score: 0 };
  H.cur = my;
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    if (my.score > 0 && chunks.length) {
      H.best.push({ score: my.score, label: my.label, blob: new Blob(chunks, { type: H.type || 'video/webm' }) });
      H.best.sort((a, b) => b.score - a.score); H.best.length = Math.min(3, H.best.length);
    }
    segment(); // o próximo trecho começa assim que este fecha
  };
  rec.start(); H.rec = rec;
  clearTimeout(H.timer); H.timer = setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, 6000);
}
// chamado nos momentos épicos (nota maior = mais épico)
export function epicMoment(score, label) {
  if (!H.on || !H.cur) return;
  if (score > H.cur.score) { H.cur.score = score; H.cur.label = label; }
}
export function highlightsStop() {
  if (!H.on) return;
  H.on = false; clearTimeout(H.timer);
  try { if (H.rec?.state === 'recording') H.rec.stop(); } catch { /* ok */ }
  try { SFX.out?.disconnect(H.dest); } catch { /* ok */ }
}
export const highlightCount = () => H.best.length;
export async function shareHighlights() {
  if (!H.best.length) return;
  const ext = H.type.includes('mp4') ? 'mp4' : 'webm';
  const files = H.best.map((h, i) => new File([h.blob], `reino-arcano-momento-${i + 1}.${ext}`, { type: h.blob.type }));
  try { if (navigator.canShare?.({ files })) { await navigator.share({ files, title: 'Reino Arcano — melhores momentos' }); return; } } catch { /* baixa */ }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  stat('clips', 1);
}
