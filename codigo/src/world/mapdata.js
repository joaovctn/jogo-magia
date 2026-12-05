// Dados do mapa e funções de altura/cor: puros, sem three.js, para rodar nos workers
// @imports-begin
import { clamp, smooth } from '../core/math.js';
import { fbm } from './noise.js';
// @imports-end
// @exported
export const SIZE = 2000, HALF = SIZE / 2, EDGE = 860;
export const LAKE = { x: -360, z: 230, r: 115 };
export const RIVERS = [
  { pts: [[-880, -820], [-720, -600], [-620, -350], [-490, -160], [-435, 40], [-395, 150]], w: 16, into: true },
  { pts: [[-255, 320], [-140, 430], [40, 520], [260, 600], [520, 690], [900, 770]], w: 22 }
];
export const ROADS = [
  [[0, 40], [0, -232]], [[20, 0], [420, 170]], [[10, -10], [220, -180], [400, -330]],
  [[-20, 10], [-245, 170]], [[0, 40], [60, 330], [95, 640]], [[-20, -20], [-300, -260], [-490, -395]]
];
export const ROAD_SEGS = ROADS.flatMap(r => r.slice(1).map((b, i) => [r[i], b]));
export const FIELDS = [
  { x: 105, z: 215, w: 80, d: 55, rot: .15 }, { x: -95, z: 185, w: 60, d: 45, rot: -.3 },
  { x: 490, z: -225, w: 70, d: 50, rot: .1 }, { x: 300, z: -440, w: 60, d: 60, rot: .45 }, { x: 530, z: -430, w: 70, d: 45, rot: -.2 }
];
export const PASTURE = { x: -60, z: 300, r: 40 };
export const SITES = [
  { x: 0, z: 0, r: 90, R: 150 }, { x: 400, z: -330, r: 70, R: 120 },
  { x: 0, z: -280, r: 66, R: 120 }, { x: 450, z: 170, r: 48, R: 95 }, { x: -520, z: -420, r: 45, R: 90 },
  { x: 620, z: -40, r: 16, R: 40 },
  ...FIELDS.map(f => { const r = Math.max(f.w, f.d) * .58; return { x: f.x, z: f.z, r, R: r + 40 }; })
];
export function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
export const polyDist = (x, z, pts) => { let m = 1e9; for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(x, z, pts[i - 1], pts[i])); return m; };
export const roadDist = (x, z) => { let m = 1e9; for (const [a, b] of ROAD_SEGS) m = Math.min(m, segDist(x, z, a, b)); return m; };
export const forestN = (x, z) => fbm(x * .006 + 100, z * .006 - 40);
export const nearLake = (x, z) => 1 - smooth(LAKE.r * 1.15, LAKE.r * 1.6, Math.hypot(x - LAKE.x, z - LAKE.z));
export function fieldAt(x, z) {
  for (const f of FIELDS) {
    const dx = x - f.x, dz = z - f.z, c = Math.cos(f.rot), s = Math.sin(f.rot), lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < f.w / 2 && Math.abs(lz) < f.d / 2) return { f, lx, lz };
  }
  return null;
}
export function raw(x, z) {
  let h = (fbm(x * .0028 + 10, z * .0028) - .47) * 70 + (fbm(x * .016, z * .016) - .47) * 8 + (fbm(x * .07, z * .07) - .5) * 1.2;
  const m = smooth(560, 950, Math.hypot(x, z));
  if (m > 0) {
    // os rios cavam vales através das montanhas
    const v = smooth(50, 220, Math.min(polyDist(x, z, RIVERS[0].pts), polyDist(x, z, RIVERS[1].pts)));
    h += m * v * (80 + fbm(x * .006 - 30, z * .006) * 220);
  }
  return h;
}
export const lakeH = raw(LAKE.x, LAKE.z), WATER = lakeH - 2.4;
SITES.push({ x: LAKE.x, z: LAKE.z, r: LAKE.r * 1.3, R: LAKE.r * 2.1 });
SITES.forEach(s => s.h = raw(s.x, s.z));
// rios: amostras a cada 8 m com o nível da água sempre descendo
for (const r of RIVERS) {
  r.xs = []; r.zs = []; r.lv = [];
  for (let i = 1; i < r.pts.length; i++) {
    const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 8);
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { r.xs.push(ax + (bx - ax) * k / n); r.zs.push(az + (bz - az) * k / n); }
  }
  let lvl = r.into ? raw(r.xs[0], r.zs[0]) - 2 : WATER;
  for (let i = 0; i < r.xs.length; i++) { lvl = Math.min(lvl, raw(r.xs[i], r.zs[i]) - 2.5); r.lv.push(r.into ? Math.max(lvl, WATER) : lvl); }
}
// grade de busca: cada célula de 40 m sabe quais trechos de rio estão perto
export const RCELL = 40, RGRID = new Map();
RIVERS.forEach((r, ri) => {
  const reach = r.w * 2.4 + 6;
  for (let i = 1; i < r.xs.length; i++) {
    const x0 = Math.min(r.xs[i - 1], r.xs[i]) - reach, x1 = Math.max(r.xs[i - 1], r.xs[i]) + reach;
    const z0 = Math.min(r.zs[i - 1], r.zs[i]) - reach, z1 = Math.max(r.zs[i - 1], r.zs[i]) + reach;
    for (let cx = Math.floor(x0 / RCELL); cx <= Math.floor(x1 / RCELL); cx++) for (let cz = Math.floor(z0 / RCELL); cz <= Math.floor(z1 / RCELL); cz++) {
      const key = cx * 1000 + cz; if (!RGRID.has(key)) RGRID.set(key, []); RGRID.get(key).push(ri, i);
    }
  }
});
export function riverQuery(x, z) {
  const list = RGRID.get(Math.floor(x / RCELL) * 1000 + Math.floor(z / RCELL)); if (!list) return null;
  let best = null;
  for (let k = 0; k < list.length; k += 2) {
    const r = RIVERS[list[k]], i = list[k + 1], ax = r.xs[i - 1], az = r.zs[i - 1], dx = r.xs[i] - ax, dz = r.zs[i] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (!best || d < best.d) best = { d, w: r.w, level: r.lv[i - 1] + (r.lv[i] - r.lv[i - 1]) * t };
  }
  return best;
}
// altura da água neste ponto: rio tem nível próprio (vai descendo); o resto é o nível do lago
export function waterLevelAt(x, z) {
  const q = riverQuery(x, z);
  if (q && q.d < q.w * 1.6 && Math.hypot(x - LAKE.x, z - LAKE.z) > LAKE.r * 1.2) return q.level;
  return WATER;
}
export function heightFn(x, z) {
  let h = raw(x, z);
  for (const s of SITES) { const t = smooth(s.r, s.R, Math.hypot(x - s.x, z - s.z)); h = s.h + (h - s.h) * t; }
  const t = smooth(LAKE.r * .35, LAKE.r * 1.25, Math.hypot(x - LAKE.x, z - LAKE.z));
  h = (lakeH - 11) * (1 - t) + h * t;
  const rv = riverQuery(x, z);
  if (rv) { // perfil do leito: fundo no meio, margem um pouco acima da água
    const w = rv.w, p = rv.level - 2 + 2.8 * smooth(w * .35, w * .75, rv.d), k = smooth(w * .75, w * 2.2, rv.d);
    h = p + (h - p) * k;
  }
  return h;
}

