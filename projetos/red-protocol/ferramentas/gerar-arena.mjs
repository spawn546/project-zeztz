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
  pedra: { textura: 'PedraBranca01', repeticao_m: 4.2, cor: '#ffffff', rugosidade: 1, relevo: 1.2 },          // branco envelhecido
  pedra_escura: { textura: 'PedraBranca01', repeticao_m: 4.2, cor: '#a8a196', rugosidade: 1 },
  piso: { textura: 'Concrete048', repeticao_m: 3, cor: '#8f897f', rugosidade: 0.9 },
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
// ---------------- peças tiradas da referência (capa.png) e da planta (planta-arena.jpg)
MAT.estandarte = { textura: 'Fabric048', repeticao_m: 1, cor: '#9a1414', rugosidade: 0.9 };
MAT.branco_h = { cor: '#f2ede4', rugosidade: 0.7 };
MAT.planeta = { cor: '#2a2040', emissivo: '#d9c8f0', intensidade_emissiva: 0.9, rugosidade: 1 };
MAT.feixe = { cor: '#200000', emissivo: '#ff2b2b', intensidade_emissiva: 9, rugosidade: 1 };
MAT.janela_quente = { cor: '#2a1206', emissivo: '#ff8a3a', intensidade_emissiva: 2.4, rugosidade: 0.5 };

/** Letra H (marca HAZE) em três barras, de frente para +Z. */
const letraH = (pre, [x, y, z], alt, mat, prof = 0.08) => {
  const l = alt * 0.62, b = alt * 0.2;
  return [
    { nome: `${pre}_h1`, tipo: 'caixa', tamanho: [b, alt, prof], pos: r3([x - l / 2 + b / 2, y, z]), material: mat },
    { nome: `${pre}_h2`, tipo: 'caixa', tamanho: [b, alt, prof], pos: r3([x + l / 2 - b / 2, y, z]), material: mat },
    { nome: `${pre}_h3`, tipo: 'caixa', tamanho: [l - 2 * b, b, prof], pos: r3([x, y, z]), material: mat },
  ];
};

// portal norte da planta: dois arcos concêntricos partidos, anel central, torre-agulha com o feixe vermelho
kit.portal = prop('portal', 'Portal norte (planta 1 + capa): dois arcos concêntricos de 25 m partidos no topo, anel central de 12 m, torre-agulha de 46 m com feixe vermelho até o céu, plataforma com escadas', mats('pedra', 'pedra_escura', 'grafite', 'vermelho', 'azul', 'metal', 'feixe'), [
  // arco externo em dois trechos (quebra no alto, como na planta)
  { nome: 'arco_ext_o', tipo: 'toro', raio: 25, espessura: 1.6, arco: 84, pos: [0, 2, 0], rot: [0, 0, 93], escala: [1, 1, 2.2], material: 'pedra' },
  { nome: 'arco_ext_l', tipo: 'toro', raio: 25, espessura: 1.6, arco: 84, pos: [0, 2, 0], rot: [0, 0, 3], escala: [1, 1, 2.2], material: 'pedra' },
  { nome: 'arco_ext_luz_o', tipo: 'toro', raio: 23.6, espessura: 0.12, arco: 82, pos: [0, 2, 1.6], rot: [0, 0, 94], material: 'vermelho' },
  { nome: 'arco_ext_luz_l', tipo: 'toro', raio: 23.6, espessura: 0.12, arco: 82, pos: [0, 2, 1.6], rot: [0, 0, 4], material: 'vermelho' },
  // arco interno, atrás, tecnológico
  { nome: 'arco_int', tipo: 'toro', raio: 19, espessura: 0.9, arco: 180, pos: [0, 2, -6], escala: [1, 1, 3], material: 'grafite' },
  { nome: 'arco_int_luz', tipo: 'toro', raio: 18.2, espessura: 0.08, arco: 180, pos: [0, 2, -4.6], material: 'azul' },
  ...[20, 45, 70, 110, 135, 160].map((g, i) => { const a = (g * Math.PI) / 180; return { nome: `costela_${i}`, tipo: 'caixa', tamanho: [1.4, 3.6, 3.4], pos: r3([Math.cos(a) * 25, 2 + Math.sin(a) * 25, 0]), rot: [0, 0, g - 90], material: 'metal' }; }),
  // anel central (a "roda" no meio do portal)
  { nome: 'anel', tipo: 'toro', raio: 6.5, espessura: 1.1, pos: [0, 13, -2], escala: [1, 1, 1.8], material: 'pedra_escura' },
  { nome: 'anel_luz', tipo: 'toro', raio: 5.5, espessura: 0.1, pos: [0, 13, -1], material: 'vermelho' },
  // torre-agulha atrás do anel e o feixe
  { nome: 'agulha_base', tipo: 'caixa_arredondada', tamanho: [7, 14, 7], raio: 0.2, pos: [0, 7, -14], material: 'pedra_escura' },
  { nome: 'agulha', tipo: 'cilindro', raio_topo: 1.2, raio_base: 3.2, altura: 34, segmentos: 8, pos: [0, 31, -14], material: 'pedra' },
  { nome: 'agulha_faixas', tipo: 'cilindro', raio_topo: 1.9, raio_base: 2.4, altura: 1.2, segmentos: 8, pos: [0, 36, -14], material: 'grafite' },
  { nome: 'feixe', tipo: 'cilindro', raio: 0.35, altura: 420, segmentos: 12, pos: [0, 258, -14], material: 'feixe' },
  // plataforma elevada do portão com duas escadas (planta)
  { nome: 'plataforma', tipo: 'caixa_arredondada', tamanho: [44, 3, 16], raio: 0.15, pos: [0, 1.5, -4], material: 'pedra' },
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({ nome: `escada_${i}`, tipo: 'caixa', tamanho: [9, 0.3 * (i + 1), 0.6], pos: r3([0, 0.15 * (i + 1), 7.4 - i * 0.6]), material: 'pedra' })),
  ...[-16, 16].flatMap((x, k) => [0, 1, 2].map((j) => ({ nome: `luz_plat_${k}_${j}`, tipo: 'caixa', tamanho: [0.5, 0.5, 0.06], pos: [x + (j - 1) * 4, 2.2, 4.04], material: 'vermelho' }))),
]);

