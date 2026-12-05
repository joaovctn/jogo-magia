// Motor de impacto: a "encenação" dos golpes fortes, reaproveitada por todas as magias.
// @imports-begin
import * as THREE from 'three';
import { camera, composer, grade, scene } from '../core/engine.js';
import { S } from '../state.js';
import { SFX, epic, nz, tn } from '../core/audio.js';
import { settings } from '../core/settings.js';
import { lens, punch } from './spellfx.js';
import { duckMusic } from '../core/music.js';
import { V, prune } from '../core/util.js';
import { epicMoment } from '../ui/highlights.js';
import { rumble } from '../ui/feedback.js';
import { grassWave } from '../world/grassgpu.js';
// @imports-end
// Um golpe que parece enorme tem quatro tempos:
//   1. preparação  — a tela "segura o fôlego": cores se separam, som agudo subindo (charge)
//   2. impacto     — um instante congelado: quadro em duas cores (inkFrame), runas no ar (runeBurst),
//                    pausa no golpe (S.hitStop) e câmera tremendo
//   3. consequência — destruição, poeira, pedaços (isso fica em cada magia)
//   4. respiro     — a música abaixa quase até o silêncio por um segundo (duckMusic)
// Cada função aqui é barata e independente, então cada magia escolhe a sua combinação.

export const impact = { ink: 0, inkT: 0, inkA: '#2b1259', inkB: '#ffe6b0', charge: 0, dark: 0, darkT: 0, frost: 0, last: 0 };

