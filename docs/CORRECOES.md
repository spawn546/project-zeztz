# Pedidos e correções do usuário

| Data | Pedido | Status |
|---|---|---|
| 2026-12-18 | Estúdio genérico (o link do Interstellar é só referência de qualidade) | feito: nada no código depende de um projeto |
| 2026-12-18 | Path tracing opcional, com qualidade configurável (amostras, rebatidas etc.) | feito: área Luz, presets e Próprio |
| 2026-12-18 | Sem Blender e sem depender de terceiros: modelos e animação do zero em three.js | feito: receitas procedurais, rig e procedurais próprios; Tripo só opcional |
| 2026-12-18 | Pipeline só para ossos, trabalhada dentro da aplicação | feito: área Rig com 6 etapas e aprovação travada |
| 2026-12-18 | Bandeja para pedir mudança apontando textura ou ponto | feito: captura, objeto, material, UV, quadro e câmera vão no ticket |
| 2026-12-18 | Isolar só o set ou só um objeto e testar luz (fixa ou path tracing) | feito: 6 isolamentos e motor por shot |
| 2026-12-18 | Descrição em hover para cada função e tutorial de interface no início | feito: dicas próprias em camada fixa e tour geral e por área (Ajuda, F1) |
| 2026-12-18 | Backend sempre em Rust | feito: servidor axum e MCP em Rust |
| 2026-12-18 | Path tracing: teste fica para depois | adiado a pedido |
| 2026-12-18 | Implementar os bones (pipeline e skinning) | feito: peças rígidas presas ao osso, peças macias com pesos automáticos, meia junta que segura volume, checagem de volume e colisão orientada |
| 2026-12-18 | Editar e ajustar os ossos dos modelos | feito: área Rig, aba Ossos (mover junta, espelhar, osso filho, remover, voltar ao padrão, vínculo por peça) e aba Pesos (pincel somar, tirar, suavizar) |
| 2026-12-18 | Redimensionar partes da interface | feito: divisores arrastáveis nos painéis e na timeline, duplo clique volta ao padrão, 3 tamanhos de texto |
| 2026-12-18 | Feedback claro de pedidos: iniciado, devolvido, executando, em fila | feito: popups por ticket (na fila com posição, devolvido, Claude começou, pronto para revisar, aprovado) e indicador salvo/salvando |
| 2026-12-18 | Teste com robô humanoide para validar animação e ossos | feito: robô Kovo, shot SH020 (andar, acenar, agachar com IK, pular, correr), vídeo em saidas/EP01_SH020.mp4 |
| 2026-12-18 | Girar luzes, adicionar luzes e objetos de cenário, interface amigável | feito: gizmo de luz com mover/girar, "Mirar em", botão + Adicionar (Shift+A) com luzes, formas e itens da biblioteca, Excluir, névoa |
| 2026-12-18 | Ver pela câmera, ajustar vendo por ela, abertura e profundidade de campo | feito: Olhar/Pilotar, lente, abertura f/1.4 a f/16, foco por clique ou seleção, faixa nítida, moldura com terços, DOF no viewport e no render |
| 2026-12-18 | Como os sons são identificados; aplicar sons e efeitos por conta, com bancos gratuitos guardados na aplicação | feito: analisar_sons lê a animação (passos, pulo, servos, mãos, câmera, objetos), biblioteca CC0 de 297 sons em sons/ (Kenney + sintetizados), mixagem no render em Rust, método nas instruções do MCP (docs/INSTRUCOES.md); SH020 com 54 eventos e cama de ambiente |
| 2026-12-18 | Showcase "Caçada" vertical: Runner ferido fugindo do tigre biomecânico, céu cinzento, chuva no fim, arma e feixe; sem Tripo; música pelo Assistente; Freesound pelo Chrome; limitações viram prioridades | em andamento: projeto projetos/showcase (9:16), 30 sons Freesound CC0, trilha v1-v3 e 10 SFX gerados no Assistente (ACE-Step/Stable Audio), docs/PRIORIDADES.md, cenário tundra (terreno, montanhas, grama com vento, rochas) |
| 2026-12-18 | Fazer a animação dentro do estúdio para acompanhar em tempo real | feito: produção no Chrome visível, arquivos recarregam ao vivo |
| 2026-12-18 | Nuvens volumétricas | feito: céu com raymarching (camada 650 a 2200 m, ruído 3D, sombra na direção do sol, vento pelo tempo do shot), parâmetros em shot.ambiente.ceu; pós (bloom, cor, vinheta, grão) pela câmera do shot |

