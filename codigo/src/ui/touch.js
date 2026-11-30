// Modo toque (para jogar sem câmera): o lado direito da tela vira a "mão".
// @imports-begin
import { settings } from '../core/settings.js';
import { S } from '../state.js';
import { castMeteor, castQuake, castRune, castStorm, castTornado, castWave, forced, rune, slash } from '../magic/spells.js';
import { aimPoint, assist } from '../aim.js';
import { closedness, recognize } from '../magic/runes.js';
// @imports-end
//   toque rápido → raio no ponto · toque duplo → meteoro · segurar → nevasca
//   deslizar para cima → onda · para baixo → terremoto · para os lados → tornado
//   deslizar na diagonal → corte · desenhar círculo, triângulo, Z ou quadrado → runa
// No modo toque, o joystick da esquerda gira a câmera em vez de andar de lado.
const T = { id: null, pts: [], t0: 0, lastTap: 0, held: false };
export const touchOn = () => settings.touch || (S.noCamera && matchMedia('(pointer: coarse)').matches);
export function touchDown(e) {
  Object.assign(T, { id: e.pointerId, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }], t0: performance.now(), held: false });
  rune.pts = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
}
export function touchMove(e) {
  if (e.pointerId !== T.id) return false;
  const p = { x: e.clientX, y: e.clientY, t: performance.now() };
  T.pts.push(p); rune.pts.push(p); return true;
}
const len = pts => { let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return d; };
export function touchUp(e) {
  if (e.pointerId !== T.id) return false;
  T.id = null; forced.ice = false; rune.pts = [];
  if (T.held) return true;
  const pts = T.pts, a = pts[0], b = pts[pts.length - 1], dur = performance.now() - T.t0, L = len(pts), D = Math.hypot(b.x - a.x, b.y - a.y), h = innerHeight;
  if (L < 14 && dur < 260) { // toque
    const now = performance.now();
    if (now - T.lastTap < 320 && Math.hypot(a.x - (T.tapAt?.x || 0), a.y - (T.tapAt?.y || 0)) < 60) { castMeteor(assist(aimPoint(a))); T.lastTap = 0; }
    else { T.lastTap = now; T.tapAt = a; castStorm(assist(aimPoint(a)), .25); }
    return true;
  }
  if (L > h * .35 && D / L < .6) { // desenho curvo: tenta runa
    const r = recognize(pts), closed = closedness(pts) < .2;
    if (r.name && r.score > .72 && (r.name === 'zigzag' ? !closed : closed)) { castRune(r.name, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); return true; }
  }
  if (D > h * .15 && D / L > .75 && dur < 600) { // deslize reto
    const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; // 0 = direita, 90 = baixo
    if (ang < -60 && ang > -120) castWave();
    else if (ang > 60 && ang < 120) castQuake();
    else if (Math.abs(ang) < 25) castTornado(1);
    else if (Math.abs(ang) > 155) castTornado(-1);
    else slash(a, b); // diagonal = corte
  }
  return true;
}
export function updateTouch() {
  if (T.id === null || T.held) return;
  if (performance.now() - T.t0 > 450 && len(T.pts) < 20) { T.held = true; forced.ice = true; } // segurar = nevasca
}
