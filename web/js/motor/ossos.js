// Módulo Ossos: locomoção genérica por papéis de cadeia (estilo Spore).
// Um template declara cadeias com papel (perna, braco, coluna, pescoco, cabeca, cauda, mandibula);
// a marcha funciona para qualquer número de pernas: bípede, quadrúpede, hexápode.
//
// Tudo é função do quadro: a posição do corpo vem do caminho (distância percorrida), cada pata
// tem um calendário de apoios calculado a partir dessa distância, e o pé em apoio fica travado no
// chão (foot lock exato, sem deslizar). As molas da cauda e do pescoço são simuladas do início do
// procedural até o quadro pedido, então o mesmo quadro sempre dá a mesma pose.
import * as THREE from 'three';

const rad = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;
const suave = (t) => t * t * (3 - 2 * t);
const frac = (x) => x - Math.floor(x);
const Y = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ contexto do shot
const ctx = { fps: 24, solo: () => 0 };
/** O estúdio informa fps e a função de chão (altura em x, z) ao carregar o shot. */
export function definirContexto(c) { Object.assign(ctx, c); }

// geração da avaliação: cada quadro avaliado ganha um número novo. Caches derivados do
// procedural (chave do caminho, molas) são revalidados uma vez por quadro, não a cada consulta.
let geracao = 0;
export function novaAvaliacao() { geracao++; }
const oculto = (o, nome, valor) => Object.defineProperty(o, nome, { value: valor, enumerable: false, configurable: true, writable: true });

// ------------------------------------------------------------------ IK de duas juntas
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _ac = new THREE.Vector3(), _ab = new THREE.Vector3(), _ba = new THREE.Vector3(), _bc = new THREE.Vector3(), _at = new THREE.Vector3();
const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qp = new THREE.Quaternion();

/**
 * Põe a cabeça do osso C no alvo dobrando A e B, com a junta do meio apontando para o polo.
 * Lei dos cossenos no plano (A, alvo, polo); calculado no mundo e convertido para local.
 */
export function ik2(A, B, C, alvo, polo, peso = 1, eixo = null) {
  if (!A || !B || !C || peso <= 0) return;
  A.parent.updateWorldMatrix(true, false); A.updateWorldMatrix(false, true);
  A.getWorldPosition(_a); B.getWorldPosition(_b); C.getWorldPosition(_c);
  const lab = _b.distanceTo(_a), lcb = _b.distanceTo(_c);
  const lat = clamp(alvo.distanceTo(_a), 1e-3, lab + lcb - 1e-3);
  _ac.subVectors(_c, _a).normalize(); _ab.subVectors(_b, _a).normalize();
  _ba.subVectors(_a, _b).normalize(); _bc.subVectors(_c, _b).normalize(); _at.subVectors(alvo, _a).normalize();
  const ac_ab_0 = Math.acos(clamp(_ac.dot(_ab), -1, 1));
  const ba_bc_0 = Math.acos(clamp(_ba.dot(_bc), -1, 1));
  const ac_at_0 = Math.acos(clamp(_ac.dot(_at), -1, 1));
  const ac_ab_1 = Math.acos(clamp((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat), -1, 1));
  const ba_bc_1 = Math.acos(clamp((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb), -1, 1));
  const d = new THREE.Vector3().subVectors(polo, _a);
  const eixo0 = new THREE.Vector3().crossVectors(_ac, d);
  // eixo de dobra fixo (dobradiça): o polo vira só o sentido. Sem isso, quando a perna passa
  // pela direção do polo no balanço o plano de dobra vira e o membro dá uma volta num quadro.
  if (eixo) { eixo0.copy(eixo).addScaledVector(_ac, -eixo.dot(_ac)); if (eixo0.lengthSq() < 1e-6) eixo0.crossVectors(_ac, d); }
  if (eixo0.lengthSq() < 1e-10) eixo0.crossVectors(_ac, _ab);
  eixo0.normalize();
  const eixo1 = new THREE.Vector3().crossVectors(_ac, _at);
  const temEixo1 = eixo1.lengthSq() > 1e-10; eixo1.normalize();
  _q0.setFromAxisAngle(eixo0, ac_ab_1 - ac_ab_0);
  _q1.setFromAxisAngle(eixo0, ba_bc_1 - ba_bc_0);
  if (temEixo1) _q2.setFromAxisAngle(eixo1, ac_at_0); else _q2.identity();
  const R = _q2.clone().multiply(_q0);
  A.getWorldQuaternion(_qa); B.getWorldQuaternion(_qb);
  const novoA = R.clone().multiply(_qa);
  const novoB = R.clone().multiply(_q1).multiply(_qb);
  A.parent.getWorldQuaternion(_qp);
  const locA = _qp.clone().invert().multiply(novoA);
  const locB = novoA.clone().invert().multiply(novoB);
  A.quaternion.slerp(locA, peso); B.quaternion.slerp(locB, peso);
  A.updateWorldMatrix(false, true);
}

