// Livro do Aprendiz: explica TUDO que o jogador pode fazer, liberando aos poucos, por descoberta.
// @imports-begin
import { S, player } from '../state.js';
import { enemies, orbs } from '../enemies/enemies.js';
import { stats2 } from './stats.js';
import { earn, meta, saveMeta } from './talents.js';
import { awaken } from '../magic/power.js';
import { mountUnlocked } from '../world/mount.js';
import { wfx } from '../core/weatherfx.js';
import { blood } from '../world/bloodmoon.js';
import { REGIONS } from '../world/regions.js';
import { freeplayText } from '../world/freeplay.js';
import { campMarks } from '../world/camps.js';
import { RUNES, SPELL } from '../magic/spells.js';
import { tr } from '../ui/i18n.js';
// @imports-end
// Cada entrada: capítulo, ícone, título, texto (como funciona + como usar no PC, toque e controle),
// uma dica para quem ainda não descobriu, e o gatilho que a libera.
//   open: true  → já vem aberta (controles e modos: ninguém precisa "descobrir" como andar)
//   when()      → condição verificada 2x por segundo durante a partida
//   learn(id)   → chamado por quem sabe que aconteceu (ex.: primeira vez que uma magia é lançada)
// Ao liberar: cartão no canto ("Novo no Livro do Aprendiz") e 3 cristais. Um cartão por vez.