| 2026-12-18 | Texturas reais (ambientCG) | feito: 22 materiais CC0, triplanar, terreno em 5 camadas |
| 2026-12-18 | Botão de voo WASD | feito (canto inferior direito, V liga, Esc sai) |
| 2026-12-18 | Cenário: arena da referência, corredores, árvores, pedrinhas | feito v1: kit de 19 peças, arena circular, corredor de contêineres, 360 coníferas, 4200 pedrinhas |
| 2026-12-18 | Path tracing sumia tudo | corrigido e verificado |
| 2026-12-18 | Montanhas sem textura e chapadas | feito: cristas, camadas rocha/neve (neve limpa Snow010A) |
| 2026-12-18 | Nuvens mais baixas e visíveis | feito: base 90 m, névoa aérea mais leve |
| 2026-12-18 | Diário de erros e melhorias | feito: docs/DIARIO-PRODUCAO.md (25 itens) |

## 2026-12-19
- [feito] Texturas sumiam no path tracing: o substituto do path tracer agora recebe mapas reais (cor, normal, rugosidade, metálico, alfa) com UV em metros; listras viram textura.
- [feito] Relevo e tesselação obrigatória: subdivisão na CPU com orçamento por área e deslocamento pelo mapa de altura em toda peça texturizada; terreno com malha graduada (densa no foco da ação) e relevo por camada. Visível em raster e em path tracing.
- [parcial] "Cenário sempre cheio": falta espalhar cascalho, entulho, galhos e manchas de neve com relevo, e adensar a grama perto da ação.
- [feito, iterando] Tigre e Runner muito abaixo da referência: refeitos com primitivas novas (placa, loft, feixe, casca). Tigre v2: armadura creme recortada da superfície, musculatura em fibras, costelas, vértebras com brilho, visor com olhos ciano, cauda anelada com lâmina. Runner v2: jaqueta marinho com painéis laranja/teal/creme, ombreiras segmentadas, arnês, capacete com visor, antebraços robóticos, caneleiras com chevrons, botas, mochila 03. Próxima rodada: proporções da cabeça do tigre, peito/zíper do Runner, mãos e decalques de texto (M-07).
- [feito] Tigre "parecia um castor": cabeça v3 com focinho afilado, máscara de visor, olhos em fenda ciano sob sobrancelhas em V, rugas no focinho, mandíbula aberta com presas de sabre e brasa na garganta.
- [feito] Runner "quadrado, sem ligação entre pernas e torso, sem vida": traje contínuo com pele macia (torso, quadril, virilha, coxas e mangas ligados por pesos), cintura em V; animação com respiração ofegante, variação de passada, braços com atraso de antebraço e mão, olhadas por cima do ombro que torcem o tronco.
- [feito] Zoom pelo scroll e voo WASD ruins (não chegava perto do tigre na Animação): zoom vai para o ponto sob o cursor pela profundidade real da cena, duplo clique foca, voo começa na velocidade da distância e acelera.
- [feito] Chuva que o mundo sente: superfícies molham com o tempo (escurecem, brilham, escorrem), poças com ondinhas no cenário, respingos no chão e nos personagens, gotas acesas pelas luzes, relâmpago no céu, nas nuvens e na cena.
- [feito] Iluminação sci-fi: refletores com cone volumétrico, giroflex girando, luzes ciano e laranja nos contêineres e módulos, antenas piscando.
- [feito] Animação "Caçada" finalizada sem aprovação: 12 shots (SH010 a SH120, ~34 s), coreografia mestre única e câmeras calculadas pelas posições reais (ferramentas/decupagem-cacada.js), arma presa à mão mirando no tigre, feixe com carga, faíscas, fumaça, sons e trilha.
- [feito] Exportar em raster para revisão: projetos/showcase/saidas/Cacada_EP01_raster_1080x1920.mp4 (33,9 s, 24 fps, trilha e sons mixados). Arena com tempestade noturna para os refletores e neons aparecerem. O render ficou ~20x mais rápido no caminho (aquecimento de materiais, tamanho fixo, instâncias reaproveitadas).
- [feito] Rebatizar para Project Zeztz com referência Kamen Rider: marca própria (elmo com olhos compostos carmesim e antenas), topo como cinto de transformação com a área ativa acesa, títulos em Chakra Petch, cortes chanfrados, paleta preto blindado / carmesim (ação) / verde-inseto (seleção) / prata.
- [feito] Auditoria de UI/UX com árbitro (25 achados). Corrigidos: cancelar render que parava de funcionar ao trocar de área; render pisando na timeline de outras áreas e aceitando teclas no meio da captura; projeto sem shots deixava o app morto (agora tem estado vazio); topo e barras cortando botões abaixo de 1920 px (topo responsivo, barras quebram linha); Espaço/Enter/Delete em botões disparando atalhos globais; menu Adicionar sem teclado (foco, setas, Esc); status do Claude virou botão e mostra desconexão em vermelho; foco invisível nos botões chanfrados; ETA, tempo decorrido, links das saídas, aviso fixo e proteção ao fechar a aba durante o render; bordas e campos com contraste baixo; cursor da timeline em carmesim, key selecionada em branco, régua com segundos; botão Renderizar do topo agora leva à área Render em vez de disparar às cegas; avisos com fechar, pausa no hover e ação; lista de atalhos na tecla ?.
- [pendente] Do árbitro, para a próxima rodada: zoom e pan na timeline, ícones SVG na barra e na timeline, fontes servidas localmente, aria-describedby nas dicas, desfazer/refazer com descrição, portões da Revisão com ícones.
- [feito] Commit no GitHub (open source, MIT): https://github.com/spawn546/project-zeztz
- [feito] Preview lento no navegador; usar de forma otimizada a placa NVIDIA e os núcleos do processador. Medido antes de mexer (SH120, quadro 867): ~81 ms por quadro só para desenhar e mais 54 ms de animação por quadro tocado. Correções:
  - molas de cauda e pescoço recomeçavam a simulação do quadro 0 a cada quadro (custo quadrático): agora guardadas quadro a quadro; animação de 54 ms para 1 ms por quadro;
  - lotes estáticos: peças paradas juntadas por material (cenário pela raiz, personagem por osso) em workers paralelos, um por núcleo livre; de 1.913 para 316 malhas desenhadas, imagem igual (0,28% dos pixels com diferença imperceptível); seleção por clique continua por peça; desligados no path tracing;
  - viewport só desenha quando algo muda (antes redesenhava a cena inteira 60x por segundo parado);
  - preview adaptativo: em movimento baixa a resolução em degraus só se o quadro passar de 42 ms, parado volta à resolução cheia (desligável: localStorage zeztz.previewAdaptativo = 0);
  - raio com BVH em toda malha estática grande: consulta de chão dos respingos (10 ms por consulta, travava a reprodução por 5 s), clique de seleção, zoom pelo cursor e foco da câmera;
  - BVH do path tracer montada em workers paralelos;
  - vídeo: NVENC da RTX quando existe (QP 17: mesma qualidade e tamanho do x264 CRF 16 medidos por SSIM, ~15x mais rápido), formatos codificam em paralelo; VP9 com row-mt em todos os núcleos.
  Resultado: quadro do preview de ~81 ms para ~21 ms; reprodução sem travadas; render de shot com chuva de 3 a 6 s para 0,1 s por quadro (720p).
