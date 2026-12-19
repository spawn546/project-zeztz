<!-- Prompt do usuário (19/12/2026), na íntegra. Pedido junto: "Após finalizar tudo ... Realize essa auditoria e crie as regras no sistema para orientar a criação de mundo." Ordem: depois da animação do minuto 1, da fase 1 e da fase 2. Primeira execução = auditoria sem alterar nada; regras entram no sistema só após aprovação explícita. -->

# MASTER DIRECTIVE — AUDITORIA DA APLICAÇÃO E PADRONIZAÇÃO DA CRIAÇÃO DE MUNDOS

Quero realizar uma auditoria técnica e visual completa da aplicação, com foco nos recursos existentes para criação, composição, renderização, otimização e animação de ambientes 3D.

O objetivo é estabelecer uma metodologia profissional e consistente de World Building, capaz de produzir cenários visualmente ricos, convincentes, eficientes e adequados a diferentes necessidades cinematográficas.

Não quero uma solução genérica que aplique as mesmas técnicas em todos os ambientes.

Quero que a aplicação tenha inteligência na escolha dos métodos de construção, considerando a natureza do cenário, a distância da câmera, a movimentação, a densidade de elementos, o nível de realismo desejado e o orçamento de desempenho.

**A PRINCIPAL DIRETRIZ É: CADA MUNDO DEVE SER CONSTRUÍDO A PARTIR DAS SUAS NECESSIDADES VISUAIS E TÉCNICAS, E NÃO A PARTIR DE UMA RECEITA FIXA.**

---

# PARTE 1 — AUDITORIA DA APLICAÇÃO EXISTENTE

## 1.1 — Inspeção da arquitetura atual

Antes de propor qualquer mudança, examine cuidadosamente toda a implementação relacionada à criação de cenários.

Identifique os sistemas, módulos, componentes, recursos e ferramentas atualmente disponíveis.

Investigue:

- Como os mundos são gerados.
- Como os objetos são criados e posicionados.
- Como as geometrias são produzidas.
- Como os materiais são configurados.
- Como as texturas são aplicadas.
- Como a iluminação é construída.
- Como os sistemas de sombra funcionam.
- Como a vegetação é distribuída.
- Como os terrenos são gerados.
- Como as câmeras são configuradas e animadas.
- Como os elementos são agrupados.
- Como os recursos são compartilhados.
- Como funciona o gerenciamento de memória.
- Quais sistemas de otimização já existem.
- Como os cenários são armazenados, carregados e reconstruídos.
- Quais recursos podem ser reutilizados em diferentes mundos.

Não presuma que um recurso está ausente apenas porque não encontrou uma implementação evidente. Investigue suas dependências e possíveis implementações indiretas.

## 1.2 — Inventário de tecnologias e capacidades

Crie um inventário dos recursos encontrados.

Para cada recurso, documente:

- Nome.
- Localização no projeto.
- Finalidade.
- Estado atual.
- Dependências.
- Limitações.
- Possibilidades de evolução.

Classifique cada funcionalidade:

| Status | Significado |
|---|---|
| Implementado | Funciona e está disponível |
| Parcial | Existe, mas possui limitações |
| Experimental | Existe, mas não foi validado |
| Ausente | Não existe implementação identificada |
| Redundante | Existem soluções duplicadas |
| Problemático | Existe, mas apresenta falhas |
| Não aplicável | Não oferece benefício relevante ao projeto |

Não confunda uma funcionalidade mencionada na interface com uma funcionalidade efetivamente implementada.

Verifique o funcionamento real sempre que possível.

## 1.3 — Auditoria de geometria

Avalie:

- Qualidade das geometrias.
- Distribuição de polígonos.
- Uso de subdivisão.
- Bevels e arredondamentos.
- Qualidade das normais.
- Geometrias duplicadas.
- Interseções artificiais.
- Objetos desnecessariamente complexos.
- Ausência de níveis de detalhe.
- Densidade geométrica desproporcional à distância da câmera.

Identifique se a aplicação possui ferramentas para controlar a complexidade geométrica conforme a importância visual do objeto.

## 1.4 — Auditoria de materiais e texturas

Examine os recursos relacionados a materiais e mapeamento de superfícies.

Verifique a disponibilidade e a utilização de:

- PBR.
- Normal Mapping.
- Bump Mapping.
- Height Maps.
- Displacement Mapping.
- Parallax Mapping.
- Parallax Occlusion Mapping.
- Roughness Maps.
- Metallic Maps.
- Ambient Occlusion Maps.
- UV Mapping.
- Texture Atlasing.
- Triplanar Mapping.
- Variações procedurais de materiais.

Investigue se existe controle da escala das texturas, repetição, tiling, resolução, orientação e intensidade dos mapas.

Identifique materiais que apresentam aparência artificial, excessivamente uniforme ou sem profundidade.

## 1.5 — Auditoria de iluminação

Analise os sistemas atuais de iluminação e verifique:

- Luzes direcionais.
- Luzes pontuais.
- Luzes de área, quando disponíveis.
- Iluminação ambiental.
- Image Based Lighting.
- Iluminação indireta.
- Ambient Occlusion.
- Sombras de contato.
- Shadow Mapping.
- Reflexos.
- Reflexões ambientais.
- Atmospheric Perspective.
- Volumetric Lighting.
- Exposição e Tone Mapping.
- Color Grading.

Avalie não apenas a existência dessas técnicas, mas também a qualidade de sua integração com os materiais e a composição.

## 1.6 — Auditoria de ambiente e distribuição de elementos

Investigue:

- Sistemas de geração de terreno.
- Distribuição de vegetação.
- Posicionamento procedural.
- Instancing.
- Variação de escala e orientação.
- Geração de pedras, árvores, plantas e elementos secundários.
- Decalques.
- Distribuição de detritos.
- Transição entre superfícies.
- Sistemas de caminhos e estradas.
- Composição de elementos arquitetônicos.

Identifique se a aplicação possui mecanismos para evitar repetição visual e distribuição artificial.

## 1.7 — Auditoria de câmera e animação

Examine a integração entre os cenários e os sistemas de câmera.

Verifique:

- Trajetórias.
- Travellings.
- Movimentos orbitais.
- Aproximações e afastamentos.
- Rotação.
- Campo de visão.
- Profundidade de campo.
- Enquadramentos.
- Continuidade entre tomadas.
- Obstruções.
- Visibilidade de objetos.
- Áreas vazias reveladas durante a movimentação.

Identifique se o cenário é construído considerando a movimentação da câmera ou se existe apenas uma composição estática que não suporta os movimentos previstos.

## 1.8 — Auditoria de desempenho

Levante, quando disponíveis:

- Quantidade de objetos.
- Quantidade de chamadas de renderização.
- Quantidade de triângulos.
- Quantidade de geometrias.
- Quantidade de materiais.
- Quantidade de texturas.
- Consumo de memória.
- Uso de GPU.
- Tempo de carregamento.
- Tempo de renderização.
- Custos de pós-processamento.

Identifique gargalos e suas possíveis causas.

Não apresente números estimados como se fossem medições reais.

Quando algum indicador não puder ser coletado, documente essa limitação e indique como medi-lo.

---

# PARTE 2 — MATRIZ DE DECISÃO TECNOLÓGICA

Quero que você estabeleça uma matriz de decisão para determinar quais tecnologias e técnicas devem ser utilizadas em cada tipo de ambiente.

Não quero que todas as técnicas sejam ativadas em todos os cenários.

Cada tecnologia deve ser selecionada de acordo com seu benefício visual, seu custo e as características da cena.

## 2.1 — Geometria e estrutura

Avalie as seguintes tecnologias:

- Bevel e Chamfer.
- Subdivisão seletiva.
- Instanced Geometry.
- Geometry Merging.
- LOD.
- HLOD.
- Geometria procedural.
- Simplificação de malhas.
- Impostors.
- Reutilização de assets.

Determine quando utilizar cada uma.

Exemplos de decisão:

**Cenário A — Close-up arquitetônico**

Priorize geometria refinada, bevels, detalhes de bordas, normais corretas e materiais de alta qualidade.

**Cenário B — Cidade cinematográfica distante**

Priorize geometrias simplificadas, assets modulares, reutilização, instancing e LOD.

**Cenário C — Ambiente natural**

Priorize geometria seletiva nas árvores e rochas principais, instancing na vegetação secundária e distribuição orgânica dos elementos.

**Cenário D — Interior detalhado**

