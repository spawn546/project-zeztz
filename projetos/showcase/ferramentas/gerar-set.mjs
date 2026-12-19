// Gera o kit modular da arena (referencias/arena.jpg) e o layout do set como receitas do estúdio.
// Uso: node projetos/showcase/ferramentas/gerar-set.mjs   (reescreve biblioteca/props/*.json e cenarios/arena.json)
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..', 'biblioteca');
const rad = (g) => (g * Math.PI) / 180;
const r3 = (v) => v.map((x) => Math.round(x * 1000) / 1000);

// ------------------------------------------------------------------ materiais compartilhados
const MAT = {
  concreto: { textura: 'Concrete034', repeticao_m: 2, cor: '#cfcabe', rugosidade: 1 },
  concreto_piso: { textura: 'Concrete048', repeticao_m: 4, cor: '#bdb9b0', rugosidade: 1 },
  creme: { textura: 'Metal016', repeticao_m: 2.5, cor: '#e9dfca', metalico: 0.15, rugosidade: 1 },
  laranja: { textura: 'Metal016', repeticao_m: 2, cor: '#d96a2b', metalico: 0.15, rugosidade: 1 },
  perigo: { listras: { cores: ['#e0a21e', '#191919'], largura_m: 0.13, angulo: 45 }, textura: 'Concrete034', repeticao_m: 1.5, rugosidade: 0.9 },
  perigo_laranja: { listras: { cores: ['#d96a2b', '#191919'], largura_m: 0.14, angulo: 45 }, textura: 'Metal016', repeticao_m: 1.5, rugosidade: 0.8 },
  metal: { textura: 'Metal032', repeticao_m: 1.5, cor: '#7a7d82', rugosidade: 1 },
  escuro: { textura: 'MetalPlates006', repeticao_m: 1.5, cor: '#45484d', rugosidade: 1 },
  ferrugem: { textura: 'Rust004', repeticao_m: 1.5, cor: '#9a8070', rugosidade: 1 },
  teal: { textura: 'Metal032', repeticao_m: 1, cor: '#3a9c97', metalico: 0.6, rugosidade: 0.8 },
  grade: { textura: 'Fence007A', repeticao_m: 0.8, cor: '#6a6d71', rugosidade: 1 },
  chapa: { textura: 'DiamondPlate008A', repeticao_m: 1, cor: '#8d9094', rugosidade: 1 },
  container_laranja: { textura: 'CorrugatedSteel005', repeticao_m: 2.4, cor: '#c8642e', rugosidade: 1 },
  container_cinza: { textura: 'CorrugatedSteel005', repeticao_m: 2.4, cor: '#7c8a8c', rugosidade: 1 },
  container_ferrugem: { textura: 'Rust004', repeticao_m: 2.4, cor: '#a07a62', rugosidade: 1 },
  verde_militar: { textura: 'Plastic010', repeticao_m: 1, cor: '#4f5b41', rugosidade: 0.9 },
  borracha: { textura: 'Rubber004', repeticao_m: 1, cor: '#2a2a2a' },
  vidro: { cor: '#10161b', rugosidade: 0.12, metalico: 0.4 },
  tela: { cor: '#0b1a22', emissivo: '#5ad2ff', intensidade_emissiva: 2.2, rugosidade: 0.3 },
  lampada: { cor: '#fff4e0', emissivo: '#ffe2b8', intensidade_emissiva: 7, rugosidade: 0.4 },
  alerta: { cor: '#ff6a1a', emissivo: '#ff5a10', intensidade_emissiva: 5, rugosidade: 0.4 },
  tinta: { cor: '#d8d3c6', rugosidade: 0.85 },
};
const mats = (...nomes) => Object.fromEntries(nomes.map((n) => [n, MAT[n]]));

// ------------------------------------------------------------------ atalhos de passo
let N = 0;
const nome = (p) => `${p}_${++N}`;
const caixa = (n, t, pos, m, rot) => ({ nome: nome(n), tipo: 'caixa', tamanho: r3(t), pos: r3(pos), material: m, ...(rot ? { rot } : {}) });
const caixaR = (n, t, pos, m, raio = 0.06, rot) => ({ nome: nome(n), tipo: 'caixa_arredondada', tamanho: r3(t), raio, pos: r3(pos), material: m, ...(rot ? { rot } : {}) });
const cil = (n, raio, altura, pos, m, rot, extra = {}) => ({ nome: nome(n), tipo: 'cilindro', raio, altura, pos: r3(pos), material: m, ...(rot ? { rot } : {}), ...extra });
const tubo = (n, pontos, raio, m) => ({ nome: nome(n), tipo: 'tubo', pontos: pontos.map(r3), raio, material: m });
const esfera = (n, raio, pos, m) => ({ nome: nome(n), tipo: 'esfera', raio, pos: r3(pos), material: m, segmentos: 16 });

