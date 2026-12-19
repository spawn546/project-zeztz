// Natureza procedural para receitas de cenário: terreno, montanhas, rochas e espalhar (scatter) de
// grama e pedras. Tudo determinístico por semente: a mesma receita gera o mesmo mundo sempre.
//
// Passos novos (receitas):
//   { tipo: "terreno", tamanho: [w, d], resolucao: 256, altura: 2.5, frequencia: 0.03 (NÃO use "escala": escala o objeto), semente: 1,
//     planos: [{ centro: [x, z], raio, borda, altura } | { caminho: [[x,z]...], largura, borda, altura }],
//     cores: { grama, seca, terra, neve, rocha }, neve: 0..1 }
//   { tipo: "montanhas", raio: [350, 650], altura: 180, picos: 9, semente, neve: 0.55 }
//   { tipo: "rocha", raio: 1, achatar: 0.6, rugosidade: 0.35, semente, neve: 0.4 }
//   { tipo: "espalhar", forma: "grama"|"flor"|"rocha"|"pedrinha"|"arvore" (especie: "folhosa", cores_folha, esparsas, distancia_min), terreno: "<nome do passo terreno>",
//     area: { centro: [x,z], raio } | { tamanho: [w,d] }, quantidade, escala: [min,max], semente,
//     excluir: [zonas como em planos], cores: ["#..", "#.."], ruido: 0..1 (agrupa em manchas) }
import * as THREE from 'three';
import { amostraAltura, temAltura } from './relevo.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fn, vec2, vec3, float, positionLocal, uv, sin, mix } from 'three/tsl';
import { ruido2 } from './ruido.js';
import { U } from './atmosfera.js';

const perlin = new ImprovedNoise();
export function aleatorio(semente = 1) {
  let a = (semente * 2654435761) >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const fbm = (x, y, z, oit = 5) => { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < oit; i++) { s += a * perlin.noise(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function distSegmento(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; const L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}
/** Distância de um ponto a uma zona (círculo ou caminho). */
export function distZona(z, x, y) {
  if (z.caminho) { let d = Infinity; for (let i = 1; i < z.caminho.length; i++) d = Math.min(d, distSegmento(x, y, ...z.caminho[i - 1], ...z.caminho[i])); return d - (z.largura ?? 4) / 2; }
  return Math.hypot(x - z.centro[0], y - z.centro[1]) - (z.raio ?? 5);
}

/** Altura do terreno em (x, z), mundo local do cenário. */
export function alturaTerreno(p, x, z) {
  const s = p.semente ?? 1, e = p.frequencia ?? 0.03, A = p.altura ?? 2.5;
  let h = fbm(x * e + s * 17.3, s * 3.1, z * e - s * 9.7, 5) * A * 2;
  h += fbm(x * e * 4 + 5, s, z * e * 4 - 3, 3) * A * 0.25;
  for (const pl of p.planos || []) {
    const d = distZona(pl, x, z);
    const w = 1 - suave(0, pl.borda ?? 6, d);
    h = h * (1 - w) + (pl.altura ?? 0) * w;
  }
  return h;
}

/**
 * Coordenadas 1D graduadas: espaçamento fino dentro da faixa de foco, crescendo suavemente até o
 * espaçamento grosso fora dela (tesselação adaptativa sem rachaduras: a malha continua uma grade).
 */
function eixoGraduado(min, max, foco, fino, grosso) {
  const xs = [min]; let x = min;
  const dist = (v) => (foco ? Math.max(foco[0] - v, 0, v - foco[1]) : Infinity);
  while (x < max) {
    const d = dist(x);
    const passo = fino + (grosso - fino) * Math.min(1, d / 18) ** 1.4;
    x = Math.min(max, x + passo); xs.push(x);
  }
  return xs;
}

/** Grade XZ (indexada) com UV em metros / repetição. */
function grade(xs, zs, rep) {
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; pos.set([xs[i], 0, zs[j]], k * 3); uv.set([xs[i] / rep, -zs[j] / rep], k * 2); }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let o = 0;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.set([a, c, b, b, c, d], o); o += 6; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

export function terreno(p) {
  const [W, D] = p.tamanho || [200, 200]; const R = p.resolucao ?? 256;
  let g;
  if (p.foco) {
    const f = p.foco, fino = f.espacamento_m ?? 0.2, grosso = Math.max(W, D) / R;
    g = grade(eixoGraduado(-W / 2, W / 2, f.x, fino, grosso), eixoGraduado(-D / 2, D / 2, f.z, fino, grosso), p.repeticao_m ?? 3);
  } else { g = new THREE.PlaneGeometry(W, D, R, R); g.rotateX(-Math.PI / 2); }
  const pos = g.attributes.position; const cores = new Float32Array(pos.count * 3);
  const pesosA = new Float32Array(pos.count * 4), pesoNeve = new Float32Array(pos.count);
  const C = { grama: '#5e6a46', seca: '#7c7656', terra: '#4f473c', neve: '#d5dade', rocha: '#6c6a66', ...(p.cores || {}) };
  const cc = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, new THREE.Color(v)]));
  const s = p.semente ?? 1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, alturaTerreno(p, x, z));
  }
  g.computeVertexNormals();
  const n = g.attributes.normal; const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i);
    const mancha = fbm(x * 0.08 + s, 2.7, z * 0.08 - s, 4) * 0.5 + 0.5;
    const wSeca = suave(0.45, 0.75, mancha);
    c.copy(cc.grama).lerp(cc.seca, wSeca);
    // terra batida perto dos caminhos e da borda das zonas planas
    let perto = Infinity; for (const pl of p.planos || []) perto = Math.min(perto, Math.abs(distZona(pl, x, z)));
    const wTerra = (1 - suave(0, 2.5, perto)) * 0.55;
    c.lerp(cc.terra, wTerra);
    const inclinacao = 1 - n.getY(i);
    const wRocha = suave(0.18, 0.4, inclinacao);
    c.lerp(cc.rocha, wRocha);
    const neve = fbm(x * 0.05 - 11, s * 1.7, z * 0.05 + 4, 4) * 0.5 + 0.5 + y * 0.04;
    const wNeve = suave(1 - (p.neve ?? 0.3), 1 - (p.neve ?? 0.3) + 0.08, neve) * (1 - suave(0.25, 0.5, inclinacao));
    c.lerp(cc.neve, wNeve);
    // os mesmos lerps como pesos de camada (somam 1) para o material com texturas
    let pg = 1 - wSeca, ps = wSeca, pt = 0, pr = 0, pn = 0;
    for (const [k, wv] of [['t', wTerra], ['r', wRocha], ['n', wNeve]]) { pg *= 1 - wv; ps *= 1 - wv; pt *= 1 - wv; pr *= 1 - wv; pn *= 1 - wv; if (k === 't') pt += wv; else if (k === 'r') pr += wv; else pn += wv; }
    pesosA.set([pg, ps, pt, pr], i * 4); pesoNeve[i] = pn;
    cores.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  g.setAttribute('pesosA', new THREE.BufferAttribute(pesosA, 4)); g.setAttribute('pesoNeve', new THREE.BufferAttribute(pesoNeve, 1));
  if (p.texturas && p.relevo_geo !== false) relevoTerreno(g, p, pesosA, pesoNeve);
  return g;
}