Priorize geometria de proximidade, iluminação coerente, acabamento das superfícies, sombras e materiais.

Não utilize subdivisão indiscriminadamente.

## 2.2 — Tecnologias de materiais

Estabeleça critérios de utilização:

| Técnica | Aplicação preferencial |
|---|---|
| Normal Mapping | Pequenas irregularidades e detalhes superficiais |
| Bump Mapping | Relevos sutis e econômicos |
| POM | Superfícies com relevo aparente em ângulos de visão favoráveis |
| Displacement | Relevo geométrico efetivo |
| Roughness Mapping | Variações físicas de acabamento |
| Triplanar Mapping | Terrenos, rochas e geometrias com UVs complexas |
| Texture Atlasing | Redução de materiais e draw calls quando adequado |
| Procedural Textures | Variação e geração de superfícies sem depender de imagens específicas |

Crie recomendações diferentes para:

- Madeira.
- Pedra.
- Concreto.
- Metal.
- Terra.
- Areia.
- Grama.
- Folhagens.
- Tijolos.
- Vidro.
- Água.
- Materiais estilizados.

Diferencie claramente profundidade visual simulada e deslocamento geométrico real.

Não utilize POM em elementos que precisam apresentar silhuetas físicas complexas ou nos quais a distorção causada pelo ângulo de observação comprometa o resultado.

## 2.3 — Tecnologias de iluminação e oclusão

Compare as opções disponíveis na aplicação e determine quando utilizar:

- SSAO.
- GTAO.
- HBAO, quando disponível.
- Ambient Occlusion pré-calculado.
- Contact Shadows.
- Shadow Maps.
- PCF e variantes de filtragem.
- Iluminação indireta pré-calculada.
- Light Probes.
- Environment Maps.
- Image Based Lighting.
- Volumetric Lighting.
- Atmospheric Fog.

Exemplos:

**Cenário A — Diorama ou ambiente de câmera controlada**

Priorize iluminação previsível, AO bem ajustado, sombras de contato e iluminação ambiental cuidadosamente composta. Avalie técnicas pré-calculadas quando a cena for estática.

**Cenário B — Ambiente com câmera dinâmica**

Priorize técnicas que mantenham coerência durante a movimentação, sombras dinâmicas e soluções de iluminação que não dependam de um único enquadramento.

**Cenário C — Floresta densa**

Avalie o custo de sombras entre vegetações, oclusão, iluminação ambiental e profundidade atmosférica. Evite que milhões de folhas produzam custos de sombra desnecessários.

**Cenário D — Ambiente arquitetônico interno**

Priorize iluminação indireta, sombras de contato, reflexos coerentes e controle da exposição.

Avalie o custo e a qualidade de cada alternativa.

Não acumule diferentes sistemas de AO sem necessidade. Evite também duplicar sombras e efeitos de oclusão, produzindo superfícies excessivamente escuras.

## 2.4 — Tecnologias de otimização

Compare e estabeleça critérios para:

- Frustum Culling.
- Occlusion Culling.
- Distance Culling.
- LOD.
- HLOD.
- Instancing.
- Batching.
- Geometry Merging.
- Texture Atlasing.
- Streaming.
- Lazy Loading.
- Object Pooling.
- Gerenciamento de memória.
- Simplificação de materiais.

Identifique quais tecnologias já existem e quais realmente agregariam valor.

Não implemente sistemas redundantes.

Diferencie economia de processamento de GPU, redução de chamadas de renderização, economia de memória e redução de geometria carregada.

---

# PARTE 3 — CLASSIFICAÇÃO DOS TIPOS DE MUNDO

A aplicação precisa conseguir trabalhar com diferentes categorias de ambientes.

Estabeleça perfis de produção específicos para cada categoria.

## PERFIL A — DIORAMA CINEMATOGRÁFICO

Características:
- Espaço compacto.
- Câmera controlada.
- Enquadramentos definidos.
- Alto nível de acabamento.
- Pouca necessidade de extensão espacial.

Estratégia:
- Construção modular.
- Alta densidade de detalhes.
- Iluminação cuidadosamente composta.
- Hero Assets.
- Detalhamento de materiais.
- Controle rigoroso da composição.
- Geometrias refinadas nos elementos principais.

Evite mapas grandes sem necessidade.

