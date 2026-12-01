using System.Text.Json;

namespace ReinoArcano.Api;

// Validação por replay: o jogo manda a lista do que aconteceu na partida
// ([segundo, "k", tipo, combo] = inimigo derrotado; [s, "c"] = combo de magias;
//  [s, "d", "b"|"t"|"o"] = construção/árvore/objeto destruído; [s, "w", n] = começou a onda n).
// O servidor refaz a conta dos pontos com a MESMA fórmula do jogo e confere se bate.
// Também barra o impossível: eventos fora de ordem, depois do fim da partida ou rápidos demais.
public static class ReplayValidator
{
    public static readonly Dictionary<string, int> Points = new()
    {
        ["knight"] = 10, ["golem"] = 50, ["wisp"] = 15, ["archer"] = 20, ["necro"] = 40, ["skeleton"] = 5, ["assassin"] = 35, ["shaman"] = 30, ["warden"] = 45, ["slime"] = 15, ["slimelet"] = 5, ["bat"] = 6, ["mimic"] = 50, ["specter"] = 45, ["efire"] = 35, ["eice"] = 35, ["estorm"] = 35, ["portal"] = 30,
        ["boss"] = 500, ["dragon"] = 1000, ["lich"] = 500, ["phylactery"] = 30, ["kraken"] = 700, ["tentacle"] = 40
    };
    public const int MaxEvents = 6000, MaxKillsPerSecond = 25;
    public record Result(bool Ok, long Computed, string? Error);

    // Math.round do JavaScript arredonda .5 para cima; o Math.Round do C# usa "arredondamento do banqueiro".
    private static long JsRound(double x) => (long)Math.Floor(x + .5);

    public static Result Check(JsonElement[][]? replay, int claimed, int claimedWave, int serverSeconds)
    {
        if (replay is null || replay.Length == 0) return new(false, 0, "Sem replay.");
        if (replay.Length > MaxEvents) return new(false, 0, "Replay grande demais.");
        long total = 0; double last = 0; int wave = 0; var kills = new Queue<double>();
        foreach (var ev in replay)
        {
            if (ev.Length < 2 || ev[0].ValueKind != JsonValueKind.Number || ev[1].ValueKind != JsonValueKind.String) return new(false, total, "Evento malformado.");
            var t = ev[0].GetDouble();
            if (t < last - .001) return new(false, total, "Eventos fora de ordem.");
            if (t > serverSeconds + 5) return new(false, total, "Evento depois do fim da partida.");
            last = t;
            switch (ev[1].GetString())
            {
                case "k":
                    if (ev.Length < 4 || ev[2].ValueKind != JsonValueKind.String || !Points.TryGetValue(ev[2].GetString()!, out var p)) return new(false, total, "Inimigo desconhecido.");
                    var combo = ev[3].ValueKind == JsonValueKind.Number ? ev[3].GetInt32() : 0;
                    if (combo < 1 || combo > 500) return new(false, total, "Combo impossível.");
                    // estilo (variar magias): 1 a 3, sempre em passos de 0,25
                    var style = ev.Length > 4 && ev[4].ValueKind == JsonValueKind.Number ? ev[4].GetDouble() : 1;
                    if (style < 1 || style > 3 || Math.Abs(style * 4 - Math.Round(style * 4)) > 1e-6) return new(false, total, "Estilo impossível.");
                    total += JsRound(p * (1 + (combo - 1) * .25) * style);
                    kills.Enqueue(t); while (kills.Count > 0 && kills.Peek() < t - 1) kills.Dequeue();
                    if (kills.Count > MaxKillsPerSecond) return new(false, total, "Inimigos derrotados rápido demais.");
                    break;
                case "c": total += 50; break;
                case "d":
                    total += ev.Length > 2 && ev[2].ValueKind == JsonValueKind.String ? ev[2].GetString() switch { "b" => 25, "t" => 2, _ => 1 } : 1;
                    break;
                case "w":
                    var n = ev.Length > 2 && ev[2].ValueKind == JsonValueKind.Number ? ev[2].GetInt32() : -1;
                    if (n != wave + 1) return new(false, total, "Ondas fora de sequência.");
                    wave = n; break;
                default: return new(false, total, "Tipo de evento desconhecido.");
            }
        }
        if (claimedWave > wave) return new(false, total, "Onda informada maior que a do replay.");
        var tolerance = Math.Max(30, total / 100); // 1% de folga (arredondamentos)
        if (Math.Abs(total - claimed) > tolerance) return new(false, total, $"Pontuação não bate com o replay (replay dá {total}).");
        return new(true, total, null);
    }
}