function salvar(ref, receita) {
  const f = path.join(RAIZ, ref + '.json');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const id = ref.split('/').pop();
  fs.writeFileSync(f, JSON.stringify({ id, tipo: ref.startsWith('cenarios') ? 'cenario' : 'prop', versao: 1, origem: 'receita', ...receita }, null, 1));
  console.log('ok', ref, receita.passos.length, 'passos');
}

// ------------------------------------------------------------------ kit
function barreira(comp = 3, alt = 1) {
  N = 0;
  const k = alt;
  const p = [
    caixaR('base', [comp, 0.32 * k, 0.62], [0, 0.16 * k, 0], 'concreto', 0.04),
    caixaR('corpo', [comp, 0.52 * k, 0.36], [0, 0.56 * k, 0], 'concreto', 0.04),
    caixaR('topo', [comp, 0.12 * k, 0.24], [0, 0.86 * k, 0], 'concreto', 0.03),
    caixa('faixa', [comp * 0.96, 0.2 * k, 0.372], [0, 0.6 * k, 0], 'perigo'),
    caixa('gancho', [0.08, 0.16, 0.2], [comp / 2 + 0.02, 0.5 * k, 0], 'ferrugem'),
    caixa('gancho', [0.08, 0.16, 0.2], [-comp / 2 - 0.02, 0.5 * k, 0], 'ferrugem'),
  ];
  return { descricao: `Barreira jersey de concreto (${comp} m) com faixa de perigo`, som: { corpo: 'objeto', material: 'concreto' }, materiais: mats('concreto', 'perigo', 'ferrugem'), passos: p };
}

function muro() {
  N = 0;
  const p = [
    caixa('sapata', [4.1, 0.3, 0.75], [0, 0.15, 0], 'concreto'),
    caixa('painel', [4, 3.4, 0.32], [0, 1.95, 0], 'concreto'),
    caixa('faixa', [4.01, 0.32, 0.34], [0, 2.75, 0], 'laranja'),
    caixa('faixa_escura', [4.01, 0.12, 0.34], [0, 2.52, 0], 'escuro'),
  ];
  for (const x of [-1.95, 0, 1.95]) p.push(caixa('nervura', [0.16, 3.5, 0.46], [x, 1.95, 0], 'concreto'));
  p.push(caixa('topo', [4.02, 0.1, 0.4], [0, 3.68, 0], 'metal'));
  return { descricao: 'Muro alto de painéis de concreto com faixa laranja', som: { corpo: 'objeto', material: 'concreto' }, materiais: mats('concreto', 'laranja', 'escuro', 'metal'), passos: p };
}

