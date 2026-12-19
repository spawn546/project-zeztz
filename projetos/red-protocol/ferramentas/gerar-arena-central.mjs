// Blocos da arena central do RED PROTOCOL, separados do mapa (abordagem por blocos: cada bloco é
// construído para o que a câmera vê). Gera:
//   props/arena_exterior.json  plataforma alta (6 m), muralha, rampa, caminho, escadaria, arco partido, fragmentos
//   props/arena_subsolo.json   câmara sob a plataforma, vista pela abertura sul
//   cenarios/bloco_arena.json  os dois blocos sobre um chão próprio, para testar sem o mapa
// Uso: node projetos/red-protocol/ferramentas/gerar-arena-central.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'biblioteca');
const r3 = (v) => v.map((x) => Math.round(x * 1000) / 1000);
const graus = (a) => Math.round((a * 180) / Math.PI * 10) / 10;
let semente = 1234;
const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);

// pedra branca da referência (texturas/projeto/PedraBranca01) em tudo que é alvenaria
const MAT = {
  pedra: { textura: 'PedraBranca01', repeticao_m: 4.2, cor: '#ffffff', rugosidade: 1, relevo: 1.2 },
  pedra_suja: { textura: 'PedraBranca01', repeticao_m: 4.2, cor: '#a8a196', rugosidade: 1, relevo: 1.2 },
  pedra_sombra: { textura: 'PedraBranca01', repeticao_m: 4.2, cor: '#6a645c', rugosidade: 1 },
  laje: { textura: 'Concrete048', repeticao_m: 2.5, cor: '#d6cfc2', rugosidade: 0.9 },
  grafite: { textura: 'MetalPlates006', repeticao_m: 1.5, cor: '#2a2c30', metalico: 0.6, rugosidade: 0.55 },
  metal: { textura: 'Metal032', repeticao_m: 1.5, cor: '#8a8e94', metalico: 0.8, rugosidade: 0.45 },
  cabo: { textura: 'Rubber004', repeticao_m: 1, cor: '#1c1c1e', rugosidade: 0.8 },
  vermelho: { cor: '#2a0606', emissivo: '#ff2a1f', intensidade_emissiva: 4, rugosidade: 0.3 },
  vermelho_fraco: { cor: '#300808', emissivo: '#ff3322', intensidade_emissiva: 1.6, rugosidade: 0.4 },
  azul: { cor: '#06101e', emissivo: '#3d7bff', intensidade_emissiva: 3, rugosidade: 0.3 },
  quente: { cor: '#2a1206', emissivo: '#ffae5a', intensidade_emissiva: 3, rugosidade: 0.5 },
  musgo: { textura: 'Grass001', repeticao_m: 0.8, cor: '#9cc070', rugosidade: 1 },
  estandarte: { textura: 'Fabric048', repeticao_m: 1, cor: '#9a1414', rugosidade: 0.9 },
  branco_h: { cor: '#f2ede4', rugosidade: 0.7 },
  gema: { cor: '#5a0000', emissivo: '#ff1a10', intensidade_emissiva: 5, transmissao: 0.35, espessura: 0.4, ior: 1.6, rugosidade: 0.08 },
};
const mats = (...n) => Object.fromEntries(n.map((k) => [k, MAT[k]]));
const prop = (id, descricao, materiais, passos) => ({ id, tipo: 'prop', versao: 1, origem: 'receita', descricao, som: { corpo: 'objeto', material: 'pedra' }, materiais, passos });
const letraH = (pre, [x, y, z], alt, mat, rotY = 0, prof = 0.08) => {
  const l = alt * 0.62, b = alt * 0.2, c = Math.cos((rotY * Math.PI) / 180), s = Math.sin((rotY * Math.PI) / 180);
  const em = (dx, dy) => r3([x + dx * c, y + dy, z - dx * s]);
  return [
    { nome: `${pre}_1`, tipo: 'caixa', tamanho: [b, alt, prof], pos: em(-l / 2 + b / 2, 0), rot: [0, rotY, 0], material: mat },
    { nome: `${pre}_2`, tipo: 'caixa', tamanho: [b, alt, prof], pos: em(l / 2 - b / 2, 0), rot: [0, rotY, 0], material: mat },
    { nome: `${pre}_3`, tipo: 'caixa', tamanho: [l - 2 * b, b, prof], pos: em(0, 0), rot: [0, rotY, 0], material: mat },
  ];
};

