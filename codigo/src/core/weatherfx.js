// Clima que muda as magias. O clima já existia (core/weather.js) só como visual; aqui ele vira regra.
// @imports-begin
import { weather } from './weather.js';
import { day } from './daynight.js';
import { S } from '../state.js';
import { banner } from '../ui/hud.js';
import { enemies } from '../enemies/enemies.js';
// @imports-end
// O "tipo" de cada golpe já é marcado pelas magias (hitKind: 'fire', 'bolt', 'arcane', 'earth'), e o
// estado "molhado" (e.wet) já fazia o gelo congelar mais fundo. Então o clima só multiplica:
//   chuva/tempestade → raio mais forte, fogo mais fraco (molhar os inimigos e o raio pular entre
//                      molhados já existia em magic/elements.js)
//   neve (Picos Gelados) → congelamento dura mais, fogo um pouco mais fraco
//   neblina → magias arcanas mais fortes · céu limpo de dia → fogo mais forte

function current() {
  const k = weather.k;
  if (k.storm > .5 || weather.kind === 'storm') return { id: 'storm', txt: '⛈️ Tempestade: raio +80%, fogo −40%, inimigos molhados', bolt: 1.8, fire: .6, wet: true };
  if (k.rain > .5) return { id: 'rain', txt: '🌧️ Chuva: raio +50%, fogo −30%, inimigos molhados (gelo congela mais)', bolt: 1.5, fire: .7, wet: true };
  if (k.snow > .5) return { id: 'snow', txt: '❄️ Neve: congelamento +50%, fogo −15%', fire: .85, freeze: 1.5 };
  if (k.fog > .7) return { id: 'fog', txt: '🌫️ Neblina: magias arcanas +30%', arcane: 1.3 };
  if (weather.kind === 'clear' && day.night < .3) return { id: 'sun', txt: '☀️ Céu limpo: fogo +20%', fire: 1.2 };
  return null;
}
export const wfx = { cur: null, last: '', t: 0 };
export const weatherMul = kind => (kind && wfx.cur?.[kind]) || 1;
export const weatherFreeze = () => wfx.cur?.freeze || 1;
export function updateWeatherFx(dt) {
  if ((wfx.t -= dt) > 0) return; wfx.t = .5; // 2x por segundo basta
  wfx.cur = current();
  const id = wfx.cur?.id || '';
  if (id !== wfx.last) { wfx.last = id; if (wfx.cur && S.playing) banner(wfx.cur.txt, 3); }
}