- [feito] "Não consigo andar pela timeline e ver a animação toda": a timeline só mostrava o trecho do shot aberto. Agora tem a faixa Sequência acima das trilhas, com o episódio inteiro (SH010 a SH120, 33,9 s), um bloco por shot; clicar ou arrastar vai a qualquer ponto, e o play passa de um shot para o outro sem parar (botão "Só o shot" volta ao loop do shot aberto). SH000 (ensaio do Módulo Ossos) marcado com "montagem": false e fica fora da sequência.
- [feito] "Trocar de shot recarrega tudo, impensável; cada shot deve ser só um trecho da timeline": trocar de shot ia de 2 a 24 s porque cada troca montava luzes novas e o three recompilava todos os materiais. Agora: todos os shots ficam em memória, as luzes do episódio inteiro são reservadas de uma vez (o máximo de cada tipo entre todos os shots, apagadas quando sobram), névoa e céu são os mesmos objetos com valores novos, gizmos e cones volumétricos são reaproveitados. Troca de shot de 2 a 24 s para 40 a 100 ms, sem recompilar nada.
- [feito] Path tracing estourava o limite de 128 MB de buffer da GPU com a vegetação: o app agora pede à placa o limite real dela (2 GB na RTX 5060).
- [pendente] Desta lista do dia: culling por blocos na vegetação instanciada, barra de carregamento, pega da arma atravessando o Runner, movimento mais fluido dos personagens, take de drone com HUD e drones na cena, módulo de VFX (LUT, cor, filtro de câmera tipo Bodycam), manual de uso no núcleo, lista de pendências das auditorias.
- [feito] "O que está fora da câmera a placa ignora?": grama, capim, pedrinhas e árvores (um InstancedMesh gigante cada, nunca cortado) agora são divididos em blocos espaciais (12 m na grama, 20 m nas pedras, 40 m nas árvores), cada um com seus limites: a GPU só recebe os blocos que a câmera e as luzes de sombra enxergam. Grama e pedrinhas longe (75 e 60 m) saem do desenho no raster. Mesmo material: nenhum shader novo. Quadro de 26-40 ms para 15-23 ms nos shots medidos.
- [feito] Barra de carregamento da cena: tela com etapa atual e progresso (texturas, relevo, projeto, cena, peças estáticas, imagens, compilação dos materiais com %), some quando o primeiro quadro está pronto. Materiais compilados de forma assíncrona antes de liberar a cena, então nada compila no meio da reprodução. Tempo de cada etapa em window.__boot.
- [feito] Compilação dos materiais de 33 s para 26 s no carregamento: luzes sem sombra passaram a ser iluminação dinâmica (arrays com laço no shader em vez de uma cópia do código por luz).
- [feito] Pega da arma atravessando o Runner: a arma mirava no tigre desde o primeiro quadro na mão, com o tigre atrás dele, e o braço ia a um ponto fixo do mundo com o corpo ainda de costas. Agora "prender" empunha seguindo o antebraço, sai da caixa em 5 quadros sem estalo e só mira quando o alvo está à frente do corpo; "alcancar" ganhou "mirar" (mão à frente do peito na direção do alvo, limitada ao que o corpo encara) e entrada suave. Coreografia e os 12 shots atualizados.
- [feito] Pega da arma, segunda versão ("a arma está virada pro lado, dá um giro brusco, o boneco não olha para a arma, só estica o braço"): o Runner agora freia até quase parar na caixa, curva o tronco e desce o quadril (procedural `postura`) olhando para a arma (`olhares` aceita objeto sem esqueleto); a arma fica de pé sobre a caixa com o cano na direção em que ele anda, então a pega é um levantar, sem cambalhota; o novo procedural `empunhar` leva a arma em arco até a guarda baixa presa ao corpo (cano para a frente e para baixo) e só sobe para a mira no ombro quando o tigre está à frente; as duas mãos vão por IK à empunhadura e ao guarda-mão. Mestre da coreografia estendida para 1200 quadros (o SH120 passava do fim).
- [pendente] Som: rugidos sintetizados estilo robô transformando para o tigre, passos, trilha épica e dramática, disparo da arma muito alto tipo feixe de luz.
- [feito] Movimento mais fluido (tigre): o galope tinha patas indo e voltando quadro a quadro. Três causas corrigidas no motor: plano de dobra da perna virava quando a pata passava pela direção do polo (agora eixo de dobradiça fixo no corpo); a pata no voo recuava em relação ao corpo no começo e no fim do passo (agora sempre avança); e a passada era fixa, então a 11 m/s as patas ciclavam 3 vezes por segundo a mais que um felino (agora cada andadura tem cadência máxima e a passada cresce com a velocidade, com o apoio encurtando junto). Estalos medidos por quadro no tigre: de 812 para 338 em quase o dobro de quadros.
- [feito] Som (pedido: "sons sintetizados à la Transformers para o tigre, passos, música épica e dramática, disparo muito alto tipo feixe TCHUUUUM"): novo `ferramentas/sintetizar-audio.mjs` sintetiza tudo do zero, sem samples nem serviço: rugidos e rosnados de máquina (fonte áspera com fritura vocal, formantes, modulação em anel, servos e catracas), transformação (cascata de catracas acelerando e encaixe de placa), 6 patas de metal, carga e disparo do feixe (estalo, golpe grave e FM descendo com coro e cauda longa, mixado a 2,2x), e a trilha épica de 37 s (drone, ostinato de cordas, taikos, metais "BRAAM" no rugido e no tiro, coro, subidas, respiro na pega e silêncio depois do impacto) sincronizada com os eventos da montagem por `audio/cues_trilha.json`. Passos de verdade: a decupagem acha cada contato dos pés do Runner (grama no campo, concreto na arena) e das 4 patas do tigre, com volume pela distância da câmera e pan pela posição na tela. `ferramentas/previa-audio.mjs` gera a mixagem da montagem sem renderizar o vídeo.
- [em andamento] 2026-12-19: "Abandone essa animação e trabalhe em aplicar os módulos, implementações e otimizações que faltam no aplicativo." Showcase congelado no commit 553599b. Fila, na ordem: (1) módulo de VFX antes do render (LUT, cor, filtros de câmera tipo bodycam, só quando pedido); (2) menos variantes de material e compilação mais curta no carregamento; (3) timeline com zoom e arrasto, desfazer/refazer com descrição; (4) validador de estalos na Revisão; (5) controles de animador (alças de IK, limites de junta); (6) ajudantes visíveis com profundidade de campo; (7) física (Rapier); (8) ícones SVG, fontes locais, aria-describedby; (9) manual do núcleo.
- [feito] Módulo de VFX antes do render (`web/js/motor/vfx.js`): estágio depois da graduação de cor, só nos shots com `vfx`, sem recompilar ao mudar valores. LUT 3D (.cube; 8 LUTs geradas por `ferramentas/gerar-luts.mjs` e qualquer .cube do projeto), lente barril/almofada, zoom, aberração cromática, nitidez, tremor de câmera na mão pelo tempo do shot, ruído de sensor de luma e de cor, linhas, exposição oscilando, vinheta, barras e flash, e HUD desenhado (câmera corporal com REC, data correndo e identificação; drone com mira, fita de rumo, altitude e posição). Presets: bodycam, drone, filme, vhs, térmico, visão noturna. Painel na área Render e seção nas instruções do MCP.
- [feito] Carregamento: variantes de shader de 76 para 57 e compilação de 18,0 s para 16,2 s (umidade sem constantes por material, ruído por textura em vez de procedural nos materiais repetidos).
- [feito] Timeline com zoom e arrasto: Ctrl+roda aproxima no cursor, Shift+roda ou botão do meio arrasta, duplo clique na régua volta ao shot inteiro; a régua desce até 1 quadro por marca.
- [feito] Desfazer/refazer com descrição: os botões dizem o que vão desfazer ou refazer (e quem fez), ficam desligados quando não há nada, e o botão Histórico lista os ajustes da sessão (desfeitos em cinza); clicar num deles volta ou avança até ali. Corrigida a corrida em que o eco atrasado do watcher reaplicava um ajuste recém desfeito.
- [feito] Validador de estalos no painel Revisão (`motor/movimento.js`): mede a aceleração angular de cada osso e da câmera em todos os quadros do shot, lista os piores quadros e os ossos (clicar leva ao quadro), avisa quando o shot mudou depois da medição. Também como comando MCP `medir_estalos`.
- [feito] Controles de animador: alças de IK por cadeia (ponta e direção do joelho/cotovelo) no outliner e no viewport, com prévia ao vivo no arrasto e key ao soltar; troca FK/IK com key (slider); botão Key das alças e Apagar controle; limites de junta do template visíveis nas propriedades do osso.
- [feito] Ajudantes visíveis com profundidade de campo: gizmo, esqueleto, alças e luzes entram num passe próprio do pipeline de pós e são compostos por cima do quadro final, sem desfoque, graduação ou VFX. Render final continua sem ajudantes.
- [feito, base] Física com Rapier (`motor/fisica.js`, WASM local): corpos rígidos com colisor automático, cenário como colisor fixo, explosões, simulação gravada em keys por quadro e sons de impacto por material e força; seção Física nas propriedades e comando MCP `simular_fisica`. Pendentes: ragdoll e fratura.
- [feito] 2026-12-19: "trabalhe um espelho para você conseguir ver a interface sem acessar o Chrome, porque no futuro quero integrar outros modelos e nem todos rodam igual a você."
  Feito: `web/js/espelho.js` (árvore de controles em texto com referências, estado, imagem da tela inteira com marcas, ações clicar/digitar/escolher/marcar/rolar/arrastar/tecla/passar com diferença do que mudou), ferramentas MCP `estudio_espelho` e `estudio_interagir`, e HTTP puro `GET /api/espelho`, `GET /api/espelho.png`, `POST /api/espelho`. Testado só com curl, sem o Chrome. Guia em docs/ESPELHO.md.
