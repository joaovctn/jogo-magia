// Retorno ao lançar: vibração do celular e um ícone grande que aparece e some.
import { $ } from '../core/util.js';
let vibOn = true;
try { vibOn = localStorage.getItem('reino-vib') !== '0'; } catch { /* ignora */ }
export const vibrate = ms => { if (vibOn) navigator.vibrate?.(ms); };
export function setVibration(on) { vibOn = on; try { localStorage.setItem('reino-vib', on ? '1' : '0'); } catch { /* ignora */ } }
export const vibrationOn = () => vibOn;
// golpe forte: vibra o celular e o controle (rumble), proporcional à força k (0 a 1)
export function rumble(k = 1, ms = 0) {
  if (!vibOn) return; const d = ms || Math.round(40 + 140 * k);
  navigator.vibrate?.(k > .8 ? [d, 40, d * .6] : d);
  for (const g of navigator.getGamepads?.() || []) g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: d, strongMagnitude: Math.min(1, k), weakMagnitude: Math.min(1, k * .6) }).catch?.(() => {});
}
export function spellPop(icon, name, combo = false) {
  const el = $('spellpop');
  el.innerHTML = `<span>${icon}</span><b>${name}</b>`;
  el.classList.toggle('combo', combo);
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); // reinicia a animação CSS
  vibrate(combo ? [30, 40, 60] : 35);
}