const T = (o) => o;
export const BOOK = [
  // ---------- Primeiros passos ----------
  T({ id: 'move', ch: 'Primeiros passos', icon: '🚶', title: 'Andar, olhar e esquivar', open: true,
    text: 'PC: WASD anda, Shift corre, Espaço pula, o mouse olha, Q esquiva rápido. Toque (sem câmera): o lado esquerdo é um joystick — para cima/baixo anda, para os lados vira a câmera; o lado direito lança magias com o dedo (veja "Magias com o dedo"). Controle: analógico esquerdo anda, direito olha, A pula, L3 esquiva. Com a mão: aponte o indicador para andar na direção dele.' }),
  T({ id: 'hand', ch: 'Primeiros passos', icon: '✋', title: 'Magia com a mão', when: () => !!S.hand,
    hint: 'Comece uma partida com a câmera ligada e mostre a mão.',
    text: 'A câmera reconhece gestos da sua mão. Cada gesto é uma magia (veja o Guia de gestos no menu). A linha no canto mostra qual gesto o jogo está vendo. Se um gesto falhar, use o Treino de gestos ou crie um gesto seu em "Meus gestos".' }),
  T({ id: 'hotbar', ch: 'Primeiros passos', icon: '🔢', title: 'Barra de magias e mana', open: true,
    text: 'Na parte de baixo ficam as magias, com o custo de mana. Toque/clique no ícone ou use as teclas 1 a 9 (5, 6 e 7: segure para Tempestade, Nevasca e Escudo). No PC, o Corte é o botão direito do mouse arrastando e a Telecinese é o botão direito parado sobre o alvo. A barra azul é a mana: ela volta sozinha com o tempo e com os orbes azuis. As estrelas ★ ao lado do custo são a maestria da magia.' }),
  T({ id: 'orbs', ch: 'Primeiros passos', icon: '💚', title: 'Orbes de vida e mana', when: () => orbs.length > 0,
    hint: 'Derrote inimigos.', text: 'Inimigos derrotados às vezes soltam orbes: verde cura, azul dá mana. Um feixe de luz marca cada orbe de longe; nos últimos 6 segundos ele pisca e depois some. Chegue perto para puxar.' }),
  T({ id: 'quick', ch: 'Primeiros passos', icon: '⚡', title: 'Barra de ações rápidas', open: true,
    text: 'Na direita da tela: 🌟 Despertar, ⌛ Tempo, 🗿 Golem, 🐺 Lobo, 🗺️ Mapa e ⚗️ magias da Forja. Toque nelas no celular; no PC a letra no canto do botão é a tecla. Alguns só aparecem depois de aprendidos.' }),
  T({ id: 'pause', ch: 'Primeiros passos', icon: '⏸️', title: 'Pausa', open: true, text: 'Esc (ou ⏸️ na tela, Start no controle) pausa. Na pausa: retomar, recalibrar gestos, treino, Diário, Meus gestos, Forja e Varinha.' }),
  // ---------- Magias (liberadas na primeira vez que você lança) ----------
  ...['slash', 'grab', 'meteor', 'wave', 'quake', 'tornado', 'storm', 'ice', 'shield', 'blink', 'roots', 'horizon'].map(id => T({ id: 'spell:' + id, ch: 'Magias', spell: id, hint: 'Lance esta magia pela primeira vez (veja o Guia de gestos).' })),
  ...['circle', 'triangle', 'zigzag', 'square', 'hourglass', 'golem'].map(id => T({ id: 'rune:' + id, ch: 'Magias', rune: id, hint: id === 'hourglass' || id === 'golem' ? 'Aprenda num Santuário Antigo (◆ no minimapa).' : 'Lance pela primeira vez: voz, tecla ou desenhe na tela.' })),
  T({ id: 'twohands', ch: 'Magias', icon: '🙌', title: 'Magias de duas mãos', when: () => !!S.hand2,
    hint: 'Mostre as duas mãos para a câmera.',
    text: '👏 Bater palmas (palmas se aproximando rápido): Explosão arcana. 🫸🫷 Empurrar com as duas: Maremoto. 🤏🤏 Duas pinças, segurar e soltar: Corte do Horizonte. ✊✊ Dois punhos por meio segundo: Parar o tempo. ✋✋ Duas mãos abertas paradas: Despertar. O canto da tela mostra "✋✋" quando a câmera pega as duas.' }),
  T({ id: 'combos', ch: 'Magias', icon: '🔗', title: 'Combos e reações de elementos', when: () => (stats2.combos || 0) + (stats2.reactions || 0) > 0,
    hint: 'Combine magias: fogo na parede de gelo, meteoro no buraco negro, gelo em inimigo molhado...',
    text: 'Elementos reagem: inimigo molhado (chuva, maremoto) congela mais fundo e o raio pula entre molhados; fogo na Parede de gelo vira Névoa cegante; meteoro dentro do Buraco negro vira Supernova (dano ×2). Usar magias DIFERENTES em sequência sobe o multiplicador de ESTILO (mais pontos).' }),
  T({ id: 'variants', ch: 'Magias', icon: '📕', title: 'Grimório e variantes', when: () => (meta.lvl?.points || 0) > 0 || (meta.lvl?.level || 1) >= 3,
    hint: 'Suba de nível jogando.',
    text: 'Subindo de nível você ganha pontos de grimório. No Grimório (menu) cada magia tem variantes — Parede de gelo, Fênix, Totem elétrico, Buraco negro e outras — que usam o MESMO gesto da original. Conquistada, a variante vale em todos os modos; no Livre dá para testar antes.' }),
  // ---------- Poderes ----------
  T({ id: 'perfectdodge', ch: 'Poderes', icon: '⚡', title: 'Esquiva perfeita', when: () => (stats2.perfectDodges || 0) > 0,
    hint: 'Esquive (Q ou botão de esquiva) bem na hora em que um golpe vai te acertar.',
    text: 'Esquive no último instante, nos primeiros 0,3 s do dash, bem quando o golpe chega. O tempo fica lento, você ganha 15 de mana, pode esquivar de novo na hora e a próxima magia (lançada em até 3 s) causa dano dobrado: o contra-ataque.' }),
  T({ id: 'weakpoint', ch: 'Poderes', icon: '🎯', title: 'Pontos fracos', when: () => !!meta.seenWeak,
    hint: 'Enfrente um chefe ou um golem.',
    text: 'Chefes e golens têm uma esfera dourada presa ao corpo. Corte passando por ela, ou mire uma magia nela: dano dobrado. A cada 3 acertos o ponto quebra, o monstro fica atordoado e a esfera muda de lugar. Ela também troca sozinha a cada 9 s.' }),
  T({ id: 'arcanechain', ch: 'Poderes', icon: '✨', title: 'Corrente arcana', when: () => (stats2.arcaneChains || 0) > 0,
    hint: 'Acerte o mesmo inimigo com três elementos diferentes, um logo depois do outro.',
    text: 'Acerte o MESMO inimigo com 3 elementos diferentes em 5 s: fogo (meteoro), raio (tempestade), gelo, terra (terremoto), vento (tornado), força (onda), natureza (raízes), água (maré) ou lâmina (corte num chefe). Com 2 aparece "2/3" em cima dele. No terceiro, tudo explode em energia arcana e acerta quem estiver perto.' }),
  T({ id: 'potions', ch: 'O mundo', icon: '🧪', title: 'Ervas e poções', when: () => (stats2.herbs || 0) > 0,
    hint: 'Ande pelo modo Livre ou pela História e procure plantas brilhantes no chão.',
    text: 'Ervas brilhantes nascem pelo mapa: 🌺 vermelha, 💠 azul e 🍃 verde. Passe por cima para coletar. 3 iguais viram uma poção (até 5 de cada): ❤️ vida (+50), 💧 mana (+60) e 💨 velocidade (+60% por 15 s). Abra com o botão 🧪 no topo, a tecla P ou a voz "poção".' }),
  T({ id: 'requests', ch: 'O mundo', icon: '🪧', title: 'Pedidos dos aldeões', open: true,
    text: 'Todo dia, 2 moradores da vila pedem ajuda. No modo Livre eles andam pela vila com um "!" amarelo em cima da cabeça (aparece também no mapa). Chegue perto para ouvir o pedido. Quando terminar, o "!" vira "?" dourado: volte nele para receber 12 cristais. Os mesmos pedidos ficam no Mural de missões.' }),
  T({ id: 'pet', ch: 'O mundo', icon: '🦊', title: 'Faísca, a raposinha', open: true,
    text: 'A Faísca segue você e busca sozinha as ervas e os orbes que estão longe. Cada coisa que ela traz dá experiência: nos níveis 5, 15, 35 e 70 ela busca mais longe e mais rápido, e do nível 3 em diante solta faíscas nos inimigos perto. Liga e desliga no botão 🦊, na tecla L ou pela voz "raposa".' }),
  T({ id: 'dungeon2', ch: 'O mundo', icon: '🕳️', title: 'Segredos da masmorra', open: true,
    text: 'Placas no chão brilham em vermelho antes de soltar espinhos: espere o ritmo e passe. A sala do tesouro tem 3 pilares de runa: acerte o 🔥 com o Meteoro, o ⚡ com a Tempestade e o 🪨 com o Terremoto para abrir um baú com cristais e ervas. Vencendo o chefe aparece um baú dourado com cristais e um item.' }),
  T({ id: 'weathervis', ch: 'O mundo', icon: '🌧️', title: 'O clima no mundo', open: true,
    text: 'Na chuva o chão das estradas forma poças com respingos, que secam devagar depois. No vento forte e na tempestade, folhas voam. Na neve, os telhados ficam brancos junto com o chão.' }),
  T({ id: 'wizardhouse', ch: 'O mundo', icon: '🏠', title: 'Casa do Mago', open: true,
    text: 'Uma torre roxa perto do Mestre Aldric (🏠 no mapa). Os 5 pedestais na frente acendem quando você derrota cada chefe: Colosso, Dragão, Lich, Kraken e Titã. Chegue na porta, no modo Livre, para ver seus troféus e os números da sua jornada.' }),
  T({ id: 'awaken', ch: 'Poderes', icon: '🌟', title: 'Despertar Arcano', when: () => awaken.meter >= 100,
    hint: 'Cause bastante dano: a barra do Despertar enche (veja a linha no canto).',
    text: 'A barra enche com o dano que você causa. Cheia: X, botão 🌟, voz "despertar", R3 no controle ou as duas mãos abertas paradas. Por 8 s: magias sem custo, recargas 3x mais rápidas, +50% de dano e aura dourada.' }),
  T({ id: 'perfect', ch: 'Poderes', icon: '✨', title: 'Golpe perfeito', when: () => (stats2.perfect || 0) > 0,
    hint: 'Faça um corte bem rápido atravessando quase a tela toda.',
    text: 'Um Corte dimensional que atravessa mais de 60% da tela em menos de 0,3 s vira crítico: "PERFEITO!", sem recarga, e a fenda no chão pega fogo. Durante o Despertar, todo corte deixa fogo.' }),
  T({ id: 'mastery', ch: 'Poderes', icon: '⭐', title: 'Maestria', when: () => Object.values(meta.mastery || {}).some(n => n >= 10),
    hint: 'Use bastante a mesma magia.', text: 'Cada magia sobe de nível com o uso (10, 30, 70, 150 e 300 lançamentos). Cada nível: −4% de mana e −3% de recarga daquela magia. As estrelas ★ aparecem na barra de magias.' }),
  T({ id: 'forge', ch: 'Poderes', icon: '⚗️', title: 'Forja de magias', when: () => (meta.lvl?.level || 1) >= 3 || meta.story >= 2 || meta.forged?.length,
    hint: 'Suba ao nível 3 ou avance na História.',
    text: 'Na Forja (menu ou pausa) você cria magias: elemento (fogo, gelo, raio, terra, arcano) + forma (orbe, onda, chuva, anel, lança) + efeito (explodir, atordoar, puxar, drenar). Até 3, nas teclas Z, H, J, nos botões ⚗️, por voz ("forja um") ou com um gesto seu.' }),
  T({ id: 'mounts', ch: 'Poderes', icon: '🐺', title: 'Montarias', when: () => S.playing && S.mode === 'free' && performance.now() - (S.t0 || 0) > 40000 || mountUnlocked(),
    hint: 'Jogue um pouco no modo Livre.',
    text: '🐺 Lobo espectral: K, botão 🐺 ou voz "lobo" — corre 2,6x mais rápido no chão. 🐉 Dragão: depois de derrotar um dragão, F (ou 🐉) — olhar para cima sobe, para baixo desce, Shift acelera. Você continua lançando magias montado.' }),
  // ---------- O mundo ----------
  T({ id: 'map', ch: 'O mundo', icon: '🗺️', title: 'Mapa e minimapa', open: true,
    text: 'O minimapa mostra o que está perto. Toque nele (ou M, botão 🗺️, Select no controle, voz "mapa") para abrir o mapa grande: regiões, chefes 👑, Santuários ◆, acampamentos 🏰 (azul = seu), bandos ⚔ e o objetivo ★.' }),
  T({ id: 'destroy', ch: 'O mundo', icon: '🏚️', title: 'Destruição', when: () => (stats2.destroyed || 0) > 0,
    hint: 'Corte uma casa, torre ou árvore.',
    text: 'Quase tudo é cortável: casas, torres, árvores, morros. Pedaços grandes caindo derrubam o que está do lado (dominó). O fogo se espalha pela grama e incendeia árvores. A Nevasca congela a água: dá para andar no gelo por 30 s. A Telecinese (pinça parada) levanta objetos e inimigos para arremessar.' }),
  T({ id: 'weather', ch: 'O mundo', icon: '🌦️', title: 'Clima e dia/noite', when: () => !!wfx.cur,
    hint: 'Espere o clima mudar.',
    text: 'O clima muda as magias: chuva (raio +50%, fogo −30%), tempestade (raio +80%), neve (congelamento +50%), neblina (arcano +30%), céu limpo de dia (fogo +20%). O ícone do clima fica na linha do canto. À noite os inimigos ficam mais fortes.' }),
  T({ id: 'blood', ch: 'O mundo', icon: '🩸', title: 'Lua de Sangue', when: () => blood.on,
    hint: 'Acontece em algumas noites (fora da História).', text: 'Céu vermelho: inimigos +40% de vida e +30% de dano, mas pontos e cristais em dobro até o amanhecer. Sobreviver libera a cor de corte "Lua de sangue".' }),
  T({ id: 'regions', ch: 'O mundo', icon: '🏔️', title: 'Regiões, guardiões e fragmentos', when: () => REGIONS.some(r => Math.hypot(player.x - r.x, player.z - r.z) < r.r),
    hint: 'Explore os cantos do mapa: Picos Gelados, Pântano Sombrio, Floresta Antiga.',
    text: 'Cada região tem clima e inimigos próprios e um guardião (👑 no mapa). Vencer um guardião dá um Fragmento do selo: cada fragmento tira 10% da vida do Titã e uma placa da armadura dele.' }),
  T({ id: 'shrines', ch: 'O mundo', icon: '◆', title: 'Santuários', when: () => S.playing && S.mode === 'free' && performance.now() - (S.t0 || 0) > 90000 || (meta.secrets?.length > 0),
    hint: 'Jogue um pouco no modo Livre.',
    text: 'Santuários comuns (gemas coloridas) dão bênçãos temporárias. Os três Santuários Antigos (feixe dourado, ◆ no minimapa) ensinam magias para sempre: Golem (perto dos Picos Gelados), Parar o tempo (perto do Pântano) e Corte do Horizonte (perto da Floresta).' }),
  T({ id: 'free', ch: 'O mundo', icon: '📜', title: 'Contratos, bandos e eventos', when: () => !!freeplayText(),
    hint: 'Jogue o modo Livre.',
    text: 'No Livre sempre há um contrato na linha do canto (derrotar, destruir, combos...) que dá cristais. Bandos ⚔ aparecem perto de você. Eventos de mundo acontecem a cada minuto: invasão na vila, chuva de estrelas (pegue os fragmentos), eclipse (pontos em dobro), espírito dourado (pegue em 40 s), caravana atacada e fenda aberta.' }),
  T({ id: 'camps', ch: 'O mundo', icon: '🏰', title: 'Acampamentos inimigos', when: () => campMarks().some(c => Math.hypot(player.x - c.x, player.z - c.z) < 150),
    hint: 'Procure os 🏰 no mapa grande.', text: 'Seis fortes no Livre. Chegue perto, derrote a guarnição e o líder de elite: o forte vira território seu (bandeira azul) e dá cristais.' }),
  // ---------- Inimigos ----------
  T({ id: 'elites', ch: 'Inimigos', icon: '★', title: 'Inimigos de elite', when: () => enemies.some(e => e.alive && e.elite),
    hint: 'Aparecem às vezes, maiores e com nome dourado.', text: 'Elites têm um afixo: Rápida (corre muito), Vampira (cura ao bater), Explosiva (explode ao morrer — afaste-se) ou Blindada (leva menos dano). Dão mais pontos e orbes.' }),
  T({ id: 'weak', ch: 'Inimigos', icon: '📖', title: 'Fraquezas e o Diário', when: () => Object.keys(meta.seen || {}).length >= 3,
    hint: 'Encontre tipos diferentes de inimigo.',
    text: 'Cada criatura tem um jeito de vencer: guardião só cai com raio, espelho reflete o corte, harpia só cai com raio, escavador sai com terremoto, elementais são imunes ao próprio elemento. Tudo fica no Diário de criaturas (menu ou pausa).' }),
  T({ id: 'nemesis', ch: 'Inimigos', icon: '😈', title: 'Nêmesis', when: () => !!meta.nemesis,
    hint: 'Acontece quando um inimigo te derrota...', text: 'O inimigo que te derrotou ganha nome e volta mais forte em partidas seguintes, com o nome flutuando. Se ele fugir ferido, volta com uma cicatriz. Vencê-lo dá muitos cristais.' }),
  T({ id: 'bosses', ch: 'Inimigos', icon: '👑', title: 'Chefes', when: () => enemies.some(e => e.alive && e.huge),
    hint: 'Enfrente um chefe.', text: 'Chefes não partem ao meio: o corte dá dano. Os círculos no chão avisam onde o golpe vai cair — saia deles. O Titã, chefe final, se desmonta em fases: braços, placas de runa do peito e o núcleo.' }),
  // ---------- Progresso ----------
  T({ id: 'crystals', ch: 'Progresso', icon: '💎', title: 'Cristais: onde gastar', when: () => (meta.crystals || 0) >= 20,
    hint: 'Junte cristais jogando.', text: 'Cristais compram Talentos (melhorias permanentes), itens de Equipamento e o Visual do mago (manga, runas, rastro e a cor do corte). Algumas cores de corte só se ganham com conquistas (Titã, Desafio dos chefes, Lua de Sangue).' }),
  T({ id: 'quests', ch: 'Progresso', icon: '📋', title: 'Mural, conquistas e nota', open: true,
    text: 'O Mural de missões tem tarefas diárias e semanais com prêmio. Conquistas ficam no menu. No fim da partida você recebe uma nota (S, A, B ou C) pelos inimigos por minuto e o maior combo, e pode compartilhar os 🎬 melhores momentos gravados.' }),
  // ---------- Modos ----------
  T({ id: 'modes', ch: 'Modos', icon: '🎮', title: 'Modos de jogo', open: true,
    text: 'História: 15 capítulos seguidos (escolha Fácil, Normal ou Difícil). Batalha: ondas. Livre: explorar, contratos e acampamentos. Sobrevivência: até o amanhecer. Desafio diário: o mesmo para todos no dia. Desafio dos chefes: todos os chefes contra o relógio. Masmorra e Cooperativo pelo menu. Depois do capítulo 15: Nova Jornada+ (mais difícil, prêmios maiores).' }),
  // ---------- Controles ----------
  T({ id: 'voice', ch: 'Controles', icon: '🎤', title: 'Comandos de voz', open: true,
    text: 'Ligue o 🎤 na partida e diga: meteoro, onda, terremoto, tornado, raio, gelo, escudo, teleporte, raízes, cura, explosão, pilares, fúria, muralha, tempo, golem, horizonte, despertar, lobo, mapa, poção, "forja um/dois/três".' }),
  T({ id: 'keys', ch: 'Controles', icon: '⌨️', title: 'Todas as teclas', open: true,
    text: '1 Meteoro · 2 Onda · 3 Terremoto · 4 Tornado · 5/6/7 segure: Tempestade, Nevasca, Escudo · 8 Teleporte · 9 Raízes · botão direito arrastando: Corte · botão direito parado no alvo: Telecinese · R segure: Horizonte · T Tempo · G Golem · X Despertar · C Cura · V Pilares · B Fúria do trovão · N Muralha · Z/H/J Forja · K Lobo · F Dragão · M Mapa · P Poções · Q Esquiva · Esc Pausa · F2 diagnóstico (FPS).' }),
  T({ id: 'touchspells', ch: 'Controles', icon: '👆', title: 'Magias com o dedo (celular)', open: true,
    text: 'No celular sem câmera, o lado DIREITO da tela é a sua mão: toque rápido = raio · toque duplo = meteoro · segurar = nevasca · deslizar para cima = onda · para baixo = terremoto · para os lados = tornado · deslizar na diagonal = corte · desenhar círculo, triângulo, Z ou quadrado = runa (cura, pilares, fúria, muralha). Os ícones da barra de baixo e a barra de ações da direita também lançam magias.' }),
  T({ id: 'pad', ch: 'Controles', icon: '🎮', title: 'Controle (gamepad)', open: true,
    text: 'Analógicos: andar e olhar · A pula · B teleporte · X meteoro · Y onda · RT corte · LB escudo · RB tempestade · LT nevasca · direcional: terremoto, raízes, tornados · L3 esquiva · R3 Despertar · Select mapa · Start pausa.' }),
  T({ id: 'extras', ch: 'Controles', icon: '🛠️', title: 'Treino, gestos seus e varinha', open: true,
    text: 'Treino de gestos: mostra o quanto o jogo reconhece cada gesto e calibra para a sua mão. Meus gestos: invente um gesto e ligue a qualquer magia. Celular como varinha: leia o QR no PC; gire o celular para mirar, arraste para cortar. No celular sem câmera, a partida fica na horizontal. Configurações: visual Aventura, menos flashes, voz do mestre, jogar sem câmera, gravar melhores momentos. Vibração: botão na pausa.' })
];
meta.book ??= [];
const B = { t: 0, queue: [], showing: false };
const have = id => meta.book.includes(id);
export function learn(id) {
  if (have(id) || !BOOK.some(e => e.id === id)) return;
  meta.book.push(id); saveMeta(); B.queue.push(id);
}
const titleOf = e => tr(e.spell ? `${SPELL[e.spell]?.icon} ${SPELL[e.spell]?.name}` : e.rune ? `${RUNES[e.rune]?.icon} ${RUNES[e.rune]?.name}` : `${e.icon} ${e.title}`);
const textOf = e => tr(e.spell ? SPELL[e.spell]?.how : e.rune ? RUNES[e.rune]?.how : e.text); // traduz antes de encurtar o texto do cartão
export function updateBook(dt) {
  if ((B.t -= dt) > 0) return; B.t = .5;
  for (const e of BOOK) if (!have(e.id)) { if (e.open) { meta.book.push(e.id); continue; } if (S.playing && e.when?.()) learn(e.id); } // "open" entram em silêncio
  if (!B.showing && B.queue.length && S.playing && !S.firstRun) showCard(B.queue.shift()); // na primeira aventura, os cartões esperam (não cobrem as instruções)
}
let card = null;
function showCard(id) {
  const e = BOOK.find(x => x.id === id); if (!e) return;
  if (!card) {
    card = document.createElement('div'); card.id = 'bookcard'; document.body.appendChild(card);
    card.style.cssText = 'position:fixed;left:50%;top:62px;transform:translateX(-50%);z-index:45;width:min(360px,50vw);padding:8px 12px;border-radius:12px;background:#0f2a1ee6;border:1px solid #4ade80;color:#fff;font:13px/1.35 system-ui;cursor:pointer;transition:opacity .4s'; // compacto e no topo: não cobre a ação (no celular deitado a tela é baixa)
    card.onclick = () => { card.style.opacity = 0; openBook(); };
  }
  B.showing = true; earn(0, 3);
  const full = textOf(e) || '', short = full.length > 95 ? full.slice(0, 92).replace(/\s+\S*$/, '') + '…' : full;
  card.innerHTML = `<div style="font-size:11px;color:#86efac">📗 NOVO NO LIVRO · +3 💎 · toque para ler</div><b style="font-size:15px">${titleOf(e)}</b><div style="opacity:.85;margin-top:2px">${short}</div>`;
  card.style.opacity = 1; card.hidden = false;
  clearTimeout(card.t); card.t = setTimeout(() => { card.style.opacity = 0; setTimeout(() => { B.showing = false; }, 3500); }, 7500);
}
export function openBook() {
  let el = document.getElementById('bookov');
  if (!el) { el = document.createElement('div'); el.id = 'bookov'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:4vh 50% auto auto;transform:translateX(50%);z-index:79;width:min(600px,95vw);max-height:90vh;overflow:auto;padding:16px 18px;border-radius:16px;background:rgba(10,24,18,.96);border:1px solid #4ade80;color:#fff;font:14px/1.45 system-ui';
  for (const e of BOOK) if (e.open && !have(e.id)) meta.book.push(e.id);
  const n = BOOK.filter(e => have(e.id)).length, chs = [...new Set(BOOK.map(e => e.ch))];
  el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:20px">📗 Livro do Aprendiz</b><span>${n} de ${BOOK.length}</span></div><div style="opacity:.75;margin:2px 0 8px">As páginas se abrem enquanto você joga. Cada descoberta dá 3 💎.</div>` +
    chs.map(ch => `<h3 style="margin:12px 0 4px;color:#86efac;font-size:14px;text-transform:uppercase;letter-spacing:.06em">${ch}</h3>` + BOOK.filter(e => e.ch === ch).map(e => have(e.id)
      ? `<details style="border-top:1px solid #ffffff18;padding:6px 0"><summary style="cursor:pointer"><b>${titleOf(e)}</b></summary><div style="opacity:.9;margin-top:4px">${textOf(e)}</div></details>`
      : `<div style="border-top:1px solid #ffffff18;padding:6px 0;opacity:.5">🔒 <b>${e.spell || e.rune ? titleOf(e) : '???'}</b> — <i>${e.hint || ''}</i></div>`).join('')).join('') + // magias mostram o nome (não são segredo); o resto fica ???
    '<button id="bookClose" style="width:100%;margin-top:12px">Fechar</button>';
  el.hidden = false; el.querySelector('#bookClose').onclick = () => { el.hidden = true; };
}