- [em andamento] 2026-12-19: novos objetivos do usuário:
  1. Tela de boas-vindas no Project Zeztz, só para mostrar e abrir os projetos.
  2. Escolher a pasta na hora de exportar no Render.
  3. Gerador de modelo 3D local integrado (Hunyuan3D 2mini + UniRig): a geração roda dentro do app, com o resultado isolado num visualizador que gira em todos os ângulos.
  4. Monitor de desempenho dentro do app: lista o que está roubando processamento e permite fechar antes de rodar os modelos locais.
  5. Novo showcase "RED PROTOCOL" (roteiro de 19 shots, 4 min, 9:16, 30 fps; referências em Área de Trabalho/RED PROTOCOL), com o gato frajola_rigged.blend como easter egg. Árbitro muito crítico olhando o preview, com comparativos e análise quadro a quadro dos trechos de risco. Chamar o usuário a cada 1 minuto de animação pronta e quando os modelos 3D locais estiverem prontos.
- [feito] 2026-12-19: migrar o projeto inteiro para o SSD (C:\Estudio-3D, junção em D:\Estudio-3D). Itens 1 a 4 acima feitos; gerador testado (drone Scout, 76 s, 4,4 GB VRAM).
- [feito] 2026-12-19: textura do modelo gerado "horrível" (multivista + textura assada 2048, padrão para todos os gerados): melhorar a malha gerada ou testar outro modelo. Foco na animação RED PROTOCOL.
- [planejado] 2026-12-19: movimento a partir de vídeo de referência (usuário manda um vídeo de acrobacia e vira animação no rig), e procurar modelos de movimento 3D (vídeo e texto para movimento).
- [planejado] 2026-12-19: assistente de setup de projeto passo a passo (imagens, texturas, prompt, vídeos de referência), alimentável depois.
- [planejado] 2026-12-19: chat dentro do app para falar com o Claude e ver as ações dele na interface.
- [anotado] 2026-12-19: quando pedir "o que você criou" da UI, mandar as capturas e arquivos crus, sem montar artefato (o usuário vai gerar o layout).
- [planejado] 2026-12-19: ferramentas de textura no app, para o usuário aplicar à mão ou o Claude aplicar depois:
  1. Pintura direto no modelo (pincel, borracha, conta-gotas, camadas) sobre a textura assada.
  2. Projetar uma imagem num ponto do modelo (decalque: logo, número, faixa), com posição, tamanho e giro.
  3. Material PBR por região: selecionar faces ou partes por cor e trocar por metal, tecido, borracha, emissivo.
  4. Refazer a textura de um lado só com uma vista nova, sem gerar a forma de novo.
  5. Limpeza automática: tirar reflexos pintados, igualar tons, remalhar antes do UV para um atlas mais limpo.
  6. Tudo também como comando MCP, para o Claude (ou outro modelo) aplicar texturas pelo espelho.
