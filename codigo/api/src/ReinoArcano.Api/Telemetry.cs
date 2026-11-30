namespace ReinoArcano.Api;

// Métricas anônimas do jogo: em que onda as pessoas perdem, que gesto falha mais etc.
// Nada de nome, e-mail ou IP: só um id aleatório de sessão gerado no navegador.
public class GameEvent
{
    public long Id { get; set; }
    public string Session { get; set; } = "";
    public string Type { get; set; } = "";
    public string? Label { get; set; }
    public double Value { get; set; }
    public DateTime CreatedAt { get; set; }
}
public record EventInput(string? Session, string? Type, string? Label, double Value);

public static class EventValidator
{
    public static readonly HashSet<string> Types = ["session_start", "game_over", "wave_reached", "mission_end", "rune_fail", "gesture_rate", "spell_cast", "level_up", "death_pos", "region"];
    public static bool IsValid(EventInput e) =>
        e.Session is { Length: >= 8 and <= 40 } && e.Session.All(char.IsLetterOrDigit)
        && e.Type is not null && Types.Contains(e.Type)
        && (e.Label is null || (e.Label.Length <= 24 && e.Label.All(c => char.IsLetterOrDigit(c) || c is '_' or '-')))
        && double.IsFinite(e.Value) && Math.Abs(e.Value) < 1e7;
}
