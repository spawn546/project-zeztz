// Tigre biomecânico (referências: referencias/tigre_estudio.jpg e tigre_hangar.jpg).
// Placas creme lascadas e facetadas sobre musculatura vermelho-escura em fibras, costelas de metal,
// cabos pretos, vértebras dorsais com brilho laranja, juntas em disco com anel laranja, visor escuro
// com olhos ciano, presas, patas de quatro dedos com garras escuras e cauda segmentada com lâmina.
import { r3, add, sub, mul, lerp, norm, cross, orientar, alinharY, C2, Construtor } from './util.mjs';
import { superficieLoft } from '../../../../web/js/motor/modelagem.js';

export const H = 1.15;

/** Esqueleto quadrúpede (normalizado, cernelha = 1). */
export function ossosQuadrupede() {
  const L = [
    ['pelvis', null, [0, 0.95, -0.7]], ['lombar', 'pelvis', [0, 0.97, -0.3]], ['torax', 'lombar', [0, 0.97, 0.12]], ['peito', 'torax', [0, 0.92, 0.5]],
    ['pescoco1', 'peito', [0, 0.92, 0.66]], ['pescoco2', 'pescoco1', [0, 0.88, 0.78]], ['cabeca', 'pescoco2', [0, 0.84, 0.86]], ['mandibula', 'cabeca', [0, 0.75, 0.92]],
    ['escapula_esq', 'peito', [0.19, 1.0, 0.55]], ['umero_esq', 'escapula_esq', [0.22, 0.74, 0.56]], ['radio_esq', 'umero_esq', [0.23, 0.44, 0.47]], ['carpo_esq', 'radio_esq', [0.23, 0.13, 0.52]], ['pata_esq', 'carpo_esq', [0.23, 0.03, 0.64]],
    ['femur_esq', 'pelvis', [0.2, 0.9, -0.74]], ['tibia_esq', 'femur_esq', [0.21, 0.56, -0.55]], ['tarso_esq', 'tibia_esq', [0.21, 0.3, -0.88]], ['pata_tras_esq', 'tarso_esq', [0.21, 0.03, -0.78]],
    ['cauda1', 'pelvis', [0, 0.96, -0.92]], ['cauda2', 'cauda1', [0, 0.95, -1.15]], ['cauda3', 'cauda2', [0, 0.9, -1.38]], ['cauda4', 'cauda3', [0, 0.88, -1.6]],
    ['cauda5', 'cauda4', [0, 0.92, -1.8]], ['cauda6', 'cauda5', [0, 1.02, -1.96]], ['cauda7', 'cauda6', [0, 1.16, -2.06]],
  ];
  const out = [];
  for (const [nome, pai, pos] of L) {
    out.push({ nome, pai, pos });
    if (nome.endsWith('_esq')) out.push({ nome: nome.replace('_esq', '_dir'), pai: pai.replace('_esq', '_dir'), pos: [-pos[0], pos[1], pos[2]] });
  }
  return out;
}

