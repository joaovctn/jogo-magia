using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace ReinoArcano.Api;

// Entidade gravada no banco.
public class Score
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public int Points { get; set; }
    public int Wave { get; set; }
    public string Mode { get; set; } = "battle";
    public int DurationSeconds { get; set; }
    public DateTime CreatedAt { get; set; }
}

// O que o jogo envia (POST) e o que a API devolve (GET).
// Separar DTO da entidade evita que o cliente escolha Id ou data.
public record ScoreInput(string? Name, int Score, int Wave, string? Mode, int DurationSeconds, string? Token = null, JsonElement[][]? Replay = null);
public record ScoreOutput(string Name, int Score, int Wave, string Mode, int DurationSeconds, DateTime Date);

public class ScoresDb(DbContextOptions<ScoresDb> options) : DbContext(options)
{
    public DbSet<Score> Scores => Set<Score>();
    public DbSet<GameEvent> Events => Set<GameEvent>();
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<SaveData> Saves => Set<SaveData>();
    public DbSet<RejectedScore> Rejected => Set<RejectedScore>();
    public DbSet<Ban> Bans => Set<Ban>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Score>().Property(s => s.Name).HasMaxLength(16);
        b.Entity<Score>().Property(s => s.Mode).HasMaxLength(10);
        b.Entity<Score>().HasIndex(s => new { s.Mode, s.Points }); // deixa o "top 10" rápido
        b.Entity<GameEvent>().HasIndex(e => new { e.Type, e.CreatedAt });
        b.Entity<Ban>().HasIndex(x => x.Name).IsUnique();
        b.Entity<Ban>().Property(x => x.Name).HasMaxLength(16);
        b.Entity<RejectedScore>().Property(x => x.Reason).HasMaxLength(300);
        b.Entity<Account>().HasIndex(a => a.Username).IsUnique();
        b.Entity<Account>().Property(a => a.Username).HasMaxLength(16);
        b.Entity<SaveData>().HasKey(s => s.AccountId);
        b.Entity<GameEvent>().Property(e => e.Session).HasMaxLength(40);
        b.Entity<GameEvent>().Property(e => e.Type).HasMaxLength(20);
        b.Entity<GameEvent>().Property(e => e.Label).HasMaxLength(24);
    }
}
