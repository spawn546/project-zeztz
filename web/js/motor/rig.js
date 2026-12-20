// Pipeline de rig: template de esqueleto → encaixe (com ajustes manuais e ossos extras) →
// vínculo rígido por peça ou suave com pesos automáticos + pinceladas → poses de teste
// (colisão e perda de volume) → aprovação. Tudo é recalculado da receita, então é determinístico:
// os pesos não ficam salvos como números soltos, só as pinceladas que você deu.
import * as THREE from 'three';
import { OBB } from 'three/addons/math/OBB.js';

const rad = THREE.MathUtils.degToRad;

export const ETAPAS_RIG = [
  { id: 'template', nome: 'Template', dica: 'Escolhe o esqueleto base (humanoide, quadrúpede, braço mecânico)' },
  { id: 'encaixe', nome: 'Encaixe', dica: 'Escala pela altura do asset, alinha os ossos às peças e aplica seus ajustes de posição' },
  { id: 'orientacao', nome: 'Orientação', dica: 'Confere se esquerda e direita estão espelhadas' },
  { id: 'vinculo', nome: 'Vínculo', dica: 'Liga peças aos ossos: rígido para hard surface, suave (pesos) para borracha, pele e tecido' },
  { id: 'poses', nome: 'Poses de teste', dica: 'Aplica poses extremas e mede colisões e perda de volume' },
  { id: 'aprovacao', nome: 'Aprovação', dica: 'Trava a versão do rig. Só aprova sem falha aberta' },
];

/** Lista final de ossos: template + extras da receita, com posição no espaço do asset. */
export function definicaoOssos(template, receita, partes) {
  const altura = receita.altura || 1;
  const cfg = receita.rig || {};
  const lista = [...template.ossos.map((o) => ({ ...o })), ...(cfg.extras || []).map((o) => ({ ...o, extra: true }))];
  const mundo = new Map();
  for (const d of lista) {
    if (cfg.posicoes?.[d.nome]) { mundo.set(d.nome, new THREE.Vector3(...cfg.posicoes[d.nome])); continue; }
    if (d.extra) { mundo.set(d.nome, new THREE.Vector3(...d.pos)); continue; }
    const p = new THREE.Vector3(...d.pos).multiplyScalar(altura);
    // encaixe automático: membros laterais seguem o X médio das peças vinculadas ao osso
    const ligadas = partes ? [...partes.values()].filter((m) => m.userData.osso === d.nome) : [];
    if (ligadas.length && Math.abs(p.x) > 0.01) p.x = ligadas.reduce((s, m) => s + m.position.x, 0) / ligadas.length;
    mundo.set(d.nome, p);
  }
  return { lista, mundo };
}

function criarOssos(lista, mundo) {
  const ossos = new Map();
  let raiz = null;
  for (const d of lista) {
    const b = new THREE.Bone();
    b.name = d.nome;
    b.userData.extra = !!d.extra;
    b.userData.papel = d.papel || null;
    const p = mundo.get(d.nome);
    const pai = d.pai && ossos.get(d.pai);
    if (pai) { b.position.copy(p).sub(mundo.get(d.pai)); pai.add(b); }
    else { b.position.copy(p); if (!raiz) raiz = b; else raiz.add(b); }
    ossos.set(d.nome, b);
    b.userData.repouso = b.position.clone();
  }
  return { raiz, ossos };
}

/** Segmento de cada osso (cabeça → cauda) no espaço do asset, usado para os pesos. */
function segmentos(lista, mundo) {
  const filhos = new Map();
  for (const d of lista) if (d.pai) (filhos.get(d.pai) || filhos.set(d.pai, []).get(d.pai)).push(d.nome);
  const pai = new Map(lista.map((d) => [d.nome, d.pai]));
  const seg = new Map();
  for (const d of lista) {
    const a = mundo.get(d.nome);
    const fs = filhos.get(d.nome) || [];
    let b;
    if (fs.length) b = fs.map((f) => mundo.get(f)).sort((x, y) => y.distanceTo(a) - x.distanceTo(a))[0].clone();
    else if (d.pai) { const dir = a.clone().sub(mundo.get(d.pai)); b = a.clone().addScaledVector(dir, 0.6); }
    else b = a.clone().add(new THREE.Vector3(0, 0.1, 0));
    seg.set(d.nome, { a, b });
  }
  return { seg, filhos, pai };
}

