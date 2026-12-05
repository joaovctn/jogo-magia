// Celular como varinha: o celular controla a mira (girando o aparelho) e solta as magias.
// @imports-begin
import { loadPeer, makePeer } from './coop.js';
import { toast } from '../meta/achievements.js';
import { S, player } from '../state.js';
import { clamp } from '../core/math.js';
import { SPELL, castRune, cd, notifyCast, now0, ready, slash, spend } from '../magic/spells.js';
import { tryAwaken } from '../magic/power.js';
// @imports-end
// Conexão: a mesma do cooperativo (WebRTC direto, apresentado pelo servidor gratuito do PeerJS).
// O PC cria a "sala" reino-arcano-wand-CÓDIGO e mostra um QR com o endereço ?wand=CÓDIGO.
// O celular abre esse endereço em "modo varinha" — uma tela leve, sem gerar o mundo 3D — e manda:
//   look  → quanto o aparelho girou desde a última mensagem (graus) → gira a câmera do PC
//   key   → aperta/solta uma tecla virtual no PC (as magias de segurar funcionam sozinhas)
//   swipe → um corte da tela do celular, convertido para a tela do PC
//   act   → ações únicas (Tempo, Golem, Despertar)

const W = { peer: null, conn: null, code: '' };
// ---------- PC ----------
export async function openWandHost() {
  let el = document.getElementById('wandov');
  if (!el) { el = document.createElement('div'); el.id = 'wandov'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:8vh 50% auto auto;transform:translateX(50%);z-index:77;width:min(420px,94vw);padding:18px;border-radius:16px;background:rgba(14,10,30,.96);border:1px solid #6d5bd0;color:#fff;font:14px/1.45 system-ui;text-align:center';
  el.hidden = false;
  if (!W.code) W.code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
  const url = `${location.origin}${location.pathname}?wand=${W.code}`;
  el.innerHTML = `<b style="font-size:19px">📱 Celular como varinha</b><div style="opacity:.8;margin:6px 0 10px">Aponte a câmera do celular para o código (ou abra o endereço). Gire o celular para mirar, arraste para cortar e toque nas magias.</div>
    <img alt="QR code" width="220" height="220" style="background:#fff;border-radius:10px;padding:8px" src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url)}">
    <div style="margin:8px 0;font:700 26px monospace;letter-spacing:.2em">${W.code}</div><div style="font-size:12px;opacity:.6;word-break:break-all">${url}</div>
    <div id="wandst" style="margin:10px 0;color:#fde68a">${W.conn?.open ? '✅ Celular conectado' : 'Preparando…'}</div><button id="wandclose" style="width:100%">Fechar</button>`;
  el.querySelector('#wandclose').onclick = () => { el.hidden = true; };
  const st = t => { const s = document.getElementById('wandst'); if (s) s.textContent = t; };
  if (W.peer && !W.peer.destroyed) { if (!W.conn?.open) st('Aguardando o celular…'); return; }
  try { await loadPeer(); } catch (e) { st('Erro: ' + e.message); return; }
  W.peer = await makePeer('reino-arcano-wand-' + W.code, () => st('Aguardando o celular…'), e => st('Erro: ' + (e.type || e.message)));
  W.peer.on('connection', c => {
    W.conn?.close(); W.conn = c;
    c.on('open', () => { st('✅ Celular conectado! Pode fechar esta janela.'); toast('📱 Varinha conectada', 'Gire o celular para mirar'); });
    c.on('data', onWand); c.on('close', () => { st('Celular desconectou.'); toast('📱 Varinha desconectada', ''); releaseKeys(); });
  });
}
const held = new Set();
function key(code, down) {
  if (down) held.add(code); else held.delete(code);
  dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
}
function releaseKeys() { for (const c of [...held]) key(c, false); }
function onWand(m) {
  if (!m || !S.playing || S.paused) { if (m?.t === 'key' && !m.down) key(m.code, false); return; }
  if (m.t === 'look') { // graus → radianos; sensibilidade 1:1 com folga para a tela
    player.yaw += m.dy * Math.PI / 180 * 1.1; player.pitch = clamp(player.pitch + m.dp * Math.PI / 180 * 1.1, -1.4, 1.4);
  } else if (m.t === 'key') key(m.code, m.down);
  else if (m.t === 'swipe') {
    // a área do celular vira os 60% centrais da tela (um deslize de ponta a ponta não corta o mapa inteiro)
    const P = q => ({ x: innerWidth * (.5 + (q[0] - .5) * .6), y: innerHeight * (.5 + (q[1] - .5) * .6) }), a = P(m.a), b = P(m.b);
    if (Math.hypot(b.x - a.x, b.y - a.y) > 50 && ready('slash') && spend('slash')) { notifyCast('slash'); slash(a, b, 12); cd.slash = now0() + SPELL.slash.cd; }
  } else if (m.t === 'act') { if (m.a === 'awaken') tryAwaken(); else castRune(m.a); }
}
// ---------- celular ----------
export async function startWandPhone(code) {
  document.body.innerHTML = '';
  const st = document.createElement('style'); st.textContent = `body{margin:0;background:#0d0a1e;color:#fff;font:16px system-ui;user-select:none;-webkit-user-select:none;touch-action:none;overflow:hidden}
#wpad{height:42vh;margin:10px;border-radius:18px;border:2px dashed #6d5bd0;display:grid;place-items:center;color:#a78bfa;font-weight:700;position:relative}#wgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:0 10px}
#wgrid button{height:19vw;max-height:92px;border:0;border-radius:14px;background:#241a4a;color:#fff;font-size:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}#wgrid small{font-size:11px;opacity:.85}#wgrid button.on{background:#7c3aed}#wtop{display:flex;gap:8px;padding:10px;align-items:center}#wtop button{flex:1;padding:10px;border:0;border-radius:10px;background:#3b2a7a;color:#fff;font-size:15px}#wst{padding:0 12px;font-size:13px;color:#fde68a}`;
  document.head.appendChild(st);
  document.body.innerHTML = `<div id="wtop"><button id="waim">🎯 Mirar com o celular</button><button id="wcen">⊙ Centralizar</button></div><div id="wst">Conectando ao jogo ${code}…</div>
    <div id="wpad">Arraste aqui para CORTAR 🗡️</div><div id="wgrid">
    <button data-k="Digit1" title="Meteoro">☄️<small>Meteoro</small></button><button data-k="Digit5" title="Tempestade">⚡<small>Tempestade</small></button><button data-k="Digit6" title="Nevasca">❄️<small>Nevasca</small></button><button data-k="Digit7" title="Escudo">🛡️<small>Escudo</small></button>
    <button data-k="Digit2" title="Onda">💨<small>Onda</small></button><button data-k="Digit3" title="Terremoto">🌋<small>Terremoto</small></button><button data-k="Digit4" title="Tornado">🌪️<small>Tornado</small></button><button data-k="Digit8" title="Teleporte">✨<small>Teleporte</small></button>
    <button data-k="Digit9" title="Raízes">🌿<small>Raízes</small></button><button data-a="hourglass" title="Tempo">⌛<small>Tempo</small></button><button data-a="golem" title="Golem">🗿<small>Golem</small></button><button data-a="awaken" title="Despertar">🌟<small>Despertar</small></button></div>`;
  const status = t => { document.getElementById('wst').textContent = t; };
  try { await loadPeer(); } catch (e) { status('Erro: ' + e.message); return; }
  const peer = await makePeer(null, p => {
    const c = p.connect('reino-arcano-wand-' + code, { reliable: false }); W.conn = c;
    c.on('open', () => { status('✅ Conectado! Toque em "Mirar com o celular" e aponte para a tela.'); navigator.vibrate?.(60); });
    c.on('close', () => status('Desconectado. Recarregue a página para tentar de novo.'));
  }, e => status('Erro: ' + (e.type || e.message)));
  W.peer = peer;
  const send = m => { if (W.conn?.open) W.conn.send(m); };
  // botões: magias de segurar (tecla) e ações únicas
  for (const b of document.querySelectorAll('#wgrid button')) {
    const down = e => { e.preventDefault(); b.classList.add('on'); navigator.vibrate?.(20); if (b.dataset.k) send({ t: 'key', code: b.dataset.k, down: true }); else send({ t: 'act', a: b.dataset.a }); };
    const up = e => { e.preventDefault(); b.classList.remove('on'); if (b.dataset.k) send({ t: 'key', code: b.dataset.k, down: false }); };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  }
  // área de corte: do toque inicial ao final, em coordenadas 0..1
  const pad = document.getElementById('wpad'); let s0 = null;
  pad.addEventListener('pointerdown', e => { const r = pad.getBoundingClientRect(); s0 = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; });
  pad.addEventListener('pointerup', e => { if (!s0) return; const r = pad.getBoundingClientRect(); send({ t: 'swipe', a: s0, b: [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] }); s0 = null; navigator.vibrate?.(35); });
  // mira: diferença de orientação entre leituras (com a volta dos 360° tratada)
  let last = null, on = false;
  const wrap = d => ((d + 540) % 360) - 180;
  const onOri = e => { if (!on || e.alpha == null) return; if (last) send({ t: 'look', dy: wrap(e.alpha - last.a), dp: (e.beta - last.b) * -1 }); last = { a: e.alpha, b: e.beta }; };
  document.getElementById('waim').onclick = async () => {
    try { if (typeof DeviceOrientationEvent?.requestPermission === 'function' && await DeviceOrientationEvent.requestPermission() !== 'granted') { status('Sem permissão para o sensor de movimento.'); return; } } catch { /* Android não pede */ }
    on = !on; last = null; addEventListener('deviceorientation', onOri);
    document.getElementById('waim').textContent = on ? '🎯 Mira ligada' : '🎯 Mirar com o celular';
  };
  document.getElementById('wcen').onclick = () => { last = null; };
}
export const wandCode = () => new URLSearchParams(location.search).get('wand');
export const wandMsg = m => onWand(m); // para testes
