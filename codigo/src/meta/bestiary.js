// Diário de criaturas: cada inimigo novo que aparece entra no diário com a fraqueza dele.
// @imports-begin
import { meta, saveMeta } from './talents.js';
import { S } from '../state.js';
import { toast } from './achievements.js';
// @imports-end
// Ensina o jogo sem tutorial: na primeira vez que um tipo aparece, um aviso curto diz como vencê-lo,
// e o diário (menu ou pausa) guarda tudo, com quantos você já derrotou. Quem nunca apareceu fica "???".
// Salvo em meta.seen = { tipo: abatidos }.

export const BEASTS = {
  knight: ['🛡️', 'Cavaleiro', 'Bloqueia de frente com o escudo.', 'Corte por cima, Raízes ou ataque pelas costas.'],
  archer: ['🏹', 'Arqueiro', 'Atira de longe e foge se você chega perto.', 'Teleporte até ele ou Meteoro.'],
  assassin: ['🗡️', 'Assassino', 'Fica invisível e aparece atrás de você.', 'Onda de choque quando ele surgir.'],
  shaman: ['🪶', 'Xamã', 'Cura os aliados.', 'Mate-o primeiro: Corte ou Raio.'],
  skeleton: ['💀', 'Esqueleto', 'Fraco, mas vem em grupo.', 'Onda de choque ou Tornado.'],
  necro: ['🧟', 'Necromante', 'Levanta esqueletos sem parar.', 'Foco nele; Meteoro de longe.'],
  wisp: ['✨', 'Fogo-fátuo', 'Pequeno e rápido, explode perto de você.', 'Tempestade acerta sozinha.'],
  golem: ['🗿', 'Golem', 'Lento e muito resistente.', 'Gelo para parar, depois Meteoro.'],
  warden: ['🔮', 'Guardião', 'Protegido por uma bolha.', 'Só o RAIO estoura a bolha.'],
  slime: ['🟢', 'Gosma', 'Divide-se em gosmas menores.', 'Fogo ou Nevasca em área.'],
  slimelet: ['🟩', 'Gosminha', 'Pedaço da gosma.', 'Qualquer magia em área.'],
  bat: ['🦇', 'Morcegos', 'Bando que voa em volta.', 'Tempestade ou Tornado.'],
  mimic: ['📦', 'Mímico', 'Finge ser um baú.', 'Desconfie de baús no meio da batalha.'],
  specter: ['👻', 'Cavaleiro espectral', 'Intocável até atacar.', 'Espere o golpe dele e revide na hora.'],
  efire: ['🔥', 'Elemental de fogo', 'Imune a fogo.', 'Gelo dá dano dobrado.'],
  eice: ['❄️', 'Elemental de gelo', 'Imune a gelo.', 'Fogo dá dano dobrado.'],
  estorm: ['⚡', 'Elemental da tempestade', 'Imune a raio.', 'Terremoto dá dano dobrado.'],
  portal: ['🌀', 'Portal / torre de cerco', 'Solta inimigos sem parar.', 'Destrua-o antes dos soldados.'],
  mirror: ['🪞', 'Espelho', 'Reflete o Corte dimensional.', 'Use qualquer outra magia.'],
  harpy: ['🦅', 'Harpia', 'Bando que desvia de tudo.', 'Só o RAIO a derruba (✌️ Tempestade).'],
  digger: ['⛏️', 'Escavador', 'Anda debaixo da terra.', 'O TERREMOTO o arranca e deixa tonto.'],
  boss: ['🪨', 'O Colosso', 'Gigante de pedra.', 'Fique longe dos golpes de área; corte e recue.'],
  dragon: ['🐉', 'O Dragão', 'Voa e cospe fogo.', 'Gelo e Raio; desvie do sopro.'],
  lich: ['☠️', 'O Lich', 'Protegido por filactérias.', 'Quebre as filactérias primeiro.'],
  kraken: ['🐙', 'O Kraken', 'Tentáculos saem da água.', 'Corte os tentáculos.'],
  titan: ['🗿', 'O Titã Partido', 'O chefe final.', 'Braços → placas → núcleo; Horizonte no fim.']
};
meta.seen ??= {};
export function seeEnemy(type) {
  const b = BEASTS[type]; if (!b || type in meta.seen) return;
  meta.seen[type] = 0; saveMeta();
  if (S.playing) toast(`📖 Nova criatura: ${b[0]} ${b[1]}`, `Dica: ${b[3]}`);
}
export function killedEnemy(type) { if (type in meta.seen) { meta.seen[type]++; if (meta.seen[type] % 10 === 1) saveMeta(); } }
export function openBestiary() {
  let el = document.getElementById('bestiary');
  if (!el) { el = document.createElement('div'); el.id = 'bestiary'; document.body.appendChild(el); }
  const all = Object.entries(BEASTS), n = all.filter(([t]) => t in meta.seen).length;
  el.style.cssText = 'position:fixed;inset:5vh 50% auto auto;transform:translateX(50%);z-index:75;width:min(560px,94vw);max-height:88vh;overflow:auto;padding:16px 18px;border-radius:16px;background:rgba(14,10,30,.95);border:1px solid #6d5bd0;color:#fff;font:14px/1.4 system-ui';
  el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="font-size:20px">📖 Diário de criaturas</b><span>${n} de ${all.length}</span></div>` +
    all.map(([t, [ic, nm, desc, tip]]) => t in meta.seen
      ? `<div style="display:flex;gap:10px;padding:8px 0;border-top:1px solid #ffffff18"><span style="font-size:26px;width:34px;text-align:center">${ic}</span><div style="flex:1"><b>${nm}</b> <small style="opacity:.6">· ${meta.seen[t]} derrotado${meta.seen[t] === 1 ? '' : 's'}</small><div style="opacity:.85">${desc}</div><div style="color:#fde68a">💡 ${tip}</div></div></div>`
      : `<div style="display:flex;gap:10px;padding:8px 0;border-top:1px solid #ffffff18;opacity:.45"><span style="font-size:26px;width:34px;text-align:center">❔</span><div><b>???</b><div>Ainda não encontrado.</div></div></div>`).join('') +
    '<button id="bestClose" style="width:100%;margin-top:10px">Fechar</button>';
  el.hidden = false; el.querySelector('#bestClose').onclick = () => { el.hidden = true; };
}