export function tigre() {
  const OS = ossosQuadrupede();
  const J = (n) => mul(OS.find((o) => o.nome === n).pos, H);
  const { passos, p, par } = Construtor();
  const CR = 'creme', CR2 = 'creme_gasto', ME = 'metal', MU = 'musculo', FI = 'fibra', CA = 'cabo', LA = 'laranja';
  /** placa orientada: centro, normal de fora, cima */
  const placa = (nome, contorno, centro, normal, cima, o = {}) => ({ nome, tipo: 'placa', contorno, espessura: o.e ?? 0.035, chanfro: o.ch ?? 0.012, pos: r3(centro), rot: orientar(normal, cima), ...(o.curvar ? { curvar: o.curvar } : {}), ...(o.curvar2 ? { curvar2: o.curvar2 } : {}), material: o.m ?? CR, osso: o.osso });
  /** disco de junta: metal escuro + anel laranja + miolo */
  const disco = (nome, centro, normal, r, osso, lado = true) => {
    const f = lado ? par : p;
    f({ nome: `${nome}_base_esq`, tipo: 'cilindro', raio: r, altura: 0.05, segmentos: 28, pos: r3(centro), rot: alinharY(normal), material: ME, osso });
    f({ nome: `${nome}_anel_esq`, tipo: 'toro', raio: r * 0.72, espessura: r * 0.11, pos: r3(add(centro, mul(norm(normal), 0.027))), rot: orientar(normal), material: LA, osso });
    f({ nome: `${nome}_miolo_esq`, tipo: 'cilindro', raio: r * 0.45, altura: 0.03, segmentos: 20, pos: r3(add(centro, mul(norm(normal), 0.03))), rot: alinharY(normal), material: 'metal_escuro', osso });
    f({ nome: `${nome}_fenda_esq`, tipo: 'caixa', tamanho: [r * 0.7, r * 0.12, 0.01], pos: r3(add(centro, mul(norm(normal), 0.047))), rot: orientar(normal, [0.6, 1, 0]), material: ME, osso });
  };

  // ======================= TRONCO: massa muscular
  const P = J('pelvis'), T = J('torax'), PE = J('peito');

  // ======================= ARMADURA: cascas recortadas da superfície (encaixe exato)
  // superfície de referência do corpo (t = índice da seção / 8): 0 garupa, .25 quadril, .5 cintura, .75 tórax, 1 peito
  const CORPO = { ref: [0, 1, 0], secoes: [
    { c: [0, 1.0, -1.04], r: [0.13, 0.13] }, { c: [0, 0.99, -0.9], r: [0.2, 0.2] }, { c: [0, 0.98, -0.7], r: [0.22, 0.22], q: 0.15 }, { c: [0, 0.97, -0.45], r: [0.19, 0.19], q: 0.15 },
    { c: [0, 0.96, -0.2], r: [0.19, 0.21] }, { c: [0, 0.95, 0.1], r: [0.23, 0.26], q: 0.1 }, { c: [0, 0.94, 0.4], r: [0.25, 0.28], q: 0.12 }, { c: [0, 0.95, 0.62], r: [0.21, 0.24] }, { c: [0, 0.98, 0.78], r: [0.15, 0.17] }] };
  const fatia = (a, b) => ({ ref: CORPO.ref, secoes: CORPO.secoes.slice(a, b + 1) });
  p({ nome: 'tronco_tras', tipo: 'loft', ...fatia(0, 3), segmentos: 32, osso: 'pelvis', material: MU });
  p({ nome: 'tronco_meio', tipo: 'loft', ...fatia(3, 5), segmentos: 32, tampas: false, osso: 'lombar', material: MU });
  p({ nome: 'tronco_frente', tipo: 'loft', ...fatia(5, 8), segmentos: 32, osso: 'torax', material: MU });
  const casca = (nome, sup, t, ang, osso, o = {}) => ({ nome, tipo: 'casca', ...sup, t, ang, espessura: o.e ?? 0.032, afastamento: o.af ?? 0.012, chanfro: o.ch ?? 0.014, facetas: o.f ?? [5, 5], cortes: o.cortes ?? [0.12, 0.12, 0.12, 0.12], quina: o.quina ?? 22, material: o.m ?? CR, osso });
  // ombro: sela superior grande, placa do peito e placa baixa
  par(casca('ombro_sela_esq', CORPO, [0.68, 0.9], [95, 160], 'peito', { f: [5, 4], cortes: [0.25, 0.05, 0.2, 0.3] }));
  par(casca('peito_frente_esq', CORPO, [0.86, 1.0], [190, 262], 'peito', { f: [3, 5], cortes: [0.1, 0.3, 0.1, 0.2] }));
  par(casca('peito_lado_esq', CORPO, [0.74, 0.86], [188, 240], 'peito', { f: [3, 4], m: CR2, cortes: [0.3, 0.1, 0.1, 0.25] }));
  par(casca('ventre_lado_esq', CORPO, [0.56, 0.74], [205, 245], 'torax', { f: [4, 3], cortes: [0.3, 0.3, 0.05, 0.05] }));
  p(casca('ventre', CORPO, [0.45, 0.82], [248, 292], 'torax', { f: [6, 3], m: ME, e: 0.025 }));
  for (const [i, t0] of [0.36, 0.45, 0.54, 0.63].entries()) par(casca('flanco_alto_esq', CORPO, [t0, t0 + 0.075], [116, 150], t0 < 0.5 ? 'lombar' : 'torax', { f: [2, 3], m: i % 2 ? CR2 : CR, cortes: [0.1, 0.25, 0.25, 0.05], e: 0.026 }));
  // lombo: placa pequena entre as costelas e o quadril
  par(casca('lombo_esq', CORPO, [0.38, 0.5], [105, 150], 'lombar', { f: [3, 3], cortes: [0.2, 0.2, 0.3, 0.1] }));
  // quadril: grande placa da anca (sobre a coxa) e garupa
  par(casca('anca_sela_esq', CORPO, [0.1, 0.36], [100, 168], 'pelvis', { f: [6, 5], cortes: [0.3, 0.2, 0.25, 0.15] }));
  p(casca('garupa', CORPO, [0.0, 0.14], [55, 125], 'pelvis', { f: [3, 4], m: CR2, cortes: [0.3, 0.3, 0.1, 0.1] }));
  // listras laranja de decalque
  par(casca('anca_decal_esq', CORPO, [0.16, 0.2], [125, 140], 'pelvis', { af: 0.046, e: 0.004, ch: 0.001, f: [1, 2], cortes: [0, 0, 0, 0], m: LA }));
  par(casca('ombro_decal_esq', CORPO, [0.8, 0.84], [110, 125], 'peito', { af: 0.046, e: 0.004, ch: 0.001, f: [1, 2], cortes: [0, 0, 0, 0], m: LA }));
  p({ nome: 'fenda_peito', tipo: 'casca', ...CORPO, t: [0.9, 0.97], ang: [250, 262], espessura: 0.006, afastamento: 0.045, chanfro: 0.002, facetas: [1, 1], material: 'luz_ciano', osso: 'peito' });
  par(casca('ventre_luz_esq', CORPO, [0.62, 0.7], [222, 228], 'torax', { af: 0.046, e: 0.006, ch: 0.002, f: [1, 1], cortes: [0, 0, 0, 0], m: 'luz_ciano' }));
  par(casca('ventre_brasa_esq', CORPO, [0.58, 0.61], [222, 230], 'torax', { af: 0.046, e: 0.006, ch: 0.002, f: [1, 1], cortes: [0, 0, 0, 0], m: 'brasa' }));
  // fibras sobre os flancos, ombros e coxas
  const feixe = (nome, pontos, raio, osso, o = {}) => par({ nome: `${nome}_esq`, tipo: 'feixe', pontos: pontos.map(r3), raio, fibras: o.f ?? 26, raio_fibra: o.rf ?? raio * 0.2, torcao: o.tor ?? 0.12, pontas: 0.3, semente: o.s ?? 3, ref: o.ref ?? [1, 0, 0], material: o.m ?? FI, osso });
  feixe('flanco_a', [[0.18, 1.1, -0.1], [0.235, 0.95, 0.05], [0.2, 0.78, 0.18]], 0.06, 'torax', { s: 4 });
  feixe('flanco_b', [[0.16, 1.1, -0.35], [0.2, 0.96, -0.22], [0.18, 0.8, -0.08]], 0.055, 'lombar', { s: 5 });
  feixe('flanco_c', [[0.2, 1.08, 0.12], [0.255, 0.92, 0.28], [0.22, 0.76, 0.38]], 0.06, 'torax', { s: 6 });
  feixe('ombro_m', [[0.17, 1.12, 0.48], [0.27, 0.95, 0.6], [0.27, 0.72, 0.62]], 0.09, 'escapula_esq', { s: 7, f: 34 });
  feixe('peito_m', [[0.08, 0.98, 0.8], [0.2, 0.82, 0.76], [0.26, 0.66, 0.66]], 0.07, 'peito', { s: 8 });
  feixe('coxa_m', [[0.2, 1.12, -0.7], [0.29, 0.95, -0.82], [0.28, 0.72, -0.72]], 0.1, 'femur_esq', { s: 9, f: 36 });
  feixe('coxa_n', [[0.18, 1.0, -1.0], [0.25, 0.86, -0.98], [0.26, 0.7, -0.84]], 0.08, 'femur_esq', { s: 10 });
  feixe('pescoco_m', [[0.12, 1.08, 0.64], [0.15, 1.03, 0.8], [0.13, 0.98, 0.98]], 0.07, 'pescoco1', { s: 11, ref: [1, 0, 0] });
  feixe('pescoco_n', [[0.1, 0.9, 0.66], [0.12, 0.86, 0.82], [0.1, 0.86, 0.98]], 0.06, 'pescoco2', { s: 12 });

  // costelas de metal escuro, por cima da carne
  for (let i = 0; i < 7; i++) {
    const z = -0.42 + i * 0.12, osso = z < -0.1 ? 'lombar' : 'torax';
    const topo = [0.1, 1.15, z], meio = [0.235 + (z > -0.1 ? 0.025 : 0), 0.97, z + 0.04], baixo = [0.17 + (z > 0 ? 0.03 : 0), 0.76 + Math.max(0, -z) * 0.2, z + 0.1];
    par({ nome: 'costela_esq', tipo: 'tubo', pontos: [topo, meio, baixo].map(r3), raio: 0.018, material: ME, osso });
  }
  // cabos pretos correndo pelo corpo
  par({ nome: 'cabo_flanco_esq', tipo: 'tubo', pontos: [[0.16, 1.2, 0.62], [0.27, 1.12, 0.3], [0.3, 1.0, -0.1], [0.26, 0.98, -0.5], [0.2, 1.02, -0.8]].map(r3), raio: 0.017, material: CA, osso: 'torax' });
  par({ nome: 'cabo_flanco2_esq', tipo: 'tubo', pontos: [[0.13, 0.9, 0.62], [0.24, 0.82, 0.3], [0.25, 0.8, -0.05], [0.22, 0.86, -0.4]].map(r3), raio: 0.014, material: CA, osso: 'torax' });
  par({ nome: 'cabo_pescoco_esq', tipo: 'tubo', pontos: [[0.12, 1.14, 0.55], [0.17, 1.08, 0.76], [0.16, 1.02, 0.94], [0.12, 1.0, 1.04]].map(r3), raio: 0.016, material: CA, osso: 'pescoco1' });
  par({ nome: 'pistao_ombro_esq', tipo: 'tubo', pontos: [[0.2, 1.14, 0.42], [0.29, 1.0, 0.5], [0.3, 0.82, 0.55]].map(r3), raio: 0.02, material: 'cromado', osso: 'escapula_esq' });

  // ======================= DORSO: vértebras creme com brilho laranja
  const vert = 15;
  for (let i = 0; i < vert; i++) {
    const t = i / (vert - 1), z = 0.78 - t * 1.75;
    const y = 1.13 + Math.sin(Math.min(1, t * 1.4) * Math.PI) * 0.07 - Math.max(0, t - 0.7) * 0.25;
    const alto = 0.17 - Math.abs(t - 0.32) * 0.15, largo = 0.13 - t * 0.04;
    const osso = z > 0.5 ? 'peito' : z > -0.1 ? 'torax' : z > -0.55 ? 'lombar' : 'pelvis';
    // perfil (no plano z-y) extrudado em X: espinho inclinado para trás
    p({ nome: 'vertebra', tipo: 'placa', contorno: [[-0.06, 0], [0.06, 0], [0.035 - 0.03, alto], [-0.075, alto * 0.9]].map(r3), espessura: largo, chanfro: 0.014, pos: r3([0, y, z]), rot: [0, -90, 0], material: i % 3 === 1 ? CR2 : CR, osso });
    p({ nome: 'vertebra_luz', tipo: 'caixa', tamanho: [largo * 0.7, 0.03, 0.05], pos: r3([0, y - 0.005, z - 0.07]), material: 'brasa', osso });
    if (i % 2 === 0) p({ nome: 'vertebra_marca', tipo: 'caixa', tamanho: [largo + 0.004, 0.018, 0.035], pos: r3([0, y + alto * 0.55, z - 0.01]), rot: [-25, 0, 0], material: LA, osso });
  }
  // placas laterais do dorso (logo abaixo das vértebras)

  // ======================= OMBRO: grande placa hexagonal + inserto
  const omb = [0.31, 0.93, 0.56];
  par(placa('ombreira_esq', C2.hex(0.17, 1.15), omb, [1, 0.15, 0.05], [0, 1, 0.15], { e: 0.05, ch: 0.018, curvar: { raio: 0.35, eixo: 'y' }, osso: 'escapula_esq' }));
  par(placa('ombreira_inserto_esq', C2.hex(0.075, 1), add(omb, [0.035, 0.0, 0.0]), [1, 0.15, 0.05], [0, 1, 0.15], { e: 0.02, ch: 0.006, m: ME, osso: 'escapula_esq' }));
  par({ nome: 'ombreira_risco_esq', tipo: 'caixa', tamanho: [0.008, 0.016, 0.07], pos: r3(add(omb, [0.05, 0.0, 0])), rot: orientar([1, 0.15, 0.05]), material: LA, osso: 'escapula_esq' });
  par(placa('ombreira_baixo_esq', C2.trap(0.2, 0.14, 0.12), [0.275, 0.77, 0.63], [1, -0.2, 0.25], [0, 1, 0], { e: 0.035, curvar: { raio: 0.3 }, osso: 'umero_esq' }));
  par({ nome: 'ombreira_marca_esq', tipo: 'caixa', tamanho: [0.05, 0.02, 0.006], pos: [0.292, 0.77, 0.67], rot: orientar([1, -0.2, 0.25]), material: LA, osso: 'umero_esq' });

  // ======================= PEITO: placa frontal com fendas acesas
  for (const [x, m] of [[-0.06, 'luz_ciano'], [0.0, 'luz_ciano'], [0.07, 'brasa']]) p({ nome: 'fenda_peito', tipo: 'caixa', tamanho: [0.018, 0.07, 0.01], pos: r3([x, 0.72, 0.79]), rot: [35, 0, 12], material: m, osso: 'peito' });

  // ======================= QUADRIL: placa oval com engrenagem
  const anca = [0.27, 0.97, -0.8];
  par(placa('anca_esq', C2.elipse(0.17, 0.25, 32), anca, [1, 0.12, -0.08], [0, 0.9, 0.4], { e: 0.05, ch: 0.018, curvar: { raio: 0.4 }, osso: 'femur_esq' }));
  disco('engrenagem_anca', add(anca, [0.04, 0.06, 0.0]), [1, 0.1, -0.05], 0.075, 'femur_esq');
  par({ nome: 'anca_escrita_esq', tipo: 'caixa', tamanho: [0.006, 0.08, 0.012], pos: r3(add(anca, [0.036, -0.12, 0.03])), rot: [0, 0, 0], material: ME, osso: 'femur_esq' });
  par(placa('anca_baixo_esq', C2.trap(0.18, 0.12, 0.2), [0.27, 0.74, -0.74], [1, -0.1, 0.25], [0, 1, -0.3], { e: 0.04, curvar: { raio: 0.3 }, osso: 'femur_esq', m: CR2 }));

  // ======================= PERNA DIANTEIRA (esquerda + espelho)
  const U = J('umero_esq'), R = J('radio_esq'), CP = J('carpo_esq'), PT = J('pata_esq');
  const BRACO = { ref: [0, 0, 1], secoes: [{ c: add(U, [-0.02, 0.04, 0]), r: [0.12, 0.15] }, { c: lerp(U, R, 0.5), r: [0.115, 0.135] }, { c: R, r: [0.09, 0.1] }] };
  par({ nome: 'braco_carne_esq', tipo: 'loft', ...BRACO, osso: 'umero_esq', material: MU });
  par(casca('braco_casca_esq', BRACO, [0.05, 0.85], [95, 205], 'umero_esq', { f: [5, 5], cortes: [0.2, 0.3, 0.05, 0.25] }));
  par(casca('braco_decal_esq', BRACO, [0.2, 0.3], [150, 162], 'umero_esq', { af: 0.046, e: 0.004, ch: 0.001, f: [1, 1], cortes: [0, 0, 0, 0], m: LA }));
  par({ nome: 'braco_marca_esq', tipo: 'caixa', tamanho: [0.006, 0.05, 0.02], pos: r3(add(lerp(U, R, 0.35), [0.128, 0, 0.03])), material: LA, osso: 'umero_esq' });
  feixe('braco_f', [add(U, [0.02, 0.04, 0.04]), lerp(U, R, 0.5), add(R, [0, 0.02, 0.02])], 0.07, 'umero_esq', { s: 13 });
  const ANTE = { ref: [0, 0, 1], secoes: [{ c: R, r: [0.085, 0.095] }, { c: lerp(R, CP, 0.5), r: [0.075, 0.08] }, { c: CP, r: [0.06, 0.065] }] };
  par({ nome: 'antebraco_carne_esq', tipo: 'loft', ...ANTE, osso: 'radio_esq', material: MU });
  par(casca('canela_casca_esq', ANTE, [0.08, 0.9], [60, 200], 'radio_esq', { f: [5, 6], cortes: [0.15, 0.2, 0.15, 0.3] }));
  par(casca('canela_decal_esq', ANTE, [0.62, 0.7], [85, 110], 'radio_esq', { af: 0.046, e: 0.004, ch: 0.001, f: [1, 1], cortes: [0, 0, 0, 0], m: LA }));
  // placa grande da canela (frente e lado), creme facetada
  const dirAnte = norm(sub(CP, R));
  par({ nome: 'canela_marca_esq', tipo: 'caixa', tamanho: [0.05, 0.016, 0.006], pos: r3(add(lerp(R, CP, 0.7), [0.02, 0, 0.098])), rot: orientar([0.25, 0.08, 1]), material: LA, osso: 'radio_esq' });
  disco('cotovelo', add(R, [0.085, 0.01, -0.02]), [1, 0, -0.1], 0.06, 'radio_esq');
  disco('pulso', add(CP, [0.06, 0.01, 0]), [1, 0, 0], 0.042, 'carpo_esq');
  par({ nome: 'metacarpo_esq', tipo: 'loft', ref: [0, 0, 1], osso: 'carpo_esq', material: ME, secoes: [{ c: CP, r: [0.055, 0.05] }, { c: add(PT, [0, 0.05, -0.06]), r: [0.07, 0.04], q: 0.4 }] });
  par(placa('metacarpo_placa_esq', C2.trap(0.12, 0.15, 0.12), add(lerp(CP, PT, 0.45), [0, 0.01, 0.045]), [0, 0.5, 1], [0, 1, -0.4], { e: 0.03, curvar: { raio: 0.1 }, osso: 'carpo_esq' }));
  // dedos: placa creme, almofada escura, garra curva escura
  const dedos = (base, osso, esc = 1) => {
    for (let d = 0; d < 4; d++) {
      const x = (d - 1.5) * 0.052 * esc, frente = d === 0 || d === 3 ? 0.03 : 0.055;
      const b0 = add(base, [x, 0.02, frente * esc]);
      par({ nome: `dedo_${osso}_esq`, tipo: 'caixa_arredondada', tamanho: r3([0.05 * esc, 0.05 * esc, 0.08 * esc]), raio: 0.016, pos: r3(add(b0, [0, 0.008, 0])), rot: [-12, 0, 0], material: CR, osso });
      par({ nome: `almofada_${osso}_esq`, tipo: 'esfera', raio: 0.026 * esc, pos: r3(add(b0, [0, -0.012, -0.005])), material: ME, osso });
      const g0 = add(b0, [0, 0.015 * esc, 0.04 * esc]);
      par({ nome: `garra_${osso}_esq`, tipo: 'loft', ref: [1, 0, 0], segmentos: 10, aneis: 12, osso, material: 'garra', secoes: [
        { c: r3(g0), r: [0.013 * esc, 0.017 * esc] }, { c: r3(add(g0, [0, 0.005, 0.05 * esc])), r: [0.009 * esc, 0.012 * esc] }, { c: r3(add(g0, [0, -0.035 * esc, 0.085 * esc])), r: [0.001, 0.001] }] });
    }
    par({ nome: `palma_${osso}_esq`, tipo: 'caixa_arredondada', tamanho: r3([0.19 * esc, 0.055, 0.13 * esc]), raio: 0.025, pos: r3(add(base, [0, 0.018, -0.02])), material: ME, osso });
  };
  dedos(PT, 'pata_esq', 1.08);

  // ======================= PERNA TRASEIRA
  const F = J('femur_esq'), TB = J('tibia_esq'), TS = J('tarso_esq'), PP = J('pata_tras_esq');
  const COXA = { ref: [0, 0, 1], secoes: [{ c: add(F, [-0.02, 0.03, -0.03]), r: [0.14, 0.19] }, { c: lerp(F, TB, 0.5), r: [0.14, 0.17] }, { c: TB, r: [0.09, 0.1] }] };
  par({ nome: 'coxa_carne_esq', tipo: 'loft', ...COXA, osso: 'femur_esq', material: MU });
  par(casca('coxa_casca_esq', COXA, [0.12, 0.95], [70, 285], 'femur_esq', { f: [5, 5], cortes: [0.1, 0.3, 0.1, 0.3], m: CR2 }));
  const PERNA = { ref: [0, 0, 1], secoes: [{ c: TB, r: [0.09, 0.1] }, { c: lerp(TB, TS, 0.5), r: [0.075, 0.09] }, { c: TS, r: [0.06, 0.07] }] };
  par({ nome: 'perna_carne_esq', tipo: 'loft', ...PERNA, osso: 'tibia_esq', material: MU });
  par(casca('perna_casca_esq', PERNA, [0.1, 0.9], [120, 280], 'tibia_esq', { f: [5, 6], cortes: [0.2, 0.1, 0.3, 0.1] }));
  feixe('perna_f', [add(TB, [0.01, 0, 0]), lerp(TB, TS, 0.5), TS], 0.06, 'tibia_esq', { s: 14 });
  disco('joelho', add(TB, [0.075, 0.0, 0.0]), [1, 0, 0.1], 0.055, 'tibia_esq');
  disco('jarrete', add(TS, [0.05, 0, -0.02]), [1, 0, -0.1], 0.045, 'tarso_esq');
  const META = { ref: [0, 0, 1], secoes: [{ c: TS, r: [0.055, 0.06] }, { c: add(PP, [0, 0.05, -0.05]), r: [0.07, 0.045], q: 0.4 }] };
  par({ nome: 'metatarso_esq', tipo: 'loft', ...META, osso: 'tarso_esq', material: ME });
  par(casca('metatarso_casca_esq', META, [0.08, 0.85], [60, 200], 'tarso_esq', { f: [4, 4], e: 0.026, cortes: [0.2, 0.1, 0.2, 0.25] }));
  par(casca('metatarso_decal_esq', META, [0.3, 0.36], [80, 110], 'tarso_esq', { af: 0.04, e: 0.004, ch: 0.001, f: [1, 1], cortes: [0, 0, 0, 0], m: LA }));
  par(placa('metatarso_placa_esq', C2.chanf(0.1, 0.26, 0.03), add(lerp(TS, PP, 0.45), [0, 0.0, -0.045]), [0, -0.3, -1], norm(sub(TS, PP)), { e: 0.035, curvar: { raio: 0.1 }, osso: 'tarso_esq' }));
  par({ nome: 'pistao_tarso_esq', tipo: 'tubo', pontos: [add(TB, [0.0, -0.02, -0.07]), add(lerp(TB, TS, 0.6), [0, 0, -0.08]), add(TS, [0, 0.02, -0.07])].map(r3), raio: 0.016, material: 'cromado', osso: 'tibia_esq' });
  dedos(PP, 'pata_tras_esq', 1.0);

  // ======================= PESCOÇO
  p({ nome: 'pescoco', tipo: 'loft', ref: [0, 1, 0], osso: 'pescoco1', material: MU, secoes: [{ c: [0, 0.99, 0.62], r: [0.17, 0.2] }, { c: [0, 0.98, 0.8], r: [0.15, 0.17] }, { c: [0, 0.98, 0.98], r: [0.13, 0.15] }] });
  for (const [z, w, osso] of [[0.74, 0.26, 'pescoco1'], [0.86, 0.24, 'pescoco1'], [0.97, 0.22, 'pescoco2']]) {
    p(placa('colar', C2.chanf(w, 0.13, 0.03), [0, 1.15 - (z - 0.74) * 0.3, z], [0, 1, 0.35], [0, -0.35, 1], { e: 0.03, curvar: { raio: 0.16, eixo: 'y' }, osso }));
  }
  par(placa('pescoco_lado_esq', C2.chanf(0.16, 0.12, 0.035), [0.14, 0.98, 0.84], [1, 0.2, 0.15], [0, 1, 0], { e: 0.03, curvar: { raio: 0.2 }, osso: 'pescoco2', m: CR2 }));

  // ======================= CABEÇA v3 (feedback: "parece um castor"): crânio-elmo baixo e largo, focinho
  // em cunha, sobrancelha pesada caindo para a frente, olhos em fenda inclinada, rosnado aberto com
  // fileiras de dentes, sabres laterais (nada de dentes frontais), garganta com brasa, orelhas coladas para trás.
  const C = J('cabeca');
  const h = (v) => r3(add(C, v));
  const CAB = { ref: [0, 1, 0], secoes: [
    { c: h([0, 0.02, -0.08]), r: [0.14, 0.12] }, { c: h([0, 0.05, 0.07]), r: [0.215, 0.15], q: 0.4 }, { c: h([0, 0.05, 0.2]), r: [0.18, 0.115], q: 0.55 },
    { c: h([0, -0.025, 0.34]), r: [0.12, 0.072], q: 0.62 }, { c: h([0, -0.03, 0.45]), r: [0.08, 0.058], q: 0.6 }, { c: h([0, -0.05, 0.55]), r: [0.045, 0.038], q: 0.4 }] };
  const SC = superficieLoft(CAB);
  const sp = (t, th, off = 0) => SC.ponto(SC.quadro(t), (th * Math.PI) / 180, off).toArray();
  const sn = (t, th) => norm(sub(sp(t, th, 0.01), sp(t, th, 0)));
  p({ nome: 'cranio', tipo: 'loft', ...CAB, segmentos: 28, osso: 'cabeca', material: ME });
  // t: 0 nuca, .2 bochechas largas, .4 sobrancelha, .6 início do focinho, .8 focinho, 1 nariz
  p(casca('cab_topo', CAB, [0.0, 0.42], [52, 128], 'cabeca', { f: [4, 4], cortes: [0.05, 0.05, 0.25, 0.25], e: 0.03 }));
  p(casca('cab_risco', CAB, [0.04, 0.4], [86, 94], 'cabeca', { af: 0.044, e: 0.006, ch: 0.002, f: [3, 1], cortes: [0, 0, 0, 0], m: ME }));
  par(casca('cab_decal_esq', CAB, [0.22, 0.3], [108, 120], 'cabeca', { af: 0.044, e: 0.004, ch: 0.001, f: [1, 1], cortes: [0, 0, 0, 0], m: LA }));
  par(casca('cab_lado_esq', CAB, [0.0, 0.38], [132, 222], 'cabeca', { f: [4, 4], cortes: [0.1, 0.35, 0.3, 0.05] }));
  par(casca('cab_visor_esq', CAB, [0.33, 0.58], [112, 196], 'cabeca', { f: [3, 4], af: 0.02, e: 0.03, cortes: [0.25, 0.05, 0.05, 0.3], m: 'visor' }));
  p(casca('cab_focinho', CAB, [0.69, 0.98], [50, 130], 'cabeca', { f: [4, 4], cortes: [0.1, 0.1, 0.3, 0.3], e: 0.03 }));
  par(casca('cab_focinho_lado_esq', CAB, [0.58, 0.95], [136, 205], 'cabeca', { f: [3, 3], cortes: [0.3, 0.05, 0.05, 0.3], m: CR2 }));
  // rugas de rosnado no dorso do focinho (cristas metálicas)
  for (let i = 0; i < 3; i++) p(casca('cab_ruga', CAB, [0.7 + i * 0.07, 0.722 + i * 0.07], [64 + i * 4, 116 - i * 4], 'cabeca', { af: 0.044, e: 0.012, ch: 0.004, f: [1, 3], cortes: [0, 0, 0, 0], m: ME }));
  // máscara frontal: faixa de visor escura atravessando a cara entre testa e focinho (lida de frente)
  p(placa('mascara_visor', C2.chanf(0.29, 0.085, 0.03), h([0, 0.115, 0.35]), [0, 0.35, 1], [0, 1, 0], { e: 0.032, ch: 0.01, m: 'visor', curvar: { raio: 0.16, eixo: 'y' }, osso: 'cabeca' }));
  // olhos: fendas inclinadas (canto interno baixo), brilho ciano com núcleo claro
  {
    const n = norm([0.45, 0.35, 1]), c = h([0.072, 0.12, 0.374]);
    par(placa('olho_esq', C2.poli([[-0.045, -0.016], [0.04, 0.008], [0.044, 0.021], [-0.04, -0.004]]), c, n, [0, 1, 0], { e: 0.01, ch: 0.003, m: 'olho', osso: 'cabeca' }));
    par(placa('olho_nucleo_esq', C2.poli([[-0.028, -0.007], [0.024, 0.006], [0.026, 0.013], [-0.024, 0.0]]), add(c, mul(n, 0.009)), n, [0, 1, 0], { e: 0.004, ch: 0.001, m: 'olho_nucleo', osso: 'cabeca' }));
  }
  // sobrancelhas em V: placas pesadas descendo para o centro, borda laranja
  {
    const n = norm([0.3, 0.75, 1]), c = h([0.075, 0.168, 0.34]);
    par(placa('sobrancelha_esq', C2.poli([[-0.065, -0.022], [0.06, 0.014], [0.06, 0.04], [-0.065, 0.004]]), c, n, [0, 1, 0], { e: 0.034, ch: 0.01, osso: 'cabeca' }));
    par(placa('sobrancelha_borda_esq', C2.poli([[-0.065, -0.022], [0.06, 0.014], [0.06, 0.022], [-0.065, -0.014]]), add(c, mul(n, 0.03)), n, [0, 1, 0], { e: 0.008, ch: 0.002, m: LA, osso: 'cabeca' }));
  }
  par({ nome: 'disco_face_esq', tipo: 'cilindro', raio: 0.046, altura: 0.04, pos: r3(sp(0.18, 182, 0.02)), rot: alinharY(sn(0.18, 182)), material: ME, osso: 'cabeca' });
  par({ nome: 'disco_face_anel_esq', tipo: 'toro', raio: 0.032, espessura: 0.007, pos: r3(sp(0.18, 182, 0.042)), rot: orientar(sn(0.18, 182)), material: 'luz_ciano', osso: 'cabeca' });
  // orelhas coladas para trás
  par(placa('orelha_esq', C2.poli([[-0.055, -0.04], [0.055, -0.04], [0.0, 0.1]]), h([0.12, 0.17, -0.04]), [0.55, 0.75, -0.2], [0.1, 0.25, -1], { e: 0.028, ch: 0.008, m: ME, osso: 'cabeca' }));
  par(placa('orelha_borda_esq', C2.poli([[-0.065, -0.05], [-0.042, -0.05], [0.0, 0.08], [0.0, 0.115]]), h([0.118, 0.172, -0.05]), [0.55, 0.75, -0.2], [0.1, 0.25, -1], { e: 0.034, ch: 0.008, osso: 'cabeca' }));
  // nariz angular escuro com narinas em fenda
  p(placa('nariz', C2.trap(0.07, 0.05, 0.04), h([0, -0.048, 0.556]), [0, 0.3, 1], [0, 1, 0], { e: 0.03, ch: 0.01, m: 'metal_escuro', osso: 'cabeca' }));
  par({ nome: 'narina_esq', tipo: 'caixa', tamanho: [0.026, 0.008, 0.02], pos: h([0.015, -0.056, 0.572]), rot: [10, 0, -25], material: 'boca', osso: 'cabeca' });
  // gengiva e fileira de dentes superiores (laterais), sabres longos atrás do focinho
  par({ nome: 'gengiva_esq', tipo: 'tubo', pontos: [0.5, 0.62, 0.74, 0.86, 0.96].map((t) => r3(sp(t, 232, -0.012))), raio: 0.016, material: 'boca', osso: 'cabeca' });
  for (let i = 0; i < 6; i++) {
    const t = 0.56 + i * 0.075, b = sp(t, 236, -0.008), d = [0.15 - i * 0.02, -1, 0.1];
    par({ nome: 'dente_esq', tipo: 'cone', raio: 0.009 + (i % 2) * 0.002, altura: 0.035 + (i % 2) * 0.012, pos: r3(add(b, mul(norm(d), 0.016))), rot: alinharY(d), material: 'dente', osso: 'cabeca' });
  }
  {
    const b = sp(0.7, 226, -0.006);
    par({ nome: 'sabre_esq', tipo: 'loft', ref: [1, 0, 0], segmentos: 10, aneis: 14, osso: 'cabeca', material: 'dente', secoes: [
      { c: r3(add(b, [0, 0.01, 0])), r: [0.016, 0.02] }, { c: r3(add(b, [0.004, -0.07, -0.005])), r: [0.013, 0.016] }, { c: r3(add(b, [0.0, -0.14, -0.025])), r: [0.007, 0.009] }, { c: r3(add(b, [-0.006, -0.185, -0.05])), r: [0.001, 0.001] }] });
  }
  // céu da boca e garganta: vermelho escuro com brasa no fundo (o interior nunca fica vazado)
  p({ nome: 'palato', tipo: 'loft', ref: [0, 1, 0], segmentos: 16, osso: 'cabeca', material: 'boca', secoes: [{ c: h([0, -0.06, 0.12]), r: [0.1, 0.05] }, { c: h([0, -0.065, 0.32]), r: [0.08, 0.035] }, { c: h([0, -0.07, 0.48]), r: [0.055, 0.025] }] });
  p({ nome: 'garganta_brasa', tipo: 'esfera', raio: 0.05, pos: h([0, -0.11, 0.1]), material: 'brasa', osso: 'cabeca' });
  // pistões da mandíbula (dobradiça biomecânica)
  // mandíbula aberta em rosnado (~25°), placas creme, dentes inferiores e presas
  const M = J('mandibula');
  const mj = (v) => r3(add(M, v));
  par({ nome: 'pistao_mand_esq', tipo: 'tubo', pontos: [h([0.13, -0.02, 0.04]), mj([0.115, -0.05, 0.1])], raio: 0.012, material: 'cromado', osso: 'cabeca' });
  p({ nome: 'mandibula', tipo: 'loft', ref: [0, 1, 0], segmentos: 20, osso: 'mandibula', material: ME, secoes: [{ c: mj([0, 0.0, -0.03]), r: [0.13, 0.05] }, { c: mj([0, -0.07, 0.15]), r: [0.105, 0.045], q: 0.5 }, { c: mj([0, -0.15, 0.31]), r: [0.07, 0.038], q: 0.6 }] });
  p({ nome: 'boca_inf', tipo: 'loft', ref: [0, 1, 0], segmentos: 16, osso: 'mandibula', material: 'boca', secoes: [{ c: mj([0, 0.035, -0.02]), r: [0.1, 0.03] }, { c: mj([0, -0.03, 0.15]), r: [0.08, 0.025] }, { c: mj([0, -0.1, 0.29]), r: [0.05, 0.02] }] });
  p(placa('queixo', C2.trap(0.12, 0.15, 0.08), mj([0, -0.19, 0.29]), [0, -0.6, 0.8], [0, 0.8, 0.6], { e: 0.035, osso: 'mandibula' }));
  par(placa('mandibula_lado_esq', C2.chanf(0.24, 0.06, 0.02), mj([0.1, -0.08, 0.14]), [1, -0.15, 0.1], [0, 0.85, 0.5], { e: 0.03, osso: 'mandibula', m: CR2 }));
  for (let i = 0; i < 5; i++) {
    const z = 0.27 - i * 0.045, y = -0.12 + i * 0.03, x = 0.045 + i * 0.012;
    par({ nome: 'dente_inf_esq', tipo: 'cone', raio: 0.008 + (i % 2) * 0.002, altura: 0.03 + (i % 2) * 0.01, pos: mj([x, y + 0.03, z]), rot: alinharY([-0.1, 1, 0.35]), material: 'dente', osso: 'mandibula' });
  }
  par({ nome: 'presa_inf_esq', tipo: 'loft', ref: [1, 0, 0], segmentos: 10, aneis: 10, osso: 'mandibula', material: 'dente', secoes: [{ c: mj([0.05, -0.12, 0.29]), r: [0.013, 0.015] }, { c: mj([0.052, -0.06, 0.31]), r: [0.007, 0.008] }, { c: mj([0.048, -0.02, 0.32]), r: [0.001, 0.001] }] });
  p({ nome: 'lingua', tipo: 'loft', ref: [0, 1, 0], segmentos: 14, osso: 'mandibula', material: 'boca', secoes: [{ c: mj([0, 0.02, 0.0]), r: [0.06, 0.02] }, { c: mj([0, -0.05, 0.16]), r: [0.05, 0.016] }, { c: mj([0, -0.1, 0.26]), r: [0.035, 0.012] }] });

  // ======================= CAUDA: segmentos creme e pretos alternados + lâmina
  const cau = ['cauda1', 'cauda2', 'cauda3', 'cauda4', 'cauda5', 'cauda6', 'cauda7'].map(J);
  const nomesC = ['cauda1', 'cauda2', 'cauda3', 'cauda4', 'cauda5', 'cauda6'];
  for (let i = 0; i < cau.length - 1; i++) {
    const a = cau[i], b = cau[i + 1];
    for (let k = 0; k < 3; k++) {
      const t0 = k / 3, t1 = (k + 0.62) / 3, r0 = 0.075 - (i * 3 + k) * 0.0028;
      const pa = lerp(a, b, t0), pb = lerp(a, b, t1);
      p({ nome: 'cauda_seg', tipo: 'loft', ref: [0, 1, 0], segmentos: 16, aneis: 8, osso: nomesC[i], material: CR, secoes: [{ c: r3(pa), r: r0 * 0.9, q: 0.45 }, { c: r3(lerp(pa, pb, 0.5)), r: r0, q: 0.45 }, { c: r3(pb), r: r0 * 0.88, q: 0.45 }] });
      p({ nome: 'cauda_junta', tipo: 'loft', ref: [0, 1, 0], segmentos: 14, aneis: 4, osso: nomesC[i], material: 'metal_escuro', secoes: [{ c: r3(lerp(a, b, t1 - 0.02)), r: r0 * 0.7 }, { c: r3(lerp(a, b, (k + 1) / 3 + 0.02)), r: r0 * 0.7 }] });
    }
  }
  const ponta = cau[6], dirP = norm(sub(cau[6], cau[5]));
  p({ nome: 'lamina', tipo: 'placa', contorno: [[-0.045, 0], [0.045, 0], [0.025, 0.12], [0, 0.2], [-0.025, 0.12]], espessura: 0.025, chanfro: 0.008, pos: r3(ponta), rot: alinharY(dirP, [1, 0, 0]), material: 'garra', osso: 'cauda6' });
  p({ nome: 'lamina_base', tipo: 'cilindro', raio: 0.035, altura: 0.05, pos: r3(ponta), rot: alinharY(dirP), material: CR, osso: 'cauda6' });

  return {
    id: 'tigre', tipo: 'personagem', versao: 2, origem: 'receita',
    descricao: 'Tigre biomecânico (referências tigre_estudio/tigre_hangar): placas creme lascadas e facetadas, musculatura vermelho-escura em fibras, costelas de metal, cabos pretos, vértebras dorsais com brilho laranja, juntas em disco com anel laranja, visor escuro com olhos ciano, presas, patas de quatro dedos com garras escuras e cauda segmentada com lâmina.',
    som: { corpo: 'criatura', material: 'metal' },
    altura: H,
    rig: { template: 'quadrupede', modo: 'rigido' },
    materiais: {
      creme: { textura: 'PaintedMetal012', repeticao_m: 0.55, cor: '#efe7d6', metalico: 0.6, rugosidade: 1 },
      creme_gasto: { textura: 'PaintedMetal010', repeticao_m: 0.55, cor: '#e6dcc8', metalico: 0.6, rugosidade: 1 },
      metal: { textura: 'Metal032', repeticao_m: 0.35, cor: '#8f8a86', metalico: 0.85, rugosidade: 0.8 },
      metal_escuro: { textura: 'Metal032', repeticao_m: 0.35, cor: '#2c2f34', metalico: 0.9, rugosidade: 0.9 },
      musculo: { cor: '#2e100f', rugosidade: 0.6, verniz: 0.25 },
      fibra: { cor: '#4a1917', rugosidade: 0.5, verniz: 0.4 },
      cabo: { textura: 'Rubber004', repeticao_m: 0.15, cor: '#141416' },
      cromado: { cor: '#c9ccd0', metalico: 1, rugosidade: 0.18 },
      laranja: { cor: '#e2621e', rugosidade: 0.55 },
      garra: { textura: 'Metal032', repeticao_m: 0.15, cor: '#2a2c30', metalico: 0.9, rugosidade: 0.5 },
      dente: { cor: '#ebe4d4', rugosidade: 0.35 },
      boca: { cor: '#3a0e0c', rugosidade: 0.35, verniz: 0.8 },
      visor: { cor: '#0a0d11', rugosidade: 0.08, metalico: 0.5, verniz: 1 },
      olho: { cor: '#03161c', emissivo: '#12c8ff', intensidade_emissiva: 7 },
      olho_nucleo: { cor: '#e8fdff', emissivo: '#cff7ff', intensidade_emissiva: 10 },
      luz_ciano: { cor: '#05222a', emissivo: '#3fe6ff', intensidade_emissiva: 8 },
      brasa: { cor: '#2a0c00', emissivo: '#ff6a1a', intensidade_emissiva: 7 },
    },
    passos,
  };
}
