# Diário de produção: erros, dificuldades e melhorias

Registro contínuo do que deu errado ou foi difícil ao produzir com o estúdio (showcase "Caçada"), com causa,
correção aplicada e melhoria sugerida para o produto. Itens com melhoria pendente também entram em PRIORIDADES.md.

Status: **corrigido** · **contornado** (funciona, mas a causa de produto continua) · **aberto**

| # | Data | O que aconteceu | Causa | Status e correção | Melhoria sugerida |
|---|---|---|---|---|---|
| 1 | 2026-12-18 | Kenney recusava downloads (403) | Bloqueio de cliente sem navegador | contornado: User-Agent de navegador | Baixador de bibliotecas com fontes e checagem de licença na própria aplicação |
| 2 | 2026-12-18 | Freesound: Chrome passou a bloquear downloads automáticos | Proteção do Chrome contra downloads em série | contornado: prévia HQ pelo CDN depois de checar CC0 na página | Chave de API do Freesound guardada no projeto (o usuário não achou onde gerar: documentar o caminho) |
| 3 | 2026-12-18 | Trilhas do Assistente somem perto dos 47 s | ACE-Step não segue o pedido de "crescendo no fim" | aberto: usar o trecho forte (20 a 45 s) da v3 | Ferramenta de edição musical no estúdio: cortar, emendar, laço e crescendo por envelope |
| 4 | 2026-12-18 | Céu com riscos diagonais que pareciam chuva | Hash de ruído alimentado por função linear de x e y (vira linhas) | corrigido: semente por pixel inteiro / direção quantizada | Biblioteca interna de ruído testada (um só lugar) em vez de hashes avulsos por shader |
| 5 | 2026-12-18 | Montanhas viravam parede cinza lisa | Densidade de névoa pensada em outra escala; 0.006 já apagava tudo acima de 300 m | corrigido: 0.0005 | Névoa em "visibilidade em metros" (mais intuitivo) e prévia do valor na interface |
| 6 | 2026-12-18 | Visão livre só mostrava fundo cinza; zoom "lento" | Enquadrar contava céu (1.500 m), chuva e serra: câmera foi para 135 km | corrigido: Enquadrar ignora atmosfera e fundos, limite de distância | Botão "voltar para a cena" sempre visível; teste automático de enquadramento |
| 7 | 2026-12-18 | Enquadrar colocava a câmera embaixo do chão | Herdava a direção da câmera anterior | corrigido: elevação mínima | |
| 8 | 2026-12-18 | Terreno de 420 m aparecia com 9 m | Parâmetro de ruído chamado "escala", que o motor usa para escalar o objeto | corrigido: renomeado para "frequencia" | Validador de receita com esquema por tipo: avisar parâmetro desconhecido ou em conflito |
| 9 | 2026-12-18 | Navegação ruim no viewport | Só órbita; sem voo | corrigido: modo voo WASD (botão no canto, V), zoom no cursor, órbita mais responsiva | Atalho de velocidade, marcadores de posição de câmera salvos |
| 10 | 2026-12-18 | Extração das texturas falhou | tar do Git Bash lê "D:" como servidor remoto | corrigido: tar do Windows | Baixadores não dependerem de ferramentas do sistema (descompactar em Rust no servidor) |
| 11 | 2026-12-18 | Terreno sumiu com texturas | Limite de 16 texturas por shader no WebGPU (5 camadas x 3 mapas + sombras) | corrigido: terreno só com cor e normal | Atlas/array de texturas para camadas de terreno; contar texturas antes de compilar e avisar |
| 12 | 2026-12-18 | Path tracer quebrava (erros de compute) | Material do céu usava coordenada de tela, que não existe no compute | corrigido: semente pela direção | Materiais de atmosfera fora do path tracer ou versão própria para ele |
| 13 | 2026-12-18 | Path tracing: tudo some da tela, depois imagem "de cabeça para baixo" e escura | (a) materiais de nós (triplanar, terreno, grama) sem contexto no compilador do path tracer; (b) textura do céu com flipY, que o path tracer lê invertida: luz vinha do chão | corrigido e verificado (128 amostras, imagem certa): substitutos clássicos com a cor média da textura, céu/chuva fora, ambiente sem flip só no path | Teste automático raster x path do mesmo quadro (diferença de luminância) a cada mudança de motor |
| 14 | 2026-12-18 | Cenário cru; referência da arena ignorada | Processo: montei o campo antes do set e mostrei sem comparar com a referência | aberto: refazendo a arena pelo kit da referência | Portão de referência: antes de mostrar, checklist peça a peça contra a imagem e quadro lado a lado |
| 15 | 2026-12-18 | Grama parece espetos pretos | Lâminas finas demais, base muito escura, normais retas (sem luz de translucidez) | aberto | Grama com cartões texturizados (alpha), cor pela base do terreno, translucidez |
| 16 | 2026-12-18 | Nuvens volumétricas com grão no viewport | 40 passos de raymarching com jitter | contornado | Acúmulo temporal no viewport e mais passos no render final |
| 17 | 2026-12-18 | Viewport preto pela câmera do shot | Nó de pós referenciava a própria variável que estava sendo redefinida (recursão infinita) | corrigido | Lint de grafo TSL: detectar ciclo antes de compilar |
| 18 | 2026-12-18 | Nuvens não apareciam pela câmera do shot | Perspectiva aérea forte demais apagava nuvens a 3 a 5 km (olhar quase horizontal) | corrigido: névoa aérea mais leve, base das nuvens a 90 m | Prévia de nuvens com 3 câmeras padrão (horizonte, 30°, zênite) ao ajustar |
| 19 | 2026-12-18 | Montanhas novas cobriam o quadro inteiro | Multiplicadores do ruído de cristas somados passaram de 1.4x a altura pedida | corrigido: altura 140 | "altura" deve ser o pico real: normalizar o ruído pelo máximo |
| 20 | 2026-12-18 | Depuração das nuvens custou várias rodadas | Convenções de eixo vertical diferentes entre screenUV, textura de profundidade e NDC no WebGPU | corrigido | Modo de depuração no estúdio: ver canais (profundidade, transmitância, direção) sem editar código |
| 21 | 2026-12-18 | Montanhas sem neve visível | Snow015 é "neve sobre grama", escura | contornado: cor da neve puxada para o branco | Baixar textura de neve limpa; prévia das camadas do terreno isoladas |
| 22 | 2026-12-18 | Aviso de console antigo confundia o diagnóstico | Console do Chrome mantém erros entre recargas | contornado: limpar antes de testar | Painel de erros do próprio estúdio com hora e recarga |
| 23 | 2026-12-18 | Listras de perigo somem no path tracing | Substituto clássico usa uma cor só | aberto | Assar listras numa CanvasTexture para o substituto |
| 24 | 2026-12-18 | Cartões de galho das árvores parecem chapados vistos de baixo | Copa feita de planos cruzados | aberto | Variante de copa com mais cartões e normais por cartão; LOD por distância |
| 25 | 2026-12-18 | Montar a arena peça por peça seria inviável | Não havia composição de receitas | resolvido: passo "incluir" + gerador do kit (ferramentas/gerar-set.mjs) | Paleta de kits na interface para arrastar módulos |

