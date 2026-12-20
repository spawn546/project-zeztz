// Avaliação determinística do shot no quadro q: camadas Base → Procedural → Correções.
// Mesmo quadro, mesmo resultado: o render final e o preview sempre batem.
import * as THREE from 'three';
import { marcha, alcancar, aplicarLimites, novaAvaliacao, mundoDe, cadeiasDe, ikPolo, poloMundo, orientarMundo } from './ossos.js';

const suaveP = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

const rad = THREE.MathUtils.degToRad;
export const CAMADAS = ['base', 'procedural', 'correcoes'];
export const ROTULO_CAMADA = { base: 'Base', procedural: 'Procedural', correcoes: 'Correções' };

export const INTERPOLACOES = {
  linear: (t) => t,
  suave: (t) => t * t * (3 - 2 * t),
  entrada: (t) => t * t,
  saida: (t) => 1 - (1 - t) * (1 - t),
  degrau: () => 0,
};

/** Valor da trilha no quadro q (keys ordenadas por q). A interpolação vale para o trecho que chega na key. */
export function avaliarTrilha(keys, q) {
  if (!keys.length) return null;
  if (q <= keys[0].q) return keys[0].v;
  const ult = keys[keys.length - 1];
  if (q >= ult.q) return ult.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (q >= a.q && q <= b.q) {
      const f = INTERPOLACOES[b.i || 'linear'] || INTERPOLACOES.linear;
      const t = f((q - a.q) / (b.q - a.q || 1));
      return Array.isArray(a.v) ? a.v.map((x, k) => x + (b.v[k] - x) * t) : a.v + (b.v - a.v) * t;
    }
  }
  return ult.v;
}

function rampa(q, de, ate, entrada = 8) {
  if (q < de || q > ate) return 0;
  return Math.min(1, (q - de) / entrada, (ate - q) / entrada);
}

/** Procedurais: ciclos parametrizados aplicados por cima da base. */
const PROCEDURAIS = {
  andar(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, 8);
    if (!peso || !alvo.ossos) return;
    const fase = ((q - p.de) / (p.ciclo || 24)) * Math.PI * 2;
    const s = Math.sin(fase), c = Math.cos(fase);
    const o = alvo.ossos;
    const add = (n, x = 0, y = 0, z = 0) => { const b = o.get(n); if (b) { b.rotation.x += rad(x) * peso; b.rotation.y += rad(y) * peso; b.rotation.z += rad(z) * peso; } };
    add('coxa_esq', -s * p.passada); add('coxa_dir', s * p.passada);
    add('canela_esq', Math.max(0, c) * p.passada * 1.1); add('canela_dir', Math.max(0, -c) * p.passada * 1.1);
    add('pe_esq', s * 8); add('pe_dir', -s * 8);
    add('braco_esq', s * p.balanco); add('braco_dir', -s * p.balanco);
    add('antebraco_esq', -Math.abs(s) * p.balanco * 0.4); add('antebraco_dir', -Math.abs(s) * p.balanco * 0.4);
    add('coluna', 0, s * 4, 0);
    const quadril = o.get('quadril');
    if (quadril) quadril.position.y = alvo.quadrilY + Math.abs(Math.cos(fase)) * (p.quique || 0) * peso;
  },
  respirar(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, 1);
    const b = alvo.ossos?.get('peito');
    if (b && peso) b.rotation.x += rad(Math.sin((q / (p.periodo || 60)) * Math.PI * 2) * (p.amplitude || 2)) * peso;
  },
  olhar_para(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, p.entrada || 12) * (p.peso ?? 1);
    const b = alvo.ossos?.get(p.osso || 'cabeca');
    if (!b || !peso) return;
    b.parent.updateMatrixWorld(true);
    const pos = b.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(...p.ponto).sub(pos).normalize();
    const invPai = new THREE.Quaternion().copy(b.parent.getWorldQuaternion(new THREE.Quaternion())).invert();
    dir.applyQuaternion(invPai);
    const alvoQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    // limita a 70° para não quebrar o pescoço
    const ang = 2 * Math.acos(Math.min(1, Math.abs(alvoQ.w)));
    if (ang > rad(70)) alvoQ.slerp(new THREE.Quaternion(), 1 - rad(70) / ang);
    b.quaternion.slerp(b.quaternion.clone().multiply(alvoQ), peso);
  },
};