function modulo(variante = 0) {
  N = 0;
  const sup = variante % 2 ? [1.0, -0.2] : [-0.8, -0.3];
  const p = [
    caixa('laje', [9.2, 0.3, 7.2], [0, 0.15, 0], 'concreto'),
    caixaR('terreo', [8.4, 3.2, 6.4], [0, 1.9, 0], 'creme', 0.14),
    caixa('rodape', [8.46, 0.42, 6.46], [0, 0.52, 0], 'escuro'),
    caixa('faixa', [8.46, 0.34, 6.46], [0, 1.15, 0], 'laranja'),
    caixa('cornija', [8.7, 0.24, 6.7], [0, 3.58, 0], 'escuro'),
    caixaR('superior', [6.2, 2.8, 5.2], [sup[0], 5.1, sup[1]], 'creme', 0.12),
    caixa('faixa_sup', [6.26, 0.3, 5.26], [sup[0], 4.3, sup[1]], 'laranja'),
    caixa('cornija_sup', [6.4, 0.2, 5.4], [sup[0], 6.55, sup[1]], 'escuro'),
    // porta frontal com moldura e painel de acesso aceso
    caixa('moldura', [2.0, 2.75, 0.16], [1.6, 1.68, 3.2], 'metal'),
    caixa('porta', [1.6, 2.45, 0.12], [1.6, 1.55, 3.27], 'escuro'),
    caixa('visor', [0.5, 0.35, 0.04], [1.6, 2.15, 3.34], 'vidro'),
    caixa('painel_acesso', [0.22, 0.32, 0.06], [2.75, 1.6, 3.24], 'tela'),
    // janelas
    caixa('janela', [1.5, 0.55, 0.1], [-2.3, 2.45, 3.2], 'vidro'),
    caixa('janela', [1.4, 0.5, 0.1], [sup[0] - 1.6, 5.35, sup[1] + 2.6], 'vidro'),
    caixa('janela', [1.4, 0.5, 0.1], [sup[0] + 1.0, 5.35, sup[1] + 2.6], 'vidro'),
    // tubulação teal correndo pela fachada
    tubo('tubo', [[-4.25, 0.7, 3.1], [-4.25, 2.55, 3.1], [-4.3, 2.95, 2.7], [-4.3, 2.95, -2.6]], 0.09, 'teal'),
    tubo('tubo', [[-4.0, 2.75, 3.32], [-0.3, 2.75, 3.32], [0.2, 2.75, 3.15], [0.45, 2.3, 3.25], [0.45, 0.6, 3.25]], 0.075, 'teal'),
    tubo('tubo', [[4.25, 0.6, -2.4], [4.3, 3.0, -2.4], [3.9, 3.85, -2.4]], 0.07, 'teal'),
    // equipamentos
    caixa('ar_condicionado', [1.3, 0.85, 1.0], [2.6, 4.12, -1.6], 'metal'),
    cil('ventoinha', 0.38, 0.06, [2.6, 4.57, -1.6], 'escuro'),
    caixa('caixa_eletrica', [0.9, 1.4, 0.55], [4.5, 1.25, 1.0], 'metal'),
    caixa('caixa_eletrica', [0.6, 0.8, 0.4], [-4.45, 1.6, -1.2], 'escuro'),
    esfera('luz_alerta', 0.11, [4.0, 3.82, 3.0], 'alerta'),
    // escada de marinheiro lateral
    caixa('trilho', [0.06, 3.3, 0.06], [4.45, 1.95, -0.6], 'metal'),
    caixa('trilho', [0.06, 3.3, 0.06], [4.45, 1.95, 0.0], 'metal'),
  ];
  for (let i = 0; i < 10; i++) p.push(caixa('degrau', [0.06, 0.04, 0.6], [4.45, 0.55 + i * 0.32, -0.3], 'metal'));
  // antena e parabólica no alto
  p.push(cil('mastro', 0.06, 6.5, [sup[0] - 2.2, 9.9, sup[1] - 1.6], 'escuro'));
  for (let i = 0; i < 4; i++) p.push(caixa('travessa', [0.9 - i * 0.15, 0.04, 0.04], [sup[0] - 2.2, 8.2 + i * 1.1, sup[1] - 1.6], 'escuro'));
  p.push(esfera('luz_mastro', 0.08, [sup[0] - 2.2, 13.2, sup[1] - 1.6], 'alerta'));
  if (variante % 2 === 0) {
    p.push(cil('suporte_prato', 0.08, 1.2, [sup[0] + 1.6, 7.1, sup[1] - 1.2], 'escuro'));
    p.push({ nome: nome('prato'), tipo: 'torno', pontos: Array.from({ length: 9 }, (_, i) => { const r = i * 0.11; return [r, r * r * 0.5]; }), pos: [sup[0] + 1.6, 7.75, sup[1] - 1.2], rot: [-55, 30, 0], material: 'creme', lado: 'duplo' });
  } else {
    p.push(caixa('ar_condicionado', [1.3, 0.85, 1.0], [sup[0] + 1.5, 7.08, sup[1] - 1.0], 'metal'));
  }
  // guarda-corpo do terraço
  p.push(caixa('corrimao', [8.2, 0.05, 0.05], [0, 4.75, 3.15], 'laranja'));
  for (const x of [-4, -2, 0, 2, 4]) p.push(caixa('poste_gc', [0.05, 1.05, 0.05], [x, 4.22, 3.15], 'metal'));
  return { descricao: 'Módulo pré-fabricado de dois andares: creme com faixas laranja, tubos teal, antena, escada, ar-condicionado', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('concreto', 'creme', 'escuro', 'laranja', 'metal', 'vidro', 'tela', 'teal', 'alerta'), passos: p };
}

