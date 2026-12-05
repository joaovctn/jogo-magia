// Nêmesis: o inimigo que te derrotou ganha nome, fica mais forte e volta depois, provocando.
// @imports-begin
import * as THREE from 'three';
import { enemies, spawnEnemy } from '../enemies/enemies.js';
import { meta, saveMeta } from './talents.js';
import { toast } from './achievements.js';
import { flatForward } from '../magic/spells.js';
import { S, player } from '../state.js';
import { rv } from '../core/math.js';
import { scene } from '../core/engine.js';
import { boxGeo } from '../core/materials.js';
import { CUTCOL } from '../fx/impact.js';
import { banner } from '../ui/hud.js';
import { rumble } from '../ui/feedback.js';
import { killCam } from '../fx/cinema.js';
// @imports-end
// Quem te acertou por último: damagePlayer recebe a posição de quem bateu (e.pos), e a posição É o
// próprio objeto do inimigo — então dá para achar o inimigo exato (noteHitter).
// Ao perder a partida, ele vira nêmesis (ou sobe de nível, se já era). Em partidas seguintes
// (batalha, sobrevivência, livre), depois de 50 s ele pode voltar: maior, aura vermelha, nome
// flutuando, mais vida. Se você o machucou e ele escapou, volta com uma CICATRIZ dourada (a marca
// do seu corte). Vencê-lo dá cristais e encerra a rivalidade.

const NAMES = ['Grok', 'Varsha', 'Moldrek', 'Ilyx', 'Kraven', 'Thessa', 'Ruun', 'Zarok', 'Belgra', 'Osrik'];
const TITLES = ['o Sem-Medo', 'a Implacável', 'o Quebra-Magos', 'a Sombra Rubra', 'o Que Não Esquece', 'a Lâmina Fria'];
const TAUNTS = ['Você de novo, mago?', 'Ainda sinto o seu corte… vou devolver.', 'Desta vez você não escapa.', 'Lembra de mim?', 'Sua magia não me assusta mais.'];
const OK_TYPES = ['knight', 'archer', 'assassin', 'shaman', 'skeleton', 'necro', 'golem', 'specter', 'mirror', 'digger', 'efire', 'eice', 'estorm'];
let lastHitter = null;
const N = { t: 0, e: null, tried: false };
export function noteHitter(src) { if (!src) return; for (const e of enemies) if (e.pos === src) { lastHitter = e; return; } }
export function nemesisOnDeath() {
  const k = lastHitter; lastHitter = null;
  if (N.e?.alive) { const n = meta.nemesis; n.level++; n.wins = (n.wins || 0) + 1; saveMeta(); toast(`😈 ${n.name} venceu de novo`, `Agora no nível ${n.level}. Ele vai voltar mais forte.`); return; }
  if (!k || !OK_TYPES.includes(k.type) || meta.nemesis) return;
  const name = NAMES[Math.floor(Math.random() * NAMES.length)], title = TITLES[Math.floor(Math.random() * TITLES.length)];
  meta.nemesis = { type: k.type, name: `${name}, ${title}`, level: 1, scar: false, wins: 1 }; saveMeta();
  toast(`😈 Novo nêmesis: ${meta.nemesis.name}`, 'O inimigo que te derrotou vai se lembrar de você.');
}
function label(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = 'bold 44px Georgia'; g.textAlign = 'center'; g.lineWidth = 8; g.strokeStyle = '#000'; g.fillStyle = '#ff6b6b';
  g.strokeText(text, 256, 62); g.fillText(text, 256, 62);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(6, 1.1, 1); s.renderOrder = 5; return s;
}
function spawnNemesis() {
  const n = meta.nemesis, f = flatForward();
  const e = spawnEnemy(n.type, { x: player.x + f.x * 38 + rv(10), z: player.z + f.z * 38 + rv(10) }); if (!e) return;
  e.nemesis = true; e.maxHp = e.hp = Math.round(e.hp * (3 + n.level) * 10) / 10; e.dmg *= 1.3 + .15 * n.level; e.points *= 5;
  e.g.scale.multiplyScalar(1.35); for (const m of e.mats) m.emissive?.setRGB(.35, .02, .02);
  e.tag = label(n.name); scene.add(e.tag);
  if (n.scar) { // a marca do seu golpe: uma faixa dourada atravessando o corpo
    const sc = new THREE.Mesh(boxGeo(.08, Math.abs(e.height) * .7, .08, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(...CUTCOL.rgb).multiplyScalar(1.4) }));
    sc.position.set(0, Math.abs(e.height) * .55 / 1.35, .32); sc.rotation.z = .7; e.g.add(sc);
  }
  N.e = e;
  banner(`😈 ${n.name.toUpperCase()} voltou! "${TAUNTS[Math.floor(Math.random() * TAUNTS.length)]}"`, 4);
  S.shake = Math.max(S.shake, .6); rumble(.6);
}
export function updateNemesis(dt) {
  const e = N.e;
  if (e) {
    if (e.tag) { e.tag.visible = e.alive; e.tag.position.set(e.pos.x, e.pos.y + Math.abs(e.height) * 1.35 + 1.2, e.pos.z); }
    if (e.alive && e.hp < e.maxHp * .5) e.hurt = true;
    if (!e.alive) { if (e.tag) { scene.remove(e.tag); e.tag.material.map.dispose(); e.tag.material.dispose(); } N.e = null; }
  }
  if (!S.playing || !meta.nemesis || N.e || N.tried || S.daily || S.duel || S.mode === 'story' || S.dungeon) return;
  if ((N.t += dt) > 50) { N.tried = true; if (Math.random() < .6) spawnNemesis(); }
}
export function nemesisKilled(e) {
  if (!e.nemesis) return;
  const n = meta.nemesis, gain = 20 + 10 * n.level; meta.crystals += gain; meta.nemesisDefeated = (meta.nemesisDefeated || 0) + 1; meta.nemesis = null; saveMeta();
  banner(`🏆 Você derrotou ${n.name}! +${gain} 💎`, 4); killCam(e);
}
// fim de partida sem morrer: se ele apanhou e fugiu, volta com cicatriz
export function nemesisMatchEnd() {
  if (N.e?.alive && N.e.hurt && meta.nemesis && !meta.nemesis.scar) { meta.nemesis.scar = true; meta.nemesis.level++; saveMeta(); toast(`😈 ${meta.nemesis.name} fugiu`, 'Ele leva a marca do seu golpe — e vai voltar.'); }
  if (N.e?.tag) scene.remove(N.e.tag); N.e = null; N.t = 0; N.tried = false;
}
export const spawnNemesisNow = () => spawnNemesis(); // para testes
