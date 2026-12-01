// Estatísticas do mago (salvas no aparelho). Fica num módulo sem dependências
// para qualquer parte do jogo poder contar coisas sem criar import circular.
export const stats2 = { kills: 0, casts: 0, chests: 0, shrines: 0, games: 0, waves: 0, bosses: 0, dragons: 0, combos: 0, combo: 0, time: 0, best: 0, burned: 0, story: 0 };
import { loadJSON, saveJSON } from '../core/store.js'; // store.js também não depende de nada
Object.assign(stats2, loadJSON('reino-stats', {}, m => { for (const k in m) if (!Number.isFinite(m[k])) delete m[k]; return m; }));
export const statHooks = []; // as conquistas escutam aqui
let dirty = false;
const changed = k => { dirty = true; for (const h of statHooks) h(k); };
export function stat(k, n) { stats2[k] = (stats2[k] || 0) + n; changed(k); }
export function statMax(k, v) { if (v > (stats2[k] || 0)) { stats2[k] = v; changed(k); } }
export function flushStats(force) { if (!dirty && !force) return; dirty = false; saveJSON('reino-stats', stats2); }
