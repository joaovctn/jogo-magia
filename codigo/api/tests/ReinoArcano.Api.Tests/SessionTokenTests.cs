using Microsoft.Extensions.Time.Testing;
using ReinoArcano.Api;
using Xunit;

namespace ReinoArcano.Api.Tests;

// FakeTimeProvider: deixa o teste "avançar o relógio" sem esperar de verdade.
public class SessionTokenTests
{
    private readonly FakeTimeProvider _clock = new(DateTimeOffset.Parse("2026-11-30T12:00:00Z"));
    private SessionTokens New() => new("segredo-de-teste-com-mais-de-32-caracteres", _clock);

    [Fact]
    public void Ficha_valida_devolve_a_duracao_medida_no_servidor()
    {
        var t = New(); var token = t.Issue();
        _clock.Advance(TimeSpan.FromSeconds(300));
        Assert.Equal(300, t.Redeem(token));
    }

    [Fact]
    public void Ficha_so_vale_uma_vez()
    {
        var t = New(); var token = t.Issue();
        Assert.NotNull(t.Redeem(token));
        Assert.Null(t.Redeem(token));
    }

    [Fact]
    public void Ficha_adulterada_e_recusada()
    {
        var t = New(); var token = t.Issue();
        var tampered = (token[0] == 'A' ? 'B' : 'A') + token[1..];
        Assert.Null(t.Redeem(tampered));
    }

    [Fact]
    public void Ficha_de_outro_servidor_e_recusada()
    {
        var other = new SessionTokens("outro-segredo-completamente-diferente-123", _clock);
        Assert.Null(New().Redeem(other.Issue()));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("lixo")]
    [InlineData("a.b.c")]
    public void Lixo_e_recusado(string? token) => Assert.Null(New().Redeem(token));
}
