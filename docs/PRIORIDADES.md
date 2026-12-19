# Prioridades: limitações conhecidas do Estúdio

Lista viva. Cada item veio de uma limitação apontada nas conversas com o usuário (2026-12-18).
A ordem é a prioridade de implementação. O status é atualizado conforme o showcase avança.

| # | Limitação | O que resolve | Status |
|---|---|---|---|
| 1 | Esqueleto só humanoide e preso a nomes de ossos | **Módulo Ossos** (estilo Spore): moldes bípede, quadrúpede, cauda, asas; papéis por cadeia (perna, braço, coluna, pescoço, cabeça, cauda, mandíbula); qualquer modelo ganha esqueleto | em andamento (showcase) |
| 2 | Juntas só por edição de posição | Clicar na superfície e a junta ir para o centro do volume; arrastar cadeias; espelhar automático; sugestão de esqueleto pela forma da malha (esqueletização); funcionar com GLB importado | pendente |
| 3 | Pesos por distância falham em corpo orgânico (coxa puxa barriga, dedo puxa dedo) | Pesos geodésicos por voxel, mantendo pincel e checagem de volume | pendente |
| 4 | Andar procedural não planta o pé: flutua 2 cm e desliza para trás | Travamento de pé com IK em todos os membros e marcha calculada pelo corpo | em andamento (showcase) |
| 5 | Sem quadrúpede e sem marchas de animal | Marchas por papel: espreitar, andar, trote, galope, bote, para qualquer número de pernas | em andamento (showcase) |
| 6 | Sem movimento secundário | Molas em cauda, cabos, antenas e mochilas | em andamento (showcase) |
| 7 | Sem andar machucado | Manco assimétrico, mão no flanco, respiração, tropeço | em andamento (showcase) |
| 8 | Controles de animador básicos | Alças de IK com direção de joelho e cotovelo, troca FK/IK, limites de rotação por junta | feito 2026-12-19: trilhas `inst.ik:cadeia` (alvo, polo, peso), alças no viewport com prévia ao vivo, IK com vetor de polo livre (`ikPolo`), limites visíveis no osso |
| 9 | IK só de pernas | IK de braços e segurar objeto | feito para a arma: `empunhar` (objeto no referencial do corpo) + mãos por IK; falta grip declarado no asset |
| 10 | Formato fixo 16:9 | Proporção do projeto (vertical 9:16, quadrado etc.) na câmera, moldura e render | em andamento (showcase) |
| 11 | Céu liso | Nuvens volumétricas por raymarching no céu (camada 3D, sombra do sol, vento); falta: mais passos no render final para tirar o grão e nuvem iluminando a cena (sombra das nuvens no chão) | feito (refinar) |
| 12 | Sem scatter | Grama e pedras instanciadas com vento, por área e densidade | em andamento (showcase) |
| 13 | Sem partículas e VFX | Sistema de partículas: chuva, poeira, faíscas, fumaça; feixe de energia, flash, onda de choque, tremor de câmera | em andamento (showcase) |
| 14 | Sem correção de cor | Grade de cor por shot (contraste, temperatura, saturação, vinheta, grão de filme) | em andamento (showcase) |
| 15 | Sem pelo ou cabelo | Sistema de fios (cards ou shells) | pendente; contornado com design blindado |
| 16 | Rosto humano realista fraco | Escultura facial e blend shapes | pendente; contornado com capacete |
| 17 | Biblioteca sem sons orgânicos (rosnado, respiração, trovão, chuva) | Busca no Freesound (CC0) e geração local no Assistente (Stable Audio) | em andamento (showcase) |
| 18 | Música só por arquivo | Geração de trilha pelo Assistente (ACE-Step) e mixagem de várias trilhas por shot | em andamento (showcase) |
| 19 | Sem física | **Motor de física** com Rapier (Rust/WASM, local): colisores das receitas, fratura, explosões, ragdoll pelo esqueleto, simulação gravada em keyframes, impactos viram eventos de som | base feita 2026-12-19: Rapier WASM, corpos rígidos, colisores do cenário, explosões, simulação gravada em keys, sons de impacto; faltam ragdoll e fratura |
| 20 | Path tracing não testado a fundo; sem névoa volumétrica nele | Teste completo e volumetria | pendente (adiado a pedido) |
| 21 | Ajudantes somem com profundidade de campo ligada (limite do WebGPU) | Compor ajudantes num passe próprio | feito 2026-12-19: passe de ajudantes dentro do pipeline de pós, composto depois da graduação e do VFX (sem grade) |
| 22 | SDF e marching cubes na modelagem | Formas orgânicas fundidas (músculos, rochas) | pendente |
| 23 | Golden frames por asset | Comparação automática entre versões | pendente |