- [feito] 2026-12-19: RED PROTOCOL iniciado como projeto novo (projetos/red-protocol), Caçada preservada; roteiro em ROTEIRO.md e plano em PRODUCAO.md.
- [feito] 2026-12-19: gerar no gerador local o Operator, o rifle e os drones. Operator com rig automático (rigar.py) e o app importa personagem com esqueleto.
- [em andamento] 2026-12-19: refazer os drones (traseira e textura ruins). Segunda vez da mesma falha, então mudou a abordagem: o que nenhuma vista cobre recebe o tom limpo da peça, sem copiar pixel, e os recortes pequenos são ampliados.
- [feito] 2026-12-19: buscar vídeos de referência de movimento, com filmagem real de fuzil disparando para os trechos de body cam (lista em referencias/movimento/VIDEOS.md; baixar só com aprovação).
- [anotado] 2026-12-19: ver a interface pelo Espelho do app (/api/espelho), não pelas ferramentas do Chrome.
- [feito] 2026-12-19: anotar tudo o que é feito à mão para buscar soluções depois: docs/MANUAL-PARA-AUTOMATIZAR.md (lista viva, atualizar a cada passo manual repetido).

## 2026-12-19 · Cenário mais próximo da referência, com truques de câmera
- Pedido: "trabalhe mais o cenário usando as referências ... use os truques de camera para o cenário parecer maior e mais denso".
- Feito: arena v2 (23 peças). Portal norte com dois arcos partidos, anel, agulha e feixe vermelho; prédios monumentais com H azul; estandartes; aqueduto; colunata em L; fortaleza; ravina; pátio sul; planeta e naves no céu; silhuetas distantes; pedras de primeiro plano; 90k de grama, flores, 70 árvores verdes, 22 vermelhas e 220 arbustos. Luz de entardecer em contraluz e céu roxo. Câmera de teste na margem do lago. Truques anotados em PRODUCAO.md.
- Status: em andamento (falta acabamento: vegetação nas ruínas, mais luzes pequenas, naves melhores).

