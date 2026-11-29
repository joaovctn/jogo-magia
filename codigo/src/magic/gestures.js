// Gestos: lê a forma da mão (quais dedos estão esticados) e o movimento dela
// (empurrar para a câmera, bater para baixo, varrer para o lado).
import { S } from '../state.js';
import { d2, lerp } from '../core/util.js';
import { readLandmarks } from '../hand/tracking.js';

export function classify(p, stroking) {
  const w = p[0], size = d2(w, p[9]), gap = d2(p[4], p[8]) / size;
  // pinça com "histerese": entra com 0,35 e só sai com 0,6, então tremer não solta
  if (gap < (stroking ? .6 : .35) && (stroking || d2(p[8], w) > size * 1.1)) return 'pinch';
  // dedo esticado = ponta mais longe do pulso que a articulação do meio
  const up = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([a, b]) => d2(p[a], w) > d2(p[b], w) * 1.15);
  const [i, m, r, k] = up, n = up.filter(Boolean).length;
  if (n === 0) {
    const thumbUp = d2(p[4], p[9]) > size * .95 && p[4].y < p[5].y - size * .35 && p[4].y < p[3].y;
    return thumbUp ? 'thumb' : 'fist';
  }
  if (i && k && !m && !r) return 'horns';
  if (i && m && r && !k) return 'three';
  if (i && m && !r && !k) return 'bolt';
  if (i && n === 1) return 'point';
  if (n === 4) return 'open';
  return 'none';
}

export function updateHandInput(now) {
  const f = readLandmarks(now);
  if (!f) return;
  if (!f.lm) { if (S.hand && now - S.hand.seen > 250) S.hand = null; return; } // tolera falhas curtas
  const lm = f.lm, raw = lm.map(p => ({ x: p.x * f.w, y: p.y * f.h }));
  // espelha (efeito espelho) e amplia 1,5x: não precisa levar a mão até a borda da câmera
  const next = lm.map(p => ({ x: innerWidth * (.5 + (.5 - p.x) * 1.5), y: innerHeight * (.5 + (p.y - .5) * 1.5) }));
  const c = next[9];
  next.forEach((p, i) => { if (i !== 9) next[i] = { x: c.x + (p.x - c.x) * .7, y: c.y + (p.y - c.y) * .7 }; }); // encolhe em volta da palma
  const prev = S.hand;
  const pts = prev ? next.map((p, i) => ({ x: p.x * .6 + prev.pts[i].x * .4, y: p.y * .6 + prev.pts[i].y * .4 })) : next;
  // o gesto só muda depois de aparecer em 2 leituras seguidas: evita disparos por tremida
  const g0 = classify(raw, !!S.stroke), base = prev || { gesture: 'none', cand: g0, candN: 0 };
  const candN = g0 === base.cand ? base.candN + 1 : 1;
  const gesture = candN >= 2 || (g0 === 'pinch' && S.stroke) ? g0 : base.gesture;
  // movimento: velocidade da palma na tela e quanto a mão "cresce" (indo para a câmera)
  const size = d2(raw[0], raw[9]) / f.h;
  let vel = { x: 0, y: 0 }, growth = 0, motion = null;
  if (prev) {
    const dt = Math.max(.016, (now - prev.seen) / 1000);
    vel = { x: lerp(prev.vel.x, (pts[9].x - prev.pts[9].x) / dt, .5), y: lerp(prev.vel.y, (pts[9].y - prev.pts[9].y) / dt, .5) };
    growth = lerp(prev.growth, (size - prev.size) / prev.size / dt, .5);
    if (gesture === 'open' && prev.gesture === 'open') {
      const vx = vel.x / innerHeight, vy = vel.y / innerHeight;
      if (growth > 1.5) motion = 'push';
      else if (vy > 2.2 && vy > Math.abs(vx) * 1.3) motion = 'down';
      else if (Math.abs(vx) > 2.4 && Math.abs(vx) > Math.abs(vy) * 1.3) motion = vx > 0 ? 'right' : 'left';
    }
  }
  S.hand = { pts, depth: lm.map(p => p.z || 0), gesture, cand: g0, candN, seen: now, vel, size, growth, motion };
}