// prédio monumental em ruína (capa: blocos com H, janelas quentes, painel azul)
kit.predio_ruina = prop('predio_ruina', 'Bloco monumental de pedra em ruína: três andares recuados, janelas quentes, H azul luminoso, topo quebrado', mats('pedra', 'pedra_escura', 'grafite', 'azul', 'janela_quente', 'vermelho_fraco'), [
  { nome: 'base', tipo: 'caixa_arredondada', tamanho: [18, 8, 12], raio: 0.2, pos: [0, 4, 0], material: 'pedra' },
  { nome: 'meio', tipo: 'caixa_arredondada', tamanho: [14, 8, 10], raio: 0.2, pos: [-1, 12, -0.5], material: 'pedra' },
  { nome: 'topo', tipo: 'caixa_arredondada', tamanho: [8, 6, 8], raio: 0.2, pos: [-3, 19, -1], material: 'pedra_escura' },
  { nome: 'quebra', tipo: 'rocha', raio: 3, achatar: 0.5, rugosidade: 0.6, semente: 17, pos: [4, 16.5, 0], material: 'pedra' },
  { nome: 'portico', tipo: 'caixa', tamanho: [5, 5.4, 1.2], pos: [3.5, 2.7, 5.6], material: 'grafite' },
  { nome: 'painel_h', tipo: 'caixa', tamanho: [4, 4, 0.3], pos: [3.5, 3, 6.2], material: 'grafite' },
  ...letraH('h_azul', [3.5, 3, 6.4], 2.8, 'azul'),
  ...[-6, -3, 0].map((x, i) => ({ nome: `janela_${i}`, tipo: 'caixa', tamanho: [1, 2.2, 0.1], pos: [x, 12, 4.55], material: i === 1 ? 'janela_quente' : 'vermelho_fraco' })),
  ...[-5, -1, 3].map((x, i) => ({ nome: `fresta_${i}`, tipo: 'caixa', tamanho: [0.4, 2.8, 0.1], pos: [x, 5, 6.05], material: 'janela_quente' })),
  ...letraH('h_gravado', [-1, 13.5, 4.56], 5, 'pedra_escura', 0.12),
]);

// estandarte vermelho com H branco, pendurado
kit.estandarte = prop('estandarte', 'Estandarte vermelho com o H branco da HAZE, 7 m', mats('estandarte', 'branco_h', 'metal'), [
  { nome: 'barra', tipo: 'cilindro', raio: 0.06, altura: 2.8, pos: [0, 7, 0], rot: [0, 0, 90], material: 'metal' },
  { nome: 'pano', tipo: 'caixa', tamanho: [2.4, 6.4, 0.04], pos: [0, 3.8, 0], material: 'estandarte' },
  { nome: 'ponta', tipo: 'cone', raio: 1.2, altura: 0.9, segmentos: 3, pos: [0, 0.3, 0], rot: [180, 0, 0], escala: [1, 1, 0.03], material: 'estandarte' },
  ...letraH('h', [0, 5.2, 0.04], 1.5, 'branco_h', 0.02),
], { corpo: 'objeto', material: 'tecido' });

