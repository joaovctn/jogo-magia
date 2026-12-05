// Gestos: lê a forma da mão (quais dedos estão esticados) e o movimento dela
// @imports-begin
import { settings } from '../core/settings.js';
import { arMap } from '../world/ar.js';
import { customAlias, feedRecorder } from '../ui/mygestures.js';
// @imports-end
// (empurrar para a câmera, bater para baixo, varrer para o lado).
import { S } from '../state.js';
import { d2, lerp } from '../core/util.js';
import { readLandmarks } from '../hand/tracking.js';
import { classify, measure, motionOf } from './classify.js';
import { calib } from './calib.js';

export function updateHandInput(now) {
  const f = readLandmarks(now);
  if (!f) return;
  updateSecondHand(f, now);
  if (!f.lm) { if (S.hand && now - S.hand.seen > 250) S.hand = null; return; } // tolera falhas curtas
  const lm = f.lm, raw = lm.map(p => ({ x: p.x * f.w, y: p.y * f.h }));
  // espelha (efeito espelho) e amplia 1,5x: não precisa levar a mão até a borda da câmera
  // na RA os pontos caem em cima da mão real do vídeo; no jogo normal, ampliamos 1,5x
  const next = lm.map(p => S.ar ? arMap(p, f.w, f.h) : ({ x: innerWidth * (.5 + (.5 - p.x) * 1.5), y: innerHeight * (.5 + (p.y - .5) * 1.5) }));
  const c = next[9];
  if (!S.ar) next.forEach((p, i) => { if (i !== 9) next[i] = { x: c.x + (p.x - c.x) * .7, y: c.y + (p.y - c.y) * .7 }; }); // encolhe em volta da palma
  const prev = S.hand;
  const pts = prev ? next.map((p, i) => ({ x: p.x * .6 + prev.pts[i].x * .4, y: p.y * .6 + prev.pts[i].y * .4 })) : next;
  // o gesto só muda depois de aparecer em 2 leituras seguidas: evita disparos por tremida
  feedRecorder(raw); // gravando um gesto pessoal (ui/mygestures.js)
  const g0 = customAlias(raw) || classify(raw, !!S.stroke, calib, prev?.gesture), base = prev || { gesture: 'none', cand: g0, candN: 0 }; // gesto pessoal tem prioridade
  const candN = g0 === base.cand ? base.candN + 1 : 1;
  const gesture = candN >= 2 || (g0 === 'pinch' && S.stroke) ? g0 : base.gesture;
  // movimento: velocidade da palma na tela e quanto a mão "cresce" (indo para a câmera)
  const size = d2(raw[0], raw[9]) / f.h;
  let vel = { x: 0, y: 0 }, growth = 0, motion = null;
  if (prev) {
    const dt = Math.max(.016, (now - prev.seen) / 1000);
    vel = { x: lerp(prev.vel.x, (pts[9].x - prev.pts[9].x) / dt, .5), y: lerp(prev.vel.y, (pts[9].y - prev.pts[9].y) / dt, .5) };
    growth = lerp(prev.growth, (size - prev.size) / prev.size / dt, .5);
    if (gesture === 'open' && prev.gesture === 'open') motion = motionOf(vel.x / innerHeight, vel.y / innerHeight, growth, sensCalib());
  }
  S.hand = { pts, raw, depth: lm.map(p => p.z || 0), gesture, cand: g0, candN, seen: now, vel, size, growth, motion, gap: measure(raw).gap };
}
// sensibilidade > 1 baixa os limites: movimentos menores já disparam a magia
function sensCalib() { const k = settings.sens || 1; return { ...calib, push: calib.push / k, down: calib.down / k, side: calib.side / k }; }

// Segunda mão: só o necessário para as magias de duas mãos (posição, gesto e se está avançando).
function toScreen(lm) { return lm.map(p => ({ x: innerWidth * (.5 + (.5 - p.x) * 1.5), y: innerHeight * (.5 + (p.y - .5) * 1.5) })); }
function updateSecondHand(f, now) {
  if (!f.lm2) { if (S.hand2 && now - S.hand2.seen > 250) S.hand2 = null; return; }
  const raw = f.lm2.map(p => ({ x: p.x * f.w, y: p.y * f.h })), pts = S.ar ? f.lm2.map(p => arMap(p, f.w, f.h)) : toScreen(f.lm2), prev = S.hand2;
  const g0 = classify(raw, false, calib, prev?.gesture), cand = prev?.cand === g0 ? prev.candN + 1 : 1;
  const gesture = cand >= 2 ? g0 : prev?.gesture || 'none', size = d2(raw[0], raw[9]) / f.h;
  let growth = 0;
  if (prev) { const dt = Math.max(.016, (now - prev.seen) / 1000); growth = lerp(prev.growth, (size - prev.size) / prev.size / dt, .5); }
  S.hand2 = { pts, gesture, cand: g0, candN: cand, seen: now, size, growth, push: gesture === 'open' && growth > sensCalib().push };
}