const suaviza = (t) => t * t * (3 - 2 * t);
const somar = (o, peso) => (n, x = 0, y = 0, z = 0) => { const b = o.get(n); if (b) { b.rotation.x += rad(x) * peso; b.rotation.y += rad(y) * peso; b.rotation.z += rad(z) * peso; } };

/**
 * IK de dois ossos (coxa → canela → pé) no plano sagital: põe o tornozelo no ponto pedido
 * (em coordenadas de mundo) dobrando o joelho para a frente, e deixa o pé paralelo ao chão.
 */
export function ikPerna(ossos, lado, alvoMundo, peso = 1) {
  const coxa = ossos.get(`coxa_${lado}`), canela = ossos.get(`canela_${lado}`), pe = ossos.get(`pe_${lado}`);
  if (!coxa || !canela || !pe || peso <= 0) return;
  const L1 = canela.position.length(), L2 = pe.position.length();
  coxa.parent.updateMatrixWorld(true);
  const H = coxa.getWorldPosition(new THREE.Vector3());
  const v = alvoMundo.clone().sub(H);
  const inv = coxa.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  v.applyQuaternion(inv);
  const d = Math.min(Math.hypot(v.y, v.z), L1 + L2 - 1e-4);
  const joelho = Math.acos(THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
  const alfa = Math.acos(THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const base = Math.atan2(v.z, -v.y);
  const rCoxa = -(base + alfa), rCanela = Math.PI - joelho;
  coxa.rotation.x += (rCoxa - coxa.rotation.x) * peso;
  canela.rotation.x += (rCanela - canela.rotation.x) * peso;
  pe.rotation.x += (-(coxa.rotation.x + canela.rotation.x) - pe.rotation.x) * peso;
}

/** Baixa o quadril em `descida` metros mantendo os pés onde estavam (IK nas duas pernas). */
function descerComPesPlantados(alvo, descida, peso = 1) {
  const o = alvo.ossos, quadril = o.get('quadril');
  if (!quadril) return;
  alvo.raiz.updateMatrixWorld(true);
  const pes = ['esq', 'dir'].map((l) => o.get(`pe_${l}`)?.getWorldPosition(new THREE.Vector3()));
  quadril.position.y -= descida;
  ['esq', 'dir'].forEach((l, i) => pes[i] && ikPerna(o, l, pes[i], peso));
}

const comprimentoPerna = (o) => (o.get('canela_esq')?.position.length() || 0.2) + (o.get('pe_esq')?.position.length() || 0.2);

Object.assign(PROCEDURAIS, {
  /** Locomoção genérica por papéis de cadeia (Módulo Ossos): caminho, andaduras, pés travados, mancar, molas. */
  marcha,
  /** IK de braço até um ponto ou objeto. */
  alcancar,

  /**
   * Prender: a instância (alvo) passa a seguir um osso de outra (em: "inst.osso") a partir de `de`.
   * deslocamento em metros no espaço do osso; mirar: "inst" | "inst.osso" | [x,y,z] aponta o +Z do
   * objeto para lá (arma). Antes de `de` o objeto fica onde a base o pôs.
   */
  prender(p, q, alvo, instancias) {
    if (q < (p.de ?? 0) || (p.ate != null && q > p.ate)) return;
    const [n, os] = (p.em || '').split('.');
    const dono = instancias?.get(n); if (!dono) return;
    const osso = os ? dono.ossos?.get(os) : dono.raiz; if (!osso) return;
    dono.raiz.updateMatrixWorld(true);
    const pos = osso.localToWorld(new THREE.Vector3(...(p.deslocamento || [0, 0, 0])));
    const r = alvo.raiz;
    const up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4();
    // empunhar: o objeto segue o antebraço (cano na linha do braço), como quem carrega a arma
    let qMao;
    if (p.rot) qMao = osso.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.rot.map(rad))));
    else {
      const cotovelo = (osso.parent?.isBone ? osso.parent : osso).getWorldPosition(new THREE.Vector3());
      const linha = pos.clone().sub(cotovelo); if (linha.lengthSq() < 1e-6) linha.set(0, 0, 1);
      qMao = new THREE.Quaternion().setFromRotationMatrix(m.lookAt(pos.clone().add(linha), pos, up));
    }
    // mirar: só quando o alvo está à frente do corpo de quem segura (alvo atrás: o cano atravessaria o tronco)
    let qFinal = qMao;
    const mira = mundoDe(p.mirar, instancias);
    if (mira) {
      const frente = new THREE.Vector3(0, 0, 1).applyQuaternion(dono.raiz.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
      const dirH = mira.clone().sub(pos).setY(0).normalize();
      const w = suaveP((frente.dot(dirH) - 0.2) / 0.5) * suaveP((q - (p.mirar_de ?? p.de ?? 0)) / (p.mirar_entrada ?? 10));
      if (w > 0) qFinal = qMao.clone().slerp(new THREE.Quaternion().setFromRotationMatrix(m.lookAt(mira, pos, up)), w);
    }
    // pegar: sai da pose onde a base o deixou (na caixa) e vai para a mão em `entrada` quadros, sem estalo
    const wPega = suaveP((q - (p.de ?? 0) + 1) / (p.entrada ?? 6));
    if (wPega < 1) { r.position.lerp(pos, wPega); r.quaternion.slerp(qFinal, wPega); }
    else { r.position.copy(pos); r.quaternion.copy(qFinal); }
    r.updateMatrixWorld(true);
  },

  /**
   * Postura: curva o tronco para a frente e desce o quadril com os pés plantados, por chaves
   * [[q, { curvar: graus, descer: metros, torcer: graus, cabeca: graus, rolar: graus }]] com transição suave. Para pegar algo baixo,
   * olhar no chão, recuperar o fôlego. Roda depois da marcha.
   */
  postura(p, q, alvo) {
    const ks = p.chaves || []; if (!ks.length || !alvo.ossos) return;
    if (q < ks[0][0] || q > ks.at(-1)[0]) return; // fora das chaves: postura neutra (feche com zeros)
    let i = 0; while (i < ks.length - 2 && q > ks[i + 1][0]) i++;
    const [q0, a] = ks[i], [q1, b] = ks[Math.min(i + 1, ks.length - 1)];
    const t = suaveP((q - q0) / (q1 - q0 || 1));
    const v = (k) => (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * t;
    const curvar = v('curvar'), descer = v('descer'), torcer = v('torcer');
    const add = somar(alvo.ossos, 1);
    // curvatura dividida pela coluna (lombar dobra mais que o peito), cabeça compensa metade
    add('coluna', curvar * 0.6, torcer * 0.5); add('peito', curvar * 0.4, torcer * 0.5); add('cabeca', -curvar * 0.25);
    // cabeça: baixar (graus, + para baixo) e rolar (encostar o rosto na coronha)
    if (v('cabeca') || v('rolar')) add('cabeca', v('cabeca'), -torcer * 0.4 * (v('cabeca') ? 1 : 0), v('rolar'));
    if (descer) descerComPesPlantados(alvo, descer);
  },

  /**
   * Empunhar: a arma é animada no espaço do corpo de quem a pega (as mãos a seguem por IK, nunca o
   * contrário). Fases: na caixa (pose da base) → sobe em arco em `subir` quadros até a guarda baixa
   * (cano à frente e para baixo, cruzando o corpo) → mira no alvo quando o corpo o encara.
   * p: { dono, de, subir, arco, baixa: { frente, baixo, lado, inclinar, cruzar }, mirar, mirar_de,
   *      mirar_entrada, mira: { frente, alto, lado }, coronha: metros da coronha até a origem (empunhadura) }
   * Com `coronha`, as poses são montadas pela CORONHA apoiada no ombro (como se segura um fuzil de verdade):
   * baixa/mira dão a posição da coronha relativa ao peito, e a empunhadura fica `coronha` metros à frente
   * dela na linha do cano. Sem `coronha`, vale o modo antigo (posição da empunhadura).
   */
  empunhar(p, q, alvo, instancias) {
    if (q < (p.de ?? 0)) return;
    const dono = instancias?.get(p.dono); if (!dono) return;
    dono.raiz.updateMatrixWorld(true);
    const V = () => new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4();
    // com `coronha`, as posições partem da junta do ombro direito (acompanha o tronco girado na postura de tiro)
    const peito = ((p.coronha && dono.ossos?.get(p.ombro || 'braco_dir')) || dono.ossos?.get('peito') || dono.raiz).getWorldPosition(V());
    const frente = new THREE.Vector3(0, 0, 1).applyQuaternion(dono.raiz.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const direita = new THREE.Vector3(-frente.z, 0, frente.x);
    // guarda baixa
    const b = { frente: 0.32, baixo: 0.26, lado: 0.07, inclinar: 32, cruzar: 18, ...(p.baixa || {}) };
    const dirB = frente.clone().applyAxisAngle(up, rad(b.cruzar)).multiplyScalar(Math.cos(rad(b.inclinar))).addScaledVector(up, -Math.sin(rad(b.inclinar))).normalize();
    const posB = peito.clone().addScaledVector(frente, b.frente).addScaledVector(up, -b.baixo).addScaledVector(direita, b.lado);
    if (p.coronha) posB.addScaledVector(dirB, p.coronha);
    const quatB = new THREE.Quaternion().setFromRotationMatrix(m.lookAt(posB.clone().add(dirB), posB, up));
    let pos = posB, quat = quatB;
    // mira: sobe do quadril ao ombro quando o alvo está à frente do corpo
    const alvoM = mundoDe(p.mirar, instancias);
    if (alvoM) {
      const a = { frente: 0.34, alto: 0.05, lado: 0.11, ...(p.mira || {}) };
      const dirH = alvoM.clone().sub(peito).setY(0).normalize();
      const w = suaveP((frente.dot(dirH) - 0.25) / 0.5) * suaveP((q - (p.mirar_de ?? p.de)) / (p.mirar_entrada ?? 18));
      if (w > 0) {
        const posA = peito.clone().addScaledVector(up, a.alto).addScaledVector(direita, a.lado).addScaledVector(dirH, a.frente);
        if (p.coronha) posA.addScaledVector(alvoM.clone().sub(posA).normalize(), p.coronha);
        const quatA = new THREE.Quaternion().setFromRotationMatrix(m.lookAt(alvoM, posA, up));
        pos = posB.clone().lerp(posA, w); quat = quatB.clone().slerp(quatA, w);
      }
    }
    // tirar da caixa: da pose da base até a guarda, em arco (sobe e vem para o corpo)
    const t = suaveP((q - p.de) / (p.subir ?? 14));
    const r = alvo.raiz;
    if (t < 1) {
      const p0 = r.position.clone(), q0 = r.quaternion.clone();
      r.position.copy(p0.lerp(pos, t)).addScaledVector(up, Math.sin(Math.PI * t) * (p.arco ?? 0.1));
      r.quaternion.copy(q0.slerp(quat, t));
    } else { r.position.copy(pos); r.quaternion.copy(quat); }
    r.updateMatrixWorld(true);
  },

  /** Corrida: ciclo curto, passada e braços maiores, tronco inclinado, fase aérea. */
  correr(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, p.entrada || 6);
    if (!peso || !alvo.ossos) return;
    const fase = ((q - p.de) / (p.ciclo || 14)) * Math.PI * 2;
    const s = Math.sin(fase), c = Math.cos(fase);
    const add = somar(alvo.ossos, peso);
    const pass = p.passada ?? 45;
    add('coxa_esq', -s * pass - 10); add('coxa_dir', s * pass - 10);
    add('canela_esq', (0.5 + Math.max(0, c)) * pass * 1.4); add('canela_dir', (0.5 + Math.max(0, -c)) * pass * 1.4);
    add('pe_esq', s * 15); add('pe_dir', -s * 15);
    add('braco_esq', s * (p.balanco ?? 40)); add('braco_dir', -s * (p.balanco ?? 40));
    add('antebraco_esq', -75); add('antebraco_dir', -75);
    add('coluna', p.inclinacao ?? 12, s * 8, 0);
    add('cabeca', -(p.inclinacao ?? 12) * 0.6);
    const quadril = alvo.ossos.get('quadril');
    if (quadril) quadril.position.y = alvo.quadrilY + (Math.abs(Math.cos(fase)) * (p.quique ?? 0.05) - 0.03) * peso;
  },

  /** Pulo no lugar: antecipação (agacha com IK), impulso, ar, aterrissagem e recuperação. */
  pular(p, q, alvo) {
    if (q < p.de || q > p.ate || !alvo.ossos) return;
    const t = (q - p.de) / (p.ate - p.de || 1);
    const o = alvo.ossos, add = somar(o, 1);
    const fundo = comprimentoPerna(o) * (p.agachar ?? 0.35);
    const fases = [[0, 0.3, 'antecipa'], [0.3, 0.4, 'impulso'], [0.4, 0.75, 'ar'], [0.75, 0.85, 'pouso'], [0.85, 1, 'volta']];
    const [a, b, nome] = fases.find(([x, y]) => t >= x && t <= y) || fases[4];
    const u = suaviza((t - a) / (b - a));
    if (nome === 'antecipa' || nome === 'impulso' || nome === 'pouso' || nome === 'volta') {
      const d = nome === 'antecipa' ? u : nome === 'impulso' ? 1 - u : nome === 'pouso' ? u * 0.8 : 0.8 * (1 - u);
      add('coluna', 20 * d); add('braco_esq', 40 * d); add('braco_dir', 40 * d);
      if (nome === 'impulso') { add('braco_esq', -150 * u); add('braco_dir', -150 * u); }
      descerComPesPlantados(alvo, fundo * d);
    } else {
      const arco = Math.sin(u * Math.PI);
      const quadril = o.get('quadril');
      if (quadril) quadril.position.y += arco * (p.altura ?? 0.4);
      add('braco_esq', -150 * (1 - u) + 20 * u); add('braco_dir', -150 * (1 - u) + 20 * u);
      add('coxa_esq', -35 * arco); add('coxa_dir', -35 * arco);
      add('canela_esq', 60 * arco); add('canela_dir', 60 * arco);
      add('pe_esq', -15 * arco); add('pe_dir', -15 * arco);
    }
  },

  /** Agachar e manter: quadril desce, pés plantados por IK, tronco compensa. */
  agachar(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, p.entrada || 12);
    if (!peso || !alvo.ossos) return;
    const prof = (p.profundidade ?? 0.5) * peso;
    const add = somar(alvo.ossos, 1);
    add('coluna', 25 * prof); add('cabeca', -15 * prof);
    add('braco_esq', -45 * prof); add('braco_dir', -45 * prof);
    add('antebraco_esq', -30 * prof); add('antebraco_dir', -30 * prof);
    descerComPesPlantados(alvo, comprimentoPerna(alvo.ossos) * 0.7 * prof);
  },

  /** Acenar: levanta o braço e balança o antebraço. */
  acenar(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, p.entrada || 8);
    if (!peso || !alvo.ossos) return;
    const lado = p.lado || 'dir', sinal = lado === 'esq' ? 1 : -1;
    const add = somar(alvo.ossos, peso);
    const onda = Math.sin(((q - p.de) / (p.ciclo || 12)) * Math.PI * 2);
    add(`braco_${lado}`, -10, 0, sinal * 150);
    add(`antebraco_${lado}`, 0, 0, sinal * onda * (p.amplitude ?? 25));
    add(`mao_${lado}`, 0, 0, sinal * onda * 10);
    add('coluna', 0, 0, -sinal * 4);
    add('cabeca', 0, -sinal * 10, sinal * 4);
  },
});

