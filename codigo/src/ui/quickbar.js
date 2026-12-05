// Barra de ações rápidas: poderes que antes só tinham tecla ou voz (no celular não dava para usar).
// @imports-begin
import { awaken, tryAwaken } from '../magic/power.js';
import { learned } from '../world/ancient.js';
import { castRune } from '../magic/spells.js';
import { toggleWolf, wolf } from '../world/mount.js';
import { toggleBigMap } from './bigmap.js';
import { meta } from '../meta/talents.js';
import { castForged } from '../magic/forge.js';
import { S } from '../state.js';
import { openPotions } from '../world/village2.js';
import { togglePet } from '../meta/pet.js';
// @imports-end
// 🌟 Despertar (acende quando a barra está cheia) · ⌛ Tempo · 🗿 Golem · 🐺 Lobo · 🗺️ Mapa · ⚗️ Forja 1-3.
// Funciona com toque e com clique; no PC cada botão mostra a tecla (aprende-se olhando); no toque, não.
// Golem/Tempo só aparecem depois de aprendidos nos Santuários; Forja só com magias forjadas.

let el = null, tick = 0;
const BTNS = [
  { id: 'awaken', icon: '🌟', key: 'X', show: () => true, go: () => tryAwaken() },
  { id: 'hourglass', icon: '⌛', key: 'T', show: () => learned('hourglass'), go: () => castRune('hourglass') },
  { id: 'golem', icon: '🗿', key: 'G', show: () => learned('golem'), go: () => castRune('golem') },
  { id: 'wolf', icon: '🐺', key: 'K', show: () => true, go: () => toggleWolf() },
  { id: 'map', icon: '🗺️', key: 'M', show: () => true, go: () => toggleBigMap() },
  { id: 'pet', icon: '🦊', key: 'L', show: () => true, go: () => togglePet() },
  { id: 'potion', icon: '🧪', key: 'P', show: () => Object.values(meta.herbs || {}).some(n => n) || Object.values(meta.potions || {}).some(n => n), go: () => openPotions() },
  { id: 'f0', icon: '⚗️', key: 'Z', show: () => !!meta.forged?.[0], go: () => castForged(0) },
  { id: 'f1', icon: '⚗️', key: 'H', show: () => !!meta.forged?.[1], go: () => castForged(1) },
  { id: 'f2', icon: '⚗️', key: 'J', show: () => !!meta.forged?.[2], go: () => castForged(2) }
];
function build() {
  el = document.createElement('div'); el.id = 'quickbar'; document.body.appendChild(el);
  const st = document.createElement('style'); st.textContent = `#quickbar{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:30;display:flex;flex-direction:row;gap:6px} /* topo central: livre em pé e deitado (não cobre pausa, foto, esquiva nem minimapa) */
#quickbar button{width:46px;height:46px;border-radius:14px;border:1px solid #ffffff30;background:#140e2bcc;color:#fff;font-size:21px;position:relative;padding:0;touch-action:manipulation}
#quickbar button small{position:absolute;right:2px;bottom:0;font:700 10px system-ui;opacity:.75}#quickbar button.ready{background:linear-gradient(160deg,#f59e0b,#b45309);box-shadow:0 0 16px #f59e0b;animation:qpulse 1s ease-in-out infinite}
@keyframes qpulse{50%{transform:scale(1.08)}}@media (pointer:coarse){#quickbar small{display:none}#quickbar button{width:44px;height:44px}}#quickbar button.dim{opacity:.45}body.intro-on #quickbar{display:none}`;
  document.head.appendChild(st);
  el.innerHTML = BTNS.map(b => `<button data-q="${b.id}" title="${b.id}">${b.icon}<small>${b.key}</small></button>`).join('');
  for (const b of BTNS) el.querySelector(`[data-q="${b.id}"]`).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.go(); });
}
export function updateQuickbar(dt) {
  if ((tick -= dt) > 0) return; tick = .25;
  if (!el) build();
  el.hidden = !S.playing || S.paused || S.ar;
  if (el.hidden) return;
  for (const b of BTNS) {
    const n = el.querySelector(`[data-q="${b.id}"]`); n.hidden = !b.show();
    if (b.id === 'awaken') { n.classList.toggle('ready', awaken.meter >= 100 && awaken.t <= 0); n.classList.toggle('dim', awaken.meter < 100 && awaken.t <= 0); }
    if (b.id === 'wolf') n.classList.toggle('ready', wolf.on);
  }
}
