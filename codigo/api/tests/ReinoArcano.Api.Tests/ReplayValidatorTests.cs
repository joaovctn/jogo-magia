using System.Text.Json;
using ReinoArcano.Api;
using Xunit;

namespace ReinoArcano.Api.Tests;

public class ReplayValidatorTests
{
    // monta o replay a partir de um JSON, igual ao que o jogo manda
    private static JsonElement[][] R(string json) => JsonSerializer.Deserialize<JsonElement[][]>(json)!;

    [Fact]
    public void Replay_honesto_passa_e_a_conta_bate()
    {
        // onda 1, cavaleiro (10), arqueiro em combo 2 (20 * 1,25 = 25), combo de magias (50), casa destruída (25)
        var r = ReplayValidator.Check(R("""[[0,"w",1],[3.2,"k","knight",1],[4.0,"k","archer",2],[5,"c"],[6,"d","b"]]"""), 110, 1, 60);
        Assert.True(r.Ok, r.Error); Assert.Equal(110, r.Computed);
    }

    [Fact]
    public void Pontuacao_inflada_e_recusada() =>
        Assert.False(ReplayValidator.Check(R("""[[0,"w",1],[3,"k","knight",1]]"""), 5000, 1, 60).Ok);

    [Fact]
    public void Eventos_fora_de_ordem_sao_recusados() =>
        Assert.False(ReplayValidator.Check(R("""[[0,"w",1],[9,"k","knight",1],[2,"k","knight",1]]"""), 20, 1, 60).Ok);

    [Fact]
    public void Evento_depois_do_fim_da_partida_e_recusado() =>
        Assert.False(ReplayValidator.Check(R("""[[0,"w",1],[500,"k","knight",1]]"""), 10, 1, 60).Ok);

    [Fact]
    public void Matar_rapido_demais_e_recusado()
    {
        var kills = string.Join(",", Enumerable.Range(0, 40).Select(i => $"[10.{i:00},\"k\",\"knight\",1]"));
        Assert.False(ReplayValidator.Check(R($"[[0,\"w\",1],{kills}]"), 400, 1, 60).Ok);
    }

    [Fact]
    public void Inimigo_inventado_e_recusado() =>
        Assert.False(ReplayValidator.Check(R("""[[0,"w",1],[3,"k","deus",1]]"""), 10, 1, 60).Ok);

    [Fact]
    public void Arredonda_como_o_javascript()
    {
        // wisp (15) em combo 3: 15 * 1,5 = 22,5 → JavaScript arredonda para 23 (C# "do banqueiro" daria 22)
        var r = ReplayValidator.Check(R("""[[0,"w",1],[1,"k","wisp",3]]"""), 23, 1, 60);
        Assert.True(r.Ok, r.Error); Assert.Equal(23, r.Computed);
    }

    [Fact]
    public void Estilo_multiplica_os_pontos()
    {
        // guardião (45) com estilo ×2 (5 magias diferentes seguidas) = 90
        var r = ReplayValidator.Check(R("""[[0,"w",1],[2,"k","warden",1,2]]"""), 90, 1, 60);
        Assert.True(r.Ok, r.Error); Assert.Equal(90, r.Computed);
    }

    [Theory]
    [InlineData(5)]     // acima do máximo (3)
    [InlineData(1.3)]   // fora dos passos de 0,25
    [InlineData(0.5)]   // abaixo de 1 não existe
    public void Estilo_impossivel_e_recusado(double style) =>
        Assert.False(ReplayValidator.Check(R($"[[0,\"w\",1],[2,\"k\",\"knight\",1,{style.ToString(System.Globalization.CultureInfo.InvariantCulture)}]]"), 10, 1, 60).Ok);
}
