// Retorno ao lançar: vibração do celular e um ícone grande que aparece e some.
import { $ } from '../core/util.js';
let vibOn = true;
try { vibOn = localStorage.getItem('reino-vib') !== '0'; } catch { /* ignora */ }
export const vibrate = ms => { if (vibOn) navigator.vibrate?.(ms); };
export function setVibration(on) { vibOn = on; try { localStorage.setItem('reino-vib', on ? '1' : '0'); } catch { /* ignora */ } }
export const vibrationOn = () => vibOn;
export function spellPop(icon, name, combo = false) {
  const el = $('spellpop');
  el.innerHTML = `<span>${icon}</span><b>${name}</b>`;
  el.classList.toggle('combo', combo);
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); // reinicia a animação CSS
  vibrate(combo ? [30, 40, 60] : 35);
}
