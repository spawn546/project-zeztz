// Decupagem do RED PROTOCOL (EP01). Roda DENTRO do estúdio, com a cena carregada:
//   POST /api/espelho {"acao":"ferramenta","valor":"decupagem-red"}  e depois  {"acao":"ferramenta_estado"}
//
// Mesma estrutura da Caçada: uma coreografia mestre (quadros absolutos a 30 fps) move o Operator, o fuzil e os
// drones; cada shot é uma janela dela com câmera própria, calculada das posições REAIS amostradas quadro a quadro.
// Esboço, mapa e câmeras: PRODUCAO.md ("Esboço do minuto 1"). Por ora gera o minuto 1 (SH010 a SH050).

const FPS = 30;
const N = 1860; // minuto 1: 0:00 a 1:02

// ------------------------------------------------------------------ marcos do mapa (x, y, z)
const OP = [-3.2, 27.5];                  // onde o Operator espera (caminho de pedra, saída da ponte)
const CAMINHO_OP = [OP, [-2.4, 25], [-0.9, 22.4], [0.2, 19.6], [0.3, 16.6], [0.1, 13.4]]; // até dentro da boca do subsolo
const MIRA = [0.4, 1.7, 6];               // prontidão: cano para a arena
const Q_ANDA = 1500;                       // começa a andar (SH050)
const Q_ERGUE = 1215;
const TORCER = -40;                      // ergue o fuzil (SH040)