// ---------- runas no ar ----------
// Textura grande desenhada uma vez num canvas: anéis, marcas de relógio, runas e um hexagrama.
const bigRunes = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.translate(256, 256); g.strokeStyle = g.fillStyle = '#fff';
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); };
  ring(248, 5); ring(232, 2); ring(178, 3); ring(120, 2); ring(60, 4);
  for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, l = i % 6 ? 8 : 18; g.lineWidth = i % 6 ? 1.5 : 3; g.beginPath(); g.moveTo(Math.cos(a) * 232, Math.sin(a) * 232); g.lineTo(Math.cos(a) * (232 - l), Math.sin(a) * (232 - l)); g.stroke(); }
  g.font = 'bold 30px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
  for (let i = 0; i < 24; i++) { g.save(); g.rotate(i / 24 * Math.PI * 2); g.fillText(runes[i], 0, -205); g.restore(); }
  g.lineWidth = 3;
  for (const off of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = off + i / 3 * Math.PI * 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 176, Math.sin(a) * 176); } g.stroke(); } // hexagrama
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; g.beginPath(); g.arc(Math.cos(a) * 150, Math.sin(a) * 150, 18, 0, 7); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const plane = new THREE.PlaneGeometry(1, 1);
const bursts = [];
const ease = t => 1 - Math.pow(1 - Math.min(1, t), 3);
// pos: centro; size: diâmetro final (m); ground: deitado no chão; color: cor HDR (acima de 1 o bloom faz brilhar)
// cor do corte escolhida no Visual do mago (meta/cosmetics.js preenche); o resto do jogo lê daqui
export const CUTCOL = { rgb: [2.2, 1.5, .5], rune: [1.5, 1.05, .4], css: ['#f59e0b2a', '#fbbf24aa', '#fde68a'] };
export function runeBurst(pos, { size = 14, color = CUTCOL.rune, ground = false, life = 1.1, rings = 3 } = {}) {
  const g = new THREE.Group(); g.position.copy(pos);
  if (ground) g.rotation.x = -Math.PI / 2; else g.quaternion.copy(camera.quaternion);
  const mats = [];
  for (let i = 0; i < rings; i++) {
    const m = new THREE.MeshBasicMaterial({ map: bigRunes, color: new THREE.Color(...color).multiplyScalar(1 - i * .18), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: !!ground, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(plane, m); mesh.position.z = i * .02; mesh.userData.k = 1 - i * .28; mesh.userData.dir = i % 2 ? -1 : 1;
    g.add(mesh); mats.push(m);
  }
  scene.add(g); bursts.push({ g, mats, size, t: 0, life });
}

// ---------- quadro de impacto (duas cores, estilo anime) ----------
// O shader de correção de cor (engine.js) troca cada pixel por uma de duas cores conforme o brilho.
export function inkFrame(dur = .1, a = '#2b1259', b = '#ffe6b0') {
  if (settings.calm) return; // modo calmo: sem clarões
  impact.inkT = Math.max(impact.inkT, dur); impact.inkA = a; impact.inkB = b;
  grade.uniforms.inkA?.value.set(a); grade.uniforms.inkB?.value.set(b);
}

// ---------- som da preparação: um brilho agudo que sobe enquanto você carrega ----------
const hum = { o: null, g: null, f: null };
export function chargeStart() {
  const c = SFX.ctx; if (!c || !SFX.on || hum.o) return;
  hum.o = c.createOscillator(); hum.g = c.createGain(); hum.f = c.createBiquadFilter();
  hum.o.type = 'sawtooth'; hum.o.frequency.value = 220; hum.f.type = 'bandpass'; hum.f.Q.value = 6; hum.f.frequency.value = 900;
  hum.g.gain.value = .0001; hum.o.connect(hum.f); hum.f.connect(hum.g); hum.g.connect(SFX.out); hum.o.start();
}
export function chargeSet(k) {
  impact.charge = k;
  if (!hum.o) return; const t = SFX.ctx.currentTime;
  hum.o.frequency.setTargetAtTime(220 + k * 660, t, .05); hum.f.frequency.setTargetAtTime(900 + k * 4200, t, .05);
  hum.g.gain.setTargetAtTime(.015 + k * .06, t, .05);
}
export function chargeStop() {
  impact.charge = 0; if (!hum.o) return;
  const t = SFX.ctx.currentTime, o = hum.o; hum.g.gain.setTargetAtTime(.0001, t, .03); o.stop(t + .2);
  hum.o = hum.g = hum.f = null;
}

// ---------- o golpe completo, com intensidade 0..1 ----------
// Junta tudo: congelar, quadro de tinta, câmera, lente, som em camadas e o respiro da música.
export function bigHit(pos, k = 1, { ink = true, colors, runes = true, size, ground = false, runeColor, sound = true } = {}) {
  // golpes em sequência (chuva de meteoros, várias magias juntas): só o primeiro congela e pinta a tela,
  // senão vira um pisca-pisca cansativo. Os outros ganham só câmera, runas e som.
  const now = performance.now(), fresh = now - impact.last > 450; if (fresh) impact.last = now;
  if (fresh) { epicMoment(k * 10, 'golpe'); rumble(k); if (pos) grassWave(pos, k); } // + onda na grama (world/grassgpu.js) // nota para os melhores momentos + vibração proporcional
  if (fresh) S.hitStop = Math.max(S.hitStop, .05 + .1 * k);
  S.shake = Math.max(S.shake, .6 + .8 * k);
  punch(.006 + .018 * k, .25 + .5 * k);
  if (fresh && ink && k > .45) inkFrame(.06 + .06 * k, ...(colors || []));
  if (runes && pos) runeBurst(pos, { size: size || 10 + 10 * k, ground, color: runeColor });
  if (sound) epic(k); // som em camadas: estalo, queda sub, estrondo, ronco e eco (core/audio.js)
  if (k > .5) duckMusic(.85, .6 + k);
}

export function updateImpact(dt, real) {
  // preparação: as cores se separam devagar conforme carrega
  if (impact.charge > 0) lens.aberr = Math.max(lens.aberr, impact.charge * .007);
  impact.inkT = Math.max(0, impact.inkT - real);
  if (!S.playing) impact.frost = 0;
  // céu escurecendo (meteoro caindo): sobe rápido, volta devagar
  impact.darkT = Math.max(0, impact.darkT - real);
  impact.dark += ((impact.darkT > 0 ? 1 : 0) - impact.dark) * Math.min(1, real * (impact.darkT > 0 ? 3 : 1.2));
  if (grade.uniforms.dark) grade.uniforms.dark.value = settings.calm ? impact.dark * .4 : impact.dark;
  impact.ink = impact.inkT > 0 ? 1 : 0;
  if (grade.uniforms.ink) grade.uniforms.ink.value = composer ? impact.ink : 0;
  for (const b of bursts) {
    b.t += real; const k = b.t / b.life, grow = ease(b.t / .28), fade = k < .45 ? 1 : Math.max(0, 1 - (k - .45) / .55);
    b.g.children.forEach((m, i) => {
      m.scale.setScalar(b.size * m.userData.k * (.25 + .75 * grow) * (1 + k * .15));
      m.rotation.z += real * m.userData.dir * (1.6 - i * .4);
      m.material.opacity = fade;
    });
    if (k >= 1) { scene.remove(b.g); b.mats.forEach(m => m.dispose()); b.done = true; }
  }
  prune(bursts, b => !b.done);
}
export const impactCounts = () => ({ bursts: bursts.length });