/** Relevo das camadas na geometria: cada camada empurra pela própria altura, ponderada pelo peso dela. */
function relevoTerreno(g, p, pesosA, pesoNeve) {
  const T = p.texturas, rep = p.repeticao_m ?? 3;
  const camadas = ['grama', 'seca', 'terra', 'rocha', 'neve'].map((k) => T[k] || T.grama);
  if (!camadas.some(temAltura)) return;
  const amp = { ...{ grama: 0.03, seca: 0.03, terra: 0.06, rocha: 0.22, neve: 0.05 }, ...(p.deslocamento_camadas || {}) };
  const amps = ['grama', 'seca', 'terra', 'rocha', 'neve'].map((k) => amp[k]);
  const pos = g.attributes.position, idx = g.index?.array;
  // espaçamento local por vértice (para o nível da pirâmide): distância ao vizinho da grade
  const esp = new Float32Array(pos.count).fill(1);
  if (idx) for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 2]; const d = Math.hypot(pos.getX(a) - pos.getX(b), pos.getZ(a) - pos.getZ(b)); esp[a] = Math.min(esp[a] === 1 ? d : esp[a], d); }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const nivel = Math.max(0, Math.min(6, Math.floor(Math.log2(Math.max(1, (esp[i] / rep) * 512 / 1.5)))));
    const ws = [pesosA[i * 4], pesosA[i * 4 + 1], pesosA[i * 4 + 2], pesosA[i * 4 + 3], pesoNeve[i]];
    let h = 0;
    for (let k = 0; k < 5; k++) if (ws[k] > 0.02) h += ws[k] * amostraAltura(camadas[k], x / rep, -z / rep, nivel) * 2 * amps[k];
    pos.setY(i, pos.getY(i) + h);
  }
  g.computeVertexNormals();
}

