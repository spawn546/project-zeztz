// Resposta do mundo à chuva (truques de jogo para "enganar o olho"):
//   molhado   superfícies escurecem (água preenche o poro), ganham verniz e brilho, filetes escorrem
//             pelas faces verticais; acumula com o tempo de chuva do shot (U.molhado 0..1)
//   poças     manchas planas do cenário viram espelho escuro com ONDINHAS de pingo (normal procedural)
//   respingos coroas e anéis onde a chuva bate no chão perto da câmera e nos ombros dos personagens
//   luz       as gotas acendem perto das luzes fortes (contraluz da chuva, o truque que vende a cena)
// Tudo é função do quadro (tempo do shot), igual no viewport e no render.
import * as THREE from 'three';
import {
  Fn, uniform, float, vec2, vec3, vec4, positionWorld, normalWorld, materialColor, materialRoughness, materialClearcoat, mix, smoothstep, clamp,
  hash, floor, fract, length, exp, sin, cos, normalize, transformNormalToView, mx_noise_float, max, abs, uv, attribute,
  cameraPosition, positionLocal, normalView, instanceIndex,
} from 'three/tsl';
import { ruido2 } from './ruido.js';
import { U, luzesChuva } from './atmosfera.js';


// ------------------------------------------------------------------ materiais molhados
const ondinhas = Fn(([p]) => {
  // duas grades de células defasadas; cada célula tem um anel que nasce, abre e some no seu ritmo
  const g = vec2(0).toVar();
  for (const [cel, off, sal] of [[0.55, 0.0, 1.0], [0.42, 0.21, 7.0]]) {
    const q = p.add(off).div(cel);
    const id = floor(q), f = fract(q).sub(0.5);
    const h1 = hash(id.x.add(id.y.mul(157)).add(sal * 31));
    const h2 = hash(id.x.mul(13).add(id.y.mul(71)).add(sal * 17));
    const h3 = hash(id.x.mul(29).add(id.y.mul(43)).add(sal * 5));
    const d = f.sub(vec2(h2, h3).sub(0.5).mul(0.5)).mul(cel);
    const r = length(d).add(1e-4);
    const per = h1.mul(0.5).add(0.6);
    const fase = fract(U.tempo.div(per).add(h1));
    const x = r.sub(fase.mul(0.22));
    const amp = float(1).sub(fase).pow(2).mul(U.chuva);
    // derivada de exp(-x²k)·cos(wx) em r
    const env = exp(x.mul(x).mul(-1400));
    const dh = env.mul(sin(x.mul(110)).mul(-110)).add(env.mul(cos(x.mul(110))).mul(x.mul(-2800))).mul(amp).mul(0.0025);
    g.addAssign(d.div(r).mul(dh));
  }
  return g;
});

/** Liga a umidade num material (uma vez). cenario: poças nas partes planas. */
export function molhar(m, { cenario = false } = {}) {
  if (!m || m.userData.molhado || !m.isNodeMaterial) return m;
  m.userData.molhado = true;
  const baseCor = m.colorNode || materialColor;
  const baseRug = m.roughnessNode || materialRoughness;
  // propriedades do material como uniform (materialRoughness, materialClearcoat), nunca float(valor):
  // constante no grafo vira um programa de shader por material (443 programas no showcase)
  const poroso = clamp(materialRoughness.mul(1.3).sub(0.15), 0.25, 1);
  const cima = smoothstep(-0.1, 0.85, normalWorld.y);
  const w = U.molhado.mul(mix(float(0.55), float(1), cima));
  // filetes: ruído esticado na vertical correndo para baixo com o tempo, só nas faces em pé
  const pw = positionWorld;
  const fio = ruido2(vec2(pw.x.add(pw.z).mul(9), pw.y.mul(1.1).add(U.tempo.mul(1.4))), 1, 'r').mul(0.5).add(0.5);
  const filete = smoothstep(0.62, 0.8, fio).mul(float(1).sub(cima)).mul(U.molhado);
  let poca = float(0);
  if (cenario) {
    const n = ruido2(pw.xz, 0.33, 'g').mul(0.5).add(0.5)
      .add(ruido2(pw.xz, 1.7, 'r', [0.37, 0.71]).mul(0.12));
    const plano = smoothstep(0.93, 0.985, normalWorld.y);
    poca = smoothstep(0.6, 0.66, n.sub(float(1).sub(U.molhado).mul(0.25))).mul(plano).mul(smoothstep(0.3, 0.8, U.molhado));
  }
  const escurece = w.mul(poroso).mul(0.45).add(filete.mul(0.12)).add(poca.mul(0.5));
  m.colorNode = baseCor.mul(float(1).sub(clamp(escurece, 0, 0.75)));
  m.roughnessNode = clamp(mix(baseRug, float(0.14), clamp(w.mul(0.8).add(filete.mul(0.5)), 0, 0.92)), 0.02, 1).mul(float(1).sub(poca)).add(poca.mul(0.03));
  if ('clearcoatNode' in m) {
    m.clearcoatNode = max(materialClearcoat, clamp(w.mul(0.7).add(filete).add(poca), 0, 1));
    m.clearcoatRoughnessNode = mix(float(0.12), float(0.02), poca);
  }
  if (cenario) {
    // poça: normal quase plana (espelho) com as ondinhas dos pingos
    const g = ondinhas(pw.xz);
    const nPoca = transformNormalToView(normalize(vec3(g.x.negate(), 1, g.y.negate())));
    const nBase = m.normalNode || normalView;
    m.normalNode = normalize(mix(nBase, nPoca, poca));
  }
  m.needsUpdate = true;
  return m;
}