/**
 * IK com vetor de polo livre (alças do animador): resolve no plano atual do membro (exato) e depois
 * gira a cadeia em torno do eixo ombro→alvo até a junta do meio apontar para o polo.
 * ik2 com polo fora do plano erra o alvo (o eixo de dobra deixa de ser a normal do triângulo).
 */
export function ikPolo(A, B, C, alvo, polo, peso = 1) {
  if (!A || !B || !C || peso <= 0) return;
  A.parent.updateWorldMatrix(true, false); A.updateWorldMatrix(false, true);
  const a = A.getWorldPosition(new THREE.Vector3()), b = B.getWorldPosition(new THREE.Vector3()), c = C.getWorldPosition(new THREE.Vector3());
  const ac = c.clone().sub(a), ab = b.clone().sub(a);
  let n = new THREE.Vector3().crossVectors(ac, ab);
  if (n.lengthSq() < 1e-8) n.crossVectors(ac, polo.clone().sub(a));
  ik2(A, B, C, alvo, polo, peso, n.lengthSq() > 1e-10 ? n.normalize() : null);
  // giro em torno de ombro→ponta: a junta do meio vai para o lado do polo
  A.updateWorldMatrix(false, true);
  const a2 = A.getWorldPosition(new THREE.Vector3()), b2 = B.getWorldPosition(new THREE.Vector3()), c2 = C.getWorldPosition(new THREE.Vector3());
  const eixo = c2.sub(a2); if (eixo.lengthSq() < 1e-10) return; eixo.normalize();
  const vb = b2.sub(a2); vb.addScaledVector(eixo, -vb.dot(eixo));
  const vp = polo.clone().sub(a2); vp.addScaledVector(eixo, -vp.dot(eixo));
  if (vb.lengthSq() < 1e-10 || vp.lengthSq() < 1e-10) return;
  vb.normalize(); vp.normalize();
  const ang = Math.atan2(new THREE.Vector3().crossVectors(vb, vp).dot(eixo), clamp(vb.dot(vp), -1, 1));
  const giro = new THREE.Quaternion().setFromAxisAngle(eixo, ang * peso);
  orientarMundo(A, giro.multiply(A.getWorldQuaternion(new THREE.Quaternion())), 1);
}

/** Gira o osso para que sua orientação no mundo seja q (peso mistura com a atual). */
export function orientarMundo(osso, q, peso = 1) {
  if (!osso || peso <= 0) return;
  osso.parent.updateWorldMatrix(true, false);
  osso.parent.getWorldQuaternion(_qp);
  osso.quaternion.slerp(_qp.invert().multiply(q), peso);
  osso.updateWorldMatrix(false, true);
}

// ------------------------------------------------------------------ cadeias do template
/**
 * Lê as cadeias do template já resolvidas para a instância:
 * perna: { a, b, c, pe?, polo, marcha } · braco: { a, b, c, polo } · coluna/pescoco/cauda: { ossos }.
 */
export function cadeiasDe(inst) {
  if (inst._cadeias) return inst._cadeias;
  const tpl = inst.template || {}, o = inst.ossos, M = inst.mundoOssos;
  const out = { pernas: [], bracos: [], coluna: [], pescoco: [], cauda: [], cabeca: null, mandibula: null, raiz: null };
  for (const b of o.values()) if (!b.parent?.isBone) { out.raiz = b; break; }
  for (const [nome, c] of Object.entries(tpl.cadeias || {})) {
    const pega = (n) => o.get(n);
    const item = { nome, ...c };
    if (c.papel === 'perna' || c.papel === 'braco') {
      Object.assign(item, { A: pega(c.a), B: pega(c.b), C: pega(c.c), PE: c.pe ? pega(c.pe) : null });
      if (!item.A || !item.B || !item.C) continue;
      const contato = c.pe || c.c;
      item.repContato = M.get(contato).clone();
      item.repC = M.get(c.c).clone();
      item.repB = M.get(c.b).clone();
      item.repPaiA = M.get(item.A.parent.name)?.clone() || new THREE.Vector3();
      (c.papel === 'perna' ? out.pernas : out.bracos).push(item);
    } else if (c.papel === 'cabeca') out.cabeca = pega(c.ossos?.[0] || c.osso);
    else if (c.papel === 'mandibula') out.mandibula = pega(c.ossos?.[0] || c.osso);
    else if (out[c.papel]) out[c.papel].push(...(c.ossos || []).map(pega).filter(Boolean));
  }
  inst._cadeias = out;
  return out;
}

export function poloMundo(perna, escala = 1) {
  const pai = perna.A.parent;
  pai.updateWorldMatrix(true, false);
  const local = perna.repB.clone().sub(perna.repPaiA).addScaledVector(new THREE.Vector3(...(perna.polo || [0, 0, 1])), 0.6 * escala);
  return pai.localToWorld(local);
}

