// Decupagem do curta "Caçada" (EP01). Roda DENTRO do estúdio (precisa da cena carregada):
//
//   const m = await import(URL.createObjectURL(new Blob([await (await fetch('/api/arquivo?caminho=ferramentas/decupagem-cacada.js')).text()], { type: 'text/javascript' })));
//   await m.gerar({ THREE: await import('three'), estudio: window.__estudio, api: (await import('/js/api.js')).api });
//
// Como funciona: uma coreografia mestre única (linha do tempo global em quadros) move o Runner e o
// tigre. Cada shot é uma janela dessa linha do tempo com câmera, luzes, chuva e som próprios. As
// câmeras são calculadas a partir das posições REAIS dos personagens (o gerador carrega a mestre,
// avalia quadro a quadro e mede raiz e cabeça), então enquadramento e coreografia nunca descolam.
// Mudou caminho ou velocidade? Rode de novo: os shots se refazem sozinhos.

const FPS = 24;

// ------------------------------------------------------------------ caminhos (x, z)
const CAIXA_Z = 1.6;
const ALTURA_ARMA = 0.94; // topo do caixote + meia empunhadura
const CAMINHO_RUNNER = [[9, 121], [8.6, 106], [7.6, 90], [7, 76], [6.1, 60], [3.2, 42], [1.2, 29], [0.4, 19], [0.15, 9], [0.1, CAIXA_Z],
  [0, 0.2], [-0.6, -0.6], [-1.3, -0.3], [-1.45, 0.6]];
const CAMINHO_TIGRE = [[18, 150], [15.5, 138], [12.5, 124], [10, 110], [8.4, 94], [7.4, 80], [6.6, 64], [4.4, 47], [2.2, 33], [0.9, 24],
  [0.4, 16], [-0.6, 11], [-1.5, 7.6], [-1.9, 5.2]];

const rad = (g) => (g * Math.PI) / 180;

/** Curva idêntica à do procedural marcha (CatmullRom centrípeta no plano XZ). */
function curva(THREE, pts) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  c.arcLengthDivisions = Math.max(200, pts.length * 60); c.updateArcLengths();
  return { c, L: c.getLength() };
}
/** Distância ao longo da curva do ponto mais perto de (x, z). */
function distanciaPerto(cv, x, z, passos = 4000) {
  let melhor = 0, dm = Infinity;
  for (let i = 0; i <= passos; i++) { const u = i / passos, p = cv.c.getPointAt(u), d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < dm) { dm = d; melhor = u * cv.L; } }
  return melhor;
}
/** Simula quadro a quadro com v(q, s) e devolve { s: Float32Array, chaves: [[q, v]] }. */
function simular(v, N) {
  const s = new Float32Array(N + 2); const ch = []; let acc = 0, ultimo = null;
  for (let q = 0; q <= N + 1; q++) {
    s[q] = acc; const vel = v(q, acc);
    if (ultimo == null || Math.abs(vel - ultimo) > 0.05 || q % 12 === 0) { ch.push([q, +vel.toFixed(3)]); ultimo = vel; }
    acc += vel / FPS;
  }
  return { s, chaves: ch };
}
const quadroEm = (sim, dist) => { for (let q = 0; q < sim.s.length; q++) if (sim.s[q] >= dist) return q; return sim.s.length - 1; };
const rampa = (s, a, b, va, vb) => (s <= a ? va : s >= b ? vb : va + (vb - va) * (s - a) / (b - a));