const _ab = new THREE.Vector3(), _ap = new THREE.Vector3();
function distSegmento(p, a, b) {
  _ab.subVectors(b, a); _ap.subVectors(p, a);
  const t = Math.max(0, Math.min(1, _ap.dot(_ab) / (_ab.lengthSq() || 1)));
  return _ap.addScaledVector(_ab, -t).length();
}

/** Pesos que vieram no arquivo (rig automático do Blender): troca o índice da junta do arquivo pelo
 * índice do osso de mesmo nome no esqueleto do app. Junta sem par cai no osso base da peça. */
function religarPesos(geo, juntas, indice, reserva) {
  const si = geo.attributes.skinIndex, mapa = juntas.map((n) => indice.get(n) ?? reserva ?? 0);
  const novo = new Uint16Array(si.count * 4);
  for (let v = 0; v < si.count; v++) for (let j = 0; j < 4; j++) novo[v * 4 + j] = mapa[si.getComponent(v, j)] ?? 0;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(novo, 4));
}

/**
 * Pesos importados (difusão de calor do Blender) costumam deixar o osso do braço puxando a lateral e o peito:
 * ao erguer o braço, o tronco estica junto. Abaixo e por dentro da junta do ombro, o peso parcial do braço
 * volta para o peito (ou para a coluna, mais embaixo). Vértices do próprio braço (peso quase todo do braço)
 * não mudam. Desliga com rig.limpar_axila: false.
 */
function limparAxila(geo, indice, info) {
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, pos = geo.attributes.position;
  if (!sw) return;
  const ss = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const lados = ['dir', 'esq'].map((l) => ({ braco: indice.get('braco_' + l), ombro: indice.get('ombro_' + l), J: info.seg.get('braco_' + l)?.a })).filter((l) => l.braco != null && l.J);
  const peito = indice.get('peito'), coluna = indice.get('coluna') ?? peito;
  if (peito == null || !lados.length) return;
  const p = new THREE.Vector3();
  for (let v = 0; v < si.count; v++) {
    p.fromBufferAttribute(pos, v);
    for (const L of lados) {
      let wb = 0;
      for (let j = 0; j < 4; j++) { const k = si.getComponent(v, j); if (k === L.braco || k === L.ombro) wb += sw.getComponent(v, j); }
      if (wb <= 0.001 || wb > 0.9) continue;
      // dentro (mais perto do centro que a junta) e abaixo da axila
      const dentro = ss((Math.abs(L.J.x) + 0.015 - Math.abs(p.x)) / 0.05);
      const abaixo = ss((L.J.y - 0.03 - p.y) / 0.08);
      const f = Math.max(dentro * 0.85, abaixo) * (Math.sign(p.x) === Math.sign(L.J.x) || Math.abs(p.x) < 0.02 ? 1 : 0);
      if (f <= 0) continue;
      const destino = p.y < L.J.y - 0.25 ? coluna : peito;
      let tirado = 0;
      for (let j = 0; j < 4; j++) { const k = si.getComponent(v, j); if (k === L.braco) { const w = sw.getComponent(v, j); sw.setComponent(v, j, w * (1 - f)); tirado += w * f; } }
      if (tirado <= 0) continue;
      // põe no destino: no slot que já tem o destino, senão no de menor peso
      let alvoJ = -1, menor = 2;
      for (let j = 0; j < 4; j++) { if (si.getComponent(v, j) === destino) { alvoJ = j; break; } const w = sw.getComponent(v, j); if (w < menor) { menor = w; alvoJ = j; } }
      if (si.getComponent(v, alvoJ) !== destino) { tirado += sw.getComponent(v, alvoJ) * 0; si.setComponent(v, alvoJ, destino); sw.setComponent(v, alvoJ, sw.getComponent(v, alvoJ) + tirado); }
      else sw.setComponent(v, alvoJ, sw.getComponent(v, alvoJ) + tirado);
      let t = 0; for (let j = 0; j < 4; j++) t += sw.getComponent(v, j);
      for (let j = 0; j < 4; j++) sw.setComponent(v, j, sw.getComponent(v, j) / (t || 1));
    }
  }
  sw.needsUpdate = si.needsUpdate = true;
}

