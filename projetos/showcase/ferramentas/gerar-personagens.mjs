// Gera os esqueletos (templates do Módulo Ossos) e os personagens do showcase "Caçada" como receitas.
// Tudo feito de primitivas do estúdio: nada de modelo de terceiros.
// Uso: node projetos/showcase/ferramentas/gerar-personagens.mjs
import fs from 'node:fs';
import path from 'node:path';
import { tigre as tigreRef, ossosQuadrupede } from './personagens/tigre.mjs';
import { runner as runnerRef } from './personagens/runner.mjs';

const RAIZ = path.resolve(import.meta.dirname, '..', 'biblioteca');
const r3 = (v) => v.map((x) => Math.round(x * 1000) / 1000);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const add = (a, b) => a.map((x, i) => x + b[i]);
const mul = (a, k) => a.map((x) => x * k);
const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const len = (a) => Math.hypot(...a);
const deg = (r) => (r * 180) / Math.PI;

/** Euler XYZ (graus) que gira +Y para a direção d (quaternion setFromUnitVectors → matriz → euler). */
function alinharY(d, giro = 0) {
  const n = mul(d, 1 / (len(d) || 1));
  const dot = n[1];
  let q;
  if (dot < -0.999999) q = [1, 0, 0, 0];
  else { const ax = [n[2], 0, -n[0]]; q = [ax[0], ax[1], ax[2], 1 + dot]; const l = Math.hypot(...q); q = q.map((x) => x / l); }
  if (giro) { // gira em torno do próprio eixo depois de alinhar: q * qy(giro)
    const h = (giro * Math.PI) / 360, qy = [0, Math.sin(h), 0, Math.cos(h)];
    const [x1, y1, z1, w1] = q, [x2, y2, z2, w2] = qy;
    q = [w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2];
  }
  const [x, y, z, w] = q;
  const m11 = 1 - 2 * (y * y + z * z), m12 = 2 * (x * y - w * z), m13 = 2 * (x * z + w * y);
  const m23 = 2 * (y * z - w * x), m33 = 1 - 2 * (x * x + y * y);
  const ey = Math.asin(Math.max(-1, Math.min(1, m13)));
  let ex, ez;
  if (Math.abs(m13) < 0.9999999) { ex = Math.atan2(-m23, m33); ez = Math.atan2(-m12, m11); }
  else { const m32 = 2 * (y * z + w * x), m22 = 1 - 2 * (x * x + z * z); ex = Math.atan2(m32, m22); ez = 0; }
  return r3([deg(ex), deg(ey), deg(ez)]);
}

function salvar(ref, obj) {
  const f = path.join(RAIZ, ref + '.json');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(obj, null, 1));
  console.log('ok', ref, obj.passos ? obj.passos.length + ' passos' : (obj.ossos?.length || 0) + ' ossos');
}

// ================================================================== templates
const ESPELHAR = (lista) => {
  const out = [];
  for (const o of lista) {
    out.push(o);
    if (o.nome.endsWith('_esq')) out.push({ ...o, nome: o.nome.replace('_esq', '_dir'), pai: o.pai?.replace('_esq', '_dir') ?? null, pos: [-o.pos[0], o.pos[1], o.pos[2]] });
  }
  return out;
};

const QUAD = ESPELHAR([
  { nome: 'pelvis', pai: null, pos: [0, 0.95, -0.7] },
  { nome: 'lombar', pai: 'pelvis', pos: [0, 0.97, -0.3] },
  { nome: 'torax', pai: 'lombar', pos: [0, 0.99, 0.12] },
  { nome: 'peito', pai: 'torax', pos: [0, 0.96, 0.5] },
  { nome: 'pescoco1', pai: 'peito', pos: [0, 1.02, 0.72] },
  { nome: 'pescoco2', pai: 'pescoco1', pos: [0, 1.1, 0.92] },
  { nome: 'cabeca', pai: 'pescoco2', pos: [0, 1.14, 1.08] },
  { nome: 'mandibula', pai: 'cabeca', pos: [0, 1.06, 1.14] },
  { nome: 'escapula_esq', pai: 'peito', pos: [0.19, 1.0, 0.55] },
  { nome: 'umero_esq', pai: 'escapula_esq', pos: [0.22, 0.74, 0.56] },
  { nome: 'radio_esq', pai: 'umero_esq', pos: [0.23, 0.44, 0.47] },
  { nome: 'carpo_esq', pai: 'radio_esq', pos: [0.23, 0.13, 0.52] },
  { nome: 'pata_esq', pai: 'carpo_esq', pos: [0.23, 0.03, 0.64] },
  { nome: 'femur_esq', pai: 'pelvis', pos: [0.2, 0.9, -0.74] },
  { nome: 'tibia_esq', pai: 'femur_esq', pos: [0.21, 0.56, -0.55] },
  { nome: 'tarso_esq', pai: 'tibia_esq', pos: [0.21, 0.3, -0.88] },
  { nome: 'pata_tras_esq', pai: 'tarso_esq', pos: [0.21, 0.03, -0.78] },
  { nome: 'cauda1', pai: 'pelvis', pos: [0, 0.96, -0.92] },
  { nome: 'cauda2', pai: 'cauda1', pos: [0, 0.92, -1.16] },
  { nome: 'cauda3', pai: 'cauda2', pos: [0, 0.84, -1.4] },
  { nome: 'cauda4', pai: 'cauda3', pos: [0, 0.74, -1.62] },
  { nome: 'cauda5', pai: 'cauda4', pos: [0, 0.64, -1.82] },
  { nome: 'cauda6', pai: 'cauda5', pos: [0, 0.56, -2.0] },
  { nome: 'cauda7', pai: 'cauda6', pos: [0, 0.5, -2.16] },
]);