// ---------- cor do terreno (pura, calculada nos workers) ----------
export const hexLin = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(c => { c /= 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }); };
export const COL = Object.fromEntries(Object.entries({
  grassA: '#4a7428', grassB: '#5f8c2d', dry: '#8e9a50', forest: '#38581f', dirt: '#7a6145', sand: '#c4b384', rock: '#7a766d',
  snow: '#eef3f7', mud: '#4a4232', field: '#b39a4c', fieldDark: '#7d6a35'
}).map(([k, v]) => [k, hexLin(v)]));
export const mix = (c, b, t) => { c[0] += (b[0] - c[0]) * t; c[1] += (b[1] - c[1]) * t; c[2] += (b[2] - c[2]) * t; };
// devolve [r, g, b, rocha] em cores lineares
export function terrainColor(x, z, h, ny) {
  const c = [...COL.grassA];
  mix(c, COL.grassB, fbm(x * .03, z * .03, 3));
  mix(c, COL.dry, smooth(.56, .75, fbm(x * .01 + 50, z * .01, 3)) * .8);
  mix(c, COL.forest, smooth(.45, .62, forestN(x, z)) * .7);
  const f = fieldAt(x, z);
  if (f) { mix(c, COL.field, .9); mix(c, COL.fieldDark, (.5 + .5 * Math.sin(f.lx * 2.6)) * .4); }
  mix(c, COL.dirt, (1 - smooth(2.5, 5.5, roadDist(x, z))) * .9);
  const rv = riverQuery(x, z);
  if (rv) { const wet = 1 - smooth(rv.w * .45, rv.w * 1.05, rv.d); mix(c, COL.mud, wet); mix(c, COL.sand, (1 - smooth(rv.w * .9, rv.w * 1.5, rv.d)) * (1 - wet) * .55); }
  const lk = nearLake(x, z);
  if (lk > 0) { mix(c, COL.mud, (1 - smooth(WATER - 1, WATER + .6, h)) * lk); mix(c, COL.sand, (1 - smooth(WATER + .6, WATER + 2.2, h)) * smooth(WATER - 1, WATER + .6, h) * lk); }
  const rock = Math.max(smooth(.86, .68, ny), smooth(85, 115, h));
  mix(c, COL.rock, rock * .8);
  mix(c, COL.snow, smooth(125, 150, h) * smooth(.62, .8, ny));
  return [c[0], c[1], c[2], rock];
}
// ---------- grade do chão de 4 m ----------
export const GF = 4, GN = SIZE / GF, F_ROAD = 1, F_WATER = 2, F_BUILD = 4, F_FIELD = 8, F_BURN = 16;
export function groundFlag(x, z, h) {
  let f = 0;
  if (roadDist(x, z) < 3.4) f |= F_ROAD;
  const r = riverQuery(x, z);
  if ((r && r.d < r.w * .8) || (nearLake(x, z) > 0 && h < WATER + .6)) f |= F_WATER;
  if (fieldAt(x, z)) f |= F_FIELD;
  return f;
}
export const CH = 200, NC = SIZE / CH;
