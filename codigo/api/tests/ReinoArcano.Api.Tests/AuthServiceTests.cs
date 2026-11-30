using Microsoft.IdentityModel.JsonWebTokens;
using ReinoArcano.Api;
using Xunit;

namespace ReinoArcano.Api.Tests;

public class AuthServiceTests
{
    private readonly AuthService _auth = new("chave-de-teste-com-mais-de-32-caracteres!!");

    [Fact]
    public void Senha_certa_passa_e_errada_falha()
    {
        var a = new Account { Id = 1, Username = "joao", PasswordHash = _auth.Hash("senha-forte-123") };
        Assert.True(_auth.Verify(a, "senha-forte-123"));
        Assert.False(_auth.Verify(a, "senha-errada"));
    }

    [Fact]
    public void Usuario_inexistente_falha_sem_erro() => Assert.False(_auth.Verify(null, "qualquer"));

    [Fact]
    public void Hash_nao_e_a_senha_e_muda_a_cada_vez()
    {
        var h1 = _auth.Hash("abc12345"); var h2 = _auth.Hash("abc12345");
        Assert.DoesNotContain("abc12345", h1); Assert.NotEqual(h1, h2); // sal aleatório
    }

    [Fact]
    public async Task Token_valido_e_aceito_e_de_outra_chave_nao()
    {
        var token = _auth.CreateToken(new Account { Id = 7, Username = "maga" });
        var ok = await new JsonWebTokenHandler().ValidateTokenAsync(token, _auth.ValidationParameters);
        Assert.True(ok.IsValid);
        var other = new AuthService("outra-chave-completamente-diferente-123456");
        var bad = await new JsonWebTokenHandler().ValidateTokenAsync(token, other.ValidationParameters);
        Assert.False(bad.IsValid);
    }

    [Fact]
    public async Task Token_vencido_e_recusado()
    {
        var token = _auth.CreateToken(new Account { Id = 7, Username = "maga" }, DateTime.UtcNow.AddDays(-40));
        Assert.False((await new JsonWebTokenHandler().ValidateTokenAsync(token, _auth.ValidationParameters)).IsValid);
    }

    [Theory]
    [InlineData("ab", "senha-longa-1")]      // nome curto
    [InlineData("nome com espaço", "senha-longa-1")]
    [InlineData("joao", "curta")]             // senha curta
    public void Entrada_invalida_e_recusada(string u, string p) => Assert.NotNull(AuthService.ValidateInput(new(u, p)));
}
