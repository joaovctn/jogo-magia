// Métricas anônimas: vão para a sua API (/api/events) em lotes, só se API_URL estiver configurada
// @imports-begin
import { API_URL } from '../config.js';
import { settings } from '../core/settings.js';
// @imports-end
// e o jogador não desligar em Configurações. Nada pessoal: só um id aleatório desta instalação.
const q = [];
const sid = (() => { try { let s = localStorage.getItem('reino-sid'); if (!s) { s = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 20); localStorage.setItem('reino-sid', s); } return s; } catch { return 'anonimo00'; } })();
export function track(type, label = null, value = 0) {
  if (!API_URL || settings.telemetry === false) return;
  q.push({ session: sid, type, label, value }); if (q.length > 40) flush();
}
export function flush() {
  if (!q.length || !API_URL) return;
  const body = JSON.stringify(q.splice(0, 50));
  try { if (!navigator.sendBeacon?.(`${API_URL}/api/events`, new Blob([body], { type: 'application/json' }))) fetch(`${API_URL}/api/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }); } catch { /* ignora */ }
}
setInterval(flush, 30000);
addEventListener('pagehide', flush);
