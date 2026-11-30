using ReinoArcano.Api;
using Xunit;

namespace ReinoArcano.Api.Tests;

public class EventValidatorTests
{
    [Fact]
    public void Aceita_evento_normal() => Assert.True(EventValidator.IsValid(new("abc12345xyz", "game_over", "battle", 7)));

    [Theory]
    [InlineData("curto", "game_over")]          // sessão curta demais
    [InlineData("abc12345xyz", "hack")]          // tipo desconhecido
    [InlineData("abc'; DROP TABLE--", "game_over")] // caracteres proibidos
    public void Recusa_eventos_estranhos(string session, string type) => Assert.False(EventValidator.IsValid(new(session, type, null, 1)));

    [Fact]
    public void Recusa_rotulo_com_html() => Assert.False(EventValidator.IsValid(new("abc12345xyz", "rune_fail", "<img>", 1)));
}
