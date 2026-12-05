// Modo batalha: ondas de inimigos, chefão a cada 5 ondas e melhorias (cartas) entre as ondas.
// @imports-begin
import { dailyFx } from '../meta/daily.js';
import { stat, statMax } from '../meta/stats.js';
import { track } from '../meta/telemetry.js';
import { isGuestBattle } from '../net/coop.js';
import { recWave } from '../meta/replay.js';
import { regionType } from '../world/regions.js';
import { match } from '../meta/matchstats.js';
import { rollTheme, themeType } from './director.js';
// @imports-end
import { Q } from '../config.js';
import { S, stats, mods } from '../state.js';
import { rand, pick } from '../core/util.js';
import { sound } from '../core/audio.js';
import { enemies, spawnEnemy } from './enemies.js';
import { banner, showPerks } from '../ui/hud.js';
import { level } from '../meta/talents.js';

export const battle = { on: false, wave: 0, toSpawn: 0, spawnT: 0, breakT: 0, kills: 0, boss: null, choosing: false };
export const tokens = new Set(); // quem pode atacar corpo a corpo agora

// melhorias: cada uma muda um modificador usado pelas magias
export const PERKS = [
  { id: 'regen', icon: '💧', name: 'Mana fluida', desc: '+35% de regeneração de mana', apply: () => mods.manaRegen *= 1.35 },
  { id: 'dmg', icon: '🔥', name: 'Fúria arcana', desc: '+25% de dano em todas as magias', apply: () => mods.dmg *= 1.25 },
  { id: 'cheap', icon: '📜', name: 'Pergaminho antigo', desc: 'Magias custam 15% menos mana', apply: () => mods.cost *= .85 },
  { id: 'chain', icon: '⚡', name: 'Corrente', desc: 'Cada raio salta para mais 2 inimigos', apply: () => mods.chain += 2 },
  { id: 'meteors', icon: '☄️', name: 'Chuva de meteoros', desc: 'O meteoro cai em dobro', apply: () => mods.meteors = 2, once: true },
  { id: 'echo', icon: '💥', name: 'Eco', desc: 'A onda de choque dispara duas vezes', apply: () => mods.echo = true, once: true },
  { id: 'freeze', icon: '❄️', name: 'Gelo profundo', desc: 'Congela 50% mais rápido e por mais tempo', apply: () => mods.freeze *= 1.5 },
  { id: 'tornado', icon: '🌪️', name: 'Olho do furacão', desc: 'Tornados duram 4 s a mais', apply: () => mods.tornado += 4 },
  { id: 'vamp', icon: '🩸', name: 'Vampirismo arcano', desc: 'Cada inimigo derrotado cura 4 de vida', apply: () => mods.vamp += 4 },
  { id: 'hp', icon: '🪨', name: 'Pele de pedra', desc: '+30 de vida máxima (e cura tudo)', apply: () => { stats.maxHp += 30; stats.hp = stats.maxHp; } },
  { id: 'reflect', icon: '🛡️', name: 'Espelho', desc: 'Tiros devolvidos pelo escudo causam o dobro', apply: () => mods.reflect *= 2 },
  { id: 'fire', icon: '🗡️', name: 'Lâmina flamejante', desc: 'O corte deixa um rastro de fogo', apply: () => mods.slashFire = true, once: true }
];
const taken = new Set();