/** Pesos automáticos por distância aos segmentos dos ossos vizinhos, mais as pinceladas. */
function calcularPesos(geo, nomes, indice, info, ossoBase, candidatosExtra, pinceladas, rigidez = 4, meia = null) {
  const pos = geo.attributes.position, n = pos.count, B = nomes.length;
  const W = new Float32Array(n * B);
  if (meia) { pesosMeiaJunta(W, pos, B, indice, info, meia); return finalizar(geo, W, pos, B, indice, pinceladas); }
  const cand = new Set(candidatosExtra && candidatosExtra.length ? candidatosExtra : [ossoBase, info.pai.get(ossoBase), ...(info.filhos.get(ossoBase) || [])].filter(Boolean));
  const ci = [...cand].map((c) => indice.get(c)).filter((x) => x != null);
  const p = new THREE.Vector3();
  for (let v = 0; v < n; v++) {
    p.fromBufferAttribute(pos, v);
    let soma = 0;
    for (const k of ci) {
      const s = info.seg.get(nomes[k]);
      const d = distSegmento(p, s.a, s.b);
      const w = 1 / (Math.pow(d, rigidez) + 1e-9);
      W[v * B + k] = w; soma += w;
    }
    for (const k of ci) W[v * B + k] /= soma || 1;
  }
  return finalizar(geo, W, pos, B, indice, pinceladas);
}

/**
 * Pesos ao longo do eixo da junta: perto da dobra a malha segue o osso auxiliar (meia rotação),
 * e vai passando para o osso de cima ou de baixo conforme se afasta. Mantém o volume da borracha.
 */
function pesosMeiaJunta(W, pos, B, indice, info, { a, b, meio }) {
  const J = info.seg.get(b).a;
  const dA = J.clone().sub(info.seg.get(a).a).normalize();
  const dB = info.seg.get(b).b.clone().sub(J).normalize();
  const p = new THREE.Vector3(), rel = new THREE.Vector3();
  let L = 1e-6;
  for (let v = 0; v < pos.count; v++) { rel.fromBufferAttribute(pos, v).sub(J); L = Math.max(L, Math.abs(rel.dot(rel.dot(dA) < 0 ? dA : dB))); }
  const ia = indice.get(a), ib = indice.get(b), im = indice.get(meio);
  for (let v = 0; v < pos.count; v++) {
    rel.copy(p.fromBufferAttribute(pos, v)).sub(J);
    const ladoA = rel.dot(dA) < 0;
    const t = Math.min(1, Math.abs(rel.dot(ladoA ? dA : dB)) / L);
    const s = t * t * (3 - 2 * t);
    W[v * B + im] = 1 - s;
    W[v * B + (ladoA ? ia : ib)] = s;
  }
}

function finalizar(geo, W, pos, B, indice, pinceladas) {
  const n = pos.count;
  for (const s of pinceladas || []) aplicarPincelada(W, pos, B, indice, s);
  // compacta nos 4 maiores pesos por vértice
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const linha = Array.from({ length: B }, (_, k) => [k, W[v * B + k]]).sort((x, y) => y[1] - x[1]).slice(0, 4);
    const tot = linha.reduce((s, x) => s + x[1], 0) || 1;
    linha.forEach(([k, w], j) => { si[v * 4 + j] = k; sw[v * 4 + j] = w / tot; });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return W;
}

function aplicarPincelada(W, pos, B, indice, s) {
  const k = indice.get(s.osso); if (k == null) return;
  const c = new THREE.Vector3(...s.centro), p = new THREE.Vector3();
  const dentro = [];
  for (let v = 0; v < pos.count; v++) {
    const d = p.fromBufferAttribute(pos, v).distanceTo(c);
    if (d < s.raio) dentro.push([v, (s.forca ?? 0.5) * (1 - (d / s.raio) ** 2) ** 2]);
  }
  if (!dentro.length) return;
  if (s.modo === 'suavizar') {
    const media = new Float32Array(B);
    for (const [v] of dentro) for (let j = 0; j < B; j++) media[j] += W[v * B + j] / dentro.length;
    for (const [v, f] of dentro) for (let j = 0; j < B; j++) W[v * B + j] += (media[j] - W[v * B + j]) * f;
    return;
  }
  for (const [v, f] of dentro) {
    const i = v * B + k, antes = W[i];
    const depois = s.modo === 'tirar' ? antes * (1 - f) : antes + f * (1 - antes);
    const resto = 1 - antes, novoResto = 1 - depois;
    if (resto > 1e-6) { for (let j = 0; j < B; j++) if (j !== k) W[v * B + j] *= novoResto / resto; }
    else if (s.modo === 'tirar') { // osso tinha tudo: devolve para o pai
      const vizinho = [...indice.values()].find((x) => x !== k); if (vizinho != null) W[v * B + vizinho] = novoResto;
    }
    W[i] = depois;
  }
}

/**
 * Monta o rig completo no grupo do asset. Peças com vínculo "suave" viram SkinnedMesh com
 * pesos automáticos; as demais ficam rígidas, presas ao osso.
 */
