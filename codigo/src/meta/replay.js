// Gravador de replay do modo batalha: guarda o que deu pontos, em ordem, com o tempo da partida.
// A API refaz a conta com isso (ReplayValidator.cs) e recusa placares que não batem.
export const replay = { on: false, t0: 0, ev: [] };
const t = () => +((performance.now() - replay.t0) / 1000).toFixed(2);
export function startReplay() { replay.on = true; replay.t0 = performance.now(); replay.ev = []; }
export function stopReplay() { replay.on = false; }
const push = e => { if (replay.on && replay.ev.length < 6000) replay.ev.push(e); };
export const recKill = (type, combo, style = 1) => push(style > 1 ? [t(), 'k', type, combo, style] : [t(), 'k', type, combo]);
export const recCombo = () => push([t(), 'c']);
export const recBreak = kind => push([t(), 'd', kind === 'building' ? 'b' : kind === 'tree' ? 't' : 'o']);
export const recWave = n => push([t(), 'w', n]);
