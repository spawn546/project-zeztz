// Lotes estáticos: um cenário montado por receita vira centenas de peças (a arena tem ~1.300),
// e cada peça custa uma chamada de desenho por passada (tela + uma por sombra). Aqui as peças
// que não se mexem são juntadas por material numa malha só, em workers paralelos (um por núcleo
// livre). As peças originais continuam na cena, escondidas: seleção, efeitos e path tracing
// continuam enxergando cada peça pelo nome.
import * as THREE from 'three';

const MIN_PECAS = 2; // um grupo com uma peça só não ganha nada virando lote

let pool = null, seq = 0;
const pendentes = new Map();

function workers() {
  if (pool) return pool;
  const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 2));
  pool = Array.from({ length: n }, () => {
    const w = new Worker(new URL('./lotes.worker.js', import.meta.url), { type: 'module' });
    w.carga = 0;
    w.onmessage = (e) => { const p = pendentes.get(e.data.id); pendentes.delete(e.data.id); p?.(e.data); };
    return w;
  });
  return pool;
}

function enviar(msg, peso) {
  const ws = workers();
  const w = ws.reduce((a, b) => (a.carga <= b.carga ? a : b));
  w.carga += peso;
  return new Promise((resolver) => {
    const id = ++seq;
    pendentes.set(id, (d) => { w.carga -= peso; resolver(d); });
    w.postMessage({ ...msg, id });
  });
}

/** Material equivalente: mesma definição de receita e mesmo estado (chuva, overrides, lado). */
function assinaturaMaterial(m) {
  const d = m.userData?.def;
  if (!d) return m.uuid;
  return [
    m.type, JSON.stringify(d), m.color?.getHex(), m.roughness, m.metalness, m.emissive?.getHex(), m.emissiveIntensity,
    m.side, m.vertexColors, m.transparent, m.opacity, m.userData.molhado ? 1 : 0, m.map?.uuid, m.normalMap?.uuid,
  ].join('|');
}

function atributosSimples(g) {
  const lista = [];
  for (const [nome, a] of Object.entries(g.attributes)) {
    if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || a.normalized) return null;
    if (nome === 'tangent') return null;
    lista.push([nome, a.itemSize]);
  }
  if (!g.attributes.position) return null;
  if (g.morphAttributes && Object.keys(g.morphAttributes).length) return null;
  return lista.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/** Pode virar lote: malha comum, opaca, parada em relação ao seu quadro de referência. */
function elegivel(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh) return false;
  if (Array.isArray(o.material) || !o.material || o.material.transparent) return false;
  if (o.userData.atmosfera || o.userData.lote) return false;
  // grupos da geometria (faces da caixa etc.) só importam com lista de materiais, já recusada acima
  return true;
}

/**
 * Prepara os lotes de uma instância. Devolve uma promessa; até ela resolver, as peças originais é
 * que aparecem (o viewport nunca fica vazio esperando).
 * Quadro de referência: no cenário, a raiz (nada se mexe dentro dele); no personagem, o osso que
 * carrega a peça rígida, então o lote de cada osso segue a animação como as peças seguiam.
 */
export async function criarLotes(inst) {
  if (inst.lotes) return inst.lotes;
  const raiz = inst.raiz;
  raiz.updateMatrixWorld(true);
  const comOssos = !!inst.ossos;
  const inversas = new Map();
  const inversa = (q) => { let m = inversas.get(q); if (!m) { m = new THREE.Matrix4().copy(q.matrixWorld).invert(); inversas.set(q, m); } return m; };
  const grupos = new Map();
  raiz.traverse((o) => {
    if (!elegivel(o)) return;
    const quadro = comOssos ? o.parent : raiz;
    if (comOssos && !quadro?.isBone) return; // peça rígida pendurada direto no osso
    const attrs = atributosSimples(o.geometry);
    if (!attrs) return;
    const chave = [quadro.uuid, assinaturaMaterial(o.material), attrs.map((a) => a.join(':')).join(','), o.castShadow, o.receiveShadow].join('#');
    let g = grupos.get(chave);
    if (!g) { g = { quadro, material: o.material, attrs, pecas: [], tris: 0, sombra: o.castShadow, recebe: o.receiveShadow }; grupos.set(chave, g); }
    g.pecas.push(o);
    g.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  const tarefas = [];
  for (const g of grupos.values()) {
    if (g.pecas.length < MIN_PECAS) continue;
    const itens = g.pecas.map((o) => {
      const attr = {};
      for (const [nome] of g.attrs) attr[nome] = o.geometry.attributes[nome].array;
      const m = new THREE.Matrix4().multiplyMatrices(inversa(g.quadro), o.matrixWorld);
      return { attr, idx: o.geometry.index?.array || null, m: Float32Array.from(m.elements) };
    });
    tarefas.push(enviar({ itens, atributos: g.attrs }, g.tris).then((r) => ({ g, r })));
  }
  const prontos = await Promise.all(tarefas);
  const malhas = [];
  for (const { g, r } of prontos) {
    if (r.erro) { console.warn('lote falhou', r.erro); continue; }
    const geo = new THREE.BufferGeometry();
    for (const [nome, tam] of g.attrs) geo.setAttribute(nome, new THREE.BufferAttribute(r.saida[nome], tam));
    geo.setIndex(new THREE.BufferAttribute(r.idx, 1));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, g.material);
    m.name = `__lote:${g.material.name || 'material'}`;
    m.castShadow = g.sombra; m.receiveShadow = g.recebe;
    m.userData = { lote: true, pecas: g.pecas, faixas: r.faixas, material: g.pecas[0].userData.material, osso: g.pecas[0].userData.osso || null };
    m.visible = false; // aparece em aplicarLotes, junto com o sumiço das peças
    g.quadro.add(m);
    malhas.push(m);
  }
  const escondidas = new Set(malhas.flatMap((m) => m.userData.pecas));
  inst.lotes = { malhas, escondidas, chamadasAntes: escondidas.size, chamadasDepois: malhas.length };
  return inst.lotes;
}

/** Peça original sob um triângulo do lote (para a seleção por clique continuar por peça). */
export function pecaDoLote(malha, faceIndex) {
  const { faixas, pecas } = malha.userData;
  // pelo vértice do triângulo (o índice pode ter sido reordenado por uma BVH; os vértices não)
  const alvo = malha.geometry.index.array[faceIndex * 3];
  let a = 0, b = pecas.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (faixas[m] <= alvo) a = m; else b = m - 1; }
  return pecas[a];
}

/** Liga ou desliga os lotes: com eles ligados as peças juntadas ficam escondidas. */
export function aplicarLotes(inst, ligado) {
  const L = inst.lotes;
  if (!L) return;
  for (const m of L.malhas) m.visible = ligado;
  for (const o of L.escondidas) o.visible = !ligado;
}
