// Construções: casas, castelos, igreja, celeiros, pontes...
// @imports-begin
import * as THREE from 'three';
import { pick, rand, rv } from '../core/math.js';
import { Kit, M, boxGeo, cyl, prism, roofSlabs } from '../core/materials.js';
import { addThing } from './things.js';
import { V } from '../core/util.js';
import { KINDS } from './vegetation.js';
import { heightAt } from './terrain.js';
import { WATER, nearLake } from './mapdata.js';
import { dungeonGround } from './dungeon.js';
import { TEX } from '../core/textures.js';
// @imports-end
// @exported
export const chimneys = [], spinners = [], boats = [];
export function house(x, z, rot, style = pick(['timber', 'timber', 'timber', 'stone', 'big'])) {
  const big = style === 'big', stone = style === 'stone';
  const w = big ? rand(8, 10) : rand(6, 7.5), d = big ? rand(7, 8.5) : rand(5.2, 6.5), H = big ? 6.4 : 3.4;
  const rh = w * (stone ? .5 : .42), top = .6 + H, k = new Kit(), wall = stone ? M.stone : pick([M.timber, M.timberCream, M.timberOchre]);
  k.add(boxGeo(w + .4, 2.6, d + .4), M.stone, 0, -.7, 0);
  k.add(boxGeo(w, H, d), wall, 0, .6 + H / 2, 0);
  k.add(prism(w, rh, d), wall, 0, top, 0);
  roofSlabs(k, w, d, top, rh, stone ? M.thatch : M.roof, stone ? .5 : .28);
  const ch = [w * .22, top + rh * .55, d * .18];
  k.add(boxGeo(.9, rh + 2, .9), M.stone, ...ch);
  k.add(boxGeo(1.3, 2.3, .16), M.wood, 0, 1.75, d / 2 + .06);
  const shut = Math.random() < .5, flowers = Math.random() < .4, shutM = pick([M.wood, M.barn, M.hide]);
  for (let f = 0; f < (big ? 2 : 1); f++) for (const sx of [-1, 1]) {
    const y = 2.4 + f * 3, glass = Math.random() < .25 ? M.lit : M.glass;
    for (const sz of [1, -1]) {
      const wx = sx * w * .3, wz = sz * (d / 2 + .03);
      k.add(boxGeo(1.45, 1.55, .1), M.wood, wx, y, wz); k.add(boxGeo(1.1, 1.2, .1), glass, wx, y, sz * (d / 2 + .07));
      k.add(boxGeo(1.75, .12, .32), M.stone, wx, y - .84, sz * (d / 2 + .14)); // peitoril
      if (shut) for (const e of [-1, 1]) k.add(boxGeo(.55, 1.45, .08), shutM, wx + e * 1.05, y, sz * (d / 2 + .1)); // venezianas abertas
      if (flowers && sz > 0) { k.add(boxGeo(1.3, .3, .32), M.wood, wx, y - .62, d / 2 + .3); k.add(boxGeo(1.15, .28, .26), M.leaves, wx, y - .38, d / 2 + .3); } // floreira
    }
    k.add(boxGeo(.1, 1.2, 1), glass, sx * (w / 2 + .06), y, 0);
  }
  // detalhes em relevo (v24.2): antes a casa era caixa + textura; agora tem esteios, frechal, cunhais, batente e degrau
  const beam = M.hide, hw = w / 2, hd = d / 2;
  if (!stone) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(boxGeo(.3, H, .3), beam, sx * (hw + .02), .6 + H / 2, sz * (hd + .02)); // esteios dos cantos
    for (const sz of [-1, 1]) k.add(boxGeo(w + .3, .26, .3), beam, 0, top - .1, sz * (hd + .03)); // frechal (viga do topo)
    for (const sx of [-1, 1]) k.add(boxGeo(.3, .26, d + .3), beam, sx * (hw + .03), top - .1, 0);
    if (big) for (const sz of [-1, 1]) k.add(boxGeo(w + .3, .22, .3), beam, 0, .6 + H / 2, sz * (hd + .03)); // viga entre os andares
  } else for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(boxGeo(.6, H + .2, .6), M.stone, sx * (hw + .06), .6 + H / 2, sz * (hd + .06)); // cunhais de pedra
  k.add(boxGeo(1.7, 2.6, .12), beam, 0, 1.85, hd + .02); // batente da porta
  k.add(boxGeo(1.9, .22, .9), M.stone, 0, .55, hd + .45); // degrau
  const t = addThing(k.build(), x, z, rot, { box: { hw: w / 2 + .3, hd: d / 2 + .3 }, height: top + rh, mats: [wall, stone ? M.thatch : M.roof, M.stone, M.wood] });
  if (Math.random() < .6) chimneys.push({ t, p: V(ch[0], ch[1] + rh / 2 + 1.2, ch[2]).applyMatrix4(t.group.matrixWorld) });
  return t;
}
export function towerKit(k, r, h, y0 = 0, roof = true, merlons = true) {
  k.add(cyl(r * 1.08, r * 1.2, 2.2, 20), M.stone, 0, y0 + .4, 0);
  k.add(cyl(r, r, h, 20), M.stone, 0, y0 + h / 2, 0);
  if (merlons) {
    k.add(cyl(r * 1.18, r, 1.2, 20), M.stone, 0, y0 + h + .6, 0);
    const n = Math.max(6, Math.round(r * 2.4));
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.add(boxGeo(.7, 1.3, 1.1), M.stone, Math.cos(a) * r * 1.1, y0 + h + 1.85, Math.sin(a) * r * 1.1, 0, -a, 0); }
  }
  for (let y = y0 + 4; y < y0 + h - 1; y += 5) for (let i = 0; i < 3; i++) { const a = i * 2.1 + y; k.add(boxGeo(.3, 1.5, .5), M.dark, Math.cos(a) * r, y, Math.sin(a) * r, 0, -a, 0); }
  if (roof) {
    k.add(cyl(0, r * 1.32, r * 1.9, 20), M.slate, 0, y0 + h + 1.2 + r * .95, 0);
    const py = y0 + h + 1.2 + r * 1.9;
    k.add(boxGeo(.12, 3.2, .12), M.wood, 0, py + 1.4, 0);
    k.add(new THREE.PlaneGeometry(2.2, 1.3).translate(1.1, 0, 0), M.flag, 0, py + 2.3, 0);
  }
}
export function tower(x, z, r, h, ruined) {
  const k = new Kit(); towerKit(k, r, h, 0, !ruined, !ruined);
  return addThing(k.build(), x, z, rand(0, 6), { radius: r * 1.1, height: h + (ruined ? 0 : r * 2 + 5), hp: 4, mats: [M.stone, M.slate], big: true });
}
export function wallSeg(x, z, rot, len, h, th, ruined) {
  const k = new Kit();
  k.add(boxGeo(len, 1.6, th + .8), M.stone, 0, .3, 0);
  k.add(boxGeo(len, h, th), M.stone, 0, h / 2, 0);
  const n = Math.max(2, Math.floor(len / 2.3));
  if (!ruined) for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.add(boxGeo(1.1, 1.3, .55), M.stone, -len / 2 + (i + .5) * len / n, h + .65, s * (th / 2 - .28));
  addThing(k.build(), x, z, rot, { box: { hw: len / 2, hd: th / 2 + .4 }, height: h + 1.3, hp: 3, mats: [M.stone], big: true });
}
export function wallLine(ax, az, bx, bz, h, th, ruined) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 14), rot = Math.atan2(-(bz - az), bx - ax);
  for (let i = 0; i < n; i++) {
    if (ruined && Math.random() < .3) continue;
    const t = (i + .5) / n; wallSeg(ax + (bx - ax) * t, az + (bz - az) * t, rot, L / n + .05, ruined ? rand(2.5, h * .7) : h, th, ruined);
  }
}
export function keepTower(x, z, W, H) {
  const k = new Kit();
  k.add(boxGeo(W + 1, 2, W + 1), M.stone, 0, .5, 0);
  k.add(boxGeo(W, H, W), M.stone, 0, H / 2, 0);
  for (let y = 5; y < H - 2; y += 5) for (let i = -1; i <= 1; i++) for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2; k.add(boxGeo(1, 2, .3), Math.random() < .2 ? M.lit : M.dark, Math.cos(a) * i * W / 3.2 + Math.sin(a) * W / 2, y, -Math.sin(a) * i * W / 3.2 + Math.cos(a) * W / 2, 0, a, 0);
  }
  const n = Math.floor(W / 2.2);
  for (let i = 0; i < n; i++) for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2, o = -W / 2 + (i + .5) * W / n;
    k.add(boxGeo(1.1, 1.3, .6), M.stone, Math.cos(a) * o + Math.sin(a) * (W / 2 - .3), H + .65, -Math.sin(a) * o + Math.cos(a) * (W / 2 - .3), 0, a, 0);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const t = new Kit(); towerKit(t, 2.6, 6, H); k.merge(t, sx * W / 2, 0, sz * W / 2); }
  addThing(k.build(), x, z, 0, { box: { hw: W / 2 + .5, hd: W / 2 + .5 }, height: H + 14, hp: 6, mats: [M.stone, M.slate], big: true });
}
export function castle(cx, cz, half, tr, wh, kw, gate, ruined = false) {
  const c = [[-half, -half], [half, -half], [half, half], [-half, half]];
  c.forEach(([x, z]) => tower(cx + x, cz + z, tr, ruined ? rand(6, wh + 2) : wh + 6, ruined));
  const th = 3, gap = 7;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4], ux = Math.sign(bx - ax), uz = Math.sign(bz - az);
    const sa = [cx + ax + ux * tr, cz + az + uz * tr], sb = [cx + bx - ux * tr, cz + bz - uz * tr];
    if (i === gate) {
      const mx = (sa[0] + sb[0]) / 2, mz = (sa[1] + sb[1]) / 2;
      wallLine(sa[0], sa[1], mx - ux * gap, mz - uz * gap, wh, th, ruined);
      wallLine(mx + ux * gap, mz + uz * gap, sb[0], sb[1], wh, th, ruined);
      tower(mx - ux * gap, mz - uz * gap, tr * .75, ruined ? 7 : wh + 3, ruined);
      tower(mx + ux * gap, mz + uz * gap, tr * .75, ruined ? 5 : wh + 3, ruined);
    } else wallLine(sa[0], sa[1], sb[0], sb[1], wh, th, ruined);
  }
  if (!ruined) keepTower(cx, cz - (gate === 2 ? 6 : 0), kw, kw * 1.05);
  else for (let i = 0; i < 25; i++) KINDS.rubble.add(cx + rv(half), cz + rv(half), rand(0, 7), rand(.6, 1.8));
}
export function church(x, z, rot) {
  const k = new Kit(), W = 10, L = 20, H = 8;
  k.add(boxGeo(W + .6, 2, L + .6), M.stone, 0, -.2, 0);
  k.add(boxGeo(W, H, L), M.stone, 0, H / 2 + .5, 0);
  k.add(prism(W, W * .5, L), M.stone, 0, H + .5, 0);
  roofSlabs(k, W, L, H + .5, W * .5, M.slate, .35);
  k.add(boxGeo(5.5, 20, 5.5), M.stone, 0, 10, -L / 2 - 2.2);
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; k.add(boxGeo(1.2, 2.6, .3), M.dark, Math.sin(a) * 2.8, 17, -L / 2 - 2.2 + Math.cos(a) * 2.8, 0, a, 0); }
  k.add(new THREE.CylinderGeometry(0, 4.4, 8, 4).rotateY(Math.PI / 4), M.slate, 0, 24, -L / 2 - 2.2);
  k.add(new THREE.SphereGeometry(.45, 12, 8), M.gold, 0, 28.3, -L / 2 - 2.2);
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) k.add(boxGeo(.2, 3, 1.1), M.glass, s * (W / 2 + .05), 5, i * 2.6);
  k.add(new THREE.CylinderGeometry(1.5, 1.5, .25, 20).rotateX(Math.PI / 2), M.lit, 0, H - .5, L / 2 + .1);
  k.add(boxGeo(2.2, 3.6, .25), M.wood, 0, 2.3, L / 2 + .1);
  return addThing(k.build(), x, z, rot, { box: { hw: W / 2 + .4, hd: L / 2 + 5 }, height: 29, hp: 8, mats: [M.stone, M.slate, M.wood], big: true });
}
export function barn(x, z, rot) {
  const k = new Kit();
  k.add(boxGeo(12.4, 1.4, 16.4), M.stone, 0, -.2, 0);
  k.add(boxGeo(12, 6, 16), M.barn, 0, 3.4, 0);
  k.add(prism(12, 5, 16), M.barn, 0, 6.4, 0);
  roofSlabs(k, 12, 16, 6.4, 5, M.wood, .3);
  k.add(boxGeo(4.5, 4.5, .2), M.wood, 0, 2.9, 8.05); k.add(boxGeo(1.6, 1.4, .2), M.dark, 0, 8.2, 8.05);
  return addThing(k.build(), x, z, rot, { box: { hw: 6.3, hd: 8.3 }, height: 12, hp: 4, mats: [M.barn, M.wood] });
}
export function stall(x, z, rot) {
  const k = new Kit();
  for (const [sx, sz] of [[-1.4, -.9], [1.4, -.9], [-1.4, .9], [1.4, .9]]) k.add(boxGeo(.12, sz > 0 ? 2.2 : 2.6, .12), M.wood, sx, sz > 0 ? 1.1 : 1.3, sz);
  k.add(boxGeo(3, .9, 1.2), M.wood, 0, .45, .4);
  k.add(boxGeo(3.4, .06, 2.4), pick([M.awningR, M.awningB]), 0, 2.45, 0, -.18, 0, 0);
  for (let i = 0; i < 4; i++) k.add(boxGeo(.45, .3, .4), pick([M.barn, M.thatch, M.leaves, M.wool]), -1.1 + i * .73, 1.05, .45);
  return addThing(k.build(), x, z, rot, { radius: 1.8, height: 2.6, hp: 1, mats: [M.wood, M.awningR] });
}
export function watchtower(x, z) {
  const k = new Kit();
  for (const [sx, sz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) k.add(cyl(.2, .26, 9.5, 6, 2), M.wood, sx, 4.7, sz);
  k.add(boxGeo(4.4, .4, 4.4), M.wood, 0, 9, 0);
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; k.add(boxGeo(4.4, 1, .12), M.wood, Math.sin(a) * 2.1, 9.7, Math.cos(a) * 2.1, 0, a, 0); }
  k.add(new THREE.CylinderGeometry(0, 3.6, 2.6, 4).rotateY(Math.PI / 4), M.thatch, 0, 12.6, 0);
  for (const s of [-1, 1]) k.add(boxGeo(.12, 2.4, .12), M.wood, s * 1.6, 10.6, s * 1.6);
  return addThing(k.build(), x, z, rand(0, 6), { radius: 2.6, height: 14, hp: 2, mats: [M.wood, M.thatch] });
}
export function cart(x, z, rot) {
  const k = new Kit();
  k.add(boxGeo(1.4, .7, 2.4), M.wood, 0, .95, 0);
  for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(.6, .6, .12, 12).rotateZ(Math.PI / 2), M.wood, s * .8, .6, 0);
  for (const s of [-1, 1]) k.add(boxGeo(.08, .08, 2), M.wood, s * .45, .8, 2);
  if (Math.random() < .6) k.add(boxGeo(1.2, .5, 2), M.thatch, 0, 1.5, 0);
  return addThing(k.build(), x, z, rot, { radius: 1.5, height: 2, hp: 1, mats: [M.wood] });
}
export function windmill(x, z, rot) {
  const k = new Kit();
  k.add(cyl(3.3, 3.6, 1.6, 18), M.stone, 0, .3, 0);
  k.add(cyl(2.3, 3.2, 12, 18), M.plaster, 0, 6.8, 0);
  k.add(cyl(0, 3, 3.6, 18), M.thatch, 0, 14.6, 0);
  k.add(boxGeo(1.3, 2.3, .2), M.wood, 0, 1.9, 3.15);
  const g = k.build(), b = new Kit();
  b.add(cyl(.5, .5, 1.4, 10), M.wood, 0, 0, 0, Math.PI / 2, 0, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, s = Math.sin(a), c = Math.cos(a);
    b.add(boxGeo(.28, 9.5, .22), M.wood, -s * 4.9, c * 4.9, .5, 0, 0, a);
    b.add(boxGeo(1.9, 7.2, .05), M.sail, -s * 5.6 + c * 1.1, c * 5.6 + s * 1.1, .55, 0, 0, a);
  }
  const blades = b.build(); blades.position.set(0, 12.2, 3.1); g.add(blades); spinners.push(blades);
  addThing(g, x, z, rot, { radius: 3.4, height: 19, mats: [M.plaster, M.wood, M.stone], batch: false });
}
export function well(x, z) {
  const k = new Kit();
  k.add(cyl(1.4, 1.5, 1.1, 16), M.stone, 0, .55, 0);
  for (const s of [-1, 1]) k.add(boxGeo(.2, 2.6, .2), M.wood, s * 1.2, 1.6, 0);
  k.add(prism(3.2, 1, 3), M.roof, 0, 2.9, 0, 0, Math.PI / 2, 0);
  addThing(k.build(), x, z, rand(0, 3), { radius: 1.6, height: 4, hp: 1, mats: [M.stone, M.wood] });
}
export function bridge(x, z, rot, L) {
  const k = new Kit(), y = Math.max(heightAt(x + Math.cos(rot) * L / 2, z - Math.sin(rot) * L / 2), heightAt(x - Math.cos(rot) * L / 2, z + Math.sin(rot) * L / 2)) + .3;
  k.add(boxGeo(L, 1, 6), M.stone, 0, -.5, 0);
  for (const s of [-1, 1]) k.add(boxGeo(L, .9, .45), M.stone, 0, .45, s * 2.8);
  for (const s of [-1, 0, 1]) k.add(boxGeo(2.2, 14, 5), M.stone, s * L / 3.2, -7.5, 0);
  const surf = { x, z, rot, hw: L / 2, hd: 3, y, alive: true };
  walkSurfaces.push(surf);
  addThing(k.build(), x, z, rot, { y, box: { hw: L / 2, hd: 3 }, height: 2, hp: 6, solid: false, mark: false, mats: [M.stone], big: true, onDestroy() { surf.alive = false; } });
}
export const walkSurfaces = [];
export function groundY(x, z) {
  const dg = dungeonGround(x, z); if (dg !== null) return dg; // chão da masmorra
  let h = heightAt(x, z);
  if (nearLake(x, z) > .9) h = Math.max(h, WATER - 1.2);
  for (const s of walkSurfaces) {
    if (!s.alive) continue;
    const dx = x - s.x, dz = z - s.z, c = Math.cos(s.rot), sn = Math.sin(s.rot);
    if (Math.abs(dx * c - dz * sn) < s.hw && Math.abs(dx * sn + dz * c) < s.hd) h = Math.max(h, s.y);
  }
  return h;
}

// morro gramado que pode ser cortado: um perfil de sino girado em volta do eixo (LatheGeometry).
// Ao cortar com a pinça, o topo desliza com física de verdade e mostra a terra por dentro.
const moundGrass = new THREE.MeshStandardMaterial({ color: '#5f8a3a', roughness: .95, map: TEX.ground });
const moundDirt = new THREE.MeshStandardMaterial({ color: '#6b5134', roughness: 1 });
export function mound(x, z, r, h) {
  const pts = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(Math.max(.01, r * Math.pow(1 - t * t, .6) * (1 + (i % 3 - 1) * .02)), h * t)); } // da base ao topo
  const k = new Kit();
  k.add(new THREE.LatheGeometry(pts, 28), moundGrass, 0, -.3, 0);
  k.add(new THREE.CylinderGeometry(r * 1.01, r * 1.04, .9, 28, 1, true), moundDirt, 0, -.2, 0); // barra de terra na base
  return addThing(k.build(), x, z, rand(0, 6), { radius: r * .9, height: h, hp: 9999, mats: [moundGrass, moundDirt], big: true, kind: 'hill' });
}
