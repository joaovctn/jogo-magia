using ReinoArcano.Api;
using Xunit;

namespace ReinoArcano.Api.Tests;

public class CoopRoomsTests
{
    [Fact]
    public void Dono_cria_convidado_entra_e_cada_um_so_fala_com_o_outro()
    {
        var r = new CoopRooms();
        Assert.True(r.TryHost("h", "ABCD"));
        Assert.Equal("h", r.TryJoin("g", "ABCD"));
        Assert.Equal("g", r.PeerOf("h"));
        Assert.Equal("h", r.PeerOf("g"));
        Assert.Null(r.PeerOf("intruso")); // quem não está na sala não manda mensagem para ninguém
    }

    [Fact]
    public void Codigo_repetido_ou_sala_cheia_e_recusado()
    {
        var r = new CoopRooms();
        Assert.True(r.TryHost("h", "ABCD"));
        Assert.False(r.TryHost("h2", "ABCD"));      // código em uso
        Assert.Equal("h", r.TryJoin("g", "ABCD"));
        Assert.Null(r.TryJoin("g2", "ABCD"));       // já tem convidado
        Assert.Null(r.TryJoin("g3", "ZZZZ"));       // sala não existe
    }

    [Theory]
    [InlineData("abcd")] [InlineData("ABC")] [InlineData("AB1D")] [InlineData(null)]
    public void Codigo_invalido(string? code) => Assert.False(CoopRooms.ValidCode(code));

    [Fact]
    public void Dono_sai_fecha_a_sala_convidado_sai_libera_a_vaga()
    {
        var r = new CoopRooms();
        r.TryHost("h", "ABCD"); r.TryJoin("g", "ABCD");
        Assert.Equal("h", r.Leave("g"));               // convidado saiu: avisa o dono
        Assert.Equal("h", r.TryJoin("g2", "ABCD"));    // vaga liberada
        Assert.Equal("g2", r.Leave("h"));              // dono saiu: avisa o convidado
        Assert.Null(r.TryJoin("g3", "ABCD"));          // sala fechada
        Assert.Null(r.PeerOf("g2"));
    }

    [Fact]
    public void Repasse_limitado_por_segundo()
    {
        var r = new CoopRooms();
        for (int i = 0; i < CoopRooms.MaxRelayPerSec; i++) Assert.True(r.AllowRelay("a", 100));
        Assert.False(r.AllowRelay("a", 100)); // passou do limite neste segundo
        Assert.True(r.AllowRelay("b", 100));  // outro jogador não é afetado
        Assert.True(r.AllowRelay("a", 101));  // segundo novo, contador zera
    }
}