## 2026-12-19 · Arena em blocos, pedra branca, começar a animar
- Pedido: arena alta com rampa, caminho de pedra e subsolo; construções grandes, com fragmentos, luz e textura certa; construir por câmera em blocos e não como mundo aberto; "melhore apenas a arena e comece a animar"; textura de pedra branca igual à imagem enviada; "faça a arena e seus interiores separados para testar a abordagem por blocos".
- Feito: textura PedraBranca01; blocos arena_exterior e arena_subsolo (gerar-arena-central.mjs) com episódio TESTE; integrados ao mapa. Esboço do minuto 1 em PRODUCAO.md; decupagem-red.js (SH010 a SH050).
- Status: em andamento (animação do minuto 1).

## 2026-12-19 · AO e sombras por modo de render
- Pedido: ambient occlusion no raster; AO, sombra de contato e sombras no path tracing.
- Status: pendente (depois da animação do primeiro trecho).

## 2026-12-19 · Prompt "Refinamento visual e padronização da construção de cenários"
- Pedido: depois do primeiro trecho animado, executar o prompt de 7 etapas. Primeiro ciclo: só diagnóstico, problemas, proposta por etapa, ordem e impactos; esperar aprovação antes de mudar qualquer coisa. Virar regra permanente só após aprovação do resultado final.
- Status: pendente (depois da animação do primeiro trecho).

