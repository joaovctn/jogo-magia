// Tradução para inglês (para publicar no itch.io). O jogo foi escrito em português; em vez de
// @imports-begin
import { saveSettings, settings } from '../core/settings.js';
import { $ } from '../core/util.js';
import { EN2 } from './i18n_en2.js';
// @imports-end
// trocar cada texto no código, um "observador" (MutationObserver) olha cada texto que aparece
// na tela e troca pela versão em inglês quando existe no dicionário.
// Textos com números usam modelos (expressões regulares), ex.: "Onda 3" → "Wave 3".
export const lang = { cur: 'pt' };
const EN = {
  // menu principal (v22)
  "Livro do Aprendiz": "Apprentice's Book", "Livro": "Book",
  "Lance magias com a sua mão pela câmera — ou com o mouse, o toque ou o celular.": "Cast spells with your hand through the camera — or with mouse, touch or your phone.",
  "História": "Story",
  "Batalha": "Battle",
  "Livre": "Free",
  "Sobrevivência": "Survival",
  "15 capítulos com o Mestre Aldric, até o Titã": "15 chapters with Master Aldric, up to the Titan",
  "Ondas de inimigos cada vez mais fortes": "Waves of ever stronger enemies",
  "Explore o reino de 2 km e destrua à vontade": "Explore the 2 km kingdom and destroy at will",
  "Aguente até o amanhecer": "Hold out until dawn",
  "Desafios": "Challenges",
  "Seu mago": "Your wizard",
  "Controles": "Controls",
  "Progresso": "Progress",
  "Desafio dos chefes": "Boss rush",
  "Grimório": "Grimoire",
  "Forja de magias": "Spell forge",
  "Equipamento": "Gear",
  "Guia de gestos": "Gesture guide",
  "Treino de gestos": "Gesture training",
  "Meus gestos": "My gestures",
  "Celular como varinha": "Phone as a wand",
  "Mural de missões": "Quest board",
  "Diário de criaturas": "Bestiary",
  "Conta": "Account",
  "Abertura": "Intro",
  "Configurações": "Settings",
  "Tutorial": "Tutorial",
  "WASD andar · Shift correr · Espaço pular · mouse olhar · Q esquivar · X Despertar · Esc pausar": "WASD walk · Shift run · Space jump · mouse look · Q dodge · X Awaken · Esc pause",
  "Esquerda: joystick (andar e virar) · direita: magias com o dedo · 📗 Livro do Aprendiz explica tudo": "Left: joystick (walk and turn) · right: finger spells · 📗 the Apprentice's Book explains everything",
  "Diário": "Bestiary",
  "Forja": "Forge",
  "Varinha": "Wand",
  'para manter a fluidez': 'to keep it smooth',
  'Cada inimigo derrotado dá experiência e cada nível dá 1 ponto. Use os pontos para conquistar magias novas (no modo batalha, história e masmorra) ou evoluir as que você já tem.': 'Every enemy defeated gives XP and every level gives 1 point. Spend points to unlock new spells (battle, story and dungeon) or to evolve the ones you have.',
  '📖 Magias': '📖 Spells', '⭐ Evoluções': '⭐ Evolutions', 'básica': 'basic', '✅ conquistada': '✅ unlocked', 'Nova magia conquistada!': 'New spell unlocked!',
  '🔓 Todas as magias liberadas (ignora o grimório)': '🔓 All spells unlocked (ignore the grimoire)', 'Gaste o ponto no Grimório': 'Spend the point in the Grimoire',
  'inimigos': 'enemies', 'dano causado': 'damage dealt', 'maior combo': 'best combo', 'maior estilo': 'best style', 'magia favorita': 'favorite spell', 'dano sofrido': 'damage taken',
  '🪨 Fase 2: chuva de pedras — esquive com Q!': '🪨 Phase 2: rock rain — dodge with Q!', '🌋 Fase 3: ondas de choque — pule com Espaço!': '🌋 Phase 3: shockwaves — jump with Space!',
  'NÚCLEO EXPOSTO!': 'CORE EXPOSED!', 'BOLHA QUEBRADA': 'BUBBLE BROKEN', 'use o RAIO ⚡': 'use LIGHTNING ⚡', '💔 Estilo perdido (tomou dano)': '💔 Style lost (you got hit)', '⌛ Estilo acabou': '⌛ Style ran out',
  '🖱️ Mouse no jogo · botão direito desenha magia · Esc pausa': '🖱️ Mouse captured · right button draws spells · Esc pauses', '🖱️ Sensibilidade do mouse': '🖱️ Mouse sensitivity',
  // menu e telas
  'Controle o mago com a sua mão pela câmera.': 'Control the wizard with your hand through the camera.', 'Abra o ✋ Guia de gestos para aprender a lançar as magias.': 'Open the ✋ Gesture guide to learn how to cast. ', 'Abra o grimório para ver os 10 gestos de magia.': 'Open the grimoire to see all the spell gestures.',
  'Dedo na metade esquerda: andar · direita: olhar · ícones: lançar magia': 'Left half: walk · right half: look · icons: cast spells', 'WASD: andar · Shift: correr · Espaço: pular · clique no jogo e mexa o mouse: olhar · Q: esquivar · Esc: pausar': 'WASD: move · Shift: run · Space: jump · click the game and move the mouse: look · Q: dodge · Esc: pause',
  'Gerando o reino...': 'Generating the kingdom...', 'Escolha uma melhoria': 'Choose an upgrade', 'Toque, clique, aperte 1, 2 ou 3 — ou levante 1, 2 ou 3 dedos por um segundo': 'Tap, click, press 1, 2 or 3 — or raise 1, 2 or 3 fingers for a second',
  'Continuar': 'Resume', 'Fechar': 'Close', 'Jogar': 'Play', 'Pausado': 'Paused', 'Pular este': 'Skip', 'Sair': 'Exit', 'Sair para o menu': 'Quit to menu', 'Salvar no placar': 'Save score', 'Seu nome de mago': 'Your wizard name', 'Voltar': 'Back', 'Voltar ao menu': 'Back to menu', 'toque para continuar': 'tap to continue',
  '⚔️ Batalha': '⚔️ Battle', '⚙️ Configurações': '⚙️ Settings', '🌳 Talentos': '🌳 Talents', '🌿 Livre': '🌿 Free play', '🎓 Recalibrar gestos': '🎓 Recalibrate gestures', '🎓 Tutorial': '🎓 Tutorial', '🎖️ Conquistas': '🎖️ Achievements', '🎖️ Conquistas e estatísticas': '🎖️ Achievements & stats',
  '🎤 Comandos de voz (fale o nome da magia)': '🎤 Voice commands (say the spell name)', '🎵 Música': '🎵 Music', '🏆 Placar': '🏆 Leaderboard', '🏆 Placar do modo batalha': '🏆 Battle leaderboard', '👘 Visual do mago': '👘 Wizard style', '📅 Desafio diário': '📅 Daily challenge', '📈 Mostrar FPS': '📈 Show FPS',
  '📊 Enviar métricas anônimas (ajuda a melhorar o jogo)': '📊 Send anonymous metrics (helps improve the game)', '📋 Copiar dados': '📋 Copy data', '✋ Guia de gestos': '✋ Gesture guide', '📖 Grimório': '📖 Grimoire', '📜 História': '📜 Story', '📜 Modo história': '📜 Story mode', '🔊 Efeitos': '🔊 Effects', '🔬 Diagnóstico dos gestos': '🔬 Gesture diagnostics',
  '🕳️ Masmorra': '🕳️ Dungeon', '🪞 Realidade aumentada': '🪞 Augmented reality', '🪞 Sair da RA': '🪞 Exit AR', '🫲 Modo canhoto (braço do lado esquerdo)': '🫲 Left-handed mode', '✋ Sensibilidade dos movimentos': '✋ Motion sensitivity', '✍️ Modo toque (jogar sem câmera, desenhando na tela)': '✍️ Touch mode (play without camera by drawing)',
  '🌐 Idioma: Português': '🌐 Language: Português', '🌐 Idioma: English': '🌐 Language: English', 'Mestre Aldric': 'Master Aldric', 'O Colosso': 'The Colossus', 'O Dragão': 'The Dragon',
  'Modo livre': 'Free play', 'Onda concluída!': 'Wave cleared!', 'Você caiu!': 'You fell!', 'Missão falhou': 'Mission failed', 'Calibração salva! ✨': 'Calibration saved! ✨', 'Tutorial interrompido': 'Tutorial interrupted', 'Pousando...': 'Landing...',
  'Nenhuma mão na câmera.': 'No hand on camera.', 'Carregando...': 'Loading...', 'Ainda sem recordes. Jogue o modo batalha!': 'No records yet. Play battle mode!', '🌐 Placar online': '🌐 Online leaderboard', '📱 Placar deste aparelho': '📱 This device leaderboard',
  'Som': 'Sound', 'Dia e noite': 'Day & night', 'Gráficos: Baixo': 'Graphics: Low', 'Gráficos: Médio': 'Graphics: Medium', 'Gráficos: Alto': 'Graphics: High',
  // magias, runas e combos
  'Corte dimensional': 'Dimensional slash', 'Pinça e arraste rápido; solte para cortar. Corta construções e inimigos ao meio.': 'Pinch and drag fast; release to cut. Slices buildings and enemies in half.', 'Telecinese': 'Telekinesis', 'Pinça parada sobre algo por meio segundo, mova a mão e solte para arremessar.': 'Hold a pinch over something for half a second, move your hand and release to throw.',
  'Meteoro': 'Meteor', 'Feche o punho e segure até o anel encher.': 'Make a fist and hold until the ring fills.', 'Onda de choque': 'Shockwave', 'Mão aberta empurrando rápido para a câmera.': 'Open hand pushing fast toward the camera.', 'Terremoto': 'Earthquake', 'Mão aberta batendo rápido para baixo. Abre uma fenda à sua frente.': 'Open hand slamming down fast. Opens a rift ahead.',
  'Tornado': 'Tornado', 'Mão aberta varrendo rápido para o lado. O tornado anda para onde você varreu.': 'Open hand sweeping sideways fast. The tornado moves where you swept.', 'Tempestade': 'Storm', 'Dois dedos (✌️) e aponte. Raios caem onde você mira.': 'Two fingers (✌️) and point. Lightning strikes where you aim.',
  'Nevasca': 'Blizzard', 'Chifrinho (🤘, indicador e mindinho). Congela quem estiver no cone.': 'Horns (🤘). Freezes everyone in the cone.', 'Escudo': 'Shield', 'Joinha (👍) segurado. Bloqueia dano e devolve flechas.': 'Hold a thumbs up (👍). Blocks damage and reflects arrows.', 'Teleporte': 'Teleport', 'Três dedos (indicador, médio e anelar). Teleporta para onde aponta.': 'Three fingers. Teleports where you point.',
  'Raízes': 'Roots', 'Hang loose (🤙, polegar e mindinho). Raízes brotam onde você mira e prendem os inimigos.': 'Hang loose (🤙). Roots burst where you aim and hold enemies.',
  'Chuva de meteoros': 'Meteor shower', 'Meteoro e, em até 2,5 s, a onda (empurrar). Caem 6 meteoros.': 'Meteor, then the shockwave within 2.5 s. Six meteors fall.', 'Tempestade glacial': 'Glacial storm', 'Nevasca e, logo depois, a tempestade: os raios congelam.': 'Blizzard, then storm: the lightning freezes.',
  'Salto explosivo': 'Explosive leap', 'Escudo e, logo depois, o teleporte: explode na saída e na chegada.': 'Shield, then teleport: explodes where you leave and land.', 'Raízes em chamas': 'Burning roots', 'Raízes e, logo depois, o meteoro: quem está preso pega fogo.': 'Roots, then meteor: trapped enemies catch fire.', 'Chuva de espinhos': 'Thorn storm', 'Raízes e, logo depois, a onda: espinhos brotam em volta de você.': 'Roots, then shockwave: thorns burst around you.',
  'Anel de cura': 'Healing ring', 'Desenhe um círculo com o indicador: cura 35 de vida.': 'Draw a circle with your index finger: heals 35.', 'Pilares de fogo': 'Fire pillars', 'Desenhe um triângulo: colunas de fogo explodem onde você mira.': 'Draw a triangle: fire columns erupt where you aim.', 'Fúria do trovão': 'Thunder fury', 'Desenhe um Z: raios caem nos 8 inimigos mais perto.': 'Draw a Z: lightning hits the 8 closest enemies.', 'Muralha de pedra': 'Stone wall', 'Desenhe um quadrado: uma muralha de espinhos sobe na sua frente.': 'Draw a square: a spiked wall rises in front of you.',
  'Explosão arcana': 'Arcane blast', 'Maremoto': 'Tidal wave', 'Runa não reconhecida': 'Rune not recognized',
  // missões
  'Defenda a vila': 'Defend the village', 'Sobreviva a 3 ondas de inimigos que atacam a vila.': 'Survive 3 waves attacking the village.', 'Escolte a carroça': 'Escort the cart', 'Leve a carroça até o castelo do leste. Ela só anda com você por perto.': 'Take the cart to the eastern castle. It only moves when you are near.',
  'O castelo sombrio': 'The dark castle', 'Destrua a torre central do castelo do norte, defendida por arqueiros e golens.': 'Destroy the keep of the northern castle, guarded by archers and golems.', 'O dragão': 'The dragon', 'Um dragão ataca o reino. Congele-o com a nevasca para derrubá-lo!': 'A dragon attacks the kingdom. Freeze it with the blizzard to bring it down!',
  'O Lich': 'The Lich', 'Um feiticeiro morto-vivo tomou o castelo. Quando ele ficar imune, quebre os cristais que giram em volta.': 'An undead sorcerer took the castle. When he turns immune, break the crystals orbiting him.', 'O Kraken': 'The Kraken', 'Algo enorme vive no lago. Corte os tentáculos para fazê-lo subir, e cuidado com o redemoinho.': 'Something huge lives in the lake. Cut its tentacles to make it surface, and beware the whirlpool.',
  // talentos
  'Vigor': 'Vigor', '+15 de vida máxima por nível': '+15 max health per level', 'Fonte arcana': 'Arcane spring', '+12% de regeneração de mana por nível': '+12% mana regen per level', 'Poder bruto': 'Raw power', '+8% de dano por nível': '+8% damage per level', 'Economia': 'Thrift', '-6% no custo das magias por nível': '-6% spell cost per level',
  'Inverno': 'Winter', 'Congela 20% mais rápido por nível': 'Freezes 20% faster per level', 'Sede': 'Thirst', 'Cada inimigo derrotado cura 2 por nível': 'Each kill heals 2 per level', 'Condutor': 'Conductor', 'Raios saltam para +1 inimigo por nível': 'Lightning chains to +1 enemy per level',
  'Familiar': 'Familiar', 'Um espírito voa ao seu lado e ataca sozinho. Mais rápido e forte a cada nível': 'A spirit flies by your side and attacks on its own. Faster and stronger each level', 'Bênção': 'Blessing', 'A batalha já começa com uma melhoria aleatória': 'Battle starts with a random upgrade',
  // conquistas
  'Primeiro sangue': 'First blood', 'Derrote 1 inimigo': 'Defeat 1 enemy', 'Caçador': 'Hunter', 'Derrote 100 inimigos': 'Defeat 100 enemies', 'Exterminador': 'Exterminator', 'Derrote 1000 inimigos': 'Defeat 1000 enemies', 'Aprendiz': 'Apprentice', 'Lance 50 magias': 'Cast 50 spells', 'Arquimago': 'Archmage', 'Lance 1000 magias': 'Cast 1000 spells',
  'Combo!': 'Combo!', 'Faça um combo de magias': 'Do a spell combo', 'Mestre dos combos': 'Combo master', 'Faça 25 combos de magias': 'Do 25 spell combos', 'Imparável': 'Unstoppable', 'Derrote 10 inimigos seguidos (combo x10)': 'Defeat 10 enemies in a row (x10 combo)', 'Sobrevivente': 'Survivor', 'Chegue à onda 5': 'Reach wave 5', 'Veterano': 'Veteran', 'Chegue à onda 10': 'Reach wave 10', 'Lenda': 'Legend', 'Chegue à onda 20': 'Reach wave 20',
  'Matador de gigantes': 'Giant slayer', 'Derrote um chefe': 'Defeat a boss', 'Caçador de dragões': 'Dragon hunter', 'Derrote o dragão': 'Defeat the dragon', 'Explorador': 'Explorer', 'Abra 5 baús': 'Open 5 chests', 'Caça-tesouros': 'Treasure hunter', 'Abra todos os 16 baús': 'Open all 16 chests', 'Peregrino': 'Pilgrim', 'Use santuários 3 vezes': 'Use shrines 3 times',
  'Herói da vila': 'Village hero', 'Complete a primeira missão': 'Complete the first mission', 'Salvador do reino': 'Savior of the kingdom', 'Complete todas as missões': 'Complete every mission', 'Incendiário': 'Arsonist', 'Queime 100 pedaços de grama': 'Burn 100 patches of grass', 'Dedicado': 'Dedicated', 'Jogue por 1 hora no total': 'Play for 1 hour in total',
  // desafio diário, eventos, santuários, defesas, visual, dificuldade, melhorias
  'Inimigos apressados': 'Hasty enemies', 'Inimigos 30% mais rápidos': 'Enemies 30% faster', 'Mago de vidro': 'Glass wizard', 'Você começa com 60 de vida': 'You start with 60 health', 'Maré de mana': 'Mana tide', 'Mana regenera o dobro': 'Mana regenerates twice as fast', 'Tempestade eterna': 'Endless storm', 'Chuva o tempo todo': 'Rain the whole time',
  'Noite sem fim': 'Endless night', 'Fica de noite a partida inteira': 'Night for the whole match', 'Inimigos blindados': 'Armored enemies', 'Inimigos com o dobro de vida, você com +50% de dano': 'Enemies have double health, you deal +50% damage', 'Pergaminhos baratos': 'Cheap scrolls', 'Magias custam metade, mas não regeneram vida entre ondas': 'Spells cost half, but no healing between waves', 'Horda': 'Horde', '50% mais inimigos por onda': '50% more enemies per wave',
  'Invasão na vila': 'Village invasion', 'Inimigos atacam a vila! Derrote todos.': 'Enemies attack the village! Defeat them all.', 'Chuva de estrelas': 'Starfall', 'Estrelas caem do céu. Pegue os fragmentos que brilham!': 'Stars fall from the sky. Grab the glowing shards!', 'Eclipse': 'Eclipse', 'O sol sumiu e os espectros saíram. Pontos em dobro!': 'The sun is gone and wraiths came out. Double points!', 'Espírito dourado': 'Golden spirit', 'Um espírito dourado foge com tesouros. Pegue-o em 40 s!': 'A golden spirit flees with treasure. Catch it in 40 s!',
  'Fúria': 'Fury', 'Fonte sem fim': 'Endless spring', 'Vida': 'Life', 'Muro': 'Wall', 'Torre de raio': 'Lightning tower', 'Armadilha de gelo': 'Ice trap', 'Construir defesas': 'Build defenses',
  'Manga': 'Sleeve', 'Roxo arcano': 'Arcane purple', 'Carmesim': 'Crimson', 'Esmeralda': 'Emerald', 'Meia-noite': 'Midnight', 'Dourado': 'Golden', 'Branco neve': 'Snow white', 'Runas do bracelete': 'Bracer runes', 'Arcano': 'Arcane', 'Fogo': 'Fire', 'Gelo': 'Ice', 'Natureza': 'Nature', 'Sombra': 'Shadow', 'Rastro das runas': 'Rune trail', 'Ouro': 'Gold', 'Céu': 'Sky', 'Veneno': 'Poison', 'Rosa': 'Pink', 'usando': 'equipped', 'usar': 'equip',
  'Fácil': 'Easy', 'Normal': 'Normal', 'Difícil': 'Hard',
  'Mana fluida': 'Flowing mana', '+35% de regeneração de mana': '+35% mana regen', 'Fúria arcana': 'Arcane fury', '+25% de dano em todas as magias': '+25% damage on all spells', 'Pergaminho antigo': 'Ancient scroll', 'Magias custam 15% menos mana': 'Spells cost 15% less mana', 'Corrente': 'Chain', 'Cada raio salta para mais 2 inimigos': 'Each bolt chains to 2 more enemies',
  'O meteoro cai em dobro': 'Meteors fall twice', 'Eco': 'Echo', 'A onda de choque dispara duas vezes': 'Shockwave fires twice', 'Gelo profundo': 'Deep ice', 'Congela 50% mais rápido e por mais tempo': 'Freezes 50% faster and longer', 'Olho do furacão': 'Eye of the storm', 'Tornados duram 4 s a mais': 'Tornadoes last 4 s longer',
  'Vampirismo arcano': 'Arcane vampirism', 'Cada inimigo derrotado cura 4 de vida': 'Each kill heals 4', 'Pele de pedra': 'Stone skin', '+30 de vida máxima (e cura tudo)': '+30 max health (and full heal)', 'Espelho': 'Mirror', 'Tiros devolvidos pelo escudo causam o dobro': 'Reflected shots deal double', 'Lâmina flamejante': 'Flaming blade', 'O corte deixa um rastro de fogo': 'Slashes leave a trail of fire',
  '👥 Cooperativo': '👥 Co-op', 'Criar sala': 'Create room', 'Entrar': 'Join', 'Jogar juntos': 'Play together', 'CÓDIGO': 'CODE', 'Um cria a sala e passa o código. O outro digita o código e entra. Vocês se veem no mundo e as magias de um acertam os inimigos do outro (modo livre).': 'One player creates a room and shares the code. The other types it to join. You see each other and your spells hit each other\'s enemies (free play).',
  'Gravar clipe de 10 s': 'Record a 10 s clip', 'Tirar foto': 'Take photo', 'Montar no dragão (F)': 'Ride the dragon (F)', 'Pausar (Esc)': 'Pause (Esc)', 'Reino Arcano': 'Arcane Kingdom',
  'VAPOR!': 'STEAM!', 'ELETROCUTADO!': 'ELECTROCUTED!', 'CONGELADO!': 'FROZEN!', 'IMUNE': 'IMMUNE'
};
// textos com números: [modelo em português, troca em inglês]
const RULES = [
  [/^🔒 nível (\d+)$/, '🔒 level $1'], [/^(\d+) ponto\(s\)$/, '$1 point(s)'], [/^🔒 (.+): libera no nível (\d+) \(Grimório no menu\)$/, '🔒 $1: unlocks at level $2 (Grimoire in the menu)'], [/^(.+) disponível no Grimório!$/, '$1 available in the Grimoire!'],
  [/^🏆 Novo recorde! \(antes: (\d+)\)$/, '🏆 New record! (was $1)'], [/^Recorde: (\d+) · faltaram (-?\d+)$/, 'Record: $1 · $2 short'], [/^⚙️ Gráfico ajustado \(nível (\d)\)$/, '⚙️ Graphics lowered (level $1)'],
  [/^Onda (\d+) · Inimigos (\d+)$/, 'Wave $1 · Enemies $2'], [/^Onda (\d+)$/, 'Wave $1'], [/^Pontos (\d+)$/, 'Score $1'], [/^Combo x(\d+)$/, 'Combo x$1'], [/^ESTILO (.+)$/, 'STYLE $1'],
  [/^Onda (\d+) · (\d+) inimigos · (\d+) pontos$/, 'Wave $1 · $2 enemies · $3 points'], [/^\+ 💎 (\d+) cristais$/, '+ 💎 $1 crystals'], [/^💎 (\d+) cristais$/, '💎 $1 crystals'],
  [/^Mana (\d+)(\/s)? · teclado: (\d+)$/, 'Mana $1$2 · key: $3'], [/^Missão cumprida! (.*)$/, 'Mission complete! $1'], [/^Combo: (.*)$/, m => 'Combo: ' + (EN[m[1]] || m[1])], [/^Runa: (.*)$/, m => 'Rune: ' + (EN[m[1]] || m[1])],
  [/^🌳 Talentos \(💎 (\d+)\)$/, '🌳 Talents (💎 $1)'], [/^👥 (.+) entrou no seu mundo!$/, '👥 $1 joined your world!'], [/^(\d+) FPS$/, '$1 FPS'], [/^Masmorra · andar (\d+)$/, 'Dungeon · floor $1'], [/^Andar (\d+) · salas restantes: (\d+)$/, 'Floor $1 · rooms left: $2'],
  [/^(.+) (\d+) pts · onda (\d+)$/, '$1 $2 pts · wave $3'], [/^(\d+) pts · onda (\d+)$/, '$1 pts · wave $2']
];
// Parte 2 (i18n_en2.js): frases sem variável entram no dicionário; frases com ${...} viram modelos.
// Cada ${...} vira um grupo "(.*?)"; na frase em inglês, o mesmo ${...} recebe o que foi capturado.
// O pedaço capturado também é traduzido (ex.: o nome de uma poção dentro de uma frase).
const PH = /\$\{(?:[^{}]|\{[^{}]*\})*\}/g;
// modelos mais específicos (mais texto fixo) são testados primeiro: "X de Y" não pode engolir uma frase inteira
RULES.push([/^(\d+) de (\d+)$/, '$1 of $2']);
for (const [pt, en] of Object.entries(EN2).sort((a, b) => b[0].replace(PH, '').length - a[0].replace(PH, '').length)) {
  if (!pt.includes('${')) { EN[pt] ??= en; continue; }
  const vars = pt.match(PH), parts = pt.split(PH).map(p => p.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&'));
  const re = new RegExp('^' + parts.join('(.*?)') + '$', 'u');
  RULES.push([re, m => en.replace(PH, v => { const i = vars.indexOf(v); const cap = i >= 0 ? m[i + 1] : v; return translate(cap)?.trim() ?? cap; })]);
}
function translate(text) {
  const t = text.trim(); if (!t) return null;
  if (EN[t]) return text.replace(t, EN[t]);
  // ícone + texto (ex.: "⚔️ Onda 3")
  const m = t.match(/^(\p{Extended_Pictographic}️?\s+)(.+)$/u);
  if (m && EN[m[2]]) return text.replace(t, m[1] + EN[m[2]]);
  for (const [re, out] of RULES) { const r = t.match(re); if (r) return text.replace(t, typeof out === 'function' ? out(r) : t.replace(re, out)); }
  return null;
}
function walk(node) {
  if (node.nodeType === 3) { const tr = translate(node.nodeValue); if (tr && tr !== node.nodeValue) node.nodeValue = tr; return; }
  if (node.nodeType !== 1 || node.tagName === 'SCRIPT') return;
  for (const a of ['placeholder', 'title']) if (node.hasAttribute?.(a)) { const tr = translate(node.getAttribute(a)); if (tr) node.setAttribute(a, tr); }
  for (const c of node.childNodes) walk(c);
}
export const tr = s => lang.cur === 'en' ? (translate(s) ?? s) : s;
export function initI18n() {
  const pref = settings.lang || 'auto';
  lang.cur = pref === 'auto' ? (/^pt/i.test(navigator.language || 'pt') ? 'pt' : 'en') : pref;
  document.documentElement.lang = lang.cur === 'en' ? 'en' : 'pt-BR';
  $('langbtn').textContent = lang.cur === 'en' ? '🌐 Idioma: English' : '🌐 Idioma: Português';
  if (lang.cur !== 'en') return;
  walk(document.body);
  new MutationObserver(list => { for (const m of list) { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach(walk); } })
    .observe(document.body, { subtree: true, childList: true, characterData: true });
}
export function toggleLang() { settings.lang = lang.cur === 'en' ? 'pt' : 'en'; saveSettings(); location.reload(); }
