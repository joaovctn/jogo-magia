// Foto: copia o quadro do jogo, junta a camada do HUD e uma marca, e abre o
// @imports-begin
import { $ } from '../core/util.js';
import { S } from '../state.js';
import { sound } from '../core/audio.js';
import { vibrate } from './feedback.js';
// @imports-end
// compartilhamento do celular (Web Share). No PC, baixa o arquivo.
// Detalhe importante: o WebGL apaga a imagem depois de mostrar o quadro, então a cópia
// tem que acontecer logo depois do render, no mesmo quadro. Por isso o botão só marca
// um pedido e quem tira a foto é o laço principal (takePhotoNow).
export const photo = { want: false };
export function requestPhoto() { photo.want = true; }
export function takePhotoNow(canvas) {
  photo.want = false;
  const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
  const g = c.getContext('2d');
  g.drawImage(canvas, 0, 0);
  g.drawImage($('fx'), 0, 0, c.width, c.height);
  const k = c.height / 720;
  g.font = `bold ${Math.round(28 * k)}px system-ui`; g.textAlign = 'right'; g.fillStyle = '#0008'; g.fillText('✨ Reino Arcano', c.width - 18 * k + 2, c.height - 22 * k + 2);
  g.fillStyle = '#fde68a'; g.fillText('✨ Reino Arcano', c.width - 18 * k, c.height - 22 * k);
  S.screenFlash = .8; sound.blink?.(); vibrate(30);
  c.toBlob(async blob => {
    if (!blob) return;
    const file = new File([blob], `reino-arcano-${Date.now()}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Reino Arcano', text: 'Olha minha magia no Reino Arcano! https://joaovctn.github.io/reino-arcano/' }); return; }
    } catch { /* cancelou: baixa */ }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, 'image/png');
}
