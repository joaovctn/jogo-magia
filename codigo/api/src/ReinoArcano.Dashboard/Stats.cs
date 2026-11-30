namespace ReinoArcano.Dashboard;

// Formato do JSON de GET /api/stats (os nomes batem com o camelCase da API)
public record WaveCount(int Wave, int Count);
public record TypeCount(string Type, int Count);
public record LabelCount(string? Label, int Count);
public record StatsDto(int Sessions, double AverageWaveAtDeath, List<WaveCount> DeathsByWave, List<TypeCount> ByType, List<LabelCount> RuneFails);
public record ScoreDto(string Name, int Score, int Wave, string Mode, int DurationSeconds, DateTime Date);

// GET /api/stats/heatmap — células "x_z" de 20 m onde alguém perdeu, e magias mais usadas
public record CellCount(string Cell, int Count);
public record HeatmapDto(List<CellCount> Cells, List<LabelCount> Spells);
// admin
public record LoginDto(string Token, string Username, bool Admin);
public record RejectedDto(long Id, string Name, int Claimed, long Computed, string Reason, DateTime CreatedAt);
public record BanDto(int Id, string Name, string Reason, DateTime CreatedAt);