## 26. Subdivisão gerava NaN e derrubava toda peça texturizada (corrigido)
Índice novo da aresta era `nv + extras.length` em vez de `/2`. O erro era engolido pelo `construir`, então a arena sumia e parecia bug do path tracer. **Melhoria sugerida:** mostrar os `erros` de construção no Outliner/HUD (peça com ícone de alerta) em vez de falhar em silêncio.

## 27. Tesselação estourou para 53 M de triângulos (corrigido)
Peças finas de metal (pilar, corrimão) subdividiam até o teto porque o critério era só "maior aresta". Agora: pula se a amplitude < 5 mm, orçamento por área (2·área/alvo²) e para ao passar do orçamento. Cena voltou a ~6 M.

## 28. Cache do navegador servindo JS velho
`location.reload()` não basta; usar recarga forçada (ctrl+shift+r). **Melhoria sugerida:** o servidor Rust mandar `Cache-Control: no-store` para /js em modo desenvolvimento.

## 29. Personagens v1 muito abaixo da referência
Placas planas posicionadas à mão não assentavam no corpo (flutuavam ou sumiam dentro do loft) e o mesmo erro se repetiu várias vezes. **Mudança estrutural:** primitiva `casca` (recorte da superfície do próprio loft com espessura, chanfro, cantos cortados e facetas), além de `placa` (contorno extrudado com chanfro e curvatura), `loft` (seções superelípticas ao longo de spline) e `feixe` (fibras musculares em fuso). O tigre v2 usa a mesma superfície para o núcleo muscular e para a armadura, então o encaixe é exato.

