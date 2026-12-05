using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;

namespace ReinoArcano.Api;

// ---------- sinalização do cooperativo (WebRTC) ----------
// O jogo dos dois amigos conversa DIRETO (WebRTC). Mas, para começar, cada lado precisa mandar
// ao outro uma "oferta" e "candidatos de rede" — e eles ainda não se conhecem. Este hub é o
// carteiro dessa troca inicial: ele só repassa mensagens entre o dono da sala e quem entrou.
// Depois que a conexão direta abre, o servidor não participa de mais nada (nem vê o jogo).
//
// Segurança: só repassa mensagens entre os DOIS membros da mesma sala (ninguém usa o hub para
// mandar mensagem a uma conexão qualquer), limita o tamanho e uma sala por conexão.
public class CoopRooms
{
    // código da sala → (dono, convidado)
    public readonly ConcurrentDictionary<string, Room> ByCode = new();
    // conexão → código da sala em que ela está
    public readonly ConcurrentDictionary<string, string> ByConn = new();
    public record Room(string Host, string? Guest);

    // limite de mensagens repassadas por conexão (janela de 1 s): protege o servidor grátis de abuso
    private readonly ConcurrentDictionary<string, (long Sec, int N)> rate = new();
    public const int MaxRelayPerSec = 40;
    public bool AllowRelay(string conn, long nowSec)
    {
        var r = rate.AddOrUpdate(conn, _ => (nowSec, 1), (_, o) => o.Sec == nowSec ? (o.Sec, o.N + 1) : (nowSec, 1));
        return r.N <= MaxRelayPerSec;
    }
    public void Forget(string conn) => rate.TryRemove(conn, out _);

    public static bool ValidCode(string? code) => code is { Length: 4 } && code.All(c => c is >= 'A' and <= 'Z');

    public bool TryHost(string conn, string code)
    {
        if (!ValidCode(code) || ByConn.ContainsKey(conn)) return false;
        if (!ByCode.TryAdd(code, new Room(conn, null))) return false; // código já em uso
        ByConn[conn] = code; return true;
    }
    // devolve o id do dono, ou null se a sala não existe / já tem convidado
    public string? TryJoin(string conn, string code)
    {
        if (!ValidCode(code) || ByConn.ContainsKey(conn) || !ByCode.TryGetValue(code, out var r) || r.Guest is not null) return null;
        if (!ByCode.TryUpdate(code, r with { Guest = conn }, r)) return null; // outro entrou no mesmo instante
        ByConn[conn] = code; return r.Host;
    }
    // o outro membro da sala (para onde a mensagem pode ir)
    public string? PeerOf(string conn) =>
        ByConn.TryGetValue(conn, out var code) && ByCode.TryGetValue(code, out var r) ? (r.Host == conn ? r.Guest : r.Host) : null;
    // saiu: se era o dono, a sala fecha; se era convidado, a vaga abre de novo
    public string? Leave(string conn)
    {
        if (!ByConn.TryRemove(conn, out var code) || !ByCode.TryGetValue(code, out var r)) return null;
        if (r.Host == conn) { ByCode.TryRemove(code, out _); if (r.Guest is not null) ByConn.TryRemove(r.Guest, out _); return r.Guest; }
        ByCode.TryUpdate(code, r with { Guest = null }, r); return r.Host;
    }
}

public class CoopHub(CoopRooms rooms) : Hub
{
    public const int MaxSignal = 16_000; // uma oferta WebRTC tem ~2–5 KB; 16 KB sobra

    public bool Host(string code) => rooms.TryHost(Context.ConnectionId, code);

    public async Task<bool> Join(string code)
    {
        var host = rooms.TryJoin(Context.ConnectionId, code);
        if (host is null) return false;
        await Clients.Client(host).SendAsync("guestJoined");
        return true;
    }

    // repassa oferta/resposta/candidato ao outro membro da sala — e só a ele
    public async Task Signal(string payload)
    {
        if (payload is null || payload.Length > MaxSignal) return;
        var peer = rooms.PeerOf(Context.ConnectionId);
        if (peer is not null) await Clients.Client(peer).SendAsync("signal", payload);
    }

    // PLANO B (v24.5): quando a conexão direta não abre (celular no 4G, roteador que bloqueia, sem
    // servidor TURN), o jogo passa a mandar as mensagens POR AQUI. É mais lento que o direto (vai até o
    // servidor e volta), mas funciona em qualquer rede. Mesmas regras: só para o outro membro da sala,
    // tamanho limitado e no máximo 40 mensagens por segundo por jogador.
    public async Task Relay(string payload)
    {
        if (payload is null || payload.Length > MaxSignal) return;
        if (!rooms.AllowRelay(Context.ConnectionId, DateTimeOffset.UtcNow.ToUnixTimeSeconds())) return;
        var peer = rooms.PeerOf(Context.ConnectionId);
        if (peer is not null) await Clients.Client(peer).SendAsync("relay", payload);
    }

    public override async Task OnDisconnectedAsync(Exception? e)
    {
        rooms.Forget(Context.ConnectionId);
        var other = rooms.Leave(Context.ConnectionId);
        if (other is not null) await Clients.Client(other).SendAsync("peerLeft");
        await base.OnDisconnectedAsync(e);
    }
}