## PERFIL B — AMBIENTE CINEMATOGRÁFICO COM MOVIMENTAÇÃO

Características:
- Câmera em movimento.
- Travellings.
- Órbitas.
- Mudanças de perspectiva.
- Necessidade de continuidade espacial.

Estratégia:
- Planejamento da trajetória da câmera.
- Blocos conectados.
- Margens de segurança para enquadramentos.
- Streaming quando necessário.
- LOD conforme distância.
- Transições visuais entre módulos.
- Controle de elementos que entram e saem do enquadramento.

A otimização não pode prejudicar a liberdade prevista de movimentação.

## PERFIL C — MUNDO ABERTO OU AMBIENTE EXTENSO

Características:
- Grande extensão espacial.
- Múltiplas regiões.
- Grande quantidade de elementos.
- Câmera potencialmente livre.
- Necessidade de exploração espacial.

Estratégia:
- Divisão por regiões.
- Streaming de áreas.
- LOD e HLOD.
- Instancing.
- Terrenos segmentados.
- Hierarquia de carregamento.
- Controle de memória.
- Gerenciamento de objetos distantes.

Não tente manter todo o mundo com geometria detalhada carregada simultaneamente.

## PERFIL D — AMBIENTE NATURAL

Características:
- Vegetação.
- Relevo.
- Rochas.
- Árvores.
- Solo.
- Distribuição orgânica.

Estratégia:
- Distribuição procedural com regras.
- Instancing.
- Variações de escala e rotação.
- Densidade por regiões.
- Terreno com diferentes materiais.
- Árvores principais e secundárias.
- Uso de impostors quando apropriado.
- Controle de sombras da vegetação.

Evite distribuição uniforme, padrões repetitivos e árvores visualmente idênticas.

## PERFIL E — AMBIENTE URBANO OU ARQUITETÔNICO

Características:
- Construções.
- Paredes.
- Estradas.
- Calçadas.
- Elementos estruturais.
- Materiais variados.

Estratégia:
- Modularização arquitetônica.
- Reutilização de componentes.
- Bevels em arestas relevantes.
- Materiais PBR.
- Variação de superfícies.
- Detalhamento localizado.
- Instancing para elementos repetitivos.
- Controle de fachadas e silhuetas.

Evite estruturas com aparência excessivamente perfeita, repetitiva ou sem acabamento.

## PERFIL F — AMBIENTE INTERNO

Características:
- Espaço limitado.
- Paredes, teto e piso.
- Iluminação localizada.
- Reflexões e oclusão.
- Câmera próxima dos objetos.

Estratégia:
- Geometria de precisão.
- Materiais adequados.
- Iluminação indireta.
- Sombras coerentes.
- Controle de reflexos.
- Detalhes próximos da câmera.
- Ocultação de elementos fora da área relevante quando tecnicamente viável.

## PERFIL G — CENÁRIO ESTILIZADO OU LOW POLY

Características:
- Formas simplificadas.
- Identidade artística forte.
- Materiais com cores controladas.
- Geometria visualmente intencional.

Estratégia:
- Silhuetas bem definidas.
- Paleta coerente.
- Geometria limpa.
- Iluminação que valorize as formas.
- Detalhes seletivos.
- Evitar excesso de textura realista que conflite com a direção de arte.

Não confunda qualidade visual com fotorealismo.

---

# PARTE 4 — PIPELINE UNIVERSAL DE CRIAÇÃO DE MUNDOS

Desenvolva um processo padrão para a produção de qualquer ambiente.

Esse pipeline deve ser flexível o suficiente para trabalhar com todos os perfis anteriores.

## ETAPA 1 — BRIEFING E DEFINIÇÃO DA IDENTIDADE

Antes da construção, identifique:

- Tema do ambiente.
- Referências visuais.
- Estilo artístico.
- Paleta de cores.
- Período ou contexto visual.
- Atmosfera desejada.
- Nível de realismo.
- Elementos principais.
- Elementos secundários.
- Necessidades narrativas.
- Tipo de animação.

O resultado deve ser um documento curto de direção de arte.

## ETAPA 2 — CLASSIFICAÇÃO TÉCNICA

Determine qual perfil de ambiente melhor representa o cenário.

Pode ser uma combinação de perfis.

