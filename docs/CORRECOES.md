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
