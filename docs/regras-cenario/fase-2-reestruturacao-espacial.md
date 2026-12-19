<!-- Prompt do usuário (19/12/2026), na íntegra (versão completa reenviada). Vira regra permanente só depois da aprovação. Executar só após a fase 1 aprovada e o primeiro trecho animado. -->

# FASE 2 — REESTRUTURAÇÃO ESPACIAL, COMPOSIÇÃO CINEMATOGRÁFICA E OTIMIZAÇÃO DOS CENÁRIOS

Esta etapa deve ser iniciada somente após a conclusão e aprovação da primeira fase de refinamento visual e acabamento do cenário.

Na primeira fase, trabalhamos a qualidade visual dos ambientes, incluindo geometria, materiais, iluminação, Ambient Occlusion, integração ambiental, vegetação e direção de arte.

Agora, quero evoluir a metodologia de construção dos cenários.

O principal objetivo é abandonar a abordagem de construção de mapas gigantescos e pouco eficientes, substituindo-a por uma metodologia de composição modular orientada pela câmera e pela narrativa da animação.

O projeto é voltado à criação de ambientes para animações cinematográficas. Portanto, não existe necessidade de construir um mundo aberto quando a câmera precisa apenas de um conjunto espacial específico para executar seus movimentos.

Quero cenários menores, mais bem trabalhados, modularizados e visualmente densos, com qualidade concentrada nas áreas que realmente participam da animação.

**IMPORTANTE: preserve integralmente os padrões visuais aprovados na primeira fase. Esta etapa trata da organização espacial, composição e otimização, não de uma reformulação da identidade artística.**

---

## ETAPA 1 — AUDITORIA DO CENÁRIO E DA CÂMERA

Antes de realizar qualquer alteração estrutural, faça uma inspeção completa do ambiente existente.

Analise:

- Dimensões totais do cenário.
- Quantidade de objetos e distribuição espacial.
- Contagem de polígonos e concentração geométrica.
- Áreas vazias sem relevância para a animação.
- Elementos repetidos ou desnecessariamente duplicados.
- Objetos que nunca aparecem nos enquadramentos.
- Distribuição dos elementos principais.
- Posições, trajetórias e movimentos previstos para a câmera.
- Necessidades espaciais de cada cena da animação.

Identifique o que realmente precisa existir para sustentar a animação.

Não considere toda a extensão atual do mapa como necessária.

O cenário deve ser dimensionado a partir dos enquadramentos e dos movimentos da câmera, incluindo margens de segurança para movimentos, rotações, mudanças de perspectiva e transições.

## ETAPA 2 — PLANEJAMENTO CINEMATOGRÁFICO

Antes de construir ou reorganizar o ambiente, estabeleça um planejamento visual baseado na câmera.

Considere a animação como uma sequência de tomadas cinematográficas.

Para cada tomada, identifique:

1. Posição inicial da câmera.
2. Posição final da câmera.
3. Direção e orientação do enquadramento.
4. Distância focal ou campo de visão.
5. Elementos principais que precisam aparecer.
6. Elementos secundários que compõem o ambiente.
7. Áreas que podem permanecer simplificadas ou ocultas.
8. Espaço necessário para movimentos e transições.
9. Possíveis obstruções durante a movimentação.
10. Necessidades de continuidade visual entre tomadas.

A construção do cenário deve considerar o conjunto de todos os enquadramentos, e não apenas a posição inicial da câmera.

Não sacrifique a liberdade de movimentação da câmera em nome da otimização.

O planejamento precisa garantir que o ambiente continue convincente durante todo o percurso previsto.

## ETAPA 3 — CONSTRUÇÃO MODULAR POR BLOCOS

Quero que o cenário seja organizado em módulos independentes, com responsabilidades visuais bem definidas.

Utilize a seguinte organização conceitual:

### BLOCO A — PRIMEIRO PLANO

Elementos próximos à câmera.

Exemplos:
- Vegetação detalhada.
- Pedras, folhas e pequenas imperfeições.
- Elementos arquitetônicos próximos.
- Objetos de ambientação.
- Detalhes que cruzam o enquadramento.
- Elementos que ajudam a criar profundidade e escala.

Esses elementos devem receber atenção especial, pois estarão sujeitos a maior proximidade visual.

### BLOCO B — PLANO PRINCIPAL

É onde deve estar concentrada a maior parte da identidade do cenário.

Exemplos:
- Construções.
- Árvores principais.
- Estruturas arquitetônicas.
- Objetos relevantes para a narrativa.
- Elementos de destaque da composição.
- Caminhos e pontos de interesse.

Esses elementos devem ter geometria, materiais e acabamento bem trabalhados.

### BLOCO C — PLANO SECUNDÁRIO

Elementos que complementam a composição e ajudam a criar profundidade.

Exemplos:
- Árvores secundárias.
- Construções complementares.
- Vegetação de preenchimento.
- Estruturas menores.
- Elementos intermediários.

A densidade de detalhes deve ser equilibrada com a distância da câmera.

