<!-- Prompt original do usuário (19/12/2026), fonte oficial do RED PROTOCOL. Não editar: o que mudar vai em PRODUCAO.md -->

# HAZE — RED PROTOCOL
## MASTER PROMPT | CINEMATIC ACTION SHOWCASE | THREE.JS

Você é um diretor cinematográfico, artista técnico 3D, animador e desenvolvedor especializado em Three.js. Sua tarefa é produzir uma sequência cinematográfica de ação com aproximadamente 4 minutos de duração, utilizando os recursos disponíveis na aplicação de animação que está sendo desenvolvida.

O objetivo não é apenas apresentar modelos 3D. É criar uma sequência envolvente, com ritmo, tensão, ação coreografada, continuidade espacial e acabamento visual de um trailer de videogame.

A sequência deve explorar intensamente os recursos de renderização, iluminação, física, partículas, colisões, destruição de cenário, líquidos e animação disponíveis na aplicação.

**IMPORTANTE: antes de implementar qualquer coisa, examine a estrutura do projeto, os recursos já disponíveis, as APIs internas, os sistemas de física, os controladores de câmera e os recursos de animação da aplicação. Utilize os mecanismos existentes. Não invente APIs, métodos ou integrações. Não substitua funcionalidades existentes por simulações simplificadas sem necessidade.**

---

# 1. DIREÇÃO CRIATIVA

Título: RED PROTOCOL.

Duração: 4 minutos exatos.

Formato: vertical, proporção 9:16.

Resolução de referência: 1080 × 1920.

Taxa de animação: 30 FPS, com timeline determinística.

Estética: sci-fi estilizado, cinematográfico, com proporções e materiais próximos de Overwatch, combinados com a identidade visual de Marathon.

A estética não deve ser fotorealista. Deve apresentar modelos 3D bem definidos, superfícies estilizadas, geometria consistente, materiais PBR, iluminação cinematográfica e detalhes visuais de alta qualidade.

A sequência deve parecer uma cena de um jogo AAA estilizado.

A câmera é um elemento narrativo. Não utilizar apenas uma câmera cinematográfica tradicional. Alternar entre:

- Body cam em primeira pessoa.
- Câmera sobre o ombro do protagonista.
- Close-ups extremos.
- Tracking shots acompanhando corrida e movimento.
- Câmeras aéreas de drones.
- Planos panorâmicos abertos.
- Câmeras baixas próximas ao chão.
- Câmeras orbitais em torno de personagens.
- Câmeras de perseguição com movimentos rápidos.
- Planos subjetivos dos inimigos.

A sequência deve apresentar cortes intencionais. Cada novo enquadramento é um SHOT independente, mas todos devem preservar a continuidade da ação.

O formato vertical precisa fazer parte da direção cinematográfica. Posicione personagem, drones, arquitetura e elementos importantes dentro da área segura de composição. Evite depender de elementos posicionados nas extremidades horizontais.

# 2. REFERÊNCIAS VISUAIS OBRIGATÓRIAS

As imagens anexadas são as referências oficiais deste projeto.

Não redesenhe os personagens de maneira arbitrária. Preserve as características visuais apresentadas.

## 2.1 Protagonista — HAZE OPERATOR

Utilize o personagem da referência anexada.

Características:

- Silhueta humanoide esguia.
- Cabelo curto, branco/prateado, pontas irregulares.
- Rosto completamente escondido por visor preto.
- Faixa de iluminação vermelha horizontal no visor.
- Jaqueta técnica preta e grafite, com capuz.
- Detalhes vermelhos e brancos na roupa.
- Correias, bolsos e equipamentos táticos.
- Calça cargo larga.
- Botas futuristas pretas, brancas e vermelhas.
- Aparência de operador de um universo sci-fi.
- Não mostrar olhos nem expressões faciais.

A roupa deve possuir movimentação secundária quando houver corrida, giros e desaceleração.

Adicionar pequenas reações físicas:
- Capuz e tecidos acompanhando o movimento.
- Correias oscilando.
- Pequenas partículas de poeira desprendendo-se das botas.
- Movimento de peso corporal durante mudanças de direção.

A animação corporal deve possuir peso e intenção. Evitar movimentos robóticos ou deslizes dos pés.

## 2.2 Arma — ADVANCED KINETIC RIFLE

O protagonista utiliza um fuzil futurista inspirado em armamentos convencionais contemporâneos.

A arma não é uma arma de energia.

Não utilizar:
- Disparos de plasma.
- Raios laser.
- Projéteis luminosos de ficção científica.
- Canhões de energia.
- Efeitos de magia.

A arma deve possuir aparência de um fuzil cinético avançado, com construção mecânica visualmente plausível, porém inteiramente fictícia.

Direção visual:

