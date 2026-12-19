// Arena do RED PROTOCOL como receitas do estúdio, pela planta do ROTEIRO.md (seção 6).
// Uso: node projetos/red-protocol/ferramentas/gerar-arena.mjs
//   reescreve biblioteca/props/*.json (kit modular) e biblioteca/cenarios/arena.json (layout).
// Coordenadas: X leste/oeste, Z norte/sul (norte = -Z), Y altura, em metros. 140 × 140 m.
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..', 'biblioteca');
const r3 = (v) => v.map((x) => Math.round(x * 1000) / 1000);
const aleatorio = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

// ------------------------------------------------------------------ paleta (seção 3.1)
const MAT = {
  pedra: { textura: 'Concrete034', repeticao_m: 3, cor: '#d9d3c6', rugosidade: 1 },          // branco envelhecido
  pedra_escura: { textura: 'Rock030', repeticao_m: 2.5, cor: '#8f8a82', rugosidade: 1 },
  piso: { textura: 'Concrete048', repeticao_m: 4, cor: '#b9b4aa', rugosidade: 0.95 },
  grafite: { textura: 'MetalPlates006', repeticao_m: 1.5, cor: '#2a2c30', metalico: 0.6, rugosidade: 0.55 },
  metal: { textura: 'Metal032', repeticao_m: 1.5, cor: '#8a8e94', metalico: 0.8, rugosidade: 0.45 },
  ceramica: { textura: 'Metal016', repeticao_m: 2, cor: '#e8e4dc', metalico: 0.1, rugosidade: 0.5 },
  vermelho: { cor: '#2a0606', emissivo: '#ff2a1f', intensidade_emissiva: 3.2, rugosidade: 0.3 },
  vermelho_fraco: { cor: '#300808', emissivo: '#ff3322', intensidade_emissiva: 1.2, rugosidade: 0.4 },
  azul: { cor: '#06101e', emissivo: '#3d7bff', intensidade_emissiva: 2.6, rugosidade: 0.3 },
  violeta: { cor: '#0e0618', emissivo: '#8a4dff', intensidade_emissiva: 2.2, rugosidade: 0.3 },
  cabo: { textura: 'Rubber004', repeticao_m: 1, cor: '#1c1c1e', rugosidade: 0.8 },
  gema: { cor: '#5a0000', emissivo: '#ff1a10', intensidade_emissiva: 4, transmissao: 0.35, espessura: 0.4, ior: 1.6, rugosidade: 0.08 },
};
const mats = (...nomes) => Object.fromEntries(nomes.map((n) => [n, MAT[n]]));
const prop = (id, descricao, materiais, passos, som = { corpo: 'objeto', material: 'pedra' }) =>
  ({ id, tipo: 'prop', versao: 1, origem: 'receita', descricao, som, materiais, passos });

// ------------------------------------------------------------------ kit modular
const kit = {};