// aqueduto de arcos (lado direito da capa)
kit.aqueduto = prop('aqueduto', 'Aqueduto/arcada de 6 vãos sobre pilares, passarela no topo com faixa de luz violeta', mats('pedra', 'pedra_escura', 'violeta', 'janela_quente'), [
  ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ nome: `pilar_${i}`, tipo: 'caixa_arredondada', tamanho: [1.8, 11, 2.6], raio: 0.08, pos: [i * 7 - 21, 5.5, 0], material: 'pedra' })),
  ...[0, 1, 2, 3, 4, 5].map((i) => ({ nome: `volta_${i}`, tipo: 'toro', raio: 2.6, espessura: 0.6, arco: 180, pos: [i * 7 - 17.5, 11, 0], escala: [1, 1, 2.2], material: 'pedra' })),
  { nome: 'tabuleiro', tipo: 'caixa', tamanho: [46, 1.6, 3.2], pos: [0, 14.4, 0], material: 'pedra_escura' },
  { nome: 'faixa', tipo: 'caixa', tamanho: [44, 0.2, 0.06], pos: [0, 13.4, 1.63], material: 'violeta' },
  ...[1, 3, 5].map((i) => ({ nome: `lume_${i}`, tipo: 'caixa', tamanho: [0.5, 1.2, 0.1], pos: [i * 7 - 21, 8, 1.35], material: 'janela_quente' })),
]);

// fortaleza oeste (planta 2): torre quadrada com ameias, muros, arcos partidos, escada
kit.fortaleza = prop('fortaleza', 'Fortaleza oeste em ruína: torre quadrada com ameias, muros partidos, dois arcos e escada', mats('pedra', 'pedra_escura', 'vermelho_fraco'), [
  { nome: 'torre', tipo: 'caixa_arredondada', tamanho: [9, 16, 9], raio: 0.15, pos: [0, 8, 0], material: 'pedra' },
  ...[[-3.6, -3.6], [0, -3.6], [3.6, -3.6], [-3.6, 3.6], [0, 3.6], [3.6, 3.6], [-3.6, 0], [3.6, 0]].map(([x, z], i) => ({ nome: `ameia_${i}`, tipo: 'caixa', tamanho: [1.6, 1.4, 1.6], pos: [x, 16.7, z], material: 'pedra' })),
  { nome: 'buraco', tipo: 'rocha', raio: 2, achatar: 0.8, semente: 23, pos: [4.2, 11, 1], material: 'pedra_escura' },
  { nome: 'janela', tipo: 'caixa', tamanho: [0.6, 2, 0.1], pos: [-1.5, 9, 4.55], material: 'vermelho_fraco' },
  { nome: 'muro_n', tipo: 'caixa_arredondada', tamanho: [16, 7, 1.6], raio: 0.1, pos: [11, 3.5, -4], material: 'pedra' },
  { nome: 'muro_n_quebra', tipo: 'rocha', raio: 2.4, achatar: 0.5, semente: 29, pos: [18, 6.5, -4], material: 'pedra' },
  { nome: 'muro_s', tipo: 'caixa_arredondada', tamanho: [10, 4.5, 1.6], raio: 0.1, pos: [9, 2.25, 9], rot: [0, -15, 4], material: 'pedra' },
  { nome: 'arco_1', tipo: 'toro', raio: 2.6, espessura: 0.7, arco: 180, pos: [8, 7, -4], escala: [1, 1, 2.3], material: 'pedra' },
  { nome: 'arco_2', tipo: 'toro', raio: 2.6, espessura: 0.7, arco: 140, pos: [14, 7, -4], escala: [1, 1, 2.3], material: 'pedra' },
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ nome: `degrau_${i}`, tipo: 'caixa', tamanho: [3.2, 0.45 * (i + 1), 1], pos: r3([5.5, 0.225 * (i + 1), 4.5 + i * 0.9]), material: 'pedra_escura' })),
]);