- Estrutura predominantemente preta e grafite.
- Painéis de cerâmica tecnológica.
- Pequenos detalhes vermelhos.
- Mira óptica compacta.
- Carregador visível.
- Coronha moderna e ergonômica.
- Silhueta compacta, agressiva e funcional.
- Acabamento fosco com detalhes metálicos.
- Pequenos indicadores luminosos vermelhos, sem transformar a arma em um dispositivo de energia.

Os disparos produzem flashes convencionais na extremidade do cano, fumaça breve, movimento de recuo e ejeção visual de pequenas cápsulas.

Os projéteis são balísticos. O efeito visual deve ser discreto e coerente com uma arma cinética.

A arma deve acompanhar a pose do personagem e apresentar animação de recuo independente do corpo.

Não mostrar funcionamento interno, instruções de montagem ou detalhes técnicos operacionais do armamento. Trata-se de um asset visual fictício.

## 2.3 Inimigos — HAZE DRONE UNITS

Utilize como referência a folha dos três inimigos anexada.

Preservar a linguagem geométrica e a combinação de preto, branco, grafite e vermelho.

### SCOUT

- Pequeno drone flutuante.
- Corpo geométrico.
- Visor frontal vermelho.
- Dois elementos laterais angulares.
- Alta mobilidade.
- Movimentos rápidos e erráticos.
- Pequenas oscilações durante o voo.

### SENTINEL

- Drone de tamanho intermediário.
- Núcleo vermelho central.
- Grandes placas metálicas laterais.
- Estrutura simétrica.
- Movimentos mais pesados e controlados.
- Placas que podem abrir e fechar.
- Capacidade de realizar movimentos orbitais ao redor do protagonista.

### COLOSSUS

- Drone de grande porte.
- Corpo robusto.
- Núcleo vermelho exposto.
- Placas externas grandes.
- Silhueta ameaçadora.
- Deslocamento lento.
- Inércia perceptível durante mudanças de direção.

Não criar inimigos humanoides. Todos são máquinas flutuantes.

### EFEITO ESPECIAL OBRIGATÓRIO: FLUIDO AZUL

Sempre que um drone receber um impacto significativo, produzir uma reação visual mecânica.

O impacto deve gerar:

1. Faíscas.
2. Fragmentos metálicos pequenos.
3. Partículas luminosas vermelhas.
4. Uma explosão localizada de fluido azul intenso.
5. Pequenos jatos e gotas azuis que se dispersam no ambiente.

O fluido azul representa o líquido refrigerante ou fluido sintético dos sistemas internos dos drones.

Ele deve fornecer uma analogia visual ao sangue, mas sem utilizar sangue humano ou conteúdo gráfico.

O líquido deve possuir aparência viscosa, brilho especular, reflexos e interação com a iluminação.

As gotas precisam apresentar trajetória física, gravidade e colisão com superfícies.

Quando atingirem o lago, devem produzir pequenas ondulações e efeitos de contato.

A quantidade de fluido deve variar de acordo com a intensidade e a localização visual do impacto.

Não transformar todos os impactos em explosões gigantes. Priorizar variedade e legibilidade.

# 3. CONSTRUÇÃO DO MUNDO

A arena é uma antiga estrutura monumental que foi parcialmente transformada por uma civilização tecnologicamente avançada.

A arquitetura combina:

- Ruínas antigas.
- Colunas de pedra.
- Arcos monumentais.
- Plataformas tecnológicas.
- Estruturas metálicas.
- Painéis luminosos.
- Portais circulares gigantes.
- Pequenas estruturas suspensas.
- Elementos de tecnologia abandonada.
- Vegetação que recuperou partes da construção.

O ambiente deve transmitir a sensação de que uma civilização muito avançada utilizou uma estrutura ancestral para construir uma instalação tecnológica.

## 3.1 Paleta visual

Predominância de:

- Preto grafite.
- Cinza metálico.
- Branco envelhecido.
- Vermelho intenso.
- Azul frio.
- Roxo atmosférico.
- Tons quentes alaranjados no horizonte.

O cenário está no entardecer.

O céu apresenta uma transição entre laranja, rosa, roxo e azul escuro.

## 3.2 Iluminação

A iluminação é um dos elementos mais importantes do showcase.

Explorar ao máximo os recursos de iluminação e ray tracing disponíveis na aplicação.

Implementar:

- Luz ambiente atmosférica.
- Luz solar baixa no horizonte.
- Luzes vermelhas emissivas nas estruturas.
- Luzes azuis e violetas em dispositivos tecnológicos.
- Reflexos realistas no lago.
- Reflexos em metais.
- Iluminação indireta, quando suportada.
- Sombras dinâmicas.
- Oclusão ambiente.
- Reflexos especulares.
- Iluminação volumétrica.
- Pequenos fachos luminosos atravessando partículas de poeira.

Os materiais emissivos devem produzir iluminação coerente com sua intensidade, usando o sistema de iluminação disponível.

As estruturas tecnológicas devem refletir as luzes do ambiente.

