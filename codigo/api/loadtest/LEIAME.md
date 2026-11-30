# Teste de carga (k6)

Objetivo: descobrir **quantos jogadores ao mesmo tempo** a API aguenta e **onde ela engasga** primeiro.

## Como rodar (local)
1. Instale o k6: https://grafana.com/docs/k6/latest/set-up/install-k6/
2. Suba a API **com o limite de placares desligado**. Sem isso o próprio rate limit (5 placares/min por IP)
   recusa quase tudo, porque todos os usuários virtuais saem do mesmo IP:
   ```bash
   cd api/src/ReinoArcano.Api
   RateLimits__Submit=1000000 dotnet run --urls http://localhost:5000
   ```
   (`RateLimits__Submit` com dois sublinhados = a chave `RateLimits:Submit` da configuração.)
3. Em outro terminal: `k6 run -e API=http://localhost:5000 api/loadtest/scores.js`

## O que olhar no resultado
- `http_req_duration` p(95): 95% das requisições terminaram abaixo desse tempo. É o número que importa (a média esconde os piores casos).
- `http_req_failed`: taxa de erro. Se subir junto com os usuários, achou o limite.
- Os `thresholds` do script viram ✓ ou ✗: dá para usar no CI como "teste que falha se ficar lento".

## Gargalos prováveis (e como contar isso numa entrevista)
1. **SQLite com escrita concorrente**: ele trava o arquivo inteiro a cada escrita. Com muitos POST ao mesmo
   tempo, as escritas fazem fila. Solução: PostgreSQL, ou ligar o modo WAL (`PRAGMA journal_mode=WAL`).
2. **Contagem da posição no ranking** (`COUNT(*) WHERE Points > x`) a cada placar: cresce com a tabela.
   O índice `(Mode, Points)` já ajuda; com milhões de linhas, guardar o top em cache.
3. **Hash de senha (PBKDF2)** no login é lento DE PROPÓSITO. Num teste de carga de login, CPU vai a 100%:
   isso é a defesa contra força bruta funcionando, não um bug.

Roteiro: rode, anote o p(95) e o número de usuários em que piorou, mude UMA coisa, rode de novo, compare.
