import * as THREE from 'three';
export * from './math.js';
export const $ = id => document.getElementById(id);
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = V(0, 1, 0);
export const WHITE = new THREE.Color(1, 1, 1);
export const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// remove itens de uma lista sem criar outra (menos lixo para o coletor de memória)
export function prune(list, ok) { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i])) list.splice(i, 1); }
