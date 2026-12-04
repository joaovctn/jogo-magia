// Regiões do mapa: cada uma tem clima, cor de chão, inimigos e um chefe próprio.
// @imports-begin
import * as THREE from 'three';
import { meta, saveMeta } from '../meta/talents.js';
import { heightAt } from './terrain.js';
import { M } from '../core/materials.js';
import { scene } from '../core/engine.js';
import { S, player } from '../state.js';
import { banner } from '../ui/hud.js';
import { track } from '../meta/telemetry.js';
import { setWeather, weather } from '../core/weather.js';
import { sound } from '../core/audio.js';
import { V } from '../core/util.js';
import { spawnEnemy } from '../enemies/enemies.js';
import { toast } from '../meta/achievements.js';
// @imports-end
// A região é um círculo grande; perto da borda o efeito vai sumindo (k de 0 a 1), então a
// transição é gradual — o chão vai embranquecendo aos poucos quando você sobe para os picos.
export const REGIONS = [
  { id: 'snow', name: 'Picos Gelados', icon: '🏔️', x: -540, z: -640, r: 300, weather: 'snow', types: ['skeleton', 'warden', 'golem', 'wisp'], boss: 'boss', bossName: 'Colosso de Gelo', reward: 40 },
  { id: 'swamp', name: 'Pântano Sombrio', icon: '🐸', x: 600, z: 620, r: 280, weather: 'fog', types: ['slime', 'necro', 'skeleton', 'wisp'], boss: 'lich', bossName: 'Lich do Pântano', reward: 40 },
  { id: 'forest', name: 'Floresta Antiga', icon: '🌲', x: 640, z: -620, r: 280, weather: 'cloudy', types: ['assassin', 'archer', 'shaman', 'knight'], boss: 'dragon', bossName: 'Dragão da Floresta', reward: 50 }
];
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// região onde (x, z) está e com que força (1 no centro, some na borda)
export function regionAt(x, z) {
  for (const R of REGIONS) { const d = Math.hypot(x - R.x, z - R.z); if (d < R.r) return { R, k: 1 - smoothstep(R.r * .65, R.r, d) }; }
  return null;
}
export const region = { cur: null, k: 0, altars: [] };
meta.regions ??= {};

// altar do chefe: coluna de luz no centro da região (some depois que o chefe cai)
export function buildRegions() {
  for (const R of REGIONS) {
    const g = new THREE.Group(), y = heightAt(R.x, R.z);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 160, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1, 3), transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.position.y = 80; g.add(beam);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.2, 1.2, 8), M.stone); stone.position.y = .6; stone.castShadow = true; g.add(stone);
    g.position.set(R.x, y, R.z); scene.add(g);
    region.altars.push({ R, g, beam, spawned: false });
  }
  syncAltars();
}
export function syncAltars() { for (const a of region.altars) a.g.visible = !meta.regions[a.R.id]; }

export function updateRegions(dt, now) {
  const hit = S.dungeon ? null : regionAt(player.x, player.z);
  const cur = hit && hit.k > .35 ? hit.R : null;
  region.k = hit ? hit.k : 0;
  if (cur !== region.cur) {
    region.cur = cur;
    if (cur) { banner(`${cur.icon} ${cur.name}`, 3); track('region', cur.id); }
  }
  // dentro da região o clima dela "puxa": troca para o clima da região e segura enquanto você estiver lá
  if (cur && weather.kind !== cur.weather) setWeather(cur.weather);
  if (cur) weather.t = Math.max(weather.t, 30);
  for (const a of region.altars) {
    if (!a.g.visible) continue;
    a.beam.material.opacity = .25 + Math.sin(now / 400) * .1; a.beam.rotation.y += dt * .3;
    const d = Math.hypot(player.x - a.R.x, player.z - a.R.z);
    if (d < 14 && !a.spawned && S.playing) {
      if (!(S.mode === 'battle' || S.mode === 'story')) { if (Math.random() < dt) banner(`${a.R.icon} Volte no modo Batalha para desafiar: ${a.R.bossName}`, 2); continue; }
      a.spawned = true; banner(`⚠️ ${a.R.bossName} despertou!`, 3.5); sound.roar(V(a.R.x, 0, a.R.z));
      const e = spawnEnemy(a.R.boss, { x: a.R.x + 10, z: a.R.z + 10 });
      if (e) { e.regionBoss = a.R.id; if (a.R.id === 'snow') for (const m of e.mats) m.color?.lerp(new THREE.Color('#bfe3ff'), .6); }
    }
  }
}
// chamado quando um inimigo morre
export function regionKill(e) {
  if (!e.regionBoss) return;
  const R = REGIONS.find(r => r.id === e.regionBoss); meta.regions[R.id] = true; meta.crystals += R.reward; saveMeta(); syncAltars();
  const nf = ['snow', 'swamp', 'forest'].filter(id => meta.regions[id]).length; // cada guardião guardava um fragmento do selo do Titã
  banner(`🏆 ${R.bossName} derrotado! +${R.reward} 💎 · 🔹 Fragmento do selo ${nf}/3`, 4.5); toast(`${R.icon} ${R.name}`, nf >= 3 ? 'Selo completo: o Titã vai enfrentar você enfraquecido' : 'Região libertada! Cada fragmento enfraquece o Titã');
  for (const a of region.altars) a.spawned = false;
}
// inimigos da região aparecem mais quando você luta dentro dela
export function regionType() { return region.cur && Math.random() < .55 * region.k ? region.cur.types[Math.floor(Math.random() * region.cur.types.length)] : null; }
export function resetRegions() { for (const a of region.altars) a.spawned = false; }
