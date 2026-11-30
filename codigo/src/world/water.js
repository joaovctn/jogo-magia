// @imports-begin
import * as THREE from 'three';
import { std } from '../core/materials.js';
import { TEX } from '../core/textures.js';
import { LAKE, RIVERS, WATER } from './mapdata.js';
import { scene, sunDir } from '../core/engine.js';
// @imports-end
import { Water } from 'three/addons/objects/Water.js';
import { level } from '../config.js';
// Lago e rios
// @exported
export const waterMat = std({ color: '#163f52', roughness: .06, metalness: .1, normalMap: TEX.water, normalScale: new THREE.Vector2(.5, .5), transparent: true, opacity: .9 });
TEX.water.repeat.set(10, 10);
export const riverTex = TEX.water.clone(); riverTex.repeat.set(1, 1);
export const riverMat = waterMat.clone(); riverMat.normalMap = riverTex; riverMat.color.set('#1f4a55'); riverMat.polygonOffset = true; riverMat.polygonOffsetFactor = -2;
export function buildWater() {
  if (level === 2) {
    mirror = new Water(new THREE.CircleGeometry(LAKE.r * 1.45, 72), { textureWidth: 512, textureHeight: 512, waterNormals: TEX.water, sunDirection: sunDir.clone(), sunColor: 0xfff1dc, waterColor: 0x0d3442, distortionScale: 2.4, fog: true });
    mirror.rotation.x = -Math.PI / 2; mirror.position.set(LAKE.x, WATER, LAKE.z); scene.add(mirror);
  } else {
    const lake = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r * 1.45, 72).rotateX(-Math.PI / 2), waterMat);
    lake.position.set(LAKE.x, WATER, LAKE.z); scene.add(lake);
  }
  for (const r of RIVERS) {
    const pos = [], uv = [], idx = []; let len = 0, n = 0;
    for (let i = 0; i < r.xs.length; i++) {
      if (Math.hypot(r.xs[i] - LAKE.x, r.zs[i] - LAKE.z) < LAKE.r * 1.15) continue;
      const a = Math.max(0, i - 1), b = Math.min(r.xs.length - 1, i + 1), tx = r.xs[b] - r.xs[a], tz = r.zs[b] - r.zs[a], tl = Math.hypot(tx, tz);
      const nx = -tz / tl * r.w * .62, nz = tx / tl * r.w * .62;
      if (n) len += Math.hypot(r.xs[i] - r.xs[i - 1], r.zs[i] - r.zs[i - 1]);
      pos.push(r.xs[i] + nx, r.lv[i] + .05, r.zs[i] + nz, r.xs[i] - nx, r.lv[i] + .05, r.zs[i] - nz);
      uv.push(0, len / 14, 1.4, len / 14);
      if (n) { const p = (n - 1) * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
      n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, riverMat));
  }
}
let mirror = null;
export function updateWater(dt) { if (!mirror) return; mirror.material.uniforms.time.value += dt * .5; mirror.material.uniforms.sunDirection.value.copy(sunDir); }
