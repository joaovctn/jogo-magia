// Som gerado na hora com Web Audio (sem arquivos de áudio)
// @imports-begin
import * as THREE from 'three';
import { clamp, rand } from './math.js';
import { camera } from './engine.js';
import { settings } from './settings.js';
// @imports-end
// @exported
export const SFX = { ctx: null, out: null, noise: null, on: true };
try { SFX.on = localStorage.getItem('reino-som') !== '0'; } catch {}
export function audioInit() {
  if (SFX.ctx) { SFX.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  const ctx = SFX.ctx = new AC(), comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
  SFX.out = ctx.createGain(); SFX.out.gain.value = SFX.on ? .7 * settings.sfx : 0; SFX.out.connect(comp);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  SFX.noise = buf;
  // vento de fundo: ruído filtrado com um filtro que oscila devagar
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
  src.buffer = buf; src.loop = true; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = .06;
  lfo.frequency.value = .08; lg.gain.value = 180; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
  src.connect(f); f.connect(g); g.connect(SFX.out); src.start();
}
// ===== som espacial =====
// Se o som tem posição no mundo, ele passa por um PannerNode com HRTF ("função de transferência
// relativa à cabeça"): um filtro medido em cabeças reais que imita como a orelha recebe o som de
// cada direção. Com fone de ouvido dá para saber se a explosão foi à esquerda ou atrás de você.
// Em vez de mover o "ouvinte" a cada quadro, levo a posição do som para o espaço da câmera
// (rel = posição − câmera, girada pelo inverso da rotação da câmera): o ouvinte fica parado na origem.
let curPos = null;
const _rel = new THREE.Vector3(), _iq = new THREE.Quaternion();
function dest(c) {
  if (!curPos) return SFX.out;
  const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; // o volume pela distância já vem do vol()
  _rel.copy(curPos).sub(camera.position).applyQuaternion(_iq.copy(camera.quaternion).invert());
  if (_rel.lengthSq() < 1) _rel.set(0, 0, -1);
  _rel.normalize();
  if (p.positionX) { p.positionX.value = _rel.x; p.positionY.value = _rel.y; p.positionZ.value = _rel.z; } else p.setPosition(_rel.x, _rel.y, _rel.z);
  p.connect(SFX.out); return p;
}
export function nz(dur, { type = 'lowpass', f0 = 1000, f1 = f0, q = 1, gain = .5, attack = .005, delay = 0 } = {}) {
  const c = SFX.ctx; if (!c || !SFX.on || gain <= .001) return;
  const t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = SFX.noise; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest(c)); s.start(t, rand(0, 1)); s.stop(t + dur + .05);
}
export function tn(dur, { type = 'sine', f0 = 440, f1 = f0, gain = .3, attack = .005, delay = 0 } = {}) {
  const c = SFX.ctx; if (!c || !SFX.on || gain <= .001) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(dest(c)); o.start(t); o.stop(t + dur + .05);
}
export const vol = p => p ? clamp(1 - p.distanceTo(camera.position) / 450, .08, 1) : 1;
export const sound = {
  slash: () => { nz(.35, { type: 'bandpass', f0: 600, f1: 5000, q: 2, gain: .6, attack: .02 }); tn(.4, { f0: 1200, f1: 2400, gain: .08 }); },
  meteor: () => nz(1.4, { f0: 150, f1: 1200, gain: .35, attack: 1.2 }),
  boom: p => { const v = vol(p); nz(2.2, { f0: 1500, f1: 60, gain: v, attack: .01 }); tn(1.4, { f0: 110, f1: 28, gain: .9 * v }); nz(.25, { type: 'highpass', f0: 3000, f1: 1000, gain: .4 * v }); },
  thunder: p => { const v = vol(p); nz(.18, { type: 'highpass', f0: 4000, f1: 1500, gain: .7 * v }); nz(2.5, { f0: 700, f1: 50, gain: .55 * v, delay: .08, attack: .05 }); },
  wave: () => { tn(1.1, { f0: 140, f1: 35, gain: .7 }); nz(1.3, { f0: 900, f1: 120, gain: .4, attack: .03 }); },
  crumble: p => nz(.9, { f0: 1400, f1: 180, gain: .45 * vol(p), attack: .01 }),
  wood: p => nz(.5, { type: 'bandpass', f0: 900, f1: 300, q: 3, gain: .4 * vol(p) }),
  hit: () => tn(.12, { type: 'square', f0: 260, f1: 90, gain: .12 }),
  hurt: () => { tn(.35, { f0: 180, f1: 55, gain: .6 }); nz(.2, { f0: 600, f1: 200, gain: .3 }); },
  die: p => nz(.5, { type: 'bandpass', f0: 700, f1: 120, q: 2, gain: .5 * vol(p) }),
  pickup: () => { tn(.25, { f0: 700, f1: 1400, gain: .18 }); tn(.3, { f0: 1050, f1: 2100, gain: .12, delay: .08 }); },
  nomana: () => tn(.25, { type: 'triangle', f0: 220, f1: 140, gain: .25 }),
  banner: () => { tn(.5, { type: 'triangle', f0: 330, gain: .2 }); tn(.7, { type: 'triangle', f0: 495, gain: .2, delay: .15 }); },
  baa: p => tn(.5, { type: 'sawtooth', f0: 420, f1: 360, gain: .05 * vol(p) }),
  bird: () => { for (let i = 0; i < 3; i++) tn(.07, { f0: 2600 + rand(0, 800), f1: 3600, gain: .025, delay: i * .11 }); }
};
export function setSound(on) { SFX.on = on; try { localStorage.setItem('reino-som', on ? '1' : '0'); } catch { /* ignora */ } if (SFX.out) SFX.out.gain.value = on ? .7 * settings.sfx : 0; }
// sons das magias e inimigos novos
Object.assign(sound, {
  quake: () => { tn(1.6, { f0: 70, f1: 25, gain: .9 }); nz(1.8, { f0: 400, f1: 60, gain: .7, attack: .05 }); },
  tornado: () => nz(3, { type: 'bandpass', f0: 300, f1: 900, q: 1.5, gain: .5, attack: .6 }),
  grab: () => tn(.4, { type: 'triangle', f0: 300, f1: 900, gain: .15 }),
  throw: () => nz(.3, { type: 'bandpass', f0: 1500, f1: 400, q: 2, gain: .4 }),
  hiss: () => nz(.3, { type: 'highpass', f0: 5000, f1: 3000, gain: .08, attack: .05 }),
  freeze: p => { tn(.3, { f0: 2400, f1: 1200, gain: .1 * vol(p) }); nz(.4, { type: 'highpass', f0: 6000, f1: 2000, gain: .2 * vol(p) }); },
  block: () => { tn(.15, { type: 'square', f0: 900, f1: 600, gain: .1 }); tn(.3, { f0: 1800, f1: 1700, gain: .08 }); },
  blink: () => { tn(.25, { type: 'sine', f0: 400, f1: 1600, gain: .2 }); nz(.25, { type: 'bandpass', f0: 3000, f1: 800, gain: .2 }); },
  shoot: (kind, p) => kind === 'arrow' ? nz(.12, { type: 'bandpass', f0: 2500, f1: 1200, q: 4, gain: .25 * vol(p) }) : tn(.5, { type: 'sawtooth', f0: 200, f1: 90, gain: .08 * vol(p) }),
  heal: p => tn(.4, { f0: 600, f1: 900, gain: .06 * vol(p) }),
  roar: p => { tn(1.2, { type: 'sawtooth', f0: 90, f1: 50, gain: .35 * vol(p) }); nz(1.2, { f0: 600, f1: 150, gain: .3 * vol(p) }); },
  perk: () => { tn(.3, { type: 'triangle', f0: 523, gain: .18 }); tn(.3, { type: 'triangle', f0: 659, gain: .18, delay: .1 }); tn(.5, { type: 'triangle', f0: 784, gain: .18, delay: .2 }); }
});
let rainGain = null;
export function rainLevel(k) {
  const c = SFX.ctx; if (!c) return;
  if (!rainGain) {
    const src = c.createBufferSource(), f = c.createBiquadFilter(); rainGain = c.createGain();
    src.buffer = SFX.noise; src.loop = true; f.type = 'highpass'; f.frequency.value = 1200; rainGain.gain.value = 0;
    src.connect(f); f.connect(rainGain); rainGain.connect(SFX.out); src.start();
  }
  rainGain.gain.value = k * .16;
}

// todo som chamado com uma posição (Vector3) entre os argumentos vira espacial
for (const k of Object.keys(sound)) {
  const fn = sound[k];
  sound[k] = (...args) => { curPos = args.find(a => a && a.isVector3) || null; try { return fn(...args); } finally { curPos = null; } };
}
