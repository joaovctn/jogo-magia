// Música procedural: duas camadas tocando juntas no mesmo relógio.
// @imports-begin
import { SFX } from './audio.js';
import { settings } from './settings.js';
// @imports-end
// - calma: acordes suaves (Lá menor, Fá, Dó, Sol) e notas soltas da escala pentatônica;
// - batalha: bumbo, caixa, chimbal e baixo.
// O jogo só mexe no volume de cada camada (crossfade), então a troca nunca "corta" a música.
// As notas são agendadas um pouco à frente com o relógio do WebAudio: isso evita atraso e tremida.
const BPM = 120, STEP = 60 / BPM / 4; // semicolcheia
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // MIDI: Am F C G
const PENTA = [69, 72, 74, 76, 79, 81];
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const M = { ctx: null, out: null, calm: null, fight: null, next: 0, step: 0, level: 0, timer: 0 };

function voice(dest, f, t, dur, { type = 'sine', gain = .1, attack = .02, cutoff = 0 } = {}) {
  const c = M.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  if (cutoff) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff; o.connect(fl); fl.connect(g); } else o.connect(g);
  g.connect(dest); o.start(t); o.stop(t + dur + .05);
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
    if (s === 0) for (const n of ch) { voice(M.calm, hz(n), t, STEP * 16, { type: 'triangle', gain: .045, attack: .6, cutoff: 1400 }); voice(M.calm, hz(n - 12), t, STEP * 16, { gain: .03, attack: .8 }); }
    if (s % 2 === 0 && Math.random() < .28) voice(M.calm, hz(PENTA[Math.random() * PENTA.length | 0]), t, 1.4, { type: 'sine', gain: .05, attack: .01 });
  }
  if (M.fight.gain.value > .01) {
    if (s % 4 === 0) voice(M.fight, 110, t, .25, { gain: .5, attack: .002 }), voice(M.fight, 55, t, .3, { gain: .4, attack: .002 }); // bumbo
    if (s === 4 || s === 12) noise(M.fight, t, .18, { gain: .25, f: 1800, type: 'bandpass' }); // caixa
    if (s % 2 === 0) noise(M.fight, t, .05, { gain: .06 + (s % 4 ? 0 : .03) }); // chimbal
    if (s % 2 === 0) voice(M.fight, hz(ch[0] - 24), t, STEP * 1.8, { type: 'sawtooth', gain: .09, attack: .005, cutoff: 500 }); // baixo
    if (s === 14 && bar === 3) for (let k = 0; k < 4; k++) noise(M.fight, t + k * STEP / 2, .08, { gain: .15, f: 2500, type: 'bandpass' });
  }
}
export function startMusic() {
  if (M.ctx || !SFX.ctx) return;
  const c = M.ctx = SFX.ctx;
  M.out = c.createGain(); M.out.connect(c.destination);
  M.calm = c.createGain(); M.fight = c.createGain(); M.calm.gain.value = 1; M.fight.gain.value = 0;
  M.calm.connect(M.out); M.fight.connect(M.out);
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
