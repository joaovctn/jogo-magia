// Desafio diário: a data vira a "semente" do sorteio, então todo mundo recebe
// @imports-begin
import { S, mods, stats } from '../state.js';
import { setWeather, weather } from '../core/weather.js';
import { day } from '../core/daynight.js';
// @imports-end
// os mesmos 2 modificadores no mesmo dia. Meta: sobreviver a 5 ondas.
export const MODS = [
  { id: 'fast', icon: '💨', name: 'Inimigos apressados', desc: 'Inimigos 30% mais rápidos', on: () => { dailyFx.speed = 1.3; } },
  { id: 'glass', icon: '🥀', name: 'Mago de vidro', desc: 'Você começa com 60 de vida', on: () => { stats.maxHp = 60; stats.hp = 60; } },
  { id: 'mana', icon: '💧', name: 'Maré de mana', desc: 'Mana regenera o dobro', on: () => { mods.manaRegen *= 2; } },
  { id: 'rain', icon: '⛈️', name: 'Tempestade eterna', desc: 'Chuva o tempo todo', on: () => { setWeather('rain'); weather.t = 9999; } },
  { id: 'night', icon: '🌑', name: 'Noite sem fim', desc: 'Fica de noite a partida inteira', on: () => { prev.cycle = S.dayCycle; S.dayCycle = false; day.t = .95; } },
  { id: 'tank', icon: '🪨', name: 'Inimigos blindados', desc: 'Inimigos com o dobro de vida, você com +50% de dano', on: () => { dailyFx.hp = 2; mods.dmg *= 1.5; } },
  { id: 'cheap', icon: '📜', name: 'Pergaminhos baratos', desc: 'Magias custam metade, mas não regeneram vida entre ondas', on: () => { mods.cost *= .5; dailyFx.noHeal = true; } },
  { id: 'horde', icon: '👥', name: 'Horda', desc: '50% mais inimigos por onda', on: () => { dailyFx.horde = 1.5; } }
];
export const dailyFx = { speed: 1, hp: 1, horde: 1, noHeal: false, on: false };
const prev = { cycle: null };
export const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export function dailyMods() {
  let s = today(); const r = () => ((s = Math.imul(s ^ (s >>> 13), 1274126177) + 7 >>> 0) / 4294967296);
  r(); r();
  const a = r() * MODS.length | 0; let b = r() * (MODS.length - 1) | 0; if (b >= a) b++;
  return [MODS[a], MODS[b]];
}
const KEY = 'reino-diario';
export function dailyRecord() { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v.date === today() ? v : { date: today(), best: 0, done: false }; } catch { return { date: today(), best: 0, done: false }; } }
export function saveDaily(score, done) {
  const v = dailyRecord(), first = done && !v.done;
  v.best = Math.max(v.best, score); v.done = v.done || done;
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignora */ }
  return first; // primeira vitória do dia ganha prêmio
}
export function applyDaily() { dailyFx.on = true; for (const m of dailyMods()) m.on(); }
export function resetDaily() {
  if (!dailyFx.on) return;
  Object.assign(dailyFx, { speed: 1, hp: 1, horde: 1, noHeal: false, on: false });
  if (prev.cycle !== null) { S.dayCycle = prev.cycle; prev.cycle = null; }
  if (weather.t > 999) setWeather('clear');
}