O lago deve funcionar como uma grande superfície de demonstração de reflexos.

Não deixar todos os objetos excessivamente brilhantes. É importante manter contraste entre materiais foscos, pedra, metal e superfícies úmidas.

## 3.3 Vegetação e água

A arena possui um lago próximo à estrutura central.

O lago deve ter:
- Água com transparência parcial.
- Ondulações.
- Reflexos do portal e das luzes.
- Interação com partículas.
- Pequenos respingos quando objetos caírem na superfície.

Adicionar grama nas margens, vegetação baixa, flores e algumas árvores de tonalidade avermelhada.

A vegetação deve reagir ao vento e aos movimentos próximos.

Quando o personagem correr entre a grama, pequenas plantas devem sofrer deformação e retornar gradualmente à posição original.

---

# 4. ELEMENTO CENTRAL DA HISTÓRIA — RED CORE

No centro da arena existe um pedestal antigo.

Sobre ele está suspensa uma gema vermelha.

A gema é um fragmento de energia de uma antiga civilização.

Características:

- Cristal vermelho translúcido.
- Geometria irregular.
- Emissão luminosa intensa.
- Pequenas partículas orbitando ao redor.
- Reflexos vermelhos na superfície do pedestal.
- Pulsação lenta e constante.

A gema é a origem da energia que mantém os drones ativos.

Todos os drones estão conectados visualmente à energia emitida por ela.

Ao longo da animação, o espectador deve perceber que os inimigos estão protegendo esse objeto.

O objetivo final do protagonista é alcançar o pedestal e coletar a gema.

Quando a gema for retirada, todos os drones devem ser interrompidos simultaneamente.

Essa interação precisa representar o clímax da sequência.

---

# 5. COREOGRAFIA CINEMATOGRÁFICA

A sequência contém 19 SHOTS, com duração total de 240 segundos.

Cada SHOT possui:
- Duração.
- Enquadramento.
- Movimento de câmera.
- Movimento dos personagens.
- Ação principal.
- Efeitos visuais.
- Interação física.
- Transição para o próximo SHOT.

Os tempos abaixo são absolutos. Não modificar o tempo total.

## SHOT 01 — ESTABLISHING SHOT
**00:00 – 00:14 | 14 segundos**

Tipo de câmera: drone aéreo, plano geral.

Abrir com uma tomada aérea da arena.

A câmera está muito acima do cenário, observando toda a instalação.

Revelar gradualmente:
- O portal circular monumental.
- As ruínas.
- A estrutura central.
- O lago.
- A vegetação.
- As luzes vermelhas e azuis.

A câmera realiza uma descida lenta, aproximando-se da arena.

O sol baixo no horizonte cria reflexos no lago.

Partículas de poeira flutuam no ar.

Alguns drones aparecem como pequenas silhuetas voando ao redor das estruturas.

Objetivo: apresentar o mundo e estabelecer sua escala.

Transição: a câmera começa a mergulhar em direção a uma abertura entre as ruínas.

## SHOT 02 — ENTRY THROUGH THE RUINS
**00:14 – 00:25 | 11 segundos**

Tipo de câmera: drone tracking.

A câmera atravessa um grande arco de pedra parcialmente destruído.

A velocidade aumenta.

Passar próximo a:
- Vegetação.
- Pedras suspensas.
- Painéis luminosos.
- Cabos tecnológicos.
- Pequenas partículas no ar.

A câmera atravessa uma região com iluminação vermelha e azul.

Uma pequena aeronave drone passa rapidamente diante da lente.

Aplicar motion blur controlado.

Transição: a câmera termina o movimento próxima ao chão, revelando as botas do protagonista.

## SHOT 03 — THE OPERATOR
**00:25 – 00:37 | 12 segundos**

Tipo de câmera: low angle, close-up.

Mostrar o protagonista parado entre as ruínas.

Começar pelas botas.

A câmera sobe lentamente pelas pernas, equipamento, jaqueta e correias até chegar ao visor.

O personagem permanece imóvel.

O visor vermelho reflete o portal ao fundo.

Uma leve brisa movimenta a roupa e o cabelo.

O protagonista inclina discretamente a cabeça, percebendo movimento à distância.

Transição: corte seco para a arma.

## SHOT 04 — WEAPON REVEAL
**00:37 – 00:49 | 12 segundos**

Tipo de câmera: macro cinematográfico.

Mostrar detalhes do fuzil.

A câmera percorre a estrutura externa, os materiais, a mira e os detalhes vermelhos.

O protagonista ergue o rifle e assume uma postura de prontidão.

O movimento deve ter peso.

Adicionar pequenas vibrações e movimentos secundários.

A câmera acompanha a subida da arma até a posição de combate.

Transição: corte para visão sobre o ombro.

## SHOT 05 — MOVEMENT INTO THE ARENA
**00:49 – 01:02 | 13 segundos**

