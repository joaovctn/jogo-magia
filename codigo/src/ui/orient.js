// Celular sem câmera: a partida fica na horizontal (mais espaço para o mundo e os botões).
// @imports-begin
import { settings } from '../core/settings.js';
import { S } from '../state.js';
// @imports-end
// Android (Chrome): só dá para TRAVAR a orientação em tela cheia — então entra em tela cheia e trava
//   em "landscape". Precisa ser chamado logo depois de um toque do jogador (regra do navegador).
// iPhone (Safari): nenhum site pode travar a orientação. Se o celular estiver em pé durante a partida,
//   aparece um aviso pedindo para girar (CSS: só aparece em retrato).
// No menu, solta tudo: o menu funciona bem em pé.

export const isPhone = () => (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) && Math.min(screen.width, screen.height) < 820;
// no celular, jogar com a câmera é ruim: "sem câmera" vem ligado por padrão (quem marcar/desmarcar, vale a escolha)
if (settings.noCam === undefined && isPhone()) settings.noCam = true;
let style = null;
export async function enterLandscape() {
  if (!isPhone() || (S.landmarker && !settings.noCam)) return; // qualquer partida sem a câmera da mão: com a opção marcada, sem permissão, ou sem câmera
  if (!style) {
    style = document.createElement('style');
    style.textContent = `#rotatemsg{display:none}@media (orientation:portrait){body.want-land #rotatemsg{display:flex;position:fixed;inset:0;z-index:90;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0d0a1ef2;color:#fff;font:600 20px system-ui;text-align:center;padding:30px}}
#rotatemsg i{font-style:normal;font-size:64px;animation:rot 1.6s ease-in-out infinite}@keyframes rot{0%,20%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}`;
    document.head.appendChild(style);
    const m = document.createElement('div'); m.id = 'rotatemsg'; m.innerHTML = '<i>📱</i>Gire o celular para a horizontal<small style="font-weight:400;opacity:.7;font-size:14px">O jogo sem câmera fica melhor deitado</small>'; document.body.appendChild(m);
  }
  document.body.classList.add('want-land');
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch { /* iPhone/sem permissão: fica o aviso */ }
  try { await screen.orientation?.lock?.('landscape'); } catch { /* iPhone não deixa: fica o aviso */ }
}
export function leaveLandscape() {
  document.body.classList.remove('want-land');
  try { screen.orientation?.unlock?.(); } catch { /* ok */ }
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* ok */ }
}