// ------------------------------------------------------------------ medidas
const R = 18;          // raio da plataforma
const H = 6;           // altura do piso da arena
const N = 32;          // segmentos da muralha
const ABERTURA = [70, 110]; // graus (90 = sul, +Z): boca do subsolo
const FALHA = [205, 228];   // trecho desabado da muralha (noroeste)
const naFaixa = (g, [a, b]) => g >= a && g <= b;
const polar = (g, r, y) => { const a = (g * Math.PI) / 180; return r3([Math.cos(a) * r, y, Math.sin(a) * r]); };
const rotSeg = (g) => [0, Math.round(-g + 90), 0]; // caixa com X ao longo da tangente

// ------------------------------------------------------------------ bloco 1: exterior
const ext = [];
const corda = 2 * R * Math.sin(Math.PI / N) + 0.06;
for (let i = 0; i < N; i++) {
  const g = (i + 0.5) * (360 / N);
  if (naFaixa(g, ABERTURA)) continue;
  const desabado = naFaixa(g, FALHA);
  const alt = desabado ? 2 + rnd() * 1.6 : H;
  // muralha em três fiadas recuadas (base mais larga), não um cilindro liso
  ext.push({ nome: `muro_${i}`, tipo: 'caixa', tamanho: [corda, alt, 1.8], pos: polar(g, R - 0.9, alt / 2), rot: rotSeg(g), material: i % 3 ? 'pedra' : 'pedra_suja' });
  ext.push({ nome: `soco_${i}`, tipo: 'caixa', tamanho: [corda + 0.1, 1.2, 0.7], pos: polar(g, R + 0.25, 0.6), rot: rotSeg(g), material: 'pedra_suja' });
  if (!desabado) {
    ext.push({ nome: `cornija_${i}`, tipo: 'caixa', tamanho: [corda + 0.1, 0.45, 2.3], pos: polar(g, R - 0.8, H + 0.05), rot: rotSeg(g), material: 'pedra' });
    // parapeito com falhas aleatórias
    if (rnd() > 0.25) ext.push({ nome: `parapeito_${i}`, tipo: 'caixa', tamanho: [corda * (0.6 + rnd() * 0.4), 0.9, 0.5], pos: polar(g, R - 0.3, H + 0.7), rot: rotSeg(g), material: 'pedra' });
    // faixa vermelha sob a cornija (a luz que a referência tem nas construções)
    ext.push({ nome: `friso_${i}`, tipo: 'caixa', tamanho: [corda - 0.3, 0.12, 0.05], pos: polar(g, R + 0.03, H - 0.5), rot: rotSeg(g), material: 'vermelho_fraco' });
  } else {
    // blocos caídos ao pé do trecho desabado
    for (let k = 0; k < 3; k++) ext.push({ nome: `caido_${i}_${k}`, tipo: 'caixa', tamanho: r3([0.9 + rnd(), 0.7 + rnd() * 0.5, 0.8 + rnd() * 0.6]), pos: polar(g + (rnd() - 0.5) * 8, R + 1.5 + rnd() * 3, 0.35), rot: [Math.round(rnd() * 30), Math.round(rnd() * 360), Math.round(rnd() * 25)], material: 'pedra_suja' });
  }
}
// contrafortes: a cada 4 segmentos, saltando da muralha, com lanterna vermelha ou H azul
for (let i = 0; i < N; i += 4) {
  const g = i * (360 / N);
  if (naFaixa(g, [ABERTURA[0] - 6, ABERTURA[1] + 6]) || naFaixa(g, FALHA)) continue;
  ext.push({ nome: `contraforte_${i}`, tipo: 'caixa', tamanho: [1.6, H + 1.2, 2.2], pos: polar(g, R + 0.6, (H + 1.2) / 2), rot: rotSeg(g), material: 'pedra' });
  ext.push({ nome: `contraforte_topo_${i}`, tipo: 'caixa', tamanho: [2, 0.5, 2.6], pos: polar(g, R + 0.6, H + 1.45), rot: rotSeg(g), material: 'pedra_suja' });
  const [x, , z] = polar(g, R + 1.73, 0);
  if (i % 8 === 0) ext.push(...letraH(`h_${i}`, [x, 3.4, z], 1.4, 'azul', Math.round(-g + 90), 0.06));
  else ext.push({ nome: `lanterna_${i}`, tipo: 'caixa', tamanho: [0.35, 1.6, 0.08], pos: polar(g, R + 1.73, 3.6), rot: rotSeg(g), material: 'vermelho' });
}
// piso da arena (laje), anéis de luz e marcação
ext.push(
  { nome: 'piso', tipo: 'cilindro', raio: R - 0.2, altura: 0.6, segmentos: 96, pos: [0, H - 0.3, 0], material: 'laje' },
  { nome: 'anel_1', tipo: 'toro', raio: 14.5, espessura: 0.07, pos: [0, H + 0.01, 0], rot: [90, 0, 0], material: 'vermelho_fraco' },
  { nome: 'anel_2', tipo: 'toro', raio: 6.5, espessura: 0.06, pos: [0, H + 0.01, 0], rot: [90, 0, 0], material: 'vermelho_fraco' },
  { nome: 'estrado', tipo: 'cilindro', raio: 4.2, altura: 0.5, segmentos: 64, pos: [0, H + 0.25, 0], material: 'pedra' },
  { nome: 'estrado_2', tipo: 'cilindro', raio: 3.2, altura: 0.4, segmentos: 64, pos: [0, H + 0.7, 0], material: 'pedra_suja' },
);
// lajes rachadas soltas no piso (fragmentos)
for (let k = 0; k < 14; k++) {
  const g = rnd() * 360, r = 7 + rnd() * 9;
  ext.push({ nome: `laje_solta_${k}`, tipo: 'caixa', tamanho: r3([0.8 + rnd() * 0.8, 0.18, 0.6 + rnd() * 0.6]), pos: polar(g, r, H + 0.05 + rnd() * 0.08), rot: [Math.round((rnd() - 0.5) * 12), Math.round(rnd() * 360), Math.round((rnd() - 0.5) * 10)], material: 'laje' });
}
// pilares partidos no anel e o arco partido sobre o pedestal (aduelas, faltando o fecho)
for (let k = 0; k < 8; k++) {
  const g = k * 45 + 22.5, alt = 2.2 + rnd() * 3.5;
  ext.push({ nome: `pilar_${k}`, tipo: 'caixa', tamanho: [1.3, alt, 1.3], pos: polar(g, 15.6, H + alt / 2), rot: rotSeg(g), material: 'pedra' });
  ext.push({ nome: `pilar_luz_${k}`, tipo: 'caixa', tamanho: [1.34, 0.12, 1.34], pos: polar(g, 15.6, H + 1.2), rot: rotSeg(g), material: 'vermelho' });
}
const RA = 8.5;
ext.push(
  { nome: 'arco_pe_o', tipo: 'caixa', tamanho: [1.8, 4, 2.2], pos: [-RA, H + 2, -2], material: 'pedra' },
  { nome: 'arco_pe_l', tipo: 'caixa', tamanho: [1.8, 4, 2.2], pos: [RA, H + 2, -2], material: 'pedra' },
);
for (let k = 0; k <= 16; k++) {
  if (k >= 9 && k <= 11) continue; // fecho caído
  const a = Math.PI - (k / 16) * Math.PI;
  ext.push({ nome: `aduela_${k}`, tipo: 'caixa', tamanho: [1.75, 1.2, 2.1], pos: r3([Math.cos(a) * RA, H + 4 + Math.sin(a) * RA, -2]), rot: [0, 0, graus(a) - 90], material: k % 2 ? 'pedra' : 'pedra_suja' });
  if (k % 2 === 0 && k !== 8) ext.push({ nome: `aduela_luz_${k}`, tipo: 'caixa', tamanho: [0.5, 0.1, 0.05], pos: r3([Math.cos(a) * (RA - 0.62), H + 4 + Math.sin(a) * (RA - 0.62), -0.93]), rot: [0, 0, graus(a) - 90], material: 'vermelho' });
}
// pedras suspensas (fragmentos do fecho, presos pela energia do Red Core)
[[1.2, 12.6, -1.6, 0.9], [-0.6, 11.2, -2.6, 0.7], [2.6, 10.4, -1.2, 0.55], [0.2, 9.6, 0.4, 0.4], [-2.4, 9, -0.8, 0.35]].forEach(([x, y, z, r], k) =>
  ext.push({ nome: `suspensa_${k}`, tipo: 'caixa', tamanho: r3([r * 2.2, r * 1.4, r * 2]), pos: [x, H + y - 6, z], rot: [Math.round(rnd() * 40), Math.round(rnd() * 90), Math.round(rnd() * 40)], material: 'pedra' }));