// ------------------------------------------------------------------ andaduras
// fases: deslocamento de cada pata no ciclo; beta: fração do ciclo com a pata apoiada.
// passada e alturas em unidades da altura do personagem (receita.altura).
export const ANDADURAS = {
  parado: { beta: 1, fases: {}, passada: 1, altura_passo: 0, bob: 0 },
  // cadencia: ciclos por segundo no máximo; acima disso a passada cresce com a velocidade (como um animal de verdade)
  passo: { beta: 0.62, cadencia: 1.6, fases: { fe: 0, td: 0.25, fd: 0.5, te: 0.75 }, passada: 1.25, altura_passo: 0.1, bob: 0.012, sway: 3 },
  espreita: { beta: 0.74, cadencia: 1.3, fases: { fe: 0, td: 0.25, fd: 0.5, te: 0.75 }, passada: 0.8, altura_passo: 0.09, bob: 0.006, abaixar: 0.16, sway: 2, cabeca: -12 },
  trote: { beta: 0.45, cadencia: 2.4, fases: { fe: 0, td: 0, fd: 0.5, te: 0.5 }, passada: 1.8, altura_passo: 0.14, bob: 0.02, sway: 2 },
  galope: { beta: 0.3, cadencia: 2.5, fases: { te: 0, td: 0.1, fe: 0.48, fd: 0.58 }, passada: 3.0, altura_passo: 0.2, bob: 0.045, balanco: 6, flexao: 10, inclinar_curva: 0.6 },
  andar: { beta: 0.6, cadencia: 2, fases: { e: 0, d: 0.5 }, passada: 0.8, altura_passo: 0.07, bob: 0.018, bracos: 18, quadril_giro: 5 },
  correr: { beta: 0.36, cadencia: 2.9, fases: { e: 0, d: 0.5 }, passada: 1.35, altura_passo: 0.16, bob: 0.04, bracos: 38, cotovelo: 75, inclinacao: 11, quadril_giro: 9, inclinar_curva: 0.4 },
};

/** Valor de chaves [[q, v], ...] no quadro q (linear; strings em degrau). */
function chaves(k, q, padrao) {
  if (k == null) return padrao;
  if (!Array.isArray(k)) return k;
  if (!k.length) return padrao;
  if (q <= k[0][0]) return k[0][1];
  for (let i = 0; i < k.length - 1; i++) {
    const [qa, va] = k[i], [qb, vb] = k[i + 1];
    if (q >= qa && q < qb) return typeof va === 'number' ? va + (vb - va) * (q - qa) / (qb - qa || 1) : va;
  }
  return k[k.length - 1][1];
}

/** Andadura no quadro q como mistura de duas (transição suave entre chaves). */
function andaduraEm(p, q) {
  const k = Array.isArray(p.andaduras) ? p.andaduras : [[0, p.andadura || 'passo']];
  const tr = p.transicao ?? 10;
  let i = 0; while (i + 1 < k.length && q >= k[i + 1][0]) i++;
  const atual = k[i][1];
  if (i > 0 && q < k[i][0] + tr) return { a: k[i - 1][1], b: atual, w: suave((q - k[i][0]) / tr) };
  return { a: atual, b: atual, w: 1 };
}

function parametros(nome, p) {
  const base = ANDADURAS[nome] || ANDADURAS.passo;
  return { ...base, ...(p.ajustes?.[nome] || {}) };
}

// ------------------------------------------------------------------ caminho e distância
const chaveDe = (p) => {
  if (p._chaveGer === geracao && p._chaveStr) return p._chaveStr;
  const k = JSON.stringify([p.caminho, p.velocidade, p.de, p.ate, p.inicio_m, ctx.fps]);
  oculto(p, '_chaveStr', k); oculto(p, '_chaveGer', geracao);
  return k;
};
function curvaDe(p) {
  if (p._curva && p._curva.chave === chaveDe(p)) return p._curva;
  const pts = (p.caminho || [[0, 0], [0, 1]]).map((c) => (c.length === 3 ? new THREE.Vector3(c[0], 0, c[2]) : new THREE.Vector3(c[0], 0, c[1])));
  if (pts.length === 1) pts.push(pts[0].clone().add(new THREE.Vector3(0, 0, 0.01)));
  const curva = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  curva.arcLengthDivisions = Math.max(200, pts.length * 60);
  curva.updateArcLengths();
  Object.defineProperty(p, '_curva', { value: { curva, L: curva.getLength(), chave: chaveDe(p) }, enumerable: false, configurable: true, writable: true });
  return p._curva;
}

/** Distância percorrida até o quadro q (soma da velocidade quadro a quadro). Cacheada por shot. */
function distancias(p) {
  if (p._dist && p._distChave === chaveDe(p)) return p._dist;
  const ate = (p.ate ?? 240) + 2, de = p.de ?? 0;
  const s = new Float32Array(ate + 2);
  const { L } = curvaDe(p);
  let acc = p.inicio_m ?? 0;
  for (let q = 0; q <= ate + 1; q++) {
    s[q] = Math.min(acc, L);
    if (q >= de) acc += chaves(p.velocidade, q, 0) / ctx.fps;
  }
  Object.defineProperty(p, '_dist', { value: s, enumerable: false, configurable: true, writable: true });
  Object.defineProperty(p, '_distChave', { value: chaveDe(p), enumerable: false, configurable: true, writable: true });
  return s;
}
const distEm = (p, q) => { const s = distancias(p); const i = clamp(Math.floor(q), 0, s.length - 2); const f = q - Math.floor(q); return s[i] + (s[i + 1] - s[i]) * clamp(f, 0, 1); };

