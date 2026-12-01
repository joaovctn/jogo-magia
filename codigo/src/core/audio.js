// Som gerado na hora com Web Audio (sem arquivos de áudio)
// @imports-begin
import * as THREE from 'three';
import { clamp, rand } from './math.js';
import { camera } from './engine.js';
import { settings } from './settings.js';
// @imports-end
// @exported
export const SFX = { ctx: null, out: null, noise: null, rev: null, on: true, at: 0 }; // at: atraso extra (usado na prévia offline)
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
  // 5 s de cauda; um filtro passa-baixa que vai fechando faz os agudos morrerem antes (sala de pedra)
  const ir = ctx.createBuffer(2, ctx.sampleRate * 5, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d2 = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < d2.length; i++) { const t = i / d2.length, a = .9 - t * .85; lp += (Math.random() * 2 - 1 - lp) * a; d2[i] = lp * Math.pow(1 - t, 2.6) * (i < ctx.sampleRate * .012 ? i / (ctx.sampleRate * .012) : 1); } }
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
  const t = c.currentTime + delay + SFX.at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = SFX.noise; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest(c)); send(c, g, rev); s.start(t, rand(0, 1)); s.stop(t + dur + .05);
}
// manda uma parte do som para a reverberação
function send(c, node, amt) { if (amt > 0 && SFX.rev) { const s = c.createGain(); s.gain.value = amt; node.connect(s); s.connect(SFX.rev); } }
export function tn(dur, { type = 'sine', f0 = 440, f1 = f0, gain = .3, attack = .005, delay = 0, rev = 0 } = {}) {
  const c = SFX.ctx; if (!c || !SFX.on || gain <= .001) return;
  const t = c.currentTime + delay + SFX.at, o = c.createOscillator(), g = c.createGain();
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
// ===== desenho de som: majestoso =====
// O som "infantil" vinha de três coisas: sinos agudos (senoides puras lá em cima), arpejos de
// onda triangular e quase nada de grave. Som de poder, no cinema, é o contrário:
//   • METAIS GRAVES ("BRAAAM"): 3 ondas dente-de-serra levemente desafinadas entre si (isso
//     "engorda" o som, como vários músicos tocando juntos) passando por um filtro que abre e
//     fecha — é a abertura do filtro que imita o sopro de uma tuba ou trombone.
//   • CORO: dente-de-serra filtrada nas "formantes" da vogal A (700 Hz e 1150 Hz). Formante é a
//     ressonância da boca: é o que faz um som virar "aaah" de voz humana.
//   • TAMBORES DE GUERRA: senoide grave cuja altura cai rápido no começo (o "tum" do couro).
//   • SATURAÇÃO: uma curva tanh que arredonda os picos, como fita analógica: cria harmônicos e
//     faz o grave parecer mais pesado sem ficar mais alto.
//   • ECO DE CATEDRAL de 5 s, mais escuro no fim (agudos morrem antes, como numa sala de pedra).
// Tudo em ré menor (D–F–A): tonalidade sombria e épica, a mesma família de trilhas de fantasia.
const N = { D1: 36.7, A1: 55, D2: 73.4, F2: 87.3, A2: 110, C3: 130.8, D3: 146.8, E3: 164.8, F3: 174.6, Fs3: 185, A3: 220, C4: 261.6, D4: 293.7, Fs4: 370, A4: 440 };
let satNode = null;
function sat(c) {
  if (satNode && satNode.context === c) return satNode;
  satNode = c.createWaveShaper(); const n = 2048, cv = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cv[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); }
  satNode.curve = cv; satNode.oversample = '2x'; satNode.connect(SFX.out); return satNode;
}
// metais: cada nota vira 3 serras desafinadas → filtro que "sopra" → saturação
export function horn(freqs, dur, { gain = .12, attack = .12, open = 1500, rev = .7, delay = 0, sub = true } = {}) {
  const c = SFX.ctx; if (!c || !SFX.on || gain <= .001) return;
  const t = c.currentTime + delay + SFX.at, out = c.createGain(), f = c.createBiquadFilter();
  f.type = 'lowpass'; f.Q.value = .9;
  f.frequency.setValueAtTime(110, t); f.frequency.exponentialRampToValueAtTime(open, t + attack + .02); f.frequency.exponentialRampToValueAtTime(Math.max(180, open * .3), t + dur);
  out.gain.setValueAtTime(.0001, t); out.gain.linearRampToValueAtTime(gain, t + attack); out.gain.setValueAtTime(gain, t + Math.max(attack, dur * .35)); out.gain.exponentialRampToValueAtTime(.0001, t + dur);
  for (const fr of freqs) for (const det of [-9, 0, 9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det + rand(-2, 2); o.connect(f); o.start(t); o.stop(t + dur + .05); }
  if (sub) { const o = c.createOscillator(); o.frequency.value = freqs[0] / 2; const g = c.createGain(); g.gain.value = 1.4; o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05); } // oitava abaixo: peso
  f.connect(out); out.connect(sat(c)); send(c, out, rev);
}
// coro: vogal "aaah" com vibrato lento
export function choir(freqs, dur, { gain = .08, attack = .6, rev = 1.1, delay = 0 } = {}) {
  const c = SFX.ctx; if (!c || !SFX.on || gain <= .001) return;
  const t = c.currentTime + delay + SFX.at, out = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  out.gain.setValueAtTime(.0001, t); out.gain.linearRampToValueAtTime(gain, t + attack); out.gain.setValueAtTime(gain, t + Math.max(attack, dur * .55)); out.gain.exponentialRampToValueAtTime(.0001, t + dur);
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 4.8; lg.gain.value = 7; lfo.connect(lg); lfo.start(t); lfo.stop(t + dur + .05);
  const bps = [[700, 5, 1], [1150, 7, .7], [2600, 8, .25]].map(([fq, q, g]) => { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q; const gg = c.createGain(); gg.gain.value = g * 3; bp.connect(gg); gg.connect(lp); return bp; });
  for (const fr of freqs) for (const det of [-12, 12]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det; lg.connect(o.detune); bps.forEach(bp => o.connect(bp)); o.start(t); o.stop(t + dur + .05); }
  lp.connect(out); out.connect(dest(c)); send(c, out, rev);
}
// tambor de guerra (taiko/tímpano): o tom cai rápido no começo, depois só ressoa
export function drum(f = 55, gain = .8, { decay = 1.2, delay = 0, rev = .5 } = {}) {
  tn(decay, { f0: f * 2.4, f1: f, gain, attack: .003, delay, rev });
  tn(decay * .7, { f0: f * 1.5, f1: f * .9, gain: gain * .35, attack: .003, delay, rev });
  nz(.18, { f0: 900, f1: 120, gain: gain * .45, attack: .002, delay, rev: rev * .5 });
}
const crackles = (n, span, { f = 900, gain = .2, type = 'lowpass', delay = 0 } = {}) => { for (let i = 0; i < n; i++) nz(rand(.05, .18), { type, f0: f * rand(.7, 1.5), f1: f * .4, q: 2, gain: gain * rand(.5, 1), delay: delay + rand(0, span) }); };
// ar sendo sugado ao contrário: cresce até o golpe (o cérebro "espera" o impacto)
const swell = (dur, gain = .35, top = 2200) => nz(dur, { type: 'lowpass', f0: 120, f1: top, q: 1.5, gain, attack: dur * .95, rev: .5 });
// anel metálico de lâmina: ruído em ressonâncias estreitas inarmônicas (como aço vibrando)
const blade = (gain = .3, dur = 1.4) => [1180, 1730, 2490, 3310].forEach((f, i) => nz(dur * (1 - i * .15), { type: 'bandpass', f0: f, f1: f * .985, q: 38, gain: gain / (1 + i * .5), attack: .004, rev: .6 }));
// O GOLPE ÉPICO: estalo grave + queda sub + tambores + acorde de metais + ronco longo + detritos
export function epic(k = 1) {
  nz(.3, { f0: 4200, f1: 260, gain: .55 + .3 * k, attack: .003, rev: .4 });                          // estalo (escuro, sem chiado)
  tn(3 + k * 1.5, { f0: 52, f1: 22, gain: .7 + .4 * k, attack: .006 });                               // queda sub
  drum(55, .7 + .4 * k); drum(41, .5 + .4 * k, { delay: .14, decay: 1.8 });                           // dois tambores
  if (k > .45) horn([N.D2, N.A2, N.D3], 2.2 + k * 2, { gain: .07 + .07 * k, attack: .05, open: 1300 + 900 * k }); // BRAAAM
  nz(4.5 + k * 2.5, { f0: 380, f1: 32, gain: .25 + .3 * k, attack: .4, delay: .15, rev: .7 });       // ronco longo
  crackles(Math.round(6 + 12 * k), 1.8 * k, { gain: .2 * k, delay: .25 });                            // pedras caindo
}
Object.assign(sound, {
  epic: (p, k = 1) => epic(k * (p ? vol(p) : 1)),
  // corte: aço cantando + golpe de ar grave (o golpe grande vem do motor de impacto)
  slash: () => { blade(.32); nz(.55, { type: 'bandpass', f0: 260, f1: 2600, q: 1.1, gain: .6, attack: .04, rev: .4 }); tn(.5, { f0: 90, f1: 40, gain: .45 }); },
  // meteoro: o céu "inspira" — ronco que cresce + metais e coro em crescendo até o impacto
  meteor: () => { swell(1.45, .45, 1600); horn([N.D2, N.A2], 1.5, { gain: .08, attack: 1.35, open: 2400, sub: true }); choir([N.D3, N.A3, N.D4], 1.6, { gain: .06, attack: 1.3 }); tn(1.4, { f0: 30, f1: 60, gain: .5, attack: 1.3 }); },
  boom: p => epic(.9 * vol(p)),
  wave: () => { drum(48, 1); nz(1.3, { f0: 1800, f1: 90, gain: .6, attack: .01, rev: .5 }); horn([N.D2, N.A2], .9, { gain: .09, attack: .02, open: 1600 }); },
  quake: () => { for (let i = 0; i < 7; i++) drum(rand(36, 52), .55, { delay: i * rand(.13, .2), decay: 1.4 }); tn(3.5, { f0: 44, f1: 22, gain: .9, attack: .05 }); nz(3.8, { f0: 450, f1: 35, gain: .7, attack: .1, rev: .6 }); horn([N.D2, N.F2], 3, { gain: .07, attack: .4, open: 900 }); crackles(16, 2.4, { gain: .3 }); },
  tornado: () => { nz(3.4, { type: 'bandpass', f0: 160, f1: 700, q: 1.6, gain: .6, attack: .6, rev: .5 }); nz(3, { type: 'bandpass', f0: 900, f1: 350, q: 3, gain: .22, attack: .9 }); choir([N.A2, N.E3, N.A3], 3, { gain: .06, attack: 1 }); tn(3, { f0: 45, f1: 70, gain: .35, attack: .8 }); },
  thunder: p => { const v = vol(p); nz(.14, { type: 'bandpass', f0: 2600, f1: 900, q: .7, gain: .8 * v, rev: .5 }); tn(1.2, { f0: 70, f1: 28, gain: .6 * v, delay: .03 }); nz(3.6, { f0: 800, f1: 40, gain: .6 * v, delay: .08, attack: .07, rev: 1 }); },
  zap: p => { const v = vol(p); nz(.12, { type: 'bandpass', f0: 1800, f1: 600, q: .9, gain: .35 * v, rev: .2 }); tn(.2, { f0: 120, f1: 50, gain: .2 * v }); },
  grab: () => { tn(.5, { f0: 70, f1: 140, gain: .35 }); choir([N.A3], .6, { gain: .03, attack: .2, rev: .5 }); },
  throw: () => nz(.45, { type: 'bandpass', f0: 300, f1: 1800, q: 1.2, gain: .5, attack: .08, rev: .3 }),
  hiss: () => nz(.3, { type: 'bandpass', f0: 2200, f1: 1200, q: 1, gain: .06, attack: .05 }),
  // gelo: estalo de gelo rachando + coro frio e grave (nada de sininho)
  freeze: p => { const v = vol(p); [2600, 3900].forEach(f => nz(.35, { type: 'bandpass', f0: f, f1: f * .9, q: 18, gain: .12 * v, rev: .6 })); crackles(6, .5, { f: 2200, gain: .12 * v, type: 'bandpass' }); choir([N.D3, N.F3, N.A3], 1.6, { gain: .05 * v, attack: .25 }); tn(.9, { f0: 60, f1: 35, gain: .35 * v }); },
  icewall: p => { const v = vol(p); drum(60, .8 * v); crackles(18, .8, { f: 2400, gain: .3 * v, type: 'bandpass' }); choir([N.D3, N.A3, N.D4], 2.2, { gain: .07 * v, attack: .15 }); },
  shield: () => { choir([N.D3, N.A3, N.D4, N.F3], 1.8, { gain: .07, attack: .25 }); horn([N.D2, N.A2], 1.6, { gain: .04, attack: .3, open: 900 }); },
  roots: p => { const v = vol(p); tn(.9, { type: 'sawtooth', f0: 70, f1: 45, gain: .08 * v, attack: .12 }); drum(46, .6 * v, { delay: .05 }); crackles(12, .9, { f: 600, gain: .35 * v }); nz(1.1, { f0: 500, f1: 90, gain: .35 * v, attack: .2 }); },
  burn: p => { const v = vol(p); nz(1.8, { type: 'bandpass', f0: 250, f1: 1000, q: .7, gain: .5 * v, attack: .2, rev: .5 }); crackles(14, 1.5, { f: 1500, gain: .14 * v, type: 'bandpass' }); tn(1.4, { f0: 55, f1: 40, gain: .3 * v, attack: .2 }); },
  // fênix: rugido de fogo + metais subindo (majestoso, não "fiu")
  whoosh: () => { nz(1.1, { type: 'bandpass', f0: 220, f1: 1500, q: 1.2, gain: .6, attack: .12, rev: .6 }); horn([N.D3, N.A3], 1.4, { gain: .07, attack: .25, open: 2200 }); choir([N.D4, N.A4], 1.2, { gain: .04, attack: .3 }); },
  implode: p => { swell(.95, .5, 1800); tn(1, { f0: 25, f1: 110, gain: .5, attack: .9 }); choir([N.D3, N.F3, N.A3], 1, { gain: .05, attack: .9 }); setTimeout(() => epic(1.15 * vol(p)), 950); },
  supernova: () => { epic(1.4); choir([N.D3, N.A3, N.D4, N.F3, N.A4], 4.5, { gain: .09, attack: .08 }); horn([N.D2, N.A2, N.D3, N.F3], 4.5, { gain: .08, attack: .06, open: 2600 }); },
  clone: () => { choir([N.A3, N.D4], 1.1, { gain: .05, attack: .2 }); nz(.6, { type: 'bandpass', f0: 600, f1: 1800, q: 2, gain: .15, attack: .2, rev: .6 }); },
  block: () => { [880, 1390].forEach(f => nz(.4, { type: 'bandpass', f0: f, f1: f * .97, q: 22, gain: .22, rev: .3 })); tn(.25, { f0: 100, f1: 60, gain: .3 }); },
  // teleporte: ar sugado + baque grave no destino
  blink: () => { swell(.32, .45, 2600); tn(.5, { f0: 80, f1: 35, gain: .55, delay: .3 }); nz(.4, { f0: 1500, f1: 200, gain: .3, delay: .3, rev: .5 }); },
  shoot: (kind, p) => kind === 'arrow' ? nz(.12, { type: 'bandpass', f0: 2200, f1: 1100, q: 4, gain: .22 * vol(p) }) : tn(.5, { type: 'sawtooth', f0: 140, f1: 70, gain: .07 * vol(p) }),
  heal: p => choir([N.D4, N.A4], .7, { gain: .025 * vol(p), attack: .1 }),
  roar: p => { tn(1.4, { type: 'sawtooth', f0: 80, f1: 42, gain: .3 * vol(p) }); nz(1.4, { f0: 500, f1: 120, gain: .35 * vol(p), rev: .5 }); },
  // recompensas: metais em ré MAIOR (D–F#–A) — o mesmo "brasão" dos momentos de vitória
  perk: () => horn([N.D3, N.Fs3, N.A3, N.D4], 1.8, { gain: .07, attack: .15, open: 2400 }),
  banner: () => { horn([N.A2, N.E3], .6, { gain: .06, attack: .06, open: 1600 }); horn([N.D3, N.A3], 1.4, { gain: .07, attack: .08, open: 2000, delay: .4 }); },
  pickup: () => { choir([N.A3, N.D4], .45, { gain: .035, attack: .04, rev: .5 }); tn(.2, { f0: 220, f1: 330, gain: .07 }); },
  nomana: () => tn(.35, { type: 'sawtooth', f0: 110, f1: 70, gain: .08 }),
  hit: () => { tn(.15, { f0: 140, f1: 60, gain: .3 }); nz(.08, { f0: 1500, f1: 400, gain: .18 }); },
  hurt: () => { tn(.45, { f0: 120, f1: 45, gain: .6 }); nz(.25, { f0: 700, f1: 150, gain: .3 }); },
  crumble: p => { nz(1.2, { f0: 1100, f1: 120, gain: .5 * vol(p), attack: .01, rev: .4 }); crackles(6, .8, { gain: .2 * vol(p) }); },
  die: p => nz(.6, { type: 'bandpass', f0: 500, f1: 100, q: 1.5, gain: .5 * vol(p), rev: .3 })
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

// ===== prévia: grava sons num contexto "offline" (mais rápido que tempo real, sem tocar nada) =====
// Serve para conferir os sons sem abrir o jogo (gerei os arquivos de demonstração assim).
export async function renderSound(fn, sec = 6, rate = 44100) {
  const keep = { ...SFX }, off = new OfflineAudioContext(2, rate * sec, rate);
  const comp = off.createDynamicsCompressor(); comp.connect(off.destination);
  SFX.ctx = off; SFX.on = true; SFX.out = off.createGain(); SFX.out.gain.value = .7; SFX.out.connect(comp);
  const nb = off.createBuffer(1, rate * 2, rate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; SFX.noise = nb;
  const ir = off.createBuffer(2, rate * 5, rate);
  for (let ch = 0; ch < 2; ch++) { const d2 = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < d2.length; i++) { const t = i / d2.length, a = .9 - t * .85; lp += (Math.random() * 2 - 1 - lp) * a; d2[i] = lp * Math.pow(1 - t, 2.6) * (i < rate * .012 ? i / (rate * .012) : 1); } }
  const conv = off.createConvolver(); conv.buffer = ir; SFX.rev = off.createGain(); SFX.rev.gain.value = .55; SFX.rev.connect(conv); conv.connect(SFX.out);
  try { fn(off); } finally { Object.assign(SFX, keep); }
  return off.startRendering();
}
