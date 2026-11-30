// Placar ao vivo: conecta no hub SignalR da API e mostra um aviso quando alguém entra no top 20.
// @imports-begin
import { API_URL } from '../config.js';
import { toast } from '../meta/achievements.js';
// @imports-end
// O cliente do SignalR (~50 KB) só é baixado se a API estiver configurada (API_URL).
let conn = null;
export async function startLive() {
  if (!API_URL || conn) return;
  try {
    if (!window.signalR) await new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'https://unpkg.com/@microsoft/signalr@8.0.7/dist/browser/signalr.min.js'; s.onload = ok; s.onerror = err; document.head.appendChild(s); });
    conn = new window.signalR.HubConnectionBuilder()
      .withUrl(API_URL + '/hubs/scores', { withCredentials: false }) // sem cookies: o placar é público
      .withAutomaticReconnect([0, 2000, 10000, 30000]) // caiu a conexão? tenta de novo sozinho
      .build();
    conn.on('newScore', s => toast(`🏆 ${String(s.name).slice(0, 16)} fez ${s.score} pontos`, `#${s.rank} no placar · onda ${s.wave}`));
    await conn.start();
  } catch { conn = null; /* sem placar ao vivo: o jogo segue normal */ }
}