/**
 * Fase do ciclo (em ciclos) à distância s para uma andadura. A passada é max(passada·H, v/cadência):
 * fixa nas velocidades normais e crescendo quando a velocidade passaria da cadência máxima.
 * Integrada quadro a quadro e cacheada; inversa por bisseção para achar onde cada pata pousa.
 */
function fasesDe(p, g, H) {
  const ch = chaveDe(p) + '|' + g.passada + '|' + g.cadencia + '|' + H;
  let F = p._fases; if (!F || F.chave !== chaveDe(p)) { F = { chave: chaveDe(p) }; oculto(p, '_fases', F); }
  if (F[ch]) return F[ch];
  const S = distancias(p), n = S.length, ph = new Float64Array(n);
  const L0 = g.passada * H;
  for (let q = 1; q < n; q++) { const ds = S[q] - S[q - 1]; const L = g.cadencia ? Math.max(L0, (ds * ctx.fps) / g.cadencia) : L0; ph[q] = ph[q - 1] + ds / L; }
  return (F[ch] = { S, ph, L0 });
}
function passadaEm(T, s) {
  const { S, ph, L0 } = T, n = S.length;
  let lo = 0, hi = n - 1; if (s <= S[0] || s >= S[n - 1]) return L0;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; (S[m] <= s ? (lo = m) : (hi = m)); }
  const df = ph[hi] - ph[lo]; return df > 1e-9 ? (S[hi] - S[lo]) / df : L0;
}
function faseEm(T, s) {
  const { S, ph, L0 } = T, n = S.length;
  if (s <= S[0]) return ph[0] + (s - S[0]) / L0;
  if (s >= S[n - 1]) return ph[n - 1] + (s - S[n - 1]) / L0;
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; (S[m] <= s ? (lo = m) : (hi = m)); }
  const d = S[hi] - S[lo]; return d > 1e-9 ? ph[lo] + (ph[hi] - ph[lo]) * (s - S[lo]) / d : ph[lo];
}
function distDaFase(T, f) {
  const { S, ph, L0 } = T, n = S.length;
  if (f <= ph[0]) return S[0] + (f - ph[0]) * L0;
  if (f >= ph[n - 1]) return S[n - 1] + (f - ph[n - 1]) * L0;
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; (ph[m] <= f ? (lo = m) : (hi = m)); }
  const d = ph[hi] - ph[lo]; return d > 1e-12 ? S[lo] + (S[hi] - S[lo]) * (f - ph[lo]) / d : S[lo];
}

/** Pose do corpo no caminho: ponto e direção à distância s. */
function poseNoCaminho(p, s) {
  const { curva, L } = curvaDe(p);
  const u = clamp(s / (L || 1), 0, 1);
  const pos = curva.getPointAt(u);
  const tg = curva.getTangentAt(u);
  return { pos, yaw: Math.atan2(tg.x, tg.z) };
}

const giraY = (x, z, yaw) => [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)];

// ------------------------------------------------------------------ calendário das patas
/**
 * Posição do contato da pata no mundo à distância s, para uma andadura.
 * Ciclo k: apoio enquanto u < beta, travado no ponto de pouso do ciclo; depois voa até o próximo.
 */
function pataEm(p, perna, g, s, H, mancar) {
  const marcha = perna.marcha;
  const fase0 = g.fases[marcha] ?? 0;
  const ferida = mancar && mancar.cadeia === perna.nome;
  const I = ferida ? mancar.intensidade ?? 0.5 : 0;
  let beta = g.beta >= 1 ? 1 : clamp(g.beta * (1 - 0.38 * I) * (mancar && !ferida ? 1 + 0.18 * (mancar.intensidade ?? 0.5) : 1), 0.12, 0.95);
  const TF = fasesDe(p, g, H);
  // passada esticada pela velocidade encurta o apoio na mesma proporção: a pata no chão percorre
  // sempre ~beta·passada·H sob o corpo, o que a perna alcança
  const esticou = clamp(TF.L0 / Math.max(TF.L0, passadaEm(TF, s)), 0.55, 1);
  if (beta < 1) beta = clamp(beta * esticou, 0.12, 0.95);
  const pouso = (k) => {
    const sp = distDaFase(TF, k + fase0 + beta / 2);
    const { pos, yaw } = poseNoCaminho(p, sp);
    const [dx, dz] = giraY(perna.repContato.x, perna.repContato.z, yaw);
    const x = pos.x + dx, z = pos.z + dz;
    return new THREE.Vector3(x, ctx.solo(x, z), z);
  };
  if (beta >= 1) { const { pos, yaw } = poseNoCaminho(p, s); const [dx, dz] = giraY(perna.repContato.x, perna.repContato.z, yaw); const x = pos.x + dx, z = pos.z + dz; return { pos: new THREE.Vector3(x, ctx.solo(x, z), z), voo: 0, apoio: 1, u: 0, beta }; }
  const t = faseEm(TF, s) - fase0;
  const k = Math.floor(t), u = t - k;
  if (u < beta) return { pos: pouso(k), voo: 0, apoio: 1, u: u / beta, beta };
  const w = (u - beta) / (1 - beta);
  // Avanço da pata no voo: só 'suave' no mundo faz a pata recuar em relação ao corpo no começo
  // e no fim do voo (o corpo anda (1-beta)L enquanto ela anda L). Com parte linear >= 1-beta
  // ela sempre avança em relação ao corpo; no galope a 24 q/s isso era o membro indo e voltando.
  const lin = clamp(1.1 - beta, 0.3, 1);
  const pos = pouso(k).lerp(pouso(k + 1), lin * w + (1 - lin) * suave(w));
  pos.y += Math.sin(Math.PI * w) * g.altura_passo * H * (1 - 0.55 * I);
  return { pos, voo: Math.sin(Math.PI * w), apoio: 0, u: w, beta };
}