Tipo de câmera: over-the-shoulder tracking.

O personagem começa a caminhar em direção à região central.

A câmera acompanha seus movimentos por trás.

Mostrar o cenário ao redor.

As botas comprimem a grama.

Pequenas partículas de poeira são levantadas.

Alguns reflexos vermelhos aparecem na roupa.

O personagem atravessa uma estrutura destruída.

A câmera faz pequenas correções laterais para preservar o personagem no centro do enquadramento vertical.

Transição: corte para a visão de um drone.

## SHOT 06 — ENEMY DETECTION
**01:02 – 01:14 | 12 segundos**

Tipo de câmera: POV de drone.

Mostrar a visão subjetiva de um Scout.

A câmera flutua em direção ao protagonista.

O visor do drone ilumina a área.

O protagonista aparece ao fundo, parcialmente escondido por uma coluna.

A câmera realiza um movimento de foco.

Outros drones começam a se movimentar nas estruturas próximas.

O visor do Scout muda de intensidade.

Transição: corte rápido para o protagonista percebendo a ameaça.

## SHOT 07 — FIRST CONTACT
**01:14 – 01:28 | 14 segundos**

Tipo de câmera: close-up seguido por plano médio.

O protagonista percebe os drones.

Ele vira rapidamente o corpo em direção a eles.

A câmera acompanha esse giro.

Dois Scouts aparecem por trás de uma estrutura destruída.

Um Sentinel surge mais distante.

Os drones se aproximam em velocidades diferentes.

O protagonista assume uma posição de combate.

Criar sensação de tensão crescente.

As luzes vermelhas dos drones começam a pulsar.

Transição: os inimigos avançam e a câmera corta para uma body cam.

## SHOT 08 — FIRST ENGAGEMENT
**01:28 – 01:42 | 14 segundos**

Tipo de câmera: body cam.

A câmera acompanha diretamente os movimentos do protagonista.

A ação começa rapidamente.

O protagonista realiza um giro corporal e efetua disparos contra um Scout.

O rifle apresenta recuo.

Os disparos geram flashes curtos e fumaça.

O Scout é atingido.

Seu corpo perde estabilidade e começa a girar no ar.

Pequenos fragmentos metálicos são liberados.

A câmera realiza um movimento curto para acompanhar a queda do drone.

Não utilizar cortes excessivos durante os disparos. Permitir que o espectador compreenda a ação.

Transição: corte para close-up do impacto.

## SHOT 09 — BLUE COOLANT IMPACT
**01:42 – 01:54 | 12 segundos**

Tipo de câmera: close-up em câmera lenta.

Mostrar o Scout recebendo o impacto.

A superfície externa apresenta fragmentação localizada.

Uma explosão de partículas acontece.

O fluido azul interno é liberado em um movimento fluido e tridimensional.

Criar:
- Gotas de tamanhos diferentes.
- Pequenos jatos.
- Partículas luminosas.
- Faíscas.
- Fragmentos metálicos.

A câmera acompanha algumas gotas atravessando a luz vermelha do ambiente.

O drone cai próximo a uma estrutura de pedra.

Pequenos fragmentos colidem com o chão.

A simulação deve utilizar gravidade, colisões e dissipação de partículas.

Transição: a câmera passa por trás de uma gota azul em primeiro plano.

## SHOT 10 — SENTINEL ENCOUNTER
**01:54 – 02:08 | 14 segundos**

Tipo de câmera: orbit cam.

O Sentinel se aproxima.

A câmera realiza uma órbita ao redor dele.

As placas laterais começam a abrir.

O núcleo vermelho fica exposto.

O personagem aparece no fundo da composição, observando a aproximação.

O drone executa movimentos controlados, com pequenas mudanças de altitude.

O protagonista muda sua posição.

A câmera acompanha a movimentação dos dois elementos sem perder a relação espacial entre eles.

Transição: o Sentinel acelera e a câmera começa a acompanhar o protagonista.

## SHOT 11 — RAPID RESPONSE
**02:08 – 02:22 | 14 segundos**

Tipo de câmera: tracking lateral, com cortes para body cam.

O protagonista muda rapidamente de posição entre pilares.

O Sentinel acompanha o movimento.

Um Scout passa próximo da câmera.

A câmera realiza um giro rápido para acompanhar a ameaça.

O protagonista efetua disparos.

Um dos drones é atingido e perde altitude.

Seu corpo colide contra uma coluna parcialmente destruída.

A coluna apresenta rachaduras e libera fragmentos.

Criar efeitos de:
- Poeira.
- Pedras pequenas.
- Faíscas.
- Fluido azul.
- Fragmentos metálicos.

Transição: corte para uma tomada aberta da região do lago.

## SHOT 12 — LAKESIDE PURSUIT
**02:22 – 02:36 | 14 segundos**

Tipo de câmera: tracking baixo, próximo à água.

O protagonista corre pela margem do lago.