function passarela(alt = 3.6) {
  N = 0;
  const p = [
    caixa('piso', [4, 0.06, 1.6], [0, alt, 0], 'grade'),
    caixa('longarina', [4, 0.18, 0.1], [0, alt - 0.08, 0.78], 'escuro'),
    caixa('longarina', [4, 0.18, 0.1], [0, alt - 0.08, -0.78], 'escuro'),
    caixa('corrimao', [4, 0.06, 0.06], [0, alt + 1.05, 0.78], 'laranja'),
    caixa('corrimao', [4, 0.06, 0.06], [0, alt + 1.05, -0.78], 'laranja'),
    caixa('meio', [4, 0.04, 0.04], [0, alt + 0.55, 0.78], 'metal'),
    caixa('meio', [4, 0.04, 0.04], [0, alt + 0.55, -0.78], 'metal'),
  ];
  for (const x of [-1.95, 0, 1.95]) for (const z of [0.78, -0.78]) p.push(caixa('poste', [0.06, 1.1, 0.06], [x, alt + 0.52, z], 'metal'));
  for (const x of [-1.85, 1.85]) for (const z of [0.68, -0.68]) p.push(cil('pilar', 0.08, alt, [x, alt / 2, z], 'escuro', null, { segmentos: 12 }));
  p.push(caixa('diagonal', [0.05, 0.05, Math.hypot(1.36, alt * 0.6)], [1.85, alt * 0.45, 0], 'escuro', [Math.atan2(alt * 0.6, 1.36) * 57.3, 0, 0]));
  return { descricao: 'Passarela elevada de grade metálica com guarda-corpo laranja (segmento de 4 m)', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('grade', 'escuro', 'laranja', 'metal'), passos: p };
}

function plataforma() {
  N = 0;
  const h = 1.5;
  const p = [
    caixa('piso', [6, 0.12, 5], [0, h, 0], 'chapa'),
    caixa('quadro', [6.1, 0.22, 0.12], [0, h - 0.12, 2.5], 'escuro'), caixa('quadro', [6.1, 0.22, 0.12], [0, h - 0.12, -2.5], 'escuro'),
    caixa('quadro', [0.12, 0.22, 5], [3, h - 0.12, 0], 'escuro'), caixa('quadro', [0.12, 0.22, 5], [-3, h - 0.12, 0], 'escuro'),
  ];
  for (const x of [-2.9, 0, 2.9]) for (const z of [-2.4, 2.4]) p.push(caixa('perna', [0.14, h, 0.14], [x, h / 2, z], 'escuro'));
  // guarda-corpo em três lados, abertura da escada na frente
  for (const [t, pos] of [[[6, 0.06, 0.06], [0, h + 1.05, -2.45]], [[0.06, 0.06, 5], [2.95, h + 1.05, 0]], [[0.06, 0.06, 5], [-2.95, h + 1.05, 0]], [[2.1, 0.06, 0.06], [-1.9, h + 1.05, 2.45]], [[2.1, 0.06, 0.06], [1.9, h + 1.05, 2.45]]]) p.push(caixa('corrimao', t, pos, 'laranja'));
  for (const [x, z] of [[-2.95, -2.45], [0, -2.45], [2.95, -2.45], [-2.95, 0], [2.95, 0], [-2.95, 2.45], [2.95, 2.45], [-0.85, 2.45], [0.85, 2.45]]) p.push(caixa('poste', [0.06, 1.1, 0.06], [x, h + 0.55, z], 'metal'));
  // escada descendo para +Z
  const deg = 5;
  for (let i = 0; i < deg; i++) p.push(caixa('degrau', [1.6, 0.06, 0.34], [0, h - (i + 1) * (h / (deg + 1)), 2.72 + i * 0.32], 'chapa'));
  for (const x of [-0.84, 0.84]) p.push(caixa('banzo', [0.08, 0.22, Math.hypot(h, deg * 0.32 + 0.3)], [x, h / 2, 2.55 + deg * 0.16], 'escuro', [Math.atan2(h, deg * 0.32 + 0.3) * 57.3, 0, 0]));
  return { descricao: 'Plataforma metálica de chapa xadrez com escada e guarda-corpo', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('chapa', 'escuro', 'laranja', 'metal'), passos: p };
}

function container(mat = 'container_laranja') {
  N = 0;
  const [L, H, P] = [6.06, 2.59, 2.44];
  const p = [caixa('corpo', [L - 0.1, H - 0.1, P - 0.1], [0, H / 2, 0], mat)];
  for (const x of [-L / 2 + 0.08, L / 2 - 0.08]) for (const z of [-P / 2 + 0.08, P / 2 - 0.08]) p.push(caixa('coluna', [0.16, H, 0.16], [x, H / 2, z], 'escuro'));
  for (const y of [0.08, H - 0.08]) for (const z of [-P / 2 + 0.08, P / 2 - 0.08]) p.push(caixa('viga', [L, 0.16, 0.16], [0, y, z], 'escuro'));
  for (const z of [-0.45, -0.15, 0.15, 0.45]) p.push(caixa('tranca', [0.04, H - 0.3, 0.04], [L / 2 + 0.02, H / 2, z], 'metal'));
  return { descricao: 'Contêiner de 20 pés', som: { corpo: 'objeto', material: 'metal' }, materiais: mats(mat, 'escuro', 'metal'), passos: p };
}