export async function gerar({ THREE, estudio, api, salvar = true, log = console.log }) {
  const e = estudio, cena = e.cena;
  const R = curva(THREE, CAMINHO_RUNNER), T = curva(THREE, CAMINHO_TIGRE);
  const N = 1200; // folga: shots do fim passam do quadro 1000 quando a pega fica mais lenta

  // ---------------------------------------------------------------- Runner
  const sPega = distanciaPerto(R, 0.1, CAIXA_Z);
  // chega na caixa freando (ninguém pega uma arma andando a 2 m/s), quase para na pega e retoma
  const vR = (q, s) => (s < sPega - 6 ? 4.3 : s < sPega - 0.3 ? rampa(s, sPega - 6, sPega - 0.3, 4.3, 0.55) : s < sPega + 0.35 ? 0.55 : s < sPega + 2.6 ? rampa(s, sPega + 0.35, sPega + 2.6, 0.55, 1.8) : s < R.L - 0.6 ? 1.8 : s < R.L - 0.05 ? rampa(s, R.L - 0.6, R.L - 0.05, 1.8, 0.4) : 0);
  const simR = simular(vR, N);
  const qPega = quadroEm(simR, sPega - 0.25), qPronto = quadroEm(simR, R.L - 0.06);
  const zDe = (cv, z) => { let lo = 0, hi = cv.L; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; (cv.c.getPointAt(m / cv.L).z > z ? (lo = m) : (hi = m)); } return lo; };
  const qPortico = quadroEm(simR, zDe(R, 23.2));

  // ---------------------------------------------------------------- tigre
  // espreita no capim, galope pelo corredor, entra na arena desconfiado (passo), ruge, ataca
  const sPortT = zDe(T, 27), sRugido = zDe(T, 15.5), sImpacto = zDe(T, 8.8);
  const qRugido = qPronto + 22, durRugido = 62;
  const tigreCom = (qG) => {
    let qChegou = null;
    return simular((q, s) => {
      if (q < qG) return 1.0;
      if (s < sPortT - 7) return Math.min(11, 1 + (q - qG) * 0.6);
      if (s < sPortT) return rampa(s, sPortT - 7, sPortT, 11, 1.5);
      if (s < sRugido - 1.2) return 1.5;
      if (s < sRugido) { return rampa(s, sRugido - 1.2, sRugido, 1.5, 0.35); }
      if (qChegou == null) qChegou = q;
      if (q < Math.max(qChegou, qRugido + durRugido)) return 0;
      if (s < sImpacto) return Math.min(9.5, (q - Math.max(qChegou, qRugido + durRugido)) * 0.9 + 0.5);
      return Math.max(0, 9.5 - (s - sImpacto) * 6.5);
    }, N);
  };
  // o tigre chega ao ponto do rugido no quadro qRugido: acha o início do galope por bisseção
  let lo = 0, hi = qRugido;
  for (let i = 0; i < 30; i++) { const m = Math.round((lo + hi) / 2); const sm = tigreCom(m); (quadroEm(sm, sRugido - 0.02) > qRugido ? (hi = m) : (lo = m)); if (hi - lo <= 1) break; }
  const qGalope = lo; const simT = tigreCom(qGalope);
  const qAtaque = qRugido + durRugido, qImpacto = quadroEm(simT, sImpacto);
  log(`runner: pega ${qPega}, pronto ${qPronto}, pórtico ${qPortico} · tigre: galope ${qGalope}, rugido ${qRugido}, ataque ${qAtaque}, impacto ${qImpacto}`);

  // ---------------------------------------------------------------- mestre
  const caixa = R.c.getPointAt(sPega / R.L);
  const chao0 = cena.solo ? cena.solo(caixa.x + 0.95, caixa.z) : 0.3;
  const tg = R.c.getTangentAt(sPega / R.L), yawPega = Math.atan2(tg.x, tg.z) * 180 / Math.PI;
  const assets = [
    { nome: 'tundra', ref: 'cenarios/tundra', versao: 4 }, { nome: 'arena', ref: 'cenarios/arena', versao: 1 },
    { nome: 'tigre', ref: 'personagens/tigre', pos: [0, 0, 0] }, { nome: 'runner', ref: 'personagens/runner', pos: [0, 0, 0] },
    { nome: 'caixa_arma', ref: 'props/caixote', pos: [+(caixa.x + 0.95).toFixed(3), +chao0.toFixed(3), +caixa.z.toFixed(3)], rot: [0, 90, 0] },
    // de pé sobre a caixa, cano quase na direção em que o Runner anda: a pega vira um levantar, sem cambalhota
    { nome: 'arma', ref: 'props/arma', pos: [+(caixa.x + 0.72).toFixed(3), +(chao0 + ALTURA_ARMA).toFixed(3), +(caixa.z + 0.1).toFixed(3)], rot: [0, +(yawPega + 14).toFixed(1), 0] },
  ];
  const procedurais = [
    { tipo: 'marcha', alvo: 'tigre', de: 0, ate: N, caminho: CAMINHO_TIGRE, velocidade: simT.chaves,
      andaduras: [[0, 'espreita'], [qGalope + 1, 'galope'], [quadroEm(simT, sPortT - 3), 'espreita'], [qRugido - 4, 'parado'], [qAtaque, 'galope'], [qImpacto + 3, 'espreita']],
      transicao: 10, olhar: 'runner', secundario: 1.2,
      boca: [[0, 4], [qGalope - 20, 4], [qGalope - 6, 30], [qGalope + 10, 10], [qRugido, 8], [qRugido + 8, 58], [qRugido + 50, 52], [qRugido + 60, 14], [qAtaque + 10, 34], [qImpacto, 46], [qImpacto + 8, 62], [qImpacto + 30, 20]] },
    { tipo: 'marcha', alvo: 'runner', de: 0, ate: N, caminho: CAMINHO_RUNNER, velocidade: simR.chaves,
      andaduras: [[0, 'correr'], [qPega - 22, 'andar'], [qPronto - 4, 'parado']], transicao: 14,
      mancar: { cadeia: 'perna_dir', intensidade: 0.55 }, cansaco: 0.75,
      ajustes: { correr: { inclinacao: 16, bracos: 46 } },
      olhares: [[96, 122, 'tigre'], [260, 286, 'tigre'], [qPega - 26, qPega + 10, 'arma']] },
    // pega a arma: freia, curva o tronco e desce o quadril olhando para ela; a arma sobe em arco até a guarda baixa
    { tipo: 'postura', alvo: 'runner', chaves: [[qPega - 20, {}], [qPega - 3, { curvar: 24, descer: 0.11, torcer: -8 }], [qPega + 6, { curvar: 14, descer: 0.05 }], [qPega + 20, {}]] },
    { tipo: 'empunhar', alvo: 'arma', dono: 'runner', de: qPega, subir: 18, arco: 0.1, baixa: { inclinar: 18, cruzar: 22, baixo: 0.22 }, mirar: 'tigre.peito', mirar_de: qPega + 20, mirar_entrada: 20 },
    { tipo: 'alcancar', alvo: 'runner', cadeia: 'braco_dir', objeto: 'arma', deslocamento: [0, -0.05, 0], de: qPega - 16, ate: N, entrada: 14 },
    { tipo: 'alcancar', alvo: 'runner', cadeia: 'braco_esq', objeto: 'arma', deslocamento: [0, -0.04, 0.3], de: qPega + 10, ate: N, entrada: 12 },
  ];
  const M = { id: 'MESTRE', episodio: 'EP01', quadros: [0, N], assets, luz: { rig: 'luzes/tempestade', modo: 'realtime' }, ambiente: {}, trilhas: [], procedurais };
  await carregar(e, M);


  // ---------------------------------------------------------------- amostras
  const A = [];
  for (let q = 0; q <= N; q++) {
    amostrarQuadro(cena, q);
    A[q] = { r: pos(cena, 'runner'), rc: pos(cena, 'runner', 'cabeca'), rp: pos(cena, 'runner', 'peito'), t: pos(cena, 'tigre'), tc: pos(cena, 'tigre', 'cabeca'), tp: pos(cena, 'tigre', 'peito'), a: pos(cena, 'arma'),
      pes: [pos(cena, 'runner', 'pe_esq'), pos(cena, 'runner', 'pe_dir')], patas: ['pata_esq', 'pata_dir', 'pata_tras_esq', 'pata_tras_dir'].map((o) => pos(cena, 'tigre', o)) };
  }
  const solo = (x, z) => (cena.solo ? cena.solo(x, z) : 0);
  const V = (a) => new THREE.Vector3(...a);
  const frente = (k, q) => { const a = A[Math.max(0, q - 3)][k], b = A[Math.min(N, q + 3)][k]; const d = b.clone().sub(a); d.y = 0; return d.lengthSq() < 1e-6 ? new THREE.Vector3(0, 0, -1) : d.normalize(); };
  const lado = (f) => new THREE.Vector3(-f.z, 0, f.x); // esquerda de quem anda
  const acima = (p, min = 0.25) => { const g = solo(p.x, p.z); if (p.y < g + min) p.y = g + min; return p; };
  const arr = (v) => v.toArray().map((x) => +x.toFixed(3));
  /** Câmera que acompanha: f(q) → { pos, alvo } avaliada a cada `passo` quadros. */
  const acompanhar = (q0, q1, f, passo = 4) => {
    const P = [], Al = [];
    for (let q = q0; q <= q1 + passo; q += passo) { const qq = Math.min(q, q1); const { pos: p, alvo } = f(qq); P.push({ q: qq, v: arr(acima(p)), i: 'linear' }); Al.push({ q: qq, v: arr(alvo), i: 'linear' }); if (qq === q1) break; }
    return [{ alvo: 'camera', prop: 'pos', camada: 'base', keys: P }, { alvo: 'camera', prop: 'alvo', camada: 'base', keys: Al }];
  };
  const zR = (z) => { for (let q = 0; q <= N; q++) if (A[q].r.z <= z) return q; return N; };
  const zT = (z) => { for (let q = 0; q <= N; q++) if (A[q].t.z <= z) return q; return N; };
  const dist = (a, b) => a.distanceTo(b);

  // ---------------------------------------------------------------- ambiente, luz, som
  const qChuva = qPortico - 10;
  const chuva = { keys: [{ q: 0, v: 0 }, { q: qChuva, v: 0 }, { q: qChuva + 40, v: 0.45 }, { q: qRugido, v: 0.85 }, { q: qImpacto, v: 1 }, { q: N, v: 1 }] };
  const raios = [{ q: qPortico + 14, forca: 1.1 }, { q: qRugido + 12, forca: 1.4 }, { q: qImpacto + 46, forca: 0.9 }, { q: qImpacto + 92, forca: 1.2 }];
  const ceu = { tipo: 'tempestade', zenite: '#2f353d', horizonte: '#7c838b', nuvem_clara: '#a9b0b8', nuvem_escura: '#22262b', cobertura: 0.66, escala: 1, velocidade: 0.05, base: 85, topo: 900, densidade: 0.04, absorcao: 0.95, luz_sol: 0.75, sol: [-0.4, 0.7, -0.55] };
  const ceuNoite = { ...ceu, zenite: '#161a20', horizonte: '#323840', nuvem_clara: '#5d6570', nuvem_escura: '#111418', luz_sol: 0.3 };
  const ambienteBase = { ceu, chuva, raios, vento: { forca: 0.8, direcao: [0.9, 0.35] }, nevoa: { densidade: 0.0009, cor: '#7d858d' } };

  // refletores da arena (6 postes, 2 luminárias cada): cones volumétricos fazem a chuva aparecer
  const postes = [[8.277, 22.741, 20], [24.2, 0, 90], [8.277, -22.741, 160], [-8.277, -22.741, 200], [-24.2, 0, 270], [-8.277, 22.741, 340]];
  const refletores = postes.map(([x, z, r], i) => {
    const a = rad(r); const ox = Math.cos(a) * 0.7 * (i % 2 ? 1 : -1), oz = -Math.sin(a) * 0.7 * (i % 2 ? 1 : -1);
    return { nome: `refletor_${i + 1}`, tipo: 'spot', cor: i % 3 === 1 ? '#bfe8ff' : '#e4ecff', intensidade: 1700, pos: [+(x + ox).toFixed(2), 9.15, +(z + oz).toFixed(2)], alvo: [+(x * 0.25).toFixed(2), 0, +(z * 0.25).toFixed(2)], angulo: 26, suavidade: 0.45, alcance: 45, volume: 0.55, alcance_volume: 30, sombra: i < 2 };
  });
  const arena = [
    ...refletores,
    // giroflex laranja no pórtico: alerta de intruso
    { nome: 'giroflex_portico', tipo: 'spot', cor: '#ff6a12', intensidade: 420, pos: [0, 6.6, 22.6], alvo: [0, 3, 16], angulo: 16, suavidade: 0.5, alcance: 30, volume: 0.9, alcance_volume: 18, girar: 220, raio_giro: 7, altura_alvo: 2.2 },
    { nome: 'giroflex_portico_luz', tipo: 'ponto', cor: '#ff5a0a', intensidade: 30, pos: [0, 6.3, 23.2], alcance: 14, pisca: { periodo_s: 0.9, ciclo: 0.45 } },
    // faixas ciano nos módulos e luz âmbar dos terminais
    { nome: 'modulo_ciano_1', tipo: 'ponto', cor: '#1fd8ff', intensidade: 70, pos: [19.2, 2.8, 15.8], alcance: 16 },
    { nome: 'modulo_ciano_2', tipo: 'ponto', cor: '#1fd8ff', intensidade: 70, pos: [-19.2, 2.8, -15.8], alcance: 16 },
    { nome: 'modulo_ciano_3', tipo: 'ponto', cor: '#1fd8ff', intensidade: 70, pos: [19.2, 2.8, -15.8], alcance: 16 },
    { nome: 'modulo_ciano_4', tipo: 'ponto', cor: '#1fd8ff', intensidade: 70, pos: [-19.2, 2.8, 15.8], alcance: 16 },
    { nome: 'terminal_ambar', tipo: 'ponto', cor: '#ffae3a', intensidade: 18, pos: [4.2, 1.6, -13.6], alcance: 7 },
    { nome: 'caixa_brilho', tipo: 'ponto', cor: '#43e6ff', intensidade: 6, pos: [+(caixa.x + 0.7).toFixed(2), +(chao0 + 1.25).toFixed(2), +caixa.z.toFixed(2)], alcance: 3.5 },
    { nome: 'antena_1', tipo: 'ponto', cor: '#ff2020', intensidade: 90, pos: [22.5, 18, -26.8], alcance: 30, pisca: { periodo_s: 1.4, ciclo: 0.18 } },
    { nome: 'antena_2', tipo: 'ponto', cor: '#ff2020', intensidade: 90, pos: [-24.1, 18, 26.75], alcance: 30, pisca: { periodo_s: 1.4, ciclo: 0.18 } },
  ];
  const corredor = [
    { nome: 'poste_corredor_1', tipo: 'spot', cor: '#dbe6ff', intensidade: 900, pos: [5.6, 9.1, 46], alvo: [4, 0, 50], angulo: 30, suavidade: 0.5, alcance: 30, volume: 0.5, alcance_volume: 14, sombra: true },
    { nome: 'poste_corredor_2', tipo: 'spot', cor: '#dbe6ff', intensidade: 900, pos: [11.5, 9.1, 72], alvo: [8, 0, 68], angulo: 30, suavidade: 0.5, alcance: 30, volume: 0.5, alcance_volume: 14 },
    { nome: 'container_ciano_1', tipo: 'ponto', cor: '#19d2ff', intensidade: 45, pos: [3.9, 2.5, 58], alcance: 11 },
    { nome: 'container_laranja_1', tipo: 'ponto', cor: '#ff7a1c', intensidade: 40, pos: [8.8, 2.3, 63], alcance: 10, pisca: { periodo_s: 0.9, ciclo: 0.5 } },
    { nome: 'container_ciano_2', tipo: 'ponto', cor: '#19d2ff', intensidade: 45, pos: [1.6, 2.5, 44], alcance: 11 },
    { nome: 'container_laranja_2', tipo: 'ponto', cor: '#ff7a1c', intensidade: 40, pos: [6.6, 2.3, 39], alcance: 10 },
    { nome: 'container_ciano_3', tipo: 'ponto', cor: '#19d2ff', intensidade: 40, pos: [11.5, 2.5, 76], alcance: 11 },
  ];
  const graduacao = (x = {}) => ({ bloom: 0.42, contraste: 1.14, saturacao: 0.7, temperatura: -0.5, sombras: [0, 0.012, 0.03], vinheta: 0.5, grao: 0.06, ...x });
  const ev = (som, q, volume = 1, extra = {}) => ({ som, q, volume, ...extra });

  // ---------------------------------------------------------------- shots
  const shots = [];
  const shot = (id, descricao, q0, q1, cfg) => shots.push({ id, descricao, q0, q1, ...cfg });

  // SH010 · plano geral: tempestade sobre o campo, o Runner minúsculo correndo para os contêineres
  shot('SH010', 'Plano geral: tempestade sobre o campo, o Runner pequeno no capim correndo para o corredor de contêineres', 0, 84, {
    camera: { lente_mm: 24, foco_m: 30, abertura: 8, dof: false },
    trilhas: (() => { const r0 = A[0].r, r1 = A[84].r; return [
      { alvo: 'camera', prop: 'pos', camada: 'base', keys: [{ q: 0, v: arr(acima(r0.clone().add(V([7, 9.5, 17])))) }, { q: 84, v: arr(acima(r1.clone().add(V([5, 4.2, 11])))), i: 'suave' }] },
      { alvo: 'camera', prop: 'alvo', camada: 'base', keys: [{ q: 0, v: arr(r0.clone().add(V([-2, 2, -28]))) }, { q: 84, v: arr(r1.clone().add(V([-1.5, 1.6, -22]))), i: 'suave' }] }]; })(),
    luzes_extras: [], sons: { ambiente: [ev('clima/vento_campo_01', 0, 0.55, { laco: true }), ev('grama/vento_capim_01', 0, 0.35, { laco: true })], eventos: [ev('grama/corrida_panico_01', 0, 0.35, { dur_s: 3.6 }), ev('clima/trovao_rumor_01', 6, 0.5, { dur_s: 3.4 })] },
  });

  // SH020 · close no Runner: a câmera recua à frente dele; ele olha para trás
  shot('SH020', 'Close do Runner correndo ferido, câmera recuando à frente; ofegante, olha por cima do ombro', 90, 146, {
    camera: { lente_mm: 50, foco_m: 2.4, abertura: 2.2, dof: true },
    trilhas: acompanhar(90, 146, (q) => { const f = frente('r', q), l = lado(f); return { pos: A[q].rc.clone().addScaledVector(f, 2.3).addScaledVector(l, 0.45).add(V([0, -0.08, 0])), alvo: A[q].rc.clone().add(V([0, -0.12, 0])) }; }, 3),
    sons: { ambiente: [ev('clima/vento_campo_01', 90, 0.4, { laco: true })], eventos: [ev('respiracao/correndo_01', 90, 0.9, { dur_s: 2.4 }), ev('roupa/tecido_05', 104, 0.5), ev('grama/corrida_panico_01', 90, 0.45, { dur_s: 2.4, inicio_s: 4 })] },
  });

  // SH030 · o tigre no capim: teleobjetiva rente ao chão, olhos acesos entre as folhas
  shot('SH030', 'Tigre de espreita no capim: teleobjetiva rente ao chão, olhos ciano acesos entre as folhas', Math.max(0, qGalope - 64), qGalope + 6, {
    camera: { lente_mm: 85, foco_m: 6, abertura: 2, dof: true },
    trilhas: acompanhar(Math.max(0, qGalope - 64), qGalope + 6, (q) => { const f = frente('t', q), l = lado(f); const p = A[q].tc.clone().addScaledVector(f, 6).addScaledVector(l, -1.0); p.y = solo(p.x, p.z) + 0.55; return { pos: p, alvo: A[q].tc.clone().add(V([0, 0.02, 0])) }; }, 4),
    sons: { ambiente: [ev('grama/vento_capim_01', 0, 0.5, { laco: true })], eventos: [ev('grama/farfalhar_01', Math.max(0, qGalope - 64), 0.7, { dur_s: 2.8 }), ev('sintese/rosnado_mecha_01', Math.max(0, qGalope - 44), 0.85), ev('sintese/transformar_01', qGalope - 12, 0.75), ev('sintese/rosnado_mecha_02', qGalope - 2, 0.8)] },
  });

  // SH040 · pés mancando: câmera no nível do chão, lateral
  const q40 = zR(92);
  shot('SH040', 'Pés do Runner na terra, a perna direita falha a cada passo; câmera rente ao chão', q40, q40 + 42, {
    camera: { lente_mm: 35, foco_m: 1.7, abertura: 2.4, dof: true },
    trilhas: acompanhar(q40, q40 + 42, (q) => { const f = frente('r', q), l = lado(f); const base = A[q].r.clone(); base.y = solo(base.x, base.z); const p = base.clone().addScaledVector(l, -1.55).addScaledVector(f, 0.5); p.y = base.y + 0.22; return { pos: p, alvo: base.clone().add(V([0, 0.3, 0])).addScaledVector(f, 0.25) }; }, 3),
    sons: { ambiente: [ev('clima/vento_campo_01', q40, 0.35, { laco: true })], eventos: [ev('grama/passos_capim_01', q40, 0.9, { dur_s: 1.8, inicio_s: 6 }), ev('respiracao/exausta_01', q40, 0.6, { dur_s: 1.8 })] },
  });

  // SH050 · galope no corredor: lente curta, baixa, o tigre vem para a câmera
  const q50 = zT(80);
  const cam50 = (() => { const q = zT(50); const p = A[q].t.clone(); p.x += 1.4; p.y = solo(p.x, p.z) + 0.55; return p; })();
  shot('SH050', 'O tigre explode em galope pelo corredor de contêineres, câmera baixa no caminho dele', q50, q50 + 54, {
    camera: { lente_mm: 21, foco_m: 9, abertura: 4, dof: false },
    trilhas: acompanhar(q50, q50 + 54, (q) => ({ pos: cam50.clone().add(V([0, 0, -(q - q50) * 0.04])), alvo: A[q].tc.clone().add(V([0, 0.1, 0])) }), 3),
    luzes_extras: corredor,
    sons: { ambiente: [ev('ambiente/externo_vento_01', q50, 0.4, { laco: true })], eventos: [ev('sintese/rosnado_mecha_02', q50, 0.8, { dur_s: 2.4 }), ev('whoosh/longo_01', q50 + 40, 0.8)] },
  });

  // SH060 · Runner no corredor olha para trás (luzes ciano e laranja nos contêineres)
  const q60 = zR(66);
  shot('SH060', 'Runner atravessa o corredor iluminado por contêineres; vira o rosto para trás ao ouvir o tigre', q60, q60 + 50, {
    camera: { lente_mm: 40, foco_m: 3, abertura: 2.8, dof: true },
    trilhas: acompanhar(q60, q60 + 50, (q) => { const f = frente('r', q), l = lado(f); return { pos: A[q].rp.clone().addScaledVector(f, 3.0).addScaledVector(l, -0.7).add(V([0, 0.15, 0])), alvo: A[q].rp.clone().add(V([0, 0.2, 0])) }; }, 3),
    luzes_extras: corredor,
    sons: { ambiente: [ev('ambiente/externo_vento_01', q60, 0.35, { laco: true }), ev('corpo/batimento_01', q60, 0.5, { laco: true })], eventos: [ev('respiracao/correndo_01', q60, 0.8, { dur_s: 2.1, inicio_s: 5 }), ev('sintese/rosnado_mecha_02', q60 + 10, 0.45, { dur_s: 1.6, inicio_s: 4 })] },
  });

  // SH070 · os dois no mesmo quadro pela primeira vez: teleobjetiva alta atrás do tigre
  const q70 = Math.max(qGalope + 30, zR(33) - 6);
  shot('SH070', 'Primeira vez juntos: teleobjetiva alta atrás do tigre comprime a distância; o Runner lá na frente, perto do pórtico', q70, q70 + 54, {
    camera: { lente_mm: 70, foco_m: 25, abertura: 5.6, dof: false },
    trilhas: acompanhar(q70, q70 + 54, (q) => { const f = frente('t', q); return { pos: A[q].t.clone().addScaledVector(f, -9).add(V([1.6, 4.2, 0])), alvo: A[q].r.clone().lerp(A[q].t, 0.35).add(V([0, 0.8, 0])) }; }, 3),
    luzes_extras: [...corredor, ...arena.filter((l) => l.nome.startsWith('giroflex'))],
    sons: { ambiente: [ev('ambiente/externo_vento_01', q70, 0.35, { laco: true })], eventos: [ev('grama/corrida_panico_01', q70, 0.3, { dur_s: 2.3, inicio_s: 12 })] },
  });

  // SH080 · arena: o Runner atravessa o pórtico, o céu abre em chuva e relâmpago
  shot('SH080', 'O Runner irrompe pelo pórtico na arena; a chuva desaba, relâmpago recorta a silhueta, refletores acesos', qPortico - 16, qPortico + 58, {
    camera: { lente_mm: 24, foco_m: 10, abertura: 5.6, dof: false },
    trilhas: [{ alvo: 'camera', prop: 'pos', camada: 'base', keys: [{ q: qPortico - 16, v: arr(acima(V([-5.5, 0, 9]).setY(solo(-5.5, 9) + 0.9))) }, { q: qPortico + 58, v: arr(acima(V([-4.4, 0, 6.5]).setY(solo(-4.4, 6.5) + 1.5))), i: 'suave' }] },
      { alvo: 'camera', prop: 'alvo', camada: 'base', keys: [{ q: qPortico - 16, v: arr(V([0.3, 2.6, 23])) }, { q: qPortico + 58, v: arr(A[qPortico + 58].rp), i: 'suave' }] }],
    luzes_extras: arena,
    sons: { ambiente: [ev('clima/chuva_forte_01', qPortico - 16, 0.65, { laco: true }), ev('ambiente/externo_vento_01', qPortico - 16, 0.3, { laco: true })], eventos: [ev('clima/trovao_continuo_01', qPortico + 14, 1.0, { dur_s: 3.2 }), ev('respiracao/correndo_01', qPortico, 0.6, { dur_s: 2.5, inicio_s: 9 }), ev('passo/concreto_02', qPortico + 6, 0.5), ev('passo/concreto_04', qPortico + 12, 0.5)] },
  });

  // SH090 · a arma: o Runner arranca a arma da caixa e se vira
  shot('SH090', 'O Runner arranca a arma de feixe da caixa e gira para encarar o pórtico, arma acendendo', qPega - 26, qPronto + 10, {
    camera: { lente_mm: 32, foco_m: 2.4, abertura: 2.8, dof: true },
    trilhas: (() => { const c = V([caixa.x + 2.4, 0, caixa.z - 3.6]); c.y = solo(c.x, c.z) + 1.3; const c2 = V([caixa.x + 1.2, 0, caixa.z - 4.3]); c2.y = solo(c2.x, c2.z) + 1.45; return [
      { alvo: 'camera', prop: 'pos', camada: 'base', keys: [{ q: qPega - 26, v: arr(c) }, { q: qPronto + 10, v: arr(c2), i: 'suave' }] },
      { alvo: 'camera', prop: 'alvo', camada: 'base', keys: [{ q: qPega - 26, v: arr(A[qPega - 26].rp) }, { q: qPega, v: arr(A[qPega].a.clone().lerp(A[qPega].rp, 0.75)), i: 'suave' }, { q: qPronto + 10, v: arr(A[qPronto + 10].rp.clone().add(V([0, 0.1, 0]))), i: 'suave' }] }]; })(),
    luzes_extras: arena,
    sons: { ambiente: [ev('clima/chuva_forte_01', qPega - 26, 0.6, { laco: true, inicio_s: 8 })], eventos: [ev('objeto/lamina_02', qPega, 0.7), ev('servo/medio_01', qPega + 2, 0.6), ev('arma/carga_01', qPega + 8, 0.55, { dur_s: 2.4 }), ev('respiracao/exausta_01', qPega - 20, 0.6, { dur_s: 3, inicio_s: 10 })] },
  });

  // SH100 · rugido: contra-plongée do tigre na chuva, relâmpago atrás
  shot('SH100', 'O tigre para na entrada da arena e ruge sob a chuva; relâmpago estoura atrás, giroflex varre o vapor', qRugido - 10, qRugido + 56, {
    camera: { lente_mm: 28, foco_m: 3.4, abertura: 2.8, dof: true },
    trilhas: (() => { const f = frente('t', qRugido - 12), l = lado(f); const base = A[qRugido].tc.clone().addScaledVector(f, 3.4).addScaledVector(l, 0.9); base.y = solo(base.x, base.z) + 0.35; return [
      { alvo: 'camera', prop: 'pos', camada: 'base', keys: [{ q: qRugido - 10, v: arr(base) }, { q: qRugido + 56, v: arr(base.clone().addScaledVector(f, -0.9).add(V([0, 0.12, 0]))), i: 'suave' }] },
      { alvo: 'camera', prop: 'alvo', camada: 'base', keys: [{ q: qRugido - 10, v: arr(A[qRugido - 10].tc) }, { q: qRugido + 56, v: arr(A[qRugido + 56].tc.clone().add(V([0, 0.1, 0]))), i: 'suave' }] }]; })(),
    luzes_extras: arena,
    sons: { ambiente: [ev('clima/chuva_forte_01', qRugido - 10, 0.6, { laco: true, inicio_s: 20 })], eventos: [ev('sintese/rugido_mecha_01', qRugido + 4, 1.15), ev('animal/rugido_gutural_01', qRugido + 6, 0.25), ev('clima/trovao_continuo_01', qRugido + 12, 0.9, { dur_s: 2.4, inicio_s: 20 }), ev('sintese/transformar_02', qRugido - 30, 0.7)] },
  });

  // SH110 · disparo: por cima do ombro do Runner, o tigre ataca, carga, feixe, impacto
  const qCarga = qImpacto - 16;
  shot('SH110', 'Por cima do ombro: o tigre ataca, a arma carrega e o feixe acerta o peito dele em chuva de faíscas', qAtaque - 6, qImpacto + 32, {
    camera: { lente_mm: 32, foco_m: 8, abertura: 4, dof: false },
    trilhas: acompanhar(qAtaque - 6, qImpacto + 32, (q) => { const f = A[q].t.clone().sub(A[q].r).setY(0).normalize(), l = lado(f); const p = A[q].rc.clone().addScaledVector(f, -1.25).addScaledVector(l, -0.55).add(V([0, 0.08, 0])); return { pos: p, alvo: A[q].tp.clone().lerp(A[q].rp, 0.2) }; }, 3),
    luzes_extras: arena,
    efeitos: [{ tipo: 'feixe', de: qImpacto - 1, ate: qImpacto + 20, carga: 15, origem: 'arma', deslocamento_origem: [0, 0.07, 0.8], destino: 'tigre.peito', cor: '#7ff6ff', largura: 0.06 },
      { tipo: 'faiscas', de: qImpacto, em: 'tigre.peito', n: 220, forca: 7, cor: '#ffc070' }],
    sons: { ambiente: [ev('clima/chuva_forte_01', qAtaque - 6, 0.55, { laco: true, inicio_s: 30 })], eventos: [ev('sintese/rugido_mecha_02', qAtaque - 4, 1.0), ev('sintese/carga_feixe_01', Math.min(qCarga, qImpacto - 27), 0.95), ev('sintese/feixe_tchum_01', qImpacto - 1, 2.2), ev('sintese/feixe_tchum_02', qImpacto - 1, 0.9, { pan: 0.25 }), ev('scifi/laser_grande_02', qImpacto - 1, 0.35), ev('faisca/eletrica_01', qImpacto + 2, 0.9), ev('explosao/grave_01', qImpacto + 1, 0.8), ev('impacto/placa_pesada_03', qImpacto + 4, 0.7)] },
  });

  // SH120 · depois: guindaste sobe, o Runner de pé na chuva, o tigre caído soltando fumaça e faísca
  shot('SH120', 'Depois: o Runner de pé na chuva com a arma ainda quente, o tigre caído soltando fumaça; a câmera sobe, relâmpagos', qImpacto + 22, qImpacto + 118, {
    camera: { lente_mm: 24, foco_m: 9, abertura: 5.6, dof: false },
    trilhas: (() => { const m = A[qImpacto + 40].r.clone().lerp(A[qImpacto + 40].t, 0.5); const l = lado(A[qImpacto + 40].t.clone().sub(A[qImpacto + 40].r).setY(0).normalize()); return [
      { alvo: 'camera', prop: 'pos', camada: 'base', keys: [{ q: qImpacto + 22, v: arr(acima(m.clone().addScaledVector(l, 6.5).add(V([0, 0.9, 0])))) }, { q: qImpacto + 118, v: arr(acima(m.clone().addScaledVector(l, 9.5).add(V([0, 7.5, 0])))), i: 'suave' }] },
      { alvo: 'camera', prop: 'alvo', camada: 'base', keys: [{ q: qImpacto + 22, v: arr(m.clone().add(V([0, 0.9, 0]))) }, { q: qImpacto + 118, v: arr(m.clone().add(V([0, 0.2, 0]))), i: 'suave' }] }]; })(),
    luzes_extras: arena,
    efeitos: [{ tipo: 'fumaca', de: qImpacto + 2, ate: qImpacto + 118, em: 'tigre.peito', n: 60, cor: '#8d959c', escala: 1.3, duracao_s: 3 },
      { tipo: 'faiscas', de: qImpacto + 30, ate: qImpacto + 110, em: 'tigre.peito', n: 120, forca: 3, cor: '#ffb050', duracao_s: 0.8 }],
    sons: { ambiente: [ev('clima/chuva_forte_01', qImpacto + 22, 0.7, { laco: true, inicio_s: 40 })], eventos: [ev('faisca/fios_01', qImpacto + 30, 0.6), ev('respiracao/exausta_01', qImpacto + 26, 0.8, { dur_s: 3.5, inicio_s: 20 }), ev('clima/trovao_continuo_01', qImpacto + 46, 0.9, { dur_s: 3.4, inicio_s: 40 }), ev('faisca/eletrica_01', qImpacto + 70, 0.5)] },
  });

  // ---------------------------------------------------------------- correções do tigre depois do tiro
  const correcoesTigre = [
    { alvo: 'tigre.pescoco1', prop: 'rot', camada: 'correcoes', keys: [{ q: qImpacto, v: [0, 0, 0] }, { q: qImpacto + 6, v: [-18, 0, 0], i: 'saida' }, { q: qImpacto + 26, v: [22, 0, 8], i: 'suave' }] },
    { alvo: 'tigre.cabeca', prop: 'rot', camada: 'correcoes', keys: [{ q: qImpacto, v: [0, 0, 0] }, { q: qImpacto + 6, v: [-14, 0, 0], i: 'saida' }, { q: qImpacto + 30, v: [18, 0, 14], i: 'suave' }] },
  ];

  // ---------------------------------------------------------------- passos (contatos reais dos pés)
  // um pé pousa quando chega ao ponto mais baixo depois de ter subido 4 cm acima da sua altura de apoio
  const contatos = (lista, k) => {
    const alt = (q) => { const p = A[q][lista][k]; return p.y - solo(p.x, p.z); };
    let base = Infinity; for (let q = 0; q <= N; q++) base = Math.min(base, alt(q));
    const out = []; let alto = true;
    for (let q = 1; q < N; q++) {
      const y0 = alt(q - 1), y1 = alt(q), y2 = alt(q + 1);
      if (y1 > base + 0.04) alto = true;
      if (alto && y1 <= y0 && y1 <= y2 && y1 < base + 0.03) { out.push({ q, p: A[q][lista][k] }); alto = false; }
    }
    return out;
  };
  const passosRunner = [0, 1].flatMap((k) => contatos('pes', k));
  const passosTigre = [0, 1, 2, 3].flatMap((k) => contatos('patas', k));
  const camEm = (s, q, prop) => {
    const tr = (s.trilhas || []).find((t) => t.alvo === 'camera' && t.prop === prop); if (!tr) return null;
    const K = tr.keys; if (q <= K[0].q) return V(K[0].v); if (q >= K[K.length - 1].q) return V(K[K.length - 1].v);
    for (let i = 0; i < K.length - 1; i++) if (q < K[i + 1].q) { const u = (q - K[i].q) / (K[i + 1].q - K[i].q); return V(K[i].v).lerp(V(K[i + 1].v), u); }
  };
  const passosDoShot = (s) => {
    const ev2 = [];
    const somar = (lista, nome, base) => lista.filter((c) => c.q >= s.q0 && c.q <= s.q1).forEach((c, i) => {
      const cam = camEm(s, c.q, 'pos'), alvo = camEm(s, c.q, 'alvo'); if (!cam) return;
      const d = cam.distanceTo(c.p), vol = base * clamp01(4 / Math.max(d, 1));
      if (vol < 0.05) return;
      const dir = (alvo || c.p).clone().sub(cam).normalize(), dir2 = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
      const pan = +Math.max(-0.8, Math.min(0.8, c.p.clone().sub(cam).normalize().dot(dir2) * 1.3)).toFixed(2);
      ev2.push(ev(nome(c, i), c.q, +vol.toFixed(2), { pan }));
    });
    somar(passosRunner, (c, i) => (c.q >= qPortico ? 'passo/concreto_0' : 'passo/grama_0') + (1 + (c.q * 7 + i) % 5), 0.6);
    somar(passosTigre, (c, i) => 'sintese/pata_metal_0' + (1 + (c.q * 5 + i) % 6), 1.0);
    return ev2;
  };
  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  // ---------------------------------------------------------------- trilha: onde cada evento cai na montagem
  {
    let t0 = 0; const seq = shots.map((s) => { const it = { s, t0 }; t0 += s.q1 - s.q0 + 1; return it; });
    const tDe = (q) => { const it = seq.find((x) => q >= x.s.q0 && q <= x.s.q1) || seq.reduce((m, x) => (Math.abs(x.s.q0 - q) < Math.abs(m.s.q0 - q) ? x : m)); return +((it.t0 + Math.max(0, q - it.s.q0)) / FPS).toFixed(3); };
    const cues = { total_s: +(t0 / FPS).toFixed(3), galope: tDe(qGalope), portico: tDe(qPortico), pega: tDe(qPega), rugido: tDe(qRugido + 4), ataque: tDe(qAtaque), impacto: tDe(qImpacto - 1) };
    if (salvar) await api.escrever('audio/cues_trilha.json', cues);
    log('cues da trilha: ' + JSON.stringify(cues));
  }

  // ---------------------------------------------------------------- grava
  const saida = [];
  for (const s of shots) {
    const usaArena = (s.luzes_extras || []).some((l) => l.nome.startsWith('refletor'));
    const doc = {
      id: s.id, episodio: 'EP01', descricao: s.descricao, quadros: [s.q0, s.q1], portao: 'layout',
      assets, luz: { rig: usaArena ? 'luzes/tempestade_noite' : 'luzes/tempestade', modo: 'realtime' }, render: { motor: 'raster', preset: 'Raster Alto' },
      camadas: { base: { mudo: false }, procedural: { mudo: false }, correcoes: { mudo: false } },
      // na arena a tempestade fecha o céu: o ambiente escurece para os refletores, neons e relâmpagos desenharem a cena
      camera: s.camera, ambiente: usaArena ? { ...ambienteBase, ceu: ceuNoite, nevoa: { densidade: 0.0019, cor: '#262b31' } } : ambienteBase,
      trilhas: [...s.trilhas, ...correcoesTigre], procedurais, efeitos: s.efeitos || [], luzes_extras: s.luzes_extras || [],
      sons: s.sons ? { ...s.sons, eventos: [...(s.sons.eventos || []), ...passosDoShot(s)] } : { eventos: passosDoShot(s) }, marcadores: [], overrides: [], pos: graduacao(usaArena ? { bloom: 0.85, contraste: 1.24, saturacao: 0.85, sombras: [0, 0.01, 0.035], vinheta: 0.62 } : {}),
      gerado_por: 'ferramentas/decupagem-cacada.js',
    };
    saida.push(doc);
    if (salvar) await api.escrever(`episodios/EP01/${s.id}.json`, doc);
  }
  const total = shots.reduce((t, s) => t + (s.q1 - s.q0 + 1), 0);
  log(`${shots.length} shots, ${total} quadros (${(total / FPS).toFixed(1)} s)`);
  return { shots: saida, eventos: { qPega, qPronto, qPortico, qGalope, qRugido, qAtaque, qImpacto }, total };
}

// ------------------------------------------------------------------ utilidades de cena
async function carregar(e, shot) {
  e.estado.shot = JSON.parse(JSON.stringify(shot));
  await e.ctx.montarCena?.();
  await new Promise((r) => setTimeout(r, 50));
}
function amostrarQuadro(cena, q) { cena.irQuadro(q); }
function pos(cena, nome, osso) {
  const inst = cena.instancias.get(nome); if (!inst) return null;
  const o = osso ? inst.ossos?.get(osso) : inst.raiz; if (!o) return null;
  o.updateWorldMatrix(true, false);
  return o.getWorldPosition(new o.position.constructor());
}
