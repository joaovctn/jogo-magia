// Gestos personalizados (parte pura: sem tela, testável no Node).
// O jogador grava um gesto (algumas dezenas de leituras da mão) e liga a uma magia.
// Para comparar mãos de tamanhos e posições diferentes, cada leitura vira um "vetor normalizado":
//   1) o pulso (ponto 0) vai para a origem;   2) tudo é dividido pelo tamanho pulso→junta do dedo
//   médio (ponto 9), então mão perto ou longe da câmera dá o mesmo resultado;   3) a mão é girada
//   no plano da tela para o dedo médio apontar para cima, então uma mão inclinada também casa.
// Reconhecer = achar a amostra gravada mais próxima (vizinho mais próximo). Se a distância for
// menor que o limite daquele gesto (medido no próprio treino), é ele.

export function featureOf(raw) {
  const o = raw[0], m = raw[9], dx = m.x - o.x, dy = m.y - o.y, s = Math.hypot(dx, dy) || 1e-6;
  const a = Math.atan2(dx, -dy), c = Math.cos(-a), sn = Math.sin(-a), v = [];
  for (let i = 1; i < 21; i++) {
    const x = (raw[i].x - o.x) / s, y = (raw[i].y - o.y) / s, z = ((raw[i].z || 0) - (o.z || 0)) / s;
    v.push(x * c - y * sn, x * sn + y * c, z * .5); // z pesa menos: a profundidade do rastreador oscila mais
  }
  return v;
}
export function dist(a, b) { let t = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; t += d * d; } return Math.sqrt(t / (a.length / 3)); }
// limite do gesto: quão parecidas as amostras são entre si, com folga (mín. .12, máx. .45)
export function thresholdOf(samples) {
  if (samples.length < 2) return .25;
  let sum = 0;
  for (const s of samples) { let best = Infinity; for (const o of samples) if (o !== s) best = Math.min(best, dist(s, o)); sum += best; }
  return Math.min(.45, Math.max(.12, (sum / samples.length) * 3));
}
// devolve { g, d } do gesto mais parecido (ou null): só aceita se ficar dentro do limite dele
// e claramente melhor que o segundo colocado (evita confundir dois gestos parecidos)
export function matchCustom(raw, list) {
  if (!list?.length || !raw) return null;
  const f = featureOf(raw); let best = null, second = Infinity;
  for (const g of list) {
    let d = Infinity; for (const s of g.samples) d = Math.min(d, dist(f, s));
    if (!best || d < best.d) { if (best) second = best.d; best = { g, d }; } else second = Math.min(second, d);
  }
  if (!best || best.d > best.g.th || best.d > second * .8) return null;
  return best;
}