/** Molha todos os materiais de uma instância (personagem: sem poças). */
export function molharInstancia(inst) {
  const cenario = inst.receita?.tipo !== 'personagem';
  const vistos = new Set();
  inst.raiz.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) { if (!m || vistos.has(m)) continue; vistos.add(m); molhar(m, { cenario: cenario && !o.isInstancedMesh }); }
  });
}

/** Umidade acumulada até o quadro q: a chuva molha em ~5 s e seca devagar. */
export function umidadeNoQuadro(chuvaEm, q, fps, inicial = 0) {
  let w = inicial;
  for (let i = 0; i <= q; i += 2) { const c = chuvaEm(i); w += c > 0.02 ? (c * 2) / (fps * 5) : -(2 / (fps * 60)); w = Math.min(1, Math.max(0, w)); }
  return w;
}

// ------------------------------------------------------------------ respingos
const N_CHAO = 2200, N_CORPO = 260;
/**
 * Respingos: coroas (riscos curtos que abrem para cima e caem) e anéis no chão. Posições
 * recalculadas na CPU a cada quadro (determinístico por quadro e câmera), altura pela função de chão.
 */
export function criarRespingos() {
  const N = N_CHAO + N_CORPO;
  const dados = new Float32Array(N * 4); // x, y, z, escala
  const vida = new Float32Array(N);       // 0..1 (≥1 = escondido)
  const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
  const g1 = new THREE.InstancedBufferGeometry().copy(geo); g1.instanceCount = N;
  const aD = new THREE.InstancedBufferAttribute(dados, 4); aD.setUsage(THREE.DynamicDrawUsage);
  const aV = new THREE.InstancedBufferAttribute(vida, 1); aV.setUsage(THREE.DynamicDrawUsage);
  g1.setAttribute('respingo', aD); g1.setAttribute('vida', aV);

  // coroa: billboard vertical com 5 riscos que abrem em leque
  const coroa = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: true });
  const R = attribute('respingo', 'vec4'), V = attribute('vida', 'float');
  coroa.positionNode = Fn(() => {
    const p = R.xyz;
    const d = normalize(cameraPosition.xz.sub(p.xz).add(vec2(1e-4, 0)));
    const dir = vec3(d.y.negate(), 0, d.x);
    const s = R.w.mul(V.mul(0.7).add(0.3));
    const esconde = V.greaterThanEqual(1);
    const pos = p.add(dir.mul(positionLocal.x.mul(s))).add(vec3(0, positionLocal.y.add(0.5).mul(s).mul(0.8), 0));
    return esconde.select(vec3(0, -1000, 0), pos);
  })();
  coroa.colorNode = vec3(0.86, 0.9, 0.95);
  coroa.opacityNode = Fn(() => {
    const u = uv().sub(vec2(0.5, 0));
    let a = float(0);
    for (let k = -2; k <= 2; k++) {
      // risco k: sai do centro da base com inclinação k, comprimento cresce com a vida
      const inc = k * 0.22;
      const t = u.y.div(max(V.mul(0.9).add(0.1), 0.05));
      const x = u.x.sub(u.y.mul(inc));
      a = a.add(exp(x.mul(x).mul(-2600)).mul(smoothstep(1.0, 0.6, t)).mul(smoothstep(0.0, 0.08, u.y)));
    }
    return clamp(a, 0, 1).mul(float(1).sub(V).pow(1.5)).mul(0.55);
  })();
  const mCoroa = new THREE.Mesh(g1, coroa);
  mCoroa.name = '__respingos'; mCoroa.frustumCulled = false; mCoroa.renderOrder = 6; mCoroa.userData.atmosfera = true;

  // anel no chão: quad horizontal com um aro que abre
  const g2 = new THREE.InstancedBufferGeometry().copy(geo); g2.instanceCount = N_CHAO;
  g2.setAttribute('respingo', aD); g2.setAttribute('vida', aV);
  const anel = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: true });
  anel.positionNode = Fn(() => {
    const s = R.w.mul(1.6);
    const esconde = V.greaterThanEqual(1);
    return esconde.select(vec3(0, -1000, 0), R.xyz.add(vec3(positionLocal.x.mul(s), 0.004, positionLocal.y.mul(s))));
  })();
  anel.colorNode = vec3(0.8, 0.85, 0.9);
  anel.opacityNode = Fn(() => {
    const r = length(uv().sub(0.5)).mul(2);
    const x = r.sub(V.mul(0.9).add(0.1));
    return exp(x.mul(x).mul(-500)).mul(float(1).sub(V)).mul(0.35);
  })();
  const mAnel = new THREE.Mesh(g2, anel);
  mAnel.name = '__aneis'; mAnel.frustumCulled = false; mAnel.renderOrder = 6; mAnel.userData.atmosfera = true;

  const grupo = new THREE.Group(); grupo.name = '__respingos_grupo'; grupo.userData.atmosfera = true;
  grupo.add(mCoroa, mAnel);

  const rnd = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const _f = new THREE.Vector3(), _p = new THREE.Vector3();
  let pontosCorpo = [];

  /** Pontos de pouso nos personagens: vértices voltados para cima das peças rígidas. */
  function prepararCorpos(instancias) {
    pontosCorpo = [];
    for (const inst of instancias.values()) {
      if (inst.receita?.tipo !== 'personagem') continue;
      inst.raiz.traverse((o) => {
        if (!o.isMesh || o.isSkinnedMesh) return;
        const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal;
        if (!pos || !nor) return;
        const passo = Math.max(1, Math.floor(pos.count / 40));
        for (let i = 0; i < pos.count; i += passo) if (nor.getY(i) > 0.55) pontosCorpo.push({ o, p: new THREE.Vector3().fromBufferAttribute(pos, i) });
      });
    }
  }

  /** Atualiza os respingos para o quadro (tempo t em s) e a câmera. */
  function atualizar(t, cam, solo, chuva) {
    if (chuva <= 0.01) { grupo.visible = false; return; }
    grupo.visible = true;
    cam.getWorldDirection(_f); _f.y = 0; _f.normalize();
    const cx = cam.position.x + _f.x * 7, cz = cam.position.z + _f.z * 7;
    const ativos = Math.floor(N_CHAO * Math.min(1, chuva));
    const VIDA = 0.28;
    for (let i = 0; i < N_CHAO; i++) {
      if (i >= ativos) { vida[i] = 2; continue; }
      const o = rnd(i, 1) * VIDA, k = Math.floor((t + o) / VIDA), u = ((t + o) / VIDA) - k;
      const ang = rnd(i, k * 1.7 + 3) * Math.PI * 2, rr = Math.sqrt(rnd(i * 3.1, k + 9)) * 13;
      let x = cx + Math.cos(ang) * rr, z = cz + Math.sin(ang) * rr;
      // quantiza a altura em 0,25 m (o chão do cenário é consultado por raycast e fica em cache)
      const y = solo ? solo(Math.round(x * 4) / 4, Math.round(z * 4) / 4) : 0;
      dados.set([x, y, z, 0.07 + rnd(i, k) * 0.07], i * 4); vida[i] = u;
    }
    // nos personagens: ombros, cabeça, costas, placas do tigre
    for (let j = 0; j < N_CORPO; j++) {
      const i = N_CHAO + j;
      if (!pontosCorpo.length || j >= N_CORPO * Math.min(1, chuva)) { vida[i] = 2; continue; }
      const o = rnd(j, 5) * VIDA, k = Math.floor((t + o) / VIDA), u = ((t + o) / VIDA) - k;
      const pc = pontosCorpo[Math.floor(rnd(j, k * 3.3) * pontosCorpo.length)];
      _p.copy(pc.p).applyMatrix4(pc.o.matrixWorld);
      dados.set([_p.x, _p.y, _p.z, 0.035 + rnd(j, k) * 0.03], i * 4); vida[i] = u;
    }
    aD.needsUpdate = true; aV.needsUpdate = true;
  }
  return { grupo, atualizar, prepararCorpos };
}

// ------------------------------------------------------------------ chuva acesa pelas luzes
/** Escolhe as luzes que mais iluminam a região da câmera. */
export function escolherLuzesChuva(luzes, cam) {
  const lista = [];
  for (const { luz: L } of luzes.values()) {
    if (!L.visible || L.isDirectionalLight || L.isAmbientLight) continue;
    const d = L.position.distanceTo(cam.position);
    lista.push({ L, peso: L.intensity / (1 + d * d * 0.02) });
  }
  lista.sort((a, b) => b.peso - a.peso);
  luzesChuva.forEach((u, i) => {
    const x = lista[i];
    if (!x) { u.pos.value.set(0, -999, 0); u.cor.value.setRGB(0, 0, 0); return; }
    u.pos.value.copy(x.L.position);
    // intensidade física (cd) → brilho na gota: comprime para não estourar
    const k = Math.min(3, Math.sqrt(x.L.intensity) * 0.05);
    u.cor.value.copy(x.L.color).multiplyScalar(k);
  });
}

void vec4; void abs; void instanceIndex;