// pedestal e gema no alto
ext.push(
  { nome: 'pedestal', tipo: 'torno', pontos: [[0, 0], [1.6, 0], [1.6, 0.3], [1.15, 0.45], [0.8, 0.6], [0.7, 1.1], [0.95, 1.25], [0.95, 1.35], [0, 1.35]], segmentos: 48, pos: [0, H + 0.9, 0], material: 'pedra' },
  { nome: 'coroa', tipo: 'cilindro', raio: 0.9, altura: 0.12, segmentos: 48, pos: [0, H + 2.31, 0], material: 'grafite' },
  { nome: 'coroa_luz', tipo: 'toro', raio: 0.85, espessura: 0.025, pos: [0, H + 2.38, 0], rot: [90, 0, 0], material: 'vermelho' },
  { nome: 'gema', tipo: 'rocha', raio: 0.32, achatar: 1.6, rugosidade: 0.25, semente: 21, pos: [0, H + 2.95, 0], material: 'gema' },
  { nome: 'gema_lasca_1', tipo: 'rocha', raio: 0.12, achatar: 1.8, rugosidade: 0.2, semente: 5, pos: [0.18, H + 2.78, 0.05], rot: [0, 0, -25], material: 'gema' },
);
// boca do subsolo (sul): lintel, ombreiras e o piso passando por cima como uma ponte
ext.push(
  { nome: 'boca_ombreira_o', tipo: 'caixa', tamanho: [2.2, H, 2.6], pos: polar(75, R - 0.6, H / 2), rot: rotSeg(75), material: 'pedra' },
  { nome: 'boca_ombreira_l', tipo: 'caixa', tamanho: [2.2, H, 2.6], pos: polar(105, R - 0.6, H / 2), rot: rotSeg(105), material: 'pedra' },
  { nome: 'boca_lintel', tipo: 'caixa', tamanho: [10.2, 1.4, 2.6], pos: [0, H - 0.6, R - 0.9], material: 'pedra_suja' },
  { nome: 'boca_lintel_luz', tipo: 'caixa', tamanho: [9, 0.1, 0.05], pos: [0, H - 1.25, R + 0.42], material: 'vermelho' },
  { nome: 'boca_cornija', tipo: 'caixa', tamanho: [10.8, 0.45, 2.9], pos: [0, H + 0.05, R - 0.9], material: 'pedra' },
  ...letraH('boca_h', [0, H - 0.55, R + 0.42], 0.9, 'azul', 0, 0.06),
);
// estandartes pendurados na muralha virada para o sul
[[-30, 'o'], [30, 'l']].forEach(([dg, s]) => {
  const g = 90 + dg, [x, , z] = polar(g, R + 0.05, 0);
  ext.push(
    { nome: `estandarte_${s}`, tipo: 'caixa', tamanho: [2, 4.6, 0.04], pos: r3([x, H - 2.6, z]), rot: rotSeg(g), material: 'estandarte' },
    { nome: `estandarte_barra_${s}`, tipo: 'cilindro', raio: 0.05, altura: 2.4, pos: r3([x, H - 0.3, z]), rot: [0, Math.round(-g + 90), 90], material: 'metal' },
    ...(() => { const [hx, , hz] = polar(g, R + 0.1, 0); return letraH(`estandarte_h_${s}`, [hx, H - 2, hz], 1.2, 'branco_h', Math.round(-g + 90), 0.02); })(),
  );
});
// rampa leste-sul: sobe de 0 a H encostada na muralha, sobre arcos (a câmera passa por baixo)
const RAMPA = { x: 12.5, z0: 38, z1: 13.2, larg: 5 };
const LR = RAMPA.z0 - RAMPA.z1, incl = Math.atan2(H, LR);
ext.push({ nome: 'rampa', tipo: 'caixa', tamanho: [RAMPA.larg, 0.6, Math.hypot(LR, H)], pos: r3([RAMPA.x, H / 2 - 0.3, (RAMPA.z0 + RAMPA.z1) / 2]), rot: [graus(incl), 0, 0], material: 'laje' });
for (let k = 0; k < 4; k++) {
  const z = RAMPA.z0 - (k + 1) * (LR / 5), y = H * (1 - (z - RAMPA.z1) / LR);
  ext.push({ nome: `rampa_pilar_o_${k}`, tipo: 'caixa', tamanho: [0.9, y, 1.2], pos: r3([RAMPA.x - RAMPA.larg / 2 + 0.45, y / 2 - 0.3, z]), material: 'pedra' });
  ext.push({ nome: `rampa_pilar_l_${k}`, tipo: 'caixa', tamanho: [0.9, y, 1.2], pos: r3([RAMPA.x + RAMPA.larg / 2 - 0.45, y / 2 - 0.3, z]), material: 'pedra' });
  ext.push({ nome: `rampa_poste_${k}`, tipo: 'caixa', tamanho: [0.25, 1.4, 0.25], pos: r3([RAMPA.x + RAMPA.larg / 2 - 0.2, y + 0.4, z]), material: 'grafite' });
  ext.push({ nome: `rampa_lume_${k}`, tipo: 'caixa', tamanho: [0.27, 0.35, 0.27], pos: r3([RAMPA.x + RAMPA.larg / 2 - 0.2, y + 1.2, z]), material: k % 2 ? 'quente' : 'vermelho' });
}
ext.push(
  { nome: 'rampa_guarda_o', tipo: 'caixa', tamanho: [0.4, 0.8, Math.hypot(LR, H)], pos: r3([RAMPA.x - RAMPA.larg / 2 + 0.2, H / 2 + 0.3, (RAMPA.z0 + RAMPA.z1) / 2]), rot: [graus(incl), 0, 0], material: 'pedra' },
  { nome: 'rampa_patamar', tipo: 'caixa', tamanho: [RAMPA.larg + 1, 0.6, 3], pos: [RAMPA.x, H - 0.3, RAMPA.z1 + 0.6], material: 'laje' },
);
// escadaria norte (para o portal), larga e maciça
for (let k = 0; k < 20; k++) {
  const h = H - k * 0.3;
  ext.push({ nome: `escada_n_${k}`, tipo: 'caixa', tamanho: [10, h, 0.55], pos: r3([0, h / 2, -R + 0.4 - k * 0.55]), material: k % 5 === 4 ? 'pedra_suja' : 'pedra' });
}
ext.push(
  { nome: 'escada_n_muro_o', tipo: 'caixa', tamanho: [1.2, H + 0.6, 11.4], pos: [-5.6, (H + 0.6) / 2, -R - 5], material: 'pedra' },
  { nome: 'escada_n_muro_l', tipo: 'caixa', tamanho: [1.2, H + 0.6, 11.4], pos: [5.6, (H + 0.6) / 2, -R - 5], material: 'pedra' },
  { nome: 'escada_n_luz_o', tipo: 'caixa', tamanho: [0.05, 0.12, 10.8], pos: [-4.98, H - 0.2, -R - 5], material: 'vermelho_fraco' },
  { nome: 'escada_n_luz_l', tipo: 'caixa', tamanho: [0.05, 0.12, 10.8], pos: [4.98, H - 0.2, -R - 5], material: 'vermelho_fraco' },
);
// caminho de pedra: da ponte (sul) até a base da rampa e até a boca do subsolo
const caminho = [[-5, 30], [-3, 27], [0, 24.5], [2, 22], [0.5, 20.2]].concat([[3.5, 27.5], [6.5, 30.5], [9, 33.5], [11.5, 36.5], [12.5, 39.5]]);
caminho.forEach(([x, z], k) => {
  for (let j = 0; j < 3; j++) ext.push({ nome: `laje_cam_${k}_${j}`, tipo: 'caixa', tamanho: r3([1.1 + rnd() * 0.7, 0.22, 0.9 + rnd() * 0.6]), pos: r3([x + (j - 1) * 1.5 + (rnd() - 0.5) * 0.5, 0.06, z + (rnd() - 0.5) * 0.8]), rot: [0, Math.round(rnd() * 40 - 20), 0], material: 'laje' });
});
// musgo e vegetação que recuperou a pedra (tufos baixos, só onde a câmera passa)
for (let k = 0; k < 22; k++) {
  const g = 40 + rnd() * 100;
  ext.push({ nome: `musgo_${k}`, tipo: 'rocha', raio: 0.5 + rnd() * 0.6, achatar: 0.35, rugosidade: 0.6, semente: 300 + k, pos: polar(g, R + 0.9 + rnd() * 1.2, 0.1 + rnd() * 0.2), material: 'musgo' });
}