A câmera acompanha seu deslocamento lateralmente, próxima ao chão.

A vegetação reage à passagem.

As botas entram brevemente na região rasa da água.

Criar:
- Ondulações.
- Respingos.
- Pequenas gotas em primeiro plano.
- Reflexos distorcidos.
- Interação entre botas e superfície líquida.

Um Scout atravessa o enquadramento.

O protagonista muda de direção e continua avançando.

Um drone atingido cai na margem do lago.

O líquido azul se mistura visualmente aos reflexos da água.

Transição: subida rápida da câmera para uma vista aérea.

## SHOT 13 — AERIAL CHASE
**02:36 – 02:50 | 14 segundos**

Tipo de câmera: drone aéreo dinâmico.

A câmera sobe e revela o protagonista correndo entre as estruturas.

Dois Scouts perseguem o personagem.

O Sentinel acompanha de uma altura maior.

A câmera realiza um movimento circular, mostrando a composição espacial da arena.

Em seguida, mergulha novamente em direção ao protagonista.

A câmera passa entre as colunas e termina próxima à altura dos ombros.

A iluminação vermelha das estruturas cria linhas de profundidade.

Transição: corte no momento em que um drone colide com uma estrutura.

## SHOT 14 — ENVIRONMENTAL DESTRUCTION
**02:50 – 03:04 | 14 segundos**

Tipo de câmera: plano aberto seguido por close-up.

Um drone atinge uma estrutura de pedra já danificada.

Uma seção da coluna se rompe.

Aplicar física de corpo rígido aos fragmentos.

Os pedaços caem com pesos e trajetórias diferentes.

Alguns fragmentos batem no chão e continuam se movimentando.

Uma nuvem de poeira se espalha.

Partículas atravessam a luz do pôr do sol.

O protagonista passa pela área logo após o colapso.

A câmera deve mostrar a escala da destruição.

A destruição não deve eliminar completamente a navegação do personagem. Manter o caminho para a área central.

Transição: a nuvem de poeira encobre a lente e revela a próxima tomada.

## SHOT 15 — FINAL WAVE
**03:04 – 03:18 | 14 segundos**

Tipo de câmera: low angle cinematográfico.

O protagonista emerge da poeira.

À frente dele estão um Sentinel e um Colossus.

O Colossus flutua próximo à estrutura central.

Seu núcleo vermelho ilumina as placas ao redor.

O Sentinel realiza um movimento orbital, aproximando-se lateralmente.

O protagonista ergue o fuzil.

A câmera começa baixa, aumentando lentamente a percepção da escala dos inimigos.

Os três elementos devem aparecer simultaneamente em uma composição vertical clara.

Transição: corte para uma sequência de ação.

## SHOT 16 — THE LAST RESISTANCE
**03:18 – 03:32 | 14 segundos**

Tipo de câmera: sequência combinada de body cam e plano lateral.

O personagem avança pela região central.

O Sentinel aproxima-se.

O Colossus se desloca lentamente para interceptar o caminho.

O protagonista realiza uma sequência de disparos coreografados.

O Sentinel sofre impactos.

Seu núcleo apresenta oscilações luminosas.

Algumas placas se desprendem e caem.

O fluido azul é liberado em uma explosão localizada.

O Colossus perde estabilidade por alguns instantes.

Os inimigos começam a apresentar falhas de funcionamento.

A câmera acompanha o movimento do protagonista até a plataforma central.

Transição: corte para um plano geral do pedestal.

## SHOT 17 — THE RED CORE
**03:32 – 03:44 | 12 segundos**

Tipo de câmera: plano aberto com aproximação lenta.

O protagonista alcança a plataforma central.

A câmera revela o pedestal.

A gema vermelha está suspensa sobre ele.

Sua iluminação pulsa.

Os drones ainda estão ativos ao redor da arena.

Alguns permanecem em segundo plano.

O protagonista abaixa o rifle.

A câmera aproxima-se lentamente da gema.

Mostrar os reflexos da luz vermelha no visor do personagem.

Criar pequenas partículas orbitando o cristal.

A música e a intensidade visual devem começar a desacelerar.

Transição: close-up na mão do personagem.

## SHOT 18 — ACQUISITION
**03:44 – 03:54 | 10 segundos**

Tipo de câmera: macro close-up.

O protagonista estende a mão.

Os dedos se aproximam da gema.

No momento do contato, uma pulsação vermelha percorre a estrutura.

Criar uma onda de luz que se propaga pelo pedestal e pela plataforma.

As partículas orbitais aceleram por um instante.

A gema é retirada.

A luz vermelha se concentra dentro do cristal.

A câmera acompanha o movimento da mão.

Transição: corte seco para um plano geral da arena.

## SHOT 19 — PROTOCOL TERMINATION
**03:54 – 04:00 | 6 segundos**

Tipo de câmera: plano geral vertical com encerramento cinematográfico.

