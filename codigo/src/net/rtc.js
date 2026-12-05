// Conexão direta (WebRTC) usando a SUA API como sinalização (hub /hubs/coop), sem depender do
// @imports-begin
import { API_URL } from '../config.js';
// @imports-end
// servidor gratuito do PeerJS. Imita o pedaço do PeerJS que o cooperativo usa — on('open'|'data'|'close'),
// send(obj), close() e .open — então o resto do código não precisa saber qual dos dois está por baixo.
//
// A dança do WebRTC, em 4 passos:
//  1) o dono cria um "canal de dados" e uma OFERTA (descrição do que ele suporta) e manda pelo hub
//  2) o convidado responde com uma RESPOSTA
//  3) os dois trocam CANDIDATOS (endereços possíveis: local, público via STUN, repasse via TURN)
//  4) o navegador testa os pares de endereço e abre o canal no primeiro que funcionar
export async function loadSignalR() {
  if (window.signalR) return;
  for (const src of ['https://unpkg.com/@microsoft/signalr@8.0.7/dist/browser/signalr.min.js', 'https://cdn.jsdelivr.net/npm/@microsoft/signalr@8.0.7/dist/browser/signalr.min.js']) {
    try { await new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = err; document.head.appendChild(s); }); if (window.signalR) return; } catch { /* próximo */ }
  }
  throw new Error('não consegui baixar o cliente SignalR');
}

export class RtcConn {
  constructor(hub, iceServers, isHost) {
    this.hub = hub; this.open = false; this.ev = {};
    this.pc = new RTCPeerConnection({ iceServers });
    this.pc.onicecandidate = e => { if (e.candidate) this.signal({ ice: e.candidate }); };
    // v24.5: conexão direta falhou (4G, roteador, sem TURN) → em vez de "Desconectado", usa o servidor
    // do jogo como ponte (hub 'Relay'). Também troca se em 7 s a conexão direta ainda não abriu.
    this.pc.onconnectionstatechange = () => { if (this.pc.connectionState === 'failed') this.useRelay('falhou'); };
    this.relayT = setTimeout(() => { if (!this.open) this.useRelay('demorou'); }, 7000);
    hub.on('relay', p => { if (!this.relay) this.useRelay('o outro lado já usa a ponte'); try { this.fire('data', JSON.parse(p)); } catch { /* mensagem inválida */ } });
    hub.onclose(() => { if (this.relay && this.open) { this.open = false; this.fire('close'); } });
    if (isHost) this.bind(this.pc.createDataChannel('jogo', { ordered: true }));
    else this.pc.ondatachannel = e => this.bind(e.channel);
    // FILA: cada mensagem só é processada depois da anterior terminar. Sem isso, um candidato que
    // chega enquanto a oferta ainda está sendo aplicada é recusado ("sem descrição remota") e se perde.
    this.q = Promise.resolve();
    hub.on('signal', p => { this.q = this.q.then(() => this.onSignal(JSON.parse(p))); });
    hub.on('peerLeft', () => this.fire('close'));
  }
  useRelay(why) {
    if (this.relay || this.closed) return;
    console.warn('cooperativo: usando o servidor como ponte (' + why + ')');
    this.relay = true; this.via = 'servidor';
    try { this.ch?.close(); this.pc.close(); } catch { /* ok */ }
    if (!this.open) { this.open = true; this.fire('open'); }
  }
  bind(ch) {
    this.ch = ch;
    ch.onopen = () => { if (this.relay) return; clearTimeout(this.relayT); this.open = true; this.via = 'direta'; this.fire('open'); };
    ch.onmessage = e => { try { this.fire('data', JSON.parse(e.data)); } catch { /* mensagem inválida: ignora */ } };
    ch.onclose = () => { if (this.open && !this.relay) { this.open = false; this.fire('close'); } };
  }
  on(name, fn) { (this.ev[name] ||= []).push(fn); return this; }
  fire(name, arg) { for (const f of this.ev[name] || []) f(arg); if (name === 'close') this.ev.close = []; }
  signal(o) { this.hub.invoke('Signal', JSON.stringify(o)).catch(() => { /* hub caiu */ }); }
  async offer() { const o = await this.pc.createOffer(); await this.pc.setLocalDescription(o); this.signal({ sdp: this.pc.localDescription }); }
  async onSignal(m) {
    try {
      if (m.sdp) {
        await this.pc.setRemoteDescription(m.sdp);
        if (m.sdp.type === 'offer') { await this.pc.setLocalDescription(await this.pc.createAnswer()); this.signal({ sdp: this.pc.localDescription }); }
      } else if (m.ice) await this.pc.addIceCandidate(m.ice);
    } catch (e) { console.warn('sinal WebRTC ignorado:', e?.message); }
  }
  send(o) {
    if (!this.open) return;
    if (this.relay) this.hub.send('Relay', JSON.stringify(o)).catch(() => { /* hub caiu */ }); // send (e não invoke): não espera resposta do servidor, metade do tráfego
    else this.ch.send(JSON.stringify(o));
  }
  close() { this.closed = true; clearTimeout(this.relayT); try { this.ch?.close(); this.pc.close(); this.hub.stop(); } catch { /* ok */ } this.open = false; }
}

async function connectHub() {
  await loadSignalR();
  const hub = new window.signalR.HubConnectionBuilder().withUrl(API_URL + '/hubs/coop', { withCredentials: false }).build();
  await hub.start(); return hub;
}
// dono: reserva o código e espera alguém entrar; onGuest(conn) quando o convidado chega
export async function rtcHost(code, iceServers, onGuest) {
  const hub = await connectHub();
  if (!await hub.invoke('Host', code)) { hub.stop(); throw new Error('código em uso'); }
  hub.on('guestJoined', () => { const c = new RtcConn(hub, iceServers, true); onGuest(c); c.offer(); });
  return hub;
}
// convidado: entra na sala; devolve a conexão (abre sozinha quando a oferta chegar)
export async function rtcJoin(code, iceServers) {
  const hub = await connectHub();
  const c = new RtcConn(hub, iceServers, false);
  if (!await hub.invoke('Join', code)) { hub.stop(); return null; }
  return c;
}
// acorda a API (no plano grátis do Render ela dorme após 15 min sem uso e leva ~1 min para voltar)
export function wakeApi() { if (API_URL) fetch(API_URL + '/health', { cache: 'no-store' }).catch(() => { /* ok */ }); }
