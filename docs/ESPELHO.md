# Espelho da interface (para qualquer modelo)

O espelho deixa um modelo ver e operar a interface do estúdio sem controlar um navegador: sem Chrome, sem DevTools e sem visão obrigatória. Quem responde é a própria página aberta do estúdio, pela ponte WebSocket que o servidor já mantém com ela. Basta o estúdio estar aberto em alguma janela (http://127.0.0.1:7878).

Funciona de três jeitos, do mais simples ao mais completo:

## 1. HTTP puro (qualquer modelo, qualquer linguagem)

Ver (texto, leve, serve para modelos sem visão):

```
GET http://127.0.0.1:7878/api/espelho
→ { estado: { area, shot, quadro, quadros, selecao, camera_do_shot, motor, avisos, janela },
    arvore: "# Barra do topo\n[e1] lista \"Shot aberto\" = \"EP01/SH070\" opções: ...\n[e2] botão \"ANIMAÇÃO\" · dica...",
    referencias: 100, geracao: 7 }
```

Ver (imagem da tela inteira, com as referências marcadas por cima):

```
GET http://127.0.0.1:7878/api/espelho.png            (marcar=false tira as marcas; escala=0.5 reduz)
GET http://127.0.0.1:7878/api/espelho?imagem=true    (o PNG vem em base64 no campo png)
```

Agir (sobre uma referência da última leitura):

```
POST http://127.0.0.1:7878/api/espelho
{ "ref": "e23", "acao": "clicar" }
→ { ok, estado, apareceu: [linhas novas], sumiu: [linhas que saíram], arvore, geracao }
```

| ação | campos | o que faz |
|---|---|---|
| clicar | ref, x?, y? | clica no controle; em `tela` (viewport, timeline) x e y vão de 0 a 1 |
| duplo | ref, x?, y? | duplo clique |
| digitar | ref, valor, enter? | escreve num campo ou número e dispara a mudança |
| escolher | ref, valor | escolhe numa lista pelo texto ou pelo valor da opção |
| marcar | ref, valor? | marca ou desmarca uma caixa (sem valor: inverte) |
| rolar | ref, valor | rola a região em pixels |
| arrastar | ref, x, y, x2, y2 | arrasta dentro de uma tela (gizmo, câmera, keys na timeline) |
| tecla | tecla, ref? | atalho, ex.: `ctrl+z`, `k`, `ArrowRight` |
| passar | ref | passa o mouse (mostra a dica) |

`esperar_ms` (padrão 350) controla quanto esperar antes de ler o resultado; `arvore: false` devolve só as mudanças.

As referências mudam a cada leitura (o campo `geracao` diz qual). Depois de uma ação, use as referências da árvore que veio na resposta.

## 2. MCP (modelos com cliente MCP)

`estudio_espelho { imagem?, marcar?, escala? }` devolve a imagem marcada mais o estado e a árvore em texto. `estudio_interagir { ref, acao, ... }` age e devolve as mudanças. Mesmos campos da tabela acima.

## 3. Comando genérico

Qualquer comando da página também passa por `POST /api/comando { "nome": "espelho" | "interagir" | ..., "args": {...} }`.

## Fluxo sugerido para um modelo

1. `GET /api/espelho` e ler a árvore.
2. Escolher a referência pelo texto (ex.: `botão "Inserir key"`) e mandar a ação.
3. Ler `apareceu` e `sumiu` para confirmar o efeito. Se precisar ver a imagem, `GET /api/espelho.png`.
4. Para conferir o render (e não a interface), use `estudio_capturar` ou `POST /api/comando { nome: "capturar" }`.

## Limites

- A imagem da interface é composta na própria página (DOM em SVG mais o viewport 3D desenhado por cima). Fontes podem sair um pouco diferentes da tela real; o texto da árvore é a fonte de verdade.
- Listas muito longas (ex.: 200 ossos no outliner) são cortadas em 160 itens por região, com aviso.
- Precisa de um estúdio aberto em alguma janela. Sem página aberta, o servidor responde 503.
