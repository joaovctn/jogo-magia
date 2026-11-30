// Vida no cenário: nuvens, pássaros e ovelhas
// @imports-begin
import * as THREE from 'three';
import { Q } from '../config.js';
import { TEX } from '../core/textures.js';
import { rand, rv } from '../core/math.js';
import { camera, scene } from '../core/engine.js';
import { UP, V, distXZ } from '../core/util.js';
import { Kit, M, boxGeo, cyl } from '../core/materials.js';
import { PASTURE } from './mapdata.js';
import { pushOut } from './things.js';
import { groundY } from './buildings.js';
import { sound } from '../core/audio.js';
import { scarePeople } from './extras.js';
// @imports-end
// @exported
export const clouds = [], birds = [], sheep = [];
export let birdMesh;
export function buildLife() {
  for (let i = 0; i < Q.clouds; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.cloud, color: '#ffffff', fog: false, depthWrite: false, transparent: true, opacity: rand(.55, .9) }));
    s.position.set(rv(1700), rand(320, 460), rv(1700)); const w = rand(260, 520); s.scale.set(w, w * rand(.35, .5), 1);
    s.userData.op = s.material.opacity; scene.add(s); clouds.push(s);
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .35, -.9, 1, -.1, 0, 0, -.25, 0, 0, .35, 0, 0, -.25, .9, 1, -.1], 3));
  bg.computeVertexNormals();
  birdMesh = new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial({ color: '#222', side: THREE.DoubleSide }), 28); birdMesh.frustumCulled = false; scene.add(birdMesh);
  for (let f = 0; f < 4; f++) { const c = V(rv(600), rand(55, 110), rv(600)); for (let i = 0; i < 7; i++) birds.push({ c, r: rand(25, 60), a: rand(0, 7), sp: rand(.25, .4) * (f % 2 ? 1 : -1), y: rv(6), ph: rand(0, 7) }); }
  for (let i = 0; i < 14; i++) {
    const k = new Kit();
    k.add(new THREE.SphereGeometry(1, 12, 9).scale(.55, .45, .8), M.wool, 0, .85, 0);
    k.add(boxGeo(.3, .32, .42, 1), M.hide, 0, 1.05, .78);
    for (const [sx, sz] of [[-.25, -.45], [.25, -.45], [-.25, .45], [.25, .45]]) k.add(cyl(.06, .06, .6, 5, 1), M.hide, sx, .3, sz);
    const g = k.build(), a = rand(0, 7), d = rand(0, PASTURE.r * .8);
    g.position.set(PASTURE.x + Math.cos(a) * d, 0, PASTURE.z + Math.sin(a) * d); scene.add(g);
    sheep.push({ g, pos: g.position, target: null, wait: rand(0, 4), flee: 0, fleeDir: V(), alive: true });
  }
}
export function updateLife(dt, now) {
  for (const c of clouds) { c.position.x += 5 * dt; if (c.position.x > 1800) c.position.x = -1800; }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = V();
  birds.forEach((b, i) => {
    b.a += b.sp * dt;
    const flap = Math.sin(now / 90 + b.ph);
    m.compose(sv.set(b.c.x + Math.cos(b.a) * b.r, b.c.y + b.y + Math.sin(now / 900 + b.ph) * 2, b.c.z + Math.sin(b.a) * b.r),
      q.setFromAxisAngle(UP, -b.a + (b.sp > 0 ? Math.PI : 0)), V(1, flap * .8, 1));
    birdMesh.setMatrixAt(i, m);
  });
  birdMesh.instanceMatrix.needsUpdate = true;
  for (const s of sheep) {
    if (!s.alive) continue;
    let speed = 0, dir = null;
    if (s.flee > 0) { s.flee -= dt; speed = 6; dir = s.fleeDir; }
    else if (s.target) {
      const dx = s.target.x - s.pos.x, dz = s.target.z - s.pos.z, d = Math.hypot(dx, dz);
      if (d < .5) { s.target = null; s.wait = rand(2, 7); } else { speed = 1.1; dir = V(dx / d, 0, dz / d); }
    } else if ((s.wait -= dt) <= 0) { const a = rand(0, 7), d = rand(0, PASTURE.r); s.target = { x: PASTURE.x + Math.cos(a) * d, z: PASTURE.z + Math.sin(a) * d }; }
    if (dir) {
      s.pos.x += dir.x * speed * dt; s.pos.z += dir.z * speed * dt;
      s.g.rotation.y = Math.atan2(dir.x, dir.z);
    }
    pushOut(s.pos, .6);
    s.pos.y = groundY(s.pos.x, s.pos.z) + (speed ? Math.abs(Math.sin(now / 120)) * .08 : 0);
    if (Math.random() < dt * .03 && s.pos.distanceTo(camera.position) < 60) sound.baa(s.pos);
  }
}
export function scare(p, r) { scarePeople(p, r); for (const s of sheep) if (s.alive && distXZ(s.pos, p) < r) { s.flee = 3; s.fleeDir.set(s.pos.x - p.x, 0, s.pos.z - p.z).normalize(); } }
