using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace ReinoArcano.Api;

// Ficha de partida assinada (defesa contra placar falso).
// Problema: o cliente pode mentir a duração da partida. Solução: o SERVIDOR anota quando a
// partida começou. A ficha leva "id|início" + uma assinatura HMAC-SHA256 feita com um segredo
// que só o servidor conhece. Se alguém mudar o início, a assinatura deixa de bater.
// Cada ficha vale uma vez só (guardamos os ids já usados).
public class SessionTokens(string secret, TimeProvider clock)
{
    private readonly byte[] _key = Encoding.UTF8.GetBytes(secret);
    private readonly ConcurrentDictionary<string, DateTimeOffset> _used = new();

    public string Issue()
    {
        var payload = $"{Guid.NewGuid():N}|{clock.GetUtcNow().ToUnixTimeSeconds()}";
        return $"{B64(Encoding.UTF8.GetBytes(payload))}.{B64(Sign(payload))}";
    }

    // devolve a duração real (segundos) ou null se a ficha for inválida, velha ou repetida
    public int? Redeem(string? token)
    {
        if (string.IsNullOrWhiteSpace(token)) return null;
        var parts = token.Split('.');
        if (parts.Length != 2) return null;
        string payload;
        try { payload = Encoding.UTF8.GetString(FromB64(parts[0])); } catch (FormatException) { return null; }
        // comparação em tempo constante: não vaza quantos bytes da assinatura estavam certos
        byte[] given;
        try { given = FromB64(parts[1]); } catch (FormatException) { return null; }
        if (!CryptographicOperations.FixedTimeEquals(given, Sign(payload))) return null;
        var fields = payload.Split('|');
        if (fields.Length != 2 || !long.TryParse(fields[1], out var start)) return null;
        var seconds = clock.GetUtcNow().ToUnixTimeSeconds() - start;
        if (seconds < 0 || seconds > 6 * 3600) return null;
        if (!_used.TryAdd(fields[0], clock.GetUtcNow())) return null; // já usada
        foreach (var old in _used.Where(kv => clock.GetUtcNow() - kv.Value > TimeSpan.FromHours(7))) _used.TryRemove(old.Key, out _);
        return (int)seconds;
    }

    private byte[] Sign(string payload) => HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(payload));
    private static string B64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    private static byte[] FromB64(string s) { s = s.Replace('-', '+').Replace('_', '/'); return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '=')); }
}