/** Parâmetros padrão de cada procedural (o editor da timeline usa para criar). */
export const PADROES_PROCEDURAL = {
  marcha: { caminho: [[0, 0], [0, 10]], velocidade: [[0, 0], [12, 1.5]], andaduras: [[0, 'passo']], transicao: 10 },
  alcancar: { cadeia: 'braco_dir', ponto: [0.3, 1.2, 0.4], entrada: 8 },
  prender: { em: 'runner.mao_dir', deslocamento: [0, 0, 0], mirar: null },
  postura: { chaves: [] },
  empunhar: { dono: 'runner', subir: 14, arco: 0.1, mirar: null },
  andar: { ciclo: 24, passada: 28, balanco: 18, quique: 0.02 },
  correr: { ciclo: 14, passada: 45, balanco: 40, inclinacao: 12, quique: 0.05 },
  pular: { altura: 0.4, agachar: 0.35 },
  agachar: { profundidade: 0.5, entrada: 12 },
  acenar: { lado: 'dir', ciclo: 12, amplitude: 25 },
  respirar: { periodo: 60, amplitude: 2 },
  olhar_para: { ponto: [0, 1.5, 3], entrada: 12 },
};

export const TIPOS_PROCEDURAL = Object.keys(PROCEDURAIS);

/**
 * Aplica o shot no quadro q.
 * `instancias`: Map nome → { raiz: Object3D, ossos: Map, quadrilY }.
 * `camera`: { pos, alvo } é preenchido aqui para a câmera do shot.
 */
