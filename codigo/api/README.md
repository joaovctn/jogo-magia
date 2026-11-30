# API do placar — Reino Arcano

Minimal API em ASP.NET Core 8 com EF Core + SQLite.

| Rota | O que faz |
|---|---|
| `GET /api/scores?mode=battle&take=10` | Top N do modo |
| `POST /api/scores` | Envia `{ name, score, wave, mode, durationSeconds }`, devolve `{ rank }` |
| `GET /health` | Verificação de vida |
| `POST /api/sessions` | Ficha de partida assinada (o servidor mede a duração) |
| `POST /api/events` · `GET /api/stats` | Métricas anônimas e resumo |

Proteções: validação (`ScoreValidator`), CORS só para o site do jogo e rate limit de 5 envios por minuto por IP.

Publicar: veja [DEPLOY.md](DEPLOY.md). Estudar segurança: [SEGURANCA.md](SEGURANCA.md).

## Rodar

```bash
cd codigo/api
dotnet run --project src/ReinoArcano.Api        # http://localhost:5xxx
dotnet test                                      # testes do validador
docker build -t reino-api . && docker run -p 8080:8080 -v reino:/data reino-api
```

## Ligar no jogo

Hospede a API (Render, Fly.io, Azure App Service...) e coloque a URL em `codigo/src/config.js`:

```js
export const API_URL = 'https://sua-api.onrender.com';
```

Depois rode `npm run build` e publique. Sem `API_URL`, o jogo usa só o placar local do aparelho.
