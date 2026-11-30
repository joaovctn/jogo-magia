// Números de UMA partida, para a tela de resultado (as estatísticas gerais ficam em stats.js).
// O recorde anterior é guardado no começo: no fim da partida o stats2.best já pode ter sido
// atualizado com a pontuação nova, e aí a comparação daria sempre "igual".
export const match = { casts: {}, maxCombo: 0, maxStyle: 1, dmg: 0, kills: 0, hurt: 0, prevBest: 0, t0: 0 };
export function resetMatch(prevBest) {
  Object.assign(match, { casts: {}, maxCombo: 0, maxStyle: 1, dmg: 0, kills: 0, hurt: 0, prevBest: prevBest || 0, t0: performance.now() });
}
export const mCast = id => { match.casts[id] = (match.casts[id] || 0) + 1; };
export function topSpell() { let best = null, n = 0; for (const [id, c] of Object.entries(match.casts)) if (c > n) { n = c; best = id; } return best ? { id: best, n } : null; }
