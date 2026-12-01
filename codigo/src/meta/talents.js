// Talentos: progressão permanente. Cada partida rende cristais, que compram melhorias
// @imports-begin
import { D } from '../config.js';
import { statMax } from './stats.js';
import { loadJSON, num, saveJSON } from '../core/store.js';
// @imports-end
// salvas no aparelho (localStorage) e aplicadas no começo de toda partida.
import { stats, mods } from '../state.js';
export const TALENTS = [
  { id: 'vida', icon: '❤️', name: 'Vigor', desc: '+15 de vida máxima por nível', cost: [5, 10, 20], apply: l => { stats.maxHp += 15 * l; stats.hp = stats.maxHp; } },
  { id: 'mana', icon: '💧', name: 'Fonte arcana', desc: '+12% de regeneração de mana por nível', cost: [5, 10, 20], apply: l => mods.manaRegen *= 1 + .12 * l },
  { id: 'dano', icon: '🔥', name: 'Poder bruto', desc: '+8% de dano por nível', cost: [8, 15, 25], apply: l => mods.dmg *= 1 + .08 * l },
  { id: 'custo', icon: '📜', name: 'Economia', desc: '-6% no custo das magias por nível', cost: [6, 12, 22], apply: l => mods.cost *= 1 - .06 * l },
  { id: 'gelo', icon: '❄️', name: 'Inverno', desc: 'Congela 20% mais rápido por nível', cost: [8, 16], apply: l => mods.freeze *= 1 + .2 * l },
  { id: 'vamp', icon: '🩸', name: 'Sede', desc: 'Cada inimigo derrotado cura 2 por nível', cost: [10, 20], apply: l => mods.vamp += 2 * l },
  { id: 'raio', icon: '⚡', name: 'Condutor', desc: 'Raios saltam para +1 inimigo por nível', cost: [12, 24], apply: l => mods.chain += l },
  { id: 'familiar', icon: '🦉', name: 'Familiar', desc: 'Um espírito voa ao seu lado e ataca sozinho. Mais rápido e forte a cada nível', cost: [15, 25, 40], apply: () => {} },
  { id: 'bencao', icon: '🎁', name: 'Bênção', desc: 'A batalha já começa com uma melhoria aleatória', cost: [25], apply: () => {} }
];
export const meta = { crystals: 0, levels: {}, story: 0, best: 0 };
Object.assign(meta, loadJSON('reino-meta', {}, m => {
  // conserta campos que, se viessem estragados, quebrariam telas inteiras
  m.crystals = num(m.crystals); m.story = num(m.story, 0, 0, 99); m.best = num(m.best);
  if (typeof m.levels !== 'object' || !m.levels) m.levels = {};
  if (m.inv && !Array.isArray(m.inv)) m.inv = [];
  if (m.lvl && (typeof m.lvl !== 'object' || !Number.isFinite(m.lvl.level))) delete m.lvl;
  return m;
}));
const save = () => saveJSON('reino-meta', meta);
export const saveMeta = () => save();
export const level = id => meta.levels[id] || 0;
export const nextCost = t => t.cost[level(t.id)];
export function buy(id) {
  const t = TALENTS.find(x => x.id === id), c = nextCost(t);
  if (c === undefined || meta.crystals < c) return false;
  meta.crystals -= c; meta.levels[id] = level(id) + 1; save(); return true;
}
export function applyTalents() { for (const t of TALENTS) if (level(t.id)) t.apply(level(t.id)); }
// cristais: 1 a cada 120 pontos, mais o prêmio da missão
export function earn(score, bonus = 0) { const n = Math.round((Math.floor(score / 120) + bonus) * D().reward); meta.crystals += n; meta.best = Math.max(meta.best, score); save(); return n; }
export function storyDone(id) { meta.story = Math.max(meta.story, id); save(); statMax('story', meta.story); }
