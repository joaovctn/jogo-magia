// Materiais, geometrias com UV em metros e o "Kit" que junta peças
// @imports-begin
import * as THREE from 'three';
import { TEX } from './textures.js';
import { V } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// @imports-end
// @exported
export const std = o => new THREE.MeshStandardMaterial(o);
export const windU = { value: 0 };
export const M = {
  stone: std({ map: TEX.stone, bumpMap: TEX.stone, bumpScale: 2, roughness: .92 }),
  timber: std({ map: TEX.timber, roughness: .88 }),
  plaster: std({ map: TEX.plaster, roughness: .9 }),
  roof: std({ map: TEX.roof, bumpMap: TEX.roof, bumpScale: 2, roughness: .75 }),
  slate: std({ map: TEX.slate, bumpMap: TEX.slate, bumpScale: 2, roughness: .6 }),
  thatch: std({ map: TEX.thatch, bumpMap: TEX.thatch, bumpScale: 3, roughness: 1 }),
  wood: std({ map: TEX.wood, roughness: .85 }),
  barn: std({ map: TEX.wood, color: '#c2553f', roughness: .85 }),
  dark: std({ color: '#141418', roughness: 1 }),
  glass: std({ color: '#16202c', roughness: .05, metalness: .85 }),
  lit: std({ color: '#3a2a18', emissive: '#ffb35c', emissiveIntensity: .55, roughness: .3 }),
  flag: std({ map: TEX.flag, roughness: .8, side: THREE.DoubleSide }),
  sail: std({ map: TEX.plaster, roughness: 1, side: THREE.DoubleSide }),
  awningR: std({ map: TEX.awningR, roughness: .9, side: THREE.DoubleSide }),
  awningB: std({ map: TEX.awningB, roughness: .9, side: THREE.DoubleSide }),
  bark: std({ map: TEX.bark, bumpMap: TEX.bark, bumpScale: 3, roughness: 1 }),
  birchBark: std({ map: TEX.birch, roughness: .9 }),
  leaves: std({ map: TEX.leaves, roughness: .85 }),
  pine: std({ map: TEX.pine, roughness: .9 }),
  rock: std({ map: TEX.rock, bumpMap: TEX.rock, bumpScale: 3, roughness: .95 }),
  gold: std({ color: '#e0a93b', metalness: 1, roughness: .25 }),
  lantern: std({ color: '#3a2a10', emissive: '#ffb347', emissiveIntensity: 1.3 }),
  armor: std({ color: '#3d434f', metalness: .85, roughness: .35 }),
  steel: std({ color: '#c8ccd4', metalness: 1, roughness: .18 }),
  tabard: std({ color: '#7a1420', roughness: .85 }),
  eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 1.2, .4) }),
  golem: std({ map: TEX.rock, color: '#8f867c', emissive: new THREE.Color(2.4, .7, .15), emissiveMap: TEX.lava, roughness: .95 }),
  cloak: std({ color: '#1d1430', roughness: .6, transparent: true, opacity: .85, side: THREE.DoubleSide }),
  core: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.2, 6) }),
  wool: std({ map: TEX.wool, roughness: 1 }),
  hide: std({ color: '#2a2420', roughness: .9 })
};
M.timberCream = M.timber.clone(); M.timberCream.color.set('#fff0d0');
M.timberOchre = M.timber.clone(); M.timberOchre.color.set('#f2c88e');
// bandeiras balançando: o vértice é deslocado na placa de vídeo conforme o tempo
M.flag.onBeforeCompile = sh => {
  sh.uniforms.time = windU;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.z += sin(time * 5.0 + uv.x * 7.0) * 0.28 * uv.x;
      transformed.y += sin(time * 3.0 + uv.x * 5.0) * 0.06 * uv.x;`);
};

export function scaleUV(g, su, sv = su) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; }
export function boxGeo(w, h, d, tile = 4) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
export const cyl = (rt, rb, h, seg = 16, tile = 4) => scaleUV(new THREE.CylinderGeometry(rt, rb, h, seg), Math.PI * 2 * Math.max(rt, rb) / tile, h / tile);
export function prism(w, h, d) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  return scaleUV(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), .25);
}
// junta peças do mesmo material em uma malha só: menos chamadas de desenho
export class Kit {
  constructor() { this.parts = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  merge(other, x = 0, y = 0, z = 0) { for (const [mat, list] of other.parts) for (const g of list) this.add(g.translate(x, y, z), mat); return this; }
  build() {
    const group = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.geometry.userData.baked = true; // geometria única deste objeto: quem o apagar pode liberá-la (disposeEnemy/freeGroup)
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh); list.forEach(g => g.dispose());
    }
    return group;
  }
}
export function roofSlabs(k, w, d, top, rh, mat, th = .28) {
  const ex = w / 2 + .7, ey = rh + .35, sl = Math.hypot(ex, ey), ang = Math.atan2(ey, ex);
  for (const s of [-1, 1]) k.add(boxGeo(sl, th, d + 1.2), mat, s * ex / 2 + s * ey / sl * th / 2, top - .35 + ey / 2 + ex / sl * th / 2, 0, 0, 0, -s * ang);
  k.add(boxGeo(.45, th + .05, d + 1.3), mat, 0, top + rh + .22, 0);
}
