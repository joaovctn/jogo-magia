// Mestre Aldric: o velho mago da praça. Conta a história, apresenta as missões e ensina.
// @imports-begin
import * as THREE from 'three';
import { M } from '../core/materials.js';
import { groundY } from './buildings.js';
import { scene } from '../core/engine.js';
import { $ } from '../core/util.js';
import { S, player } from '../state.js';
import { MISSIONS, mission } from '../meta/missions.js';
import { meta } from '../meta/talents.js';
import { settings } from '../core/settings.js';
import { lang, tr } from '../ui/i18n.js';
import { villageRequests } from '../meta/quests.js';
// @imports-end
const LORE = [
  'Há mil anos, o Reino Arcano era protegido pela Pedra das Marés. Quando ela rachou, a magia vazou para o mundo.',
  'Quem consegue moldar essa magia com as mãos vira mago. Você é o primeiro em muito tempo.',
  'O Lich quer a magia para si, o Kraken desperta com ela, e o dragão... o dragão só quer voltar a dormir.'
];
const BRIEF = {
  1: 'Os cavaleiros sombrios marcham para a vila. Segure três ondas e mostre a eles quem protege este lugar.',
  2: 'Nossa carroça de suprimentos precisa chegar ao castelo do leste. Ela só anda com você por perto. Cuidado com emboscadas.',
  3: 'A torre central do castelo do norte virou um ninho de arqueiros e golens. Derrube-a.',
  4: 'O dragão voa alto demais para as suas magias. Use a nevasca: com as asas congeladas, ele cai.',
  5: 'O Lich se esconde atrás de três filactérias. Quando ele ficar imune, quebre os cristais que giram em volta dele.',
  6: 'Os tentáculos do Kraken protegem a cabeça. Corte-os com a pinça e ele terá de subir. E fique longe do redemoinho!',
  7: 'Nos Picos Gelados há um altar antigo. Proteja-o por dois minutos e meio, ou a montanha desperta.',
  8: 'Quatro portais rasgaram o Pântano Sombrio. Cada um solta criaturas sem parar. Feche todos.',
  9: 'Um ladrão levou meu livro de runas para a Floresta Antiga. Ele foge, não luta. Alcance-o!',
  10: 'A curandeira precisa chegar à vila do noroeste. Ela só anda com você por perto.',
  11: 'Os três guardiões das regiões vêm juntos à vila. É a batalha final.'
};
export const npc = { g: null, pos: { x: 6, z: 14 }, near: false, greeted: false };
function build() {
  const g = new THREE.Group(), robe = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: .85 }), skin = new THREE.MeshStandardMaterial({ color: '#d6a27a', roughness: .8 }), beard = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 1 }), star = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, .8) });
  g.add(new THREE.Mesh(new THREE.ConeGeometry(.55, 1.8, 12), robe).translateY(.9));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10), skin).translateY(1.9));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(.18, .6, 10), beard).rotateX(Math.PI).translateY(-1.65).translateZ(.12));
  const hat = new THREE.Mesh(new THREE.ConeGeometry(.32, .9, 12), robe); hat.position.set(0, 2.35, 0); hat.rotation.z = .2; g.add(hat);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .04, 16), robe).translateY(2.02));
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(.05), star); s.position.set(Math.cos(i * 1.3) * .28, 2.2 + i * .07, Math.sin(i * 1.3) * .28); g.add(s); }
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(.03, .04, 2.2, 6), M.wood); staff.position.set(.45, 1.1, .1); g.add(staff);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 2.5, 5) })); orb.position.set(.45, 2.25, .1); g.add(orb);
  g.position.set(npc.pos.x, groundY(npc.pos.x, npc.pos.z), npc.pos.z); scene.add(g); npc.g = g; npc.orb = orb;
}
// caixa de diálogo com efeito de máquina de escrever e botões de escolha
const dlg = { lines: [], i: 0, shown: 0, choices: null, after: null };
export const dialogOpen = () => !$('dialog').hidden;
export function say(lines, choices = null, after = null) {
  Object.assign(dlg, { lines: (Array.isArray(lines) ? lines : [lines]).map(tr), i: 0, // tr: traduz antes da máquina de escrever (letra por letra o tradutor não reconheceria a frase)
    shown: 0, choices, after }); speak(dlg.lines[0]);
  $('dialog').hidden = false; $('dlgchoices').innerHTML = ''; S.paused = true;
  if (document.pointerLockElement) document.exitPointerLock?.(); // com o mouse travado no jogo, o clique não chegaria na caixa de fala
}
const lineDone = () => dlg.shown >= (dlg.lines[dlg.i] || '').length;
function next() {
  if (!lineDone()) { dlg.shown = 999; return; } // toque: mostra a frase toda
  if (dlg.i < dlg.lines.length - 1) { dlg.i++; dlg.shown = 0; speak(dlg.lines[dlg.i]); return; }
  if (dlg.choices) return; // esperando um botão
  if (dlg.after) dlg.after(); else close();
}
function close() { speechSynthesis?.cancel(); $('dialog').hidden = true; S.paused = false; npc.cool = 4; }
export const closeDialog = close; // Esc fecha a fala (player.js)
function menu() {
  const nm = MISSIONS.find(m => m.id === meta.story + 1);
  say('O que você quer saber, jovem mago?', [
    ['📜 Conte a história', () => say(LORE)],
    nm ? [`${nm.icon} Próxima missão`, () => say([BRIEF[nm.id], 'Quando estiver pronto, escolha "História" no menu.'])] : ['🏆 Missões', () => say('Você completou todas as missões. O reino canta o seu nome!')],
    ['🪧 Pedidos da vila', () => say([...villageRequests().map(m => `${m.who} pede: ${m.text}.${m.claimed ? ' (já resolvido!)' : ''}`), 'Os pedidos mudam todo dia. Resgate a recompensa em "Missões".'])],
    ['✨ Me dê uma dica', () => say(TIPS[Math.floor(Math.random() * TIPS.length)])],
    ['👋 Até logo', close]
  ]);
}
const TIPS = [
  'Desenhe um círculo no ar com o indicador: a runa de cura já salvou muitos magos.',
  'Inimigo molhado + raio = choque em todos os molhados por perto. Na chuva, todo mundo está molhado!',
  'Congelado + fogo vira vapor, e o vapor cega quem está em volta.',
  'Bata palmas com as duas mãos abertas para uma explosão arcana.',
  'O portal roxo perto da vila leva à masmorra. Cada andar é diferente.',
  'Os santuários de pedra dão poderes por 30 segundos. Procure no mapa.'
];
export function updateNpc(dt, now) {
  if (!npc.g) build();
  npc.orb.material.color.setRGB(1.5 + Math.sin(now / 300) * .5, 2.5, 5);
  const d = Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z), active = S.playing && S.mode === 'free' && !S.dungeon && !mission.cur;
  npc.g.visible = !S.dungeon && !S.ar;
  if (d < 25) npc.g.rotation.y = Math.atan2(player.x - npc.pos.x, player.z - npc.pos.z);
  npc.cool = Math.max(0, (npc.cool || 0) - dt);
  if (active && d < 3.5 && !dialogOpen() && npc.cool <= 0) {
    if (!npc.greeted) { npc.greeted = true; say(['Ah, finalmente! Eu sou Aldric, mestre dos magos deste reino.', 'Sinto a magia nas suas mãos. Venha falar comigo sempre que precisar.'], null, menu); }
    else menu();
  }
  if (!dialogOpen()) return;
  const line = dlg.lines[dlg.i] || '';
  dlg.shown = Math.min(line.length, dlg.shown + dt * 45); // escrita letra por letra
  $('dlgtext').textContent = line.slice(0, Math.floor(dlg.shown));
  if (dlg.i === dlg.lines.length - 1 && lineDone() && dlg.choices && !$('dlgchoices').children.length) {
    $('dlgchoices').innerHTML = dlg.choices.map((c, i) => `<button data-i="${i}" class="alt">${tr(c[0])}</button>`).join('');
    for (const b of $('dlgchoices').querySelectorAll('button')) b.onclick = e => { e.stopPropagation(); dlg.choices[+b.dataset.i][1](); };
  }
}
export function initDialog() {
  $('dialog').onclick = () => next();
  // teclado também avança a fala: Espaço, Enter ou E
  addEventListener('keydown', e => { if (!dialogOpen() || !['Space', 'Enter', 'KeyE'].includes(e.code)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!dlg.choices || dlg.i < dlg.lines.length - 1 || !lineDone()) next(); }, true);
}
// voz do mestre: o próprio navegador fala (síntese de voz). Voz mais grave e devagar = velho sábio.
export function speak(text) {
  if (!settings.npcVoice && settings.npcVoice !== undefined || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text), want = lang.cur === 'en' ? 'en' : 'pt';
  const v = speechSynthesis.getVoices().filter(v => v.lang.startsWith(want));
  u.voice = v.find(x => /male|homem|daniel|ricardo|felipe/i.test(x.name)) || v[0] || null;
  u.lang = want === 'en' ? 'en-US' : 'pt-BR'; u.pitch = .7; u.rate = .95; u.volume = settings.sfx ?? 1;
  speechSynthesis.speak(u);
}
