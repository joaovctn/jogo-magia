// Santuários Antigos: três magias poderosas só se aprendem achando estes lugares no mapa.
// @imports-begin
import * as THREE from 'three';
import { flagAt, heightAt } from './terrain.js';
import { F_BUILD, F_ROAD, F_WATER } from './mapdata.js';
import { meta, saveMeta } from '../meta/talents.js';
import { banner } from '../ui/hud.js';
import { sound } from '../core/audio.js';
import { M, boxGeo } from '../core/materials.js';
import { scene } from '../core/engine.js';
import { S, player } from '../state.js';
import { V } from '../core/util.js';
import { runeBurst } from '../fx/impact.js';
import { glow } from '../fx/particles.js';
import { rand, rv } from '../core/math.js';
import { toast } from '../meta/achievements.js';
// @imports-end
// Golem (perto dos Picos Gelados), Parar o tempo (perto do Pântano) e Corte do Horizonte (perto da
// Floresta Antiga). Cada um tem um feixe de luz dourado que se vê de longe e um marcador ◆ no
// minimapa, preso na borda quando está longe. Basta chegar perto para aprender (fica salvo).
// É a recompensa de explorar: o mapa tem 2 km, e o dragão (tecla F) ajuda a chegar.

export const ANCIENT = [
  { id: 'golem', icon: '🗿', name: 'Golem aliado', x: -360, z: -400, col: [1.6, 1.2, .6] },
  { id: 'hourglass', icon: '⌛', name: 'Parar o tempo', x: 410, z: 400, col: [.6, 1.2, 2.2] },
  { id: 'horizon', icon: '🌅', name: 'Corte do Horizonte', x: 420, z: -400, col: [2.2, 1.5, .5] }
];
const okHere = (x, z) => !(flagAt(x, z) & (F_WATER | F_BUILD | F_ROAD));
export const learned = id => !!meta.secrets?.includes(id);
export function lockedMsg(id) {
  const a = ANCIENT.find(s => s.id === id); if (!a) return false;
  if (learned(id)) return false;
  banner(`🔒 ${a.icon} ${a.name}: ache o Santuário Antigo (◆ dourado no minimapa)`, 3); sound.nomana?.();
  return true;
}
export function buildAncient() {
  for (const a of ANCIENT) {
    for (let k = 0; k < 30 && !okHere(a.x, a.z); k++) { a.x += 7; a.z += 4; }
    const y = heightAt(a.x, a.z), g = new THREE.Group(); g.position.set(a.x, y, a.z);
    const stone = M.stone || M.golem, col = new THREE.Color(...a.col);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, .6, 8), stone).translateY(.3));
    for (let i = 0; i < 8; i++) { const ang = i / 8 * Math.PI * 2, h = i % 2 ? 4 : 6.5; g.add(new THREE.Mesh(boxGeo(.8, h, .8), stone).translateX(Math.cos(ang) * 4.8).translateZ(Math.sin(ang) * 4.8).translateY(h / 2 + .6)); }
    const glyph = new THREE.Mesh(new THREE.TorusKnotGeometry(.9, .22, 80, 10), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.4) }));
    glyph.position.y = 4; g.add(glyph);
    // feixe vertical aditivo, sem neblina: visível de muito longe (mesma ideia do feixe dos orbes)
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.6, 1.6, 120, 12, 1, true).translate(0, 60, 0), new THREE.ShaderMaterial({
      uniforms: { col: { value: col.clone().multiplyScalar(.5) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 col; varying float vY; void main() { gl_FragColor = vec4(col * pow(1.0 - vY, 2.0), 1.0); }' }));
    beam.frustumCulled = false; g.add(beam);
    scene.add(g); Object.assign(a, { g, glyph, beam, y });
  }
  sync();
}
function sync() { for (const a of ANCIENT) if (a.g) { a.beam.visible = !learned(a.id); a.glyph.material.color.setRGB(...a.col).multiplyScalar(learned(a.id) ? .3 : 1.4); } }
export function updateAncient(dt, now) {
  for (const a of ANCIENT) {
    if (!a.g) continue;
    a.glyph.rotation.y += dt * 1.2; a.glyph.rotation.x = Math.sin(now / 900) * .4; a.glyph.position.y = 4 + Math.sin(now / 600) * .3;
    if (learned(a.id) || !S.playing || Math.hypot(player.x - a.x, player.z - a.z) > 5.5) continue;
    (meta.secrets ??= []).push(a.id); saveMeta(); sync();
    const p = V(a.x, a.y + 4, a.z);
    runeBurst(p, { size: 18, color: a.col, life: 1.6 }); S.shake = Math.max(S.shake, .6); sound.perk();
    for (let i = 0; i < 80; i++) glow.add(p.x, p.y, p.z, rv(10), rv(8), rv(10), rand(.8, 1.4), .6, .1, a.col, [.3, .3, .3], 1, 0, 4);
    banner(`${a.icon} Você aprendeu: ${a.name}!`, 4); toast('Santuário Antigo', `${a.name} desbloqueado`);
  }
}
// marcadores para o minimapa (hud.js)
export const ancientMarks = () => ANCIENT.filter(a => !learned(a.id)).map(a => ({ x: a.x, z: a.z, color: '#facc15' }));