Identifique:
- Necessidade de extensão espacial.
- Necessidade de liberdade de câmera.
- Densidade de geometria.
- Quantidade estimada de elementos.
- Necessidade de materiais complexos.
- Necessidade de iluminação dinâmica.
- Restrições de desempenho.

Gere uma matriz de tecnologias recomendadas, opcionais e desnecessárias.

Justifique tecnicamente cada escolha.

## ETAPA 3 — PLANEJAMENTO DA CÂMERA

Quando existir animação, planeje a câmera antes de dimensionar o cenário.

Determine:
- Enquadramentos.
- Trajetórias.
- Campo de visão.
- Distâncias.
- Movimentos.
- Ângulos extremos.
- Áreas necessárias.
- Margens de segurança.
- Elementos que precisam permanecer visíveis.

Quando a câmera for livre, não dependa exclusivamente do enquadramento inicial. Considere todos os pontos de observação previstos.

## ETAPA 4 — BLOCKOUT E COMPOSIÇÃO

Construa inicialmente uma representação simplificada do ambiente.

Utilize formas básicas e volumes para estabelecer:

- Escala.
- Proporções.
- Organização espacial.
- Distribuição dos elementos.
- Pontos de interesse.
- Profundidade.
- Caminhos visuais.
- Silhuetas.

Valide os enquadramentos antes de investir em detalhes.

Não comece construindo materiais complexos ou vegetação detalhada em um cenário cuja composição ainda não foi validada.

## ETAPA 5 — CONSTRUÇÃO MODULAR

Divida o ambiente em blocos funcionais.

Considere:
- Primeiro plano.
- Plano principal.
- Plano secundário.
- Plano de fundo.
- Extensões necessárias.

Organize os objetos em:
- Hero Assets.
- Supporting Assets.
- Background Assets.

Mantenha consistência visual e permita o refinamento independente dos módulos.

## ETAPA 6 — GEOMETRIA E MODELAGEM

Defina o nível de complexidade de cada elemento.

Priorize:
- Silhueta.
- Proporção.
- Geometria.
- Bordas.
- Junções.
- Interseções.
- Normais.
- Detalhes estruturais.

Aplique subdivisão, bevels e outras técnicas apenas onde houver benefício perceptível.

## ETAPA 7 — MATERIAIS E PROFUNDIDADE

Desenvolva os materiais de acordo com sua natureza.

Trabalhe:
- Base Color.
- Normal.
- Roughness.
- Metallic.
- Height.
- AO.
- Parallax.
- Displacement, quando apropriado.

Evite superfícies excessivamente uniformes.

A qualidade deve vir da coerência entre os mapas, a geometria e a iluminação.

## ETAPA 8 — ILUMINAÇÃO E ATMOSFERA

Estabeleça a iluminação geral antes dos refinamentos finais.

Determine:
- Direção principal da luz.
- Iluminação ambiental.
- Contraste.
- Temperatura de cor.
- Sombras.
- AO.
- Reflexos.
- Atmosfera.
- Profundidade visual.

Valide a iluminação em diferentes posições da câmera, quando necessário.

## ETAPA 9 — AMBIENTAÇÃO E SET DRESSING

Adicione os elementos que tornam o cenário convincente.

Exemplos:
- Vegetação.
- Folhas.
- Pedras.
- Detritos.
- Raízes.
- Elementos arquitetônicos secundários.
- Objetos de contexto.
- Desgaste.
- Sinais de uso e passagem do tempo.

Utilize distribuição orgânica e coerente com o ambiente.

Evite preenchimento excessivo.

## ETAPA 10 — OTIMIZAÇÃO

Somente depois de validar a composição e a qualidade visual, avalie:

- Instancing.
- LOD.
- HLOD.
- Culling.
- Simplificação geométrica.
- Compartilhamento de materiais.
- Reutilização de texturas.
- Streaming.
- Otimização de sombras.
- Gerenciamento de memória.

Não sacrifique a identidade visual para obter números melhores sem benefício real para a experiência.

## ETAPA 11 — VALIDAÇÃO CINEMATOGRÁFICA

Teste a cena considerando todos os movimentos previstos.

Verifique:
- Objetos desaparecendo.
- Transições perceptíveis.
- Limites dos módulos.
- Áreas vazias.
- Interseções.
- Problemas de iluminação.
- Mudanças de LOD.
- Texturas distorcidas.
- Profundidade insuficiente.
- Elementos fora de escala.

