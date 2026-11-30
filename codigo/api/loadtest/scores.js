// Teste de carga da API com k6 (https://k6.io): simula muitos jogadores mandando placar ao mesmo tempo.
//   k6 run -e API=http://localhost:5000 scores.js
// Cada "usuário virtual" faz o que o jogo faz: pede a ficha da partida, espera, manda o placar com replay.
import http from 'k6/http';
import { check, sleep } from 'k6';

const API = __ENV.API || 'http://localhost:5000';
export const options = {
  stages: [
    { duration: '30s', target: 50 },   // sobe até 50 jogadores simultâneos
    { duration: '1m', target: 200 },   // aperta até 200
    { duration: '30s', target: 0 }     // desce
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],                 // menos de 1% de erro
    'http_req_duration{name:top10}': ['p(95)<300'], // 95% das consultas do top 10 abaixo de 300 ms
    'http_req_duration{name:submit}': ['p(95)<800']
  }
};
const json = { headers: { 'Content-Type': 'application/json' } };
export default function () {
  // 1) consulta o top 10 (o que mais acontece de verdade)
  check(http.get(`${API}/api/scores?mode=battle&take=10`, { tags: { name: 'top10' } }), { 'top10 200': r => r.status === 200 });
  // 2) ficha da partida
  const s = http.post(`${API}/api/sessions`, null, { tags: { name: 'session' } });
  if (!check(s, { 'ficha 200': r => r.status === 200 })) return;
  sleep(1);
  // 3) placar com replay coerente: onda 1 + 3 cavaleiros (10 pontos cada)
  const replay = [[0, 'w', 1], [0.5, 'k', 'knight', 1], [0.8, 'k', 'knight', 1], [1.0, 'k', 'knight', 1]];
  const body = JSON.stringify({ name: `k6-${__VU}`, score: 30, wave: 1, mode: 'battle', durationSeconds: 1, token: s.json('token'), replay });
  check(http.post(`${API}/api/scores`, body, { ...json, tags: { name: 'submit' } }), { 'placar aceito': r => r.status === 201 });
  sleep(Math.random() * 2);
}
