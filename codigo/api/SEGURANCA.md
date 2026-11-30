# Laboratório de segurança: ataque a sua própria API

Regra de ouro: **só ataque o que é seu**. Rode a API local (`dotnet run --project src/ReinoArcano.Api`)
e use `curl`, o Burp Suite ou o Postman. Para cada exercício: tente atacar, entenda por que funciona
(ou não), e confira a defesa no código e no teste.

## 1. Placar falso (confiança no cliente)
**Ataque:** mande um placar direto, sem jogar:
```bash
curl -X POST localhost:5000/api/scores -H "Content-Type: application/json" \
  -d '{"name":"Hacker","score":999999,"wave":50,"mode":"battle","durationSeconds":99999}'
```
**Por que importa:** tudo o que vem do navegador pode ser forjado. O jogo roda na máquina do jogador.
**Defesa no código:** `Sessions.cs`. O servidor entrega uma *ficha* assinada com HMAC-SHA256 no começo
da partida e mede o tempo ele mesmo. Sem ficha válida → 400. A duração enviada pelo cliente é ignorada.
**Desafio:** a ficha impede tudo? Não. Um atacante pode pedir uma ficha, esperar 1 hora e mandar uma
pontuação plausível para 1 hora. Pense: o que mais daria para validar? (Dica: replays de eventos.)
**Testes:** `SessionTokenTests.cs` (adulterada, repetida, de outro servidor, lixo).

## 2. Adulterar a ficha
**Ataque:** decodifique a primeira parte da ficha (base64url), troque o horário de início por um mais
antigo, codifique de novo e envie.
**Por que falha:** a assinatura é calculada sobre o conteúdo com um segredo que só o servidor tem.
Repare em `CryptographicOperations.FixedTimeEquals`: comparar com `==` vazaria, pelo tempo de resposta,
quantos bytes estavam certos (ataque de *timing*).

## 3. XSS pelo nome no placar
**Ataque:** tente salvar o nome `<img src=x onerror=alert(1)>`.
**Duas camadas de defesa:**
- servidor: `ScoreValidator` só aceita letras, números, espaço e `_ - .`;
- cliente: `esc()` em `ui/hud.js` transforma `<` em `&lt;` antes de pôr no `innerHTML`.
**Exercício:** a versão antiga do jogo colocava `${e.name}` direto no HTML. Procure no histórico do Git
(`git log -p -S "e.name}</b>"`) e explique por que era vulnerável mesmo com o servidor validando.
(Resposta: o placar *local* não passa pelo servidor, e defesa em camadas evita depender de uma só.)

## 4. Spam e o limite de requisições
**Ataque:** mande 10 placares em sequência: a partir do 6º vem `429 Too Many Requests`.
**Desafio de verdade:** atrás de um proxy (Render, Cloudflare), *todo mundo* chega com o IP do proxy.
Se você ligar `UseForwardedHeaders` sem configurar `KnownProxies`, o atacante manda
`X-Forwarded-For: 1.2.3.4` diferente a cada requisição e escapa do limite. Estude a configuração certa.

## 5. CORS não é autenticação
**Teste:** o `curl` acima funciona mesmo com CORS restrito. CORS só impede que *outros sites, num
navegador*, leiam a resposta. Não protege a API de scripts. Por isso as defesas 1 a 4 existem.

## 6. SQL Injection
**Ataque:** `GET /api/scores?mode=battle' OR '1'='1`.
**Por que falha:** o EF Core gera SQL parametrizado (`WHERE Mode = @p0`); o texto vira dado, não código.
**Exercício:** troque a consulta por `FromSqlRaw($"... WHERE Mode = '{mode}'")` numa branch de teste,
veja a injeção funcionar e volte. Assim você entende por que a forma parametrizada é segura.

## 7. Excesso de dados (DoS barato)
**Ataque:** `GET /api/scores?take=1000000`.
**Defesa:** `Math.Clamp(take, 1, 50)`. No `/api/events`, o lote é limitado a 50 eventos.

## 8. Segredos no código
O `SessionSecret` vem da configuração (variável de ambiente no Render). Em produção, a API se recusa
a subir sem ele. **Exercício:** rode com `ASPNETCORE_ENVIRONMENT=Production` sem o segredo e veja o erro.

## 9. Replay: o servidor refaz a conta
**Ataque:** pegue uma ficha válida, espere, e mande um replay com mortes inventadas, fora de ordem ou 40
mortes no mesmo segundo. **Defesa:** `Replay.cs` refaz os pontos com a fórmula do jogo (até o arredondamento
do JavaScript, diferente do `Math.Round` do C#) e barra tempo impossível. **Desafio:** e se o atacante gerar
um replay plausível por script? Pense em amostragem (o servidor pede uma "semente" de ondas) e em limites
estatísticos por jogador.

## 10. Contas, senha e JWT
- **Força bruta:** tente 20 logins seguidos → `429` a partir do 11º (política `auth`).
- **Enumeração de usuários:** compare a resposta e o tempo de "usuário não existe" e "senha errada".
  Mesma mensagem e mesmo custo (o servidor faz um hash falso) → não dá para saber quais nomes existem.
  No cadastro dá (409 "nome em uso"): é o preço de avisar o usuário. Como sites grandes resolvem isso?
- **JWT:** decodifique o token em jwt.io. Troque o `sub` por outro id e mande para `GET /api/save` → 401,
  porque a assinatura não bate. Tente `alg: none` → recusado (`ValidateIssuerSigningKey`).
- **Senha no banco:** abra o `scores.db` com um visualizador SQLite e veja que só existe o hash PBKDF2.

## Relatório
Para o portfólio, escreva um relatório curto: vulnerabilidade, impacto, prova de conceito, correção e
teste que prova a correção. É o formato usado em pentest e em bug bounty.
