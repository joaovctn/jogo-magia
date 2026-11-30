using Microsoft.AspNetCore.SignalR;
using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using ReinoArcano.Api;

var builder = WebApplication.CreateBuilder(args);

// SQLite: um arquivo só, sem servidor de banco. Suficiente para um placar.
builder.Services.AddDbContext<ScoresDb>(o =>
{
    // Mesmo código, dois bancos: se a conexão for um Postgres (Neon, grátis e permanente), usa Npgsql;
    // senão, SQLite num arquivo local (bom para desenvolver). O Entity Framework esconde a diferença.
    var cs = builder.Configuration.GetConnectionString("Scores") ?? "Data Source=scores.db";
    if (DbConn.IsPostgres(cs)) o.UseNpgsql(DbConn.ToNpgsql(cs)); else o.UseSqlite(cs);
});

// CORS: só o site do jogo (e o localhost de desenvolvimento) podem chamar a API pelo navegador.
var origins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>()
              ?? ["https://joaovctn.github.io", "http://localhost:8080"];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(origins).WithMethods("GET", "POST", "PUT", "DELETE")
    .WithHeaders("Content-Type", "Authorization", "X-Requested-With", "X-SignalR-User-Agent"))); // os 2 últimos: cabeçalhos do cliente SignalR
builder.Services.AddSignalR();
builder.Services.AddSingleton<CoopRooms>(); // salas do cooperativo ficam na memória (somem se o servidor reiniciar)

// Rate limit: cada IP pode enviar 5 placares por minuto. Evita spam no ranking.
// (RateLimits:Submit muda o limite — só para o teste de carga local; veja loadtest/LEIAME.md)
var submitLimit = builder.Configuration.GetValue("RateLimits:Submit", 5);
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter( // contra força bruta na senha
        ctx.Connection.RemoteIpAddress?.ToString() ?? "anon",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
    o.AddPolicy("events", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "anon",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
    o.AddPolicy("submit", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "anon",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = submitLimit, Window = TimeSpan.FromMinutes(1) }));
});

// Segredo das fichas de partida: vem da configuração/variável de ambiente (nunca no código!).
var secret = builder.Configuration["SessionSecret"];
if (string.IsNullOrWhiteSpace(secret) || secret.Length < 32)
{
    if (!builder.Environment.IsDevelopment()) throw new InvalidOperationException("Configure SessionSecret (32+ caracteres).");
    secret = "segredo-so-para-desenvolvimento-local-123456";
}
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(sp => new SessionTokens(secret, sp.GetRequiredService<TimeProvider>()));

// Chave dos JWT de login: também vem da configuração
var jwtKey = builder.Configuration["JwtKey"];
if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32)
{
    if (!builder.Environment.IsDevelopment()) throw new InvalidOperationException("Configure JwtKey (32+ caracteres).");
    jwtKey = "chave-jwt-so-para-desenvolvimento-local-123456";
}
var authService = new AuthService(jwtKey);
builder.Services.AddSingleton(authService);
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o => { o.MapInboundClaims = false; o.TokenValidationParameters = authService.ValidationParameters; });
builder.Services.AddAuthorization(o => o.AddPolicy("admin", p => p.RequireClaim("role", AdminRules.Role)));
var admins = builder.Configuration.GetSection("Admins").Get<string[]>() ?? [];

var app = builder.Build();

using (var scope = app.Services.CreateScope())
    scope.ServiceProvider.GetRequiredService<ScoresDb>().Database.EnsureCreated();

app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { ok = true }));

app.MapGet("/api/scores", async (ScoresDb db, string mode = "battle", int take = 10) =>
{
    take = Math.Clamp(take, 1, 50);
    var list = await db.Scores.AsNoTracking()
        .Where(s => s.Mode == mode)
        .OrderByDescending(s => s.Points).ThenBy(s => s.CreatedAt)
        .Take(take)
        .Select(s => new ScoreOutput(s.Name, s.Points, s.Wave, s.Mode, s.DurationSeconds, s.CreatedAt))
        .ToListAsync();
    return Results.Ok(list);
});

app.MapPost("/api/sessions", (SessionTokens tokens) => Results.Ok(new { token = tokens.Issue() })).RequireRateLimiting("submit");