// nave ao longe (capa: naves cruzando o céu)
kit.nave = prop('nave', 'Nave de transporte distante, casco claro e luzes azuis', mats('ceramica', 'grafite', 'azul', 'vermelho'), [
  { nome: 'casco', tipo: 'capsula', raio: 2.2, comprimento: 16, pos: [0, 0, 0], rot: [0, 0, 90], escala: [1, 1, 0.55], material: 'ceramica' },
  { nome: 'dorso', tipo: 'caixa_arredondada', tamanho: [12, 1.4, 3], raio: 0.4, pos: [-1, 1.5, 0], material: 'grafite' },
  { nome: 'asa', tipo: 'caixa', tamanho: [6, 0.3, 11], pos: [-3, -0.3, 0], material: 'grafite' },
  { nome: 'motor_1', tipo: 'cilindro', raio: 0.9, altura: 0.3, pos: [-10, 0, 1.4], rot: [0, 0, 90], material: 'azul' },
  { nome: 'motor_2', tipo: 'cilindro', raio: 0.9, altura: 0.3, pos: [-10, 0, -1.4], rot: [0, 0, 90], material: 'azul' },
  { nome: 'luzes', tipo: 'caixa', tamanho: [10, 0.15, 0.1], pos: [0, 0.3, 1.25], material: 'azul' },
  { nome: 'pisca', tipo: 'esfera', raio: 0.3, pos: [7.5, 0.6, 0], material: 'vermelho' },
]);

// planeta/anel no céu (capa: arco claro gigante)
kit.planeta = prop('planeta', 'Arco de planeta no céu do entardecer (fundo, emissivo fraco)', mats('planeta'), [
  { nome: 'arco', tipo: 'toro', raio: 520, espessura: 34, arco: 70, pos: [0, 0, 0], escala: [1, 1, 0.08], material: 'planeta' },
]);

// pórtico sul (planta 8): pilares do portão com luzes, barricadas e caixas
kit.portao_sul = prop('portao_sul', 'Entrada sul: dois pilares de portão com luz vermelha e azul, muretas, barricadas e caixas', mats('pedra', 'grafite', 'vermelho', 'azul', 'metal'), [
  { nome: 'pilar_o', tipo: 'caixa_arredondada', tamanho: [3, 7, 3], raio: 0.1, pos: [-6, 3.5, 0], material: 'pedra' },
  { nome: 'pilar_l', tipo: 'caixa_arredondada', tamanho: [3, 7, 3], raio: 0.1, pos: [6, 3.5, 0], material: 'pedra' },
  { nome: 'luz_o', tipo: 'caixa', tamanho: [0.3, 3, 0.06], pos: [-6, 3.5, -1.53], material: 'vermelho' },
  { nome: 'luz_l', tipo: 'caixa', tamanho: [0.3, 3, 0.06], pos: [6, 3.5, -1.53], material: 'azul' },
  { nome: 'mureta_o', tipo: 'caixa', tamanho: [12, 1.6, 1.2], pos: [-13.5, 0.8, 0], material: 'pedra' },
  { nome: 'mureta_l', tipo: 'caixa', tamanho: [12, 1.6, 1.2], pos: [13.5, 0.8, 0], material: 'pedra' },
  ...[[-3.5, -6, 20], [4, -9, -30], [-2, -13, 75]].map(([x, z, r], i) => ({ nome: `barricada_${i}`, tipo: 'caixa', tamanho: [3, 1.1, 0.6], pos: [x, 0.55, z], rot: [0, r, 0], material: 'grafite' })),
  ...[[-8, -5], [-8.9, -4.6], [8.5, -7], [9.2, -8.1]].map(([x, z], i) => ({ nome: `caixa_${i}`, tipo: 'caixa_arredondada', tamanho: [1.1, 0.9, 0.9], raio: 0.04, pos: [x, 0.45 + (i % 2) * 0.9, z], rot: [0, i * 17, 0], material: 'grafite' })),
]);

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
// arena central (planta 4): quatro escadarias e oito pilares de luz em volta
kit.plataforma_central.passos.push(
  ...[0, 90, 180, 270].flatMap((g, k) => {
    const a = (g * Math.PI) / 180;
    return [0, 1, 2].map((i) => ({ nome: `escada_${k}_${i}`, tipo: 'caixa', tamanho: [8, 0.18, 0.7], pos: r3([Math.cos(a) * (18.9 + i * 0.7), 0.42 - i * 0.16, Math.sin(a) * (18.9 + i * 0.7)]), rot: [0, -g + 90, 0], material: 'pedra' }));
  }),
  ...[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].flatMap((g, k) => {
    const a = (g * Math.PI) / 180, x = Math.cos(a) * 17.2, z = Math.sin(a) * 17.2;
    return [
      { nome: `pilar_${k}`, tipo: 'caixa_arredondada', tamanho: [1.4, 3.2, 1.4], raio: 0.08, pos: r3([x, 2.1, z]), rot: [0, -g, 0], material: 'pedra' },
      { nome: `pilar_luz_${k}`, tipo: 'caixa', tamanho: [1.42, 0.14, 1.42], pos: r3([x, 3.2, z]), rot: [0, -g, 0], material: 'vermelho_fraco' },
    ];
  }),
  { nome: 'anel_piso', tipo: 'cilindro', raio: 11, altura: 0.04, segmentos: 96, pos: [0, 0.51, 0], material: 'pedra' },
);
kit.plataforma_central.materiais = mats('piso', 'pedra', 'vermelho_fraco', 'grafite');