/** Ruído "ridged" (cristas): 1-|ruído| acumulado, cada oitava pesada pela anterior, dá arestas e vales de erosão. */
function cristas(x, z, s, oit = 7) {
  let soma = 0, amp = 0.5, f = 1, peso = 1;
  for (let i = 0; i < oit; i++) {
    let v = 1 - Math.abs(perlin.noise(x * f + s * 13.1, z * f - s * 7.7, i * 1.7 + s));
    v *= v; v *= peso; peso = Math.min(1, Math.max(0, v * 2));
    soma += v * amp; amp *= 0.5; f *= 2.07;
  }
  return soma;
}

export function montanhas(p) {
  const [R0, R1] = p.raio || [350, 650]; const A = p.altura ?? 180, s = p.semente ?? 3;
  const seg = p.segmentos ?? 900, an = p.aneis ?? 140;
  const g = new THREE.BufferGeometry(); const P = new Float32Array((seg + 1) * (an + 1) * 3); const I = [];
  let k = 0;
  for (let j = 0; j <= an; j++) for (let i = 0; i <= seg; i++) {
    const t = i / seg * Math.PI * 2, u = j / an, r = R0 + (R1 - R0) * u;
    const x = Math.cos(t) * r, z = Math.sin(t) * r;
    // envelope: sobe do sopé, cristas no meio do anel, cai atrás; picos maiores agrupados
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.8);
    const macico = Math.max(0, fbm(x * 0.0022 + s, s * 0.7, z * 0.0022 - s, 3) * 0.5 + 0.55);
    const h = A * env * (0.25 + 1.1 * macico) * cristas(x * 0.0042, z * 0.0042, s) * 1.6;
    P[k++] = x; P[k++] = h - 10; P[k++] = z;
  }
  for (let j = 0; j < an; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  // cores (fallback sem texturas) e pesos de camada: grama no sopé, rocha nas encostas, neve no alto e no plano
  const nn = g.attributes.normal, cnt = P.length / 3;
  const cores = new Float32Array(cnt * 3), pesosA = new Float32Array(cnt * 4), pesoNeve = new Float32Array(cnt);
  const cNeve = new THREE.Color('#e3e7ea'), cRocha = new THREE.Color('#5b5d62'), cBase = new THREE.Color('#4d5442'), c = new THREE.Color();
  const lim = p.neve ?? 0.5;
  for (let i = 0; i < cnt; i++) {
    const x = P[i * 3], y = P[i * 3 + 1] + 10, z = P[i * 3 + 2], ny = nn.getY(i);
    const alto = y / A, inc = 1 - ny;
    const ru = perlin.noise(x * 0.02, y * 0.02, z * 0.02) * 0.12;
    const wRocha = suave(0.06, 0.22, alto + ru) * 0.6 + suave(0.12, 0.35, inc) * 0.6;
    // neve acumula no alto e em superfícies pouco inclinadas; escorre em faixas pelas ravinas
    const wNeve = suave(lim - 0.1, lim + 0.05, alto + ru * 1.5 + (ny - 0.7) * 0.5) * (1 - suave(0.45, 0.7, inc));
    const r = Math.min(1, wRocha);
    let pg = 1 - r, pr = r, pn = 0; pg *= 1 - wNeve; pr *= 1 - wNeve; pn = wNeve;
    pesosA.set([pg, 0, 0, pr], i * 4); pesoNeve[i] = pn;
    c.copy(cBase).lerp(cRocha, r).lerp(cNeve, wNeve);
    cores.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  g.setAttribute('pesosA', new THREE.BufferAttribute(pesosA, 4)); g.setAttribute('pesoNeve', new THREE.BufferAttribute(pesoNeve, 1));
  return g;
}

export function rocha(p) {
  const s = p.semente ?? 1, R = p.raio ?? 1;
  const g = new THREE.IcosahedronGeometry(R, p.detalhe ?? 4);
  const pos = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n = fbm(v.x * 1.6 + s, v.y * 1.6 - s, v.z * 1.6 + s * 2, 5);
    // facetas: quantiza um pouco o ruído para dar cara de pedra lascada
    const f = Math.round(n * 6) / 6 * 0.6 + n * 0.4;
    const r = R * (1 + f * (p.rugosidade ?? 0.35) * 2);
    v.multiplyScalar(r); v.y *= p.achatar ?? 0.65; if (v.y < -R * 0.15) v.y = -R * 0.15 + (v.y + R * 0.15) * 0.2;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const ng = g.toNonIndexed(); ng.computeVertexNormals();
  const cor = new Float32Array(ng.attributes.position.count * 3), c = new THREE.Color(), cr = new THREE.Color(p.cor || '#6f6e6a'), cn = new THREE.Color('#dde1e4'), cm = new THREE.Color('#58613f');
  const nn = ng.attributes.normal, pp = ng.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const topo = nn.getY(i), ruido = perlin.noise(pp.getX(i) * 2 + s, pp.getY(i) * 2, pp.getZ(i) * 2);
    c.copy(cr).multiplyScalar(0.85 + ruido * 0.3).lerp(cm, suave(0.2, 0.6, ruido) * 0.4);
    c.lerp(cn, suave(1 - (p.neve ?? 0.35), 1.05 - (p.neve ?? 0.35), topo + ruido * 0.3));
    cor.set([c.r, c.g, c.b], i * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  return ng;
}

/** Tufo de grama: lâminas curvas afinando até a ponta; uv.y = 0 na base, 1 na ponta. */
export function tufoGrama(semente = 1, laminas = 7, altura = 0.55) {
  const rnd = aleatorio(semente); const partes = [];
  for (let b = 0; b < laminas; b++) {
    const h = altura * (0.55 + rnd() * 0.6), lg = 0.012 + rnd() * 0.01, seg = 4;
    const ang = rnd() * Math.PI * 2, curva = 0.15 + rnd() * 0.3, ox = (rnd() - 0.5) * 0.12, oz = (rnd() - 0.5) * 0.12;
    const P = [], UV = [], N = [], I = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, w = lg * (1 - t * 0.92), y = h * t, desloc = curva * h * t * t;
      for (const lado of [-1, 1]) {
        const lx = lado * w, lz = desloc;
        P.push(ox + Math.cos(ang) * lx - Math.sin(ang) * lz, y, oz + Math.sin(ang) * lx + Math.cos(ang) * lz);
        UV.push((lado + 1) / 2, t); N.push(0, 1, 0);
      }
      if (i < seg) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    partes.push(g);
  }
  return mergeGeometries(partes);
}

/** Flor pequena: haste fina e corola em cartões cruzados. uv.y = 1 marca a corola (a cor da instância vale nela). */
export function tufoFlor(semente = 1, altura = 0.35) {
  const rnd = aleatorio(semente), h = altura * (0.7 + rnd() * 0.5);
  const haste = new THREE.CylinderGeometry(0.004, 0.006, h, 4, 1); haste.translate(0, h / 2, 0);
  { const u = haste.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, 0.3 * (haste.attributes.position.getY(i) / h)); }
  const partes = [haste.toNonIndexed()];
  for (const r of [0, Math.PI / 2, Math.PI / 4]) {
    const g = new THREE.CircleGeometry(0.035 + rnd() * 0.02, 6); g.rotateX(-Math.PI / 2 + 0.5); g.rotateY(r); g.translate(0, h, 0);
    const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, 1);
    partes.push(g.toNonIndexed());
  }
  return mergeGeometries(partes);
}
let matFlor = null;
export function materialFlor() {
  if (matFlor) return matFlor;
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  m.positionNode = Fn(() => {
    const p = positionLocal, t = p.y.mul(2.5).min(1);
    const balanco = sin(U.tempo.mul(2.0).add(p.x.mul(0.5))).mul(0.3).add(0.7);
    return p.add(vec3(U.vento.x, float(0), U.vento.y).mul(t.mul(t).mul(0.12).mul(balanco)));
  })();
  // haste escurecida (a cor da instância é a da flor), corola com a cor cheia
  m.colorNode = vec3(mix(float(0.12), float(1.0), uv().y.greaterThan(0.9).select(float(1), float(0))));
  m.userData.corPath = '#b04a5a';
  matFlor = m;
  return m;
}

