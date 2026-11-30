namespace ReinoArcano.Api;

// O Neon entrega a conexão no formato de URL:  postgresql://usuario:senha@host/banco?sslmode=require
// O Npgsql (driver do Postgres para .NET) espera "chave=valor":  Host=...;Username=...;Password=...
// Esta classe faz a tradução — e mantém o SSL obrigatório (a senha não pode trafegar aberta).
public static class DbConn
{
    public static bool IsPostgres(string cs) =>
        cs.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) || cs.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase) ||
        cs.Contains("Host=", StringComparison.OrdinalIgnoreCase);

    public static string ToNpgsql(string cs)
    {
        if (!cs.Contains("://")) return cs; // já está no formato chave=valor
        var u = new Uri(cs);
        var userInfo = u.UserInfo.Split(':', 2);
        var user = Uri.UnescapeDataString(userInfo[0]);
        var pass = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : "";
        var db = u.AbsolutePath.Trim('/');
        var port = u.Port > 0 ? u.Port : 5432;
        return $"Host={u.Host};Port={port};Database={db};Username={user};Password={pass};SSL Mode=Require";
    }
}
