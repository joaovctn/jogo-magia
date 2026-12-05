// Aldric durante a ação: comentários curtos num balão (sem pausar), na hora certa de cada capítulo
// @imports-begin
import { speak } from '../world/npc.js';
import { mission } from './missions.js';
import { S, stats } from '../state.js';
import { enemies } from '../enemies/enemies.js';
// @imports-end
// e quando algo acontece (vida baixa, muitos inimigos). Fala em voz alta se a voz do mestre estiver ligada.
const LINES = {
  1: [[6, 'Pince e arraste para cortar vários de uma vez!'], [35, 'Feche o punho e segure para o meteoro.']],
  2: [[8, 'Mantenha distância dos golpes pesados.'], [40, 'Use a onda de choque quando cercarem você.']],
  3: [[8, 'Os inimigos estão espalhados: olhe o minimapa!']],
  4: [[6, 'O dragão voa: congele-o com a nevasca (🤘) para derrubá-lo!'], [45, 'Quando ele cair, ataque com tudo!']],
  5: [[6, 'O Lich está protegido: quebre os cristais roxos primeiro.']],
  6: [[6, 'Corte os tentáculos antes que batam!']],
  7: [[6, 'Proteja o altar! Fique perto dele.'], [60, 'Falta pouco, aguente firme!']],
  8: [[6, 'Feche os portais: cada um solta inimigos sem parar.']],
  9: [[6, 'O ladrão foge! Raízes (🤙) ou gelo para segurá-lo.']],
  10: [[6, 'Escolte a curandeira: ninguém pode tocar nela.']],
  11: [[6, 'Os três guardiões virão, um por vez. Respire entre eles.']],
  12: [[6, 'Derrube as torres de cerco primeiro: elas soltam soldados.'], [30, 'Os aríetes vêm aí! Não deixe chegarem ao portão.'], [70, 'O Corte do Horizonte derruba tudo na altura dos olhos!']],
  13: [[8, 'Preciso de silêncio para ler o selo... proteja-me!'], [60, 'Metade do selo lido. Continue!'], [100, 'Quase lá!']],
  14: [[6, 'Fuja dos círculos: é onde o punho vai cair.'], [30, 'Corte os braços quando estiverem baixos!']],
  15: [[6, 'Primeiro os braços!'], [50, 'Quando as placas aparecerem, quebre-as!'], [110, 'Lembre-se: no fim, o Corte do Horizonte!']]
};
const A = { id: 0, said: new Set(), low: false, crowd: false };
let el = null;
export function aldricSay(text) {
  if (!el) {
    el = document.createElement('div'); el.id = 'aldricsay'; document.body.appendChild(el);
    el.style.cssText = 'position:fixed;left:12px;bottom:118px;z-index:40;max-width:min(360px,70vw);padding:10px 14px;border-radius:14px;background:#140e2bdd;border:1px solid #a78bfa;color:#fff;font:14px/1.35 system-ui;transition:opacity .4s;opacity:0;pointer-events:none';
  }
  el.innerHTML = `<b style="color:#c4b5fd">🧙 Aldric:</b> ${text}`; el.style.opacity = 1;
  clearTimeout(el.t); el.t = setTimeout(() => { el.style.opacity = 0; }, 5000);
  speak(text);
}
export function updateAldric(dt) {
  const m = mission.cur;
  if (!m || !S.playing) { A.id = 0; return; }
  if (A.id !== m.id) { A.id = m.id; A.said.clear(); A.low = A.crowd = false; A.t = 0; }
  A.t += dt;
  for (const [t, txt] of LINES[m.id] || []) if (A.t >= t && !A.said.has(t)) { A.said.add(t); aldricSay(txt); break; }
  if (!A.low && stats.hp < stats.maxHp * .35) { A.low = true; aldricSay('Sua vida está baixa! Pegue os orbes verdes (feixe de luz) ou use a Cura.'); }
  if (!A.crowd && enemies.filter(e => e.alive).length > 11) { A.crowd = true; aldricSay('São muitos! Use magias em área: Tornado, Onda ou Meteoro.'); }
}
