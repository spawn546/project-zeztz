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