// colunata leste (planta 3): passarela elevada em L com colunas e pilones de energia
kit.colunata = prop('colunata', 'Colunata leste em L: passarela de pedra a 3 m sobre colunas, pilones de energia azul e violeta, escada', mats('pedra', 'pedra_escura', 'grafite', 'vermelho', 'azul', 'violeta'), [
  { nome: 'deck_a', tipo: 'caixa', tamanho: [7, 0.8, 34], pos: [0, 3, 0], material: 'pedra' },
  { nome: 'deck_b', tipo: 'caixa', tamanho: [24, 0.8, 7], pos: [-8.5, 3, -20.5], material: 'pedra' },
  ...[-15, -9, -3, 3, 9, 15].flatMap((z, i) => [
    { nome: `col_o_${i}`, tipo: 'incluir', ref: 'props/coluna', pos: [-3.2, 0, z], escala: [0.7, 0.7, 0.7] },
    { nome: `col_l_${i}`, tipo: 'incluir', ref: 'props/coluna', pos: [3.2, 0, z], escala: [0.7, 0.7, 0.7] },
  ]),
  ...[-4, -10, -16].map((x, i) => ({ nome: `col_b_${i}`, tipo: 'incluir', ref: 'props/coluna', pos: [x, 0, -23.5], escala: [0.7, 0.7, 0.7] })),
  { nome: 'viga', tipo: 'caixa', tamanho: [0.8, 0.7, 34], pos: [3.2, 6.9, 0], material: 'grafite' },
  { nome: 'viga_luz', tipo: 'caixa', tamanho: [0.05, 0.25, 32], pos: [2.78, 6.9, 0], material: 'vermelho' },
  ...[-12, 0, 12].flatMap((z, i) => [
    { nome: `pilone_${i}`, tipo: 'caixa_arredondada', tamanho: [0.9, 4, 0.9], raio: 0.1, pos: [-2.4, 5.4, z], material: 'grafite' },
    { nome: `pilone_luz_${i}`, tipo: 'caixa', tamanho: [0.2, 3.2, 0.95], pos: [-2.4, 5.4, z], material: i === 1 ? 'violeta' : 'azul' },
  ]),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({ nome: `escada_${i}`, tipo: 'caixa', tamanho: [0.6, 3 - (i + 1) * 0.3, 4], pos: r3([-3.8 - i * 0.6, (3 - (i + 1) * 0.3) / 2, 10]), material: 'pedra' })),
]);

// ponte da planta cruza a ravina de norte a sul
kit.ponte_quebrada.descricao = 'Ponte antiga de pedra partida no meio, sobre a ravina que sai do lago';

// ------------------------------------------------------------------ layout da arena
const inc = (nome, ref, pos, rot = [0, 0, 0], escala) => ({ nome, tipo: 'incluir', ref: `props/${ref}`, pos, rot, ...(escala ? { escala } : {}) });
const LAGO = { centro: [-42, 20], raio: [19, 13] };
const rnd = aleatorio(77);
const RAVINA = [[-26, 31], [-12, 32], [0, 33], [12, 31], [24, 34]];
const ARENA = { centro: [0, 0], raio: 22, borda: 0 };
// rampa, caminho de pedra e escadaria norte da arena (gerar-arena-central.mjs) ficam limpos
const EXC_ARENA = [{ caminho: [[12.5, 41], [12.5, 12]], largura: 4.5, borda: 0 }, { caminho: [[-5, 31], [0, 24], [1, 19]], largura: 3.5, borda: 0 }, { caminho: [[0, 24], [6.5, 30.5], [12.5, 40]], largura: 3.5, borda: 0 }, { caminho: [[0, -17], [0, -30]], largura: 8, borda: 0 }];
const VERDE = ['#2f4a26', '#3e5a2c', '#4a6630', '#29401f', '#56703a'];
const VERMELHA = ['#7a1f1c', '#9c2a22', '#b8432c', '#5e1a1d', '#c4572f'];

