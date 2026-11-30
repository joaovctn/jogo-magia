# Jogar com um amigo

1. Os dois abrem https://joaovctn.github.io/jogo-magia/ (mesma versão: use o mesmo `?v=`).
2. Você: menu → **👥 Cooperativo** → **Criar sala**. Aparece um código de 4 letras (ex.: `KQRT`).
3. Mande o código para o amigo.
4. O amigo: menu → **👥 Cooperativo** → digita o código → **Entrar**.
5. Quando os dois virem "Conectado", quem criou a sala escolhe o modo:

| Modo | Como funciona | Inimigos |
|---|---|---|
| 🌿 Livre | vocês se veem; as magias de um acertam os inimigos do outro | cada um tem os seus |
| ⚔️ Batalha em dupla | ondas juntas; o aparelho de quem criou a sala é o servidor dos inimigos | compartilhados |
| 🤺 Duelo | um contra o outro na arena, por rodadas | nenhum |

No duelo acertam o outro jogador: meteoro, raio, raízes (prendem 2 s), onda de choque e explosão arcana.

## Como funciona por dentro
- **WebRTC:** os dois navegadores conversam direto. O servidor público do PeerJS só faz a "apresentação"
  (troca de endereços); depois os dados não passam por servidor nenhum.
- **Batalha em dupla:** o anfitrião roda a IA e manda a posição e a vida de cada inimigo 10x por segundo.
  O convidado mostra "marionetes" e, quando acerta uma, avisa o anfitrião, que aplica o dano
  (`net/coop.js`: `snapshot`, `applySnapshot`, `puppetHit`).
- **Duelo:** quem apanha calcula o próprio dano a partir da magia recebida (menos atraso e menos trapaça).

## Se não conectar
- Confira o código e se a aba de quem criou a sala continua aberta.
- Redes de empresa ou escola podem bloquear WebRTC: um dos dois usa os dados móveis.
- O servidor gratuito do PeerJS às vezes fica lento: tente criar a sala de novo.