let matGrama = null;
/** Material da grama: base escura, ponta clara, balanço pelo vento do shot (U.vento, U.tempo). */
export function materialGrama() {
  if (matGrama) return matGrama;
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92, metalness: 0 });
  m.positionNode = Fn(() => {
    const p = positionLocal;
    const t = uv().y;
    const fase = p.x.mul(0.37).add(p.z.mul(0.29));
    const rajada = ruido2(vec2(p.x.mul(0.08).sub(U.tempo.mul(0.9)), p.z.mul(0.08).add(U.tempo.mul(0.2))), 1, 'b').mul(0.5).add(0.5);
    const balanco = sin(U.tempo.mul(2.3).add(fase)).mul(0.35).add(0.65).mul(rajada.mul(0.8).add(0.4));
    const dobra = t.mul(t).mul(0.28).mul(balanco);
    return p.add(vec3(U.vento.x, float(0), U.vento.y).mul(dobra)).sub(vec3(0, dobra.mul(0.25), 0));
  })();
  m.colorNode = vec3(mix(float(0.32), float(1.0), uv().y));
  m.userData.corPath = '#7d8456';
  matGrama = m;
  return m;
}

/**
 * Divide um InstancedMesh em blocos espaciais (células de `celula` metros no chão), cada um com sua
 * esfera de limites: a GPU só recebe os blocos que a câmera (ou a luz da sombra) enxerga.
 * Geometria e material são os mesmos: nenhum shader novo. Devolve um Group, ou o próprio mesh se for pequeno.
 */