const quadrupede = {
  id: 'quadrupede',
  versao: 2,
  descricao: 'Esqueleto quadrúpede felino (Módulo Ossos). Normalizado para altura de cernelha 1; o estúdio escala pela altura do asset. Olha para +Z, esquerda = +X. Pernas com IK de duas juntas + pata travada no chão.',
  ossos: ossosQuadrupede(),
  cadeias: {
    coluna: { papel: 'coluna', ossos: ['pelvis', 'lombar', 'torax', 'peito'] },
    pescoco: { papel: 'pescoco', ossos: ['pescoco1', 'pescoco2'] },
    cabeca: { papel: 'cabeca', ossos: ['cabeca'] },
    mandibula: { papel: 'mandibula', ossos: ['mandibula'] },
    cauda: { papel: 'cauda', ossos: ['cauda1', 'cauda2', 'cauda3', 'cauda4', 'cauda5', 'cauda6'] },
    perna_fe: { papel: 'perna', a: 'umero_esq', b: 'radio_esq', c: 'carpo_esq', pe: 'pata_esq', polo: [0, 0, -1], marcha: 'fe', recolher: 45, dobra_voo: 30 },
    perna_fd: { papel: 'perna', a: 'umero_dir', b: 'radio_dir', c: 'carpo_dir', pe: 'pata_dir', polo: [0, 0, -1], marcha: 'fd', recolher: 45, dobra_voo: 30 },
    perna_te: { papel: 'perna', a: 'femur_esq', b: 'tibia_esq', c: 'tarso_esq', pe: 'pata_tras_esq', polo: [0, 0, 1], marcha: 'te', recolher: -25, dobra_voo: 25 },
    perna_td: { papel: 'perna', a: 'femur_dir', b: 'tibia_dir', c: 'tarso_dir', pe: 'pata_tras_dir', polo: [0, 0, 1], marcha: 'td', recolher: -25, dobra_voo: 25 },
  },
  limites_juntas: {
    pescoco1: { x: [-35, 35], y: [-40, 40], z: [-15, 15] },
    pescoco2: { x: [-35, 35], y: [-40, 40], z: [-15, 15] },
    cabeca: { x: [-45, 45], y: [-60, 60], z: [-20, 20] },
    mandibula: { x: [0, 55], y: [0, 0], z: [0, 0] },
    lombar: { x: [-25, 25], y: [-20, 20], z: [-12, 12] },
    torax: { x: [-25, 25], y: [-20, 20], z: [-12, 12] },
  },
  poses_teste: {
    Repouso: {},
    'Bote (agachar)': { pelvis: [8, 0, 0], peito: [-10, 0, 0], cabeca: [10, 0, 0] },
    'Rugido': { pescoco1: [-20, 0, 0], cabeca: [-15, 0, 0], mandibula: [45, 0, 0] },
    'Torção': { lombar: [0, 18, 0], torax: [0, 18, 0], pescoco1: [0, 30, 0] },
    'Cauda': { cauda1: [20, 25, 0], cauda2: [10, 20, 0], cauda3: [0, 20, 0] },
  },
  limites: { perda_volume_max: 0.1 },
};

// humanoide: o mesmo de antes, agora com cadeias e limites
const humanoide = JSON.parse(fs.readFileSync(path.join(RAIZ, 'rigs', 'humanoide.json'), 'utf8'));
Object.assign(humanoide, {
  versao: 2,
  cadeias: {
    coluna: { papel: 'coluna', ossos: ['quadril', 'coluna', 'peito'] },
    pescoco: { papel: 'pescoco', ossos: ['pescoco'] },
    cabeca: { papel: 'cabeca', ossos: ['cabeca'] },
    perna_esq: { papel: 'perna', a: 'coxa_esq', b: 'canela_esq', c: 'pe_esq', polo: [0, 0, 1], marcha: 'e', dobra_voo: 20 },
    perna_dir: { papel: 'perna', a: 'coxa_dir', b: 'canela_dir', c: 'pe_dir', polo: [0, 0, 1], marcha: 'd', dobra_voo: 20 },
    braco_esq: { papel: 'braco', a: 'braco_esq', b: 'antebraco_esq', c: 'mao_esq', polo: [0, -0.3, -1] },
    braco_dir: { papel: 'braco', a: 'braco_dir', b: 'antebraco_dir', c: 'mao_dir', polo: [0, -0.3, -1] },
  },
  limites_juntas: {
    cabeca: { x: [-40, 40], y: [-70, 70], z: [-25, 25] },
    pescoco: { x: [-30, 30], y: [-40, 40], z: [-20, 20] },
    coluna: { x: [-30, 45], y: [-35, 35], z: [-20, 20] },
    peito: { x: [-20, 30], y: [-30, 30], z: [-15, 15] },
  },
});

// ================================================================== construtores de peças
function kit(H, tpl) {
  const J = (n) => mul(tpl.find((o) => o.nome === n).pos, H);
  const passos = [];
  let k = 0;
  const nm = (n) => `${n}_${++k}`;
  const p = (o) => { passos.push(o); return o; };
  /** peça de primitiva entre dois pontos (eixo Y alinhado de a para b) */
  const entre = (n, tipo, a, b, extra) => {
    const d = sub(b, a), L = len(d), c = lerp(a, b, 0.5);
    const base = { nome: nm(n), tipo, pos: r3(c), rot: alinharY(d, extra.giro || 0) };
    delete extra.giro;
    if (tipo === 'capsula') Object.assign(base, { raio: extra.raio, comprimento: Math.max(0.01, L - 2 * extra.raio + (extra.sobra || 0)) });
    else if (tipo === 'cilindro') Object.assign(base, { raio: extra.raio, raio_topo: extra.raio_topo ?? extra.raio, altura: L + (extra.sobra || 0), segmentos: extra.segmentos || 20 });
    else if (tipo === 'cone') Object.assign(base, { raio: extra.raio, altura: L, segmentos: extra.segmentos || 16 });
    else if (tipo === 'caixa_arredondada' || tipo === 'caixa') Object.assign(base, { tamanho: r3([extra.largura, L + (extra.sobra || 0), extra.espessura]), raio: extra.r ?? 0.02 });
    delete extra.raio; delete extra.raio_topo; delete extra.sobra; delete extra.largura; delete extra.espessura; delete extra.r; delete extra.segmentos;
    return p({ ...base, ...extra });
  };
  return { J, passos, nm, p, entre };
}

