using ReinoArcano.Api;
using Xunit;

namespace ReinoArcano.Api.Tests;

public class ScoreValidatorTests
{
    private static ScoreInput Valid() => new("João", 1200, 4, "battle", 300);

    [Fact]
    public void Aceita_placar_normal() => Assert.Empty(ScoreValidator.Validate(Valid()));

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("<script>")]
    [InlineData("NomeComMaisDeDezesseis")]
    public void Recusa_nome_invalido(string name) =>
        Assert.NotEmpty(ScoreValidator.Validate(Valid() with { Name = name }));

    [Fact]
    public void Recusa_modo_desconhecido() =>
        Assert.NotEmpty(ScoreValidator.Validate(Valid() with { Mode = "free" }));

    [Fact]
    public void Recusa_negativos() =>
        Assert.NotEmpty(ScoreValidator.Validate(Valid() with { Score = -5 }));

    [Fact]
    public void Recusa_pontuacao_rapida_demais() =>
        // 10 s de jogo não dá para fazer 100 mil pontos
        Assert.NotEmpty(ScoreValidator.Validate(Valid() with { Score = 100_000, DurationSeconds = 10, Wave = 1 }));
}