export function emBlocos(im, celula = 16, distMax = 0) {
  const n = im.count; if (n < 64) return im;
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), c = new THREE.Color();
  const celulas = new Map();
  for (let i = 0; i < n; i++) {
    im.getMatrixAt(i, m4); p.setFromMatrixPosition(m4);
    const k = `${Math.floor(p.x / celula)},${Math.floor(p.z / celula)}`;
    if (!celulas.has(k)) celulas.set(k, []); celulas.get(k).push(i);
  }
  if (celulas.size < 2) return im;
  const g = new THREE.Group();
  for (const ids of celulas.values()) {
    const b = new THREE.InstancedMesh(im.geometry, im.material, ids.length);
    ids.forEach((i, j) => { im.getMatrixAt(i, m4); b.setMatrixAt(j, m4); if (im.instanceColor) { im.getColorAt(i, c); b.setColorAt(j, c); } });
    b.instanceMatrix.needsUpdate = true; if (b.instanceColor) b.instanceColor.needsUpdate = true;
    b.computeBoundingSphere(); b.computeBoundingBox?.();
    b.castShadow = im.castShadow; b.receiveShadow = im.receiveShadow;
    b.userData.bloco = true; if (distMax) b.userData.distMax = distMax;
    g.add(b);
  }
  return g;
}

/** Espalha instâncias sobre o terreno. Devolve InstancedMesh (use emBlocos para culling por área). */
export function espalhar(p, terrenoDef, materialPadrao) {
  const rnd = aleatorio(p.semente ?? 7);
  const forma = p.forma || 'grama';
  let geo, mat;
  if (forma === 'grama') { geo = tufoGrama(p.semente ?? 7, p.laminas ?? 7, p.altura ?? 0.5); mat = materialGrama(); }
  else if (forma === 'flor') { geo = tufoFlor(p.semente ?? 7, p.altura ?? 0.35); mat = materialFlor(); }
  else { geo = rocha({ raio: 1, semente: p.semente ?? 3, detalhe: forma === 'pedrinha' ? 1 : 3, rugosidade: 0.4, achatar: 0.55, neve: p.neve ?? 0.3 }); mat = materialPadrao; }
  const n = p.quantidade ?? 1000;
  const im = new THREE.InstancedMesh(geo, mat, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3(), e = new THREE.Euler();
  const cores = (p.cores || ['#6b7a4c', '#8a8458']).map((c) => new THREE.Color(c)); const c = new THREE.Color();
  const [emin, emax] = p.escala || [0.8, 1.3];
  let k = 0, tentativas = 0;
  while (k < n && tentativas < n * 20) {
    tentativas++;
    let x, z;
    if (p.area?.raio) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * p.area.raio; x = (p.area.centro?.[0] ?? 0) + Math.cos(a) * r; z = (p.area.centro?.[1] ?? 0) + Math.sin(a) * r; }
    else { const [w, d] = p.area?.tamanho || [100, 100]; x = (p.area?.centro?.[0] ?? 0) + (rnd() - 0.5) * w; z = (p.area?.centro?.[1] ?? 0) + (rnd() - 0.5) * d; }
    if ((p.excluir || []).some((zn) => distZona(zn, x, z) < 0)) continue;
    if (p.ruido) { const m = fbm(x * 0.06 + 3, 1.1, z * 0.06, 3) * 0.5 + 0.5; if (rnd() > suave(p.ruido - 0.2, p.ruido + 0.25, m)) continue; }
    const y = terrenoDef ? alturaTerreno(terrenoDef, x, z) : 0;
    const esc = emin + (emax - emin) * rnd();
    e.set(forma === 'grama' || forma === 'flor' ? (rnd() - 0.5) * 0.2 : rnd() * 0.5, rnd() * Math.PI * 2, forma === 'grama' || forma === 'flor' ? (rnd() - 0.5) * 0.2 : rnd() * 0.3);
    q.setFromEuler(e); s.set(esc, esc * (forma === 'grama' ? 0.8 + rnd() * 0.5 : 0.7 + rnd() * 0.4), esc); t.set(x, y - (forma === 'grama' || forma === 'flor' ? 0 : esc * 0.15), z);
    im.setMatrixAt(k, m4.compose(t, q, s));
    c.copy(cores[0]).lerp(cores[Math.min(1, cores.length - 1)], rnd()).multiplyScalar(0.85 + rnd() * 0.3);
    im.setColorAt(k, c);
    k++;
  }
  im.count = k;
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere?.();
  im.castShadow = forma !== 'grama' && forma !== 'flor'; im.receiveShadow = true;
  return im;
}