function tanque() {
  N = 0;
  return { descricao: 'Tanque cilíndrico horizontal sobre berços', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('creme', 'escuro', 'laranja', 'teal'), passos: [
    { nome: 'casco', tipo: 'capsula', raio: 1.1, comprimento: 3.4, pos: [0, 1.55, 0], rot: [0, 0, 90], material: 'creme' },
    caixa('berco', [0.5, 0.9, 2.0], [-1.3, 0.45, 0], 'escuro'), caixa('berco', [0.5, 0.9, 2.0], [1.3, 0.45, 0], 'escuro'),
    cil('cinta', 1.13, 0.25, [0, 1.55, 0], 'laranja', [0, 0, 90]),
    tubo('valvula', [[2.6, 1.55, 0], [2.95, 1.55, 0], [3.05, 1.2, 0], [3.05, 0.3, 0]], 0.08, 'teal'),
    cil('tampa', 0.35, 0.15, [0, 2.7, 0], 'escuro'),
  ] };
}

function gerador() {
  N = 0;
  return { descricao: 'Gerador industrial', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('escuro', 'laranja', 'metal', 'alerta'), passos: [
    caixa('base', [2.4, 0.2, 1.3], [0, 0.1, 0], 'escuro'), caixaR('corpo', [2.2, 1.3, 1.15], [0, 0.85, 0], 'laranja', 0.08),
    caixa('grelha', [0.05, 0.9, 0.8], [1.11, 0.85, 0], 'escuro'), caixa('grelha', [0.05, 0.9, 0.8], [-1.11, 0.85, 0], 'escuro'),
    cil('escape', 0.07, 0.9, [-0.7, 1.9, 0.3], 'metal'), esfera('luz', 0.06, [0.8, 1.55, 0.5], 'alerta'),
  ] };
}

function terminal() {
  N = 0;
  return { descricao: 'Terminal de controle com tela', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('metal', 'escuro', 'tela', 'laranja'), passos: [
    caixa('pe', [0.5, 1.1, 0.4], [0, 0.55, 0], 'metal'), caixa('cabeca', [0.7, 0.55, 0.12], [0, 1.35, 0.05], 'escuro', [-20, 0, 0]),
    caixa('tela', [0.56, 0.38, 0.02], [0, 1.36, 0.12], 'tela', [-20, 0, 0]), caixa('faixa', [0.52, 0.08, 0.42], [0, 0.9, 0], 'laranja'),
  ] };
}

function posteLuz() {
  N = 0;
  return { descricao: 'Poste de iluminação de área com duas luminárias', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('concreto', 'escuro', 'lampada', 'metal'), passos: [
    cil('base', 0.35, 0.6, [0, 0.3, 0], 'concreto'), cil('poste', 0.11, 9, [0, 5.1, 0], 'escuro', null, { raio_topo: 0.07, segmentos: 12 }),
    caixa('travessa', [1.6, 0.1, 0.1], [0, 9.4, 0], 'escuro'),
    caixa('luminaria', [0.55, 0.16, 0.35], [-0.7, 9.3, 0], 'metal', [0, 0, 12]), caixa('luminaria', [0.55, 0.16, 0.35], [0.7, 9.3, 0], 'metal', [0, 0, -12]),
    caixa('lampada', [0.45, 0.03, 0.26], [-0.7, 9.21, 0], 'lampada', [0, 0, 12]), caixa('lampada', [0.45, 0.03, 0.26], [0.7, 9.21, 0], 'lampada', [0, 0, -12]),
  ] };
}

function andaime() {
  N = 0;
  const p = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(cil('montante', 0.05, 6.4, [x, 3.2, z], 'metal', null, { segmentos: 10 }));
  for (let y = 0.4; y < 6.4; y += 1.5) { p.push(caixa('travessa', [2, 0.05, 0.05], [0, y, 1], 'metal'), caixa('travessa', [2, 0.05, 0.05], [0, y, -1], 'metal'), caixa('travessa', [0.05, 0.05, 2], [1, y, 0], 'metal'), caixa('travessa', [0.05, 0.05, 2], [-1, y, 0], 'metal')); }
  for (let y = 0.4; y < 5.5; y += 1.5) p.push(caixa('diagonal', [0.04, 0.04, 2.5], [1, y + 0.75, 0], 'laranja', [36.9, 0, 0]));
  p.push(caixa('piso', [2.1, 0.06, 2.1], [0, 6.2, 0], 'grade'), caixa('rodape', [2.1, 0.25, 0.04], [0, 6.35, 1.03], 'laranja'));
  return { descricao: 'Torre de andaime com piso de grade', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('metal', 'laranja', 'grade'), passos: p };
}

