// Atmosfera do shot: céu com nuvens carregadas, chuva e pós-processamento (bloom, cor, vinheta, grão).
// Tudo roda na GPU (TSL) e é guiado pelo TEMPO DO SHOT (quadro / fps), nunca pelo relógio:
// o mesmo quadro sempre sai igual no viewport e no render.
//
// shot.ambiente:
//   ceu:   { tipo: "tempestade", zenite, horizonte, meio (faixa rosa/roxa do entardecer), halo_sol 0..2, cor_halo, nuvem_clara, nuvem_escura, cobertura 0..1, escala, velocidade, direcao [x,z],
//            volumetricas: base/topo (m), densidade, absorcao, luz_sol, sol [x,y,z] }
//   chuva: número 0..1 ou { keys: [{ q, v }] } (intensidade ao longo do shot), vento_chuva [x,z]
//   vento: { forca, direcao [x,z] } (grama e chuva)
// shot.pos (pós): { bloom, bloom_raio, bloom_limiar, exposicao, contraste, saturacao, temperatura, sombras [r,g,b], vinheta, grao }
import * as THREE from 'three';
import {
  sRGBTransferOETF,
  Fn, uniform, vec2, vec3, vec4, float, positionLocal, positionWorld, cameraPosition, instanceIndex, hash, mod, mix,
  smoothstep, normalize, max, min, abs, clamp, dot, uv, sin, exp, mx_fractal_noise_float, pass, renderOutput, screenUV, screenCoordinate, floor, perspectiveDepthToViewZ, length, pow, Loop, If, Break,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { estagioVfx } from './vfx.js';

/** Uniforms globais da atmosfera (um conjunto por cena). */
/** Semente por pixel: coordenada inteira de tela + quadro, sem padrão linear (que vira riscos). */
const ruidoPixel = (U, sal = 0) => hash(floor(screenCoordinate.x).add(floor(screenCoordinate.y).mul(8192)).add(U.quadro.mul(1543).add(sal * 7919)));

export function criarUniforms() {
  return {
    tempo: uniform(0),
    quadro: uniform(0),
    zenite: uniform(new THREE.Color('#5b626b')),
    horizonte: uniform(new THREE.Color('#8d949b')),
    // entardecer: faixa do meio (rosa/roxo) entre horizonte e zênite, e halo em volta do sol
    meio: uniform(new THREE.Color('#8d949b')), usaMeio: uniform(0), halo: uniform(new THREE.Color('#ffb070')), haloForca: uniform(0),
    nuvemClara: uniform(new THREE.Color('#9aa1a8')),
    nuvemEscura: uniform(new THREE.Color('#3c4148')),
    cobertura: uniform(0.75),
    escalaNuvem: uniform(0.45),
    velNuvem: uniform(new THREE.Vector2(0.035, 0.012)),
    chuva: uniform(0),
    ventoChuva: uniform(new THREE.Vector2(0.18, 0.05)),
    vento: uniform(new THREE.Vector2(0.6, 0.25)),
    camPos: uniform(new THREE.Vector3()),
    baseNuvem: uniform(650), topoNuvem: uniform(2200), densidadeNuvem: uniform(0.012), absorcao: uniform(1.0),
    nuvensNoCeu: uniform(1), invProj: uniform(new THREE.Matrix4()), camMundo: uniform(new THREE.Matrix4()),
    ventoNuvemM: uniform(300), solDir: uniform(new THREE.Vector3(-0.4, 0.75, -0.5)), luzSol: uniform(0.75),
    // chuva: umidade acumulada das superfícies (0..1) e clarão de relâmpago (0..~3)
    molhado: uniform(0), relampago: uniform(0),
  };
}

/** As 4 luzes que acendem a chuva (escolhidas a cada quadro perto da câmera, em chuva.js). */
export const luzesChuva = Array.from({ length: 4 }, () => ({ pos: uniform(new THREE.Vector3(0, -999, 0)), cor: uniform(new THREE.Color(0, 0, 0)) }));
/** Brilho extra das gotas pelas luzes próximas: contraluz da chuva. */
const brilhoLuzesChuva = (p) => {
  let s = vec3(0);
  for (const l of luzesChuva) { const d = length(p.sub(l.pos)); s = s.add(l.cor.mul(float(1).div(d.mul(d).mul(0.35).add(1)))); }
  return s;
};

/** Densidade da nuvem num ponto do mundo (metros). */
function densidadeEm(U, p, oit) {
  const vento = vec3(U.velNuvem.x, 0, U.velNuvem.y).mul(U.tempo).mul(U.ventoNuvemM);
  const q = p.add(vento);
  const h = clamp(q.y.sub(U.baseNuvem).div(U.topoNuvem.sub(U.baseNuvem)), 0, 1);
  // perfil vertical: base irregular e baixa, afina e arredonda no topo
  const perfil = smoothstep(0.0, 0.12, h).mul(float(1).sub(smoothstep(0.55, 1.0, h)));
  const forma = mx_fractal_noise_float(q.mul(U.escalaNuvem.mul(0.0016)), oit, 2.1, 0.5, 1.0).mul(0.5).add(0.5);
  const detalhe = mx_fractal_noise_float(q.mul(U.escalaNuvem.mul(0.0075)).add(vec3(0, U.tempo.mul(0.02), 0)), 2, 2.0, 0.5, 1.0).mul(0.5).add(0.5);
  const limiar = float(1).sub(U.cobertura);
  const massa = clamp(forma.sub(limiar).div(float(1).sub(limiar)), 0, 1).mul(perfil);
  const erodida = clamp(massa.sub(detalhe.mul(0.35).mul(float(1).sub(massa))), 0, 1);
  return pow(erodida, 1.3).mul(U.densidadeNuvem);
}

/**
 * Raymarching da camada de nuvens a partir de 'origem' na direção 'dir', até tMax (profundidade da cena).
 * Precisa ser chamado dentro de um Fn. Devolve { luz, T } (cor espalhada e transmitância).
 */
function marcharNuvens(U, dir, origem, tMax, jit, passos) {
  const T = float(1).toVar(), luz = vec3(0).toVar();
  const y = dir.y;
  const sobe = y.greaterThan(0.002), desce = y.lessThan(-0.002);
  const dentro = origem.y.greaterThan(U.baseNuvem).and(origem.y.lessThan(U.topoNuvem));
  // entrada e saída da camada (base..topo) pelo raio
  const tb = U.baseNuvem.sub(origem.y).div(y), tt = U.topoNuvem.sub(origem.y).div(y);
  const t0 = dentro.select(float(0), sobe.select(max(tb, 0), max(tt, 0))).toVar();
  const t1 = dentro.select(sobe.select(tt, desce.select(tb, float(9000))), sobe.select(tt, tb)).toVar();
  const ok = sobe.or(desce).or(dentro).and(t1.greaterThan(t0)).and(t0.lessThan(tMax));
  If(ok, () => {
    const L = min(min(t1, tMax).sub(t0), float(9000));
    const passo = L.div(passos);
    const sol = normalize(U.solDir);
    Loop(passos, ({ i }) => {
      const t = t0.add(passo.mul(float(i).add(jit)));
      const p = origem.add(dir.mul(t));
      const d = densidadeEm(U, p, 4);
      If(d.greaterThan(0.002), () => {
        const d1 = densidadeEm(U, p.add(sol.mul(90)), 2);
        const d2 = densidadeEm(U, p.add(sol.mul(300)), 2);
        const sombra = exp(d1.mul(90).add(d2.mul(210)).mul(U.absorcao).negate());
        const h = clamp(p.y.sub(U.baseNuvem).div(U.topoNuvem.sub(U.baseNuvem)), 0, 1);
        const amb = mix(U.nuvemEscura.mul(0.7), U.nuvemClara.mul(0.8), smoothstep(0.0, 1.0, h));
        // relâmpago: a nuvem acende por dentro (mais na base, onde o raio passa)
        const c0 = amb.mul(0.6).add(U.nuvemClara.mul(sombra).mul(U.luzSol)).add(vec3(0.8, 0.85, 1.0).mul(U.relampago).mul(float(1).sub(h).mul(0.8).add(0.2)));
        // perspectiva aérea por amostra: nuvem longe se funde ao horizonte
        const c = mix(c0, U.horizonte, float(1).sub(exp(t.mul(-0.00007))).mul(0.8));
        const dT = exp(d.mul(passo).mul(U.absorcao).negate());
        luz.addAssign(c.mul(T.mul(float(1).sub(dT))));
        T.mulAssign(dT);
      });
      If(T.lessThan(0.03), () => { Break(); });
    });
  });
  return { luz, T };
}

/**
 * Domo do céu: gradiente e, quando o pós não está ligado, as NUVENS VOLUMÉTRICAS por trás de tudo.
 * Com o pós (câmera do shot), as nuvens são marchadas no pós com a profundidade da cena, então
 * podem passar NA FRENTE das montanhas (U.nuvensNoCeu = 0).
 */
export function criarCeu(U, passos = 40) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  mat.colorNode = Fn(() => {
    const dir = normalize(positionLocal).toVar();
    const y = dir.y;
    const duas = mix(U.horizonte, U.zenite, smoothstep(0.0, 0.55, y));
    const tres = mix(mix(U.horizonte, U.meio, smoothstep(0.0, 0.16, y)), U.zenite, smoothstep(0.12, 0.62, y));
    const sd = normalize(U.solDir);
    const halo = U.halo.mul(pow(max(dot(dir, sd), 0), 6).mul(0.6).add(pow(max(dot(dir, sd), 0), 64).mul(1.6))).mul(U.haloForca);
    const ceu = mix(duas, tres, U.usaMeio).add(halo).add(vec3(0.75, 0.8, 0.95).mul(U.relampago).mul(0.35));
    const cor = vec3(ceu).toVar();
    If(U.nuvensNoCeu.greaterThan(0.5), () => {
      // jitter pela direção quantizada (≈ por pixel): o mesmo material roda no path tracer (compute)
      const qd = floor(dir.mul(2048));
      const jit = hash(qd.x.add(qd.y.mul(4099)).add(qd.z.mul(7919)).add(U.quadro.mul(1543)));
      const { luz, T } = marcharNuvens(U, dir, U.camPos, float(1e9), jit, passos);
      cor.assign(luz.add(ceu.mul(T)));
    });
    const neblina = float(1).sub(smoothstep(0.0, 0.1, y));
    return vec4(mix(cor, U.horizonte, neblina.mul(0.9)), 1);
  })();
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 32), mat);
  m.name = '__ceu'; m.frustumCulled = false; m.renderOrder = -10;
  m.userData.atmosfera = true;
  return m;
}

