# O que ainda é feito à mão (para buscar soluções)

Lista viva. Cada item diz o que eu (Claude) fiz manualmente, por que, e uma ideia de solução.
Atualizar sempre que um passo manual se repetir.

## Gerador 3D
1. **Recortar as fichas de referência em vistas.** Medi coordenadas de recorte (ffmpeg crop) para frente, lado e costas de cada personagem, drone e arma.
   Ideia: detectar as figuras da ficha sozinho (manchas de alfa, rótulos "front/side/back" por OCR) e sugerir os recortes para confirmar.
2. **Decidir qual vista é qual e descartar as ambíguas.** Por exemplo, o lado do Colossus ficou de fora porque não dava para saber de que lado era.
   Ideia: o achar_eixos já mede o IoU por eixo, então ele pode classificar e avisar quando a vista não encaixa em nenhum.
3. **Apagar setas, textos e detalhes ampliados da ficha.** Pintei caixas na ficha do rifle; o so_objeto_principal agora resolve parte disso.
   Ideia: um pincel de máscara no app.
4. **Fila de geração por script.** Escrevi o fila.mjs para gerar vários modelos em sequência.
   Ideia: fila na própria área Gerar 3D (adicionar vários, rodar à noite).
5. **Julgar a qualidade olhando captura de frente e costas.** Nenhuma métrica diz que a traseira ficou ruim.
   Ideia: nota automática por vista (texels confiáveis, ruído de cor nas áreas sem vista) e captura das 6 vistas num quadro só para o árbitro.
6. **Material por peça (parte_N → cerâmica, grafite, vermelho).** Feito à mão na receita.
   Ideia: sugerir o material pela cor média de cada parte e pela ficha (anotado nas ferramentas de textura).

## Rig e animação
7. **Rodar o rig pela linha de comando** (Blender portátil + rigar.py), escrever a receita do personagem e pôr no shot editando JSON.
   Ideia: botão "Rigar" na área Gerar 3D / Rig, que roda o rigar.py e cria a receita.
8. **Ajustar a heurística das juntas** (fatias da malha) olhando o resultado.
   Ideia: modo de encaixe visual com as juntas arrastáveis antes de calcular os pesos (a aba Ossos já faz parte disso).
9. **Decidir dispensar pose de teste** (Braço 120° na malha com axila fundida).
   Ideia: o app sugerir as poses do próprio roteiro como testes e explicar a falha.
10. **Buscar vídeos de referência de movimento** em sites de banco de imagem, um por um.
    Ideia: quadro de referências no app (link, trecho, ação, shot) e pipeline vídeo → pose (GVHMR) → rig, com aprovação de download.

## Cenário
11. **Escrever a arena inteira como código** (gerar-arena.mjs): cada prop com coordenadas e rotações digitadas a partir da planta do roteiro.
    Ideia: ler a planta (imagem ou texto) e montar um blocking automático, para depois ajustar no viewport.
12. **Ajustar céu, água e vegetação por parâmetros no JSON** e conferir no render.
    Ideia: presets de horário/clima e controles ao vivo na área Luz.

## Operação
13. **Esperar o app subir (~45 s) e recarregar a página** a cada mudança de código.
    Ideia: recarga quente de módulos do motor e carregamento mais rápido do cenário.
14. **Parar o servidor para compilar o Rust** e subir de novo.
    Ideia: compilar em outro diretório e trocar o binário sem derrubar.
15. **Registrar tudo nos docs** (CORRECOES, DIARIO, este arquivo).
    Ideia: comando MCP que anota direto, com data e status.
16. **Ler o console do navegador pela ferramenta do Chrome** quando a cena trava (o Espelho não mostra erros de JavaScript).
    Ideia: o Espelho devolver os últimos erros do console junto com o estado.
17. **Recortar e reduzir a captura do Espelho com script** para ver só o viewport.
    Ideia: /api/espelho.png?so=viewport devolver só o quadro da câmera, no tamanho pedido.

## 18. Recarregar, esperar a cena e capturar a câmera do shot
- Hoje: script `ver.sh` no scratchpad. Ele recarrega pelo Espelho, consulta o estado até ter quadros, clica em "Câmera do shot" e recorta a imagem com PIL.
- Ideia: `POST /api/espelho {"acao":"capturar_shot","quadro":N}` que já espera a cena e devolve só o quadro do shot, sem a interface em volta.

## 19. Comparar a captura com a referência
- Hoje: montagem lado a lado com PIL e julgamento meu, a olho.
- Ideia: painel de referência no app (imagem fixa ao lado do viewport) e um árbitro que dá nota por item (composição, paleta, densidade, luz).
