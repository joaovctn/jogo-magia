// Placar: envia para a API em ASP.NET Core quando API_URL estiver configurada;
// @imports-begin
import { replay } from './replay.js';
// @imports-end
// sempre guarda também um ranking local no aparelho (funciona sem internet).
import { API_URL } from '../config.js';
const KEY = 'reino-placar';
const local = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
export function savedName() { try { return localStorage.getItem('reino-nome') || ''; } catch { return ''; } }
// ficha de partida: pedida ao servidor no começo da batalha (o servidor mede a duração)
let token = null;
export async function startSession() {
  token = null; if (!API_URL) return;
  try { const r = await fetch(`${API_URL}/api/sessions`, { method: 'POST' }); if (r.ok) token = (await r.json()).token; } catch { /* sem internet: só placar local */ }
}
export async function submitScore(entry) {
  const e = { ...entry, name: entry.name.trim().slice(0, 16) || 'Mago', date: new Date().toISOString() };
  try { localStorage.setItem('reino-nome', e.name); } catch { /* ignora */ }
  const list = local(); list.push(e); list.sort((a, b) => b.score - a.score);
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20))); } catch { /* ignora */ }
  if (!API_URL) return { online: false };
  try {
    const r = await fetch(`${API_URL}/api/scores`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: e.name, score: e.score, wave: e.wave, mode: e.mode, durationSeconds: e.duration, token, replay: replay.ev }) });
    token = null; // vale uma vez só
    return { online: r.ok, ...(r.ok ? await r.json() : {}) };
  } catch { return { online: false }; }
}
export async function topScores(mode = 'battle') {
  if (API_URL) {
    try { const r = await fetch(`${API_URL}/api/scores?mode=${mode}&take=10`); if (r.ok) return { online: true, list: await r.json() }; } catch { /* cai no local */ }
  }
  return { online: false, list: local().filter(e => e.mode === mode).slice(0, 10) };
}