const rad = (g) => (g * Math.PI) / 180;
const suave = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export async function gerar({ THREE, estudio, api, salvar = true, log = console.log }) {
  const e = estudio, cena = e.cena;
  const V = (a) => new THREE.Vector3(...a);
  const arr = (v) => v.toArray().map((x) => +x.toFixed(3));

  // ---------------------------------------------------------------- drones (keys absolutas, iguais em todos os shots)
  // scouts: voo rápido e errático em volta das estruturas; sentinel: vigia o portal, balanço lento
  const voo = (nome, f, passo = 5) => {
    const P = [], R = [];
    for (let q = 0; q <= N; q += passo) {
      const p = f(q), p2 = f(q + 2), d = p2.clone().sub(p);
      const yaw = Math.atan2(d.x, d.z) * 180 / Math.PI, incl = Math.max(-25, Math.min(25, -d.y * 40));
      P.push({ q, v: arr(p), i: 'linear' }); R.push({ q, v: [+incl.toFixed(1), +yaw.toFixed(1), +(Math.sin(q * 0.21) * 8).toFixed(1)], i: 'linear' });
    }
    return [{ alvo: nome, prop: 'pos', camada: 'base', keys: P }, { alvo: nome, prop: 'rot', camada: 'base', keys: R }];
  };
  const tremor = (q, s) => V([Math.sin(q * 0.37 + s) * 0.6 + Math.sin(q * 1.3 + s * 2) * 0.15, Math.sin(q * 0.29 + s) * 0.5, Math.cos(q * 0.41 + s) * 0.6]);
  const orbita = (cx, cz, r, y, w, fase) => (q) => V([cx + Math.cos(q * w + fase) * r, y + Math.sin(q * w * 2.3 + fase) * 2.5, cz + Math.sin(q * w + fase) * r]).add(tremor(q, fase * 3));
  // scout_3 cruza rente à lente no SH020: a rota é recalculada depois que a câmera do SH020 existe
  let cruzamento = null;
  const scout3 = (q) => (cruzamento && q >= cruzamento.q0 - 40 && q <= cruzamento.q0 + 40
    ? cruzamento.a.clone().lerp(cruzamento.b, (q - (cruzamento.q0 - 40)) / 80)
    : orbita(-30, 12, 22, 16, 0.006, 4)(q));

  // ---------------------------------------------------------------- câmera do SH020 (mergulho pelo arco partido)
  // definida antes da mestre porque a rota do scout_3 depende dela
  const mergulho = new THREE.CatmullRomCurve3([
    V([2, 19, -40]), V([1, 14, -20]), V([0.2, 10.6, -4]), V([0, 10, 4]), V([-0.6, 9.2, 14]),
    V([-1.6, 6.8, 21]), V([-2.6, 2.6, 25.2]), V([-3.0, 0.55, 26.4]),
  ], false, 'centripetal');
  const s20 = (u) => 1 - Math.pow(1 - u, 1.6); // acelera no começo e pousa devagar nas botas
  {
    const q0 = 640, u = s20((q0 - 420) / 329), c = mergulho.getPointAt(u), t = mergulho.getTangentAt(u);
    const lado = new THREE.Vector3(-t.z, 0, t.x).normalize(), frente = c.clone().addScaledVector(t, 2.2);
    cruzamento = { q0, a: frente.clone().addScaledVector(lado, -14).add(V([0, 0.6, 0])), b: frente.clone().addScaledVector(lado, 14).add(V([0, -0.4, 0])) };
  }

  const dronesTrilhas = [
    ...voo('scout_1', orbita(0, 0, 26, 15, 0.011, 0)),
    ...voo('scout_2', orbita(6, -30, 18, 20, 0.009, 2)),
    ...voo('scout_3', scout3, 2),
    ...voo('sentinel', (q) => V([6 + Math.sin(q * 0.01) * 1.5, 14 + Math.sin(q * 0.025) * 0.5, -40 + Math.cos(q * 0.01) * 1.5]), 10),
  ];

  // ---------------------------------------------------------------- mestre
  const assets = [
    { nome: 'arena', ref: 'cenarios/arena', versao: 3 },
    { nome: 'operator', ref: 'personagens/haze-operator', pos: [OP[0], 0, OP[1]], rot: [0, 180, 0] },
    { nome: 'rifle', ref: 'props/rifle', pos: [OP[0] + 0.2, 1, OP[1] - 0.3] },
    { nome: 'scout_1', ref: 'props/drone_scout' }, { nome: 'scout_2', ref: 'props/drone_scout' }, { nome: 'scout_3', ref: 'props/drone_scout' },
    { nome: 'sentinel', ref: 'props/drone_sentinel' },
  ];
  const procedurais = [
    { tipo: 'marcha', alvo: 'operator', de: 0, ate: N, caminho: CAMINHO_OP, velocidade: [[0, 0], [Q_ANDA, 0], [Q_ANDA + 24, 1.05], [N, 1.05]],
      andaduras: [[0, 'parado'], [Q_ANDA, 'andar']], transicao: 16, ajustes: { andar: { passada: 0.7, bracos: 4 } } },
    // brisa: respiro lento no peito; atenção: cabeça inclina para o lado do som (SH030)
    { tipo: 'respirar', alvo: 'operator', de: 0, ate: N },
    // postura de tiro medida na foto de referência (referencias/movimento/empunhadura-mira-perfil.webp):
    // tronco inclinado à frente, ombro esquerdo adiantado, cabeça baixa com o rosto na coronha
    { tipo: 'postura', alvo: 'operator', chaves: [[0, { curvar: 8, torcer: TORCER * 0.75 }], [Q_ERGUE, { curvar: 8, torcer: TORCER * 0.75 }],
      [Q_ERGUE + 52, { curvar: 18, torcer: TORCER, cabeca: 24, rolar: 8 }], [N, { curvar: 18, torcer: TORCER, cabeca: 24, rolar: 8 }]] },
    // coronha no ombro direito (0,38 m da coronha à empunhadura no rifle.json): baixa = cano 35° para baixo cruzando o corpo; mira = coronha no bolso do ombro
    { tipo: 'empunhar', alvo: 'rifle', dono: 'operator', de: 0, subir: 1, coronha: 0.31, baixa: { inclinar: 35, cruzar: 22, baixo: 0.06, frente: 0.03, lado: -0.04 }, mira: { frente: 0.02, alto: -0.02, lado: -0.03 },
      mirar: MIRA, mirar_de: Q_ERGUE, mirar_entrada: 52 },
    { tipo: 'alcancar', alvo: 'operator', cadeia: 'braco_dir', objeto: 'rifle', deslocamento: [0, -0.03, 0], de: 0, ate: N, entrada: 1 },
    { tipo: 'alcancar', alvo: 'operator', cadeia: 'braco_esq', objeto: 'rifle', deslocamento: [0, 0.02, 0.36], de: 0, ate: N, entrada: 1 },
  ];
  const cabecaAtencao = [{ alvo: 'operator.cabeca', prop: 'rot', camada: 'correcoes', keys: [
    { q: 0, v: [0, 0, 0] }, { q: 1030, v: [0, 0, 0] }, { q: 1052, v: [-4, 14, 9], i: 'saida' }, { q: 1110, v: [-4, 16, 10] }, { q: 1200, v: [0, 4, 2], i: 'suave' }, { q: N, v: [0, 0, 0], i: 'suave' }] }];
  const lerJson = async (c) => { const x = await api.ler(c); return typeof x === 'string' ? JSON.parse(x) : x; };
  const ambiente = await (async () => { try { return (await lerJson('episodios/EP01/SH010.json')).ambiente; } catch { return null; } })() || e.estado.shot?.ambiente || {};
  const luzesArena = (await lerJson('biblioteca/luzes/arena_central.json')).luzes;
  const M = { id: 'MESTRE', episodio: 'EP01', quadros: [0, N], assets, luz: { rig: 'luzes/entardecer', modo: 'realtime' }, ambiente, trilhas: [...dronesTrilhas, ...cabecaAtencao], procedurais };
  await carregar(e, M);

  // ---------------------------------------------------------------- amostras
  const A = [];
  for (let q = 0; q <= N; q++) {
    cena.irQuadro(q);
    A[q] = { r: pos(cena, 'operator'), cab: pos(cena, 'operator', 'cabeca'), peito: pos(cena, 'operator', 'peito'), pe: pos(cena, 'operator', 'pe_dir'), arma: pos(cena, 'rifle') };
  }
  const solo = (x, z) => (cena.solo ? cena.solo(x, z) : 0);
  const acima = (p, min = 0.18) => { const g = solo(p.x, p.z); if (p.y < g + min) p.y = g + min; return p; };
  const frente = (q) => { const a = A[Math.max(0, q - 6)].r, b = A[Math.min(N, q + 6)].r; const d = b.clone().sub(a); d.y = 0; return d.lengthSq() < 1e-6 ? V([0, 0, -1]) : d.normalize(); };
  const acompanhar = (q0, q1, f, passo = 3) => {
    const P = [], Al = [];
    for (let q = q0; ; q += passo) { const qq = Math.min(q, q1); const { pos: p, alvo } = f(qq); P.push({ q: qq, v: arr(acima(p)), i: 'linear' }); Al.push({ q: qq, v: arr(alvo), i: 'linear' }); if (qq === q1) break; }
    return [{ alvo: 'camera', prop: 'pos', camada: 'base', keys: P }, { alvo: 'camera', prop: 'alvo', camada: 'base', keys: Al }];
  };

  // ---------------------------------------------------------------- shots
  const shots = [];
  // câmera de drone: graduação, lente, tremor de gimbal, ruído e o overlay salvo em vfx/overlays (gerar-overlays.py)
  const VFX_DRONE = (q0) => ({ preset: 'drone', overlay: 'vfx/overlays/drone-recon.png', tremor: { amp: 0.003, freq: 0.7, rot: 0.3 }, ruido: 0.035, hud: { tipo: 'drone_recon', inicio_s: q0 / FPS } });
  const shot = (id, descricao, q0, q1, cfg) => shots.push({ id, descricao, q0, q1, ...cfg });

  // SH010 · ESTABLISHING: drone muito alto, descida lenta em arco; termina mirando o vão entre as ruínas
  const sobrevoo = new THREE.CatmullRomCurve3([V([-95, 92, 118]), V([-78, 70, 98]), V([-55, 46, 72]), V([-34, 30, 52]), V([-22, 22, 44])], false, 'centripetal');
  const alvo10 = new THREE.CatmullRomCurve3([V([0, 4, -20]), V([-2, 6, -10]), V([-3, 6, 4]), V([-3, 3, 18]), V([-3, 1.5, 26])], false, 'centripetal');
  shot('SH010', 'Establishing: drone alto descendo devagar sobre a arena; portal, ruínas, estrutura central, lago, vegetação e luzes; scouts como silhuetas; termina mirando o vão entre as ruínas', 0, 419, {
    camera: { lente_mm: 24, foco_m: 60, abertura: 8, dof: false },
    vfx: VFX_DRONE(0),
    trilhas: acompanhar(0, 419, (q) => { const u = suave(q / 419) * 0.85 + (q / 419) * 0.15; return { pos: sobrevoo.getPointAt(u), alvo: alvo10.getPointAt(u) }; }, 6),
  });

  // SH020 · ENTRY THROUGH THE RUINS: mergulho pelo arco partido, entre as pedras suspensas, por cima da gema e da muralha sul
  shot('SH020', 'Mergulho de drone: atravessa o arco partido entre as pedras suspensas, passa sobre a gema e desce pela muralha sul; um scout cruza rente à lente; termina nas botas do Operator', 420, 749, {
    camera: { lente_mm: 18, foco_m: 6, abertura: 5.6, dof: false },
    trilhas: acompanhar(420, 749, (q) => {
      const u = s20((q - 420) / 329), p = mergulho.getPointAt(u), t = mergulho.getTangentAt(u);
      // olha adiante na rota e, no fim, para as botas
      const adiante = p.clone().addScaledVector(t, 8), botas = A[q].pe.clone().add(V([0, 0.05, 0]));
      const w = suave((u - 0.72) / 0.25);
      return { pos: p, alvo: adiante.lerp(botas, w) };
    }, 2),
  });

  // SH030 · THE OPERATOR: câmera baixa à frente dele sobe das botas ao visor; o visor reflete o portal atrás da câmera
  shot('SH030', 'Close low angle: das botas ao visor, subindo pelas pernas, equipamento, jaqueta e correias; imóvel; brisa na roupa; inclina a cabeça percebendo movimento', 750, 1109, {
    camera: { lente_mm: 35, foco_m: 1.2, abertura: 2, dof: true },
    trilhas: acompanhar(750, 1109, (q) => {
      const u = suave((q - 750) / 300), f = frente(q), r = A[q].r, cab = A[q].cab;
      const baixo = r.clone().addScaledVector(f, 1.05).add(V([0.25, 0.22, 0])), alto = r.clone().addScaledVector(f, 0.95).add(V([0.18, cab.y - r.y - 0.12, 0]));
      const alvoBaixo = r.clone().add(V([0, 0.12, 0])), alvoAlto = cab.clone().add(V([0, 0.02, 0]));
      return { pos: baixo.lerp(alto, u), alvo: alvoBaixo.lerp(alvoAlto, Math.min(1, u * 1.08)) };
    }, 3),
  });

  // SH040 · WEAPON REVEAL (v2): plano médio em 3/4 de frente. Começa nas mãos e no fuzil na guarda baixa
  // (1,5 m, nada encosta na lente) e abre para cintura-para-cima enquanto ele ergue a arma, sempre com o
  // corpo, o fuzil e o rosto no quadro. A versão macro (85 mm a 0,4 m) não deixava ver nada.
  shot('SH040', 'Weapon reveal: plano médio em 3/4; detalhe das mãos e do fuzil na guarda baixa, abre enquanto o Operator ergue a arma com peso até a prontidão', 1110, 1469, {
    camera: { lente_mm: 40, foco_m: 2.2, abertura: 2.8, dof: true },
    trilhas: acompanhar(1110, 1469, (q) => {
      const t = (q - 1110) / 359, f = frente(q), lado = V([-f.z, 0, f.x]), peito = A[q].peito, arma = A[q].arma;
      const abre = suave((t - 0.12) / 0.55), orb = suave(t) * 0.35;
      const dist = 1.5 + abre * 1.45;
      // lado direito (ombro da arma), de 3/4 de frente (72°) até quase perfil (100°): o cano nunca aponta para a lente
      const th = 0.95 + orb * 0.8, dir = f.clone().multiplyScalar(Math.cos(th)).addScaledVector(lado, Math.sin(th)).normalize();
      const p = peito.clone().addScaledVector(dir, dist).add(V([0, -0.25 + abre * 0.32, 0]));
      const alvo = arma.clone().lerp(peito.clone().add(V([0, 0.12, 0])), 0.35 + abre * 0.55);
      return { pos: p, alvo };
    }, 3),
  });

  // SH050 · MOVEMENT INTO THE ARENA: sobre o ombro direito; caminho de pedra até a boca do subsolo, passando sob o lintel
  shot('SH050', 'Sobre o ombro: caminha em direção à arena pelo caminho de pedra, botas na grama, poeira; atravessa a boca destruída do subsolo; câmera corrige de leve para manter o centro', 1470, 1859, {
    camera: { lente_mm: 28, foco_m: 2, abertura: 2.8, dof: true },
    trilhas: acompanhar(1470, 1859, (q) => {
      const f = frente(q), lado = V([-f.z, 0, f.x]), cab = A[q].cab;
      const p = cab.clone().addScaledVector(f, -1.55).addScaledVector(lado, -0.5).add(V([0, 0.08 + Math.sin(q * 0.21) * 0.012, 0]));
      return { pos: p, alvo: cab.clone().addScaledVector(f, 7).add(V([0, -0.35, 0])) };
    }, 3),
  });

  // ---------------------------------------------------------------- grava
  const pos0 = { bloom: 0.7, bloom_raio: 0.55, bloom_limiar: 0.7, contraste: 1.2, saturacao: 1.12, temperatura: 0.05, sombras: [0.02, 0, 0.05], vinheta: 0.38, grao: 0.03 };
  const saida = [];
  for (const s of shots) {
    const doc = {
      id: s.id, episodio: 'EP01', descricao: s.descricao, quadros: [s.q0, s.q1], portao: 'layout',
      assets, luz: { rig: 'luzes/entardecer', modo: 'realtime' }, render: { motor: 'raster', preset: 'Raster Alto' },
      camadas: { base: { mudo: false }, procedural: { mudo: false }, correcoes: { mudo: false } },
      camera: s.camera, ambiente, trilhas: [...s.trilhas, ...dronesTrilhas, ...cabecaAtencao], procedurais,
      ...(s.vfx ? { vfx: s.vfx } : {}), efeitos: s.efeitos || [], luzes_extras: luzesArena, sons: s.sons || { eventos: [] }, marcadores: [], overrides: [], pos: { ...pos0, ...(s.pos || {}) },
      gerado_por: 'ferramentas/decupagem-red.js',
    };
    // fuzil editado à mão (assar-arma.js): mantém as chaves do usuário e o empunhar desligado
    const antigo = await lerJson(`episodios/EP01/${s.id}.json`).catch(() => null);
    if (antigo?.arma_manual) {
      doc.arma_manual = true;
      doc.trilhas = [...doc.trilhas.filter((t) => t.alvo !== 'rifle'), ...antigo.trilhas.filter((t) => t.alvo === 'rifle')];
      doc.procedurais = doc.procedurais.map((p) => (p.tipo === 'empunhar' ? { ...p, mudo: true } : p));
    }
    if (antigo?.bracos_manuais) {
      doc.bracos_manuais = true;
      const meus = (t) => /^operator\.(ombro|braco|antebraco|mao)_/.test(t.alvo) && t.camada === 'base';
      doc.trilhas = [...doc.trilhas.filter((t) => !meus(t)), ...antigo.trilhas.filter(meus)];
      doc.procedurais = doc.procedurais.map((p) => (p.tipo === 'alcancar' ? { ...p, mudo: true } : p));
    }
    saida.push(doc);
    if (salvar) await api.escrever(`episodios/EP01/${s.id}.json`, doc);
  }
  const total = shots.reduce((t, s) => t + (s.q1 - s.q0 + 1), 0);
  log(`${shots.length} shots, ${total} quadros (${(total / FPS).toFixed(2)} s)`);
  return { total, segundos: total / FPS, shots: saida.map((s) => s.id) };
}

// ------------------------------------------------------------------ utilidades de cena
async function carregar(e, shot) {
  e.estado.shot = JSON.parse(JSON.stringify(shot));
  await e.ctx.montarCena?.();
  await new Promise((r) => setTimeout(r, 50));
}
function pos(cena, nome, osso) {
  const inst = cena.instancias.get(nome); if (!inst) return null;
  const o = osso ? inst.ossos?.get(osso) : inst.raiz; if (!o) return null;
  o.updateWorldMatrix(true, false);
  return o.getWorldPosition(new o.position.constructor());
}
