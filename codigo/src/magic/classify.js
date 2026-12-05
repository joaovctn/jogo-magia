// Classificador de gestos: função pura (só matemática), por isso dá para testar
// automaticamente sem câmera. Recebe os 21 pontos da mão em pixels e os limites (calibração).
export const DEFAULT_CALIB = { pinchIn: .35, pinchOut: .6, ext: 1.15, thumb: .35, push: 1.5, down: 2.2, side: 2.4 };
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// medidas úteis para a calibração: tamanho da palma e abertura da pinça
export function measure(p) {
  const size = d2(p[0], p[9]);
  return { size, gap: d2(p[4], p[8]) / size };
}
// dedos em pé de cada gesto (indicador, médio, anelar, mínimo): base da histerese abaixo
const UP = { point: [1, 0, 0, 0], open: [1, 1, 1, 1], bolt: [1, 1, 0, 0], three: [1, 1, 1, 0], horns: [1, 0, 0, 1], shaka: [0, 0, 0, 1], fist: [0, 0, 0, 0], thumb: [0, 0, 0, 0] };
export const HYST = .07;
// prev = gesto estável anterior. Histerese por dedo: para um dedo dobrado passar a contar como
// esticado precisa de ext + 0,07; para um esticado voltar a dobrado, cair abaixo de ext − 0,07.
// Motivo (dados reais do diagnóstico): no punho, a junta do indicador chega a 1,18 e virava "apontar".
export function classify(p, stroking = false, C = DEFAULT_CALIB, prev = null) {
  const w = p[0], { size, gap } = measure(p);
  // pinça com "histerese": entra com um limite e só sai com outro maior, então tremer não solta
  if (gap < (stroking ? C.pinchOut : C.pinchIn) && (stroking || d2(p[8], w) > size * 1.1)) return 'pinch';
  // dedo esticado = ponta mais longe do pulso que a articulação do meio
  const was = UP[prev];
  const up = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([a, b], f) => d2(p[a], w) > d2(p[b], w) * (was ? C.ext + (was[f] ? -HYST : HYST) : C.ext));
  const [i, m, r, k] = up, n = up.filter(Boolean).length;
  if (n === 0) {
    const thumbUp = d2(p[4], p[9]) > size * .95 && p[4].y < p[5].y - size * C.thumb && p[4].y < p[3].y;
    return thumbUp ? 'thumb' : 'fist';
  }
  if (i && k && !m && !r) return 'horns';
  // 🤙 só o mindinho em pé e o polegar bem aberto (longe da base do mindinho)
  if (k && n === 1 && d2(p[4], p[17]) > size * .95) return 'shaka';
  if (i && m && r && !k) return 'three';
  if (i && m && !r && !k) return 'bolt';
  if (i && n === 1) return 'point';
  if (n === 4) return 'open';
  return 'none';
}
// movimento com a mão aberta: empurrar (a mão "cresce"), bater para baixo, varrer
export function motionOf(vx, vy, growth, C = DEFAULT_CALIB) {
  if (growth > C.push) return 'push';
  if (vy > C.down && vy > Math.abs(vx) * 1.3) return 'down';
  if (Math.abs(vx) > C.side && Math.abs(vx) > Math.abs(vy) * 1.3) return vx > 0 ? 'right' : 'left';
  return null;
}
// Números que o classificador usa, para a tela de diagnóstico mostrar ao vivo.
export function explain(p, C = DEFAULT_CALIB) {
  const w = p[0], { size, gap } = measure(p);
  const ext = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([a, b]) => d2(p[a], w) / (d2(p[b], w) || 1));
  return { size, gap, ext, extLimit: C.ext, thumbFar: d2(p[4], p[9]) / size, thumbLift: (p[5].y - p[4].y) / size, shaka: d2(p[4], p[17]) / size };
}

// ===== certeza de cada gesto (0 a 1), para o Treino de gestos (ui/trainer.js) =====
// Nota de cada dedo: 50% no limite, 100% bem longe dele (para cima = esticado, para baixo = dobrado).
// A nota do gesto é a do PIOR dedo: basta um dedo em dúvida para o gesto falhar.
const UPS = { point: [1, 0, 0, 0], open: [1, 1, 1, 1], bolt: [1, 1, 0, 0], three: [1, 1, 1, 0], horns: [1, 0, 0, 1], shaka: [0, 0, 0, 1], fist: [0, 0, 0, 0], thumb: [0, 0, 0, 0] };
const cl = v => Math.max(0, Math.min(1, v));
export function scores(raw, C = DEFAULT_CALIB) {
  const e = explain(raw, C), up = e.ext.map(x => cl(.5 + (x - C.ext) / .3));
  const pat = g => Math.min(...UPS[g].map((u, f) => u ? up[f] : 1 - up[f]));
  const lift = cl(.5 + (e.thumbLift - C.thumb) / .3), far = cl(.5 + (e.shaka - .95) / .3);
  const s = {};
  for (const g of Object.keys(UPS)) s[g] = pat(g);
  s.thumb = Math.min(s.thumb, lift); s.fist = Math.min(s.fist, 1 - lift * .8); s.shaka = Math.min(s.shaka, far);
  s.pinch = cl(1 - (e.gap - C.pinchIn * .5) / (C.pinchOut - C.pinchIn * .5));
  return { s, ext: e.ext };
}