// ---------------------------------------------------------------- árvores (coníferas)
let texAgulhas = null;
/** Textura de um ramo de abeto desenhada em canvas: galho central com camadas de agulhas, fundo transparente. */
function texturaAgulhas() {
  if (texAgulhas) return texAgulhas;
  const W = 256, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); const rnd = aleatorio(99);
  const verdes = ['#1f2d1c', '#26361f', '#2e4026', '#34482b', '#3d5232', '#22301d'];
  // ramificações laterais (o ramo se abre em leque da base para a ponta)
  const ramos = [{ x0: W / 2, y0: H, x1: W / 2, y1: 6, larg: 1 }];
  for (let i = 0; i < 9; i++) { const y = H * (0.12 + i * 0.09), lado = i % 2 ? 1 : -1, comp = W * (0.22 + 0.2 * (1 - i / 9)); ramos.push({ x0: W / 2, y0: y, x1: W / 2 + lado * comp, y1: y - comp * 0.55, larg: 0.6 }); }
  g.lineCap = 'round';
  for (const r of ramos) { g.strokeStyle = '#3a2c20'; g.lineWidth = 3 * r.larg; g.beginPath(); g.moveTo(r.x0, r.y0); g.lineTo(r.x1, r.y1); g.stroke(); }
  for (let camada = 0; camada < 3; camada++) for (const r of ramos) {
    const n = Math.round(Math.hypot(r.x1 - r.x0, r.y1 - r.y0) / 2.2);
    for (let k = 0; k < n; k++) {
      const t = k / n, x = r.x0 + (r.x1 - r.x0) * t, y = r.y0 + (r.y1 - r.y0) * t;
      const dirAng = Math.atan2(r.y1 - r.y0, r.x1 - r.x0);
      for (const lado of [-1, 1]) {
        const a = dirAng + lado * (0.75 + rnd() * 0.5) - 0.25, comp = (9 + rnd() * 9) * (1 - t * 0.35) * (camada === 2 ? 0.7 : 1);
        g.strokeStyle = verdes[Math.floor(rnd() * verdes.length)]; g.globalAlpha = 0.85 + rnd() * 0.15; g.lineWidth = 1.6 + rnd();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * comp, y + Math.sin(a) * comp); g.stroke();
      }
    }
  }
  // geada leve nas pontas
  g.globalAlpha = 0.18; g.fillStyle = '#c9d2cf';
  for (let i = 0; i < 260; i++) { g.beginPath(); g.arc(rnd() * W, rnd() * H * 0.6, 1 + rnd() * 1.5, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  texAgulhas = new THREE.CanvasTexture(cv); texAgulhas.colorSpace = THREE.SRGBColorSpace; texAgulhas.anisotropy = 8;
  return texAgulhas;
}

/** Geometrias de uma conífera: tronco cônico e copa de cartões de ramo em verticilos. Origem na base. */
export function arvoreConifera(semente = 1, altura = 12) {
  const rnd = aleatorio(semente * 7 + 3), H = altura * (0.85 + rnd() * 0.3);
  const raio = 0.17 + H * 0.016;
  const tronco = new THREE.CylinderGeometry(raio * 0.12, raio, H, 10, 8); tronco.translate(0, H / 2, 0);
  { const ps = tronco.attributes.position; for (let i = 0; i < ps.count; i++) { const y = ps.getY(i); ps.setX(i, ps.getX(i) + Math.sin(y * 0.7 + semente) * 0.05); } tronco.computeVertexNormals(); }
  const cartoes = [];
  const base = new THREE.PlaneGeometry(1, 1); base.translate(0, 0.5, 0); // cartão: base do ramo na origem, ponta em +Y
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3();
  const verticilos = Math.round(H * 1.25);
  for (let v = 0; v < verticilos; v++) {
    const u = v / verticilos, y = H * (0.14 + 0.84 * u);
    const L = Math.max(0.35, (H * 0.3) * Math.pow(1 - u, 0.85) * (0.85 + rnd() * 0.3) + 0.25);
    const n = 5 + Math.floor(rnd() * 3), gir = rnd() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const yaw = gir + (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
      const queda = 0.25 + u * 0.15 + (1 - u) * 0.35 + rnd() * 0.15; // ramos de baixo caem mais
      for (const rolo of [0, Math.PI / 2]) {
        // aponta para fora (horizontal), cai pelo peso e gira o cartão no próprio eixo (cartões cruzados)
        e.set(0, yaw, 0, 'YXZ'); q.setFromEuler(e);
        const qh = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 + queda);
        const qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rolo);
        q.multiply(qh).multiply(qr);
        s.set(L * 0.62, L, 1); t.set(0, y, 0);
        const g = base.clone(); g.applyMatrix4(m4.compose(t, q, s)); cartoes.push(g);
      }
    }
  }
  // ponta (guia) vertical
  for (const rolo of [0, Math.PI / 2]) { const g = base.clone(); g.applyMatrix4(m4.compose(new THREE.Vector3(0, H * 0.93, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rolo), new THREE.Vector3(0.5, H * 0.12, 1))); cartoes.push(g); }
  const copa = mergeGeometries(cartoes);
  // normais "esféricas" a partir do eixo: luz suave e volumétrica em vez de cartão chapado
  const ps = copa.attributes.position, nn = copa.attributes.normal;
  for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i); const v = new THREE.Vector3(x, (y - H * 0.55) * 0.35, z).normalize(); nn.setXYZ(i, v.x, v.y + 0.3, v.z); }
  return { tronco, copa, altura: H };
}


