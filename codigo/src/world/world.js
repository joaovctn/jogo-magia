// Monta o mundo: vilas, fazendas, castelos, árvores
// @imports-begin
import * as THREE from 'three';
import { addThing, batches, blocked, effR } from './things.js';
import { EDGE, FIELDS, F_BUILD, F_FIELD, F_ROAD, F_WATER, HALF, LAKE, PASTURE, RIVERS, ROAD_SEGS, SITES, WATER, forestN, roadDist } from './mapdata.js';
import { barn, boats, bridge, cart, castle, chimneys, church, house, mound, spinners, stall, walkSurfaces, watchtower, well, windmill } from './buildings.js';
import { pick, rand, rv } from '../core/math.js';
import { KINDS, initGrass, plantTrees, trees } from './vegetation.js';
import { flagAt, heightAt, markArea } from './terrain.js';
import { Kit, M, boxGeo, cyl, windU } from '../core/materials.js';
import { SH, scene, sun, sunDir } from '../core/engine.js';
import { Q } from '../config.js';
import { buildWater, riverTex } from './water.js';
import { buildLife } from './life.js';
import { TEX } from '../core/textures.js';
import { day } from '../core/daynight.js';
import { sound } from '../core/audio.js';
import { distXZ } from '../core/util.js';
import { player } from '../state.js';
import { smk } from '../fx/particles.js';
import { initGrassGPU } from './grassgpu.js';
// @imports-end
// @exported
export function village(cx, cz, r, market) {
  const spots = [];
  const place = (x, z, rot) => {
    if (Math.hypot(x - cx, z - cz) > r || blocked(x, z, 5) || roadDist(x, z) < 8 || spots.some(p => Math.hypot(p[0] - x, p[1] - z) < 13)) return;
    spots.push([x, z]);
    const t = house(x, z, rot);
    for (let i = 0; i < 3; i++) if (Math.random() < .6) {
      const a = rand(0, 7), d = effR(t) + rand(1.5, 3), bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
      if (!blocked(bx, bz, 0)) (Math.random() < .5 ? KINDS.barrel : KINDS.crate).add(bx, bz, rand(0, 7), rand(.85, 1.15));
    }
  };
  for (const [a, b] of ROAD_SEGS) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    for (let s = 6; s < L; s += rand(12, 16)) for (const side of [-1, 1]) {
      const off = rand(10, 13), x = a[0] + ux * s - uz * off * side, z = a[1] + uz * s + ux * off * side;
      place(x, z, Math.atan2(uz * side, -ux * side));
    }
    for (let s = 0; s < L; s += 18) { // postes ao longo da estrada
      const x = a[0] + ux * s - uz * 5.5, z = a[1] + uz * s + ux * 5.5;
      if (Math.hypot(x - cx, z - cz) < r && !blocked(x, z, 0)) KINDS.lamp.add(x, z, Math.atan2(-uz, ux) + Math.PI);
    }
  }
  for (let i = 0; i < 60; i++) { const a = rand(0, 7), d = rand(r * .35, r), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; place(x, z, Math.atan2(cx - x, cz - z)); }
  if (market) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + .4, x = cx + Math.cos(a) * 10, z = cz + Math.sin(a) * 10; if (!blocked(x, z, 1)) stall(x, z, Math.atan2(cx - x, cz - z)); }
  well(cx + 3, cz + 3);
  for (let i = 0; i < 4; i++) { const a = rand(0, 7), x = cx + Math.cos(a) * rand(15, r * .8), z = cz + Math.sin(a) * rand(15, r * .8); if (!blocked(x, z, 2)) cart(x, z, rand(0, 7)); }
}
export function farms() {
  for (const f of FIELDS) {
    const c = Math.cos(f.rot), s = Math.sin(f.rot), toW = (lx, lz) => [f.x + lx * c + lz * s, f.z - lx * s + lz * c];
    for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
      const x0 = ax * (f.w / 2 + 1), z0 = az * (f.d / 2 + 1), x1 = bx * (f.w / 2 + 1), z1 = bz * (f.d / 2 + 1), L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 4.1);
      for (let i = 0; i < n; i++) {
        if (i === Math.floor(n / 2)) continue; // porteira
        const t = (i + .5) / n, [x, z] = toW(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
        if (!(flagAt(x, z) & (F_ROAD | F_WATER))) KINDS.fence.add(x, z, Math.atan2(-(z1 - z0), x1 - x0) + f.rot);
      }
    }
    for (let i = 0; i < 4; i++) { const [x, z] = toW(rv(f.w * .4), rv(f.d * .4)); KINDS.hay.add(x, z, rand(0, 7), rand(.8, 1.1)); }
    const [bx, bz] = toW(f.w / 2 + 14, 0);
    if (!blocked(bx, bz, 8)) barn(bx, bz, -f.rot + Math.PI / 2);
  }
  for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, x = PASTURE.x + Math.cos(a) * PASTURE.r, z = PASTURE.z + Math.sin(a) * PASTURE.r; if (!blocked(x, z, 0)) KINDS.fence.add(x, z, -a + Math.PI / 2); }
}
export function buildWorld() {
  // pontes onde as estradas cruzam os rios
  for (const [a, b] of ROAD_SEGS) for (const r of RIVERS) for (let i = 1; i < r.pts.length; i++) {
    const [c, d] = [r.pts[i - 1], r.pts[i]], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (!den) continue;
    const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
    if (t > 0 && t < 1 && u > 0 && u < 1) bridge(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), r.w * 3 + 8);
  }
  castle(0, -280, 42, 5, 12, 24, 2);
  castle(450, 170, 28, 4, 9, 15, 3);
  castle(-520, -420, 30, 4.5, 9, 0, 1, true);
  church(-25, -62, 0);
  village(0, 0, 88, true);
  village(400, -330, 68, false);
  farms();
  windmill(178, 268, -2.3); windmill(578, -322, 1.2);
  watchtower(150, -100); watchtower(-190, -150); watchtower(260, 120);
  // morros gramados em campo aberto (dá para cortar o topo com a pinça)
  for (let i = 0, made = 0; i < 1500 && made < 12; i++) {
    const a = rand(0, Math.PI * 2), d = rand(90, 420), x = Math.cos(a) * d, z = Math.sin(a) * d, r = rand(9, 16);
    if (Math.abs(x) > EDGE - 30 || Math.abs(z) > EDGE - 30 || forestN(x, z) > .45 || heightAt(x, z) < WATER + 2 || blocked(x, z, r + 6)) continue;
    let bad = false; for (let j = 0; j < 8 && !bad; j++) { const b = j / 8 * Math.PI * 2; if (flagAt(x + Math.cos(b) * r, z + Math.sin(b) * r) & (F_ROAD | F_WATER | F_BUILD)) bad = true; }
    if (bad) continue;
    mound(x, z, r, r * rand(.55, .8)); made++;
  }
  for (let i = 0; i < 12; i++) { // círculo de pedras
    const a = i / 12 * Math.PI * 2, k = new Kit(), h = rand(3.5, 5);
    k.add(boxGeo(1.3, h, .9), M.rock, 0, h / 2 - .3, 0, rv(.06), 0, rv(.06));
    addThing(k.build(), 620 + Math.cos(a) * 9, -40 + Math.sin(a) * 9, -a, { radius: .9, height: h, hp: 3, mats: [M.rock] });
  }
  // cais e barcos no lago
  { const dx = LAKE.x + 120 - (-245), dz = LAKE.z - 170, a = Math.atan2(LAKE.x - (-245), LAKE.z - 170), k = new Kit();
    k.add(boxGeo(3, .3, 26), M.wood, 0, 0, 13); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add(cyl(.15, .15, 4, 6, 1), M.wood, s * 1.4, -1.8, i * 5);
    const g = k.build(); g.position.set(-245, WATER + .8, 170); g.rotation.y = a; scene.add(g);
    walkSurfaces.push({ x: -245 + Math.sin(a) * 13, z: 170 + Math.cos(a) * 13, rot: a, hw: 1.5, hd: 13, y: WATER + .95, alive: true });
    for (let i = 0; i < 3; i++) {
      const b = new Kit(); b.add(boxGeo(1.6, .5, 4.2), M.wood, 0, .1, 0); b.add(boxGeo(1.2, .1, 3.6), M.dark, 0, .36, 0); b.add(boxGeo(1.5, .08, .3), M.wood, 0, .5, .6);
      const bt = addThing(b.build(), -245 + Math.sin(a) * (8 + i * 7) + Math.cos(a) * 4, 170 + Math.cos(a) * (8 + i * 7) - Math.sin(a) * 4, a + rv(.4), { y: WATER, radius: 2, height: 1, hp: 1, mats: [M.wood], mark: false, solid: false, batch: false });
      boats.push(bt); void dx; void dz;
    } }
  // árvores
  for (let tries = 0; trees.length < Q.trees && tries < Q.trees * 30; tries++) {
    const x = rand(-EDGE, EDGE), z = rand(-EDGE, EDGE), h = heightAt(x, z), fn = forestN(x, z);
    if (!(fn > .5 || Math.random() < .05) || h > 105 || blocked(x, z, 4)) continue;
    if (SITES.slice(0, 6).some(s => Math.hypot(x - s.x, z - s.z) < s.r)) continue;
    if (Math.hypot(x - PASTURE.x, z - PASTURE.z) < PASTURE.r + 4) continue;
    if (Math.abs(heightAt(x + 2, z) - heightAt(x - 2, z)) > 3.2) continue;
    const type = h > 45 ? (Math.random() < .85 ? 'pine' : 'birch') : pick(['pine', 'oak', 'oak', 'birch']);
    const color = new THREE.Color().setHSL(type === 'pine' ? rand(.28, .36) : type === 'birch' ? rand(.2, .26) : rand(.2, .3), rand(.25, .5), rand(.75, 1.05) * (type === 'birch' ? 1.15 : 1));
    trees.push({ type, x, z, y: h - .2, s: rand(.75, 1.45), rot: rand(0, 7), color });
    markArea(x, z, 1, F_BUILD);
  }
  plantTrees();
  for (let i = 0; i < 700; i++) { const x = rand(-EDGE, EDGE), z = rand(-EDGE, EDGE); if (forestN(x, z) > .42 && !blocked(x, z, 1)) KINDS.bush.add(x, z, rand(0, 7), rand(.7, 1.5), new THREE.Color().setHSL(rand(.2, .3), .45, rand(.8, 1.05))); }
  for (let i = 0; i < 500; i++) {
    const x = rand(-HALF + 40, HALF - 40), z = rand(-HALF + 40, HALF - 40), h = heightAt(x, z);
    if (flagAt(x, z) & (F_ROAD | F_BUILD | F_FIELD) || SITES.slice(0, 3).some(s => Math.hypot(x - s.x, z - s.z) < s.r)) continue;
    const s = h > 60 ? rand(1.5, 6) : rand(.4, 2.4); KINDS.rock.add(x, z, rand(0, 7), s, null, h - s * .25);
  }
  Object.values(KINDS).forEach(k => k.build());
  buildWater(); buildLife(); initGrass(); initGrassGPU();
}
// ---------- movimento do cenário a cada quadro ----------
export let cullT = 0, birdT = 5;
const _u = new THREE.Vector3(), _v = new THREE.Vector3(); // eixos do plano da luz (reaproveitados)
export function updateAmbient(dt, now) {
  windU.value = now / 1000;
  TEX.water.offset.set(now / 40000, now / 55000);
  riverTex.offset.y = -now / 9000;
  spinners.forEach(b => b.rotation.z += dt * .7);
  for (const b of boats) if (!b.dead) { b.group.rotation.z = Math.sin(now / 900 + b.pos.x) * .05; b.group.position.y = WATER + Math.sin(now / 700 + b.pos.z) * .08; }
  if ((birdT -= dt) <= 0) { birdT = rand(6, 14); if (day.night < .5) sound.bird(); }
  // esconde regiões muito distantes (a névoa já as apaga)
  if ((cullT -= dt) <= 0) { cullT = .5; for (const b of batches.values()) for (const m of b.meshes) m.visible = distXZ(b, player) < 1100; }
  for (const c of chimneys) if (!c.t.dead && Math.random() < dt * 2.5 && distXZ(c.p, player) < 200) {
    const s = rand(.45, .6) * (1 - day.night * .6); smk.add(c.p.x, c.p.y, c.p.z, 1.2, 1.5, rv(.3), rand(4, 6), 1.2, 6, [s, s, s], [s, s, s], .35, .1, -.1);
  }
  // o sol (ou a lua) acompanha o jogador para a sombra ficar sempre perto
  // "Encaixe no texel": a área da sombra só anda em passos de 1 pixel do mapa de sombra, medidos
  // no plano da luz (eixos u e v perpendiculares à direção do sol). Sem isso a borda tremula ao andar.
  { const d = sun.userData.dir || sunDir, t = sun.target.position.set(player.x, heightAt(player.x, player.z), player.z);
    const texel = 2 * SH / (Q.shadow || 1024);
    _u.set(0, 1, 0).cross(d).normalize(); _v.copy(d).cross(_u).normalize();
    const pu = t.dot(_u), pv = t.dot(_v);
    t.addScaledVector(_u, Math.round(pu / texel) * texel - pu).addScaledVector(_v, Math.round(pv / texel) * texel - pv);
    sun.position.copy(t).addScaledVector(d, 250); }
}