## 2026-12-19 · Fase 2 e diretriz mestre de criação de mundos
- Pedido: guardar os prompts de cenário como regras futuras (fase 2: reestruturação espacial; diretriz mestre: auditoria da aplicação, documentos A a F e regras no sistema). Executar só depois do minuto 1 e da fase 1; a diretriz mestre "após finalizar tudo", em modo auditoria (nada muda antes da aprovação).
- Feito: textos na íntegra em docs/regras-cenario/ com o índice.
- Status: pendente (na fila).

## 2026-12-19 · Minuto 1 refeito: VFX de drone, fuzil, câmera e malha
- Pedido: "está ruim, refaça"; na pós, aplicar VFX e overlay para simular de verdade a câmera de um drone, com os overlays salvos na pasta do projeto; câmera colada demais quando ele ergue a arma; segura a arma completamente errado; ossos esticam a malha do tronco quando ergue os braços.
- Feito: VFX aceita `overlay` (PNG do projeto) e HUD `drone_recon` com dados vivos (rumo, altitude, gimbal, distância, velocidades, REC); overlay gerado por ferramentas/gerar-overlays.py em vfx/overlays/ (drone-recon.png + overlays.json); SH010 e SH020 com VFX de drone. SH040 virou plano médio pelo lado da arma. Empunhar com `coronha`: coronha apoiada no ombro e cano na linha do alvo. Pesos importados: limpeza da axila (braço deixa de puxar peito e lateral). Fuzil com material grafite uniforme. SH010 tinha ficado de fora da montagem anterior (48 s).
- Status: em andamento (conferindo pose e render).

## Esqueleto do operador refeito (2026-12-19)
- Pedido: "refaça a estrutura de ossos... uma coluna não é uma linha, o osso do pulso termina na mão"; "os ossos estão estourando a malha".
- Causa: juntas achadas por fatias da malha erravam o lugar (pulso 9 cm abaixo, nos dedos; cotovelo 7 cm baixo; quadril largo e baixo).
- Feito: juntas por detecção de pose (MediaPipe) na vista frontal do modelo; template humanoide-completo com 26 ossos (coluna em 3 segmentos, clavícula, dedos, polegar, artelhos); validar_rig.py renderiza as poses de teste.
- Pendente: pesos do tronco ainda vêm da difusão de calor numa malha com braço fundido ao casaco; o estiramento ao erguer os braços não sumiu. Status: em andamento.