### BLOCO D — PLANO DE FUNDO

Elementos utilizados para criar profundidade e completar a composição.

Exemplos:
- Silhuetas arquitetônicas.
- Construções distantes.
- Vegetação secundária.
- Montanhas e elementos naturais.
- Estruturas atmosféricas.

Utilize geometrias simplificadas quando possível, preservando a leitura visual e a coerência com a direção de arte.

### BLOCO E — EXTENSÕES CINEMATOGRÁFICAS

Crie módulos adicionais quando a trajetória da câmera exigir.

Esses módulos podem ser utilizados para:
- Travellings laterais.
- Movimentos orbitais.
- Aproximações.
- Afastamentos.
- Mudanças de perspectiva.
- Transições entre ambientes.

Não construa extensões preventivamente sem necessidade. Cada módulo deve ter uma justificativa relacionada à animação.

---

## ETAPA 4 — COMPOSIÇÃO E DISTRIBUIÇÃO DOS ELEMENTOS

A modularização não deve resultar em um cenário fragmentado ou com aparência de peças separadas.

Os blocos precisam formar um ambiente visualmente contínuo.

Trabalhe:

- Continuidade do terreno.
- Coerência de iluminação entre módulos.
- Continuidade de sombras.
- Transições naturais entre vegetação e superfícies.
- Variação de escala.
- Distribuição orgânica dos elementos.
- Sobreposição visual entre primeiro plano, plano principal e fundo.
- Ocultação natural das extremidades dos módulos.

Evite que os limites dos blocos sejam perceptíveis pela câmera.

Utilize elementos de transição, vegetação, arquitetura e mudanças naturais de terreno para conectar as áreas.

Não preencha todos os espaços vazios indiscriminadamente. O espaço negativo também faz parte da composição cinematográfica.

---

## ETAPA 5 — HIERARQUIA DE DETALHAMENTO E GEOMETRIA

Estabeleça três categorias de prioridade para os assets.

### HERO ASSETS — ALTA PRIORIDADE

Elementos que recebem atenção direta da câmera.

Exemplos:
- Árvores principais.
- Estruturas arquitetônicas de destaque.
- Objetos importantes para a narrativa.
- Elementos próximos ao enquadramento.

Requisitos:
- Geometria refinada.
- Bordas com acabamento.
- Materiais detalhados.
- Normais corretas.
- Variações superficiais.
- Sombras e integração ambiental.
- Maior atenção às imperfeições visíveis.

### SUPPORTING ASSETS — MÉDIA PRIORIDADE

Elementos que complementam os objetos principais.

Requisitos:
- Geometria equilibrada.
- Materiais coerentes.
- Detalhamento proporcional à distância.
- Variação de formas e distribuição.
- Boa integração com os elementos principais.

### BACKGROUND ASSETS — BAIXA PRIORIDADE

Elementos utilizados em regiões distantes.

Requisitos:
- Geometria simplificada.
- Materiais econômicos.
- Silhuetas convincentes.
- Preservação das cores e características principais.
- Menor custo de processamento.

Não desperdice recursos construindo detalhes microscópicos em objetos que aparecem apenas como silhuetas distantes.

A qualidade deve ser determinada pela importância visual do objeto, sua distância e seu tempo de exposição na câmera.

---

## ETAPA 6 — OTIMIZAÇÃO DE RENDERIZAÇÃO E GERENCIAMENTO

Analise oportunidades reais de otimização.

Considere as seguintes técnicas:

### Frustum Culling
Evite processar desnecessariamente objetos que estão fora do campo de visão da câmera, considerando as particularidades do pipeline atual.

### Occlusion Culling
Identifique elementos completamente ocultos por outros elementos e evite trabalho desnecessário de renderização quando viável.

### LOD — Level of Detail
Crie níveis de detalhe apropriados à distância e à importância dos objetos.

A transição deve ser suave, sem mudanças perceptíveis de geometria.

### Instancing
Utilize instanciamento para vegetação, pedras, estruturas e outros elementos repetitivos.

Mantenha variações de escala, rotação, cor e aparência para evitar repetição visual.

### Reutilização de recursos
Evite duplicar geometrias, materiais e texturas sem necessidade.

Aproveite recursos compartilhados quando isso não comprometer o resultado visual.

### Carregamento modular
Organize os blocos para que possam ser ativados, desativados ou carregados conforme a necessidade da câmera.

Quando existir carregamento sob demanda, implemente margens de antecipação para evitar aparições repentinas de objetos.

### Gerenciamento de memória
Considere o custo dos recursos carregados, não apenas o custo de renderização.

Libere geometrias, materiais e texturas que realmente não estejam mais em uso, respeitando o compartilhamento de recursos entre objetos.

Não implemente sistemas complexos de streaming quando uma organização modular simples for suficiente.

---

## ETAPA 7 — OTIMIZAÇÃO DO TERRENO

Quero evitar grandes superfícies vazias criadas apenas para sustentar os elementos do ambiente.