const passos = [
  {
    nome: 'terreno', tipo: 'terreno', material: 'chao', tamanho: [240, 240], resolucao: 360, altura: 2.6, semente: 9, frequencia: 0.022, neve: 0,
    planos: [
      { centro: [0, 0], raio: 21, borda: 10, altura: 0 },
      { centro: LAGO.centro, raio: 15, borda: 9, altura: -1.8 },
      { caminho: RAVINA, largura: 4, borda: 5, altura: -6 },                     // ravina (planta 7)
      { caminho: [[0, 66], [2, 48], [0, 38]], largura: 6, borda: 5, altura: 0 },
      { caminho: [[0, 27], [0, 18]], largura: 6, borda: 4, altura: 0 },
      { caminho: [[0, -18], [0, -40]], largura: 10, borda: 8, altura: 0 },
      { caminho: [[16, -6], [30, -10]], largura: 7, borda: 6, altura: 0 },
      { centro: [40, 35], raio: 9, borda: 6, altura: 0 },
      { centro: [-25, -10], raio: 12, borda: 8, altura: 0.3 },
      { centro: [-50, -30], raio: 12, borda: 7, altura: 0.6 },
      { centro: [0, -60], raio: 26, borda: 10, altura: 0 },
    ],
    cores: { grama: '#3f5230', seca: '#6a6342', terra: '#3a322b', neve: '#d3d8dc', rocha: '#5e5952' },
    texturas: { grama: 'Grass001', seca: 'Grass001', terra: 'Ground037', rocha: 'Rock030', neve: 'Snow010A' },
  },
  { nome: 'serra', tipo: 'montanhas', material: 'serra', raio: [200, 420], altura: 90, picos: 10, semente: 3, neve: 0 },
  { nome: 'lago', tipo: 'lago', centro: LAGO.centro, raio: LAGO.raio, nivel: -0.5, semente: 5, cor_raso: '#3a5a66', cor_fundo: '#081520', transparencia: 0.3, ondas: 0.35, escala_ondas: 3.2 },
  // norte: portal com escadaria, arcos laterais e estandartes
  inc('portal', 'portal', [0, 0, -58]),
  inc('arco_portal_o', 'arco', [-30, 0, -52], [0, 25, 0], [1.3, 1.3, 1.3]),
  inc('arco_portal_l', 'arco', [30, 0, -52], [0, -25, 0], [1.3, 1.3, 1.3]),
  inc('estandarte_p1', 'estandarte', [-11, 3, -49.9]), inc('estandarte_p2', 'estandarte', [11, 3, -49.9]),
  // prédios monumentais (capa): fecham o horizonte norte e leste, ficam grandes atrás de tudo
  inc('predio_ne', 'predio_ruina', [34, 0, -50], [0, -30, 0], [1.4, 1.4, 1.4]),
  inc('predio_no', 'predio_ruina', [-36, 0, -54], [0, 35, 0], [1.2, 1.3, 1.2]),
  inc('predio_l', 'predio_ruina', [62, 0, -20], [0, -80, 0], [1.3, 1.6, 1.3]),
  inc('estandarte_pr1', 'estandarte', [37, 6, -40], [0, -30, 0]),
  inc('aqueduto', 'aqueduto', [58, 0, 12], [0, -95, 0]),
  inc('aqueduto_2', 'aqueduto', [44, 0, -40], [0, -40, 0], [1, 1.2, 1]),
  // oeste: fortaleza e torre destruída
  inc('fortaleza', 'fortaleza', [-34, 0.3, -12], [0, 10, 0]),
  inc('torre', 'torre_destruida', [-50, 0.6, -30], [0, 20, 0]),
  inc('ruina_muro_1', 'muro_quebrado', [-20, 0.3, -18], [0, 12, 0]),
  inc('ruina_col_1', 'coluna_quebrada', [-18, 0.3, -6], [0, 40, 0]),
  inc('ruina_col_3', 'coluna_quebrada', [-26, 0.3, 4], [0, 160, 0]),
  inc('estandarte_f', 'estandarte', [-29.5, 6, -7.6], [0, 10, 0]),
  // leste: colunata em L
  inc('colunata', 'colunata', [46, 0, -4], [0, -10, 0]),
  inc('coluna_fratura', 'coluna', [24, 0, -6]),
  // centro
  // arena central em blocos próprios (gerar-arena-central.mjs): exterior alto e subsolo
  inc('arena_exterior', 'arena_exterior', [0, 0, 0]),
  inc('arena_subsolo', 'arena_subsolo', [0, 0, 0]),
  // sul
  inc('ponte', 'ponte_quebrada', [-5, 0, 32], [0, 90, 0]),
  inc('observacao', 'plataforma_elevada', [40, 0, 35], [0, -15, 0]),
  inc('portao_sul', 'portao_sul', [0, 0, 62]),
  // tecnologia espalhada
  inc('torre_luz_1', 'torre_luz', [-12, 0, -32], [0, 30, 0]),
  inc('torre_luz_2', 'torre_luz', [14, 0, -34], [0, -40, 0]),
  inc('torre_luz_3', 'torre_luz', [-24, 0, 26], [0, 110, 0]),
  inc('torre_luz_4', 'torre_luz', [24, 0, 20], [0, 200, 0]),
  inc('terminal_1', 'terminal', [14, 6, -6], [0, -60, 0]),
  inc('terminal_2', 'terminal', [-30, 0.3, -2], [0, 60, 0]),
  inc('terminal_3', 'terminal', [36, 6.4, 33], [0, 180, 0]),
  inc('suspensa_1', 'estrutura_suspensa', [-9, 24, -56]),
  inc('suspensa_2', 'estrutura_suspensa', [10, 21, -55], [0, 20, 0]),
  inc('suspensa_3', 'estrutura_suspensa', [46, 16, -4], [0, 90, 0]),
  // céu: planeta e naves (fundo); o feixe vem do portal
  inc('planeta', 'planeta', [420, 260, -620], [0, -35, 120]),
  inc('nave_1', 'nave', [40, 70, -190], [0, 160, -4], [1.4, 1.4, 1.4]),
  inc('nave_2', 'nave', [120, 78, -160], [0, 170, -2], [2, 2, 2]),
  // fundo: silhuetas grandes além da arena, a névoa apaga (o mundo parece continuar)
  ...[[-110, -95, 2.4], [-40, -130, 2.8], [70, -120, 2.2], [125, -40, 2.6], [-130, 10, 2.3], [110, 70, 2.0]].map(([x, z, e], i) =>
    inc(`silhueta_${i}`, i % 2 ? 'predio_ruina' : 'torre_destruida', [x, -2, z], [0, Math.round(rnd() * 360), 0], [e, e * 1.3, e])),
  // pedras grandes de primeiro plano em volta do lago (truque: enquadram a câmera)
  ...[[-60, 30, 3.2, 1], [-58, 8, 2.4, 2], [-26, 28, 2, 3], [-48, 36, 2.6, 4], [-33, 6, 1.8, 5], [-64, 18, 2.2, 6]].map(([x, z, r, s], i) =>
    ({ nome: `pedra_grande_${i}`, tipo: 'rocha', raio: r, achatar: 0.62, rugosidade: 0.45, semente: 50 + s, pos: [x, r * 0.2 - 0.6, z], rot: [0, s * 47, 0], material: 'pedra' })),
  // vegetação densa
  {
    nome: 'grama', tipo: 'espalhar', forma: 'grama', terreno: 'terreno', area: { tamanho: [170, 170] }, quantidade: 40000, escala: [0.7, 1.2], semente: 12, ruido: 0.3, altura: 0.5,
    cores: ['#3d5a2a', '#6e7a40'],
    excluir: [ARENA, ...EXC_ARENA, { centro: LAGO.centro, raio: 13.5, borda: 0 }, { caminho: [[0, 66], [2, 48], [0, 24], [0, 18]], largura: 3, borda: 0 }, { centro: [0, -60], raio: 22, borda: 0 }, { caminho: RAVINA, largura: 3, borda: 0 }],
  },
  {
    nome: 'grama_alta', tipo: 'espalhar', forma: 'grama', terreno: 'terreno', area: { centro: LAGO.centro, raio: 30 }, quantidade: 22000, escala: [0.9, 1.4], semente: 19, altura: 0.75,
    cores: ['#34502a', '#5f7038'], excluir: [{ centro: LAGO.centro, raio: 15.5, borda: 0 }],
  },
  { nome: 'flores', tipo: 'espalhar', forma: 'flor', terreno: 'terreno', area: { centro: LAGO.centro, raio: 32 }, quantidade: 4200, escala: [0.9, 1.5], semente: 23, ruido: 0.5, cores: ['#7a4ad8', '#a070f0'], excluir: [{ centro: LAGO.centro, raio: 15.5, borda: 0 }] },
  { nome: 'flores_vermelhas', tipo: 'espalhar', forma: 'flor', terreno: 'terreno', area: { tamanho: [150, 150] }, quantidade: 3000, escala: [0.8, 1.3], semente: 24, ruido: 0.65, cores: ['#c0303a', '#e06a4a'], excluir: [ARENA, ...EXC_ARENA, { centro: LAGO.centro, raio: 15.5, borda: 0 }] },
  { nome: 'flores_ruinas', tipo: 'espalhar', forma: 'flor', terreno: 'terreno', area: { centro: [-28, -10], raio: 18 }, quantidade: 1400, escala: [0.8, 1.2], semente: 29, ruido: 0.5, cores: ['#d8c9a8', '#a04a8a'] },
  {
    nome: 'arvores_vermelhas', tipo: 'espalhar', forma: 'arvore', especie: 'folhosa', esparsas: true, distancia_min: 8, terreno: 'terreno', area: { tamanho: [150, 150] }, quantidade: 22, altura: 11, variantes: 4, semente: 41, escala: [0.9, 1.4],
    cores_folha: VERMELHA,
    excluir: [...EXC_ARENA, { centro: [0, 0], raio: 27, borda: 0 }, { centro: LAGO.centro, raio: 16.5, borda: 0 }, { caminho: [[0, 66], [0, 18]], largura: 8, borda: 0 }, { centro: [0, -58], raio: 26, borda: 0 }, { centro: [46, -4], raio: 20, borda: 0 }, { centro: [40, 35], raio: 9, borda: 0 }, { centro: [-50, -30], raio: 8, borda: 0 }, { caminho: RAVINA, largura: 5, borda: 0 }],
  },
  {
    nome: 'arvores_verdes', tipo: 'espalhar', forma: 'arvore', especie: 'folhosa', esparsas: true, distancia_min: 6, terreno: 'terreno', area: { tamanho: [200, 200] }, quantidade: 70, altura: 10, variantes: 4, semente: 57, escala: [0.8, 1.5],
    cores_folha: VERDE,
    excluir: [...EXC_ARENA, { centro: [0, 0], raio: 30, borda: 0 }, { centro: LAGO.centro, raio: 16.5, borda: 0 }, { caminho: [[0, 66], [0, 18]], largura: 8, borda: 0 }, { centro: [0, -58], raio: 28, borda: 0 }, { centro: [46, -4], raio: 20, borda: 0 }, { centro: [40, 35], raio: 9, borda: 0 }, { caminho: RAVINA, largura: 5, borda: 0 }],
  },
  {
    nome: 'arbustos', tipo: 'espalhar', forma: 'arvore', especie: 'folhosa', esparsas: true, distancia_min: 2.5, terreno: 'terreno', area: { tamanho: [160, 160] }, quantidade: 220, altura: 2.2, variantes: 3, semente: 63, escala: [0.6, 1.2],
    cores_folha: VERDE, excluir: [ARENA, ...EXC_ARENA, { centro: LAGO.centro, raio: 15, borda: 0 }, { caminho: [[0, 66], [0, 18]], largura: 5, borda: 0 }, { centro: [0, -58], raio: 22, borda: 0 }],
  },
  {
    nome: 'pedras', tipo: 'espalhar', forma: 'rocha', terreno: 'terreno', material: 'pedra', area: { tamanho: [160, 160] }, quantidade: 320, escala: [0.3, 1.8], semente: 31, ruido: 0.45,
    cores: ['#7d786f', '#5f5a53'], neve: 0, excluir: [ARENA, ...EXC_ARENA, { centro: LAGO.centro, raio: 14, borda: 0 }],
  },
  { nome: 'entulho', tipo: 'espalhar', forma: 'pedrinha', terreno: 'terreno', material: 'pedra', area: { centro: [-30, -10], raio: 18 }, quantidade: 700, escala: [0.15, 0.6], semente: 37, cores: ['#c9c2b4', '#8f8a82'], neve: 0 },
  { nome: 'entulho_portal', tipo: 'espalhar', forma: 'pedrinha', terreno: 'terreno', material: 'pedra', area: { centro: [0, -46], raio: 22 }, quantidade: 500, escala: [0.15, 0.7], semente: 39, cores: ['#c9c2b4', '#8f8a82'], neve: 0 },
];

