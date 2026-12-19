# Estúdio: plano

Um "Blender para three.js" operado por Claude junto com o usuário. Tudo do zero em three.js,
sem Blender; Tripo ou malha pronta só quando o usuário quiser acelerar.

## Como roda
- `scripts/ambiente.ps1` e `cargo build --release`
- `target/release/estudio.exe servir --projeto projetos/exemplo` e abrir http://127.0.0.1:7878
- Claude Code: `.mcp.json` registra `estudio.exe mcp` (ferramentas estudio_*)
- QA: `node ferramentas/qa.mjs <pasta> [--path]` e `node ferramentas/e2e.mjs <pasta>`

## Arquitetura
- Rust (`src/`): arquivos do projeto com histórico, tickets, ponte de comandos MCP → navegador
  por WebSocket, quadros PNG e FFmpeg (MP4, WebM, ProRes).
- Navegador (`web/`): three.js WebGPU (cai para WebGL2), módulos ES sem build.
  - `motor/receitas.js`: modelagem procedural (formas, booleanas CSG, espelho, array, tubo, torno)
  - `motor/rig.js`: template, encaixe, vínculo rígido, poses de teste com colisão
  - `motor/animacao.js`: camadas Base, Procedural (andar, respirar, olhar_para), Correções
  - `motor/render.js`: raster e path tracing (three-gpu-pathtracer WebGPU + OIDN)
  - `motor/exportar.js`: GLB com a animação assada
  - `ui/area-*.js`: Animação, Modelagem, Rig, Luz, Biblioteca, Revisão, Render

## Projeto
`projetos/<nome>/projeto.json` (fps, resolução, orçamentos, presets), `biblioteca/` (receitas
versionadas), `episodios/EPxx/SHxxx.json` (assets com versão travada, trilhas, procedurais,
overrides, portão), `tickets/`, `saidas/`.

## Feito nesta rodada (2026-12-18)
- Skinning: peças macias com pesos automáticos, meia junta contra perda de volume, pincel de pesos, edição de ossos.
- IK analítico de pernas, procedurais correr, pular, agachar e acenar.
- Névoa (FogExp2) no raster, luzes giráveis e extras por shot, + Adicionar.
- Câmera do shot: pilotar, lente, abertura, foco e DOF (viewport e render).
- Áudio por shot no render (arquivo, início, volume); cópias congeladas ao publicar versão.
- Popups de pedido, indicador de salvo, painéis redimensionáveis.

## Próximos passos
1. Teste do path tracing (adiado a pedido), incluindo névoa volumétrica nele.
2. IK de braços e segurar objeto.
3. SDF para malha (marching cubes) e scatter na modelagem.
4. Golden frames por asset e comparação automática entre versões.
5. Áudio gerado (voz e música) e mixagem de várias trilhas por shot.
