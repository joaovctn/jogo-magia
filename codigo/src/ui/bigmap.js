// Mapa grande: o reino inteiro com você, regiões, santuários, acampamentos e objetivos.
// @imports-begin
import { HALF, SIZE } from '../world/mapdata.js';
import { getMapBase } from './hud.js';
import { REGIONS } from '../world/regions.js';
import { meta } from '../meta/talents.js';
import { ancientMarks } from '../world/ancient.js';
import { campMarks } from '../world/camps.js';
import { packMarker } from '../world/freeplay.js';
import { mission } from '../meta/missions.js';
import { player } from '../state.js';
import { flatForward } from '../magic/spells.js';
import { requestMarks, wizHouse } from '../world/village2.js';
// @imports-end
// Reaproveita a mesma imagem do minimapa (getMapBase: o terreno inteiro desenhado uma vez, 256 px)
// esticada; os marcadores são desenhados por cima a cada abertura. Abre com M, voz "mapa" ou tocando
// no minimapa. Não pausa o jogo (é rápido de consultar).

let el = null;
const P = (x, z, N) => [(x + HALF) / SIZE * N, (z + HALF) / SIZE * N];
export function toggleBigMap() {
  if (el && !el.hidden) { el.hidden = true; return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'bigmap'; document.body.appendChild(el);
    el.style.cssText = 'position:fixed;inset:0;z-index:72;display:grid;place-items:center;background:#05030fd9';
    el.innerHTML = '<div style="display:block;text-align:center;max-width:94vw"><canvas width="720" height="720" style="display:block;margin:0 auto;width:min(82vmin,720px);height:min(82vmin,720px);border-radius:16px;box-shadow:0 0 40px #000;border:2px solid #6d5bd0"></canvas><div style="color:#ddd;font:13px system-ui;margin-top:8px;max-width:min(82vmin,720px);margin-left:auto;margin-right:auto">🔵 você · ◆ Santuário Antigo · 🏰 acampamento (vermelho: inimigo, azul: seu) · 👑 chefe da região · ⚔ bando · ★ objetivo — M ou toque para fechar</div></div>';
    el.onclick = () => { el.hidden = true; };
  }
  el.hidden = false; draw();
}
function draw() {
  const cv = el.querySelector('canvas'), g = cv.getContext('2d'), N = cv.width, base = getMapBase();
  g.imageSmoothingEnabled = true; if (base) g.drawImage(base, 0, 0, N, N); else { g.fillStyle = '#244'; g.fillRect(0, 0, N, N); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const icon = (x, z, t, size = 22, col) => { const [px, py] = P(x, z, N); g.font = `bold ${size}px system-ui`; if (col) { g.fillStyle = col; } g.lineWidth = 4; g.strokeStyle = '#000a'; g.strokeText(t, px, py); g.fillText(t, px, py); };
  for (const r of REGIONS) { g.fillStyle = '#fff'; icon(r.x, r.z, r.icon, 26, '#fff'); const [px, py] = P(r.x, r.z, N); g.font = 'bold 13px system-ui'; g.strokeText(r.name, px, py + 22); g.fillText(r.name, px, py + 22); if (!meta.regions?.[r.id]) icon(r.x + 40, r.z - 40, '👑', 18, '#fde047'); }
  for (const a of ancientMarks()) icon(a.x, a.z, '◆', 22, '#facc15');
  for (const c of campMarks()) { const [cx, cy] = P(c.x, c.z, N); g.fillStyle = c.won ? '#2563ebcc' : '#dc2626cc'; g.beginPath(); g.arc(cx, cy, 15, 0, 7); g.fill(); icon(c.x, c.z, '🏰', 18, '#fff'); } // círculo: azul = seu, vermelho = inimigo (emoji não aceita cor)
  const pm = packMarker(); if (pm) icon(pm.x, pm.z, '⚔', 20, '#f87171');
  for (const r of requestMarks()) icon(r.x, r.z, r.done ? '?' : '!', 22, r.done ? '#fbbf24' : '#fde047');
  if (wizHouse.g) icon(wizHouse.x, wizHouse.z, '🏠', 20, '#fff');
  if (mission.marker) icon(mission.marker.x, mission.marker.z, '★', 24, '#fde047');
  // você: ponto azul com a direção do olhar
  const [px, py] = P(player.x, player.z, N), f = flatForward();
  g.fillStyle = '#38bdf8'; g.beginPath(); g.arc(px, py, 8, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
  g.beginPath(); g.moveTo(px, py); g.lineTo(px + f.x * 22, py + f.z * 22); g.stroke();
}