O terreno deve ter dimensões compatíveis com os enquadramentos e a movimentação da câmera.

Priorize:

- Superfícies com geometria adequada à distância de observação.
- Variações naturais de altura.
- Detalhamento concentrado nas regiões visíveis.
- Transições entre diferentes materiais.
- Vegetação com distribuição coerente.
- Reaproveitamento de elementos.
- Redução de áreas que não participam da composição.

Evite terrenos gigantescos e uniformes.

Não confunda extensão espacial com qualidade de cenário.

Um ambiente compacto, bem composto e detalhado é preferível a um mapa enorme com grandes áreas sem função narrativa ou visual.

---

## ETAPA 8 — CONTROLE DE QUALIDADE CINEMATOGRÁFICA

Depois da reorganização, percorra todos os movimentos da câmera e revise o cenário.

Verifique:

1. Todos os enquadramentos estão cobertos?
2. Existem áreas vazias que aparecem durante a animação?
3. Há limites de módulos perceptíveis?
4. Existem objetos que surgem ou desaparecem abruptamente?
5. Existem interseções ou sobreposições artificiais?
6. A composição mantém profundidade durante os movimentos?
7. Os elementos principais continuam visualmente destacados?
8. A iluminação permanece coerente entre os módulos?
9. Os níveis de detalhe não apresentam transições perceptíveis?
10. O desempenho melhorou sem perda visual relevante?

Faça a avaliação em diferentes posições e orientações da câmera.

Não considere a imagem estática inicial como prova suficiente de que o cenário está finalizado.

A qualidade precisa ser preservada durante toda a animação.

---

## ETAPA 9 — COMPARAÇÃO E DOCUMENTAÇÃO

Ao finalizar, apresente um relatório comparativo contendo:

- Dimensões anteriores e posteriores do cenário.
- Contagem anterior e posterior de triângulos.
- Quantidade de módulos criados.
- Quantidade de assets reutilizados.
- Sistemas de otimização aplicados.
- Alterações na distribuição espacial.
- Melhorias na composição.
- Impactos na utilização de memória.
- Comparação de desempenho antes e depois, quando houver medições disponíveis.

Apresente também imagens dos principais enquadramentos antes e depois da reorganização.

Não invente métricas de desempenho. Quando não houver medição disponível, informe que o dado não foi coletado.

---

## ETAPA 10 — NOVO PADRÃO DE PRODUÇÃO

Após a validação e aprovação do resultado desta fase, transforme a metodologia em um padrão permanente para os próximos cenários.

A partir desse momento, todo novo ambiente deverá seguir estes princípios:

1. Planejar a câmera antes de dimensionar o cenário.
2. Construir apenas o espaço necessário à animação.
3. Modularizar os ambientes.
4. Distribuir os detalhes conforme a importância visual.
5. Priorizar qualidade nos elementos próximos à câmera.
6. Simplificar elementos distantes.
7. Reutilizar assets sempre que apropriado.
8. Evitar grandes extensões vazias.
9. Preservar continuidade visual entre módulos.
10. Validar o cenário durante toda a trajetória da câmera.

O padrão de qualidade visual estabelecido na primeira fase também deverá ser preservado.

Não transforme essa metodologia em uma limitação rígida. Ambientes que realmente exigirem grandes extensões poderão utilizá-las, desde que exista justificativa narrativa ou cinematográfica.

---

# REGRAS DE EXECUÇÃO E AUTORIZAÇÃO

Esta etapa possui duas partes.

**PARTE 1 — DIAGNÓSTICO E PROJETO DE REORGANIZAÇÃO**

Após a conclusão aprovada da primeira fase, faça a auditoria do ambiente, examine a câmera e prepare um planejamento de reorganização.

Apresente:
- Diagnóstico da estrutura atual.
- Proposta de modularização.
- Organização espacial dos blocos.
- Necessidades de cada enquadramento.
- Estratégia de otimização.
- Estimativa das alterações geométricas e estruturais.
- Possíveis riscos de regressão visual.

Não modifique a estrutura do cenário antes de minha aprovação desse planejamento.

**PARTE 2 — IMPLEMENTAÇÃO**

Após minha autorização:
- Execute a reorganização progressivamente.
- Preserve o acabamento visual aprovado.
- Valide os movimentos da câmera.
- Corrija problemas de continuidade.
- Otimize os recursos.
- Compare o desempenho.
- Documente o resultado.

Não faça reconstruções desnecessárias e não descarte elementos que já estejam visualmente aprovados sem uma justificativa técnica.

**OBJETIVO FINAL**

Quero transformar a produção de cenários em um processo cinematográfico, modular e eficiente.

A câmera determina o espaço necessário. A direção de arte determina a distribuição dos elementos. A importância visual determina o nível de detalhamento. A otimização garante que não existam recursos desperdiçados.

O resultado esperado não é um mapa menor simplesmente por ser menor.

É um cenário mais inteligente, mais convincente, visualmente mais rico e construído especificamente para a experiência cinematográfica que queremos produzir.