export function avaliarShot(shot, q, instancias, camera) {
  novaAvaliacao();
  const mudo = (c) => shot.camadas?.[c]?.mudo;
  // 1) repouso
  for (const inst of instancias.values()) {
    if (inst.ossos) for (const b of inst.ossos.values()) { b.rotation.set(0, 0, 0); if (b.userData.repouso) b.position.copy(b.userData.repouso); }
    if (inst.base) { inst.raiz.position.fromArray(inst.base.pos); inst.raiz.rotation.set(rad(inst.base.rot[0]), rad(inst.base.rot[1]), rad(inst.base.rot[2])); }
  }
  const aplicar = (tr) => {
    if (tr.mudo || tr.oculto) return;
    const v = avaliarTrilha(tr.keys, q);
    if (v == null) return;
    const [nome, osso] = tr.alvo.split('.');
    if (nome === 'camera') { camera[tr.prop] = v; return; }
    const inst = instancias.get(nome);
    if (!inst) return;
    const obj = osso ? inst.ossos?.get(osso) : inst.raiz;
    if (!obj) return;
    if (tr.prop === 'pos') obj.position.fromArray(v);
    else if (tr.prop === 'rot') {
      if (osso && tr.camada !== 'base') { obj.rotation.x += rad(v[0]); obj.rotation.y += rad(v[1]); obj.rotation.z += rad(v[2]); }
      else obj.rotation.set(rad(v[0]), rad(v[1]), rad(v[2]));
    } else if (tr.prop === 'escala') obj.scale.fromArray(v);
  };
  const solo = (shot.trilhas || []).some((t) => t.solo);
  const valida = (t) => !solo || t.solo;
  // 2) base
  if (!mudo('base')) for (const t of shot.trilhas || []) if ((t.camada || 'base') === 'base' && valida(t)) aplicar(t);
  // 3) procedural
  if (!mudo('procedural')) for (const p of shot.procedurais || []) {
    if (p.mudo) continue;
    const inst = instancias.get(p.alvo);
    if (inst && PROCEDURAIS[p.tipo]) PROCEDURAIS[p.tipo](p, q, inst, instancias);
  }
  // 4) correções (somam rotação nos ossos)
  if (!mudo('correcoes')) for (const t of shot.trilhas || []) if (t.camada === 'correcoes' && valida(t)) aplicar(t);
  // 5) controles de IK do animador (alças): por cima de tudo, para a mão ou o pé ficar onde foi posto
  aplicarControlesIK(shot, q, instancias, valida);
  for (const inst of instancias.values()) if (inst.ossos) aplicarLimites(inst);
}