/** Árvore folhosa: tronco que se divide em galhos, copa em cachos de cartões cruzados. */
export function arvoreFolhosa(semente = 1, altura = 9) {
  const rnd = aleatorio(semente * 11 + 5), H = altura * (0.85 + rnd() * 0.3);
  const r0 = 0.14 + H * 0.02, fuste = H * (0.38 + rnd() * 0.1);
  const tubos = [], cartoes = [];
  const segmento = (a, b, ra, rb) => {
    const d = b.clone().sub(a), L = d.length();
    const g = new THREE.CylinderGeometry(rb, ra, L, 7, 1); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z);
    tubos.push(g);
  };
  const topo = new THREE.Vector3((rnd() - 0.5) * 0.3, fuste, (rnd() - 0.5) * 0.3);
  segmento(new THREE.Vector3(0, -0.2, 0), topo, r0, r0 * 0.75);
  const cachos = [];
  const galho = (de, dir, comp, raio, nivel) => {
    const ate = de.clone().addScaledVector(dir, comp);
    segmento(de, ate, raio, raio * 0.6);
    if (nivel >= 3) { cachos.push(ate); return; }
    if (nivel >= 1) cachos.push(de.clone().lerp(ate, 0.6));
    const n = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const nd = dir.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.3, 0.35 + rnd() * 0.4, (rnd() - 0.5) * 1.3)).normalize();
      galho(ate, nd, comp * (0.62 + rnd() * 0.18), raio * 0.62, nivel + 1);
    }
  };
  const principais = 3 + Math.floor(rnd() * 2), gir = rnd() * 6.28;
  for (let i = 0; i < principais; i++) {
    const a = gir + (i / principais) * Math.PI * 2;
    galho(topo, new THREE.Vector3(Math.cos(a) * 0.7, 0.75, Math.sin(a) * 0.7).normalize(), H * 0.26, r0 * 0.6, 0);
  }
  const base = new THREE.PlaneGeometry(1, 1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  for (const c of cachos) {
    const tam = H * (0.24 + rnd() * 0.1);
    for (let k = 0; k < 4; k++) {
      e.set((rnd() - 0.5) * 0.9, (k / 4) * Math.PI + rnd() * 0.3, (rnd() - 0.5) * 0.9); q.setFromEuler(e);
      sc.set(tam, tam * 0.85, 1);
      const g = base.clone(); g.applyMatrix4(m4.compose(c.clone().add(new THREE.Vector3(0, tam * 0.15, 0)), q, sc)); cartoes.push(g);
    }
    // cartão deitado por cima: a copa não fica oca vista de cima (câmera aérea)
    const g = base.clone(); g.applyMatrix4(m4.compose(c.clone().add(new THREE.Vector3(0, tam * 0.3, 0)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), sc.set(tam, tam, 1))); cartoes.push(g);
  }
  const copa = mergeGeometries(cartoes);
  const ps = copa.attributes.position, nn = copa.attributes.normal, cy = fuste + H * 0.3;
  for (let i = 0; i < ps.count; i++) { const v = new THREE.Vector3(ps.getX(i), (ps.getY(i) - cy) * 0.8, ps.getZ(i)).normalize(); nn.setXYZ(i, v.x, v.y + 0.25, v.z); }
  return { tronco: mergeGeometries(tubos.map((g) => g.toNonIndexed())), copa, altura: H };
}