const arena = {
  id: 'arena', tipo: 'cenario', versao: 2, origem: 'receita',
  descricao: 'Arena do RED PROTOCOL pela capa e pela planta: portal norte de arcos concêntricos com torre-agulha e feixe vermelho, prédios monumentais com H, aqueduto, colunata em L, fortaleza oeste, lago com ravina e ponte, pátio sul, vegetação densa, planeta e naves no céu do entardecer.',
  som: { piso: 'pedra', ambiente: 'externo_vento' },
  materiais: { chao: { cor: '#ffffff', rugosidade: 0.95, metalico: 0 }, serra: { cor: '#ffffff', rugosidade: 0.9, metalico: 0 }, pedra: MAT.pedra_escura },
  passos,
};
fs.mkdirSync(path.join(RAIZ, 'props'), { recursive: true });
fs.mkdirSync(path.join(RAIZ, 'cenarios'), { recursive: true });
for (const [id, r] of Object.entries(kit)) fs.writeFileSync(path.join(RAIZ, 'props', `${id}.json`), JSON.stringify(r, null, 1));
fs.writeFileSync(path.join(RAIZ, 'cenarios', 'arena.json'), JSON.stringify(arena, null, 1));
console.log(`kit: ${Object.keys(kit).length} props · arena: ${passos.length} passos`);
