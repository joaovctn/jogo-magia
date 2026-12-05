// Junta as peças paradas de um grupo numa malha por material.
// Cada Mesh é uma "chamada de desenho" (um pedido do processador para a placa de vídeo); um santuário
// com base + 6 pilares eram 7 pedidos, agora é 1. keep: peças que se mexem sozinhas (gema que gira,
// tampa do baú, feixe de luz) ficam soltas. Só filhos diretos sem filhos próprios entram.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(g, keep = []) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), m4 = new THREE.Matrix4(), by = new Map();
  for (const o of [...g.children]) {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || keep.includes(o) || o.children.length) continue;
    let geo = o.geometry.clone().applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)); // para o espaço do grupo
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (geo.index) geo = geo.toNonIndexed(); // mergeGeometries exige todas iguais (com ou sem índice)
    const e = by.get(o.material) || by.set(o.material, { geos: [], cast: o.castShadow, recv: o.receiveShadow }).get(o.material);
    e.geos.push(geo); g.remove(o);
  }
  for (const [mat, e] of by) {
    const mesh = new THREE.Mesh(mergeGeometries(e.geos), mat); e.geos.forEach(x => x.dispose());
    mesh.castShadow = e.cast; mesh.receiveShadow = e.recv; g.add(mesh);
  }
  return g;
}
