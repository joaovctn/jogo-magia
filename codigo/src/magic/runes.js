// Reconhecedor de runas desenhadas no ar: algoritmo "$1 Unistroke Recognizer" (Wobbrock, 2007).
// Ideia: deixar qualquer desenho "padronizado" antes de comparar com os modelos:
//   1) reamostrar em 64 pontos igualmente espaçados (não importa a velocidade do traço);
//   2) girar para o ângulo "indicativo" (do centro até o primeiro ponto);
//   3) escalar para um quadrado e 4) mover o centro para a origem.
// Depois mede a distância média ponto a ponto até cada modelo, testando pequenos giros.
// Módulo puro (sem tela): dá para testar no Node.
const N = 64, SQ = 250, PHI = .5 * (-1 + Math.sqrt(5)), RANGE = Math.PI / 4, PREC = Math.PI / 90;
const HALF_DIAG = .5 * Math.sqrt(2 * SQ * SQ);

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pathLength = pts => { let d = 0; for (let i = 1; i < pts.length; i++) d += dist(pts[i - 1], pts[i]); return d; };
function resample(pts, n = N) {
  const I = pathLength(pts) / (n - 1), out = [{ ...pts[0] }]; let D = 0; const p = pts.map(q => ({ ...q }));
  for (let i = 1; i < p.length; i++) {
    const d = dist(p[i - 1], p[i]);
    if (D + d >= I && d > 0) {
      const q = { x: p[i - 1].x + (I - D) / d * (p[i].x - p[i - 1].x), y: p[i - 1].y + (I - D) / d * (p[i].y - p[i - 1].y) };
      out.push(q); p.splice(i, 0, q); D = 0;
    } else D += d;
  }
  while (out.length < n) out.push({ ...p[p.length - 1] });
  return out.slice(0, n);
}
const centroid = pts => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
function rotateBy(pts, a) { const c = centroid(pts), cos = Math.cos(a), sin = Math.sin(a); return pts.map(p => ({ x: (p.x - c.x) * cos - (p.y - c.y) * sin + c.x, y: (p.x - c.x) * sin + (p.y - c.y) * cos + c.y })); }
function normalize(raw) {
  let pts = resample(raw);
  const c = centroid(pts); pts = rotateBy(pts, -Math.atan2(c.y - pts[0].y, c.x - pts[0].x));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), w = Math.max(...xs) - Math.min(...xs) || 1, h = Math.max(...ys) - Math.min(...ys) || 1;
  pts = pts.map(p => ({ x: p.x * SQ / w, y: p.y * SQ / h }));
  const c2 = centroid(pts); return pts.map(p => ({ x: p.x - c2.x, y: p.y - c2.y }));
}
const pathDistance = (a, b) => a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length;
function distanceAtBestAngle(pts, T) { // busca pela razão áurea do giro que mais aproxima
  let a = -RANGE, b = RANGE, x1 = PHI * a + (1 - PHI) * b, f1 = pathDistance(rotateBy(pts, x1), T), x2 = (1 - PHI) * a + PHI * b, f2 = pathDistance(rotateBy(pts, x2), T);
  while (Math.abs(b - a) > PREC) {
    if (f1 < f2) { b = x2; x2 = x1; f2 = f1; x1 = PHI * a + (1 - PHI) * b; f1 = pathDistance(rotateBy(pts, x1), T); }
    else { a = x1; x1 = x2; f1 = f2; x2 = (1 - PHI) * a + PHI * b; f2 = pathDistance(rotateBy(pts, x2), T); }
  }
  return Math.min(f1, f2);
}
// modelos gerados por código (círculo, triângulo, zigue-zague e quadrado), nos dois sentidos
const poly = (corners, k = 12) => { const out = []; for (let i = 0; i < corners.length - 1; i++) for (let j = 0; j < k; j++) { const t = j / k, a = corners[i], b = corners[i + 1]; out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); } out.push(corners[corners.length - 1]); return out; };
const SHAPES = {
  circle: Array.from({ length: 49 }, (_, i) => ({ x: Math.cos(-Math.PI / 2 + i / 48 * Math.PI * 2), y: Math.sin(-Math.PI / 2 + i / 48 * Math.PI * 2) })),
  triangle: poly([{ x: 0, y: -1 }, { x: .9, y: .7 }, { x: -.9, y: .7 }, { x: 0, y: -1 }]),
  zigzag: poly([{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: 1, y: 1 }]),
  square: poly([{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }, { x: -1, y: -1 }]),
  // ampulheta: um Z que volta ao começo pela diagonal (fechado, ao contrário do zigue-zague)
  hourglass: poly([{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: 1, y: 1 }, { x: -1, y: -1 }])
};
const TEMPLATES = [];
for (const [name, pts] of Object.entries(SHAPES)) {
  TEMPLATES.push({ name, pts: normalize(pts) }, { name, pts: normalize([...pts].reverse()) });
  TEMPLATES.push({ name, pts: normalize(pts.map(p => ({ x: -p.x, y: p.y }))) }); // espelhado (outro sentido)
}
export const RUNE_NAMES = Object.keys(SHAPES);
export function recognize(raw) {
  if (raw.length < 10 || pathLength(raw) < 1) return { name: null, score: 0 };
  const pts = normalize(raw); let best = Infinity, name = null;
  for (const T of TEMPLATES) { const d = distanceAtBestAngle(pts, T.pts); if (d < best) { best = d; name = T.name; } }
  return { name, score: 1 - best / HALF_DIAG };
}
// o traço é fechado? (círculo, triângulo e quadrado voltam perto do começo)
export const closedness = raw => dist(raw[0], raw[raw.length - 1]) / (pathLength(raw) || 1);