// ------------------------------------------------------------------ molas secundárias
/**
 * Simula molas de 2ª ordem para cauda e pescoço do quadro `de` até q (determinístico).
 * A simulação fica guardada quadro a quadro: antes ela recomeçava do quadro `de` a cada
 * quadro (custo quadrático, ~25 ms por personagem no fim de um shot longo).
 */
function molas(p, q, H) {
  const de = p.de ?? 0, n = Math.max(0, Math.floor(q) - de);
  const dt = 1 / ctx.fps;
  const rig = p.secundario ?? 1;
  const k = 60, c = 9; // rigidez e amortecimento (por segundo)
  const chave = chaveDe(p) + '|' + rig;
  let M = p._molas;
  if (!M || M.chave !== chave) { M = { chave, yaw: [], pit: [], st: { yaw: 0, vyaw: 0, pit: 0, vpit: 0, yawAnt: null, vAnt: 0 } }; oculto(p, '_molas', M); }
  if (M.yaw.length > n) return { yaw: M.yaw[n], pit: M.pit[n] };
  let { yaw, vyaw, pit, vpit, yawAnt, vAnt } = M.st;
  for (let i = M.yaw.length; i <= n; i++) {
    const qq = de + i;
    const s0 = distEm(p, qq - 1), s1 = distEm(p, qq);
    const y1 = poseNoCaminho(p, s1).yaw;
    if (yawAnt == null) yawAnt = y1;
    let dy = y1 - yawAnt; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    yawAnt = y1;
    const v = (s1 - s0) / dt, acel = (v - vAnt) / dt; vAnt = v;
    const alvoYaw = clamp(-dy / dt * 0.35, -0.9, 0.9) * rig;
    const alvoPit = clamp(-acel * 0.03, -0.5, 0.5) * rig;
    vyaw += (k * (alvoYaw - yaw) - c * vyaw) * dt; yaw += vyaw * dt;
    vpit += (k * (alvoPit - pit) - c * vpit) * dt; pit += vpit * dt;
    M.yaw.push(yaw); M.pit.push(pit);
  }
  M.st = { yaw, vyaw, pit, vpit, yawAnt, vAnt };
  return { yaw: M.yaw[n], pit: M.pit[n] };
}

// ------------------------------------------------------------------ marcha
/**
 * Procedural "marcha": move a instância pelo caminho com a andadura pedida.
 * p: { alvo, de, ate, caminho, velocidade (m/s ou chaves), andaduras [[q, nome]], transicao,
 *      mancar: { cadeia, intensidade }, olhar: [x,y,z] | nome de instância, boca: chaves de graus,
 *      secundario, ajustes: { galope: { passada } } }
 */