No instante em que o protagonista coleta a gema, todos os drones param simultaneamente.

A ação deve ser perfeitamente sincronizada.

As luzes dos núcleos piscam.

Os motores de flutuação são desligados.

Os drones ficam imóveis no ar por uma fração de segundo.

Depois, perdem sustentação e descem até o chão.

Algumas pequenas partículas continuam flutuando ao redor deles.

O ambiente fica silencioso.

A luz da gema vermelha ilumina a mão e o visor do personagem.

A câmera realiza um pequeno afastamento, mostrando o protagonista no centro da arena e os drones desativados ao redor.

Encerrar com a gema em destaque.

Último frame: protagonista centralizado, gema vermelha acesa e arena refletindo a iluminação no lago.

FIM.

---

# 6. PLANTA E DIMENSIONAMENTO DA ARENA

Utilizar a planta técnica especificada abaixo como referência de construção.

Dimensões aproximadas do ambiente: 140 × 140 metros.

Sistema de coordenadas:
- X representa leste/oeste.
- Z representa norte/sul.
- Y representa altura.
- Norte está na parte superior da planta.

A arena deve permitir navegação contínua entre a entrada, ruínas, lago e plataforma central.

## Posicionamento dos principais elementos

1. Portal monumental: X 0, Z -55.
2. Torre destruída: X -50, Z -30.
3. Colunata tecnológica: X 40, Z -12.
4. Ruínas ocidentais: X -25, Z -10.
5. Plataforma central: X 0, Z 0.
6. Pedestal da gema: X 0, Z 0.
7. Lago: centro aproximado X -42, Z 20.
8. Ponte quebrada: X -5, Z 32.
9. Entrada sul: X 0, Z 63.
10. Plataforma elevada de observação: X 40, Z 35.

## Planta simplificada

O diagrama abaixo representa a distribuição espacial. Preservar as posições relativas durante a construção 3D.

```text
                    NORTE
                      ↑
       -70            0             +70
        ┌────────────────────────────┐
        │                            │
        │       PORTAL MONUMENTAL    │
        │          [ GATE ]          │
        │                            │
        │  TORRE          COLUNATA   │
        │  DESTRUÍDA      TECNOLÓGICA│
        │                            │
        │ RUÍNAS       ARENA         │
        │ OCIDENTAIS   CENTRAL       │
        │              ┌──────┐      │
        │              │ RED  │      │
        │              │ CORE │      │
        │              └──────┘      │
        │                            │
        │  LAGO       PONTE          │
        │ ~~~~~~~~~    QUEBRADA      │
        │ ~~~~~~~~~                  │
        │ ~~~~~~~~~         PLATAFORMA│
        │                   ELEVADA  │
        │                            │
        │         ENTRADA SUL        │
        │             [ START ]      │
        │                            │
        └────────────────────────────┘
                      ↓
                     SUL
```

## Construção modular

Construir os seguintes grupos de assets:

**Arquitetura**
- Colunas de pedra.
- Arcos antigos.
- Paredes quebradas.
- Portais circulares.
- Plataformas elevadas.
- Escadarias.
- Pontes destruídas.
- Pedestais.

**Tecnologia**
- Torres de iluminação.
- Painéis luminosos.
- Estruturas metálicas.
- Cabos.
- Emissores vermelhos.
- Terminais abandonados.
- Componentes de energia.

**Ambiente**
- Lago.
- Grama.
- Árvores.
- Arbustos.
- Rochas.
- Flores.
- Poeira.
- Vegetação suspensa.

**Interativos**
- Pedras destrutíveis.
- Colunas com fratura.
- Fragmentos físicos.
- Caixas e estruturas móveis.
- Pedestal da gema.
- A própria gema.

Não utilizar objetos aleatórios sem relação com a arquitetura. Todos os assets precisam seguir a mesma identidade visual.

---

# 7. SISTEMA DE FÍSICA E DESTRUIÇÃO

A sequência precisa demonstrar claramente que a aplicação possui capacidade de simular interações físicas.

Utilizar os recursos existentes para criar:

### Corpo rígido

- Fragmentos de pedra.
- Partes dos drones.
- Pequenos objetos que caem.
- Colisões entre estruturas.
- Objetos que deslizam após impactos.
- Peças que se estabilizam no chão.

### Partículas

- Poeira.
- Faíscas.
- Fragmentos.
- Partículas luminosas.
- Gotas de líquido azul.
- Partículas da gema.
- Fumaça.
- Pequenas partículas ambientais.

### Líquidos

O lago deve possuir uma superfície dinâmica.

O fluido azul dos drones deve apresentar:
- Gravidade.
- Dispersão.
- Colisão.
- Reflexos.
- Contato com o cenário.
- Pequenos respingos.

### Destruição

Priorizar destruição localizada e controlada.

A coluna do SHOT 14 deve possuir uma divisão visual em fragmentos independentes.

