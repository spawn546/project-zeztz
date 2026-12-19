# Regras de produção de cenários (prompts do usuário)

Prompts que o usuário manda para orientar a construção de cenários. Ficam guardados na íntegra.

Fluxo combinado (19/12/2026):
1. Claude executa o prompt na ordem das fases, só depois do primeiro trecho animado do RED PROTOCOL.
2. O usuário aprova o resultado.
3. Só então o prompt vira **regra permanente** de produção (status abaixo muda para "regra").
4. Depois disso Claude faz uma auditoria e mostra todas as melhorias aplicadas, separadas por prioridade na pipeline.

| # | Prompt | Arquivo | Status |
|---|---|---|---|
| 1 | Refinamento visual e padronização da construção de cenários (fase 1, 7 etapas) | [fase-1-refinamento-visual.md](fase-1-refinamento-visual.md) | aguardando execução (primeiro ciclo: só diagnóstico e proposta, esperar aprovação) |
| 2 | Fase 2: reestruturação espacial, composição cinematográfica e otimização | [fase-2-reestruturacao-espacial.md](fase-2-reestruturacao-espacial.md) | aguardando a aprovação da fase 1 (texto completo recebido) |

Pedidos soltos já dados sobre cenário (19/12/2026), que entram junto com as fases:
- Construir por câmera, em blocos e corredores, a partir de um esboço (mapa + roteiro + câmeras); não gastar com mundo aberto.
- Construções de pedra grandes que preenchem o quadro, com fragmentos, iluminação própria e textura de pedra branca da referência.
- AO no raster; AO, sombra de contato e sombras no path tracing.

| 3 | Master directive: auditoria da aplicação e padronização da criação de mundos (8 partes, documentos A a F) | [diretriz-mestre-criacao-de-mundos.md](diretriz-mestre-criacao-de-mundos.md) | na fila: "após finalizar tudo". Modo auditoria (não altera nada); entregar documentos A–F; implementar e gravar as regras no sistema só após aprovação explícita |