// ------------------------------------------------------------------ bloco 2: subsolo
// câmara sob o piso, aberta para o sul pela boca; é um bloco próprio para planos internos
const sub = [];
const HI = H - 0.6; // pé-direito até a laje
sub.push(
  { nome: 'chao', tipo: 'cilindro', raio: R - 1.8, altura: 0.2, segmentos: 64, pos: [0, 0.1, 0], material: 'laje' },
  { nome: 'parede_fundo', tipo: 'cilindro', raio: 6, altura: HI, segmentos: 32, pos: [0, HI / 2, 0], material: 'pedra_sombra' }, // núcleo maciço sob o pedestal
  { nome: 'conduite', tipo: 'cilindro', raio: 0.45, altura: HI, segmentos: 24, pos: [0, HI / 2, 6.05], material: 'vermelho' },
  { nome: 'conduite_moldura', tipo: 'caixa', tamanho: [1.6, HI, 0.4], pos: [0, HI / 2, 5.9], material: 'grafite' },
);
// galeria em anel: duas fileiras de colunas e vigas, como corredor (planos de perseguição internos)
for (let k = 0; k < 16; k++) {
  const g = k * 22.5 + 11.25;
  sub.push({ nome: `coluna_int_${k}`, tipo: 'caixa', tamanho: [1, HI, 1], pos: polar(g, 10.5, HI / 2), rot: rotSeg(g), material: 'pedra' });
  sub.push({ nome: `coluna_ext_${k}`, tipo: 'caixa', tamanho: [1, HI, 1], pos: polar(g, 15.2, HI / 2), rot: rotSeg(g), material: 'pedra_suja' });
  sub.push({ nome: `viga_${k}`, tipo: 'caixa', tamanho: [5.6, 0.7, 0.9], pos: polar(g, 12.85, HI - 0.35), rot: [0, Math.round(-g), 0], material: 'pedra' });
  sub.push({ nome: `luz_viga_${k}`, tipo: 'caixa', tamanho: [4.6, 0.08, 0.08], pos: polar(g, 12.85, HI - 0.74), rot: [0, Math.round(-g), 0], material: k % 4 === 0 ? 'azul' : 'vermelho_fraco' });
}
// muro externo interno (o lado de dentro da muralha), com nichos quentes
for (let k = 0; k < 24; k++) {
  const g = (k + 0.5) * 15;
  if (naFaixa(g, ABERTURA)) continue;
  sub.push({ nome: `muro_int_${k}`, tipo: 'caixa', tamanho: [4.4, HI, 0.6], pos: polar(g, R - 2.1, HI / 2), rot: rotSeg(g), material: 'pedra_sombra' });
  if (k % 3 === 0) sub.push({ nome: `nicho_${k}`, tipo: 'caixa', tamanho: [0.7, 1.4, 0.05], pos: polar(g, R - 2.42, 2.2), rot: rotSeg(g), material: 'quente' });
}
// cabos, terminais e caixas
[[-4, 12], [4.5, 11], [-9, 6], [9, -6]].forEach(([x, z], k) => {
  sub.push({ nome: `terminal_${k}`, tipo: 'caixa_arredondada', tamanho: [1.2, 1.6, 0.6], raio: 0.06, pos: [x, 0.9, z], rot: [0, Math.round(graus(Math.atan2(x, z))) + 180, 0], material: 'grafite' });
  sub.push({ nome: `terminal_tela_${k}`, tipo: 'caixa', tamanho: [0.9, 0.6, 0.05], pos: r3([x * 0.985, 1.3, z * 0.985]), rot: [0, Math.round(graus(Math.atan2(x, z))) + 180, 0], material: k % 2 ? 'azul' : 'vermelho' });
});
[[-2.5, 14.5], [-3.6, 14], [3, 15], [12, 2], [12.4, 3.1]].forEach(([x, z], k) =>
  sub.push({ nome: `caixa_${k}`, tipo: 'caixa_arredondada', tamanho: [1.1, 0.9, 0.9], raio: 0.04, pos: [x, 0.65 + (k === 1 ? 0.9 : 0), z], rot: [0, k * 23, 0], material: 'grafite' }));
