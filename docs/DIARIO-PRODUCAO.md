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
| 13 | 2026-12-18 | Path tracing: tudo some da tela | em investigação | aberto | |
| 14 | 2026-12-18 | Cenário cru; referência da arena ignorada | Processo: montei o campo antes do set e mostrei sem comparar com a referência | aberto: refazendo a arena pelo kit da referência | Portão de referência: antes de mostrar, checklist peça a peça contra a imagem e quadro lado a lado |
| 15 | 2026-12-18 | Grama parece espetos pretos | Lâminas finas demais, base muito escura, normais retas (sem luz de translucidez) | aberto | Grama com cartões texturizados (alpha), cor pela base do terreno, translucidez |
| 16 | 2026-12-18 | Nuvens volumétricas com grão no viewport | 40 passos de raymarching com jitter | contornado | Acúmulo temporal no viewport e mais passos no render final |
