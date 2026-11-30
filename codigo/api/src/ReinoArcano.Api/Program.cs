using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using ReinoArcano.Api;

var builder = WebApplication.CreateBuilder(args);

// SQLite: um arquivo só, sem servidor de banco. Suficiente para um placar.
builder.Services.AddDbContext<ScoresDb>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Scores") ?? "Data Source=scores.db"));

// CORS: só o site do jogo (e o localhost de desenvolvimento) podem chamar a API pelo navegador.
var origins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>()
              ?? ["https://joaovctn.github.io", "http://localhost:8080"];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(origins).WithMethods("GET", "POST").WithHeaders("Content-Type")));

// Rate limit: cada IP pode enviar 5 placares por minuto. Evita spam no ranking.
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("submit", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "anon",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
    scope.ServiceProvider.GetRequiredService<ScoresDb>().Database.EnsureCreated();

app.UseCors();
app.UseRateLimiter();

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

app.MapPost("/api/scores", async (ScoreInput input, ScoresDb db) =>
{
    var errors = ScoreValidator.Validate(input);
    if (errors.Count > 0) return Results.ValidationProblem(new Dictionary<string, string[]> { ["score"] = [.. errors] });

    var score = new Score
    {
        Name = input.Name!.Trim(), Points = input.Score, Wave = input.Wave,
        Mode = input.Mode!, DurationSeconds = input.DurationSeconds, CreatedAt = DateTime.UtcNow,
    };
    db.Scores.Add(score);
    await db.SaveChangesAsync();

    // posição no ranking: quantos têm mais pontos + 1
    var rank = await db.Scores.CountAsync(s => s.Mode == score.Mode && s.Points > score.Points) + 1;
    return Results.Created($"/api/scores/{score.Id}", new { rank });
}).RequireRateLimiting("submit");

app.Run();

public partial class Program { } // deixa o Program visível para testes de integração