const espelharPassos = (passos) => {
  const out = [];
  for (const s of passos) {
    out.push(s);
    if (!s.osso?.endsWith('_esq') && !(s.pos && Math.abs(s.pos[0]) > 1e-4 && s.lado_espelho)) continue;
    const c = JSON.parse(JSON.stringify(s));
    c.nome = s.nome.replace('_esq', '_dir') + (s.nome.includes('_esq') ? '' : '_d');
    c.osso = s.osso.replace('_esq', '_dir');
    if (c.ossos) c.ossos = c.ossos.map((o) => o.replace('_esq', '_dir'));
    c.pos = [-s.pos[0], s.pos[1], s.pos[2]];
    if (c.rot) c.rot = [s.rot[0], -s.rot[1], -s.rot[2]];
    delete c.lado_espelho;
    out.push(c);
  }
  return out;
};

// ================================================================== tigre biomecânico
function tigre() {
  const H = 1.15;
  const { J, passos, nm, p, entre } = kit(H, QUAD);
  const placa = 'blindagem', listra = 'listrada', carne = 'musculo';
  // ----- coluna e tronco
  p({ nome: 'pelve', tipo: 'caixa_arredondada', tamanho: [0.5, 0.4, 0.52], raio: 0.12, pos: r3(add(J('pelvis'), [0, 0.0, -0.04])), material: placa, osso: 'pelvis' });
  entre('ventre', 'capsula', add(J('pelvis'), [0, -0.06, 0.1]), add(J('torax'), [0, -0.08, 0]), { raio: 0.2, material: carne, osso: 'lombar' });
  entre('torso', 'capsula', add(J('torax'), [0, -0.05, -0.15]), add(J('peito'), [0, -0.06, 0.05]), { raio: 0.25, material: carne, osso: 'torax' });
  // placas do dorso, sobrepostas como escamas, listradas
  const dorso = [['pelvis', -0.86, 0.02], ['pelvis', -0.6, 0.04], ['lombar', -0.36, 0.06], ['lombar', -0.12, 0.07], ['torax', 0.1, 0.08], ['torax', 0.3, 0.08], ['peito', 0.5, 0.06]];
  dorso.forEach(([o, z, dy], i) => p({ nome: nm('placa_dorso'), tipo: 'caixa_arredondada', tamanho: [0.46 - Math.abs(i - 3) * 0.02, 0.07, 0.3], raio: 0.03, pos: r3([0, (1.0 + dy) * H + 0.1, z * H]), rot: [-6, 0, 0], material: listra, osso: o }));
  // costelas expostas (estrutura) com o núcleo aceso por dentro
  for (let i = 0; i < 4; i++) {
    const z = (-0.05 + i * 0.14) * H;
    p({ nome: nm('costela'), tipo: 'toro', raio: 0.275, espessura: 0.024, pos: r3([0, 0.93 * H, z]), escala: [1, 0.92, 1], material: 'estrutura', osso: 'torax' });
  }
  p({ nome: 'nucleo', tipo: 'esfera', raio: 0.11, pos: r3([0, 0.88 * H, 0.22 * H]), material: 'nucleo', osso: 'torax' });
  p({ nome: 'placa_ventre', tipo: 'caixa_arredondada', tamanho: [0.3, 0.06, 0.7], raio: 0.03, pos: r3([0, 0.72 * H, 0.05 * H]), rot: [4, 0, 0], material: placa, osso: 'torax' });
  p({ nome: 'peitoral', tipo: 'caixa_arredondada', tamanho: [0.5, 0.48, 0.36], raio: 0.12, pos: r3(add(J('peito'), [0, -0.06, 0.02])), material: placa, osso: 'peito' });
  p({ nome: 'quilha', tipo: 'caixa_arredondada', tamanho: [0.16, 0.3, 0.3], raio: 0.06, pos: r3(add(J('peito'), [0, -0.3, 0.08])), material: listra, osso: 'peito' });
  for (const [o, lado] of [['torax', 1], ['torax', -1], ['lombar', 1], ['lombar', -1]]) p({ nome: nm('flanco'), tipo: 'caixa_arredondada', tamanho: [0.05, 0.3, 0.42], raio: 0.02, pos: r3([lado * 0.27, (o === 'torax' ? 0.92 : 0.9) * H, (o === 'torax' ? 0.16 : -0.3) * H]), rot: [0, 0, lado * -10], material: listra, osso: o });
  // ----- pescoço e cabeça
  entre('pescoco_carne', 'capsula', add(J('peito'), [0, 0.02, 0]), J('cabeca'), { raio: 0.15, material: carne, osso: 'pescoco1' });
  entre('anel_pescoco', 'cilindro', add(J('pescoco1'), [0, 0.02, -0.04]), add(J('pescoco1'), [0, 0.06, 0.12]), { raio: 0.19, raio_topo: 0.17, material: placa, osso: 'pescoco1' });
  entre('anel_pescoco', 'cilindro', add(J('pescoco2'), [0, 0.0, -0.06]), add(J('pescoco2'), [0, 0.04, 0.1]), { raio: 0.17, raio_topo: 0.15, material: listra, osso: 'pescoco2' });
  const C = J('cabeca');
  p({ nome: 'cranio', tipo: 'caixa_arredondada', tamanho: [0.34, 0.25, 0.36], raio: 0.1, pos: r3(add(C, [0, 0.06, 0.08])), material: placa, osso: 'cabeca' });
  p({ nome: 'focinho', tipo: 'caixa_arredondada', tamanho: [0.22, 0.15, 0.26], raio: 0.06, pos: r3(add(C, [0, 0.01, 0.32])), rot: [8, 0, 0], material: placa, osso: 'cabeca' });
  p({ nome: 'nariz', tipo: 'caixa_arredondada', tamanho: [0.1, 0.06, 0.06], raio: 0.02, pos: r3(add(C, [0, 0.05, 0.45])), material: 'estrutura', osso: 'cabeca' });
  p({ nome: 'testa', tipo: 'caixa_arredondada', tamanho: [0.3, 0.05, 0.3], raio: 0.02, pos: r3(add(C, [0, 0.19, 0.12])), rot: [-12, 0, 0], material: listra, osso: 'cabeca' });
  for (const lado of [1, -1]) {
    p({ nome: nm('olho'), tipo: 'caixa_arredondada', tamanho: [0.07, 0.022, 0.03], raio: 0.008, pos: r3(add(C, [lado * 0.115, 0.1, 0.27])), rot: [0, lado * 25, lado * -14], material: 'olho', osso: 'cabeca' });
    p({ nome: nm('sobrancelha'), tipo: 'caixa_arredondada', tamanho: [0.11, 0.035, 0.08], raio: 0.01, pos: r3(add(C, [lado * 0.11, 0.14, 0.27])), rot: [-20, lado * 20, lado * -18], material: placa, osso: 'cabeca' });
    p({ nome: nm('orelha'), tipo: 'cone', raio: 0.07, altura: 0.15, segmentos: 4, pos: r3(add(C, [lado * 0.13, 0.25, -0.02])), rot: [-25, 0, lado * -20], escala: [1, 1, 0.45], material: listra, osso: 'cabeca' });
    p({ nome: nm('bochecha'), tipo: 'caixa_arredondada', tamanho: [0.05, 0.14, 0.2], raio: 0.02, pos: r3(add(C, [lado * 0.17, 0.0, 0.12])), rot: [0, lado * 8, lado * 8], material: listra, osso: 'cabeca' });
    p({ nome: nm('presa'), tipo: 'cone', raio: 0.018, altura: 0.11, pos: r3(add(C, [lado * 0.07, -0.1, 0.4])), rot: [180, 0, 0], material: 'dente', osso: 'cabeca' });
    p({ nome: nm('cabo_cabeca'), tipo: 'tubo', pontos: [r3(add(C, [lado * 0.12, -0.04, -0.06])), r3(add(J('pescoco2'), [lado * 0.14, -0.06, 0])), r3(add(J('pescoco1'), [lado * 0.15, -0.08, -0.04]))], raio: 0.022, material: 'cabo', osso: 'pescoco2' });
  }
  for (let i = 0; i < 5; i++) p({ nome: nm('dente'), tipo: 'cone', raio: 0.012, altura: 0.04, pos: r3(add(C, [(i - 2) * 0.035, -0.075, 0.41])), rot: [180, 0, 0], material: 'dente', osso: 'cabeca' });
  const M = J('mandibula');
  p({ nome: 'mandibula', tipo: 'caixa_arredondada', tamanho: [0.2, 0.06, 0.32], raio: 0.025, pos: r3(add(M, [0, -0.03, 0.2])), rot: [-4, 0, 0], material: placa, osso: 'mandibula' });
  for (let i = 0; i < 5; i++) p({ nome: nm('dente_inf'), tipo: 'cone', raio: 0.011, altura: 0.035, pos: r3(add(M, [(i - 2) * 0.032, 0.012, 0.33])), material: 'dente', osso: 'mandibula' });
  for (const lado of [1, -1]) p({ nome: nm('presa_inf'), tipo: 'cone', raio: 0.015, altura: 0.07, pos: r3(add(M, [lado * 0.07, 0.03, 0.3])), material: 'dente', osso: 'mandibula' });
  // ----- pernas (só esquerda; a direita sai espelhada)
  const perna = [];
  const pp = (o) => { perna.push(o); return o; };
  const ent = (n, tipo, a, b, extra) => { const s = entre(n, tipo, a, b, extra); passos.pop(); return pp(s); };
  // dianteira
  pp({ nome: 'ombreira_esq', tipo: 'caixa_arredondada', tamanho: [0.08, 0.4, 0.34], raio: 0.05, pos: r3(add(J('escapula_esq'), [0.06, -0.1, 0])), rot: [12, 0, -6], material: listra, osso: 'escapula_esq' });
  ent('braco_carne_esq', 'capsula', J('umero_esq'), J('radio_esq'), { raio: 0.1, material: carne, osso: 'umero_esq' });
  ent('braco_placa_esq', 'caixa_arredondada', add(J('umero_esq'), [0.08, -0.02, 0.02]), add(J('radio_esq'), [0.08, 0.06, 0.02]), { largura: 0.05, espessura: 0.17, r: 0.02, material: placa, osso: 'umero_esq' });
  ent('pistao_braco_esq', 'cilindro', add(J('umero_esq'), [0, 0.02, 0.1]), add(J('radio_esq'), [0, 0.04, 0.08]), { raio: 0.022, material: 'pistao', osso: 'umero_esq' });
  ent('antebraco_carne_esq', 'capsula', J('radio_esq'), J('carpo_esq'), { raio: 0.075, material: carne, osso: 'radio_esq' });
  ent('canela_placa_esq', 'caixa_arredondada', add(J('radio_esq'), [0, -0.02, 0.07]), add(J('carpo_esq'), [0, 0.04, 0.07]), { largura: 0.13, espessura: 0.04, r: 0.015, material: listra, osso: 'radio_esq' });
  pp({ nome: 'cotovelo_esq', tipo: 'esfera', raio: 0.07, pos: J('radio_esq'), material: 'estrutura', osso: 'radio_esq' });
  ent('metacarpo_esq', 'capsula', J('carpo_esq'), add(J('pata_esq'), [0, 0.03, -0.05]), { raio: 0.055, material: placa, osso: 'carpo_esq' });
  pp({ nome: 'pata_esq', tipo: 'caixa_arredondada', tamanho: [0.17, 0.08, 0.2], raio: 0.035, pos: r3(add(J('pata_esq'), [0, 0.01, -0.03])), material: placa, osso: 'pata_esq' });
  for (let i = 0; i < 3; i++) pp({ nome: `garra${i}_esq`, tipo: 'cone', raio: 0.014, altura: 0.07, pos: r3(add(J('pata_esq'), [(i - 1) * 0.05, -0.005, 0.085])), rot: [100, 0, 0], material: 'dente', osso: 'pata_esq' });
  // traseira
  pp({ nome: 'anca_esq', tipo: 'caixa_arredondada', tamanho: [0.1, 0.44, 0.5], raio: 0.08, pos: r3(add(lerp(J('femur_esq'), J('tibia_esq'), 0.35), [0.07, 0.02, 0])), rot: [-25, 0, -4], material: listra, osso: 'femur_esq' });
  ent('coxa_carne_esq', 'capsula', J('femur_esq'), J('tibia_esq'), { raio: 0.13, material: carne, osso: 'femur_esq' });
  ent('pistao_coxa_esq', 'cilindro', add(J('femur_esq'), [-0.02, -0.04, -0.12]), add(J('tibia_esq'), [-0.02, 0.0, -0.1]), { raio: 0.025, material: 'pistao', osso: 'femur_esq' });
  pp({ nome: 'joelho_esq', tipo: 'esfera', raio: 0.075, pos: J('tibia_esq'), material: 'estrutura', osso: 'tibia_esq' });
  ent('perna_carne_esq', 'capsula', J('tibia_esq'), J('tarso_esq'), { raio: 0.075, material: carne, osso: 'tibia_esq' });
  ent('perna_placa_esq', 'caixa_arredondada', add(J('tibia_esq'), [0.06, -0.02, -0.04]), add(J('tarso_esq'), [0.06, 0.05, 0]), { largura: 0.04, espessura: 0.14, r: 0.015, material: placa, osso: 'tibia_esq' });
  pp({ nome: 'jarrete_esq', tipo: 'esfera', raio: 0.06, pos: J('tarso_esq'), material: 'estrutura', osso: 'tarso_esq' });
  ent('metatarso_esq', 'capsula', J('tarso_esq'), add(J('pata_tras_esq'), [0, 0.03, -0.04]), { raio: 0.05, material: placa, osso: 'tarso_esq' });
  ent('pistao_tarso_esq', 'cilindro', add(J('tarso_esq'), [0, 0.03, -0.05]), add(J('pata_tras_esq'), [0, 0.06, -0.08]), { raio: 0.016, material: 'pistao', osso: 'tarso_esq' });
  pp({ nome: 'pata_tras_esq', tipo: 'caixa_arredondada', tamanho: [0.16, 0.075, 0.2], raio: 0.033, pos: r3(add(J('pata_tras_esq'), [0, 0.01, -0.02])), material: placa, osso: 'pata_tras_esq' });
  for (let i = 0; i < 3; i++) pp({ nome: `garra_tras${i}_esq`, tipo: 'cone', raio: 0.013, altura: 0.06, pos: r3(add(J('pata_tras_esq'), [(i - 1) * 0.045, -0.005, 0.085])), rot: [100, 0, 0], material: 'dente', osso: 'pata_tras_esq' });
  // ----- cauda: segmentos que afinam, ponta em lâmina
  const caud = ['cauda1', 'cauda2', 'cauda3', 'cauda4', 'cauda5', 'cauda6', 'cauda7'];
  for (let i = 0; i < caud.length - 1; i++) {
    const r = 0.085 - i * 0.01;
    entre('cauda_seg', 'cilindro', J(caud[i]), J(caud[i + 1]), { raio: r, raio_topo: r * 0.85, sobra: -0.03, segmentos: 14, material: i % 2 ? placa : listra, osso: caud[i] });
    p({ nome: nm('cauda_junta'), tipo: 'esfera', raio: r * 0.8, pos: J(caud[i + 1]), material: carne, osso: caud[i] });
  }
  entre('cauda_lamina', 'cone', J('cauda7'), add(J('cauda7'), [0, -0.05, -0.2]), { raio: 0.035, material: 'estrutura', osso: 'cauda6' });
  return {
    id: 'tigre', tipo: 'personagem', versao: 1, origem: 'receita',
    descricao: 'Tigre biomecânico blindado (o caçador): placas de metal escuro com listras de ferrugem queimada, músculo exposto entre as placas, pistões nas pernas, costelas abertas com um núcleo aceso, olhos em fenda laranja.',
    som: { corpo: 'criatura', material: 'metal' },
    altura: H,
    rig: { template: 'quadrupede', modo: 'rigido' },
    materiais: {
      blindagem: { textura: 'MetalPlates006', repeticao_m: 0.6, cor: '#4a4e55', metalico: 0.8, rugosidade: 0.9 },
      listrada: { listras: { cores: ['#9a4a1c', '#16181b'], largura_m: 0.07, angulo: 72 }, textura: 'Rust004', repeticao_m: 0.8, rugosidade: 0.8 },
      musculo: { textura: 'Rubber004', repeticao_m: 0.4, cor: '#6b2a24', rugosidade: 0.55, verniz: 0.4 },
      estrutura: { textura: 'Metal032', repeticao_m: 0.5, cor: '#5d6168', metalico: 0.9, rugosidade: 0.8 },
      pistao: { cor: '#c4c7cb', metalico: 1, rugosidade: 0.22 },
      cabo: { cor: '#1a1a1c', rugosidade: 0.7 },
      dente: { cor: '#d6cfc0', rugosidade: 0.35, metalico: 0.3 },
      olho: { cor: '#2a0a00', emissivo: '#ff5a14', intensidade_emissiva: 12 },
      nucleo: { cor: '#3a1000', emissivo: '#ff6a1e', intensidade_emissiva: 6 },
    },
    passos: [...passos, ...espelharPassos(perna)],
  };
}