// coluna de pedra com anéis tecnológicos (vermelho emissivo)
kit.coluna = prop('coluna', 'Coluna de pedra antiga com base, capitel e anel tecnológico vermelho', mats('pedra', 'grafite', 'vermelho'), [
  { nome: 'base', tipo: 'caixa_arredondada', tamanho: [1.9, 0.6, 1.9], raio: 0.06, pos: [0, 0.3, 0], material: 'pedra' },
  { nome: 'fuste', tipo: 'cilindro', raio_topo: 0.62, raio_base: 0.72, altura: 8.4, segmentos: 20, pos: [0, 4.8, 0], material: 'pedra' },
  { nome: 'capitel', tipo: 'caixa_arredondada', tamanho: [1.8, 0.55, 1.8], raio: 0.06, pos: [0, 9.27, 0], material: 'pedra' },
  { nome: 'anel', tipo: 'cilindro', raio: 0.76, altura: 0.5, segmentos: 24, pos: [0, 2.4, 0], material: 'grafite' },
  { nome: 'anel_luz', tipo: 'cilindro', raio: 0.78, altura: 0.08, segmentos: 24, pos: [0, 2.4, 0], material: 'vermelho' },
]);
// coluna quebrada (fuste curto e fragmento caído)
kit.coluna_quebrada = prop('coluna_quebrada', 'Coluna partida ao meio, fragmento caído ao lado', mats('pedra'), [
  { nome: 'base', tipo: 'caixa_arredondada', tamanho: [1.9, 0.6, 1.9], raio: 0.06, pos: [0, 0.3, 0], material: 'pedra' },
  { nome: 'toco', tipo: 'cilindro', raio_topo: 0.66, raio_base: 0.72, altura: 3.6, segmentos: 20, pos: [0, 2.4, 0], material: 'pedra' },
  { nome: 'quebra', tipo: 'rocha', raio: 0.68, achatar: 0.35, rugosidade: 0.5, semente: 11, pos: [0, 4.2, 0], material: 'pedra' },
  { nome: 'fragmento', tipo: 'cilindro', raio: 0.64, altura: 3.2, segmentos: 20, pos: [2.2, 0.62, 0.9], rot: [0, 25, 88], material: 'pedra' },
], { corpo: 'objeto', material: 'pedra' });
// arco antigo
kit.arco = prop('arco', 'Arco monumental de pedra, 9 m de vão', mats('pedra', 'vermelho_fraco'), [
  { nome: 'pilar_e', tipo: 'caixa_arredondada', tamanho: [1.6, 7, 1.6], raio: 0.05, pos: [-5.3, 3.5, 0], material: 'pedra' },
  { nome: 'pilar_d', tipo: 'caixa_arredondada', tamanho: [1.6, 7, 1.6], raio: 0.05, pos: [5.3, 3.5, 0], material: 'pedra' },
  { nome: 'volta', tipo: 'toro', raio: 5.3, espessura: 0.8, arco: 180, pos: [0, 7, 0], escala: [1, 1, 1.8], material: 'pedra' },
  { nome: 'luz', tipo: 'caixa', tamanho: [0.12, 3, 0.05], pos: [-4.48, 3.5, 0.81], material: 'vermelho_fraco' },
  { nome: 'luz2', tipo: 'caixa', tamanho: [0.12, 3, 0.05], pos: [4.48, 3.5, 0.81], material: 'vermelho_fraco' },
]);
// muro quebrado
kit.muro_quebrado = prop('muro_quebrado', 'Trecho de muro antigo com topo irregular', mats('pedra', 'pedra_escura'), [
  { nome: 'muro_a', tipo: 'caixa_arredondada', tamanho: [5, 4.2, 1.1], raio: 0.05, pos: [-2.5, 2.1, 0], material: 'pedra' },
  { nome: 'muro_b', tipo: 'caixa_arredondada', tamanho: [3, 2.6, 1.1], raio: 0.05, pos: [1.5, 1.3, 0], rot: [0, 0, 3], material: 'pedra' },
  { nome: 'lasca', tipo: 'rocha', raio: 0.9, achatar: 0.6, rugosidade: 0.5, semente: 7, pos: [0.3, 2.9, 0], material: 'pedra' },
  { nome: 'entulho_1', tipo: 'rocha', raio: 0.7, achatar: 0.6, semente: 3, pos: [3.4, 0.25, 1.1], material: 'pedra_escura' },
  { nome: 'entulho_2', tipo: 'rocha', raio: 0.45, achatar: 0.6, semente: 9, pos: [2.6, 0.15, -1.2], material: 'pedra' },
]);
// portal circular gigante (Z -55): anel de pedra, anel tecnológico interno, luz vermelha e azul
kit.portal = prop('portal', 'Portal circular monumental: anel de pedra de 26 m, anel tecnológico interno com luz vermelha e azul', mats('pedra', 'grafite', 'vermelho', 'azul', 'metal'), [
  { nome: 'anel_pedra', tipo: 'toro', raio: 12.5, espessura: 1.5, pos: [0, 14, 0], escala: [1, 1, 1.6], material: 'pedra' },
  { nome: 'anel_tec', tipo: 'toro', raio: 11.1, espessura: 0.45, pos: [0, 14, 0], escala: [1, 1, 2.4], material: 'grafite' },
  { nome: 'luz_vermelha', tipo: 'toro', raio: 10.7, espessura: 0.09, pos: [0, 14, 0.25], material: 'vermelho' },
  { nome: 'luz_azul', tipo: 'toro', raio: 10.7, espessura: 0.06, pos: [0, 14, -0.25], material: 'azul' },
  { nome: 'base', tipo: 'caixa_arredondada', tamanho: [12, 2.2, 6], raio: 0.1, pos: [0, 1.1, 0], material: 'pedra' },
  { nome: 'escora_e', tipo: 'caixa_arredondada', tamanho: [3, 9, 4], raio: 0.1, pos: [-11.5, 4.5, 0], rot: [0, 0, -12], material: 'pedra' },
  { nome: 'escora_d', tipo: 'caixa_arredondada', tamanho: [3, 9, 4], raio: 0.1, pos: [11.5, 4.5, 0], rot: [0, 0, 12], material: 'pedra' },
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const a = (i / 8) * Math.PI * 2;
    return { nome: `trava_${i}`, tipo: 'caixa', tamanho: [1.2, 0.8, 2.6], pos: r3([Math.cos(a) * 12.5, 14 + Math.sin(a) * 12.5, 0]), rot: [0, 0, Math.round((a * 180) / Math.PI)], material: 'metal' };
  }),
]);
// plataforma central (ø36 m) com anel vermelho no piso e degraus
kit.plataforma_central = prop('plataforma_central', 'Plataforma circular de 36 m com degraus, piso de pedra e anéis de luz vermelha embutidos', mats('piso', 'pedra', 'vermelho_fraco', 'grafite'), [
  { nome: 'degrau_1', tipo: 'cilindro', raio: 18.6, altura: 0.25, segmentos: 96, pos: [0, 0.125, 0], material: 'pedra' },
  { nome: 'degrau_2', tipo: 'cilindro', raio: 18, altura: 0.5, segmentos: 96, pos: [0, 0.25, 0], material: 'piso' },
  { nome: 'anel_luz_1', tipo: 'toro', raio: 15.5, espessura: 0.06, pos: [0, 0.5, 0], rot: [90, 0, 0], material: 'vermelho_fraco' },
  { nome: 'anel_luz_2', tipo: 'toro', raio: 7, espessura: 0.05, pos: [0, 0.5, 0], rot: [90, 0, 0], material: 'vermelho_fraco' },
  ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2 + 0.26; return { nome: `raio_${i}`, tipo: 'caixa', tamanho: [0.08, 0.02, 8], pos: r3([Math.cos(a) * 11.2, 0.51, Math.sin(a) * 11.2]), rot: [0, Math.round(-a * 180 / Math.PI) + 90, 0], material: 'vermelho_fraco' }; }),
]);
// pedestal da gema
kit.pedestal = prop('pedestal', 'Pedestal de pedra com coroa tecnológica onde repousa o Red Core', mats('pedra', 'grafite', 'vermelho', 'metal'), [
  { nome: 'corpo', tipo: 'torno', pontos: [[0, 0], [1.6, 0], [1.6, 0.3], [1.15, 0.45], [0.8, 0.6], [0.7, 1.1], [0.95, 1.25], [0.95, 1.35], [0, 1.35]], segmentos: 48, pos: [0, 0.5, 0], material: 'pedra' },
  { nome: 'coroa', tipo: 'cilindro', raio: 0.9, altura: 0.12, segmentos: 48, pos: [0, 1.91, 0], material: 'grafite' },
  { nome: 'coroa_luz', tipo: 'toro', raio: 0.85, espessura: 0.025, pos: [0, 1.98, 0], rot: [90, 0, 0], material: 'vermelho' },
  ...[0, 1, 2, 3].map((i) => { const a = (i / 4) * Math.PI * 2 + 0.78; return { nome: `garra_${i}`, tipo: 'caixa', tamanho: [0.08, 0.5, 0.16], pos: r3([Math.cos(a) * 0.7, 2.15, Math.sin(a) * 0.7]), rot: [0, Math.round(-a * 180 / Math.PI), Math.cos(a) > 0 ? 14 : -14], material: 'metal' }; }),
]);
// Red Core: cristal irregular translúcido e emissivo (seção 4); animação e partículas vêm do shot
kit.red_core = prop('red_core', 'Red Core: cristal vermelho irregular, translúcido e emissivo', mats('gema'), [
  { nome: 'cristal', tipo: 'rocha', raio: 0.32, achatar: 1.6, rugosidade: 0.25, semente: 21, pos: [0, 0.45, 0], material: 'gema' },
  { nome: 'lasca_1', tipo: 'rocha', raio: 0.12, achatar: 1.8, rugosidade: 0.2, semente: 5, pos: [0.18, 0.28, 0.05], rot: [0, 0, -25], material: 'gema' },
  { nome: 'lasca_2', tipo: 'rocha', raio: 0.1, achatar: 1.8, rugosidade: 0.2, semente: 8, pos: [-0.16, 0.26, -0.08], rot: [10, 0, 30], material: 'gema' },
], { corpo: 'objeto', material: 'vidro' });
// torre destruída (X -50, Z -30)
kit.torre_destruida = prop('torre_destruida', 'Torre antiga de 22 m com o topo arrancado e blocos caídos', mats('pedra', 'pedra_escura', 'grafite', 'vermelho_fraco'), [
  { nome: 'base', tipo: 'cilindro', raio_topo: 5, raio_base: 5.6, altura: 3, segmentos: 12, pos: [0, 1.5, 0], material: 'pedra_escura' },
  { nome: 'corpo', tipo: 'cilindro', raio_topo: 4, raio_base: 4.8, altura: 16, segmentos: 12, pos: [0, 11, 0], material: 'pedra' },
  { nome: 'quebra_1', tipo: 'rocha', raio: 3.6, achatar: 0.5, rugosidade: 0.6, semente: 4, pos: [0.6, 19.6, 0], material: 'pedra' },
  { nome: 'faixa', tipo: 'cilindro', raio: 4.55, altura: 1.2, segmentos: 12, pos: [0, 8, 0], material: 'grafite' },
  { nome: 'faixa_luz', tipo: 'cilindro', raio: 4.6, altura: 0.12, segmentos: 12, pos: [0, 8, 0], material: 'vermelho_fraco' },
  { nome: 'bloco_1', tipo: 'caixa_arredondada', tamanho: [3, 2, 2.4], raio: 0.1, pos: [6.5, 1, 3], rot: [8, 30, 14], material: 'pedra' },
  { nome: 'bloco_2', tipo: 'caixa_arredondada', tamanho: [2.4, 1.6, 2], raio: 0.1, pos: [4.5, 0.8, -5.5], rot: [0, -20, -10], material: 'pedra' },
  { nome: 'bloco_3', tipo: 'rocha', raio: 1.6, achatar: 0.6, semente: 13, pos: [-6, 0.6, 2.5], material: 'pedra_escura' },
]);
// colunata tecnológica (X 40, Z -12): 2 fileiras de colunas com viga de metal e painéis
kit.colunata = prop('colunata', 'Colunata tecnológica: duas fileiras de colunas, vigas de grafite com painéis luminosos', mats('pedra', 'grafite', 'vermelho', 'azul'), [
  ...[-12, -6, 0, 6, 12].flatMap((z, i) => [
    { nome: `col_o_${i}`, tipo: 'incluir', ref: 'props/coluna', pos: [-4, 0, z] },
    { nome: `col_l_${i}`, tipo: 'incluir', ref: 'props/coluna', pos: [4, 0, z] },
  ]),
  { nome: 'viga_o', tipo: 'caixa', tamanho: [1.2, 0.9, 26], pos: [-4, 10, 0], material: 'grafite' },
  { nome: 'viga_l', tipo: 'caixa', tamanho: [1.2, 0.9, 26], pos: [4, 10, 0], material: 'grafite' },
  ...[-9, -3, 3, 9].map((z, i) => ({ nome: `travessa_${i}`, tipo: 'caixa', tamanho: [9, 0.5, 0.6], pos: [0, 10.2, z], material: 'grafite' })),
  { nome: 'painel_o', tipo: 'caixa', tamanho: [0.05, 0.35, 24], pos: [-3.37, 9.8, 0], material: 'vermelho' },
  { nome: 'painel_l', tipo: 'caixa', tamanho: [0.05, 0.35, 24], pos: [3.37, 9.8, 0], material: 'azul' },
]);
// ponte quebrada (X -5, Z 32): tabuleiro com vão no meio
kit.ponte_quebrada = prop('ponte_quebrada', 'Ponte de pedra e metal partida no meio, sobre um braço do lago', mats('pedra', 'grafite', 'metal', 'vermelho_fraco'), [
  { nome: 'pilar_n', tipo: 'caixa_arredondada', tamanho: [2.4, 4, 3.4], raio: 0.08, pos: [-9, 2, 0], material: 'pedra' },
  { nome: 'pilar_s', tipo: 'caixa_arredondada', tamanho: [2.4, 4, 3.4], raio: 0.08, pos: [9, 2, 0], material: 'pedra' },
  { nome: 'tabuleiro_o', tipo: 'caixa', tamanho: [8, 0.5, 3.6], pos: [-6.2, 4.25, 0], rot: [0, 0, -4], material: 'pedra' },
  { nome: 'tabuleiro_l', tipo: 'caixa', tamanho: [6.5, 0.5, 3.6], pos: [6.8, 4.1, 0], rot: [0, 0, 9], material: 'pedra' },
  { nome: 'viga_o', tipo: 'caixa', tamanho: [8, 0.3, 0.25], pos: [-6.2, 4.6, 1.7], rot: [0, 0, -4], material: 'grafite' },
  { nome: 'viga_l', tipo: 'caixa', tamanho: [6.5, 0.3, 0.25], pos: [6.8, 4.45, 1.7], rot: [0, 0, 9], material: 'grafite' },
  { nome: 'luz', tipo: 'caixa', tamanho: [7.6, 0.05, 0.05], pos: [-6.2, 4.78, 1.7], rot: [0, 0, -4], material: 'vermelho_fraco' },
  { nome: 'ferro_1', tipo: 'tubo', pontos: [[-2.2, 4.2, -1], [-1.4, 3.6, -1.1], [-0.9, 2.6, -0.9]], raio: 0.06, material: 'metal' },
  { nome: 'ferro_2', tipo: 'tubo', pontos: [[-2.2, 4.3, 0.8], [-1.2, 4.1, 0.9], [-0.6, 3.4, 1.2]], raio: 0.05, material: 'metal' },
  { nome: 'queda_1', tipo: 'caixa_arredondada', tamanho: [2.4, 0.5, 2.2], raio: 0.05, pos: [0.5, 0.1, 0.4], rot: [12, 20, -30], material: 'pedra' },
]);
// plataforma elevada de observação (X 40, Z 35)
kit.plataforma_elevada = prop('plataforma_elevada', 'Plataforma de observação a 6 m, estrutura de metal, escada e guarda-corpo, torre de luz', mats('grafite', 'metal', 'ceramica', 'vermelho', 'azul'), [
  ...[[-5, -4], [5, -4], [-5, 4], [5, 4]].map(([x, z], i) => ({ nome: `pilar_${i}`, tipo: 'caixa', tamanho: [0.6, 6, 0.6], pos: [x, 3, z], material: 'grafite' })),
  { nome: 'piso', tipo: 'caixa', tamanho: [11, 0.4, 9], pos: [0, 6.2, 0], material: 'ceramica' },
  { nome: 'borda_luz', tipo: 'caixa', tamanho: [11.05, 0.08, 9.05], pos: [0, 6.0, 0], material: 'vermelho' },
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ({ nome: `degrau_${i}`, tipo: 'caixa', tamanho: [1.6, 0.18, 0.5], pos: r3([-6.8, 0.25 + i * 0.5, -3.6 + i * 0.6]), material: 'metal' })),
  { nome: 'guarda_n', tipo: 'caixa', tamanho: [11, 0.06, 0.06], pos: [0, 7.4, -4.45], material: 'metal' },
  { nome: 'guarda_s', tipo: 'caixa', tamanho: [11, 0.06, 0.06], pos: [0, 7.4, 4.45], material: 'metal' },
  { nome: 'guarda_l', tipo: 'caixa', tamanho: [0.06, 0.06, 9], pos: [5.45, 7.4, 0], material: 'metal' },
  { nome: 'mastro', tipo: 'cilindro', raio: 0.18, altura: 9, pos: [4, 10.9, 3], material: 'grafite' },
  { nome: 'holofote', tipo: 'caixa_arredondada', tamanho: [1, 0.6, 0.6], raio: 0.08, pos: [4, 15.5, 3], material: 'ceramica' },
  { nome: 'holofote_luz', tipo: 'caixa', tamanho: [0.8, 0.4, 0.05], pos: [4, 15.5, 2.68], material: 'azul' },
]);
// torre de iluminação (tecnologia abandonada)
kit.torre_luz = prop('torre_luz', 'Torre de iluminação fina com emissores vermelhos', mats('grafite', 'vermelho', 'cabo'), [
  { nome: 'mastro', tipo: 'cilindro', raio_topo: 0.12, raio_base: 0.22, altura: 12, pos: [0, 6, 0], material: 'grafite' },
  { nome: 'cabeca', tipo: 'caixa_arredondada', tamanho: [0.9, 1.6, 0.5], raio: 0.06, pos: [0, 12.2, 0], material: 'grafite' },
  { nome: 'emissor_1', tipo: 'caixa', tamanho: [0.6, 0.12, 0.05], pos: [0, 12.6, 0.27], material: 'vermelho' },
  { nome: 'emissor_2', tipo: 'caixa', tamanho: [0.6, 0.12, 0.05], pos: [0, 12.2, 0.27], material: 'vermelho' },
  { nome: 'emissor_3', tipo: 'caixa', tamanho: [0.6, 0.12, 0.05], pos: [0, 11.8, 0.27], material: 'vermelho' },
  { nome: 'cabo', tipo: 'tubo', pontos: [[0.15, 10, 0], [0.8, 4, 0.4], [1.6, 0.05, 1.2], [3.5, 0.05, 1.8]], raio: 0.04, material: 'cabo' },
], { corpo: 'objeto', material: 'metal' });
// terminal abandonado com painel violeta
kit.terminal = prop('terminal', 'Terminal abandonado com tela violeta', mats('grafite', 'violeta', 'metal'), [
  { nome: 'corpo', tipo: 'caixa_arredondada', tamanho: [1.2, 1.4, 0.7], raio: 0.06, pos: [0, 0.7, 0], rot: [0, 0, 0], material: 'grafite' },
  { nome: 'tela', tipo: 'caixa', tamanho: [0.9, 0.55, 0.04], pos: [0, 1.15, 0.33], rot: [-12, 0, 0], material: 'violeta' },
  { nome: 'pe', tipo: 'caixa', tamanho: [1.4, 0.12, 0.9], pos: [0, 0.06, 0], material: 'metal' },
], { corpo: 'objeto', material: 'metal' });
// estrutura suspensa (pequena, flutua presa por cabos ao portal/colunas)
kit.estrutura_suspensa = prop('estrutura_suspensa', 'Módulo suspenso por cabos com luz azul embaixo', mats('ceramica', 'grafite', 'azul', 'cabo'), [
  { nome: 'casco', tipo: 'caixa_arredondada', tamanho: [2.4, 0.8, 1.6], raio: 0.2, pos: [0, 0, 0], material: 'ceramica' },
  { nome: 'faixa', tipo: 'caixa', tamanho: [2.42, 0.18, 1.62], pos: [0, 0, 0], material: 'grafite' },
  { nome: 'luz', tipo: 'caixa', tamanho: [1.6, 0.04, 0.9], pos: [0, -0.42, 0], material: 'azul' },
  { nome: 'cabo_1', tipo: 'tubo', pontos: [[-1, 0.4, 0], [-1.3, 4, 0], [-1.6, 9, 0]], raio: 0.025, material: 'cabo' },
  { nome: 'cabo_2', tipo: 'tubo', pontos: [[1, 0.4, 0], [1.3, 4, 0], [1.6, 9, 0]], raio: 0.025, material: 'cabo' },
]);
// escadaria de pedra
kit.escadaria = prop('escadaria', 'Escadaria larga de pedra, 6 degraus', mats('pedra'), [
  ...[0, 1, 2, 3, 4, 5].map((i) => ({ nome: `degrau_${i}`, tipo: 'caixa_arredondada', tamanho: [8, 0.3, 0.9 * (6 - i)], raio: 0.03, pos: r3([0, 0.15 + i * 0.3, -0.45 * i]), material: 'pedra' })),
]);