export function marcha(p, q, inst, instancias) {
  if (!inst.ossos || !inst.template) return;
  const C = cadeiasDe(inst);
  const H = inst.receita?.altura || 1;
  const s = distEm(p, q);
  const { pos, yaw } = poseNoCaminho(p, s);
  const { a, b, w } = andaduraEm(p, q);
  const ga = parametros(a, p), gb = parametros(b, p);
  const mist = (campo, padrao = 0) => (ga[campo] ?? padrao) * (1 - w) + (gb[campo] ?? padrao) * w;
  const mancar = p.mancar || null;
  const vel = chaves(p.velocidade, q, 0);
  const mov = clamp(vel / (0.3 * H), 0, 1); // parado → sem balanço

  // --- corpo no caminho: altura pelo chão sob as patas da frente e de trás
  const zs = C.pernas.map((l) => l.repContato.z);
  const zF = zs.length ? Math.max(...zs) : 0.3 * H, zT = zs.length ? Math.min(...zs) : -0.3 * H;
  const ponto = (dz) => { const [x, z] = giraY(0, dz, yaw); return ctx.solo(pos.x + x, pos.z + z); };
  const gF = ponto(zF), gT = ponto(zT);
  const raiz = inst.raiz;
  raiz.position.set(pos.x, (gF + gT) / 2, pos.z);
  raiz.rotation.set(0, yaw, 0);
  raiz.updateMatrixWorld(true);

  // fase global (para balanços do corpo), pela passada da andadura dominante
  const fase = faseEm(fasesDe(p, w < 0.5 ? ga : gb, H), s) * Math.PI * 2;
  const R = C.raiz;
  const yawAnt = poseNoCaminho(p, distEm(p, q - 1)).yaw;
  let dYaw = yaw - yawAnt; dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
  const curva = dYaw * ctx.fps; // rad/s
  if (R) {
    const quique = mist('bob') * H * mov;
    const bip = zF === zT;
    R.position.y -= mist('abaixar') * H;
    R.position.y += bip ? -Math.abs(Math.cos(fase)) * quique + quique * 0.5 : Math.cos(fase * (a === 'galope' || b === 'galope' ? 1 : 2)) * quique;
    R.rotation.x += -Math.atan2(gF - gT, (zF - zT) || 1) * (bip ? 0 : 1);
    R.rotation.x += rad(mist('balanco')) * Math.sin(fase) * mov;
    R.rotation.z += -curva * mist('inclinar_curva') * 0.12 * mov;
    R.rotation.y += rad(mist('quadril_giro')) * Math.sin(fase) * mov;
    R.rotation.z += rad(mist('sway')) * Math.sin(fase) * 0.3 * mov;
  }
  // --- coluna: flexão do galope, ondulação lateral do passo, inclinação da corrida
  C.coluna.forEach((o, i) => {
    if (o === R) return;
    o.rotation.x += rad(mist('flexao')) * Math.sin(fase + 0.6 + i * 0.4) * mov + rad(mist('inclinacao')) * mov / Math.max(1, C.coluna.length - 1);
    o.rotation.y += rad(mist('sway')) * Math.sin(fase + i * 0.7) * mov - rad(mist('quadril_giro')) * Math.sin(fase) * mov * 0.8;
  });

  // --- mancar: o corpo cai e pende para o lado ferido quando ele apoia
  const rel = {};
  for (const perna of C.pernas) {
    const fa = pataEm(p, perna, ga, s, H, mancar), fb = pataEm(p, perna, gb, s, H, mancar);
    rel[perna.nome] = { pos: fa.pos.clone().lerp(fb.pos, w), voo: fa.voo * (1 - w) + fb.voo * w, apoio: w < 0.5 ? fa.apoio : fb.apoio, u: w < 0.5 ? fa.u : fb.u };
  }
  if (mancar && R) {
    const r = rel[mancar.cadeia];
    if (r?.apoio) {
      const I = mancar.intensidade ?? 0.5, d = Math.sin(Math.PI * r.u);
      const lado = Math.sign(C.pernas.find((l) => l.nome === mancar.cadeia)?.repContato.x || 1);
      R.position.y -= d * 0.045 * H * I;
      // marcha antálgica: tronco pende para o lado ferido enquanto ele apoia
      R.rotation.z -= rad(6) * d * I * lado;
      C.coluna.forEach((o) => { if (o !== R) o.rotation.z -= rad(3) * d * I * lado; });
    }
  }

  // --- braços: balanço oposto às pernas (bípedes), cotovelo dobrado na corrida.
  // Vida: amplitude varia de passada em passada (ruído lento), antebraço e mão chegam atrasados
  // (follow-through) e, cansado, o braço abre e perde o ritmo.
  const tS = q / ctx.fps;
  const ruido = (k) => Math.sin(tS * 1.31 + k) * 0.6 + Math.sin(tS * 2.73 + k * 2.1) * 0.4;
  const cans = p.cansaco ?? 0;
  const amp = mist('bracos') * mov * (1 + 0.14 * ruido(0.5) + 0.2 * cans);
  for (const br of C.bracos) {
    const lado = Math.sign(br.repC.x) || 1;
    br.A.rotation.x += rad(amp) * Math.cos(fase) * lado;
    br.A.rotation.z += rad(6 + 9 * cans + 3 * ruido(lado)) * lado * mov;
    br.B.rotation.x += -rad(mist('cotovelo', 10) * (1 - 0.15 * cans)) * mov - rad(amp * 0.4) * Math.max(0, Math.sin(fase) * lado);
    br.B.rotation.x += rad(amp * 0.22) * Math.cos(fase - 0.9) * lado * mov; // antebraço atrasado
    if (br.C) { br.C.rotation.x += rad(14) * Math.cos(fase - 1.6) * lado * mov; br.C.rotation.z += rad(8) * Math.sin(fase - 1.2) * mov; }
  }

  // --- respiração: peito e ombros sobem no inspirar; mais rápida e funda com o cansaço e parado
  if (C.bracos.length && p.respirar !== false) {
    const f = 0.32 + 0.7 * cans + 0.25 * mov;
    const prof = (0.6 + 1.6 * cans) * (1 - 0.45 * mov);
    const r = Math.sin(tS * Math.PI * 2 * f);
    const peito = C.coluna[C.coluna.length - 1];
    if (peito && peito !== R) peito.rotation.x -= rad(2.4 * prof) * r;
    for (const br of C.bracos) { const lado = Math.sign(br.repC.x) || 1; const omb = br.A.parent; if (omb && omb !== peito) omb.rotation.z += rad(2.2 * prof) * r * lado; }
    C.pescoco.forEach((o) => { o.rotation.x += rad(1.4 * prof) * r; });
  }

  // --- pernas: IK até o contato travado no chão
  const qYaw = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
  raiz.updateMatrixWorld(true);
  for (const perna of C.pernas) {
    const r = rel[perna.nome];
    const alvo = r.pos.clone();
    if (perna.PE) {
      const [dx, dz] = giraY(perna.repC.x - perna.repContato.x, perna.repC.z - perna.repContato.z, yaw);
      alvo.x += dx; alvo.z += dz; alvo.y += perna.repC.y - perna.repContato.y + perna.repContato.y;
    } else alvo.y += perna.repContato.y;
    const pl = perna.polo || [0, 0, 1];
    const dob = new THREE.Vector3(-pl[2], 0, pl[0]).applyQuaternion(qYaw); // (-Y) × polo, no corpo
    ik2(perna.A, perna.B, perna.C, alvo, poloMundo(perna, H), 1, dob.lengthSq() > 1e-6 ? dob.normalize() : null);
    // pé reto no chão no apoio; ponta dobra no voo
    const dobra = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rad(perna.dobra_voo ?? 25) * r.voo);
    if (perna.PE) {
      orientarMundo(perna.C, qYaw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rad(perna.recolher ?? -30) * r.voo)));
      orientarMundo(perna.PE, qYaw.clone().multiply(dobra));
    } else orientarMundo(perna.C, qYaw.clone().multiply(dobra));
  }

  // --- molas: cauda e pescoço reagem a curvas e acelerações
  const m = molas(p, q, H);
  const t = q / ctx.fps;
  C.cauda.forEach((o, i) => {
    const f = (i + 1) / C.cauda.length;
    o.rotation.y += (m.yaw * 0.9 + Math.sin(t * 1.7 - i * 0.55) * 0.07 * (1 - 0.5 * mov) + Math.sin(fase - i * 0.6) * 0.05 * mov) * f;
    o.rotation.x += (m.pit * 0.6 + Math.cos(fase - i * 0.5) * 0.06 * mov) * f - 0.05 * mov;
  });
  C.pescoco.forEach((o, i) => { o.rotation.y += m.yaw * 0.25; o.rotation.x += m.pit * 0.2 + rad(mist('cabeca')) / Math.max(1, C.pescoco.length); });

  // --- cabeça estável e olhando para o alvo
  if (C.cabeca) {
    raiz.updateMatrixWorld(true);
    let ponto = null;
    if (Array.isArray(p.olhar)) ponto = new THREE.Vector3(...p.olhar);
    else if (typeof p.olhar === 'string' && instancias?.get(p.olhar)) { const o = instancias.get(p.olhar); ponto = o.raiz.getWorldPosition(new THREE.Vector3()); ponto.y += (o.receita?.altura || 1) * 0.85; }
    const cabPos = C.cabeca.getWorldPosition(new THREE.Vector3());
    const dir = ponto ? ponto.sub(cabPos).normalize() : new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    let yawC = Math.atan2(dir.x, dir.z), pitC = Math.asin(clamp(-dir.y, -1, 1));
    // olhadas: janelas [de, ate, alvo] em que a cabeça vira para outro alvo (olhar para trás)
    for (const [o0, o1, alvoO, pesoO] of p.olhares || []) {
      if (q < o0 || q > o1) continue;
      const wO = suave(Math.min(1, (q - o0) / 7, (o1 - q) / 7)) * (pesoO ?? 1);
      let pO = null;
      if (Array.isArray(alvoO)) pO = new THREE.Vector3(...alvoO);
      else if (instancias?.get(alvoO)) {
        const o = instancias.get(alvoO);
        // objeto sem esqueleto (arma, caixa): olha para o centro dele; personagem: para a altura do rosto
        if (!o.ossos) pO = new THREE.Box3().setFromObject(o.raiz).getCenter(new THREE.Vector3());
        else { pO = o.raiz.getWorldPosition(new THREE.Vector3()); pO.y += (o.receita?.altura || 1) * 0.7; }
      }
      if (!pO) continue;
      const dO = pO.sub(cabPos).normalize();
      let yO = Math.atan2(dO.x, dO.z); let dy = yO - yawC; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      yawC += dy * wO; pitC += (Math.asin(clamp(-dO.y, -1, 1)) - pitC) * wO;
    }
    let dyc = yawC - yaw; dyc = Math.atan2(Math.sin(dyc), Math.cos(dyc));
    // o que passa de 70° o tronco gira (olhar por cima do ombro)
    const excesso = Math.sign(dyc) * clamp(Math.abs(dyc) - rad(55), 0, rad(50));
    if (excesso) { const cs = C.coluna.filter((o) => o !== R); cs.forEach((o) => { o.rotation.y += excesso / cs.length; }); raiz.updateMatrixWorld(true); }
    yawC = yaw + clamp(dyc, -rad(70) - Math.abs(excesso), rad(70) + Math.abs(excesso));
    pitC = clamp(pitC + rad(mist('cabeca')), -rad(40), rad(40));
    const qCab = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitC, yawC, 0, 'YXZ'));
    orientarMundo(C.cabeca, qCab, p.estabilizar_cabeca ?? 0.75);
  }
  if (C.mandibula && p.boca != null) C.mandibula.rotation.x += rad(chaves(p.boca, q, 0));
}