export function montarRig(grupo, partes, receita, template) {
  const { lista, mundo } = definicaoOssos(template, receita, partes);
  const { raiz, ossos } = criarOssos(lista, mundo);
  grupo.add(raiz);
  const modoPadrao0 = receita.rig?.modo || 'rigido';
  // meia-junta: osso auxiliar que gira metade do filho, para a borracha não "chupar" na dobra
  const auxiliares = new Map();
  for (const m of partes.values()) {
    const v = m.userData.vinculo || modoPadrao0;
    const os = m.userData.ossos;
    if (v !== 'suave' || m.userData.preservar_volume === false || !os || os.length !== 2) continue;
    const [a, b] = ossos.get(os[1])?.parent === ossos.get(os[0]) ? os : ossos.get(os[0])?.parent === ossos.get(os[1]) ? [os[1], os[0]] : [];
    if (!a || auxiliares.has(b)) continue;
    const meio = new THREE.Bone(); meio.name = `${b}__meio`; meio.userData.auxiliar = true;
    meio.position.copy(ossos.get(b).position); ossos.get(a).add(meio);
    auxiliares.set(b, { osso: ossos.get(b), meio, pai: a, inflar: m.userData.inflar });
  }
  grupo.updateMatrixWorld(true);
  const todos = [...ossos.values(), ...[...auxiliares.values()].map((x) => x.meio)];
  const nomes = todos.map((b) => b.name);
  const indice = new Map(nomes.map((n, i) => [n, i]));
  const esqueleto = new THREE.Skeleton(todos);
  const info = segmentos(lista, mundo);
  for (const [b, x] of auxiliares) { const p = mundo.get(b); info.seg.set(x.meio.name, { a: p, b: p }); }
  // a borracha estufa na dobra: a meia-junta cresce com o ângulo e devolve o volume perdido
  const sincronizar = () => {
    const k = grupo.userData.inflarJunta ?? receita.rig?.inflar_juntas ?? 0.15;
    for (const x of auxiliares.values()) {
      x.meio.quaternion.identity().slerp(x.osso.quaternion, 0.5);
      const ang = 2 * Math.acos(Math.min(1, Math.abs(x.osso.quaternion.w)));
      x.meio.scale.setScalar(1 + (x.inflar ?? k) * (1 - Math.cos(ang)) / 2);
      x.meio.updateMatrixWorld(true);
    }
  };
  const atualizar = esqueleto.update.bind(esqueleto);
  esqueleto.update = () => { sincronizar(); atualizar(); };
  grupo.userData.sincronizarRig = sincronizar;
  const modoPadrao = receita.rig?.modo || 'rigido';
  const pinceladas = receita.rig?.pinceladas || [];
  const semOsso = [], suaves = [];
  for (const m of [...partes.values()]) {
    const nome = m.userData.osso;
    const osso = nome && ossos.get(nome);
    if (!osso) { if (nome) semOsso.push(m.name); continue; }
    const vinculo = m.userData.vinculo || modoPadrao;
    if (vinculo !== 'suave') { osso.attach(m); continue; }
    // suave: assa a transformação da peça na geometria e liga ao esqueleto inteiro
    const geo = m.geometry.clone();
    m.updateMatrix();
    geo.applyMatrix4(m.matrix);
    const os2 = m.userData.ossos || [];
    const aux = os2.length === 2 ? (auxiliares.get(os2[1])?.pai === os2[0] ? auxiliares.get(os2[1]) : auxiliares.get(os2[0])?.pai === os2[1] ? auxiliares.get(os2[0]) : null) : null;
    const meia = aux && m.userData.preservar_volume !== false ? { a: aux.pai, b: aux.osso.name, meio: aux.meio.name } : null;
    if (m.userData.juntasImportadas && geo.attributes.skinIndex) { religarPesos(geo, m.userData.juntasImportadas, indice, indice.get(nome)); if (receita.rig?.limpar_axila !== false) limparAxila(geo, indice, info); }
    else calcularPesos(geo, nomes, indice, info, nome, m.userData.ossos, pinceladas, m.userData.rigidez || 4, meia);
    const sk = new THREE.SkinnedMesh(geo, m.material);
    sk.name = m.name;
    sk.userData = { ...m.userData, vinculo: 'suave' };
    sk.castShadow = sk.receiveShadow = true;
    sk.frustumCulled = false;
    grupo.remove(m);
    grupo.add(sk);
    sk.bind(esqueleto, new THREE.Matrix4());
    partes.set(m.name, sk);
    suaves.push(sk);
  }
  return { raiz, ossos, esqueleto, mundo, lista, suaves, semOsso, info, auxiliares };
}