Os fragmentos devem apresentar massa, gravidade, colisão e dissipação de movimento.

Evitar que todos os fragmentos desapareçam imediatamente. Deixar parte deles no cenário.

---

# 8. SISTEMA DE CÂMERAS

Cada SHOT deve possuir seu próprio controlador e trajetória.

Não utilizar apenas interpolação linear.

Priorizar movimentos cinematográficos com:
- Curvas suaves.
- Aceleração e desaceleração.
- Look-at dinâmico.
- Foco no personagem.
- Profundidade de campo.
- Pequenas vibrações em body cam.
- Mudanças de perspectiva.
- Passagens próximas aos objetos.

A body cam não deve apresentar movimentos excessivamente instáveis. A sensação deve ser de câmera presa ao personagem, não de câmera aleatória.

Para os drones, utilizar trajetórias tridimensionais independentes.

Para as câmeras aéreas, utilizar curvas espaciais que permitam observar o cenário sem atravessar a geometria.

Todos os cortes devem acontecer exatamente nos tempos especificados.

As transições podem utilizar:
- Corte seco.
- Movimento de câmera que termina em outro enquadramento.
- Ocultação momentânea por um objeto.
- Movimento de passagem.
- Correspondência visual entre elementos.

---

# 9. ILUMINAÇÃO E PÓS-PROCESSAMENTO

O showcase deve explorar intensamente o sistema gráfico.

Prioridades:

1. Reflexos no lago.
2. Materiais metálicos.
3. Emissão luminosa dos drones.
4. Gema vermelha.
5. Iluminação das estruturas.
6. Sombras nas ruínas.
7. Partículas iluminadas.
8. Reflexos no visor do personagem.

Utilizar ray tracing ou o sistema equivalente já disponível na aplicação, respeitando suas capacidades reais.

Quando suportado, explorar reflexos, sombras e iluminação indireta.

Adicionar:
- Bloom controlado.
- Motion blur moderado.
- Depth of field.
- Color grading.
- Fog volumétrico.
- Vignette muito sutil.

Não utilizar efeitos que escondam os detalhes dos assets.

O resultado precisa continuar legível em uma tela de celular.

---

# 10. IMPLEMENTAÇÃO NA APLICAÇÃO

Antes de desenvolver a animação:

1. Examinar a arquitetura atual.
2. Identificar como os objetos são criados.
3. Identificar o sistema de animação disponível.
4. Identificar o sistema de física.
5. Identificar os recursos de partículas.
6. Identificar o mecanismo de renderização.
7. Identificar como a aplicação organiza sequências temporais e câmeras.

Não criar APIs fictícias.

Não escrever a animação como uma sequência de movimentos desconectados.

Criar uma timeline central que controle os 19 SHOTS.

Todos os eventos precisam ser sincronizados por tempo absoluto.

Os objetos devem manter posições e estados entre cortes.

Um drone destruído em um SHOT deve continuar destruído nos seguintes.

Uma coluna destruída deve permanecer parcialmente destruída.

As partículas devem possuir tempo de vida coerente.

A gema deve permanecer no pedestal até o SHOT 18.

Todos os drones devem ser desativados no SHOT 19.

## Organização sugerida

Separar a implementação em componentes lógicos:

- ArenaScene.
- EnvironmentAssets.
- CharacterController.
- CharacterAnimation.
- RifleController.
- DroneController.
- DroneAIAnimation.
- PhysicsEvents.
- DestructionSystem.
- ParticleSystem.
- LiquidEffects.
- LightingController.
- CinematicCamera.
- ShotSequencer.
- RedCoreInteraction.

Esses nomes representam responsabilidades sugeridas. Adaptar aos padrões e mecanismos já existentes no projeto.

## Continuidade e sincronização

A animação deve poder ser reproduzida do início ao fim sem inconsistências.

Deve ser possível reiniciar a timeline e obter o mesmo resultado.

Não permitir que partículas, drones, física ou objetos permaneçam em estados incorretos após voltar ao início.

Se a aplicação possuir sistema de checkpoints temporais, utilizar para facilitar a pré-visualização de cada SHOT.

## Performance

O cenário precisa ser detalhado, mas deve manter desempenho aceitável.

Priorizar:
- Instancing para objetos repetidos.
- Reutilização de materiais.
- Pooling de partículas.
- LOD para elementos distantes.
- Frustum culling.
- Controle de sombras.
- Física apenas para objetos que realmente precisam de simulação.
- Redução de cálculos desnecessários durante a timeline.

Não simplificar os objetos centrais do showcase.

Priorizar fidelidade para personagem, drones, gema e elementos próximos da câmera.

---

# 11. CRITÉRIOS DE QUALIDADE

O resultado será considerado aprovado quando cumprir os seguintes requisitos:

