// Classificador de gestos: função pura (só matemática), por isso dá para testar
// automaticamente sem câmera. Recebe os 21 pontos da mão em pixels e os limites (calibração).
export const DEFAULT_CALIB = { pinchIn: .35, pinchOut: .6, ext: 1.15, thumb: .35, push: 1.5, down: 2.2, side: 2.4 };
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// medidas úteis para a calibração: tamanho da palma e abertura da pinça
export function measure(p) {
  const size = d2(p[0], p[9]);
  return { size, gap: d2(p[4], p[8]) / size };
}
export function classify(p, stroking = false, C = DEFAULT_CALIB) {
  const w = p[0], { size, gap } = measure(p);
  // pinça com "histerese": entra com um limite e só sai com outro maior, então tremer não solta
  if (gap < (stroking ? C.pinchOut : C.pinchIn) && (stroking || d2(p[8], w) > size * 1.1)) return 'pinch';
  // dedo esticado = ponta mais longe do pulso que a articulação do meio
  const up = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([a, b]) => d2(p[a], w) > d2(p[b], w) * C.ext);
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