## ETAPA 12 — FINALIZAÇÃO

Faça uma revisão completa da direção de arte.

O ambiente precisa apresentar:
- Composição intencional.
- Profundidade.
- Hierarquia visual.
- Materiais coerentes.
- Geometria refinada.
- Iluminação integrada.
- Continuidade espacial.
- Desempenho adequado.

Documente as decisões técnicas e visuais.

---

# PARTE 5 — SISTEMA DE DECISÃO INTELIGENTE

Quero que a aplicação deixe de tratar todos os mundos como se fossem iguais.

Proponha uma metodologia que selecione automaticamente recomendações técnicas a partir das características do cenário.

Considere entradas como:

- Categoria do ambiente.
- Estilo visual.
- Extensão espacial.
- Tipo de câmera.
- Distância de observação.
- Quantidade de objetos.
- Densidade da vegetação.
- Complexidade dos materiais.
- Nível de detalhamento.
- Necessidade de iluminação dinâmica.
- Orçamento de desempenho.

A partir dessas informações, produza:

1. Perfil recomendado do cenário.
2. Estratégia de construção.
3. Estratégia geométrica.
4. Estratégia de materiais.
5. Estratégia de iluminação.
6. Estratégia de ambientação.
7. Estratégia de otimização.
8. Principais riscos.
9. Recursos desnecessários para aquele cenário.
10. Critérios de validação.

Não quero um sistema que simplesmente habilite todos os efeitos.

Quero um mecanismo de decisão fundamentado em benefício visual, custo, compatibilidade e necessidade.

Quando não houver informação suficiente para escolher uma tecnologia, declare a incerteza e apresente as alternativas.

---

# PARTE 6 — CONTROLE DE QUALIDADE E PONTUAÇÃO

Proponha um sistema de avaliação dos mundos.

Utilize os seguintes critérios:

| Critério | O que avaliar |
|---|---|
| Composição | Organização e hierarquia dos elementos |
| Geometria | Silhuetas, bordas, normais e acabamento |
| Materiais | Coerência, profundidade e variação |
| Iluminação | Direção, sombras, reflexos e atmosfera |
| Ambientação | Integração e riqueza de detalhes |
| Vegetação | Naturalidade e distribuição |
| Profundidade | Separação entre planos e percepção espacial |
| Câmera | Qualidade dos enquadramentos e continuidade |
| Otimização | Geometria, memória e processamento |
| Consistência | Coerência artística e técnica |

Crie uma pontuação de 0 a 10 para cada critério.

Não permita que uma boa pontuação média esconda um problema crítico.

Por exemplo, uma cena com excelente iluminação, mas com geometrias quebradas, não deve ser considerada aprovada.

Estabeleça critérios mínimos de aprovação e sinalize os pontos que precisam de intervenção.

A pontuação deve ser uma ferramenta de diagnóstico, não uma afirmação subjetiva de qualidade objetiva.

---

# PARTE 7 — DIRETRIZES DE PRODUÇÃO E REGRAS PERMANENTES

Após a auditoria, proponha um conjunto de regras para orientar todos os novos mundos.

Essas regras devem incluir:

- Planejar antes de construir.
- Definir o perfil técnico do ambiente.
- Considerar a câmera e a narrativa.
- Utilizar blockout.
- Validar a composição.
- Modularizar quando apropriado.
- Dimensionar a geometria conforme a importância visual.
- Escolher materiais conforme sua natureza.
- Não utilizar efeitos sem justificativa.
- Evitar repetição artificial.
- Evitar grandes espaços vazios.
- Integrar objetos ao terreno.
- Preservar continuidade visual.
- Otimizar sem comprometer o resultado.
- Validar a animação completa.
- Medir desempenho sempre que possível.

As regras devem ser claras, verificáveis e aplicáveis em novos projetos.

Não crie regras rígidas que prejudiquem cenários com necessidades especiais.

---

# PARTE 8 — ENTREGÁVEIS DA AUDITORIA

Ao terminar a investigação, apresente um relatório organizado contendo:

## DOCUMENTO A — Diagnóstico da aplicação

