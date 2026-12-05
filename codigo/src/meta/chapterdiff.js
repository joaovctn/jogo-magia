// Dificuldade por capítulo (só na História): escolhida ao abrir o capítulo e lembrada para os próximos.
// @imports-begin
import { meta, saveMeta } from './talents.js';
import { S } from '../state.js';
// @imports-end
export const DIFFS = { easy: { name: '🌱 Fácil', hp: .7, dmg: .6, rew: .7, txt: 'Inimigos mais fracos · prêmio ×0,7' }, normal: { name: '⚔️ Normal', hp: 1, dmg: 1, rew: 1, txt: 'Como foi pensado' }, hard: { name: '🔥 Difícil', hp: 1.4, dmg: 1.4, rew: 1.6, txt: 'Inimigos +40% · prêmio ×1,6' } };
meta.chDiff ??= 'normal';
const cur = () => S.mode === 'story' ? DIFFS[meta.chDiff] || DIFFS.normal : DIFFS.normal;
export const chHp = () => cur().hp, chDmg = () => cur().dmg, chRew = () => cur().rew;
export function pickDifficulty(m, go) {
  let el = document.getElementById('diffpick');
  if (!el) { el = document.createElement('div'); el.id = 'diffpick'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:0;z-index:78;display:flex;align-items:center;justify-content:center;background:#05030fcc';
  el.innerHTML = `<div style="width:min(420px,92vw);padding:18px;border-radius:16px;background:#140e2b;border:1px solid #6d5bd0;color:#fff;font:14px system-ui;text-align:center"><b style="font-size:19px">${m.icon} ${m.name}</b><div style="opacity:.8;margin:6px 0 12px">Escolha a dificuldade</div>` +
    Object.entries(DIFFS).map(([k, d]) => `<button data-d="${k}" style="display:block;width:100%;margin:6px 0;padding:12px;border-radius:12px;${meta.chDiff === k ? 'outline:2px solid #fde047' : ''}">${d.name}<br><small style="opacity:.8">${d.txt}</small></button>`).join('') +
    '<button id="dpCancel" class="alt" style="width:100%;margin-top:6px">Voltar</button></div>';
  el.hidden = false;
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { meta.chDiff = b.dataset.d; saveMeta(); el.hidden = true; go(); });
  el.querySelector('#dpCancel').onclick = () => { el.hidden = true; };
}
