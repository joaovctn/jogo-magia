// Física de verdade para os pedaços (Rapier, motor de física em WebAssembly, gratuito).
// @imports-begin
import * as THREE from 'three';
import { heightAt } from '../world/terrain.js';
import { near } from '../world/things.js';
import { prune } from '../core/util.js';
// @imports-end
// Como funciona:
//   • O Rapier é baixado só uma vez (~2 MB, fica no cache offline) e carregado sem travar o jogo.
//     Se não carregar (sem internet, navegador antigo), a destruição volta à física simples antiga.
//   • O chão vira um "heightfield": uma grade de alturas copiada do terreno em volta da destruição
//     (160 × 160 m). Se algo cai fora dela, a grade é refeita em volta do novo ponto.
//   • Casas inteiras perto viram caixas estáticas: pedaços batem e empilham nelas.
//   • Cada pedaço é um corpo dinâmico (caixa). A cada quadro o Rapier calcula colisões, atrito e
//     giro; eu só copio posição e rotação do corpo para a malha 3D.

const URL = 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.14.0/rapier.es.js';
let R = null, world = null, loading = null;
export const phys = { ready: false, failed: false, bodies: [], patch: null, statics: new Map(), steps: 0 };

export function loadPhysics() {
  if (loading || window.__noPhysics) return loading;
  const url = URL; // variável: o empacotador não tenta embutir a biblioteca
  loading = import(/* @vite-ignore */ url).then(async m => {
    R = m.default || m; await R.init();
    world = new R.World({ x: 0, y: -24, z: 0 }); // gravidade um pouco forte: pedaços grandes parecem mais pesados
    world.timestep = 1 / 60;
    phys.ready = true;
  }).catch(err => { phys.failed = true; console.warn('[física] sem Rapier, usando física simples', err); });
  return loading;
}

// grades de alturas do terreno: uma por região onde houve destruição (até 8, as mais antigas saem).
// Uma grade só não basta: o corte alcança 170 m, então pedaços caem em lugares bem distantes ao mesmo tempo.
const SIZE = 160, N = 64, patches = [];
function ensureGround(x, z) {
  const hit = patches.find(p => Math.abs(x - p.x) < SIZE * .4 && Math.abs(z - p.z) < SIZE * .4);
  if (hit) { hit.used = performance.now(); return; }
  if (patches.length >= 8) { patches.sort((a, b) => a.used - b.used); world.removeCollider(patches.shift().col, false); }
  const h = new Float32Array((N + 1) * (N + 1));
  // o Rapier lê as alturas por coluna: índice = linha + coluna × (N + 1); linhas andam em Z, colunas em X
  for (let c = 0; c <= N; c++) for (let r = 0; r <= N; r++) h[r + c * (N + 1)] = heightAt(x - SIZE / 2 + c / N * SIZE, z - SIZE / 2 + r / N * SIZE);
  const col = world.createCollider(R.ColliderDesc.heightfield(N, N, h, { x: SIZE, y: 1, z: SIZE }).setTranslation(x, 0, z).setFriction(.9));
  patches.push({ x, z, col, used: performance.now() }); phys.patch = { x, z, n: patches.length };
  // casas inteiras por perto: caixas estáticas (somem quando a casa é destruída)
  for (const [t, c] of phys.statics) if (t.dead) { world.removeCollider(c, false); phys.statics.delete(t); }
  for (const t of near(x, z, SIZE / 2)) {
    if (!t.box || t.dead || phys.statics.has(t)) continue;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot || 0);
    const d = R.ColliderDesc.cuboid(t.box.hw, t.height / 2, t.box.hd).setTranslation(t.pos.x, t.pos.y + t.height / 2, t.pos.z).setRotation(q).setFriction(.8);
    phys.statics.set(t, world.createCollider(d));
  }
}
// tira a caixa estática de uma casa que acabou de ser destruída
export function dropStatic(t) { const c = phys.statics.get(t); if (c && world) { world.removeCollider(c, false); phys.statics.delete(t); } }

// corpo dinâmico em forma de caixa. obj: Object3D que vai seguir o corpo.
// half: meias-medidas da caixa; offset: onde fica a caixa em relação à origem do objeto
export function addBox(obj, { half, offset = null, vel, spin, life = 8, mass = 1, onLand = null }) {
  if (!phys.ready) return null;
  ensureGround(obj.position.x, obj.position.z);
  const p = obj.position, q = obj.quaternion;
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    .setLinvel(vel?.x || 0, vel?.y || 0, vel?.z || 0).setAngvel({ x: spin?.x || 0, y: spin?.y || 0, z: spin?.z || 0 }).setLinearDamping(.05).setAngularDamping(.3).setCcdEnabled(true));
  const cd = R.ColliderDesc.cuboid(Math.max(.08, half.x), Math.max(.08, half.y), Math.max(.08, half.z)).setDensity(mass).setFriction(.75).setRestitution(.12);
  if (offset) cd.setTranslation(offset.x, offset.y, offset.z);
  world.createCollider(cd, body);
  const b = { body, obj, life, onLand, lastV: 0, landed: false };
  phys.bodies.push(b);
  return b;
}
export function removeBody(b) { if (b && !b.gone && world) { world.removeRigidBody(b.body); b.gone = true; } }

// passo da simulação: passos fixos de 1/60 s (estável), no máximo 3 por quadro
let acc = 0;
export function updatePhysics(dt) {
  if (!phys.ready || !phys.bodies.length) { acc = 0; return; }
  acc = Math.min(acc + dt, 3 / 60);
  while (acc >= 1 / 60) { world.step(); acc -= 1 / 60; phys.steps++; }
  for (const b of phys.bodies) {
    if (b.gone) continue;
    const t = b.body.translation(), r = b.body.rotation(), v = b.body.linvel();
    b.obj.position.set(t.x, t.y, t.z); b.obj.quaternion.set(r.x, r.y, r.z, r.w);
    const speed = Math.hypot(v.x, v.y, v.z);
    // "pancada": a velocidade caiu de repente = bateu em algo. Quem quiser (pedaço grande) se despedaça.
    if (b.onLand && !b.landed && b.lastV - speed > 7) { b.landed = true; b.onLand(b, b.lastV); }
    b.lastV = speed;
    // rede de segurança: se algo atravessou o chão (encaixe ruim ou passo grande), volta para cima dele
    const gy = heightAt(t.x, t.z);
    if (t.y < gy - 2.5) { b.body.setTranslation({ x: t.x, y: gy + 1, z: t.z }, true); b.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
  }
  prune(phys.bodies, b => !b.gone);
}
export const physCounts = () => ({ ys: phys.bodies.slice(0, 6).map(b => +b.obj.position.y.toFixed(1)), landed: phys.bodies.filter(b => b.landed).length, ready: phys.ready, failed: phys.failed, bodies: phys.bodies.length, statics: phys.statics.size });
export function clearPhysics() { for (const b of phys.bodies) removeBody(b); phys.bodies.length = 0; }