// ------------------------------------------------------------------ layout da arena
const inc = (nome, ref, pos, rot = [0, 0, 0], escala) => ({ nome, tipo: 'incluir', ref: `props/${ref}`, pos, rot, ...(escala ? { escala } : {}) });
const LAGO = { centro: [-42, 20], raio: [19, 13] };
const rnd = aleatorio(77);

const passos = [
  {
    nome: 'terreno', tipo: 'terreno', material: 'chao', tamanho: [220, 220], resolucao: 320, altura: 2.2, semente: 9, frequencia: 0.02, neve: 0,
    planos: [
      { centro: [0, 0], raio: 21, borda: 10, altura: 0 },                         // arena central
      { centro: LAGO.centro, raio: 15, borda: 9, altura: -1.6 },                 // bacia do lago
      { caminho: [[0, 66], [2, 48], [0, 24], [0, 18]], largura: 6, borda: 6, altura: 0 },       // entrada sul
      { caminho: [[0, -18], [0, -38], [0, -50]], largura: 10, borda: 8, altura: 0 },            // até o portal
      { caminho: [[18, -4], [32, -10], [40, -12]], largura: 7, borda: 6, altura: 0 },           // até a colunata
      { centro: [40, 35], raio: 9, borda: 6, altura: 0 },
      { centro: [-25, -10], raio: 10, borda: 8, altura: 0.3 },
      { centro: [-50, -30], raio: 9, borda: 7, altura: 0.6 },
    ],
    cores: { grama: '#4d5a36', seca: '#6e6444', terra: '#3f362e', neve: '#d3d8dc', rocha: '#6a645c' },
    texturas: { grama: 'Grass001', seca: 'Grass001', terra: 'Ground037', rocha: 'Rock030', neve: 'Snow010A' },
  },
  { nome: 'serra', tipo: 'montanhas', material: 'serra', raio: [260, 520], altura: 110, picos: 8, semente: 3, neve: 0 },
  { nome: 'lago', tipo: 'lago', centro: LAGO.centro, raio: LAGO.raio, nivel: -0.45, semente: 5, cor_raso: '#40626a', cor_fundo: '#0a1820', transparencia: 0.35, ondas: 0.45, escala_ondas: 3.2 },
  inc('portal', 'portal', [0, 0, -55]),
  inc('arco_portal_o', 'arco', [-17, 0, -50], [0, 10, 0]),
  inc('arco_portal_l', 'arco', [17, 0, -50], [0, -10, 0]),
  inc('escadaria_portal', 'escadaria', [0, 0, -46.5], [0, 0, 0]),
  inc('torre', 'torre_destruida', [-50, 0.6, -30], [0, 20, 0]),
  inc('colunata', 'colunata', [40, 0, -12], [0, 0, 0]),
  inc('plataforma', 'plataforma_central', [0, 0, 0]),
  inc('pedestal', 'pedestal', [0, 0, 0]),
  inc('red_core', 'red_core', [0, 2.0, 0]),
  inc('ponte', 'ponte_quebrada', [-5, 0, 32], [0, 0, 0]),
  inc('observacao', 'plataforma_elevada', [40, 0, 35], [0, -15, 0]),
  // ruínas ocidentais (X -25, Z -10)
  inc('ruina_muro_1', 'muro_quebrado', [-27, 0.3, -14], [0, 12, 0]),
  inc('ruina_muro_2', 'muro_quebrado', [-21, 0.3, -5], [0, -70, 0]),
  inc('ruina_arco', 'arco', [-30, 0.3, -4], [0, 80, 0], [0.8, 0.8, 0.8]),
  inc('ruina_col_1', 'coluna_quebrada', [-18, 0.3, -15], [0, 40, 0]),
  inc('ruina_col_2', 'coluna', [-33, 0.3, -12], [0, 0, 0]),
  inc('ruina_col_3', 'coluna_quebrada', [-24, 0.3, 2], [0, 160, 0]),
  // coluna que fratura no SH14 (fica no caminho entre a colunata e o centro)
  inc('coluna_fratura', 'coluna', [24, 0, -6], [0, 0, 0]),
  // colunas soltas em volta da arena central
  ...[30, 75, 115, 160, 205, 250, 295, 335].map((g, i) => {
    const a = (g * Math.PI) / 180, r = 24 + (i % 2) * 2;
    return inc(`anel_col_${i}`, i % 3 === 1 ? 'coluna_quebrada' : 'coluna', r3([Math.cos(a) * r, 0, Math.sin(a) * r]), [0, Math.round(rnd() * 90), 0]);
  }),
  // tecnologia: torres de luz, terminais, estruturas suspensas
  inc('torre_luz_1', 'torre_luz', [-12, 0, -30], [0, 30, 0]),
  inc('torre_luz_2', 'torre_luz', [14, 0, -32], [0, -40, 0]),
  inc('torre_luz_3', 'torre_luz', [-22, 0, 22], [0, 110, 0]),
  inc('torre_luz_4', 'torre_luz', [24, 0, 20], [0, 200, 0]),
  inc('terminal_1', 'terminal', [8, 0.5, -14], [0, -30, 0]),
  inc('terminal_2', 'terminal', [-30, 0.3, -18], [0, 60, 0]),
  inc('terminal_3', 'terminal', [36, 6.4, 33], [0, 180, 0]),
  inc('suspensa_1', 'estrutura_suspensa', [-8, 22, -54], [0, 0, 0]),
  inc('suspensa_2', 'estrutura_suspensa', [9, 19, -53], [0, 20, 0]),
  inc('suspensa_3', 'estrutura_suspensa', [40, 15, -12], [0, 90, 0]),
  // vegetação
  {
    nome: 'grama', tipo: 'espalhar', forma: 'grama', terreno: 'terreno', area: { tamanho: [150, 150] }, quantidade: 52000, escala: [0.7, 1.4], semente: 12, ruido: 0.4,
    cores: ['#4f5e33', '#7a7546'],
    excluir: [{ centro: [0, 0], raio: 19.5, borda: 0 }, { centro: LAGO.centro, raio: 13, borda: 0 }, { caminho: [[0, 66], [2, 48], [0, 24], [0, 18]], largura: 3, borda: 0 }, { centro: [0, -55], raio: 13, borda: 0 }, { centro: [-50, -30], raio: 6, borda: 0 }],
  },
  {
    nome: 'grama_margem', tipo: 'espalhar', forma: 'grama', terreno: 'terreno', area: { centro: LAGO.centro, raio: 24 }, quantidade: 14000, escala: [0.9, 1.7], semente: 19, altura: 0.7,
    cores: ['#3f5530', '#6a7a40'], excluir: [{ centro: LAGO.centro, raio: 15.5, borda: 0 }],
  },
  {
    nome: 'flores', tipo: 'espalhar', forma: 'flor', terreno: 'terreno', area: { centro: LAGO.centro, raio: 28 }, quantidade: 2600, escala: [0.8, 1.3], semente: 23, ruido: 0.55,
    cores: ['#c0303a', '#e06a4a'], excluir: [{ centro: LAGO.centro, raio: 15.5, borda: 0 }],
  },
  {
    nome: 'flores_ruinas', tipo: 'espalhar', forma: 'flor', terreno: 'terreno', area: { centro: [-25, -10], raio: 16 }, quantidade: 900, escala: [0.8, 1.2], semente: 29, ruido: 0.5,
    cores: ['#d8c9a8', '#a04a8a'],
  },
  {
    nome: 'arvores', tipo: 'espalhar', forma: 'arvore', especie: 'folhosa', esparsas: true, distancia_min: 7, terreno: 'terreno', area: { tamanho: [150, 150] }, quantidade: 26, altura: 9, variantes: 4, semente: 41, escala: [0.8, 1.3],
    cores_folha: ['#7a1f1c', '#9c2a22', '#b8432c', '#5e1a1d', '#c4572f'],
    excluir: [{ centro: [0, 0], raio: 28, borda: 0 }, { centro: LAGO.centro, raio: 17, borda: 0 }, { caminho: [[0, 66], [0, 18]], largura: 8, borda: 0 }, { caminho: [[0, -18], [0, -60]], largura: 22, borda: 0 }, { centro: [40, -12], raio: 12, borda: 0 }, { centro: [40, 35], raio: 9, borda: 0 }, { centro: [-50, -30], raio: 8, borda: 0 }],
  },
  {
    nome: 'pedras', tipo: 'espalhar', forma: 'rocha', terreno: 'terreno', material: 'pedra', area: { tamanho: [150, 150] }, quantidade: 160, escala: [0.3, 1.4], semente: 31, ruido: 0.5,
    cores: ['#8f8a82', '#6f6a63'], neve: 0, excluir: [{ centro: [0, 0], raio: 19.5, borda: 0 }, { centro: LAGO.centro, raio: 14, borda: 0 }],
  },
  {
    nome: 'entulho', tipo: 'espalhar', forma: 'pedrinha', terreno: 'terreno', material: 'pedra', area: { centro: [-25, -10], raio: 14 }, quantidade: 420, escala: [0.15, 0.5], semente: 37,
    cores: ['#c9c2b4', '#8f8a82'], neve: 0,
  },
];

const arena = {
  id: 'arena', tipo: 'cenario', versao: 1, origem: 'receita',
  descricao: 'Arena do RED PROTOCOL (140 × 140 m): ruínas antigas tomadas por tecnologia, portal circular ao norte, lago a oeste, plataforma central com o Red Core, ponte quebrada, plataforma elevada, entardecer.',
  som: { piso: 'pedra', ambiente: 'externo_vento' },
  materiais: { chao: { cor: '#ffffff', rugosidade: 0.95, metalico: 0 }, serra: { cor: '#ffffff', rugosidade: 0.9, metalico: 0 }, pedra: MAT.pedra_escura },
  passos,
};

fs.mkdirSync(path.join(RAIZ, 'props'), { recursive: true });
fs.mkdirSync(path.join(RAIZ, 'cenarios'), { recursive: true });
for (const [id, r] of Object.entries(kit)) fs.writeFileSync(path.join(RAIZ, 'props', `${id}.json`), JSON.stringify(r, null, 1));
fs.writeFileSync(path.join(RAIZ, 'cenarios', 'arena.json'), JSON.stringify(arena, null, 1));
console.log(`kit: ${Object.keys(kit).length} props · arena: ${passos.length} passos`);
