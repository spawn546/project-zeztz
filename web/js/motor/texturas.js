// Materiais com textura PBR (biblioteca em /texturas, catálogo em texturas/catalogo.json).
// Projeção TRIPLANAR em metros: não depende de UV, então funciona em qualquer primitiva, booleana ou
// peça deformada pelo rig (usa a posição de repouso, a textura gruda na superfície ao animar).
//
// Material de receita:
//   { "textura": "Metal016", "repeticao_m": 1.5, "cor": "#ffffff" (tinta multiplicada),
//     "rugosidade": 1 (multiplica o mapa), "metalico": 1 (multiplica o mapa, se houver), "relevo": 1 }
// Terreno (passo "terreno"):
//   "texturas": { "grama": "Grass001", "seca": "Grass001", "terra": "Ground037", "rocha": "Rock030", "neve": "Snow015" },
//   "repeticao_m": 3, "tinta_seca": "#c9b98a"
import * as THREE from 'three';
import {
  Fn, texture, positionGeometry, normalGeometry, normalLocal, positionWorld, normalWorld, abs, pow, vec2, vec3, vec4, float,
  mix, normalize, transformNormalToView, dot, step, fract, materialColor, materialRoughness, materialMetalness, attribute, mx_noise_float, clamp,
} from 'three/tsl';
import { ruido2 } from './ruido.js';

export let catalogoTexturas = {};
export async function carregarCatalogoTexturas() {
  try { catalogoTexturas = await (await fetch('/texturas/catalogo.json', { cache: 'no-store' })).json(); } catch { catalogoTexturas = {}; }
  return catalogoTexturas;
}

