// Diretor de ritmo: decide o "clima" de cada onda e ajusta a dificuldade sem o jogador perceber.
// @imports-begin
import { battle } from './battle.js';
import { S, stats } from '../state.js';
import { match } from '../meta/matchstats.js';
// @imports-end
//
// 1) ONDAS TEMÁTICAS — a partir da onda 3, cerca de metade das ondas ganha um tema que muda o
//    jeito de jogar (enxame rápido pede área; muralha pede raio/gelo; flechas pedem movimento).
// 2) DIFICULDADE ADAPTATIVA — a cada 10 s olha quanto dano você tomou e quantos derrubou.
//    Apanhando muito → os próximos inimigos nascem um pouco mais fracos (até −25%).
//    Passando fácil → um pouco mais fortes (até +30%). Muda devagar (±4–6% por vez) para não
//    "dar para sentir" a mão do jogo. Fica fora do desafio diário (lá todos têm o mesmo jogo).
export const THEMES = {
  enxame: { name: '🦇 Enxame! Use magias de área', types: ['bat', 'bat', 'wisp'], count: 1.7, min: 3 },
  flechas: { name: '🏹 Chuva de flechas! Não fique parado', types: ['archer', 'archer', 'knight'], count: 1, min: 3 },
  mortos: { name: '💀 Noite dos mortos', types: ['skeleton', 'skeleton', 'necro'], count: 1.2, min: 4 },
  muralha: { name: '🛡️ Muralha! Raio quebra bolhas, gelo segura gigantes', types: ['golem', 'warden', 'knight'], count: .7, min: 5 },
  sombras: { name: '👻 Sombras! Ataque logo depois do golpe delas', types: ['assassin', 'specter'], count: .9, min: 6 },
  espelhos: { name: '🪞 Espelhos! O corte reflete — use outras magias', types: ['mirror', 'mirror', 'knight'], count: .8, min: 4 },
  harpias: { name: '🦅 Harpias! Só o RAIO as derruba (✌️ Tempestade)', types: ['harpy', 'harpy', 'harpy', 'archer'], count: 1.3, min: 5 },
  escavadores: { name: '⛏️ Escavadores! Use o TERREMOTO para arrancá-los', types: ['digger', 'digger', 'skeleton'], count: .8, min: 6 },
  elementos: { name: '🔥❄️⚡ Fúria elemental! Use o elemento oposto', types: ['efire', 'eice', 'estorm'], count: .9, min: 6 }
};
export const director = { dda: 1, t: 0, hurt0: 0, kills0: 0, theme: null };
export function resetDirector() { Object.assign(director, { dda: 1, t: 0, hurt0: 0, kills0: 0, theme: null }); }
// sorteia o tema da próxima onda (ondas de chefe ficam sem tema)
export function rollTheme(w) {
  director.theme = null;
  if (w < 3 || w % 5 === 0 || Math.random() < .45) return null;
  const pool = Object.values(THEMES).filter(t => t.min <= w);
  return (director.theme = pool[Math.floor(Math.random() * pool.length)]);
}
export const themeType = () => director.theme && Math.random() < .75 ? director.theme.types[Math.floor(Math.random() * director.theme.types.length)] : null;
const adaptive = () => battle.on && !S.daily && S.mode !== 'free';
export const ddaHp = () => adaptive() ? director.dda : 1;
export const ddaDmg = () => adaptive() ? Math.sqrt(director.dda) : 1;
export function updateDirector(dt) {
  if (!adaptive() || battle.choosing) return;
  if ((director.t += dt) < 10) return;
  director.t = 0;
  const hurt = match.hurt - director.hurt0, kills = match.kills - director.kills0, hp = stats.hp / stats.maxHp;
  director.hurt0 = match.hurt; director.kills0 = match.kills;
  if (hurt > 25 || hp < .35) director.dda = Math.max(.75, director.dda - .06);
  else if (hurt < 5 && hp > .7 && kills >= 3) director.dda = Math.min(1.3, director.dda + .04);
}