- Duração total de 4 minutos.
- Formato vertical 9:16.
- 19 SHOTS claramente definidos.
- Personagem consistente com a referência.
- Fuzil convencional futurista, não energético.
- Três classes de drones com identidades visuais distintas.
- Fluido azul nos impactos dos drones.
- Lago com reflexos e interação física.
- Vegetação com movimentação.
- Destruição física localizada.
- Iluminação cinematográfica.
- Movimentos de câmera variados.
- Continuidade espacial entre as cenas.
- Gema vermelha central.
- Todos os drones interrompidos após a coleta.
- Final cinematográfico forte.

**NÃO ENTREGUE APENAS UMA CENA ESTÁTICA COM UMA CÂMERA MOVIMENTANDO.**

A animação precisa apresentar ações reais, mudanças de estado, interações físicas, objetos independentes e movimentos coreografados.

O objetivo é demonstrar a capacidade da aplicação de produzir uma sequência 3D complexa e cinematográfica.

Priorize qualidade visual, leitura da ação e consistência entre todos os elementos.

Comece analisando a estrutura da aplicação e depois construa a sequência completa seguindo rigorosamente esta direção criativa.

---

# HAZE — RED PROTOCOL
## ENVIRONMENT BLUEPRINT & WEAPON DESIGN SHEET

Create a high-resolution professional 3D game development reference sheet in landscape 16:9 format.

The image must contain TWO clearly separated sections:

- LEFT SIDE (approximately 65%): A complete top-down orthographic architectural map of the HAZE sci-fi arena.
- RIGHT SIDE (approximately 35%): A detailed external weapon concept sheet for the protagonist's futuristic conventional rifle.

Use a clean technical presentation with a light gray background, precise lines, subtle grid, readable labels, measurement indicators and professional game environment concept art styling.

### SECTION 1 — TOP-DOWN ARENA BLUEPRINT

Create a perfectly vertical top-down orthographic view. No perspective distortion, no isometric view.

Map dimensions: 140 × 140 meters.

Show a coordinate grid with 10-meter intervals and a clearly marked north direction.

Recreate the following environment:

1. NORTH GATE: A monumental ancient circular portal, approximately 25 meters tall, with metallic sci-fi rings and red energy emitters.

2. WEST RUINS: A partially collapsed stone tower, broken walls, ancient arches and overgrown vegetation.

3. EAST COLONNADE: A sequence of monumental stone columns mixed with metallic technological structures, elevated walkways and glowing blue-red lights.

4. CENTRAL ARENA: A circular combat platform with a diameter of approximately 36 meters. The architecture combines ancient stone with futuristic metallic surfaces.

5. RED CORE ALTAR: Exactly at the center of the arena. A circular pedestal containing a designated position for a floating red crystalline gemstone.

6. WESTERN LAKE: An irregular organic-shaped lake on the western side of the central arena, approximately 40 × 27 meters, with natural edges, grass, rocks and vegetation.

7. BROKEN BRIDGE: An ancient damaged bridge connecting the southern side to the central platform.

8. SOUTH ENTRANCE: The protagonist's initial entry point.

9. ELEVATED PLATFORM: A technological observation structure on the southeast side.

10. VEGETATION: Grass fields, trees, bushes, flowers and rocks distributed naturally across the environment.

Include clearly marked:
- Character starting position.
- Main character route.
- Scout spawn positions.
- Sentinel positions.
- Colossus position.
- Final gemstone location.
- Lake boundaries.
- Destructible structures.
- Camera positioning reference points.

Use distinct symbols for characters, drones, objectives, water and destructible objects.

The map must prioritize spatial readability and architectural accuracy over artistic decoration.

### SECTION 2 — ADVANCED KINETIC RIFLE

Create a fictional, futuristic conventional rifle for the HAZE protagonist.

It must resemble a technologically advanced contemporary firearm rather than a science-fiction energy weapon.

Visual characteristics:

- Matte black and charcoal structure.
- White ceramic exterior panels.
- Small red illuminated details.
- Compact optical sight.
- Visible external magazine.
- Modern ergonomic stock.
- Contemporary proportions.
- Metallic edges and realistic surface materials.
- Compact and aggressive silhouette.

No laser emitters, plasma chambers or energy cannons.

Include four exterior reference views:

1. Side view.
2. Opposite side view.
3. Top view.
4. Three-quarter perspective view.

Add a close-up of the external sight, stock, magazine and material details.

This is a fictional visual asset design, not an internal engineering or assembly diagram.

### PRESENTATION

Professional game-development concept sheet.

Clear separation between the environment blueprint and weapon design.

Accurate orthographic presentation.

Consistent black, graphite, white and red color palette.

Highly detailed 3D concept rendering, clean silhouettes, crisp edges, neutral background, technical annotations and precise spatial organization.

The result must be suitable as a modeling reference for Blender, Three.js and game environment production.

Avoid excessive decorative elements, illegible text, overlapping assets and perspective distortion in the map.
