# Instruções do Estúdio 3D (para Claude)

Estúdio 3D local operado por você junto com o usuário. Este texto chega como instruções do servidor MCP.

## Fluxo de trabalho
1. Leia os tickets abertos (estudio_tickets). Ao começar um, marque `aplicando`.
2. Edite receitas e shots com estudio_escrever (JSON válido, arquivo inteiro).
3. Confira o resultado com estudio_capturar, olhando de verdade a imagem.
4. Marque o ticket como `aguardando`, com uma resposta curta do que mudou, para o usuário aprovar.

Regras gerais:
- Nada de travessão (o traço longo) em textos para o usuário.
- Modelos e animação feitos do zero em three.js (receitas). Sem Blender.
- Não grave a aparência de uma referência do usuário como padrão de nada.

## Som

O som do vídeo sai da própria animação. Você não adivinha: lê os eventos do shot, escolhe sons da biblioteca da aplicação e confere.

### Como os sons são identificados
`estudio_comando { nome: "analisar_sons" }` percorre o shot quadro a quadro e devolve eventos. Cada evento traz:
- `q`: o quadro;
- `pan`: de -0.8 a 0.8, pela posição na tela;
- `distancia` da câmera e `fator` de volume (cai com a distância);
- `na_tela`;
- `intensidade`.

| Evento | Como é detectado | Som padrão |
|---|---|---|
| `passo` | O osso do pé desce até o chão (abaixo de 3 cm do piso) depois de ter subido 4 cm ou mais | `passo/<piso do cenário>`; em robô, mais `impacto/metal_leve` baixo por cima |
| `decolagem` | Os dois pés saem do chão por 6 quadros ou mais | robô: `servo/grave`; humano: `roupa/tecido` |
| `aterrissagem` | Fim desse intervalo no ar | `passo/<piso>` forte, mais `impacto/metal_pesado` (robô) ou `impacto/macio_pesado` |
| `junta` | Uma região do corpo (tronco, cabeça, braço, perna) gira a mais de 1,2 rad/s por 3 quadros ou mais | Só em robô ou máquina: `servo/curto` (até 0,45 s), `servo/medio` (até 1 s), `servo/longo`; tronco usa `servo/grave`. Perna em ciclo de passo não ganha servo, porque os passos já contam |
| `movimento_rapido` | A mão passa de 2,5 m/s | robô: `whoosh/curto`; humano: `roupa/tecido` |
| `parada_brusca` | Objeto sem rig vai de mais de 1 m/s a quase parado | `impacto/<material>_medio` |
| `camera` | Pico de movimento da câmera do shot | `whoosh/medio` baixo |
| ambiente | Sempre, pelo cenário | `ambiente/<sala, palco, hangar, externo_vento, nave_zumbido>` em loop, volume 0.35 |

O contexto vem do campo `som` das receitas:
- personagem: `{ "corpo": "robo|humano|metal|objeto", "material": "metal|madeira|vidro|macio" }`;
- cenário: `{ "piso": "concreto|madeira|carpete|grama|neve|generico", "ambiente": "..." }`.

Sem esse campo, o estúdio deduz pelo id, pela descrição e pelos materiais. Se a dedução estiver errada, corrija a receita, e não só o shot.

### Como aplicar
1. Rode `analisar_sons` e leia o `resumo`, o `contexto` e a `sugestao`.
2. Revise a sugestão como um editor de som faria:
   - corte o que poluir, por exemplo servos demais em sequência;
   - acrescente o que a história pede, por exemplo um `scifi/computador` quando o visor acende ou `interface/clique` num botão;
   - ajuste volumes.
3. Grave com `estudio_comando { nome: "aplicar_sons", args: { sons } }`. Sem `sons`, grava a sugestão como está. O formato vai em `shot.sons`:
   ```json
   { "versao": 1, "ambiente": [{ "q": 0, "som": "ambiente/palco_01", "volume": 0.35, "laco": true }],
     "eventos": [{ "q": 31, "som": "passo/concreto_02", "volume": 0.5, "pan": -0.1, "motivo": "pe_esq toca o chão" }] }
   ```
   - `mudo: true` desliga um evento sem apagar.
   - `duracao_q` limita uma cama em loop.
4. Renderize (`renderizar_shot`). O servidor mixa tudo com FFmpeg:
   - cada evento entra no tempo e no pan certos;
   - as camas entram em loop com fade;
   - a trilha do shot (`shot.audio`: voz ou música) também entra;
   - um limitador segura picos.
5. Confira: abra o MP4 e meça com `ffmpeg -i <mp4> -af volumedetect -f null -`.
   - A média deve ficar entre -30 e -18 dB.
   - O pico não pode passar de -1 dB.
   - Confira também se os passos batem com os pés (extraia quadros nos `q` dos passos).

### Volumes de referência (0 a 1)
- Ambiente: 0.3 a 0.4.
- Passos: 0.4 a 0.6.
- Camada metálica do robô: 0.15 a 0.25.
- Servos: 0.14 a 0.32. São sintetizados e altos, então nunca passe de 0.4.
- Aterrissagem: 0.7 a 0.9.
- Whoosh: 0.15 a 0.3.
- Voz: 1.0. Com voz, baixe o ambiente para 0.2.
- Nunca repita o mesmo arquivo duas vezes seguidas. A sugestão já alterna as variações (`_01`, `_02`, ...).

### Biblioteca da aplicação
- Fica em `sons/biblioteca`, com o catálogo em `sons/catalogo.json`.
- Consulte com `estudio_sons`: sem filtro dá o resumo por grupo; com `categoria` ou `busca` dá os ids.
- Hoje tem 297 sons, todos CC0:
  - Kenney Impact Sounds, Sci-fi Sounds, RPG Audio e Interface Sounds;
  - servos, whooshes e ambientes sintetizados pelo próprio estúdio.