/** Chuva: riscos finos instanciados numa caixa que acompanha a câmera, queda determinística pelo tempo. */
export function criarChuva(U, n = 26000) {
  const geo = new THREE.PlaneGeometry(0.012, 0.55, 1, 1);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide });
  const L = float(46), H = float(24);
  const h = vec3(hash(instanceIndex), hash(instanceIndex.add(10007)), hash(instanceIndex.add(20011)));
  const vel = float(11).add(hash(instanceIndex.add(30011)).mul(3));
  const centro = Fn(() => {
    const c = U.camPos;
    const x = c.x.add(mod(h.x.mul(L).sub(c.x), L).sub(L.div(2)));
    const z = c.z.add(mod(h.z.mul(L).sub(c.z), L).sub(L.div(2)));
    const y = c.y.sub(6).add(mod(h.y.mul(H).sub(U.tempo.mul(vel)), H));
    return vec3(x, y, z);
  })();
  mat.positionNode = Fn(() => {
    const p = centro;
    // meia-billboard: o risco gira em Y para encarar a câmera e inclina com o vento
    const d = normalize(U.camPos.xz.sub(p.xz).add(vec2(1e-4, 0)));
    const direita = vec3(d.y.negate(), 0, d.x);
    const visivel = hash(instanceIndex.add(40009)).lessThan(U.chuva);
    const local = positionLocal;
    const incl = vec3(U.ventoChuva.x, 0, U.ventoChuva.y).mul(local.y);
    const pos = p.add(direita.mul(local.x)).add(vec3(0, local.y, 0)).add(incl);
    return visivel.select(pos, vec3(0, -1000, 0));
  })();
  // cor: base fria + luzes próximas (a gota perto do refletor vira um risco aceso) + clarão do relâmpago
  const acesa = Fn(() => brilhoLuzesChuva(positionWorld))();
  mat.colorNode = vec3(0.62, 0.67, 0.72).add(acesa).add(vec3(0.8, 0.85, 1).mul(U.relampago));
  mat.opacityNode = Fn(() => {
    const dist = length(positionWorld.sub(U.camPos));
    const pontas = float(1).sub(abs(uv().y.mul(2).sub(1))); // risco mais forte no meio
    const luz = clamp(dot(acesa, vec3(0.3, 0.5, 0.2)), 0, 1);
    return float(0.26).add(luz.mul(0.45)).add(U.relampago.mul(0.2)).mul(pontas).mul(float(1).sub(smoothstep(8, 23, dist))).mul(smoothstep(0.4, 1.2, dist));
  })();
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.name = '__chuva'; m.frustumCulled = false; m.renderOrder = 5;
  m.userData.atmosfera = true;
  return m;
}