app.MapPost("/api/scores", async (ScoreInput input, ScoresDb db, SessionTokens tokens, IHubContext<ScoresHub> hub) =>
{
    // a duração que vale é a do servidor (da ficha), não a que o cliente diz
    var serverSeconds = tokens.Redeem(input.Token);
    if (serverSeconds is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["token"] = ["Ficha de partida inválida, vencida ou já usada."] });
    input = input with { DurationSeconds = serverSeconds.Value };
    var errors = ScoreValidator.Validate(input);
    // replay: o servidor refaz a conta dos pontos; se não bater, recusa
    var replay = ReplayValidator.Check(input.Replay, input.Score, input.Wave, serverSeconds.Value);
    if (!replay.Ok) errors = [.. errors, replay.Error!];
    var norm = AdminRules.Normalize(input.Name);
    if (await db.Bans.AnyAsync(b => b.Name == norm)) errors = [.. errors, "Este nome foi banido do placar."];
    if (errors.Count > 0)
    {
        // guarda a tentativa recusada (sem IP: só o que veio no placar) para o painel de admin
        db.Rejected.Add(new RejectedScore { Name = (input.Name ?? "").Trim()[..Math.Min(16, (input.Name ?? "").Trim().Length)], Claimed = input.Score, Computed = replay.Computed, Reason = string.Join(" ", errors)[..Math.Min(300, string.Join(" ", errors).Length)], CreatedAt = DateTime.UtcNow });
        await db.SaveChangesAsync();
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["score"] = [.. errors] });
    }

    var score = new Score
    {
        Name = input.Name!.Trim(), Points = input.Score, Wave = input.Wave,
        Mode = input.Mode!, DurationSeconds = input.DurationSeconds, CreatedAt = DateTime.UtcNow,
    };
    db.Scores.Add(score);
    await db.SaveChangesAsync();

    // posição no ranking: quantos têm mais pontos + 1
    var rank = await db.Scores.CountAsync(s => s.Mode == score.Mode && s.Points > score.Points) + 1;
    // placar ao vivo: avisa todo mundo conectado (só os 20 primeiros, para não virar spam)
    if (rank <= 20) await hub.Clients.All.SendAsync("newScore", new LiveScore(score.Name, score.Points, score.Wave, score.Mode, rank));
    return Results.Created($"/api/scores/{score.Id}", new { rank });
}).RequireRateLimiting("submit");

// ---------- contas e progresso na nuvem ----------
app.MapPost("/api/auth/register", async (AuthInput input, ScoresDb db, AuthService auth) =>
{
    if (AuthService.ValidateInput(input) is { } err) return Results.BadRequest(new { error = err });
    if (await db.Accounts.AnyAsync(a => a.Username == input.Username)) return Results.Conflict(new { error = "Esse nome já está em uso." });
    var a = new Account { Username = input.Username!, PasswordHash = auth.Hash(input.Password!), CreatedAt = DateTime.UtcNow };
    db.Accounts.Add(a); await db.SaveChangesAsync();
    return Results.Ok(new { token = auth.CreateToken(a), username = a.Username });
}).RequireRateLimiting("auth");

app.MapPost("/api/auth/login", async (AuthInput input, ScoresDb db, AuthService auth) =>
{
    var a = await db.Accounts.FirstOrDefaultAsync(x => x.Username == input.Username);
    // mesma mensagem para "não existe" e "senha errada": não entrega quais nomes existem
    if (!auth.Verify(a, input.Password ?? "")) return Results.Json(new { error = "Usuário ou senha inválidos." }, statusCode: 401);
    return Results.Ok(new { token = auth.CreateToken(a!, isAdmin: AdminRules.IsAdmin(admins, a!.Username)), username = a!.Username, admin = AdminRules.IsAdmin(admins, a!.Username) });
}).RequireRateLimiting("auth");

static int UserId(ClaimsPrincipal u) => int.Parse(u.FindFirstValue(JwtRegisteredClaimNames.Sub)!);

app.MapGet("/api/save", async (ClaimsPrincipal user, ScoresDb db) =>
{
    var s = await db.Saves.FindAsync(UserId(user));
    return s is null ? Results.NoContent() : Results.Ok(new { json = s.Json, updatedAt = s.UpdatedAt });
}).RequireAuthorization();

app.MapPut("/api/save", async (SaveInput input, ClaimsPrincipal user, ScoresDb db) =>
{
    if (input.Json is null || input.Json.Length > 65536) return Results.BadRequest(new { error = "Progresso grande demais (máx. 64 KB)." });
    try { using var _ = System.Text.Json.JsonDocument.Parse(input.Json); } catch (System.Text.Json.JsonException) { return Results.BadRequest(new { error = "JSON inválido." }); }
    var id = UserId(user); var s = await db.Saves.FindAsync(id);
    if (s is null) db.Saves.Add(s = new SaveData { AccountId = id });
    s.Json = input.Json; s.UpdatedAt = DateTime.UtcNow;
    await db.SaveChangesAsync();
    return Results.Ok(new { updatedAt = s.UpdatedAt });
}).RequireAuthorization();

