// Familiar: um espírito de luz que flutua no seu ombro e ataca o inimigo mais perto.
// @imports-begin
import * as THREE from 'three';
import { camera, scene } from '../core/engine.js';
import { S, mods, player } from '../state.js';
import { V, distXZ, prune } from '../core/util.js';
import { glow, sparks } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
import { damageEnemy, enemies } from '../enemies/enemies.js';
// @imports-end
// É desbloqueado pelo talento "Familiar"; cada nível atira mais rápido e mais forte.
import { level as tLevel } from '../meta/talents.js';

export const fam = { g: null, wings: [], cd: 1, pos: null };
const bolts = [];
const add = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
const boltGeo = new THREE.IcosahedronGeometry(.16, 1), boltMat = add(new THREE.Color(3, 6, 9));

function build() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(.9, 1.7, 2.3), fog: false })));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(.32, 16, 10), add(new THREE.Color(.12, .35, .7))); halo.material.opacity = .35; g.add(halo);
  const wingGeo = new THREE.PlaneGeometry(.42, .2).translate(.22, 0, 0);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(wingGeo, add(new THREE.Color(.35, .9, 1.6))); w.material.opacity = .55; w.scale.x = s; g.add(w); fam.wings.push(w); }
  g.scale.setScalar(.55); scene.add(g); fam.g = g; fam.pos = g.position;
}
export function resetFamiliar() { for (const b of bolts) scene.remove(b.m); bolts.length = 0; fam.cd = 1.5; }
export function updateFamiliar(dt, now) {
  const lvl = tLevel('familiar');
  if (!lvl || !S.playing) { if (fam.g) fam.g.visible = false; return; }
  const fresh = !fam.g || !fam.g.visible;
  if (!fam.g) build();
  fam.g.visible = true;
  // flutua acima e à direita da câmera, com um balanço suave (a mola deixa o movimento orgânico)
  const want = V(1.25, .55 + Math.sin(now / 420) * .15, -3).applyMatrix4(camera.matrixWorld);
  if (fresh) fam.pos.copy(want); else fam.pos.lerp(want, 1 - Math.pow(.002, dt));
  fam.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * Math.sin(now / 55) * .9; });
  if (Math.random() < .5) glow.add(fam.pos.x, fam.pos.y, fam.pos.z, rv(.2), rand(-.2, .3), rv(.2), rand(.08, .16), .5, .05, [.6, 1.3, 2.2], [.1, .3, .6], 1, 0, 0);
  // escolhe o alvo mais perto (até 40 m) e atira
  if ((fam.cd -= dt) <= 0) {
    let best = null, bd = 40;
    for (const e of enemies) if (e.alive && !e.cloak && !(e.rise > 0)) { const d = distXZ(e.pos, player); if (d < bd) { bd = d; best = e; } }
    if (best) {
      fam.cd = 2.4 - lvl * .5;
      const m = new THREE.Mesh(boltGeo, boltMat); m.position.copy(fam.pos); scene.add(m);
      bolts.push({ m, e: best, v: V(rv(4), 6, rv(4)), life: 3 });
    } else fam.cd = .4;
  }
  for (const b of bolts) {
    b.life -= dt;
    const to = b.e.pos.clone().add(V(0, b.e.height * .6, 0)).sub(b.m.position), d = to.length();
    b.v.lerp(to.normalize().multiplyScalar(34), Math.min(1, dt * 6)); // míssil teleguiado: curva até o alvo
    b.m.position.addScaledVector(b.v, dt);
    glow.add(b.m.position.x, b.m.position.y, b.m.position.z, 0, 0, 0, .35, .35, .05, [2, 4, 7], [.3, .6, 1.2], 1, 0, 0);
    if (d < 1 || !b.e.alive || b.life <= 0) {
      if (b.e.alive && d < 1.5) { damageEnemy(b.e, (1 + lvl * .6) * mods.dmg, b.m.position, 3); sparks(b.m.position, 12, [2, 4, 7], 6); }
      scene.remove(b.m); b.done = true;
    }
  }
  prune(bolts, b => !b.done);
}