function portico() {
  N = 0;
  return { descricao: 'Pórtico de entrada com viga de perigo e luz de alerta', som: { corpo: 'objeto', material: 'concreto' }, materiais: mats('creme', 'laranja', 'perigo_laranja', 'escuro', 'alerta', 'concreto'), passos: [
    caixa('sapata', [1.2, 0.3, 1.2], [-3.4, 0.15, 0], 'concreto'), caixa('sapata', [1.2, 0.3, 1.2], [3.4, 0.15, 0], 'concreto'),
    caixaR('pilar', [0.85, 4.6, 0.85], [-3.4, 2.6, 0], 'creme', 0.08), caixaR('pilar', [0.85, 4.6, 0.85], [3.4, 2.6, 0], 'creme', 0.08),
    caixa('faixa', [0.88, 0.3, 0.88], [-3.4, 1.4, 0], 'laranja'), caixa('faixa', [0.88, 0.3, 0.88], [3.4, 1.4, 0], 'laranja'),
    caixa('viga', [7.7, 0.65, 0.7], [0, 5.1, 0], 'perigo_laranja'), caixa('capa', [7.8, 0.12, 0.8], [0, 5.48, 0], 'escuro'),
    esfera('alerta', 0.14, [0, 5.65, 0], 'alerta'), caixa('painel', [0.4, 0.5, 0.1], [-2.85, 2.2, 0.45], 'escuro'),
  ] };
}

function caixote(mat = 'verde_militar') {
  N = 0;
  return { descricao: 'Caixote de carga com cintas', som: { corpo: 'objeto', material: 'madeira' }, materiais: mats(mat, 'escuro', 'laranja'), passos: [
    caixaR('corpo', [1.3, 0.8, 0.85], [0, 0.42, 0], mat, 0.05), caixa('cinta', [0.08, 0.82, 0.87], [-0.35, 0.42, 0], 'escuro'), caixa('cinta', [0.08, 0.82, 0.87], [0.35, 0.42, 0], 'escuro'),
    caixa('etiqueta', [0.3, 0.2, 0.02], [0, 0.5, 0.43], 'laranja'),
  ] };
}

function antenaTorre() {
  N = 0;
  const p = []; const H = 16, r = 0.45;
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; p.push(cil('perna', 0.045, H, [Math.cos(a) * r, H / 2, Math.sin(a) * r], 'escuro', null, { segmentos: 8, raio_topo: 0.03 })); }
  for (let y = 0.8; y < H; y += 1.2) p.push({ nome: nome('anel'), tipo: 'toro', raio: r * (1 - y / H * 0.4), espessura: 0.025, pos: [0, y, 0], rot: [90, 0, 0], material: 'escuro' });
  p.push(cil('topo', 0.04, 3, [0, H + 1.5, 0], 'escuro'), esfera('luz', 0.1, [0, H + 3.05, 0], 'alerta'));
  for (const [y, a] of [[H - 2, 0], [H - 3.5, 120]]) p.push(caixa('painel', [0.35, 1.2, 0.1], [Math.cos(rad(a)) * 0.6, y, Math.sin(rad(a)) * 0.6], 'metal', [0, -a, 0]));
  return { descricao: 'Torre de antena treliçada com luz de balizamento', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('escuro', 'alerta', 'metal'), passos: p };
}

function canos() {
  N = 0;
  return { descricao: 'Canos paralelos sobre suportes', som: { corpo: 'objeto', material: 'metal' }, materiais: mats('teal', 'metal', 'escuro'), passos: [
    tubo('cano', [[-4, 0.5, -0.25], [4, 0.5, -0.25]], 0.14, 'metal'), tubo('cano', [[-4, 0.5, 0.25], [4, 0.5, 0.25]], 0.11, 'teal'),
    ...[-3, 0, 3].map((x) => caixa('suporte', [0.15, 0.5, 0.8], [x, 0.25, 0], 'escuro')),
  ] };
}

