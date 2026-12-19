// Relevo geométrico: tesselação na CPU + deslocamento pelo mapa de altura das texturas.
// WebGPU não tem shader de tesselação, então a malha é subdividida ao construir a receita e os
// vértices são empurrados ao longo da normal. Como o relevo vira geometria de verdade, ele aparece
// igual no raster, nas sombras e no path tracer (que não roda os nós de material).
//
// Material de receita:
//   "deslocamento_m": 0.02  amplitude do relevo (0 desliga; sem o campo usa o padrão da textura)
//   "tesselacao_m": 0.05    espaçamento alvo entre vértices (limitado por "max_vertices", padrão 60000)
import * as THREE from 'three';
import { catalogoTexturas } from './texturas.js';

// ------------------------------------------------------------------ mapas de altura na CPU
const N0 = 512;
const alturas = new Map(); // nome → [Float32Array 512², 256², ... 8²] (pirâmide para não serrilhar)

async function lerAltura(caminho) {
  const img = new Image(); img.decoding = 'async'; img.src = '/texturas/' + caminho;
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = cv.height = N0;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, N0, N0);
  const d = g.getImageData(0, 0, N0, N0).data;
  let a = new Float32Array(N0 * N0);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
  // centra em zero (o deslocamento empurra para fora e para dentro)
  let m = 0; for (const v of a) m += v; m /= a.length; for (let i = 0; i < a.length; i++) a[i] -= m;
  const niveis = [a];
  for (let n = N0 / 2; n >= 8; n /= 2) {
    const b = new Float32Array(n * n), s = n * 2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) b[y * n + x] = (a[2 * y * s + 2 * x] + a[2 * y * s + 2 * x + 1] + a[(2 * y + 1) * s + 2 * x] + a[(2 * y + 1) * s + 2 * x + 1]) / 4;
    niveis.push(b); a = b;
  }
  return niveis;
}

/** Carrega (uma vez) os mapas de altura de todas as texturas do catálogo. */
export async function carregarAlturas() {
  await Promise.all(Object.entries(catalogoTexturas).map(async ([nome, c]) => {
    if (!c.mapas?.altura || alturas.has(nome)) return;
    try { alturas.set(nome, await lerAltura(c.mapas.altura)); } catch { /* sem relevo para esta */ }
  }));
}

/** Altura (centrada em 0, faixa ~±0,5) com repetição, no nível de detalhe que cabe no espaçamento. */
export function amostraAltura(nome, u, v, nivel = 0) {
  const P = alturas.get(nome); if (!P) return 0;
  const a = P[Math.min(nivel, P.length - 1)], n = Math.sqrt(a.length);
  const x = (u - Math.floor(u)) * n - 0.5, y = (1 - (v - Math.floor(v))) * n - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const at = (i, j) => a[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}
const nivelPara = (espacamento, rep) => Math.max(0, Math.min(6, Math.floor(Math.log2(Math.max(1, (espacamento / rep) * N0 / 1.5)))));
export const temAltura = (nome) => alturas.has(nome);

// amplitude padrão por família de textura (metros)
const PADRAO = [[/^Rock/, 0.045], [/^Gravel/, 0.03], [/^Ground/, 0.025], [/^Snow/, 0.02], [/^Grass/, 0.012], [/^Bark/, 0.025], [/^Concrete/, 0.008], [/^Corrugated/, 0.012], [/^Rust/, 0.004], [/^(Metal|Painted|Diamond)/, 0.003], [/^Fabric/, 0.003], [/^Rubber/, 0.002]];
export function deslocamentoPadrao(nome) { for (const [re, v] of PADRAO) if (re.test(nome || '')) return v; return 0; }

// ------------------------------------------------------------------ tesselação
/** Subdivide 1→4 todos os triângulos (sem rachaduras) enquanto couber no limite. Interpola todos os atributos. */
export function tesselar(geo, alvo, maxVert = 60000) {
  if (!geo.index) geo = mesclarDuplicados(geo);
  let g = geo;
  for (let passo = 0; passo < 7; passo++) {
    const idx = g.index.array, pos = g.attributes.position;
    let maior = 0;
    for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = idx[i + k], b = idx[i + (k + 1) % 3];
      const d = Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b));
      if (d > maior) maior = d;
    }
    // vértices novos ≈ arestas ≈ 1,5 × triângulos
    if (maior <= alvo || pos.count * 4 > maxVert) break;
    g = subdividir(g);
  }
  return g;
}

function mesclarDuplicados(geo) {
  const n = geo.attributes.position.count; const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); return geo;
}

function subdividir(g) {
  const idx = g.index.array, nomes = Object.keys(g.attributes);
  const fontes = nomes.map((n) => g.attributes[n]);
  const nv = g.attributes.position.count;
  const meio = new Map();
  const extras = []; // pares [a, b]
  const chave = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  const m = (a, b) => { const k = chave(a, b); let v = meio.get(k); if (v == null) { v = nv + extras.length / 2; extras.push(a, b); meio.set(k, v); } return v; };
  const novo = new Uint32Array(idx.length * 4);
  for (let i = 0, o = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const ab = m(a, b), bc = m(b, c), ca = m(c, a);
    novo.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], o); o += 12;
  }
  const total = nv + extras.length / 2;
  const out = new THREE.BufferGeometry();
  nomes.forEach((n, j) => {
    const f = fontes[j], is = f.itemSize, arr = new (f.array.constructor)(total * is);
    arr.set(f.array.subarray(0, nv * is));
    for (let e = 0; e < extras.length; e += 2) {
      const a = extras[e], b = extras[e + 1], d = (nv + e / 2) * is;
      for (let k = 0; k < is; k++) arr[d + k] = (f.array[a * is + k] + f.array[b * is + k]) / 2;
    }
    out.setAttribute(n, new THREE.BufferAttribute(arr, is, f.normalized));
  });
  out.setIndex(new THREE.BufferAttribute(novo, 1));
  for (const gr of g.groups) out.addGroup(gr.start * 4, gr.count * 4, gr.materialIndex);
  return out;
}