const texFolhas = new Map();
function texturaFolhas(cores) {
  const chave = cores.join(); if (texFolhas.has(chave)) return texFolhas.get(chave);
  const W = 256, cv = document.createElement('canvas'); cv.width = cv.height = W;
  const g = cv.getContext('2d'), rnd = aleatorio(31);
  for (let i = 0; i < 1400; i++) {
    const a = rnd() * 6.28, r = Math.pow(rnd(), 0.7) * W * 0.47, x = W / 2 + Math.cos(a) * r, y = W / 2 + Math.sin(a) * r * 0.9;
    g.save(); g.translate(x, y); g.rotate(rnd() * 6.28); g.fillStyle = cores[Math.floor(rnd() * cores.length)]; g.globalAlpha = 0.9;
    g.beginPath(); g.ellipse(0, 0, 3 + rnd() * 4, 1.6 + rnd() * 2, 0, 0, 7); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texFolhas.set(chave, t); return t;
}
export function materialFolhas(cores = ['#7a1f1c', '#9c2a22', '#b8432c', '#5e1a1d', '#c4572f']) {
  return new THREE.MeshStandardMaterial({ name: 'folhas', map: texturaFolhas(cores), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
}

let matCopa = null;
export function materialCopa() {
  return (matCopa ||= new THREE.MeshStandardMaterial({ name: 'agulhas', map: texturaAgulhas(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.88, metalness: 0 }));
}

/** Espalha coníferas: devolve um Group com InstancedMesh de tronco e copa por variante. */
export function espalharArvores(p, terrenoDef, materialTronco) {
  const rnd = aleatorio(p.semente ?? 41);
  const folhosa = p.especie === 'folhosa';
  const variantes = Array.from({ length: p.variantes ?? 3 }, (_, i) => (folhosa ? arvoreFolhosa : arvoreConifera)((p.semente ?? 41) + i * 13, p.altura ?? (folhosa ? 9 : 12)));
  const matFolha = folhosa ? materialFolhas(p.cores_folha) : materialCopa();
  const lugares = [];
  let tent = 0; const n = p.quantidade ?? 60;
  while (lugares.length < n && tent < n * 40) {
    tent++;
    let x, z;
    if (p.area?.raio) { const a = rnd() * Math.PI * 2, r = (p.area.raio_min ?? 0) + Math.sqrt(rnd()) * (p.area.raio - (p.area.raio_min ?? 0)); x = (p.area.centro?.[0] ?? 0) + Math.cos(a) * r; z = (p.area.centro?.[1] ?? 0) + Math.sin(a) * r; }
    else { const [w, d] = p.area?.tamanho || [100, 100]; x = (p.area?.centro?.[0] ?? 0) + (rnd() - 0.5) * w; z = (p.area?.centro?.[1] ?? 0) + (rnd() - 0.5) * d; }
    if ((p.excluir || []).some((zn) => distZona(zn, x, z) < 0)) continue;
    // aglomera em bosques: só aceita onde o ruído de bosque é alto
    if (!p.esparsas) { const b = fbm(x * 0.025 + 7, 3.3, z * 0.025 - 2, 3) * 0.5 + 0.5; if (rnd() > suave(0.42, 0.62, b)) continue; }
    if (lugares.some((l) => Math.hypot(l[0] - x, l[1] - z) < (p.distancia_min ?? 2.2))) continue;
    lugares.push([x, z]);
  }
  const grupo = new THREE.Group(); grupo.name = p.nome; grupo.userData = { passo: p.nome, tipo: 'espalhar', fundo: true };
  const porVar = variantes.map(() => []);
  for (const l of lugares) porVar[Math.floor(rnd() * variantes.length)].push(l);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3();
  variantes.forEach((v, i) => {
    const L = porVar[i]; if (!L.length) return;
    const tr = new THREE.InstancedMesh(v.tronco, materialTronco, L.length), cp = new THREE.InstancedMesh(v.copa, matFolha, L.length);
    L.forEach(([x, z], k) => {
      const y = terrenoDef ? alturaTerreno(terrenoDef, x, z) : 0;
      const esc = (p.escala?.[0] ?? 0.7) + ((p.escala?.[1] ?? 1.25) - (p.escala?.[0] ?? 0.7)) * rnd();
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2); s.set(esc, esc * (0.9 + rnd() * 0.2), esc); t.set(x, y - 0.15, z);
      m4.compose(t, q, s); tr.setMatrixAt(k, m4); cp.setMatrixAt(k, m4);
    });
    for (const im of [tr, cp]) { im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere?.(); grupo.add(emBlocos(im, 40)); }
  });
  return grupo;
}