- Arquitetura atual.
- Inventário de recursos.
- Tecnologias disponíveis.
- Sistemas incompletos.
- Problemas encontrados.
- Gargalos.
- Oportunidades de melhoria.

Inclua referências aos arquivos, módulos e componentes reais do projeto.

## DOCUMENTO B — Matriz tecnológica

Para cada tecnologia, apresente:

- Finalidade.
- Status atual na aplicação.
- Benefícios.
- Limitações.
- Custo esperado.
- Cenários recomendados.
- Cenários em que deve ser evitada.
- Dependências e compatibilidade.

## DOCUMENTO C — Matriz de perfis de mundo

Descreva como construir cada tipo de ambiente, quais técnicas utilizar e como adaptar o pipeline.

## DOCUMENTO D — Pipeline oficial de produção

Documente o processo completo, desde o briefing até a finalização.

Inclua pontos de aprovação e validação em cada etapa.

## DOCUMENTO E — Plano de evolução da aplicação

Organize as melhorias sugeridas por prioridade:

- P0: Problemas críticos que afetam a estabilidade ou a qualidade.
- P1: Melhorias com alto impacto visual ou técnico.
- P2: Melhorias incrementais.
- P3: Recursos avançados e experimentais.

Para cada item, justifique sua prioridade e dependências.

## DOCUMENTO F — Padrão de qualidade

Apresente os critérios de aprovação e o sistema de avaliação visual e técnica dos mundos.

---

# REGRAS IMPORTANTES DE EXECUÇÃO

## MODO ATUAL: AUDITORIA

Nesta primeira execução, não quero que você altere a aplicação.

Não modifique arquivos.
Não substitua sistemas.
Não instale dependências.
Não remova funcionalidades.
Não refatore componentes.
Não comece a construir um novo cenário.
Não implemente tecnologias apenas porque foram mencionadas neste documento.

Primeiro, entenda profundamente o que já existe.

Todas as recomendações devem considerar a arquitetura real da aplicação e suas limitações.

Não proponha reconstruir sistemas que já funcionam adequadamente.

Não confunda tecnologias desejáveis com tecnologias realmente necessárias.

Quando uma técnica já estiver implementada, avalie sua qualidade antes de recomendar sua substituição.

## APROVAÇÃO E IMPLEMENTAÇÃO

Ao concluir a auditoria, apresente os documentos e aguarde minha avaliação.

Quero revisar e aprovar:

1. O diagnóstico.
2. A matriz tecnológica.
3. O pipeline de produção.
4. As prioridades de evolução.
5. O padrão de qualidade.

Somente após minha autorização explícita você poderá implementar as melhorias aprovadas.

A implementação deverá ser progressiva, com escopo controlado e validação dos resultados.

## REGRA DE MEMÓRIA E PADRONIZAÇÃO

Depois de aprovarmos o processo, incorpore as diretrizes validadas ao mecanismo de instruções e produção da aplicação.

O objetivo é fazer com que os próximos mundos utilizem esse conhecimento como referência permanente.

Não presuma que uma regra está aprovada antes da minha confirmação.

---

# VISÃO FINAL DO PROJETO

Quero que a aplicação evolua de uma ferramenta que simplesmente gera ambientes 3D para um sistema que compreende as necessidades de construção de diferentes mundos.

Ela deve saber quando utilizar geometria detalhada, quando simplificar, quando trabalhar com texturas avançadas, quando usar iluminação pré-calculada, quando modularizar, quando utilizar streaming e quando determinada tecnologia simplesmente não oferece benefício relevante.

Quero combinar três pilares:

**DIREÇÃO DE ARTE:** produzir mundos visualmente ricos, convincentes, coerentes e bem compostos.

**ENGENHARIA GRÁFICA:** selecionar as tecnologias adequadas para cada situação, considerando qualidade, compatibilidade e desempenho.

**INTELIGÊNCIA DE PRODUÇÃO:** planejar, construir, avaliar e otimizar cada mundo por meio de um processo reproduzível.

Não busco a maior quantidade possível de polígonos, efeitos ou tecnologias.

Busco o melhor resultado visual possível com escolhas técnicas inteligentes.

**A qualidade de um mundo deve ser consequência de boas decisões de composição, geometria, materiais, iluminação e engenharia, e não da simples acumulação de recursos gráficos.**