// ================================================================== Runner (humanoide ferido)
function runner() {
  const H = 1.8;
  const HUM = humanoide.ossos.map((o) => {
    // braços e pernas na largura que a armadura pede (o encaixe automático usa o X médio das peças)
    const x = o.nome.match(/^(braco|antebraco|mao)_/) ? Math.sign(o.pos[0]) * 0.33 / H : o.nome.match(/^(coxa|canela|pe)_/) ? Math.sign(o.pos[0]) * 0.115 / H : o.pos[0];
    return { ...o, pos: [x, o.pos[1], o.pos[2]] };
  });
  const { J, passos, nm, p, entre } = kit(H, HUM);
  const tec = 'traje', arm = 'armadura', acc = 'acento', esc = 'escuro';
  // tronco
  p({ nome: 'pelve', tipo: 'caixa_arredondada', tamanho: [0.32, 0.18, 0.2], raio: 0.07, pos: r3(add(J('quadril'), [0, 0.0, 0])), material: tec, osso: 'quadril' });
  p({ nome: 'cinto', tipo: 'caixa_arredondada', tamanho: [0.34, 0.06, 0.22], raio: 0.02, pos: r3(add(J('quadril'), [0, 0.07, 0])), material: esc, osso: 'quadril' });
  p({ nome: 'bolsa_cinto', tipo: 'caixa_arredondada', tamanho: [0.08, 0.1, 0.06], raio: 0.015, pos: r3(add(J('quadril'), [0.12, 0.04, -0.11])), material: esc, osso: 'quadril' });
  entre('abdomen', 'capsula', add(J('quadril'), [0, 0.08, 0]), add(J('peito'), [0, 0.02, 0]), { raio: 0.13, material: tec, osso: 'coluna' });
  p({ nome: 'peitoral', tipo: 'caixa_arredondada', tamanho: [0.4, 0.3, 0.25], raio: 0.08, pos: r3(add(J('peito'), [0, 0.06, 0.01])), material: arm, osso: 'peito' });
  p({ nome: 'faixa_peito', tipo: 'caixa_arredondada', tamanho: [0.08, 0.26, 0.255], raio: 0.02, pos: r3(add(J('peito'), [0.11, 0.06, 0.01])), material: acc, osso: 'peito' });
  p({ nome: 'abdominal', tipo: 'caixa_arredondada', tamanho: [0.3, 0.14, 0.22], raio: 0.05, pos: r3(add(J('coluna'), [0, 0.04, 0.01])), material: arm, osso: 'coluna' });
  p({ nome: 'mochila', tipo: 'caixa_arredondada', tamanho: [0.3, 0.36, 0.13], raio: 0.05, pos: r3(add(J('peito'), [0, 0.02, -0.18])), material: esc, osso: 'peito' });
  p({ nome: 'celula', tipo: 'cilindro', raio: 0.035, altura: 0.22, pos: r3(add(J('peito'), [0.1, 0.02, -0.26])), material: 'luz', osso: 'peito' });
  p({ nome: 'antena', tipo: 'cilindro', raio: 0.006, altura: 0.32, pos: r3(add(J('peito'), [-0.11, 0.3, -0.2])), rot: [-10, 0, 0], material: esc, osso: 'peito' });
  for (const lado of [1, -1]) p({ nome: nm('alca'), tipo: 'caixa', tamanho: [0.04, 0.34, 0.27], pos: r3(add(J('peito'), [lado * 0.12, 0.04, -0.02])), material: esc, osso: 'peito' });
  // cabeça: capacete com visor
  entre('pescoco', 'cilindro', J('pescoco'), add(J('cabeca'), [0, 0.04, 0]), { raio: 0.055, material: tec, osso: 'pescoco' });
  const C = J('cabeca');
  p({ nome: 'capacete', tipo: 'esfera', raio: 0.125, pos: r3(add(C, [0, 0.1, -0.01])), escala: [0.95, 1.08, 1.1], material: arm, osso: 'cabeca' });
  p({ nome: 'visor', tipo: 'caixa_arredondada', tamanho: [0.19, 0.075, 0.08], raio: 0.03, pos: r3(add(C, [0, 0.1, 0.1])), material: 'visor', osso: 'cabeca' });
  p({ nome: 'queixo', tipo: 'caixa_arredondada', tamanho: [0.15, 0.07, 0.09], raio: 0.025, pos: r3(add(C, [0, 0.02, 0.09])), material: esc, osso: 'cabeca' });
  p({ nome: 'crista', tipo: 'caixa_arredondada', tamanho: [0.03, 0.05, 0.2], raio: 0.01, pos: r3(add(C, [0, 0.23, -0.02])), material: acc, osso: 'cabeca' });
  p({ nome: 'risco_visor', tipo: 'caixa', tamanho: [0.004, 0.06, 0.004], pos: r3(add(C, [0.04, 0.1, 0.142])), rot: [0, 0, 28], material: esc, osso: 'cabeca' });
  // ferida: atadura suja de sangue na coxa direita e rasgo no flanco
  const perna = [];
  const pp = (o) => { perna.push(o); return o; };
  const ent = (n, tipo, a, b, extra) => { const s = entre(n, tipo, a, b, extra); passos.pop(); return pp(s); };
  // braço esquerdo (espelhado para o direito)
  pp({ nome: 'ombreira_esq', tipo: 'esfera', raio: 0.09, pos: r3(add(J('braco_esq'), [0.02, 0.03, 0])), escala: [1.1, 0.8, 1], material: arm, osso: 'braco_esq' });
  ent('braco_esq', 'capsula', J('braco_esq'), J('antebraco_esq'), { raio: 0.055, material: tec, osso: 'braco_esq' });
  pp({ nome: 'cotovelo_esq', tipo: 'esfera', raio: 0.052, pos: J('antebraco_esq'), material: esc, osso: 'antebraco_esq' });
  ent('antebraco_esq', 'capsula', J('antebraco_esq'), J('mao_esq'), { raio: 0.047, material: tec, osso: 'antebraco_esq' });
  ent('bracadeira_esq', 'cilindro', lerp(J('antebraco_esq'), J('mao_esq'), 0.3), lerp(J('antebraco_esq'), J('mao_esq'), 0.85), { raio: 0.056, raio_topo: 0.05, material: arm, osso: 'antebraco_esq' });
  pp({ nome: 'mao_esq', tipo: 'caixa_arredondada', tamanho: [0.05, 0.13, 0.09], raio: 0.022, pos: r3(add(J('mao_esq'), [0, -0.06, 0.01])), material: esc, osso: 'mao_esq' });
  // perna esquerda
  ent('coxa_esq', 'capsula', J('coxa_esq'), J('canela_esq'), { raio: 0.075, material: tec, osso: 'coxa_esq' });
  ent('placa_coxa_esq', 'caixa_arredondada', add(lerp(J('coxa_esq'), J('canela_esq'), 0.15), [0.03, 0, 0.05]), add(lerp(J('coxa_esq'), J('canela_esq'), 0.75), [0.03, 0, 0.05]), { largura: 0.12, espessura: 0.05, r: 0.02, material: arm, osso: 'coxa_esq' });
  pp({ nome: 'joelheira_esq', tipo: 'esfera', raio: 0.062, pos: r3(add(J('canela_esq'), [0, 0, 0.03])), escala: [1, 1, 0.8], material: arm, osso: 'canela_esq' });
  ent('canela_esq', 'capsula', J('canela_esq'), J('pe_esq'), { raio: 0.058, material: tec, osso: 'canela_esq' });
  ent('caneleira_esq', 'caixa_arredondada', add(lerp(J('canela_esq'), J('pe_esq'), 0.12), [0, 0, 0.04]), add(lerp(J('canela_esq'), J('pe_esq'), 0.8), [0, 0, 0.04]), { largura: 0.1, espessura: 0.05, r: 0.02, material: arm, osso: 'canela_esq' });
  pp({ nome: 'bota_esq', tipo: 'caixa_arredondada', tamanho: [0.11, 0.11, 0.27], raio: 0.04, pos: r3(add(J('pe_esq'), [0, -0.045, 0.06])), material: esc, osso: 'pe_esq' });
  pp({ nome: 'sola_esq', tipo: 'caixa_arredondada', tamanho: [0.115, 0.03, 0.28], raio: 0.01, pos: r3(add(J('pe_esq'), [0, -0.095, 0.06])), material: 'sola', osso: 'pe_esq' });
  const lados = espelharPassos(perna);
  // detalhes só de um lado (depois do espelho): ferimento à direita, faixa laranja à esquerda
  const extras = [
    { nome: 'atadura', tipo: 'cilindro', raio: 0.082, altura: 0.13, pos: r3(lerp(add(J('coxa_esq'), [-0.23, 0, 0]), add(J('canela_esq'), [-0.23, 0, 0]), 0.45)), material: 'atadura', osso: 'coxa_dir' },
    { nome: 'mancha_sangue', tipo: 'esfera', raio: 0.05, pos: r3(add(lerp(add(J('coxa_esq'), [-0.23, 0, 0]), add(J('canela_esq'), [-0.23, 0, 0]), 0.45), [-0.02, 0.01, 0.07])), escala: [1, 0.8, 0.35], material: 'sangue', osso: 'coxa_dir' },
    { nome: 'rasgo_flanco', tipo: 'caixa_arredondada', tamanho: [0.02, 0.12, 0.1], raio: 0.008, pos: r3(add(J('coluna'), [-0.135, 0.02, 0.02])), rot: [0, 0, 12], material: 'sangue', osso: 'coluna' },
    { nome: 'faixa_ombro', tipo: 'caixa_arredondada', tamanho: [0.05, 0.05, 0.13], raio: 0.01, pos: r3(add(J('braco_esq'), [0.09, 0.02, 0])), material: acc, osso: 'braco_esq' },
  ];
  return {
    id: 'runner', tipo: 'personagem', versao: 1, origem: 'receita',
    descricao: 'Runner: sobrevivente de traje tático sci-fi, armadura cinza-azulada gasta com acento laranja, capacete de visor ciano rachado. Ferido: atadura com sangue na coxa direita e rasgo no flanco.',
    som: { corpo: 'humano', material: 'tecido' },
    altura: H,
    rig: { template: 'humanoide', modo: 'rigido', posicoes: Object.fromEntries(HUM.filter((o) => o.nome.match(/^(braco|antebraco|mao|coxa|canela|pe)_/)).map((o) => [o.nome, r3(mul(o.pos, H))])) },
    materiais: {
      traje: { textura: 'Fabric048', repeticao_m: 0.25, cor: '#3a3f44', rugosidade: 1 },
      armadura: { textura: 'PaintedMetal017', repeticao_m: 0.5, cor: '#aeb4b8', metalico: 0.2, rugosidade: 1 },
      acento: { textura: 'PaintedMetal009', repeticao_m: 0.4, cor: '#c8652a', rugosidade: 1 },
      escuro: { textura: 'Plastic010', repeticao_m: 0.3, cor: '#24272b', rugosidade: 0.9 },
      sola: { textura: 'Rubber004', repeticao_m: 0.2, cor: '#151515' },
      visor: { cor: '#06121a', rugosidade: 0.05, verniz: 1, emissivo: '#5fd0ff', intensidade_emissiva: 2.2 },
      luz: { cor: '#0a1a20', emissivo: '#5fd0ff', intensidade_emissiva: 3 },
      atadura: { textura: 'Fabric048', repeticao_m: 0.15, cor: '#a39a8a', rugosidade: 1 },
      sangue: { cor: '#3d0b0a', rugosidade: 0.3, verniz: 0.6 },
    },
    passos: [...passos, ...lados, ...extras],
  };
}