// ------------------------------------------------------------------ deslocamento
/** Normal média por posição (vértices duplicados nas quinas andam juntos: sem rachar a malha). */
function normaisSoldadas(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
  const k = (i) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const soma = new Map(), chaves = new Array(n);
  for (let i = 0; i < n; i++) {
    const c = (chaves[i] = k(i)); const s = soma.get(c) || [0, 0, 0];
    s[0] += nor.getX(i); s[1] += nor.getY(i); s[2] += nor.getZ(i); soma.set(c, s);
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const s = soma.get(chaves[i]); const l = Math.hypot(...s) || 1; out.set([s[0] / l, s[1] / l, s[2] / l], i * 3); }
  return out;
}

/** Altura triplanar em metros (projeção pelas normais, mistura suave). */
function alturaTri(nome, x, y, z, nx, ny, nz, rep, nivel) {
  let wx = Math.abs(nx) ** 4, wy = Math.abs(ny) ** 4, wz = Math.abs(nz) ** 4; const s = wx + wy + wz || 1; wx /= s; wy /= s; wz /= s;
  let h = 0;
  if (wx > 0.01) h += amostraAltura(nome, z / rep, y / rep, nivel) * wx;
  if (wy > 0.01) h += amostraAltura(nome, x / rep, z / rep, nivel) * wy;
  if (wz > 0.01) h += amostraAltura(nome, x / rep, y / rep, nivel) * wz;
  return h;
}

/** Espaçamento médio das arestas (para escolher o nível da pirâmide). */
function espacamentoMedio(geo) {
  const idx = geo.index?.array, pos = geo.attributes.position; if (!idx) return 0.1;
  let s = 0, n = 0;
  for (let i = 0; i < idx.length; i += 3 * Math.max(1, Math.floor(idx.length / 3000))) { const a = idx[i], b = idx[i + 1]; s += Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b)); n++; }
  return n ? s / n : 0.1;
}

/**
 * Empurra os vértices pela altura da textura. `pesoVertice(i)` permite atenuar (bordas, camadas).
 * Recalcula as normais: a luz passa a ver o relevo de verdade.
 */
export function deslocar(geo, nome, rep, amplitude, pesoVertice = null) {
  if (!amplitude || !alturas.has(nome)) return geo;
  const pos = geo.attributes.position, ns = normaisSoldadas(geo);
  const nivel = nivelPara(espacamentoMedio(geo), rep);
  // escala de amplitude cai quando o detalhe é mais fino que a malha (evita ruído serrilhado)
  for (let i = 0; i < pos.count; i++) {
    const nx = ns[i * 3], ny = ns[i * 3 + 1], nz = ns[i * 3 + 2];
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const h = alturaTri(nome, x, y, z, nx, ny, nz, rep, nivel) * 2 * amplitude * (pesoVertice ? pesoVertice(i) : 1);
    pos.setXYZ(i, x + nx * h, y + ny * h, z + nz * h);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  return geo;
}

// ------------------------------------------------------------------ UV em metros (path tracer)
/** UV por projeção de caixa (eixo dominante da normal), em unidades de repetição da textura. */
export function uvMetros(geo, rep = 1) {
  const pos = geo.attributes.position, nor = geo.attributes.normal; if (!nor) geo.computeVertexNormals();
  const n = geo.attributes.normal, uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = pos.getX(i) / rep, y = pos.getY(i) / rep, z = pos.getZ(i) / rep;
    if (ax >= ay && ax >= az) uv.set([z, y], i * 2); else if (ay >= az) uv.set([x, z], i * 2); else uv.set([x, y], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function areaDe(g) {
  const pos = g.attributes.position, idx = g.index?.array; let a = 0;
  const n = idx ? idx.length : pos.count, v = (i) => (idx ? idx[i] : i);
  for (let i = 0; i < n; i += 3) {
    const ax = pos.getX(v(i)), ay = pos.getY(v(i)), az = pos.getZ(v(i));
    const ux = pos.getX(v(i + 1)) - ax, uy = pos.getY(v(i + 1)) - ay, uz = pos.getZ(v(i + 1)) - az;
    const wx = pos.getX(v(i + 2)) - ax, wy = pos.getY(v(i + 2)) - ay, wz = pos.getZ(v(i + 2)) - az;
    a += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
  }
  return a;
}

/** Relevo completo de uma peça com material texturizado: tesselar, deslocar, UV. */
export function aplicarRelevo(geo, def) {
  const nome = def?.textura; if (!nome) return geo;
  const rep = def.repeticao_m ?? catalogoTexturas[nome]?.tamanho_m?.[0] ?? 2;
  const amp = def.deslocamento_m ?? deslocamentoPadrao(nome);
  let g = geo;
  // relevo abaixo de 5 mm fica com o mapa de normal (geometria não ganharia nada visível)
  if (amp >= 0.005 && temAltura(nome)) {
    const alvo = def.tesselacao_m ?? Math.max(0.012, Math.min(0.2, rep / 24));
    // orçamento pela área: ~2 vértices por célula do espaçamento alvo, com teto por peça
    const orc = Math.min(def.max_vertices ?? 60000, Math.max(400, (2 * areaDe(g)) / (alvo * alvo)));
    g = tesselar(g, alvo, orc);
    deslocar(g, nome, rep, amp);
  }
  return uvMetros(g, rep);
}