app.MapPost("/api/events", async (EventInput[] batch, ScoresDb db) =>
{
    if (batch.Length is 0 or > 50) return Results.BadRequest();
    var ok = batch.Where(EventValidator.IsValid).Select(e => new GameEvent { Session = e.Session!, Type = e.Type!, Label = e.Label, Value = e.Value, CreatedAt = DateTime.UtcNow }).ToList();
    db.Events.AddRange(ok);
    await db.SaveChangesAsync();
    return Results.Ok(new { accepted = ok.Count });
}).RequireRateLimiting("events");

// resumo das métricas: em que onda o pessoal perde e o que mais falha
app.MapGet("/api/stats", async (ScoresDb db) =>
{
    var since = DateTime.UtcNow.AddDays(-30);
    var deaths = await db.Events.Where(e => e.Type == "game_over" && e.CreatedAt > since).Select(e => e.Value).ToListAsync();
    var byType = await db.Events.Where(e => e.CreatedAt > since).GroupBy(e => e.Type).Select(g => new { type = g.Key, count = g.Count() }).ToListAsync();
    var runeFails = await db.Events.Where(e => e.Type == "rune_fail" && e.CreatedAt > since).GroupBy(e => e.Label).Select(g => new { label = g.Key, count = g.Count() }).ToListAsync();
    var sessions = await db.Events.Where(e => e.CreatedAt > since).Select(e => e.Session).Distinct().CountAsync();
    return Results.Ok(new
    {
        sessions,
        averageWaveAtDeath = deaths.Count > 0 ? Math.Round(deaths.Average(), 1) : 0,
        deathsByWave = deaths.GroupBy(w => (int)w).OrderBy(g => g.Key).Select(g => new { wave = g.Key, count = g.Count() }),
        byType,
        runeFails
    });
});

// ---------- admin (exige JWT com role=admin) ----------
var adm = app.MapGroup("/api/admin").RequireAuthorization("admin");
adm.MapGet("/rejected", async (ScoresDb db) =>
    Results.Ok(await db.Rejected.AsNoTracking().OrderByDescending(r => r.Id).Take(100).ToListAsync()));
adm.MapDelete("/scores/{id:int}", async (int id, ScoresDb db) =>
{
    var s = await db.Scores.FindAsync(id); if (s is null) return Results.NotFound();
    db.Scores.Remove(s); await db.SaveChangesAsync(); return Results.NoContent();
});
adm.MapGet("/bans", async (ScoresDb db) => Results.Ok(await db.Bans.AsNoTracking().OrderBy(b => b.Name).ToListAsync()));
adm.MapPost("/bans", async (BanInput input, ScoresDb db) =>
{
    var name = AdminRules.Normalize(input.Name);
    if (name.Length is 0 or > 16) return Results.BadRequest(new { error = "Nome inválido." });
    if (await db.Bans.AnyAsync(b => b.Name == name)) return Results.Conflict(new { error = "Já banido." });
    db.Bans.Add(new Ban { Name = name, Reason = (input.Reason ?? "")[..Math.Min(100, (input.Reason ?? "").Length)], CreatedAt = DateTime.UtcNow });
    // remove do placar o que esse nome já tinha (comparação em minúsculas, igual ao banimento)
    var old = await db.Scores.Where(s => s.Name.ToLower() == name).ToListAsync(); db.Scores.RemoveRange(old);
    await db.SaveChangesAsync(); return Results.Ok(new { removed = old.Count });
});

// ---------- mapa de calor: onde os jogadores caem e que magias mais usam ----------
// O jogo manda death_pos com o rótulo "x_z" (célula de 20 m do mapa). Aqui só contamos.
app.MapGet("/api/stats/heatmap", async (ScoresDb db) =>
{
    var since = DateTime.UtcNow.AddDays(-30);
    var cells = await db.Events.Where(e => e.Type == "death_pos" && e.CreatedAt > since && e.Label != null)
        .GroupBy(e => e.Label).Select(g => new { cell = g.Key, count = g.Count() }).ToListAsync();
    var spells = await db.Events.Where(e => e.Type == "spell_cast" && e.CreatedAt > since && e.Label != null)
        .GroupBy(e => e.Label).Select(g => new { label = g.Key, count = g.Count() }).OrderByDescending(x => x.count).ToListAsync();
    return Results.Ok(new { cells, spells });
});

app.MapHub<ScoresHub>("/hubs/scores");
app.MapHub<CoopHub>("/hubs/coop");

app.Run();

public partial class Program { } // deixa o Program visível para testes de integração
