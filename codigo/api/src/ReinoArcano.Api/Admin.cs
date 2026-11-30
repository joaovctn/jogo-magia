using System.Security.Claims;
using Microsoft.AspNetCore.SignalR;

namespace ReinoArcano.Api;

// ---------- painel de administração ----------
// Quem é admin NÃO fica no banco nem pode ser escolhido no cadastro: vem da configuração
// ("Admins": ["joao"]). Assim um atacante que crie uma conta chamada "admin" não ganha nada.
// No login, se o nome está na lista, o JWT recebe a claim role=admin; as rotas /api/admin
// exigem essa claim (política "admin"). O servidor confere a ASSINATURA do token, então
// editar o JWT no navegador para colocar role=admin invalida o token (exercício 11).

// placar recusado: guardamos para o admin ver tentativas de fraude e o motivo
public class RejectedScore
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
    public int Claimed { get; set; }
    public long Computed { get; set; }
    public string Reason { get; set; } = "";
    public DateTime CreatedAt { get; set; }
}
// nome banido: novos placares com esse nome são recusados
public class Ban
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Reason { get; set; } = "";
    public DateTime CreatedAt { get; set; }
}
public record BanInput(string? Name, string? Reason);

public static class AdminRules
{
    public const string Role = "admin";
    // comparação sem diferenciar maiúsculas: "Joao" e "joao" são o mesmo nome de usuário
    public static bool IsAdmin(IEnumerable<string>? admins, string username) =>
        admins?.Any(a => string.Equals(a, username, StringComparison.OrdinalIgnoreCase)) == true;
    // nomes do placar: mesma normalização do banimento (sem espaços nas pontas, minúsculas)
    public static string Normalize(string? name) => (name ?? "").Trim().ToLowerInvariant();
    public static bool IsAdminUser(ClaimsPrincipal u) => u.HasClaim("role", Role);
}

// ---------- placar ao vivo (SignalR) ----------
// O hub não recebe nada dos clientes: ele só transmite. Quem manda a mensagem é o próprio
// servidor, quando um placar novo é aceito (POST /api/scores). Clientes só escutam "newScore".
public class ScoresHub : Hub { }
public record LiveScore(string Name, int Score, int Wave, string Mode, int Rank);
