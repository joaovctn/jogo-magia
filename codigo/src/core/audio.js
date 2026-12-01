// Som gerado na hora com Web Audio (sem arquivos de áudio)
// @imports-begin
import * as THREE from 'three';
import { clamp, rand } from './math.js';
import { camera } from './engine.js';
import { settings } from './settings.js';
// @imports-end
// @exported
export const SFX = { ctx: null, out: null, noise: null, rev: null, on: true };
try { SFX.on = localStorage.getItem('reino-som') !== '0'; } catch {}
export function audioInit() {
  if (SFX.ctx) { SFX.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  const ctx = SFX.ctx = new AC(), comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
  SFX.out = ctx.createGain(); SFX.out.gain.value = SFX.on ? .7 * settings.sfx : 0; SFX.out.connect(comp);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  SFX.noise = buf;
  // reverberação: um "eco de catedral" sintetizado. A resposta ao impulso é ruído que decai
  // exponencialmente em ~3 s (cada canal com ruído diferente = sensação de espaço largo).
  // O ConvolverNode "multiplica" cada som por essa resposta: é o que dá peso cinematográfico.
  const ir = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d2 = ir.getChannelData(ch); for (let i = 0; i < d2.length; i++) d2[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d2.length, 3.2); }
  const conv = ctx.createConvolver(); conv.buffer = ir; SFX.rev = ctx.createGain(); SFX.rev.gain.value = .55;
  SFX.rev.connect(conv); conv.connect(SFX.out);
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
export function nz(dur, { type = 'lowpass', f0 = 1000, f1 = f0, q = 1, gain = .5, attack = .005, delay = 0, rev = 0 } = {}) {
  const c = SFX.ctx; if (!c || !SFX.on || gain <= .001) return;
  const t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = SFX.noise; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest(c)); send(c, g, rev); s.start(t, rand(0, 1)); s.stop(t + dur + .05);
}
// manda uma parte do som para a reverberação
function send(c, node, amt) { if (amt > 0 && SFX.rev) { const s = c.createGain(); s.gain.value = amt; node.connect(s); s.connect(SFX.rev); } }
export function tn(dur, { type = 'sine', f0 = 440, f1 = f0, gain = .3, attack = .005, delay = 0, rev = 0 } = {}) {
  const c = SFX.ctx; if (!c || !SFX.on || gain <= .001) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(dest(c)); send(c, g, rev); o.start(t); o.stop(t + dur + .05);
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
// ===== desenho de som das magias =====
// Peças de montar: sino (parciais inarmônicas), estalos espalhados e o "golpe épico".
// O golpe épico é o som dos trailers: estalo agudo + queda grave sub (55→22 Hz) + corpo + estrondo
// filtrado + rabo de ronco longo + brilho no eco. Cada camada ocupa uma faixa de frequência,
// então somadas elas soam enormes sem embolar.
const bell = (fs, dur, gain, rev = .6, delay = 0) => fs.forEach((f, i) => tn(dur * (1 - i * .12), { f0: f, f1: f * .996, gain: gain / (1 + i * .6), attack: .002, delay, rev }));
const crackles = (n, span, { f = 2500, gain = .2, type = 'bandpass', delay = 0 } = {}) => { for (let i = 0; i < n; i++) nz(rand(.04, .14), { type, f0: f * rand(.6, 1.6), f1: f * .5, q: 3, gain: gain * rand(.5, 1), delay: delay + rand(0, span) }); };
const riser = (dur, gain = .3) => nz(dur, { type: 'bandpass', f0: 250, f1: 6500, q: 2.5, gain, attack: dur * .92, rev: .4 });
export function epic(k = 1) {
  nz(.12, { type: 'highpass', f0: 7000, f1: 1800, gain: .45 + .3 * k, rev: .3 });               // estalo
  tn(2.6 + k, { f0: 58, f1: 21, gain: .65 + .4 * k, attack: .008 });                              // queda sub
  tn(.7, { type: 'triangle', f0: 160, f1: 38, gain: .35 * k + .1 });                              // corpo
  nz(2.4 + k * 1.5, { f0: 2600, f1: 45, gain: .45 + .45 * k, attack: .01, rev: .7 });            // estrondo
  nz(4 + k * 2, { f0: 320, f1: 35, gain: .22 + .25 * k, attack: .35, delay: .25, rev: .5 });     // ronco longo
  bell([1318, 1975, 2637], 2.2, .035 * k, 1.4, .05);                                             // brilho no eco
  crackles(Math.round(6 + 10 * k), 1.6 * k, { f: 1600, gain: .18 * k, delay: .2 });              // detritos caindo
}
Object.assign(sound, {
  epic: (p, k = 1) => epic(k * (p ? vol(p) : 1)),
  // corte: lâmina metálica ("shing") + sopro de ar
  slash: () => { bell([3150, 4720, 6080, 7900], .7, .09, .5); nz(.4, { type: 'bandpass', f0: 500, f1: 6000, q: 1.8, gain: .55, attack: .03 }); tn(.35, { type: 'sawtooth', f0: 900, f1: 2400, gain: .03 }); },
  // meteoro: assobio caindo + ar subindo até o impacto (o impacto chama epic)
  meteor: () => { tn(1.45, { f0: 2400, f1: 380, gain: .07, attack: .2 }); riser(1.4, .35); tn(1.4, { type: 'sawtooth', f0: 70, f1: 110, gain: .05, attack: 1.2 }); },
  boom: p => epic(.85 * vol(p)),
  wave: () => { tn(1.1, { f0: 130, f1: 30, gain: .85 }); nz(1.2, { type: 'bandpass', f0: 2400, f1: 250, q: 1.2, gain: .5, attack: .01, rev: .4 }); nz(.08, { type: 'highpass', f0: 5000, gain: .3 }); },
  quake: () => { tn(3, { f0: 48, f1: 22, gain: .95, attack: .05 }); nz(3.2, { f0: 500, f1: 40, gain: .75, attack: .08, rev: .5 }); crackles(14, 2.2, { f: 900, gain: .35, type: 'lowpass' }); nz(.15, { type: 'highpass', f0: 4000, f1: 1500, gain: .4 }); },
  tornado: () => { nz(3.2, { type: 'bandpass', f0: 250, f1: 1100, q: 2, gain: .5, attack: .5, rev: .3 }); nz(3, { type: 'bandpass', f0: 1800, f1: 600, q: 4, gain: .25, attack: .8 }); tn(3, { f0: 60, f1: 85, gain: .3, attack: .7 }); },
  thunder: p => { const v = vol(p); nz(.16, { type: 'highpass', f0: 6500, f1: 1800, gain: .75 * v, rev: .4 }); tn(.9, { f0: 75, f1: 30, gain: .5 * v, delay: .04 }); nz(3, { f0: 900, f1: 45, gain: .55 * v, delay: .1, attack: .06, rev: .8 }); },
  zap: p => { const v = vol(p); nz(.1, { type: 'highpass', f0: 5000, f1: 2500, gain: .35 * v }); tn(.18, { type: 'square', f0: 1400, f1: 300, gain: .06 * v }); },
  grab: () => tn(.4, { type: 'triangle', f0: 300, f1: 900, gain: .15 }),
  throw: () => nz(.3, { type: 'bandpass', f0: 1500, f1: 400, q: 2, gain: .4 }),
  hiss: () => nz(.3, { type: 'highpass', f0: 5000, f1: 3000, gain: .08, attack: .05 }),
  // gelo: cristais tilintando + estalo de congelar
  freeze: p => { const v = vol(p); bell([2093, 2637, 3136, 4186], 1.1, .07 * v, .9); nz(.5, { type: 'highpass', f0: 7000, f1: 2500, gain: .22 * v }); crackles(5, .4, { f: 5000, gain: .12 * v, type: 'highpass' }); },
  icewall: p => { const v = vol(p); tn(.8, { f0: 90, f1: 40, gain: .6 * v }); crackles(16, .7, { f: 3500, gain: .3 * v, type: 'highpass' }); bell([1568, 2349, 3136], 1.6, .08 * v, 1.1, .1); },
  shield: () => { [220, 330, 440, 660].forEach((f, i) => tn(1.1, { type: 'triangle', f0: f, f1: f * 1.01, gain: .05, attack: .08, rev: .8, delay: i * .03 })); },
  roots: p => { const v = vol(p); tn(.7, { type: 'sawtooth', f0: 95, f1: 55, gain: .07 * v, attack: .1 }); crackles(10, .8, { f: 700, gain: .3 * v, type: 'lowpass' }); nz(.9, { f0: 600, f1: 120, gain: .3 * v, attack: .2 }); },
  burn: p => { const v = vol(p); nz(1.4, { type: 'bandpass', f0: 400, f1: 1600, q: .8, gain: .4 * v, attack: .15, rev: .3 }); crackles(10, 1.2, { f: 3000, gain: .15 * v }); },
  whoosh: () => { tn(.9, { type: 'sawtooth', f0: 1500, f1: 600, gain: .07, attack: .05 }); nz(.8, { type: 'bandpass', f0: 800, f1: 3500, q: 1.5, gain: .5, attack: .1, rev: .4 }); bell([1760, 2640], .6, .05, .6, .1); },
  implode: p => { riser(.9, .4); tn(1, { f0: 30, f1: 140, gain: .4, attack: .8 }); setTimeout(() => epic(1.1 * vol(p)), 900); },
  supernova: () => { epic(1.3); bell([523, 784, 1046, 1568, 2093], 3.5, .09, 1.6); },
  clone: () => { bell([880, 1320, 1760], .9, .06, 1); nz(.5, { type: 'bandpass', f0: 3000, f1: 1200, q: 3, gain: .15, rev: .5 }); },
  block: () => { tn(.15, { type: 'square', f0: 900, f1: 600, gain: .1 }); tn(.3, { f0: 1800, f1: 1700, gain: .08 }); },
  // teleporte: ar sugado ao contrário + estalo + brilho
  blink: () => { nz(.3, { type: 'bandpass', f0: 600, f1: 5000, q: 2, gain: .4, attack: .26 }); tn(.12, { f0: 1800, f1: 600, gain: .2, delay: .27 }); bell([2637, 3520], .7, .05, .9, .28); },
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
