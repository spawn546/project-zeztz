// Runner Unit 03 (referências: referencias/runner_frente.jpg, runner_lado.jpg, runner_costas.jpg).
// Jaqueta azul-marinho com ombreiras laranja acolchoadas e segmentadas, painéis creme e faixas teal, gola alta,
// zíper, arnês com fivelas e bolsas, capacete marinho/teal/creme com óculos-visor, disco de orelha, antena e luzes
// ciano, antebraços robóticos creme/preto com luvas laranja e dedos mecânicos, calça marinho com painéis creme,
// joelheiras e caneleiras com chevrons laranja, botas robustas, mochila com "03". Ferimento discreto na coxa direita.
import { r3, add, sub, mul, lerp, norm, orientar, alinharY, C2, Construtor } from './util.mjs';

export const H = 1.8;

export function runner(humanoide) {
  // braços e pernas na largura da roupa (o encaixe automático usa o X médio das peças)
  const LARG = { braco: 0.25, antebraco: 0.265, mao: 0.27, coxa: 0.105, canela: 0.11, pe: 0.11 };
  const HUM = humanoide.ossos.map((o) => {
    const m = o.nome.match(/^(braco|antebraco|mao|coxa|canela|pe)_/);
    return m ? { ...o, pos: [(Math.sign(o.pos[0]) * LARG[m[1]]) / H, o.pos[1], o.pos[2]] } : o;
  });
  const J = (n) => mul(HUM.find((o) => o.nome === n).pos, H);
  const { passos, p, par } = Construtor();
  const NV = 'marinho', NA = 'marinho_armadura', LA = 'laranja', TE = 'teal', CR = 'creme', CO = 'couro', ME = 'metal', BO = 'borracha';
  // tecido da jaqueta: facetas finas e quina alta (sombreado liso); armaduras passam f e quina próprios
  const casca = (nome, sup, t, ang, osso, o = {}) => ({ nome, tipo: 'casca', ...sup, t, ang, espessura: o.e ?? 0.014, afastamento: o.af ?? 0.004, chanfro: o.ch ?? 0.005, facetas: o.f ?? [10, 14], cortes: o.cortes ?? [0.06, 0.06, 0.06, 0.06], quina: o.quina ?? 70, material: o.m ?? CR, osso });
  // traje contínuo: lofts com vínculo suave (pesos por meia-junta) para quadril, ombro, cotovelo e joelho dobrarem sem abrir fresta
  const SUAVE = (ossos, extra = {}) => ({ vinculo: 'suave', ossos, ...extra });
  const decal = (nome, sup, t, ang, osso, m, af = 0.02) => casca(nome, sup, t, ang, osso, { af, e: 0.003, ch: 0.001, f: [1, 1], cortes: [0, 0, 0, 0], m });
  const membro = (o) => ({ ...o, ang: [180 - o.ang[1], 180 - o.ang[0]] });
  const faixa = (nome, sup, t, osso, m = CO, af = 0.012, e = 0.012) => ({ nome, tipo: 'casca', ...sup, t, ang: [0, 360], espessura: e, afastamento: af, chanfro: 0.003, facetas: [1, 24], cortes: [0, 0, 0, 0], quina: 40, material: m, osso });

  // ======================= TRONCO (θ: 0 = +X/esquerda, 90 = frente, 180 = -X, 270 = costas)
  const TORSO = { ref: [0, 0, 1], secoes: [
    { c: [0, 0.84, 0.0], r: [0.155, 0.112] }, { c: [0, 0.96, -0.005], r: [0.165, 0.118], d: [0, -0.006] }, { c: [0, 1.1, 0.0], r: [0.148, 0.106], q: 0.05 },
    { c: [0, 1.24, 0.008], r: [0.182, 0.128], q: 0.12 }, { c: [0, 1.37, 0.004], r: [0.212, 0.136], q: 0.18 }, { c: [0, 1.46, -0.005], r: [0.178, 0.118], q: 0.12 }, { c: [0, 1.51, -0.01], r: [0.078, 0.066] }] };
  p({ nome: 'torso_corpo', tipo: 'loft', ref: [0, 0, 1], secoes: TORSO.secoes, segmentos: 40, aneis: 48, osso: 'coluna', material: NV, ...SUAVE(['quadril', 'coluna', 'peito'], { rigidez: 3 }) });
  // virilha: fecha a base do tronco entre as coxas
  p({ nome: 'virilha', tipo: 'loft', ref: [0, 0, 1], secoes: [{ c: [0, 0.9, 0.0], r: [0.12, 0.1] }, { c: [0, 0.8, 0.005], r: [0.085, 0.08] }, { c: [0, 0.75, 0.005], r: [0.03, 0.04] }], segmentos: 24, osso: 'quadril', material: NV });
  // jaqueta: painéis (t: 0 quadril, .33 cintura, .5 abdômen, .67 peito, .83 ombros, 1 base do pescoço)
  par(casca('jaq_laranja_esq', TORSO, [0.66, 0.9], [12, 84], 'peito', { m: LA, e: 0.02, cortes: [0.15, 0.3, 0.05, 0.05] }));
  par(casca('jaq_creme_esq', TORSO, [0.56, 0.66], [30, 86], 'peito', { m: CR, cortes: [0.2, 0.1, 0, 0] }));
  par(decal('jaq_chevron_esq', TORSO, [0.585, 0.62], [70, 80], 'peito', LA, 0.022));
  par(casca('jaq_teal_esq', TORSO, [0.4, 0.88], [80, 87], 'peito', { m: TE, e: 0.012 }));
  par(casca('jaq_teal_baixo_esq', TORSO, [0.38, 0.5], [45, 60], 'coluna', { m: TE, e: 0.01, cortes: [0, 0, 0.4, 0] }));
  par(decal('jaq_listras_esq', TORSO, [0.4, 0.44], [62, 75], 'coluna', LA, 0.02));
  par(casca('jaq_costas_creme_esq', TORSO, [0.3, 0.86], [292, 330], 'peito', { m: CR, cortes: [0.3, 0, 0.05, 0.3] }));
  par(casca('jaq_costas_teal_esq', TORSO, [0.3, 0.7], [286, 291], 'peito', { m: TE, e: 0.012 }));
  p(casca('zíper', TORSO, [0.3, 0.97], [88.6, 91.4], 'peito', { m: ME, af: 0.012, e: 0.006, f: [12, 1], cortes: [0, 0, 0, 0] }));
  // gola alta laranja com interior teal
  const GOLA = { ref: [0, 0, 1], secoes: [{ c: [0, 1.47, -0.01], r: [0.11, 0.1] }, { c: [0, 1.53, -0.005], r: [0.105, 0.095] }, { c: [0, 1.6, 0.0], r: [0.1, 0.092] }] };
  p({ nome: 'gola_base', tipo: 'loft', ...GOLA, tampas: false, segmentos: 28, osso: 'peito', material: TE });
  par(casca('gola_esq', GOLA, [0.0, 1.0], [-90, 82], 'peito', { m: LA, e: 0.02, af: 0.004, cortes: [0, 0, 0.1, 0.4] }));
  p({ nome: 'pescoco_traje', tipo: 'cilindro', raio: 0.06, altura: 0.12, pos: r3(add(J('pescoco'), [0, 0.04, 0])), material: 'escuro', osso: 'pescoco' });

  // ======================= ARNÊS, CINTO, BOLSAS
  const correia = (nome, pts, osso, raio = 0.013) => p({ nome, tipo: 'tubo', pontos: pts.map(r3), raio, material: CO, osso, achatar: 0.35 });
  for (const s of [1, -1]) {
    correia('alca_frente', [[0.09 * s, 0.96, 0.125], [0.1 * s, 1.2, 0.15], [0.105 * s, 1.38, 0.15], [0.11 * s, 1.5, 0.06], [0.11 * s, 1.5, -0.08], [0.11 * s, 1.36, -0.15]], 'peito', 0.016);
    p({ nome: 'fivela_alca', tipo: 'caixa_arredondada', tamanho: [0.05, 0.06, 0.02], raio: 0.006, pos: r3([0.1 * s, 1.36, 0.16]), material: ME, osso: 'peito' });
    p({ nome: 'bolsa_peito', tipo: 'caixa_arredondada', tamanho: [0.065, 0.075, 0.035], raio: 0.01, pos: r3([0.11 * s, 1.31, 0.172]), material: 'escuro', osso: 'peito' });
  }
  p({ nome: 'tira_peito', tipo: 'tubo', pontos: [[-0.1, 1.38, 0.155], [0, 1.385, 0.163], [0.1, 1.38, 0.155]], raio: 0.011, material: CO, osso: 'peito' });
  p({ nome: 'fivela_peito', tipo: 'caixa_arredondada', tamanho: [0.06, 0.035, 0.018], raio: 0.005, pos: [0, 1.385, 0.17], material: ME, osso: 'peito' });
  p(faixa('cinto', TORSO, [0.12, 0.2], 'quadril', CO, 0.006, 0.016));
  p({ nome: 'fivela_cinto', tipo: 'caixa_arredondada', tamanho: [0.07, 0.045, 0.02], raio: 0.006, pos: [0, 0.915, 0.13], material: ME, osso: 'quadril' });
  for (const s of [1, -1]) {
    p({ nome: 'bolsa_cinto', tipo: 'caixa_arredondada', tamanho: [0.07, 0.1, 0.06], raio: 0.012, pos: r3([0.17 * s, 0.9, 0.06]), rot: [0, 25 * s, 0], material: 'escuro', osso: 'quadril' });
    p({ nome: 'bolsa_cinto_tampa', tipo: 'caixa_arredondada', tamanho: [0.074, 0.035, 0.064], raio: 0.01, pos: r3([0.17 * s, 0.94, 0.062]), rot: [0, 25 * s, 0], material: CO, osso: 'quadril' });
    p({ nome: 'bolsa_costas', tipo: 'caixa_arredondada', tamanho: [0.08, 0.1, 0.05], raio: 0.012, pos: r3([0.13 * s, 0.9, -0.12]), material: 'escuro', osso: 'quadril' });
    // tiras que descem do cinto para as coxas
    correia('tira_coxa', [[0.08 * s, 0.9, 0.12], [0.1 * s, 0.8, 0.1], [0.13 * s, 0.66, 0.08]], 'quadril', 0.011);
  }
  // placa lombar segmentada (costas, sob a mochila)
  for (let i = 0; i < 3; i++) p({ nome: 'lombar_placa', tipo: 'placa', contorno: C2.chanf(0.11 - i * 0.012, 0.05, 0.012), espessura: 0.02, chanfro: 0.006, pos: r3([0, 1.13 - i * 0.065, -0.127]), rot: [0, 180, 0], material: NA, osso: 'coluna' });

  // ======================= MOCHILA "03"
  const MO = [0, 1.31, -0.19];
  p({ nome: 'mochila', tipo: 'placa', contorno: C2.chanf(0.3, 0.32, 0.05), espessura: 0.08, chanfro: 0.014, pos: MO, rot: [0, 180, 0], material: NA, osso: 'peito' });
  p({ nome: 'mochila_tampa', tipo: 'placa', contorno: C2.chanf(0.22, 0.2, 0.03), espessura: 0.012, chanfro: 0.004, pos: r3(add(MO, [0, 0.02, -0.045])), rot: [0, 180, 0], material: 'escuro', osso: 'peito' });
  // "03": dois dígitos em segmentos creme
  const seg = (x, y, w, h) => p({ nome: 'mochila_num', tipo: 'caixa', tamanho: [w, h, 0.004], pos: r3(add(MO, [x, y, -0.053])), material: CR, osso: 'peito' });
  // 0
  seg(0.045, 0.02, 0.004, 0.034); seg(0.025, 0.02, 0.004, 0.034); seg(0.035, 0.037, 0.024, 0.004); seg(0.035, 0.003, 0.024, 0.004);
  // 3
  seg(0.005, 0.02, 0.004, 0.034); seg(0.015, 0.037, 0.024, 0.004); seg(0.015, 0.02, 0.02, 0.004); seg(0.015, 0.003, 0.024, 0.004);
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) p({ nome: 'mochila_luz', tipo: 'caixa', tamanho: [0.025, 0.007, 0.004], pos: r3(add(MO, [0.085 * s, 0.035 - i * 0.016, -0.053])), material: 'luz', osso: 'peito' });
    p({ nome: 'mochila_alca', tipo: 'tubo', pontos: [add(MO, [0.12 * s, 0.1, -0.03]), add(MO, [0.16 * s, 0.06, -0.06]), add(MO, [0.16 * s, -0.06, -0.06]), add(MO, [0.12 * s, -0.1, -0.03])].map(r3), raio: 0.009, material: 'escuro', osso: 'peito' });
  }
  p({ nome: 'mochila_listra', tipo: 'caixa', tamanho: [0.06, 0.008, 0.004], pos: r3(add(MO, [-0.03, 0.12, -0.053])), material: LA, osso: 'peito' });
  p({ nome: 'mochila_alca_topo', tipo: 'tubo', pontos: [add(MO, [-0.07, 0.15, -0.0]), add(MO, [-0.05, 0.2, -0.02]), add(MO, [0.05, 0.2, -0.02]), add(MO, [0.07, 0.15, 0])].map(r3), raio: 0.009, material: ME, osso: 'peito' });
  p({ nome: 'cilindro_mochila', tipo: 'cilindro', raio: 0.035, altura: 0.16, pos: r3(add(MO, [0, -0.2, -0.02])), rot: [0, 0, 90], material: 'escuro', osso: 'peito' });
  for (const s of [1, -1]) p({ nome: 'cilindro_anel', tipo: 'cilindro', raio: 0.038, altura: 0.02, pos: r3(add(MO, [0.06 * s, -0.2, -0.02])), rot: [0, 0, 90], material: LA, osso: 'peito' });
  p({ nome: 'cabo_mochila', tipo: 'tubo', pontos: [add(MO, [0.1, 0.12, 0.0]), [0.16, 1.5, -0.12], [0.12, 1.62, -0.09], [0.09, 1.66, -0.06]].map(r3), raio: 0.008, material: BO, osso: 'peito' });

  // ======================= CAPACETE (θ: 0 = +X, 90 = frente)
  const C = add(J('cabeca'), [0, 0.0, 0.0]);
  const h = (v) => r3(add(C, v));
  const CAP = { ref: [0, 0, 1], secoes: [
    { c: h([0, -0.02, -0.005]), r: [0.095, 0.1] }, { c: h([0, 0.04, 0.0]), r: [0.122, 0.13], q: 0.15 }, { c: h([0, 0.12, -0.005]), r: [0.13, 0.138], q: 0.2 },
    { c: h([0, 0.2, -0.01]), r: [0.115, 0.122], q: 0.15 }, { c: h([0, 0.245, -0.015]), r: [0.06, 0.065] }] };
  p({ nome: 'capacete', tipo: 'loft', ...CAP, segmentos: 32, osso: 'cabeca', material: NA });
  p(casca('cap_creme_topo', CAP, [0.55, 1.0], [80, 100], 'cabeca', { m: CR, e: 0.01, af: 0.002, cortes: [0, 0, 0.3, 0.3] }));
  par(casca('cap_teal_esq', CAP, [0.45, 0.95], [55, 75], 'cabeca', { m: TE, e: 0.01, af: 0.002, cortes: [0.3, 0, 0, 0.3] }));
  par(casca('cap_laranja_tras_esq', CAP, [0.5, 1.0], [262, 280], 'cabeca', { m: LA, e: 0.01, af: 0.002, cortes: [0, 0, 0.3, 0.2] }));
  p(casca('cap_tras_luz', CAP, [0.3, 0.36], [255, 285], 'cabeca', { m: 'luz', e: 0.004, af: 0.006, f: [1, 2], cortes: [0, 0, 0, 0] }));
  // óculos-visor envolvente e máscara inferior
  p(casca('visor', CAP, [0.3, 0.55], [32, 148], 'cabeca', { m: 'visor', e: 0.022, af: 0.012, ch: 0.006, f: [3, 8], cortes: [0.12, 0.12, 0.05, 0.05], quina: 50 }));
  p(casca('visor_moldura', CAP, [0.27, 0.58], [26, 154], 'cabeca', { m: NA, e: 0.02, af: 0.008, ch: 0.004, f: [3, 8], cortes: [0.1, 0.1, 0.05, 0.05] }));
  p(decal('visor_risco', CAP, [0.4, 0.43], [60, 78], 'cabeca', LA, 0.036));
  p(casca('mascara', CAP, [0.0, 0.28], [52, 128], 'cabeca', { m: 'escuro', e: 0.02, af: 0.01, f: [3, 5], cortes: [0.35, 0.35, 0.05, 0.05], quina: 30 }));
  for (let i = -2; i <= 2; i++) p({ nome: 'mascara_fenda', tipo: 'caixa', tamanho: [0.006, 0.035, 0.006], pos: h([i * 0.014, -0.005, 0.132]), material: ME, osso: 'cabeca' });
  // discos de orelha (laranja + anel), câmera do lado esquerdo, antena do direito
  par({ nome: 'orelha_esq', tipo: 'cilindro', raio: 0.052, altura: 0.035, pos: h([0.135, 0.07, -0.01]), rot: [0, 0, 90], material: NA, osso: 'cabeca' });
  par({ nome: 'orelha_anel_esq', tipo: 'toro', raio: 0.042, espessura: 0.008, pos: h([0.153, 0.07, -0.01]), rot: [0, 90, 0], material: LA, osso: 'cabeca' });
  par({ nome: 'orelha_luz_esq', tipo: 'cilindro', raio: 0.02, altura: 0.01, pos: h([0.156, 0.07, -0.01]), rot: [0, 0, 90], material: 'luz', osso: 'cabeca' });
  p({ nome: 'camera_lateral', tipo: 'caixa_arredondada', tamanho: [0.035, 0.05, 0.05], raio: 0.01, pos: h([0.16, 0.13, 0.05]), material: NA, osso: 'cabeca' });
  p({ nome: 'camera_lente', tipo: 'cilindro', raio: 0.014, altura: 0.012, pos: h([0.16, 0.13, 0.078]), rot: [90, 0, 0], material: 'luz', osso: 'cabeca' });
  p({ nome: 'antena', tipo: 'tubo', pontos: [h([-0.15, 0.08, -0.03]), h([-0.155, 0.2, -0.05]), h([-0.15, 0.36, -0.07])], raio: 0.0035, material: BO, osso: 'cabeca' });
  p({ nome: 'antena_ponta', tipo: 'esfera', raio: 0.007, pos: h([-0.15, 0.36, -0.07]), material: LA, osso: 'cabeca' });

  // ======================= BRAÇOS (esquerdo; o direito espelha, exceto as cores de trás)
  const OM = J('ombro_esq'), B = J('braco_esq'), A = J('antebraco_esq'), M = J('mao_esq');
  const BR = { ref: [0, 0, 1], secoes: [{ c: add(B, [-0.02, 0.06, 0]), r: [0.07, 0.072] }, { c: lerp(B, A, 0.5), r: [0.062, 0.064] }, { c: add(A, [0, 0.01, 0]), r: [0.055, 0.057] }] };
  // manga contínua do ombro (dentro do tronco) ao cotovelo, com deltoide
  par({ nome: 'braco_esq', tipo: 'loft', ref: [0, 0, 1], secoes: [{ c: add(B, [-0.06, 0.07, 0]), r: [0.075, 0.085] }, ...BR.secoes], segmentos: 28, aneis: 32, osso: 'braco_esq', material: NV, ...SUAVE(['ombro_esq', 'braco_esq']) });
  // ombreira acolchoada segmentada laranja
  const OMB = { ref: [0, 0, 1], secoes: [{ c: add(B, [-0.045, 0.085, 0]), r: [0.05, 0.075] }, { c: add(B, [-0.01, 0.04, 0]), r: [0.075, 0.08] }, { c: add(B, [0.0, -0.03, 0]), r: [0.074, 0.076] }, { c: add(B, [0.0, -0.09, 0]), r: [0.068, 0.07] }] };
  for (const [i, t] of [[0, [0.0, 0.4]], [1, [0.3, 0.7]], [2, [0.6, 1.0]]]) {
    par(membro(casca('ombreira_esq', OMB, t, [-70, 150], 'braco_esq', { m: LA, e: 0.022, af: 0.014 - i * 0.004, ch: 0.009, f: [3, 8], cortes: [0.08, 0.08, 0.08, 0.08], quina: 45 })));
  }
  par(membro(casca('braco_creme_esq', BR, [0.35, 0.95], [55, 120], 'braco_esq', { m: CR, cortes: [0.2, 0.2, 0, 0] })));
  // atrás: braço esquerdo laranja, direito teal (assimetria da referência)
  p(membro(casca('braco_tras_esq', BR, [0.25, 0.75], [220, 320], 'braco_esq', { m: LA, e: 0.02, af: 0.006 })));
  p(membro(casca('braco_tras_dir', { ref: [0, 0, 1], secoes: BR.secoes.map((s) => ({ ...s, c: [-s.c[0], s.c[1], s.c[2]] })) }, [0.25, 0.75], [220, 320], 'braco_dir', { m: TE, e: 0.02, af: 0.006 })));
  par(faixa('braco_tira_esq', BR, [0.55, 0.62], 'braco_esq', CO, 0.006));
  par({ nome: 'cotovelo_esq', tipo: 'esfera', raio: 0.05, pos: r3(add(A, [0, 0, -0.02])), material: 'escuro', osso: 'antebraco_esq' });
  // manga de baixo: começa acima do cotovelo e dobra junto
  par({ nome: 'manga_cotovelo_esq', tipo: 'loft', ref: [0, 0, 1], secoes: [{ c: add(A, [0, 0.08, 0]), r: [0.057, 0.059] }, { c: add(A, [0, 0.0, 0]), r: [0.056, 0.058] }, { c: add(A, [0, -0.06, 0]), r: [0.053, 0.054] }], segmentos: 24, aneis: 20, osso: 'antebraco_esq', material: NV, ...SUAVE(['braco_esq', 'antebraco_esq']) });
  // antebraço robótico creme/preto
  const AB = { ref: [0, 0, 1], secoes: [{ c: add(A, [0, -0.01, 0]), r: [0.055, 0.056] }, { c: lerp(A, M, 0.5), r: [0.05, 0.05], q: 0.25 }, { c: add(M, [0, 0.05, 0]), r: [0.042, 0.042], q: 0.3 }] };
  par({ nome: 'antebraco_esq', tipo: 'loft', ...AB, osso: 'antebraco_esq', material: 'escuro' });
  par(membro(casca('antebraco_creme_esq', AB, [0.05, 0.75], [-50, 125], 'antebraco_esq', { m: CR, e: 0.018, af: 0.008, f: [4, 6], cortes: [0.1, 0.15, 0.1, 0.25] })));
  par(membro(casca('antebraco_preto_esq', AB, [0.78, 1.0], [-60, 240], 'antebraco_esq', { m: NA, e: 0.016, af: 0.008 })));
  par(membro(decal('antebraco_listra_esq', AB, [0.3, 0.34], [70, 110], 'antebraco_esq', LA, 0.03)));
  par({ nome: 'antebraco_cabo_esq', tipo: 'tubo', pontos: [add(B, [0.07, -0.05, -0.03]), add(A, [0.08, 0.02, -0.04]), add(lerp(A, M, 0.5), [0.06, 0, -0.03])].map(r3), raio: 0.007, material: BO, osso: 'antebraco_esq' });
  // mão: luva com dorso laranja e dedos mecânicos
  par({ nome: 'mao_esq', tipo: 'caixa_arredondada', tamanho: [0.045, 0.085, 0.085], raio: 0.018, pos: r3(add(M, [0.0, -0.02, 0.0])), material: 'escuro', osso: 'mao_esq' });
  par({ nome: 'mao_dorso_esq', tipo: 'caixa_arredondada', tamanho: [0.012, 0.06, 0.07], raio: 0.005, pos: r3(add(M, [0.025, -0.01, 0.0])), material: LA, osso: 'mao_esq' });
  for (let i = 0; i < 4; i++) {
    const z = -0.03 + i * 0.02, base = add(M, [0.004, -0.065, z]);
    par({ nome: 'dedo_esq', tipo: 'tubo', pontos: [base, add(base, [-0.004, -0.035, 0.002]), add(base, [-0.014, -0.06, 0.004])].map(r3), raio: 0.0085, material: ME, osso: 'mao_esq' });
    par({ nome: 'dedo_junta_esq', tipo: 'esfera', raio: 0.01, pos: r3(add(base, [-0.004, -0.035, 0.002])), material: 'escuro', osso: 'mao_esq' });
  }
  par({ nome: 'polegar_esq', tipo: 'tubo', pontos: [add(M, [-0.015, -0.02, 0.04]), add(M, [-0.03, -0.05, 0.05]), add(M, [-0.035, -0.075, 0.045])].map(r3), raio: 0.009, material: ME, osso: 'mao_esq' });

  // ======================= PERNAS (θ: 0 = +X/fora no esquerdo, 90 = frente)
  const CX = J('coxa_esq'), CN = J('canela_esq'), PE = J('pe_esq');
  const COXA = { ref: [0, 0, 1], secoes: [{ c: add(CX, [-0.01, 0.06, 0]), r: [0.1, 0.105] }, { c: lerp(CX, CN, 0.45), r: [0.085, 0.09] }, { c: add(CN, [0, 0.02, 0]), r: [0.068, 0.072] }] };
  // coxa contínua: nasce dentro da bacia (glúteo e quadril) e desce até o joelho
  par({ nome: 'coxa_esq', tipo: 'loft', ref: [0, 0, 1], secoes: [{ c: add(CX, [-0.03, 0.12, -0.01]), r: [0.118, 0.12] }, { c: add(CX, [-0.01, 0.04, -0.008]), r: [0.112, 0.118], d: [0, -0.01] }, ...COXA.secoes.slice(1)], segmentos: 32, aneis: 40, osso: 'coxa_esq', material: NV, ...SUAVE(['quadril', 'coxa_esq']) });
  par(membro(casca('coxa_creme_esq', COXA, [0.1, 0.92], [5, 62], 'coxa_esq', { m: CR, cortes: [0.1, 0.3, 0.05, 0.2] })));
  par(membro(decal('coxa_texto_esq', COXA, [0.3, 0.42], [30, 36], 'coxa_esq', 'escuro', 0.008)));
  par(membro(decal('coxa_chevron_esq', COXA, [0.72, 0.76], [75, 105], 'coxa_esq', LA)));
  par(faixa('coxa_tira_esq', COXA, [0.42, 0.48], 'coxa_esq'));
  par(faixa('coxa_tira2_esq', COXA, [0.12, 0.17], 'coxa_esq'));
  par({ nome: 'coxa_bolsa_esq', tipo: 'caixa_arredondada', tamanho: [0.045, 0.12, 0.08], raio: 0.012, pos: r3(add(lerp(CX, CN, 0.25), [0.1, 0, 0.0])), material: 'escuro', osso: 'coxa_esq' });
  par({ nome: 'coxa_cabo_esq', tipo: 'tubo', pontos: [add(CX, [0.1, -0.05, -0.04]), add(lerp(CX, CN, 0.7), [0.09, 0, -0.05]), add(CN, [0.08, -0.08, -0.04])].map(r3), raio: 0.007, material: BO, osso: 'coxa_esq' });
  const CA = { ref: [0, 0, 1], secoes: [{ c: add(CN, [0, 0.02, 0]), r: [0.066, 0.07] }, { c: lerp(CN, PE, 0.35), r: [0.062, 0.068] }, { c: add(PE, [0, 0.07, -0.01]), r: [0.05, 0.052] }] };
  par({ nome: 'canela_esq', tipo: 'loft', ref: [0, 0, 1], secoes: [{ c: add(CN, [0, 0.09, 0]), r: [0.072, 0.076] }, ...CA.secoes], segmentos: 28, aneis: 32, osso: 'canela_esq', material: NV, ...SUAVE(['coxa_esq', 'canela_esq']) });
  par(membro(casca('joelheira_esq', CA, [0.0, 0.2], [30, 150], 'canela_esq', { m: NA, e: 0.03, af: 0.008, ch: 0.01, f: [3, 5], cortes: [0.25, 0.25, 0.25, 0.25], quina: 40 })));
  par(membro(casca('caneleira_esq', CA, [0.22, 0.85], [25, 155], 'canela_esq', { m: NA, e: 0.022, af: 0.006, f: [4, 6], cortes: [0.15, 0.15, 0.05, 0.05] })));
  par(membro(decal('caneleira_chevron_esq', CA, [0.36, 0.4], [78, 102], 'canela_esq', LA, 0.03)));
  par(membro(decal('caneleira_chevron2_esq', CA, [0.42, 0.46], [78, 102], 'canela_esq', LA, 0.03)));
  par(membro(casca('panturrilha_esq', CA, [0.22, 0.75], [215, 325], 'canela_esq', { m: NA, e: 0.016, af: 0.004 })));
  // bota robusta
  const BT = { ref: [0, 1, 0], secoes: [{ c: add(PE, [0, -0.04, -0.075]), r: [0.055, 0.055], q: 0.5 }, { c: add(PE, [0, -0.05, 0.02]), r: [0.06, 0.05], q: 0.5 }, { c: add(PE, [0, -0.065, 0.12]), r: [0.055, 0.035], q: 0.6 }, { c: add(PE, [0, -0.07, 0.165]), r: [0.04, 0.025], q: 0.6 }] };
  par({ nome: 'bota_esq', tipo: 'loft', ...BT, osso: 'pe_esq', material: NA });
  par({ nome: 'bota_cano_esq', tipo: 'loft', ref: [0, 0, 1], secoes: [{ c: add(PE, [0, 0.1, -0.01]), r: [0.062, 0.064] }, { c: add(PE, [0, -0.01, -0.01]), r: [0.064, 0.07] }], osso: 'pe_esq', material: NA });
  par({ nome: 'sola_esq', tipo: 'placa', contorno: [[-0.05, -0.09], [0.05, -0.09], [0.056, 0.06], [0.04, 0.12], [-0.04, 0.12], [-0.056, 0.06]], espessura: 0.03, chanfro: 0.008, pos: r3(add(PE, [0, -0.098, 0.04])), rot: [90, 0, 0], material: BO, osso: 'pe_esq' });
  par({ nome: 'sola_creme_esq', tipo: 'placa', contorno: [[-0.052, -0.06], [0.052, -0.06], [0.052, 0.0], [-0.052, 0.0]], espessura: 0.012, chanfro: 0.003, pos: r3(add(PE, [0, -0.078, -0.035])), rot: [90, 0, 0], material: CR, osso: 'pe_esq' });
  par({ nome: 'bota_tira_esq', tipo: 'caixa_arredondada', tamanho: [0.13, 0.025, 0.14], raio: 0.008, pos: r3(add(PE, [0, 0.04, -0.005])), material: CO, osso: 'pe_esq' });
  par({ nome: 'bota_acento_esq', tipo: 'caixa', tamanho: [0.02, 0.05, 0.01], pos: r3(add(PE, [0, 0.0, -0.085])), material: LA, osso: 'pe_esq' });
  par({ nome: 'bota_bico_esq', tipo: 'caixa_arredondada', tamanho: [0.07, 0.03, 0.04], raio: 0.01, pos: r3(add(PE, [0, -0.06, 0.15])), material: LA, osso: 'pe_esq' });

  // ======================= FERIMENTO (discreto): atadura na coxa direita
  const CXd = J('coxa_dir'), CNd = J('canela_dir');
  const COXAd = { ref: [0, 0, 1], secoes: COXA.secoes.map((s) => ({ ...s, c: [-s.c[0], s.c[1], s.c[2]] })) };
  p(faixa('atadura', COXAd, [0.55, 0.68], 'coxa_dir', 'atadura', 0.01, 0.01));
  p(membro(casca('mancha_sangue', COXAd, [0.58, 0.66], [70, 110], 'coxa_dir', { m: 'sangue', af: 0.021, e: 0.002, ch: 0.001, f: [2, 2], cortes: [0.3, 0.1, 0.2, 0.4] })));

  return {
    id: 'runner', tipo: 'personagem', versao: 2, origem: 'receita',
    descricao: 'Runner Unit 03 (referências runner_frente/lado/costas): jaqueta marinho com ombreiras laranja acolchoadas, painéis creme e teal, gola alta, arnês com fivelas e bolsas, capacete com óculos-visor, disco de orelha, antena e luzes ciano, antebraços robóticos creme com luvas laranja, calça com painéis creme, joelheiras e caneleiras com chevrons, botas robustas, mochila "03". Atadura discreta na coxa direita.',
    som: { corpo: 'humano', material: 'tecido' },
    altura: H,
    rig: { template: 'humanoide', modo: 'rigido', posicoes: Object.fromEntries(HUM.filter((o) => o.nome.match(/^(braco|antebraco|mao|coxa|canela|pe)_/)).map((o) => [o.nome, r3(mul(o.pos, H))])) },
    materiais: {
      marinho: { cor: '#2a3454', rugosidade: 0.85 },
      marinho_armadura: { textura: 'Plastic004', repeticao_m: 0.4, cor: '#3d4a72', rugosidade: 0.65 },
      laranja: { cor: '#ff5a14', rugosidade: 0.6, verniz: 0.2 },
      teal: { cor: '#14b8cc', rugosidade: 0.6, verniz: 0.2 },
      creme: { cor: '#e6dfcc', rugosidade: 0.7 },
      couro: { textura: 'Leather037', repeticao_m: 0.15, cor: '#3a3a40', rugosidade: 0.8 },
      escuro: { textura: 'Plastic004', repeticao_m: 0.3, cor: '#24262c', rugosidade: 0.8 },
      metal: { textura: 'Metal032', repeticao_m: 0.2, cor: '#a8a6a2', metalico: 0.9, rugosidade: 0.45 },
      borracha: { textura: 'Rubber004', repeticao_m: 0.2, cor: '#1a1b1f' },
      visor: { cor: '#05070a', rugosidade: 0.06, metalico: 0.4, verniz: 1 },
      luz: { cor: '#05222a', emissivo: '#2fd8ff', intensidade_emissiva: 5 },
      atadura: { textura: 'Fabric004', repeticao_m: 0.1, cor: '#d8d0c0', rugosidade: 1 },
      sangue: { cor: '#3d0b0a', rugosidade: 0.3, verniz: 0.6 },
    },
    passos,
  };
}