export function startBattle(limit = 0, onDone = null) {
  Object.assign(battle, { on: true, wave: 0, toSpawn: 0, spawnT: 1, breakT: 0, kills: 0, boss: null, choosing: false, limit, onDone });
  if (level('bencao')) { const p = PERKS[Math.random() * PERKS.length | 0]; p.apply(); taken.add(p.id); banner(`🎁 Bênção: ${p.name}`, 3); }
  taken.clear(); tokens.clear();
  nextWave();
}
function nextWave() {
  if (battle.wave > 0) { stat('wavesWon', 1); if (match.hurt === battle.hurt0) stat('flawless', 1); } // missões: ondas vencidas / sem dano
  battle.hurt0 = match.hurt;
  battle.wave++; battle.breakT = 0; recWave(battle.wave); statMax('waves', battle.wave); track('wave_reached', S.daily ? 'daily' : 'battle', battle.wave);
  const bossWave = battle.wave % 5 === 0;
  const theme = bossWave ? null : rollTheme(battle.wave);
  battle.toSpawn = Math.round((bossWave ? 4 + battle.wave : 3 + battle.wave * 2) * dailyFx.horde * (theme?.count || 1));
  if (bossWave) {
    const type = battle.wave % 15 === 0 ? 'lich' : battle.wave % 10 === 0 ? 'dragon' : 'boss';
    battle.boss = spawnEnemy(type); banner({ lich: 'O Lich se ergue dos mortos!', dragon: 'Um dragão surge no céu!', boss: 'O Colosso despertou!' }[type], 3.5); sound.roar();
  }
  else banner(theme ? `Onda ${battle.wave} · ${theme.name}` : `Onda ${battle.wave}`, theme ? 3 : 2);
}
function pickType() {
  const w = battle.wave, r = Math.random();
  const th = themeType(); if (th) return th; // onda temática
  const reg = regionType(); if (reg && (w >= 2 || reg !== 'golem')) return reg; // lutando dentro de uma região: inimigos dela
  if (w >= 3 && r < .08 + w * .015) return 'golem';
  if (w >= 4 && r < .14) return 'necro';
  if (w >= 3 && r < .2) return 'shaman';
  if (w >= 5 && r < .24) return 'warden';
  if (w >= 3 && r < .3) return 'slime';
  if (w >= 4 && r < .34) return 'assassin';
  if (w >= 2 && r < .42) return 'archer';
  if (w >= 2 && r < .6) return 'wisp';
  return 'knight';
}
export function updateBattle(dt, now) {
  if (!battle.on || battle.choosing || isGuestBattle()) return; // no cooperativo, quem gera as ondas é o servidor
  const alive = enemies.filter(e => e.alive).length;
  if (battle.toSpawn > 0 && alive < Q.enemies && (battle.spawnT -= dt) <= 0) {
    // chegam em grupos de 2 ou 3, como um esquadrão
    const type0 = pickType(), n = Math.min(battle.toSpawn, type0 === 'bat' ? 5 : type0 === 'harpy' ? 4 : Math.random() < .5 ? 2 : 3), first = spawnEnemy(type0); // morcego vem em bando de 5
    for (let i = 1; i < n && first; i++) spawnEnemy(type0 === 'bat' ? 'bat' : pickType(), first.pos.clone().add({ x: rand(-6, 6), y: 0, z: rand(-6, 6) }));
    battle.toSpawn -= n; battle.spawnT = Math.max(1.2, 4 - battle.wave * .2);
  }
  if (battle.boss && !battle.boss.alive) battle.boss = null;
  if (battle.toSpawn <= 0 && alive === 0) {
    if (battle.breakT === 0) {
      battle.breakT = 1.5; banner('Onda concluída!'); if (!dailyFx.noHeal) stats.hp = Math.min(stats.maxHp, stats.hp + 25);
    } else if ((battle.breakT -= dt) <= 0 && battle.limit && battle.wave >= battle.limit) {
      battle.on = false; battle.onDone?.();
    } else if (battle.breakT <= 0) {
      // escolha de melhoria: o jogo pausa até o jogador decidir
      const pool = PERKS.filter(p => !(p.once && taken.has(p.id))), cards = [];
      while (cards.length < 3 && pool.length) cards.push(pool.splice(Math.random() * pool.length | 0, 1)[0]);
      battle.choosing = true;
      showPerks(cards, p => { p.apply(); taken.add(p.id); battle.choosing = false; sound.perk(); nextWave(); });
    }
  }
  if (now - stats.lastHurt > 4000) stats.hp = Math.min(stats.maxHp, stats.hp + 2 * dt);
}
