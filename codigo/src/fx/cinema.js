// Momentos de cinema: apresentação de chefe e câmera de finalização.
// @imports-begin
import { S } from '../state.js';
import { BOSS_NAMES } from '../enemies/bosses.js';
import { rumble } from '../ui/feedback.js';
import { camera } from '../core/engine.js';
import { groundY } from '../world/buildings.js';
// @imports-end
// Apresentação: quando um chefe nasce, o nome dele aparece numa faixa escura no meio da tela, com
//   1,2 s de câmera lenta (S.slowmo — o mesmo relógio que a pausa do golpe usa).
// Finalização: quando um chefe morre, a câmera sai do mago e gira meia volta em volta do corpo em
//   câmera lenta (3 s). Roda depois do jogador no quadro (como a abertura), então "ganha" a câmera;
//   no quadro seguinte ao fim, o jogador volta a comandar sozinho.

const C = { on: false, t: 0, dur: 3, c: null, r: 12, h: 6, a0: 0 };
let card = null;
export function bossIntro(e) {
  if (!S.playing || S.intro) return;
  const name = BOSS_NAMES[e.type] || e.title; if (!name) return;
  if (!card) {
    card = document.createElement('div'); card.id = 'bosscard'; document.body.appendChild(card);
    const st = document.createElement('style'); st.textContent = `#bosscard{position:fixed;left:0;right:0;top:34%;z-index:65;pointer-events:none;text-align:center;padding:18px 0;background:linear-gradient(90deg,transparent,#000c 20%,#000c 80%,transparent);opacity:0;transform:scaleY(.2);transition:opacity .35s,transform .35s}
#bosscard.on{opacity:1;transform:none}#bosscard b{display:block;color:#fde7c0;font:700 clamp(30px,6vw,64px)/1.05 Georgia,serif;letter-spacing:.16em;text-shadow:0 0 24px #dc2626}#bosscard span{color:#fca5a5;font:italic 16px Georgia,serif;letter-spacing:.3em}`;
    document.head.appendChild(st);
  }
  card.innerHTML = `<span>— CHEFE —</span><b>${name.toUpperCase()}</b>`;
  card.classList.add('on'); clearTimeout(card.t); card.t = setTimeout(() => card.classList.remove('on'), 2600);
  S.slowmo = Math.max(S.slowmo || 0, 1.2); S.shake = Math.max(S.shake, .8); rumble(.7);
}
export function killCam(e, big = false) {
  if (!S.playing || S.intro || C.on) return;
  Object.assign(C, { on: true, t: 0, dur: big ? 4 : 3, c: e.pos.clone(), r: Math.max(10, Math.abs(e.height) * (big ? 1.6 : 1.5)), h: Math.abs(e.height) * .55, a0: Math.atan2(camera.position.x - e.pos.x, camera.position.z - e.pos.z) });
  S.cine = true; S.slowmo = Math.max(S.slowmo || 0, big ? 2.5 : 1.8);
}
export function updateCine(dt) {
  if (!C.on) return;
  C.t += dt; const u = Math.min(1, C.t / C.dur), a = C.a0 + u * Math.PI * .9;
  const r = C.r * (1.15 - .25 * u), y = C.c.y + C.h + 3 + 4 * Math.sin(u * Math.PI);
  camera.position.set(C.c.x + Math.sin(a) * r, Math.max(y, groundY(C.c.x + Math.sin(a) * r, C.c.z + Math.cos(a) * r) + 2), C.c.z + Math.cos(a) * r);
  camera.lookAt(C.c.x, C.c.y + C.h * .7, C.c.z);
  if (u >= 1) { C.on = false; S.cine = false; }
}