const carregador = new THREE.TextureLoader();
const cache = new Map();
function tex(caminho, cor) {
  const k = caminho + (cor ? ':c' : '');
  if (!cache.has(k)) {
    const t = carregador.load('/texturas/' + caminho, (tt) => {
      // cor média (para o substituto clássico do path tracer)
      try { const cv = document.createElement('canvas'); cv.width = cv.height = 4; const g = cv.getContext('2d'); g.drawImage(tt.image, 0, 0, 4, 4);
        const d = g.getImageData(0, 0, 4, 4).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
        tt.userData.media = new THREE.Color().setRGB(r / 4080, gg / 4080, b / 4080, THREE.SRGBColorSpace); } catch {}
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = cor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    cache.set(k, t);
  }
  return cache.get(k);
}

const pesosTri = (n) => { const w = pow(abs(n), vec3(4)); return w.div(w.x.add(w.y).add(w.z)); };
/** Amostra triplanar de um mapa (cor ou escalar). */
const tri = (t, p, w) => texture(t, p.zy).mul(w.x).add(texture(t, p.xz).mul(w.y)).add(texture(t, p.xy).mul(w.z));
/** Normal triplanar (mistura "whiteout"): devolve normal no mesmo espaço de n. */
function triNormal(t, p, n, w, forca) {
  const amostra = (uv) => { const c = texture(t, uv).xyz.mul(2).sub(1); return vec3(c.xy.mul(forca), c.z); };
  const tx = amostra(p.zy), ty = amostra(p.xz), tz = amostra(p.xy);
  const nx = vec3(tx.xy.add(n.zy), abs(tx.z).mul(n.x)).zyx;
  const ny = vec3(ty.xy.add(n.xz), abs(ty.z).mul(n.y)).xzy;
  const nz = vec3(tz.xy.add(n.xy), abs(tz.z).mul(n.z));
  return normalize(nx.mul(w.x).add(ny.mul(w.y)).add(nz.mul(w.z)));
}
/** Variação de baixa frequência para quebrar a repetição do ladrilho. */
const variacao = (p) => ruido2(p.xz.add(p.yy.mul(0.5)), 0.045, 'a').mul(0.5).add(0.5).mul(0.3).add(0.85);

/** Cria um MeshPhysicalNodeMaterial texturizado ou null se a textura não estiver no catálogo. */
export function materialTexturizado(nome, d) {
  const c = catalogoTexturas[d.textura] || (d.listras ? { mapas: {} } : null);
  if (!c) return null;
  const m = new THREE.MeshPhysicalNodeMaterial({
    name: nome, color: new THREE.Color(d.cor || '#ffffff'),
    roughness: d.rugosidade ?? 1, metalness: d.metalico ?? (c.mapas.metalico ? 1 : 0),
    clearcoat: d.verniz ?? 0, clearcoatRoughness: 0.2,
  });
  const esc = 1 / (d.repeticao_m ?? c.tamanho_m?.[0] ?? 2);
  const p = positionGeometry.mul(esc), w = pesosTri(normalGeometry);
  const base = c.mapas.cor ? tri(tex(c.mapas.cor, true), p, w).rgb : vec3(1);
  if (d.listras) {
    // faixas de perigo em metros, no espaço local da peça: { cores: [a, b], largura_m, angulo (graus no plano XY) }
    const L = d.listras, ca = new THREE.Color(L.cores?.[0] || '#e07a1f'), cb = new THREE.Color(L.cores?.[1] || '#1b1b1b');
    const ang = THREE.MathUtils.degToRad(L.angulo ?? 45);
    const u = positionGeometry.x.mul(Math.cos(ang)).add(positionGeometry.y.mul(Math.sin(ang))).add(positionGeometry.z.mul(Math.cos(ang) * 0.0001));
    const faixa = step(0.5, fract(u.div(L.largura_m ?? 0.15).mul(0.5)));
    // sujeira: luminância da textura (se houver) escurece a pintura nas marcas
    const sujeira = c.mapas.cor ? mix(float(1), dot(base, vec3(0.299, 0.587, 0.114)).mul(1.9), 0.55) : float(1);
    m.colorNode = mix(vec3(ca.r, ca.g, ca.b), vec3(cb.r, cb.g, cb.b), faixa).mul(sujeira);
  } else m.colorNode = base.mul(materialColor).mul(variacao(positionGeometry));
  if (c.mapas.opacidade) { m.opacityNode = tri(tex(c.mapas.opacidade), p, w).r; m.alphaTest = 0.5; m.side = THREE.DoubleSide; }
  if (c.mapas.rugosidade) m.roughnessNode = tri(tex(c.mapas.rugosidade), p, w).r.mul(materialRoughness);
  if (c.mapas.metalico) m.metalnessNode = tri(tex(c.mapas.metalico), p, w).r.mul(materialMetalness);
  if (c.mapas.ao) m.aoNode = mix(float(1), tri(tex(c.mapas.ao), p, w).r, 0.8);
  if (c.mapas.normal) m.normalNode = transformNormalToView(triNormal(tex(c.mapas.normal), p, normalLocal, w, float(d.relevo ?? 1)));
  if (d.emissivo) { m.emissive = new THREE.Color(d.emissivo); m.emissiveIntensity = d.intensidade_emissiva ?? 1; }
  m.userData.def = d; m.userData.textura = d.textura || 'listras'; if (c.mapas.cor) m.userData.mapaCor = tex(c.mapas.cor, true); if (d.listras) m.userData.corPath = d.listras.cores?.[0] || '#e07a1f';
  return m;
}

/**
 * Terreno com várias texturas misturadas por pesos de vértice (atributos pesosA = grama, seca, terra, rocha
 * e pesoNeve), projetadas de cima em coordenadas de mundo. Falta de textura no catálogo: devolve null.
 */
export function materialTerreno(def) {
  const T = def.texturas || {};
  const camadas = ['grama', 'seca', 'terra', 'rocha', 'neve'].map((k) => catalogoTexturas[T[k] || T.grama]);
  if (camadas.some((c) => !c)) return null;
  const m = new THREE.MeshPhysicalNodeMaterial({ name: 'terreno', roughness: 1, metalness: 0 });
  const esc = 1 / (def.repeticao_m ?? 3);
  const pw = positionWorld.mul(esc), w = pesosTri(normalLocal);
  const pa = attribute('pesosA', 'vec4'), pn = attribute('pesoNeve', 'float');
  const tinta = new THREE.Color(def.tinta_seca || '#c9b98a');
  // cor: duas escalas da mesma textura reduzem a repetição visível à distância
  const cor = (c) => mix(tri(tex(c.mapas.cor, true), pw, w), tri(tex(c.mapas.cor, true), pw.mul(0.19).add(0.37), w), 0.35).rgb;
  // limite de 16 texturas por shader (WebGPU): no terreno só cor e normal; rugosidade fixa por camada
  const RUG = [0.95, 0.97, 0.9, 0.8, 0.55];
  const rug = (c, i) => float(RUG[i]);
  const [G, S, Te, R, N] = camadas;
  const pesos = [pa.x, pa.y, pa.z, pa.w, pn];
  // neve: a textura dá o relevo e a sujeira, mas a cor puxa para o branco frio (Snow015 sozinha é escura)
  const neveCor = mix(cor(N), vec3(0.86, 0.89, 0.92), float(def.brancura_neve ?? 0.6));
  const cores = [cor(G), cor(S).mul(vec3(tinta.r, tinta.g, tinta.b)).mul(1.6), cor(Te), cor(R), neveCor];
  let soma = vec3(0), sr = float(0);
  cores.forEach((c, i) => { soma = soma.add(c.mul(pesos[i])); });
  camadas.forEach((c, i) => { sr = sr.add(rug(c, i).mul(pesos[i])); });
  m.colorNode = soma.mul(variacao(positionWorld));
  m.roughnessNode = clamp(sr, 0.3, 1);
  // normal: mistura as normais das camadas pelos mesmos pesos
  let nn = vec3(0);
  camadas.forEach((c, i) => { if (c.mapas.normal) nn = nn.add(triNormal(tex(c.mapas.normal), pw, normalLocal, w, float(def.relevo ?? 1)).mul(pesos[i])); });
  m.normalNode = transformNormalToView(normalize(nn.add(normalLocal.mul(0.001))));
  m.userData.def = def; m.userData.textura = 'terreno'; m.userData.corPath = '#ffffff';
  return m;
}

/** Mapas clássicos (UV) da textura, para o substituto do path tracer. Listras viram uma CanvasTexture. */
export function mapasClassicos(d) {
  const o = {};
  const c = catalogoTexturas[d?.textura];
  if (d?.listras) {
    const L = d.listras, cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d'); g.fillStyle = L.cores?.[1] || '#1b1b1b'; g.fillRect(0, 0, 256, 256);
    // faixas retas (ladrilham) e o ângulo vai no transform da textura
    g.fillStyle = L.cores?.[0] || '#e07a1f'; for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 32, 256);
    const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; ct.wrapS = ct.wrapT = THREE.RepeatWrapping;
    // período das faixas = 2 × largura (m); UV está em unidades de repeticao_m
    const rep = d.repeticao_m ?? 2, k = rep / (2 * (L.largura_m ?? 0.15)) / 4;
    ct.repeat.set(k, k); ct.center.set(0.5, 0.5); ct.rotation = ((90 - (L.angulo ?? 45)) * Math.PI) / 180; o.map = ct;
  } else if (c?.mapas.cor) o.map = tex(c.mapas.cor, true);
  if (c?.mapas.normal) o.normalMap = tex(c.mapas.normal);
  if (c?.mapas.rugosidade) o.roughnessMap = tex(c.mapas.rugosidade);
  if (c?.mapas.metalico) o.metalnessMap = tex(c.mapas.metalico);
  if (c?.mapas.opacidade) o.alphaMap = tex(c.mapas.opacidade);
  return o;
}

void vec2; void vec4; void normalWorld;