export function poseRepouso(ossos) {
  for (const b of ossos.values()) b.rotation.set(0, 0, 0);
}

export function aplicarPose(ossos, pose = {}) {
  for (const [nome, r] of Object.entries(pose)) {
    const b = ossos.get(nome);
    if (b) b.rotation.set(rad(r[0]), rad(r[1]), rad(r[2]));
  }
}

function volume(geo, transformar) {
  const pos = geo.attributes.position, idx = geo.index;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const pega = (i, v) => { v.fromBufferAttribute(pos, i); if (transformar) transformar(i, v); return v; };
  let vol = 0; const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
    vol += pega(i0, a).dot(pega(i1, b).cross(pega(i2, c))) / 6;
  }
  return Math.abs(vol);
}

/** Volume em repouso das malhas suaves (guardado para comparar nas poses). */
export function volumesRepouso(suaves) {
  for (const m of suaves) m.userData.volumeRepouso = volume(m.geometry);
}

/**
 * Checagem de pose: peças rígidas de ossos não vizinhos que se atravessam, e perda de volume
 * nas malhas suaves (dobra que "chupa" a borracha no cotovelo, por exemplo).
 */
export function checarPose(grupo, ossos, template, suaves = [], limite = template.limites?.perda_volume_max ?? 0.08) {
  grupo.updateMatrixWorld(true);
  grupo.userData.sincronizarRig?.();
  const pai = new Map([...ossos.values()].map((b) => [b.name, b.parent?.isBone ? b.parent.name : null]));
  const vizinhos = (a, b) => a === b || pai.get(a) === b || pai.get(b) === a || pai.get(a) === pai.get(b);
  // caixas orientadas (giram com a peça), encolhidas 15% para tolerar encostos
  const caixas = [];
  grupo.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh || !m.userData.osso) return;
    m.geometry.boundingBox || m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox;
    const local = new THREE.Box3().setFromCenterAndSize(bb.getCenter(new THREE.Vector3()), bb.getSize(new THREE.Vector3()).multiplyScalar(0.85));
    const o = new OBB().fromBox3(local).applyMatrix4(m.matrixWorld);
    const c = new THREE.Box3().setFromObject(m);
    caixas.push({ m, osso: m.userData.osso, o, c });
  });
  const colisoes = [];
  for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) {
    const a = caixas[i], b = caixas[j];
    if (vizinhos(a.osso, b.osso) || !a.o.intersectsOBB(b.o)) continue;
    const inter = a.c.clone().intersect(b.c);
    const s = inter.getSize(new THREE.Vector3()); const vol = s.x * s.y * s.z;
    if (vol > 1e-5) colisoes.push({ a: a.m.name, b: b.m.name, ponto: inter.getCenter(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)), volume: +vol.toFixed(6) });
  }
  const volumes = [];
  for (const m of suaves) {
    if (!m.userData.volumeRepouso) continue;
    const v = volume(m.geometry, (i, vec) => m.applyBoneTransform(i, vec));
    const perda = 1 - v / m.userData.volumeRepouso;
    volumes.push({ malha: m.name, perda: +perda.toFixed(4), ok: Math.abs(perda) <= limite });
  }
  return { colisoes, volumes, ok: colisoes.length === 0 && volumes.every((v) => v.ok) };
}

/** Roda todas as poses do template e monta o relatório da etapa "Poses de teste". */
export function testarTodas(grupo, ossos, template, suaves = []) {
  const r = {};
  for (const [nome, pose] of Object.entries(template.poses_teste || {})) {
    poseRepouso(ossos); aplicarPose(ossos, pose);
    r[nome] = checarPose(grupo, ossos, template, suaves);
    if (template.dispensadas?.[nome]) r[nome] = { ...r[nome], ok: true, dispensada: template.dispensadas[nome] };
  }
  poseRepouso(ossos);
  return r;
}

/** Peso de um osso por vértice (para o modo de visualização Pesos). */
export function pesoDoOsso(malha, indiceOsso) {
  const si = malha.geometry.attributes.skinIndex, sw = malha.geometry.attributes.skinWeight;
  const out = new Float32Array(si.count);
  for (let v = 0; v < si.count; v++) for (let j = 0; j < 4; j++) if (si.getComponent(v, j) === indiceOsso) out[v] += sw.getComponent(v, j);
  return out;
}