// ------------------------------------------------------------------ controles de IK (alças)
// Trilhas com alvo "inst.ik:cadeia" (camada base) e prop:
//   alvo  [x,y,z] no mundo: onde fica a ponta da cadeia (tornozelo, pulso)
//   polo  [x,y,z] no mundo: para onde aponta o joelho ou o cotovelo (sem ela, o polo do template)
//   peso  0..1: troca FK/IK (0 = só a animação por ossos, 1 = a alça manda); sem ela, 1
// A ponta mantém a orientação que tinha antes do IK (o pé não gira junto com a perna).
export const IK_PREFIXO = 'ik:';
export function controlesIK(shot) {
  const m = new Map();
  for (const t of shot.trilhas || []) {
    const i = t.alvo?.indexOf('.' + IK_PREFIXO); if (i < 0 || i == null) continue;
    const chave = t.alvo; const c = m.get(chave) || { chave, inst: t.alvo.slice(0, i), cadeia: t.alvo.slice(i + 1 + IK_PREFIXO.length) };
    c[t.prop] = t; m.set(chave, c);
  }
  return [...m.values()];
}
/** Cadeia (perna ou braço) de uma instância pelo nome. */
export function cadeiaIK(inst, nome) { if (!inst?.ossos) return null; const C = cadeiasDe(inst); return [...C.pernas, ...C.bracos].find((c) => c.nome === nome) || null; }
const _qPonta = new THREE.Quaternion();
function aplicarControlesIK(shot, q, instancias, valida = () => true) {
  for (const c of controlesIK(shot)) {
    if (!c.alvo || c.alvo.mudo || !valida(c.alvo)) continue;
    const inst = instancias.get(c.inst); const ch = cadeiaIK(inst, c.cadeia); if (!ch) continue;
    const v = avaliarTrilha(c.alvo.keys, q); if (!v) continue;
    const peso = c.peso && !c.peso.mudo ? Math.min(1, Math.max(0, avaliarTrilha(c.peso.keys, q) ?? 1)) : 1;
    if (peso <= 0) continue;
    inst.raiz.updateMatrixWorld(true);
    const pv = c.polo && !c.polo.mudo ? avaliarTrilha(c.polo.keys, q) : null;
    const polo = pv ? new THREE.Vector3(...pv) : poloMundo(ch, inst.receita?.altura || 1);
    const ponta = ch.C; ponta.getWorldQuaternion(_qPonta);
    ikPolo(ch.A, ch.B, ch.C, new THREE.Vector3(...v), polo, peso);
    orientarMundo(ponta, _qPonta.clone(), peso);
  }
}

/** Insere ou substitui uma key num quadro. */
export function colocarKey(trilha, q, v, i = 'suave') {
  const k = trilha.keys.findIndex((x) => x.q === q);
  if (k >= 0) trilha.keys[k].v = v; else { trilha.keys.push({ q, v, i }); trilha.keys.sort((a, b) => a.q - b.q); }
}
