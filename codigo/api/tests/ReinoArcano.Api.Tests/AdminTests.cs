using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using ReinoArcano.Api;
using Xunit;

namespace ReinoArcano.Api.Tests;

public class AdminTests
{
    private readonly AuthService _auth = new("chave-de-teste-com-mais-de-32-caracteres!!");

    [Theory]
    [InlineData("joao", true)]
    [InlineData("JOAO", true)]      // maiúsculas não importam
    [InlineData("admin", false)]    // criar conta "admin" não dá poder nenhum
    [InlineData("joao2", false)]
    public void So_quem_esta_na_configuracao_e_admin(string user, bool expected) =>
        Assert.Equal(expected, AdminRules.IsAdmin(["joao"], user));

    [Fact]
    public void Lista_vazia_ou_nula_ninguem_e_admin()
    {
        Assert.False(AdminRules.IsAdmin([], "joao"));
        Assert.False(AdminRules.IsAdmin(null, "joao"));
    }

    [Fact]
    public async Task Token_de_admin_tem_a_claim_e_o_comum_nao()
    {
        var h = new JsonWebTokenHandler();
        var adm = await h.ValidateTokenAsync(_auth.CreateToken(new Account { Id = 1, Username = "joao" }, isAdmin: true), _auth.ValidationParameters);
        var user = await h.ValidateTokenAsync(_auth.CreateToken(new Account { Id = 2, Username = "maga" }), _auth.ValidationParameters);
        Assert.Equal("admin", adm.Claims["role"]);
        Assert.False(user.Claims.ContainsKey("role"));
    }

    [Fact]
    public async Task Token_editado_para_virar_admin_e_recusado()
    {
        // simula o ataque: pega um token comum e troca o payload por um com role=admin, mantendo a assinatura
        var token = _auth.CreateToken(new Account { Id = 2, Username = "maga" });
        var parts = token.Split('.');
        var fake = Base64UrlEncoder.Encode("{\"sub\":\"2\",\"unique_name\":\"maga\",\"role\":\"admin\",\"iss\":\"reino-arcano\",\"aud\":\"reino-arcano\",\"exp\":4102444800}");
        var forged = $"{parts[0]}.{fake}.{parts[2]}";
        var r = await new JsonWebTokenHandler().ValidateTokenAsync(forged, _auth.ValidationParameters);
        Assert.False(r.IsValid); // a assinatura não bate com o conteúdo novo
    }

    [Theory]
    [InlineData("  Joao ", "joao")]
    [InlineData(null, "")]
    public void Nome_normalizado_para_banir(string? input, string expected) => Assert.Equal(expected, AdminRules.Normalize(input));
}