// ================================================================== arma de feixe
function arma() {
  return {
    id: 'arma', tipo: 'prop', versao: 1, origem: 'receita',
    descricao: 'Arma de feixe sci-fi encontrada na arena: corpo industrial, bobinas no cano, célula de energia laranja. Comprimento 0,95 m, aponta para +Z; empunhadura na origem.',
    som: { corpo: 'objeto', material: 'metal' },
    materiais: {
      corpo: { textura: 'PaintedMetal009', repeticao_m: 0.3, cor: '#3d4146', metalico: 0.5, rugosidade: 0.9 },
      metal: { textura: 'Metal032', repeticao_m: 0.25, cor: '#8b8f95', metalico: 1, rugosidade: 0.6 },
      acento: { cor: '#c8652a', rugosidade: 0.5 },
      celula: { cor: '#2a0e00', emissivo: '#ff7a2a', intensidade_emissiva: 5 },
      bobina: { cor: '#b87333', metalico: 1, rugosidade: 0.35 },
      emissor: { cor: '#0a1820', emissivo: '#7fe0ff', intensidade_emissiva: 6 },
      borracha: { textura: 'Rubber004', repeticao_m: 0.1, cor: '#1b1b1b' },
    },
    passos: [
      { nome: 'corpo', tipo: 'caixa_arredondada', tamanho: [0.08, 0.13, 0.42], raio: 0.025, pos: [0, 0.06, 0.12], material: 'corpo' },
      { nome: 'trilho', tipo: 'caixa', tamanho: [0.03, 0.02, 0.3], pos: [0, 0.135, 0.12], material: 'metal' },
      { nome: 'mira', tipo: 'caixa_arredondada', tamanho: [0.045, 0.05, 0.11], raio: 0.012, pos: [0, 0.17, 0.08], material: 'corpo' },
      { nome: 'lente_mira', tipo: 'cilindro', raio: 0.017, altura: 0.012, pos: [0, 0.17, 0.137], rot: [90, 0, 0], material: 'emissor' },
      { nome: 'cano', tipo: 'cilindro', raio: 0.03, altura: 0.42, pos: [0, 0.07, 0.52], rot: [90, 0, 0], material: 'metal' },
      { nome: 'bobina', tipo: 'toro', raio: 0.042, espessura: 0.012, pos: [0, 0.07, 0.4], material: 'bobina' },
      { nome: 'bobinas', tipo: 'array', alvo: 'bobina', quantidade: 5, deslocamento: [0, 0, 0.055] },
      { nome: 'boca', tipo: 'cilindro', raio: 0.04, raio_topo: 0.034, altura: 0.06, pos: [0, 0.07, 0.75], rot: [90, 0, 0], material: 'corpo' },
      { nome: 'emissor', tipo: 'cilindro', raio: 0.022, altura: 0.01, pos: [0, 0.07, 0.781], rot: [90, 0, 0], material: 'emissor' },
      { nome: 'celula', tipo: 'cilindro', raio: 0.028, altura: 0.16, pos: [0.055, 0.05, 0.1], rot: [90, 0, 0], material: 'celula' },
      { nome: 'faixa', tipo: 'caixa', tamanho: [0.082, 0.02, 0.08], pos: [0, 0.03, 0.27], material: 'acento' },
      { nome: 'empunhadura', tipo: 'caixa_arredondada', tamanho: [0.04, 0.13, 0.055], raio: 0.015, pos: [0, -0.05, 0.0], rot: [-15, 0, 0], material: 'borracha' },
      { nome: 'guarda', tipo: 'caixa', tamanho: [0.02, 0.015, 0.09], pos: [0, -0.02, 0.05], material: 'metal' },
      { nome: 'punho_frente', tipo: 'caixa_arredondada', tamanho: [0.035, 0.1, 0.045], raio: 0.012, pos: [0, -0.04, 0.3], material: 'borracha' },
      { nome: 'coronha', tipo: 'caixa_arredondada', tamanho: [0.05, 0.11, 0.2], raio: 0.02, pos: [0, 0.03, -0.17], material: 'corpo' },
    ],
  };
}

salvar('rigs/quadrupede', quadrupede);
salvar('rigs/humanoide', humanoide);
salvar('personagens/tigre', tigreRef());
salvar('personagens/runner', runnerRef(humanoide));
salvar('props/arma', arma());
