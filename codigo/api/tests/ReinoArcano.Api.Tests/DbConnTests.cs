using ReinoArcano.Api;
using Xunit;

namespace ReinoArcano.Api.Tests;

public class DbConnTests
{
    [Fact]
    public void Url_do_Neon_vira_formato_do_Npgsql_com_SSL()
    {
        var cs = DbConn.ToNpgsql("postgresql://joao:s%40nha@ep-cool-123.sa-east-1.aws.neon.tech/reino?sslmode=require");
        Assert.Contains("Host=ep-cool-123.sa-east-1.aws.neon.tech", cs);
        Assert.Contains("Username=joao", cs);
        Assert.Contains("Password=s@nha", cs);   // %40 decodificado
        Assert.Contains("Database=reino", cs);
        Assert.Contains("Port=5432", cs);
        Assert.Contains("SSL Mode=Require", cs);
    }

    [Theory]
    [InlineData("postgresql://a:b@h/d", true)]
    [InlineData("Host=h;Database=d", true)]
    [InlineData("Data Source=scores.db", false)]
    public void Detecta_qual_banco(string cs, bool pg) => Assert.Equal(pg, DbConn.IsPostgres(cs));
}
