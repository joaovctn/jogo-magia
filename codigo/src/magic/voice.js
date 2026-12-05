// Comandos de voz com a Web Speech API (no Chrome do Android usa o reconhecimento do Google).
// @imports-begin
import { aimPoint, assist } from '../aim.js';
import { S } from '../state.js';
import { castBlink, castClap, castMeteor, castQuake, castRoots, castRune, castTornado, castWave, cd, center, forced, now0, ready, spend, strike } from './spells.js';
import { banner } from '../ui/hud.js';
import { lang } from '../ui/i18n.js';
import { tryAwaken } from './power.js';
import { castForged } from './forge.js';
import { toggleWolf } from '../world/mount.js';
import { toggleBigMap } from '../ui/bigmap.js';
import { openPotions } from '../world/village2.js';
import { togglePet } from '../meta/pet.js';
// @imports-end
// Fica ouvindo sem parar; cada palavra reconhecida dispara a magia na direção da mira.
// Usamos resultados "parciais" (interim) para a magia sair antes de você terminar de falar.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const voice = { supported: !!SR, on: false, heard: '', heardT: 0 };
const aim = () => assist(aimPoint(S.hand ? S.hand.pts[9] : center()));
const COMMANDS = [
  [/forja um|forja 1|primeira forja/, '⚗️ Forja 1', () => castForged(0)],
  [/forja dois|forja 2|segunda forja/, '⚗️ Forja 2', () => castForged(1)],
  [/forja três|forja 3|terceira forja/, '⚗️ Forja 3', () => castForged(2)],
  [/lobo|montar/, '🐺 Lobo', () => toggleWolf()],
  [/mapa/, '🗺️ Mapa', () => toggleBigMap()],
  [/po[çc][ãa]o|po[çc][õo]es/, '🧪 Poções', () => openPotions()],
  [/raposa|fa[íi]sca|\bpet\b/, '🦊 Faísca', () => togglePet()],
  [/despertar|despertar arcano/, '✨ Despertar', () => tryAwaken()],
  [/golem|gigante de pedra/, '🗿 Golem', () => castRune('golem')],
  [/tempo|ampulheta|time/, '⌛ Parar o tempo', () => castRune('hourglass')],
  [/pilar|pilares|coluna/, '🔺 Pilares de fogo', () => castRune('triangle')],
  [/f[uú]ria|tempestade de raios/, '⚡ Fúria do trovão', () => castRune('zigzag')],
  [/muralha|parede|espinho/, '🧱 Muralha', () => castRune('square')],
  [/horizonte|horizon/, '🌅 Corte do Horizonte', () => { forced.horizon = true; setTimeout(() => { forced.horizon = false; }, 1500); }],
  [/meteoro|fogo|bola de fogo|meteor|fire/, '☄️ Meteoro', () => castMeteor(aim())],
  [/onda|empurra|wave|push/, '💥 Onda', () => castWave()],
  [/terremoto|terra|tremor|quake|earth/, '🌋 Terremoto', () => castQuake()],
  [/tornado|vento|furac|wind/, '🌪️ Tornado', () => castTornado(Math.random() < .5 ? 1 : -1)],
  [/raio|trov[aã]o|rel[aâ]mpago|lightning|thunder/, '⚡ Raio', () => strikeVoice()],
  [/gelo|congela|nevasca|ice|freeze/, '❄️ Gelo', () => { forced.ice = true; setTimeout(() => { forced.ice = false; }, 2000); }],
  [/escudo|prote|shield/, '🛡️ Escudo', () => { forced.shield = true; setTimeout(() => { forced.shield = false; }, 3000); }],
  [/teleport|pula|salto|blink/, '✨ Teleporte', () => castBlink(S.hand ? S.hand.pts[8] : center())],
  [/ra[ií]z|ra[ií]zes|planta|roots?/, '🌿 Raízes', () => castRoots(aim())],
  [/cura|curar|vida|heal/, '⭕ Cura', () => castRune('circle')],
  [/explos[aã]o|arcan|blast/, '👏 Explosão', () => castClap()]
];
function strikeVoice() { if (!ready('voicebolt') || !spend('voicebolt', 15)) return; cd.voicebolt = now0() + 1500; strike(aim()); }
let rec = null, handled = new Map();
export function setVoice(on) {
  if (!SR) return false;
  voice.on = on;
  if (!on) { try { rec?.stop(); } catch { /* já parou */ } return true; }
  if (!rec) {
    rec = new SR(); rec.lang = lang.cur === 'en' ? 'en-US' : 'pt-BR'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript.toLowerCase(), done = handled.get(i) || '';
        if (!S.playing || S.paused) continue;
        for (const [re, label, fn] of COMMANDS) {
          // cada comando só dispara uma vez por frase, mesmo com vários resultados parciais
          if (re.test(text) && !done.includes(label)) { handled.set(i, done + label); fn(); voice.heard = label; voice.heardT = 1.5; break; }
        }
      }
    };
    rec.onend = () => { handled = new Map(); if (voice.on) setTimeout(() => { try { rec.start(); } catch { /* já ligado */ } }, 200); };
    rec.onerror = e => { if (e.error === 'not-allowed') { voice.on = false; banner('Microfone bloqueado: libere nas permissões do site', 3); } };
  }
  try { rec.start(); } catch { /* já ligado */ }
  return true;
}
export const VOICE_HELP = COMMANDS.map(c => c[1]).join(' · ');
