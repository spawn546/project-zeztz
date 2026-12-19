# Project Zeztz

Estúdio de animação 3D em three.js operado em dupla: você e uma IA (Claude) trabalham no mesmo projeto, ao vivo, no navegador. Modelos nascem de receitas em JSON (sem Blender, sem modelos de terceiros), ganham rig e animação procedural, são iluminados em raster (WebGPU) ou path tracing e saem em vídeo com som mixado.

Código 100% aberto (MIT).

## O que tem

- **Modelagem por receita**: primitivas paramétricas (loft de seções superelípticas, casca recortada da superfície, placa com chanfro e curvatura, feixe de fibras musculares, arrays, CSG) com tesselação e relevo por textura.
- **Rig e ossos**: esqueletos humanoide e quadrúpede, peças rígidas ou de pele macia com pesos automáticos e meia junta, edição de ossos e pincel de pesos.
- **Animação em camadas** (base, procedural, correções) com procedurais de locomoção: caminho, andaduras (espreita, passo, trote, galope, andar, correr), pés travados por IK, mancar, molas secundárias, respiração, olhadas, alcançar com IK de braço e prender objeto à mão.
- **Atmosfera**: céu com nuvens volumétricas, névoa, vento na grama, chuva que molha o mundo (superfícies escurecem e brilham, poças com ondinhas, respingos no chão e nos personagens, gotas acesas pelas luzes), relâmpagos, cones de luz volumétricos, giroflex, luzes que piscam.
- **Efeitos**: feixe de energia com carga, faíscas com gravidade, fumaça.
- **Câmera de cinema**: lente em mm, abertura, foco, profundidade de campo, moldura com terços, pilotar a câmera.
- **Navegação**: zoom até o ponto sob o cursor pela profundidade real da cena, duplo clique para focar, voo WASD com aceleração.
- **Render**: fila de shots, montagem de episódio, raster ou path tracing (three-gpu-pathtracer com denoise), mixagem de sons e trilha via ffmpeg.
- **Som**: análise da animação (passos, servos, impactos, câmera) e biblioteca CC0 embutida.
- **Trabalho com a IA**: servidor MCP em Rust; a IA lê e escreve receitas, shots e luzes, e você pede mudanças apontando na tela (bandeja de tickets).

## Rodar

Requisitos: Rust (stable), Node.js 20+, um navegador com WebGPU (Chrome ou Edge).

```sh
# dependências do front e das ferramentas
cd web && npm install && cd ..
cd ferramentas && npm install && cd ..

# texturas CC0 (ambientCG), opcional
node ferramentas/baixar-texturas.mjs

# servidor
cargo build --release
./target/release/estudio servir --porta 7878 --projeto projetos/showcase
```

Abra `http://127.0.0.1:7878`. Para conectar a IA pelo MCP, use `estudio mcp` (veja `.mcp.json`).

## Estrutura

```
src/                     servidor axum, CLI e MCP (Rust)
web/                     interface e motor (ES modules, three.js WebGPU + TSL)
  js/motor/              cena, receitas, rig, ossos, animação, atmosfera, chuva, efeitos, render
  js/ui/                 áreas de trabalho, timeline, câmera, navegação
projetos/showcase/       curta "Caçada" (9:16): receitas, shots, luzes, sons
  ferramentas/           geradores de personagens e a decupagem do curta
sons/                    biblioteca de sons CC0
docs/                    plano, prioridades, diário de produção e lista de correções
```

## Showcase: "Caçada"

Curta vertical de ~34 s: um Runner ferido foge de um tigre biomecânico pelo campo, atravessa um corredor de contêineres e chega a uma arena sob tempestade, onde encontra uma arma de feixe. Doze shots gerados por `projetos/showcase/ferramentas/decupagem-cacada.js` a partir de uma coreografia mestre: as câmeras são calculadas pelas posições reais dos personagens.

## Licenças

Código: MIT (veja `LICENSE`). Sons: CC0 (veja `sons/LICENCAS.md`). Texturas baixadas do ambientCG: CC0. Trilha e efeitos do showcase gerados localmente.