/** Interpola um valor do shot: número fixo ou { keys: [{q, v}] } linear. */
export function valorNoQuadro(def, q, padrao = 0) {
  if (def == null) return padrao;
  if (typeof def === 'number') return def;
  const k = def.keys || [];
  if (!k.length) return padrao;
  if (q <= k[0].q) return k[0].v;
  for (let i = 1; i < k.length; i++) if (q <= k[i].q) { const a = k[i - 1], b = k[i]; const t = (q - a.q) / Math.max(1, b.q - a.q); const s = t * t * (3 - 2 * t); return a.v + (b.v - a.v) * s; }
  return k[k.length - 1].v;
}

/** Aplica o ambiente do shot aos uniforms (cores e parâmetros fixos do shot). */
export function aplicarAmbiente(U, amb = {}) {
  const c = amb.ceu || {};
  U.zenite.value.set(c.zenite || '#5b626b'); U.horizonte.value.set(c.horizonte || '#8d949b');
  U.usaMeio.value = c.meio ? 1 : 0; if (c.meio) U.meio.value.set(c.meio);
  U.haloForca.value = c.halo_sol ?? 0; if (c.cor_halo) U.halo.value.set(c.cor_halo);
  U.nuvemClara.value.set(c.nuvem_clara || '#9aa1a8'); U.nuvemEscura.value.set(c.nuvem_escura || '#3c4148');
  U.cobertura.value = c.cobertura ?? 0.6; U.escalaNuvem.value = c.escala ?? 1;
  const dir = c.direcao || [0.94, 0.33], v = c.velocidade ?? 0.037;
  U.velNuvem.value.set(dir[0] * v, dir[1] * v);
  U.baseNuvem.value = c.base ?? 650; U.topoNuvem.value = c.topo ?? 2200; U.densidadeNuvem.value = c.densidade ?? 0.012;
  U.absorcao.value = c.absorcao ?? 1.0; U.luzSol.value = c.luz_sol ?? 0.75; if (c.sol) U.solDir.value.set(...c.sol);
  const vc = amb.vento_chuva || [0.18, 0.05]; U.ventoChuva.value.set(vc[0], vc[1]);
  const ve = amb.vento || {}; const vd = ve.direcao || [0.9, 0.4], vf = ve.forca ?? 0.6; U.vento.value.set(vd[0] * vf, vd[1] * vf);
}