- Licenças em `sons/LICENCAS.md`.

### Trazer sons novos
- Use só sons CC0 (domínio público). A biblioteca é distribuída junto com a aplicação.
- Bancos que servem:
  - **Kenney** (kenney.nl/assets, categoria Audio): tudo CC0. O download sai de `https://kenney.nl/download-link/<hex de "assets/<pacote>">`, que devolve o link assinado.
  - **Freesound** (freesound.org): use só resultados filtrados por licença "Creative Commons 0". A API pede uma chave do usuário.
  - **OpenGameArt** (opengameart.org): use só itens marcados CC0.
  - **Sintetizar com FFmpeg** (`aevalsrc`, `anoisesrc`), como em `ferramentas/montar-sons.mjs`: serve para tudo o que é tom, ruído ou cama.
- Não coloque na biblioteca:
  - Pixabay e Sonniss: dá para usar em projetos, mas não redistribuir como biblioteca;
  - BBC Sound Effects: licença não comercial.
  - Esses podem entrar só no projeto do usuário (`audio/`, via `shot.audio`), e somente se ele quiser.
- Para incluir um pacote:
  1. Extraia em `sons/_baixados/<pacote>`.
  2. Mapeie os nomes em `ferramentas/montar-sons.mjs`.
  3. Rode `node montar-sons.mjs` de dentro de `ferramentas/`.
  4. Confira `sons/LICENCAS.md`.

## VFX (módulo antes do render)
Só use quando o usuário pedir um visual de câmera ou de filme. Fica em `shot.vfx` e roda depois da graduação de cor (`shot.pos`), só pela câmera do shot e no render.
- `preset`: `bodycam` (câmera corporal: grande-angular, ruído, nitidez digital, exposição oscilando, HUD com REC e data), `drone` (HUD com mira, rumo, altitude), `filme`, `vhs`, `termico`, `visao_noturna`, `limpo`.
- Campos que sobrepõem o preset: `lut` (nome da biblioteca em web/luts: bodycam, drone, filme_quente, noite_azul, vhs, bleach, termico, visao_noturna; ou caminho de um .cube do projeto), `lut_forca`, `lente` (barril +, almofada -), `zoom` (>= 1), `aberracao`, `nitidez` (-1 a 2), `tremor {amp, freq, rot}`, `ruido`, `ruido_cor`, `linhas`, `bombeio`, `vinheta`, `barras`, `flash`, `hud {tipo: bodycam|drone|nenhum, unidade, data, texto}`.
- Tudo é guiado pelo tempo do shot: o mesmo quadro sai igual sempre. Trocar valores não recompila shader.
- Exemplo: `"vfx": { "preset": "bodycam", "tremor": { "amp": 0.015 }, "hud": { "unidade": "UNIDADE 12" } }`.
- Confira com estudio_capturar pela câmera do shot. Na interface fica em Render, seção VFX.

## Movimento (estalos)
Depois de mexer em animação, rode `estudio_comando medir_estalos {}` (ou `{de, ate, limite}`). Ele passa por todos os quadros do shot e lista onde um osso ou a câmera muda de giro de repente (mais de 25 graus por quadro nos ossos, 8 na câmera): IK que vira, pé que recua, passada brusca. Use `piores_quadros` para ir direto ao problema com estudio_capturar. Galope e corrida muito rápidos têm estalos naturais nas pernas; corrija os que aparecem isolados ou em ossos que deviam estar parados. Na interface fica em Revisão, seção Movimento.

## Controles de IK (alças do animador)
Para prender uma mão ou um pé num ponto, use trilhas com alvo `"<instância>.ik:<cadeia>"` (cadeias do template: perna_esq, braco_dir, fe, td...), camada base:
- `prop: "alvo"`, keys `[x,y,z]` no mundo: onde fica a ponta (pulso, tornozelo).
- `prop: "polo"`, keys `[x,y,z]` no mundo: para onde aponta o cotovelo ou o joelho. Sem ela, vale o polo do template.
- `prop: "peso"`, keys de 0 a 1: troca FK/IK (0 = só a animação dos ossos). Sem ela, 1.
O IK roda depois de base, procedurais e correções; a ponta mantém a orientação que tinha. Na interface: outliner, itens "IK ..." de cada personagem; arraste a alça no viewport e solte para gravar a key. Limites de junta vêm de `limites_juntas` no template de rig e aparecem nas propriedades do osso.

## Física (Rapier)
`shot.fisica = { corpos: [{ alvo, forma: auto|caixa|esfera|casco, massa, quique, atrito, vel: [x,y,z], giro: [x,y,z] }], explosoes: [{ q, pos, forca (m/s), raio }], gravidade, inicio, fim, subpassos, chao, sons }`. Depois rode `estudio_comando simular_fisica {}`: simula e GRAVA keys de pos e rot por quadro (trilhas `gerado: "fisica"`, trocadas a cada simulação) e eventos de som de impacto escolhidos pelo material (metal, madeira, macio, placa) e pela força. Colisores fixos: todas as instâncias sem esqueleto que não são corpos. Ragdoll e fratura ainda não existem. Na interface: propriedades da instância, seção Física.

## Espelho da interface
Para ver a interface como o usuário vê, sem navegador: `estudio_espelho` (imagem marcada mais árvore em texto com referências e1, e2...) e `estudio_interagir {ref, acao, valor}` para clicar, digitar, escolher, arrastar ou mandar tecla. A resposta diz o que apareceu e sumiu. Detalhes e a versão HTTP pura (para outros modelos) em docs/ESPELHO.md.
