// Realidade aumentada (modo espelho): a imagem da câmera vira o fundo do jogo e o
// @imports-begin
import * as THREE from 'three';
import { $ } from '../core/util.js';
import { banner } from '../ui/hud.js';
import { S, player } from '../state.js';
import { handScene, scene } from '../core/engine.js';
import { rv } from '../core/math.js';
import { flagAt } from './terrain.js';
import { F_BUILD, F_ROAD, F_WATER } from './mapdata.js';
import { near } from './things.js';
import { clearEnemies } from '../enemies/enemies.js';
// @imports-end
// cenário some. Sua mão de verdade lança as magias "dentro" da sua sala.
// Como funciona: tudo o que já estava na cena (o mundo) sai da "camada 0", que é a única que a
// câmera desenha. Partículas, luzes e magias criadas depois nascem na camada 0 e aparecem.
// (Esconder com visible=false não serve: o sistema de terreno liga e desliga pedaços a cada quadro.)
export const ar = { on: false, hidden: [], tex: null };
export function toggleAR(on = !ar.on) {
  if (on === ar.on) return;
  const video = $('cam');
  if (on && !video.videoWidth) { banner('O modo RA precisa da câmera ligada', 2); return; }
  ar.on = on; S.ar = on;
  if (on) {
    if (!ar.tex) { ar.tex = new THREE.VideoTexture(video); ar.tex.colorSpace = THREE.SRGBColorSpace; ar.tex.wrapS = THREE.RepeatWrapping; }
    ar.hidden = [];
    scene.traverse(o => { if (o === scene || o.isLight || o.isPoints || o.userData.keepAR || !o.layers.isEnabled(0)) return; o.layers.disable(0); ar.hidden.push(o); });
    ar.bg = scene.background; scene.background = ar.tex;
    // vai para um campo aberto (sem casas por perto) e limpa os inimigos
    for (let k = 0; k < 400; k++) { const x = rv(600), z = rv(600); if (!(flagAt(x, z) & (F_BUILD | F_WATER | F_ROAD)) && !near(x, z, 30).some(t => t.kind === 'building' && !t.dead)) { player.x = x; player.z = z; break; } }
    clearEnemies();
    banner('🪞 Modo RA: suas mãos de verdade lançam as magias', 3);
  } else {
    for (const o of ar.hidden) o.layers.enable(0); ar.hidden = [];
    scene.background = ar.bg;
  }
  handScene.visible = !on; // a mão 3D some: a mão de verdade está no vídeo
  $('arbtn').textContent = on ? '🪞 Sair da RA' : '🪞 Realidade aumentada';
}
// "cover": a imagem preenche a tela sem distorcer, cortando as bordas que sobram
export function updateAR() {
  if (!ar.on) return;
  const v = $('cam'), vw = v.videoWidth || 4, vh = v.videoHeight || 3, s = Math.max(innerWidth / vw, innerHeight / vh);
  const fx = innerWidth / (vw * s), fy = innerHeight / (vh * s);
  ar.tex.repeat.set(-fx, fy); ar.tex.offset.set((1 + fx) / 2, (1 - fy) / 2); // x negativo = espelhado
}
// mesma conta para os pontos da mão: na RA eles precisam cair em cima da mão real do vídeo
export function arMap(p, w, h) {
  const s = Math.max(innerWidth / w, innerHeight / h);
  return { x: innerWidth / 2 + (.5 - p.x) * w * s, y: innerHeight / 2 + (p.y - .5) * h * s };
}
// roda depois do dia/noite: sem névoa e com o vídeo de fundo (o dia/noite mexe nos dois)
export function arAfterLight() { if (!ar.on) return; scene.fog.density = 0; scene.background = ar.tex; }