/** Pipeline de pós do shot: cena → (DOF) → bloom → tone mapping → cor, vinheta, grão. */
export function criarPipeline(renderer, cena, cam, U, P) {
  const sp = pass(cena, cam);
  let cor = sp.getTextureNode();
  if (P.dof) cor = dof(cor, sp.getViewZNode(), P.dof.foco, P.dof.faixa, P.dof.bokeh);
  // nuvens volumétricas compostas com a profundidade da cena (passam na frente das montanhas)
  const viewZ = sp.getViewZNode();
  const corCena = cor;
  cor = Fn(() => {
    const ndc = vec4(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2)), 1, 1); // screenUV: origem no topo
    const pv = U.invProj.mul(ndc); const dv = normalize(pv.xyz.div(pv.w));
    const dir = normalize(U.camMundo.mul(vec4(dv, 0)).xyz);
    const prof = viewZ.negate();
    const tMax = prof.greaterThan(1400).select(float(1e9), prof.div(max(dv.z.negate(), 0.001)));
    const { luz, T } = marcharNuvens(U, dir, U.camPos, tMax, ruidoPixel(U, 1), P.passosNuvem || 48);
    return vec4(corCena.rgb.mul(T).add(luz), 1);
  })();
  const b = bloom(cor, 0.25, 0.4, 0.85);
  P.bloomNo = b;
  const comBloom = cor.add(b.mul(P.bloom));
  const pipe = new THREE.RenderPipeline(renderer);
  pipe.outputColorTransform = false;
  const graduada = Fn(() => {
    const c0 = renderOutput(comBloom.mul(P.exposicao)).rgb; // tone mapping + sRGB
    // contraste em torno do cinza médio, saturação pela luminância, temperatura, sombras tingidas
    const c1 = c0.sub(0.5).mul(P.contraste).add(0.5);
    const lum = dot(c1, vec3(0.2126, 0.7152, 0.0722));
    const c2 = mix(vec3(lum), c1, P.saturacao).mul(P.temperatura);
    const c3 = c2.add(P.sombras.mul(float(1).sub(clamp(lum.mul(2.2), 0, 1))));
    const d = screenUV.sub(0.5).mul(vec2(1, 1.15));
    const vin = float(1).sub(smoothstep(0.35, 0.85, length(d)).mul(P.vinheta));
    const g = ruidoPixel(U, 2).sub(0.5).mul(P.grao);
    return vec4(clamp(c3.mul(vin).add(g), 0, 1), 1);
  })();
  // módulo de VFX: só quando o shot pede (lente, LUT, tremor, ruído de sensor, HUD)
  const final = P.vfx ? estagioVfx(graduada, P.vfx, U) : graduada;
  // ajudantes (gizmo, esqueleto, alças, câmera) num passe próprio, compostos por cima do quadro final:
  // sem desfoque, sem graduação e sem VFX. Desenhar a cena de ajudantes depois do pipeline trava a
  // apresentação no WebGPU; dentro do pipeline é um passe a mais na mesma renderização.
  if (P.ajudantes) {
    const tex = pass(P.ajudantes.cena, cam).getTextureNode();
    pipe.outputNode = Fn(() => {
      const a = clamp(tex.a.mul(P.ajudantes.mostrar), 0, 1);
      return vec4(mix(final.rgb, sRGBTransferOETF(tex.rgb), a), 1);
    })();
  } else pipe.outputNode = final;
  return pipe;
}

