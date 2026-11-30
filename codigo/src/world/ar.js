// Realidade aumentada (modo espelho): a imagem da câmera vira o fundo do jogo e o
// @imports-begin
import * as THREE from 'three';
import { $ } from '../core/util.js';
import { banner } from '../ui/hud.js';
import { S, player } from '../state.js';
import { handScene, scene } from '../core/engine.js';
import { rand, rv } from '../core/math.js';
import { flagAt } from './terrain.js';
import { F_BUILD, F_ROAD, F_WATER } from './mapdata.js';
import { near } from './things.js';
import { clearEnemies, enemies, spawnEnemy } from '../enemies/enemies.js';
import { flatForward } from '../magic/spells.js';
import { rayAt } from '../aim.js';
import { glow } from '../fx/particles.js';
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
    clearEnemies(); ar.spawnT = 0;
    banner('🪞 Modo RA: alvos flutuam na sua sala. Faça os gestos para acertá-los!', 4);
  } else {
    for (const o of ar.hidden) o.layers.enable(0); ar.hidden = [];
    scene.traverse(o => { if (o.userData.world) o.layers.enable(0); }); // pedaços de terreno/casas refeitos durante a RA também voltam
    scene.background = ar.bg;
  }
  handScene.visible = !on; // a mão 3D some: a mão de verdade está no vídeo
  $('arbtn').textContent = on ? '🪞 Sair da RA' : '🪞 Realidade aumentada';
}
// "cover": a imagem preenche a tela sem distorcer, cortando as bordas que sobram
const tmpV = new THREE.Vector3();
export function updateAR(dt = .016) {
  if (!ar.on) return;
  // alvos para treinar: espíritos flutuando na frente da câmera (sempre uns 4)
  if ((ar.spawnT -= dt) <= 0) {
    ar.spawnT = 2.5;
    if (enemies.filter(e => e.alive).length < 4) { const f = flatForward(), a = rv(.9), d = rand(12, 22); const x = player.x + (f.x * Math.cos(a) - f.z * Math.sin(a)) * d, z = player.z + (f.z * Math.cos(a) + f.x * Math.sin(a)) * d; spawnEnemy('wisp', { x, z }); }
  }
  // brilho na ponta do seu dedo de verdade, para você ver a magia saindo da mão
  if (S.hand) { const p = S.hand.pts[8]; rayAt(p.x, p.y).at(2.2, tmpV); glow.add(tmpV.x, tmpV.y, tmpV.z, rv(.3), rand(0, .6), rv(.3), .5, .12, .02, [2, 1.2, 4], [.5, .2, 1], 1, 0, 0); }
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