for (let k = 0; k < 6; k++) {
  const g = 60 + k * 12, [x0, , z0] = polar(g, 6.2, 0), [x1, , z1] = polar(g + 6, 14.6, 0);
  sub.push({ nome: `cabo_${k}`, tipo: 'tubo', raio: 0.07, pontos: r3s([[x0, HI - 0.9, z0], [(x0 + x1) / 2, HI - 2.2 - rnd(), (z0 + z1) / 2], [x1, HI - 1, z1]]), material: 'cabo' });
}
function r3s(l) { return l.map(r3); }

// ------------------------------------------------------------------ luzes do bloco (vão como luzes_extras nos shots)
const LUZES = [
  { nome: 'Gema', tipo: 'ponto', pos: [0, H + 3.2, 0], cor: '#ff2a1f', intensidade: 60, alcance: 16 },
  { nome: 'Boca do subsolo', tipo: 'ponto', pos: [0, 2.6, R - 3], cor: '#ff3a26', intensidade: 40, alcance: 14 },
  { nome: 'Conduíte', tipo: 'ponto', pos: [0, 2.4, 7.2], cor: '#ff2a1f', intensidade: 30, alcance: 10 },
  { nome: 'Galeria azul', tipo: 'ponto', pos: [-10, 3.6, 8], cor: '#4a80ff', intensidade: 25, alcance: 12 },
  { nome: 'Rampa', tipo: 'ponto', pos: [RAMPA.x + 3, 4.5, 26], cor: '#ffae5a', intensidade: 20, alcance: 12 },
];