export function criarUniformsPos() {
  return {
    bloom: uniform(0.35), exposicao: uniform(1), contraste: uniform(1), saturacao: uniform(1),
    temperatura: uniform(new THREE.Vector3(1, 1, 1)), sombras: uniform(new THREE.Vector3(0, 0, 0)),
    vinheta: uniform(0.35), grao: uniform(0.04),
    dof: { foco: uniform(4), faixa: uniform(1), bokeh: uniform(2) },
  };
}

/** shot.pos → uniforms. temperatura: -1 frio a +1 quente. */
export function aplicarPos(P, pos = {}) {
  P.bloom.value = pos.bloom ?? 0.35; P.exposicao.value = pos.exposicao ?? 1;
  P.contraste.value = pos.contraste ?? 1; P.saturacao.value = pos.saturacao ?? 1;
  const t = pos.temperatura ?? 0; P.temperatura.value.set(1 + 0.08 * t, 1 + 0.01 * t, 1 - 0.1 * t);
  const s = pos.sombras || [0, 0, 0]; P.sombras.value.set(s[0], s[1], s[2]);
  P.vinheta.value = pos.vinheta ?? 0.35; P.grao.value = pos.grao ?? 0.04;
}

void sin; void pow; void cameraPosition;

/** Uniforms compartilhados pela cena inteira (céu, chuva, grama, pós). */
export const U = criarUniforms();
