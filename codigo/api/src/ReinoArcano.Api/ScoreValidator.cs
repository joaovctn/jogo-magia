using System.Text.RegularExpressions;

namespace ReinoArcano.Api;

// Regras para recusar placares inválidos ou impossíveis.
// Não impede trapaça de verdade (o jogo roda no navegador do jogador),
// mas barra o óbvio: números negativos, nomes estranhos e pontuação rápida demais.
public static partial class ScoreValidator
{
    public static readonly string[] Modes = ["battle", "survival"];
    public const int MaxPointsPerSecond = 60;   // bem acima do que um jogador bom faz
    public const int MaxBonusPerWave = 400;     // chefes e combos dão pontos extras por onda

    [GeneratedRegex(@"^[\p{L}\p{N} _\-\.]{1,16}$")]
    private static partial Regex NamePattern();

    public static IReadOnlyList<string> Validate(ScoreInput input)
    {
        var errors = new List<string>();
        var name = input.Name?.Trim() ?? "";

        if (!NamePattern().IsMatch(name)) errors.Add("Nome deve ter de 1 a 16 letras, números, espaço, _ - ou .");
        if (input.Mode is null || !Modes.Contains(input.Mode)) errors.Add("Modo inválido.");
        if (input.Score < 0 || input.Wave < 0 || input.DurationSeconds < 0) errors.Add("Valores não podem ser negativos.");
        if (input.Wave > 500) errors.Add("Onda impossível.");
        if (input.DurationSeconds > 6 * 3600) errors.Add("Partida longa demais.");

        var max = (long)input.DurationSeconds * MaxPointsPerSecond + (long)input.Wave * MaxBonusPerWave;
        if (input.Score > max) errors.Add("Pontuação incompatível com o tempo de jogo.");

        return errors;
    }
}