// ------------------------------------------------------------------ escrita
const escrever = (rel, obj) => { const f = path.join(RAIZ, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(obj, null, 1)); };
escrever('props/arena_exterior.json', prop('arena_exterior', 'Arena central alta (6 m): muralha de pedra branca em segmentos, contrafortes com lanternas e H azul, friso vermelho, trecho desabado, piso com anéis de luz, pilares partidos, arco partido com pedras suspensas, pedestal e Red Core, rampa sobre pilares, escadaria norte, caminho de pedra e musgo', mats('pedra', 'pedra_suja', 'laje', 'grafite', 'metal', 'vermelho', 'vermelho_fraco', 'azul', 'quente', 'musgo', 'estandarte', 'branco_h', 'gema'), ext));
escrever('props/arena_subsolo.json', prop('arena_subsolo', 'Subsolo da arena: galeria em anel com duas fileiras de colunas e vigas iluminadas, núcleo maciço sob o pedestal com conduíte vermelho, nichos quentes, terminais, caixas e cabos', mats('pedra', 'pedra_suja', 'pedra_sombra', 'laje', 'grafite', 'cabo', 'vermelho', 'vermelho_fraco', 'azul', 'quente'), sub));
escrever('luzes/arena_central.json', { id: 'arena_central', versao: 1, descricao: 'Luzes práticas da arena central (gema, boca do subsolo, conduíte, galeria, rampa). Copiar para luzes_extras.', luzes: LUZES });
escrever('cenarios/bloco_arena.json', {
  id: 'bloco_arena', tipo: 'cenario', versao: 1, origem: 'receita',
  descricao: 'Bloco de teste da arena central, fora do mapa: exterior e subsolo sobre um chão próprio.',
  som: { piso: 'pedra', ambiente: 'externo_vento' },
  materiais: { chao: { textura: 'Ground037', repeticao_m: 3, cor: '#8a8070', rugosidade: 1 } },
  passos: [
    { nome: 'chao', tipo: 'caixa', tamanho: [120, 0.2, 120], pos: [0, -0.1, 0], material: 'chao' },
    { nome: 'exterior', tipo: 'incluir', ref: 'props/arena_exterior', pos: [0, 0, 0] },
    { nome: 'subsolo', tipo: 'incluir', ref: 'props/arena_subsolo', pos: [0, 0, 0] },
  ],
});
console.log(`exterior: ${ext.length} peças · subsolo: ${sub.length} peças · luzes: ${LUZES.length}`);