## 30. Olhos do tigre enterrados na própria cabeça
O canto da superelipse jogava os olhos para o topo e o focinho e a primeira ruga os cobriam (confirmado com Box3). **Lição:** peça de rosto se posiciona pela superfície e se valida por oclusão a partir da câmera, não só por coordenada. **Melhoria sugerida:** checagem automática "peça visível de frente/3-4" no validador.

## 31. Navegação travava perto dos objetos
O zoom do OrbitControls é proporcional à distância até o alvo da órbita, não até o que está sob o cursor; perto do tigre com o alvo longe, cada passo pulava metros, e o voo começava rápido demais. **Correção:** navegacao.js com profundidade real (raycast nas malhas + marcha analítica no terreno, que tem 1,3 M de triângulos e custava 200 ms por raio).

## 32. Render a 17 s por quadro: recompilação de todos os materiais
Ligar/desligar luzes (`visible`) muda a contagem de luzes e recompila todos os pipelines; o relâmpago e o feixe faziam isso a cada quadro. Também alternar câmera do viewport ↔ câmera do shot em cada captura liga e desliga o pós-processo. **Correção:** luzes de efeito sempre presentes com intensidade 0; câmera do shot fixa durante o job. **Restante:** `canvas.toBlob` em PNG custa ~1 s a 720p. **Melhoria sugerida:** ler os pixels pela GPU e mandar RGBA cru para o servidor codificar (Rust/ffmpeg via pipe).

## 33. Desaceleração que nunca chega a zero
Rampa de velocidade em função da distância (v → 0 quando s → alvo) é um paradoxo de Zenão: o tigre nunca chegava ao ponto do rugido. **Correção:** velocidade mínima na aproximação. **Lição:** simular sempre com piso de velocidade.

34. **Render com travadas de minutos a cada ~11 quadros** (2026-12-19). Três causas somadas: (a) cada material compilava na primeira vez que entrava em quadro; (b) o canvas era redimensionado para a resolução do render e de volta para o viewport a cada quadro, realocando todos os alvos do pós-processo; (c) o laço do viewport redesenhava junto com a captura. Correções: `cena.aquecer()` compila tudo do shot antes do primeiro quadro (objetos ocultos e fora de quadro incluídos, luzes intocadas), `capturar({ manter: true })` fixa o tamanho durante o job, o laço para enquanto o render roda, e as instâncias são reaproveitadas entre shots com os mesmos assets. Resultado: de ~2 s por quadro com pausas de 2 min para 0,1 s por quadro nos shots secos (720p). Melhoria sugerida: aquecer também os materiais molhados e os efeitos antes da chuva começar, em vez de no primeiro shot que tem chuva.
35. **Arena lavada de cinza** no rascunho: o céu de tempestade iluminava tanto quanto os refletores e os neons sumiam. Criado o rig `luzes/tempestade_noite` (céu fraco) e céu/névoa escuros só nos shots da arena. Melhoria sugerida: o rig de luz acompanhar a chave de chuva por interpolação, sem precisar de outro rig.
36. **Cancelar render parava de funcionar** ao sair e voltar da área (variável local). Agora mora no estado, e o loop antigo enxerga.
37. **Preview lento: medir antes de otimizar** (2026-12-19). A intuição apontava sombras e pós-processamento; a medição mostrou três causas na CPU: molas da marcha com custo quadrático (54 ms por quadro no fim do shot), 1.913 malhas separadas (milhares de chamadas de desenho com 3 sombras) e um raio sem BVH na consulta de chão dos respingos (10 ms por consulta, 5 s de travada ao tocar). A GPU estava ociosa boa parte do tempo. Também: desligar sombras para medir recompila todos os materiais e congela o Chrome por dezenas de segundos; medir só com coisas que não mudam o conjunto de luzes. Melhoria sugerida: um painel de desempenho no estúdio (ms de animação, desenho e GPU, malhas e chamadas) para enxergar isso sem console.
38. **"CUDA cores" no navegador**: o WebGPU já roda nos núcleos de sombreamento da RTX (são os mesmos núcleos CUDA), mas a API CUDA não existe no navegador. O uso direto da NVIDIA fora dos shaders é o NVENC na codificação do vídeo. VBR/CQ do NVENC subcodifica chuva e grão (SSIM 0,885 contra 0,962 do x264); QP fixo 17 empata em qualidade e tamanho. Melhoria sugerida: path tracer final nativo em Rust (wgpu) para usar a placa sem o limite do navegador.
