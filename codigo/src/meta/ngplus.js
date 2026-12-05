// Nova Jornada+: depois de vencer o Titã (capítulo 15), recomece a história mais difícil.
// @imports-begin
import { meta, saveMeta } from './talents.js';
import { S } from '../state.js';
import { banner } from '../ui/hud.js';
// @imports-end
// Cada nível: inimigos +50% de vida e +25% de dano, mais elites, e prêmios ×1,5.
// Fica fora do desafio diário e do duelo (lá todo mundo precisa do mesmo jogo).
meta.ng ??= 0;
export const ngOn = () => meta.ng > 0 && !S.daily && !S.duel;
export const ngHp = () => ngOn() ? 1 + .5 * meta.ng : 1;
export const ngDmg = () => ngOn() ? 1 + .25 * meta.ng : 1;
export const ngElite = () => ngOn() ? .06 * meta.ng : 0;
export const ngReward = () => ngOn() ? 1 + .5 * meta.ng : 1;
export function startNgPlus() { meta.ng++; meta.story = 0; saveMeta(); banner(`🔁 Nova Jornada+ ${meta.ng}: inimigos mais fortes, prêmios maiores!`, 4); }
