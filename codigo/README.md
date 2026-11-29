# Reino Arcano — código-fonte

O `index.html` na raiz do repositório é o jogo pronto (gerado pelo build).
Esta pasta tem o código organizado em módulos.

## Estrutura
```
src/
  main.js            inicialização e laço do jogo
  state.js           estado compartilhado (pontos, mão, vida, melhorias)
  config.js          perfis de qualidade (Baixo, Médio, Alto)
  player.js          controles, movimento, dano
  aim.js             mira, raio até o chão, mira assistida
  core/              motor gráfico, dia/noite, texturas, materiais, som
  world/             mapa, terreno em blocos, worker de geração, construções, vegetação, água, vida
  fx/                partículas e destruição
  magic/             gestos e as 10 magias
  enemies/           inimigos (IA) e modo batalha (ondas, chefão, melhorias)
  hand/              rastreamento (MediaPipe) e a malha da mão
  ui/                interface, menus, minimapa
tools/
  build.mjs          junta tudo num index.html só (esbuild)
  fiximports.mjs     gera os imports entre módulos automaticamente
```

## Como rodar
```
npm install
npm run build        # gera dist/index.html
npx serve src        # modo desenvolvimento (precisa de servidor http)
```
