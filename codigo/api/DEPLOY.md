# Publicar a API no Render (dá para fazer pelo celular)

1. Entre em **render.com** e faça login com o GitHub.
2. Clique em **New → Blueprint** e escolha o repositório `jogo-magia`.
3. O Render lê o `render.yaml` da raiz e cria o serviço `reino-arcano-api` (Docker, plano grátis).
   Ele também gera sozinho o `SessionSecret` (fichas de partida) e a `JwtKey` (tokens de login).
4. Espere o build (uns 5 minutos). Teste: `https://SEU-SERVICO.onrender.com/health` deve responder `{"ok":true}`.
5. No jogo, edite `codigo/src/config.js`:
   ```js
   export const API_URL = 'https://SEU-SERVICO.onrender.com';
   ```
   Rode `npm run build`, copie `dist/index.html` para a raiz e faça commit.

## O que saber do plano grátis
- O serviço **dorme** depois de 15 min sem uso; a primeira chamada demora uns 30 s para acordar.
- O disco do plano grátis **não é permanente**: o SQLite zera quando o serviço reinicia.
  Para guardar de verdade: adicione um disco (pago) montado em `/data` ou troque para PostgreSQL
  (`Npgsql.EntityFrameworkCore.PostgreSQL` + `UseNpgsql`), que o Render oferece grátis por 30 dias.

## Ver as métricas
`GET /api/stats` devolve: sessões, onda média em que as pessoas perdem, mortes por onda
e quais runas falham mais. Use isso para decidir o que melhorar no jogo.

## Publicar o painel (Blazor WebAssembly)
1. `src/ReinoArcano.Dashboard/wwwroot/appsettings.json` → `"ApiUrl": "https://SEU-SERVICO.onrender.com"`.
2. `dotnet publish src/ReinoArcano.Dashboard -c Release -o publicado`
3. Em `publicado/wwwroot/index.html`: `<base href="/jogo-magia/painel/" />`.
4. Copie `publicado/wwwroot/*` para `painel/` na raiz do repositório e crie `painel/.nojekyll` (o Pages esconde a pasta `_framework` sem ele).
5. Push → https://joaovctn.github.io/jogo-magia/painel/