// ------------------------------------------------------------------ alcançar (IK de braço)
/**
 * Procedural "alcancar": leva a mão (ou qualquer cadeia de braço) a um ponto do mundo ou a um
 * objeto de outra instância. p: { alvo, cadeia, ponto | objeto: "inst" | "inst.osso", deslocamento, de, ate, entrada }
 */
export function alcancar(p, q, inst, instancias) {
  if (!inst.ossos) return;
  const ent = p.entrada ?? 8;
  if (q < p.de || q > p.ate) return;
  // entrada e saída com aceleração suave (linear dava tranco no começo e no fim do gesto)
  const peso = suave(clamp(Math.min(1, (q - p.de) / ent, (p.ate - q) / ent), 0, 1)) * (p.peso ?? 1);
  if (peso <= 0) return;
  const br = cadeiasDe(inst).bracos.find((b) => b.nome === p.cadeia) || cadeiasDe(inst).bracos[0];
  if (!br) return;
  let alvo;
  if (p.mirar) {
    // mirar: a mão vai a `alcance` m à frente do peito, na direção do alvo, só até onde o corpo
    // está de frente para ele (alvo atrás: a mão fica à frente do corpo, nunca atravessa o tronco)
    const pm = mundoDe(p.mirar, instancias); if (!pm) return;
    inst.raiz.updateMatrixWorld(true);
    const C = cadeiasDe(inst), peito = (inst.ossos.get('peito') || C.coluna?.at(-1) || inst.raiz).getWorldPosition(new THREE.Vector3());
    const frente = new THREE.Vector3(0, 0, 1).applyQuaternion(inst.raiz.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const dir = pm.clone().sub(peito); const dirH = dir.clone().setY(0).normalize();
    const encarar = suave(clamp((frente.dot(dirH) - 0.15) / 0.55, 0, 1));
    const d = frente.clone().lerp(dir.normalize(), encarar).normalize();
    const lado = new THREE.Vector3(-frente.z, 0, frente.x);
    alvo = peito.addScaledVector(d, p.alcance ?? 0.48).addScaledVector(lado, p.lado ?? 0).add(new THREE.Vector3(0, (p.altura ?? 0) - (1 - encarar) * 0.18, 0));
  } else if (p.objeto) {
    const [n, os] = p.objeto.split('.');
    const o = instancias?.get(n);
    if (!o) return;
    const obj = os ? o.ossos?.get(os) : o.raiz;
    obj.updateWorldMatrix(true, false);
    alvo = obj.localToWorld(new THREE.Vector3(...(p.deslocamento || [0, 0, 0])));
  } else alvo = new THREE.Vector3(...(p.ponto || [0, 1, 0]));
  inst.raiz.updateMatrixWorld(true);
  ik2(br.A, br.B, br.C, alvo, poloMundo(br, inst.receita?.altura || 1), peso);
}

/** "inst" | "inst.osso" | [x,y,z] → posição no mundo. */
export function mundoDe(ref, instancias) {
  if (Array.isArray(ref)) return new THREE.Vector3(...ref);
  if (typeof ref !== 'string') return null;
  const [n, os] = ref.split('.'); const i = instancias?.get(n); if (!i) return null;
  const o = os ? i.ossos?.get(os) : i.raiz; if (!o) return null;
  i.raiz.updateMatrixWorld(true);
  return o.getWorldPosition(new THREE.Vector3());
}

// ------------------------------------------------------------------ limites de junta
/** Prende as rotações nos limites do template ({ osso: { x: [min, max], y, z } } em graus). */
export function aplicarLimites(inst) {
  const L = inst.template?.limites_juntas;
  if (!L || !inst.ossos) return;
  // ossos resolvidos por IK ficam de fora: prender quebraria o pé travado
  const C = cadeiasDe(inst), ik = new Set();
  for (const c of [...C.pernas, ...C.bracos]) [c.A, c.B, c.C, c.PE].forEach((b) => b && ik.add(b));
  for (const [n, lim] of Object.entries(L)) {
    const b = inst.ossos.get(n); if (!b || ik.has(b)) continue;
    for (const e of ['x', 'y', 'z']) if (lim[e]) b.rotation[e] = clamp(b.rotation[e], rad(lim[e][0]), rad(lim[e][1]));
  }
}
