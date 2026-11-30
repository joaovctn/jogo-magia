// Clipe de 10 segundos: grava a tela do jogo (e o som) com o MediaRecorder do navegador.
// @imports-begin
import { banner } from './hud.js';
import { SFX } from '../core/audio.js';
import { $ } from '../core/util.js';
import { stat } from '../meta/stats.js';
// @imports-end
// O canvas vira um "stream" de vídeo (captureStream); o som sai do WebAudio por um destino de stream.
export const clip = { rec: null, t: 0 };
export function recordClip(canvas) {
  if (clip.rec) return;
  if (!canvas.captureStream || !window.MediaRecorder) { banner('Seu navegador não grava vídeo', 2); return; }
  const stream = canvas.captureStream(30);
  if (SFX.ctx && SFX.out) { const dest = SFX.ctx.createMediaStreamDestination(); SFX.out.connect(dest); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); clip.dest = dest; }
  const type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000 }), chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    try { SFX.out?.disconnect(clip.dest); } catch { /* ok */ }
    clip.rec = null; $('clipbtn').classList.remove('rec');
    const ext = type.includes('mp4') ? 'mp4' : 'webm', blob = new Blob(chunks, { type: type || 'video/webm' });
    const file = new File([blob], `reino-arcano-${Date.now()}.${ext}`, { type: blob.type });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Reino Arcano' }); return; } } catch { /* baixa */ }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  };
  rec.start(500); clip.rec = rec; clip.t = 10; $('clipbtn').classList.add('rec'); banner('🎥 Gravando 10 segundos...', 1.5); stat('clips', 1);
}
export function updateClip(dt) {
  if (!clip.rec) return;
  clip.t -= dt; $('clipbtn').textContent = `⏺ ${Math.ceil(clip.t)}`;
  if (clip.t <= 0) { clip.rec.stop(); $('clipbtn').textContent = '🎥'; }
}
