namespace ReinoArcano.Dashboard;

// Formato do JSON de GET /api/stats (os nomes batem com o camelCase da API)
public record WaveCount(int Wave, int Count);
public record TypeCount(string Type, int Count);
public record LabelCount(string? Label, int Count);
public record StatsDto(int Sessions, double AverageWaveAtDeath, List<WaveCount> DeathsByWave, List<TypeCount> ByType, List<LabelCount> RuneFails);
public record ScoreDto(string Name, int Score, int Wave, string Mode, int DurationSeconds, DateTime Date);
