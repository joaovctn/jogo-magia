// Música procedural: duas camadas tocando juntas no mesmo relógio.
// @imports-begin
import { SFX } from './audio.js';
import { settings } from './settings.js';
// @imports-end
// - calma: coro grave em ré menor e, às vezes, uma trompa distante tocando uma nota longa;
// - batalha: tambores de guerra (taiko), cordas graves em ostinato e golpes de metais.
// A versão antiga (acordes triangulares + notinhas pentatônicas + bumbo de dance) soava infantil.
// Progressão: Rém – Si♭ – Fá – Dó (i – VI – III – VII), o "andar" clássico de trilha épica.
// O jogo só mexe no volume de cada camada (crossfade), então a troca nunca "corta" a música.
// As notas são agendadas um pouco à frente com o relógio do WebAudio: isso evita atraso e tremida.
const BPM = 84, STEP = 60 / BPM / 4; // semicolcheia
const CHORDS = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]]; // MIDI: Dm Bb F C
const MELODY = [62, 65, 69, 67, 60];
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const M = { ctx: null, out: null, calm: null, fight: null, next: 0, step: 0, level: 0, timer: 0 };
// coro: serras desafinadas filtradas nas ressonâncias da vogal "A"
function pad(dest, notes, t, dur, gain) {
  const c = M.ctx, out = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(gain, t + dur * .3); out.gain.linearRampToValueAtTime(gain * .8, t + dur * .8); out.gain.linearRampToValueAtTime(0, t + dur);
  const bps = [[700, 4, 1], [1150, 6, .6]].map(([f, q, g]) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const gg = c.createGain(); gg.gain.value = g * 3; b.connect(gg); gg.connect(lp); return b; });
  for (const n of notes) for (const det of [-10, 10]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det; bps.forEach(b => o.connect(b)); o.start(t); o.stop(t + dur + .05); }
  lp.connect(out); out.connect(dest);
}
// metais: serras desafinadas com filtro que "sopra"
function brass(dest, notes, t, dur, gain, attack = .1, open = 1400) {
  const c = M.ctx, out = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(120, t); f.frequency.exponentialRampToValueAtTime(open, t + attack + .02); f.frequency.exponentialRampToValueAtTime(260, t + dur);
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(gain, t + attack); out.gain.exponentialRampToValueAtTime(.0001, t + dur);
  for (const n of notes) for (const det of [-8, 0, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + .05); }
  f.connect(out); out.connect(dest);
}
// tambor de guerra: o tom cai rápido no começo (o "tum" do couro) + batida de ruído grave
function taiko(dest, t, f, gain) {
  const c = M.ctx, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(f * 2.3, t); o.frequency.exponentialRampToValueAtTime(f, t + .06);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + .9);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + 1);
  noise(dest, t, .12, { gain: gain * .35, f: 700, type: 'lowpass' });
}
function noise(dest, t, dur, { gain = .1, f = 6000, type = 'highpass' } = {}) {
  const c = M.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = SFX.noise; fl.type = type; fl.frequency.value = f;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + .05);
}
function schedule(i, t) {
  const bar = Math.floor(i / 16) % 4, s = i % 16, ch = CHORDS[bar];
  if (M.calm.gain.value > .01) {
    if (s === 0) { pad(M.calm, ch.map(n => n - 12), t, STEP * 16 + .4, .045); brass(M.calm, [ch[0] - 24], t, STEP * 16, .03, 1.5, 500); } // coro + nota grave sustentada
    if (s === 8 && Math.random() < .35) brass(M.calm, [MELODY[Math.random() * MELODY.length | 0]], t, 2.4, .018, .6, 1100); // trompa ao longe
  }
  if (M.fight.gain.value > .01) {
    const hits = { 0: [48, .6], 6: [62, .3], 8: [48, .5], 11: [70, .25], 14: [62, .35] };
    if (hits[s]) taiko(M.fight, t, hits[s][0], hits[s][1]);
    if (s % 2 === 0) brass(M.fight, [ch[0] - 24, ch[0] - 12], t, STEP * 1.7, s % 4 ? .025 : .04, .01, 520); // cordas graves em ostinato
    if (s === 0) brass(M.fight, ch.map(n => n - 12), t, STEP * 7, .03, .04, 1600); // golpe de metais no começo do compasso
    if (s >= 12 && bar === 3) taiko(M.fight, t, 58 + (s - 12) * 4, .3); // virada antes de recomeçar
  }
}
export function startMusic() {
  if (M.ctx || !SFX.ctx) return;
  const c = M.ctx = SFX.ctx;
  M.out = c.createGain(); M.out.connect(c.destination);
  M.calm = c.createGain(); M.fight = c.createGain(); M.calm.gain.value = 1; M.fight.gain.value = 0;
  M.calm.connect(M.out); M.fight.connect(M.out);
  if (SFX.rev) { const sendG = c.createGain(); sendG.gain.value = .45; M.out.connect(sendG); sendG.connect(SFX.rev); } // a música também passa pelo eco de catedral
  M.next = c.currentTime + .1;
  M.timer = setInterval(() => { // agenda 0,3 s à frente
    while (M.next < c.currentTime + .3) { schedule(M.step++, M.next); M.next += STEP; }
  }, 100);
}
// intensidade 0 (explorando) a 1 (batalha forte): decide o volume de cada camada
// "respiro" depois de um golpe enorme: a música abaixa quase até o silêncio e volta devagar
const duck = { k: 0, t: 0 };
export function duckMusic(k, sec) { duck.k = Math.max(duck.k, k); duck.t = Math.max(duck.t, sec); }
export function updateMusic(dt, intensity) {
  if (duck.t > 0) duck.t -= dt; else duck.k = Math.max(0, duck.k - dt * .9);
  if (!M.ctx) return;
  M.level += (intensity - M.level) * Math.min(1, dt * .8);
  const vol = SFX.on ? settings.music * .9 : 0;
  M.out.gain.value = vol * (1 - duck.k);
  M.calm.gain.value = 1 - M.level * .85;
  M.fight.gain.value = M.level;
}

// prévia offline da música (calma ou batalha), usada para gerar o arquivo de demonstração
export function scheduleOffline(ctx, fight, sec, dest) {
  const keep = { ...M }; M.ctx = ctx;
  const g = ctx.createGain(); g.gain.value = .9; g.connect(dest);
  M.calm = ctx.createGain(); M.fight = ctx.createGain(); M.calm.gain.value = fight ? .15 : 1; M.fight.gain.value = fight ? 1 : 0;
  M.calm.connect(g); M.fight.connect(g);
  if (SFX.rev) { const s2 = ctx.createGain(); s2.gain.value = .45; g.connect(s2); s2.connect(SFX.rev); }
  try { for (let i = 0, t = .05; t < sec - 1; i++, t += STEP) schedule(i, t); } finally { Object.assign(M, keep); }
}