// ------------------------------------------------------------------ layout do set
function arena() {
  N = 0;
  const p = [];
  const inc = (n, ref, copias) => p.push({ nome: n, tipo: 'incluir', ref, copias: copias.map((c) => ({ pos: r3(c.pos), rot: r3(c.rot || [0, 0, 0]) })) });
  const polar = (th, r, y = 0) => [Math.sin(rad(th)) * r, y, Math.cos(rad(th)) * r];
  // piso circular com almofada central e marcações pintadas
  p.push(cil('piso', 23, 0.5, [0, 0.0, 0], 'concreto_piso', null, { segmentos: 72, chao: true }));
  p.push(cil('meio_fio', 23.4, 0.35, [0, -0.05, 0], 'concreto', null, { segmentos: 72, chao: true }));
  p.push(cil('almofada', 7, 0.08, [0, 0.27, 0], 'concreto_piso', null, { segmentos: 64 }));
  for (const [rr, y] of [[6.2, 0.31], [3.4, 0.31]]) p.push({ nome: nome('marca'), tipo: 'toro', raio: rr, espessura: 0.09, pos: [0, y, 0], rot: [90, 0, 0], escala: [1, 1, 0.12], material: 'tinta' });
  for (const th of [70, 290, 180]) { const c = polar(th, 15, 0.27); p.push({ nome: nome('marca'), tipo: 'toro', raio: 2.4, espessura: 0.07, pos: c, rot: [90, 0, 0], escala: [1, 1, 0.12], material: 'tinta' }); }
  // quatro módulos voltados para o centro, entrada aberta em +Z (de onde vem o caminho)
  const mods = [50, 130, 230, 310];
  inc('modulos_a', 'props/modulo_a', mods.filter((_, i) => i % 2 === 0).map((th) => ({ pos: polar(th, 27.5), rot: [0, th + 180, 0] })));
  inc('modulos_b', 'props/modulo_b', mods.filter((_, i) => i % 2 === 1).map((th) => ({ pos: polar(th, 27.5), rot: [0, th + 180, 0] })));
  // muros no anel externo entre os módulos (funil na entrada)
  const muros = [];
  for (const [a, b] of [[22, 36], [64, 116], [144, 216], [244, 296], [324, 338]]) for (let th = a; th <= b + 0.1; th += 7.6) muros.push({ pos: polar(th, 31), rot: [0, th, 0] });
  inc('muros', 'props/muro', muros);
  // passarelas elevadas ligando os módulos pelas laterais
  const pas = [];
  for (const [a, b] of [[66, 114], [246, 294], [146, 214]]) for (let th = a; th <= b + 0.1; th += 8.3) pas.push({ pos: polar(th, 28.5), rot: [0, th, 0] });
  inc('passarelas', 'props/passarela', pas);
  // plataforma com escada no fundo, de frente para a entrada (onde fica a arma)
  inc('plataforma', 'props/plataforma', [{ pos: [0, 0.25, -16.5], rot: [0, 0, 0] }]);
  // barreiras como cobertura dentro da arena
  inc('barreiras', 'props/barreira', [
    { pos: [-8, 0.25, 6], rot: [0, 25, 0] }, { pos: [-6.2, 0.25, 9.3], rot: [0, 70, 0] }, { pos: [9, 0.25, 4], rot: [0, -32, 0] },
    { pos: [7.5, 0.25, -8], rot: [0, 80, 0] }, { pos: [-10, 0.25, -9], rot: [0, 12, 0] }, { pos: [13.5, 0.25, -2.5], rot: [0, 95, 0] },
    { pos: [-14, 0.25, 2], rot: [0, 88, 0] }, { pos: [3.2, 0.25, 13], rot: [0, -8, 0] }, { pos: [-3.5, 0.25, 15.5], rot: [0, 15, 0] },
  ]);
  inc('barreiras_baixas', 'props/barreira_baixa', [{ pos: [11, 0.25, 10.5], rot: [0, -50, 0] }, { pos: [-12.5, 0.25, -14], rot: [0, 40, 0] }, { pos: [15.5, 0.25, -11], rot: [0, 60, 0] }]);
  // equipamentos espalhados
  inc('container_arena', 'props/container_laranja', [{ pos: [16.5, 0.25, 8.5], rot: [0, 32, 0] }]);
  inc('tanque', 'props/tanque', [{ pos: [-17.5, 0.25, -7.5], rot: [0, 62, 0] }]);
  inc('geradores', 'props/gerador', [{ pos: [18.2, 0.25, -12.5], rot: [0, -40, 0] }, { pos: [-19.5, 0.25, 9], rot: [0, 110, 0] }]);
  inc('terminais', 'props/terminal', [{ pos: [4.2, 0.25, -14.2], rot: [0, -10, 0] }, { pos: [-20.5, 0.25, -1], rot: [0, 95, 0] }]);
  inc('caixotes', 'props/caixote', [{ pos: [17.5, 0.25, 4.2], rot: [0, 20, 0] }, { pos: [18.4, 0.25, 5.5], rot: [0, 4, 0] }, { pos: [17.9, 1.07, 4.9], rot: [0, 35, 0] }, { pos: [-15, 0.25, 12.5], rot: [0, -30, 0] }]);
  inc('andaime', 'props/andaime', [{ pos: polar(205, 21, 0.25), rot: [0, 25, 0] }]);
  inc('postes', 'props/poste_luz', [20, 90, 160, 200, 270, 340].map((th) => ({ pos: polar(th, 24.2), rot: [0, th, 0] })));
  inc('antenas', 'props/antena_torre', [{ pos: polar(140, 35), rot: [0, 0, 0] }, { pos: polar(318, 36), rot: [0, 40, 0] }]);
  inc('canos', 'props/canos', [{ pos: polar(100, 33.5), rot: [0, 100, 0] }, { pos: polar(260, 33.5), rot: [0, 260, 0] }]);
  inc('portico', 'props/portico', [{ pos: [0, 0, 23.2], rot: [0, 0, 0] }]);

  // ---------------------------------------------------- corredor de contêineres pelo caminho (perseguição)
  const way = [[10, 82], [6, 58], [2, 36], [0, 25]];
  const cont = { container_laranja: [], container_cinza: [], container_ferrugem: [] };
  const tipos = ['container_cinza', 'container_ferrugem', 'container_laranja', 'container_cinza', 'container_ferrugem'];
  let k = 0;
  const seg = (A, B, de, ate, passo, lados, largura) => {
    const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, nx = uz, nz = -ux;
    const ry = Math.atan2(-uz, ux) * 57.2958;
    for (let s = de; s <= ate; s += passo) for (const lado of lados) {
      k++;
      if (k % 7 === 3) continue; // vãos: frestas para a câmera e para o tigre aparecer
      const off = lado * (largura / 2 + 1.22), torto = ((k * 37) % 9 - 4) * 0.8;
      const x = A[0] + ux * s + nx * off, z = A[1] + uz * s + nz * off;
      cont[tipos[k % tipos.length]].push({ pos: [x, 0, z], rot: [0, ry + torto, 0] });
      if (k % 3 === 0) cont[tipos[(k + 2) % tipos.length]].push({ pos: [x, 2.59, z], rot: [0, ry + torto * 0.5 + 2, 0] }); // empilhado
    }
  };
  // trecho apertado (3,4 m) entre z≈36 e z≈58, mais aberto até 82
  seg(way[1], way[2], 1, 21, 6.3, [-1, 1], 3.4);
  seg(way[0], way[1], 2, 20, 8, [-1, 1], 5.5);
  for (const [n, l] of Object.entries(cont)) if (l.length) inc('corredor_' + n, 'props/' + n, l);
  // barreiras em zigue-zague e muros quebrados na boca do corredor
  inc('corredor_barreiras', 'props/barreira', [{ pos: [3.2, 0, 31], rot: [0, 70, 0] }, { pos: [-2.2, 0, 29], rot: [0, 110, 0] }, { pos: [8.5, 0, 66], rot: [0, 30, 0] }, { pos: [4, 0, 70], rot: [0, -20, 0] }]);
  inc('corredor_muros', 'props/muro', [{ pos: [-4.6, 0, 33], rot: [0, 80, 0] }, { pos: [5.8, 0, 34], rot: [0, 100, 0] }]);
  inc('corredor_postes', 'props/poste_luz', [{ pos: [5.6, 0, 46], rot: [0, 10, 0] }, { pos: [11.5, 0, 72], rot: [0, -20, 0] }]);
  inc('corredor_caixotes', 'props/caixote', [{ pos: [-1.4, 0, 44.5], rot: [0, 28, 0] }, { pos: [6.4, 0, 52], rot: [0, -12, 0] }]);
  return {
    descricao: 'Arena de confronto a céu aberto (referência arena.jpg): piso circular de concreto com marcações, 4 módulos pré-fabricados, muros, passarelas, plataforma com escada, barreiras de cobertura, pórtico na entrada e corredor de contêineres pelo caminho de grama',
    som: { piso: 'concreto', ambiente: 'externo_vento' },
    materiais: mats('concreto_piso', 'concreto', 'tinta'),
    passos: p,
  };
}

salvar('props/barreira', barreira(3, 1));
salvar('props/barreira_baixa', barreira(2, 0.7));
salvar('props/muro', muro());
salvar('props/modulo_a', modulo(0));
salvar('props/modulo_b', modulo(1));
salvar('props/passarela', passarela());
salvar('props/plataforma', plataforma());
salvar('props/container_laranja', container('container_laranja'));
salvar('props/container_cinza', container('container_cinza'));
salvar('props/container_ferrugem', container('container_ferrugem'));
salvar('props/tanque', tanque());
salvar('props/gerador', gerador());
salvar('props/terminal', terminal());
salvar('props/poste_luz', posteLuz());
salvar('props/andaime', andaime());
salvar('props/portico', portico());
salvar('props/caixote', caixote());
salvar('props/antena_torre', antenaTorre());
salvar('props/canos', canos());
salvar('cenarios/arena', arena());
