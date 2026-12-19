// Efeitos do shot (tudo função do quadro, igual no viewport e no render):
//   relâmpago   shot.ambiente.raios: [q | { q, forca }]  clarão duplo/triplo no céu, nas nuvens, na
//               chuva e numa luz direcional fria; o ambiente da cena também sobe
//   cone        luz spot com "volume": 0..1  cone de luz volumétrico falso (aditivo, com poeira e
//               chuva passando); some com a distância e não escreve profundidade
//   giroflex    luz com "girar": graus/s  o alvo gira em volta da luz (sirene, farol de alerta)
//   pisca       luz com "pisca": { periodo_s, ciclo } liga/desliga (alarme)
//   feixe       shot.efeitos [{ tipo: "feixe", de, ate, origem, destino, cor, carga }]
//               origem/destino: [x,y,z] | "inst" | "inst.osso" (+ deslocamento_origem/destino)
//   faiscas     { tipo: "faiscas", de, em, n, cor, forca } jato de faíscas com gravidade
//   fumaca      { tipo: "fumaca", de, ate, em, cor, n } baforadas que sobem e abrem
import * as THREE from 'three';
import {
  Fn, uniform, float, vec2, vec3, vec4, positionWorld, positionLocal, normalWorld, cameraPosition, uv, mix, smoothstep, clamp,
  length, abs, dot, normalize, exp, pow, mx_noise_float, attribute, max, sin, cross,
} from 'three/tsl';
import { U } from './atmosfera.js';

const rad = THREE.MathUtils.degToRad;

// ------------------------------------------------------------------ relâmpago
/** Clarão no quadro q a partir da lista de raios (cada raio pisca 3 vezes, decaindo). */
export function relampagoEm(raios, q) {
  if (!raios?.length) return 0;
  let v = 0;
  for (const r of raios) {
    const q0 = typeof r === 'number' ? r : r.q, f = typeof r === 'number' ? 1 : r.forca ?? 1;
    const d = q - q0;
    if (d < -1 || d > 24) continue;
    const pulso = (c, a, dec) => (d >= c ? a * Math.exp(-(d - c) / dec) : 0);
    v += (pulso(0, 1.0, 1.2) + pulso(3, 0.55, 1.5) + pulso(6, 1.3, 3.2)) * f;
  }
  return Math.min(v, 3);
}

// ------------------------------------------------------------------ cone volumétrico
/** Cone de luz falso para spots (preso à luz; o eixo é refeito a cada quadro). */
export function criarCone(L, d) {
  const alcance = d.alcance_volume || Math.min(d.alcance || 18, 22);
  const raio = Math.tan(rad(d.angulo || 30)) * alcance;
  const geo = new THREE.ConeGeometry(raio, alcance, 40, 24, true);
  geo.translate(0, -alcance / 2, 0); // ápice na origem, abre para -Y
  geo.rotateX(-Math.PI / 2);          // abre para +Z
  const forca = uniform(d.volume ?? 0.35), cor = uniform(new THREE.Color(d.cor || '#ffffff'));
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const ax = positionLocal.z.div(alcance); // 0 no ápice, 1 na base
  m.colorNode = cor;
  m.opacityNode = Fn(() => {
    // borda suave: quanto mais de frente a superfície do cone, mais "espessura" de ar atravessada
    const v = normalize(cameraPosition.sub(positionWorld));
    const n = normalize(normalWorld);
    const frente = pow(abs(dot(v, n)), 1.6);
    const queda = pow(float(1).sub(clamp(ax, 0, 1)), 1.8).mul(smoothstep(0.0, 0.04, ax));
    // poeira e chuva atravessando o feixe
    const p = positionWorld;
    const poeira = mx_noise_float(vec3(p.x.mul(0.8), p.y.mul(0.8).add(U.tempo.mul(0.9)), p.z.mul(0.8))).mul(0.5).add(0.5);
    const riscos = mx_noise_float(vec3(p.x.mul(6), p.y.mul(0.35).add(U.tempo.mul(9)), p.z.mul(6))).mul(0.5).add(0.5);
    const ar = mix(poeira.mul(0.6).add(0.4), riscos.mul(1.2), clamp(U.chuva, 0, 1).mul(0.45));
    const perto = smoothstep(0.3, 2.5, length(cameraPosition.sub(p)));
    return frente.mul(queda).mul(ar).mul(forca).mul(float(0.55).add(U.chuva.mul(0.6))).mul(perto).mul(0.22);
  })();
  const cone = new THREE.Mesh(geo, m);
  cone.name = `cone:${d.nome}`; cone.renderOrder = 4; cone.userData.atmosfera = true; cone.frustumCulled = false;
  return { cone, forca, cor };
}

/** Ajusta o cone à luz (posição, direção) e liga/desliga com ela. */
export function atualizarCone(reg) {
  const { luz: L, cone } = reg;
  if (!cone) return;
  cone.cone.visible = L.visible && L.intensity > 0;
  cone.cone.position.copy(L.position);
  if (L.target) cone.cone.lookAt(L.target.position);
}

// ------------------------------------------------------------------ giroflex e pisca
export function animarLuz(reg, t) {
  const { luz: L, def: d } = reg;
  if (d.girar && L.target) {
    const a = rad(d.girar * t + (d.fase || 0));
    const r = d.raio_giro || 6, alt = d.altura_alvo ?? (L.position.y - 2);
    L.target.position.set(L.position.x + Math.sin(a) * r, alt, L.position.z + Math.cos(a) * r);
    L.target.updateMatrixWorld();
  }
  if (d.pisca) {
    const per = d.pisca.periodo_s || 1, ciclo = d.pisca.ciclo ?? 0.5;
    const on = ((t / per) % 1) < ciclo;
    L.intensity = on && d.ligada !== false ? d.intensidade : 0;
  }
}

// ------------------------------------------------------------------ partículas genéricas (faíscas e fumaça)
function pontoDe(ref, instancias, desloc) {
  if (Array.isArray(ref)) return new THREE.Vector3(...ref).add(new THREE.Vector3(...(desloc || [0, 0, 0])));
  if (typeof ref !== 'string') return null;
  const [n, os] = ref.split('.');
  const inst = instancias.get(n); if (!inst) return null;
  const obj = os ? inst.ossos?.get(os) || inst.partes?.get(os) : inst.raiz;
  if (!obj) return null;
  obj.updateWorldMatrix(true, false);
  return obj.localToWorld(new THREE.Vector3(...(desloc || [0, 0, 0])));
}
const rnd = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

function sistemaParticulas(N, { aditivo = true, cor = '#ffb060', tipo = 'faisca' } = {}) {
  const dados = new Float32Array(N * 4), extra = new Float32Array(N * 4);
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)); g.instanceCount = N;
  const aD = new THREE.InstancedBufferAttribute(dados, 4), aE = new THREE.InstancedBufferAttribute(extra, 4);
  aD.setUsage(THREE.DynamicDrawUsage); aE.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('pd', aD); g.setAttribute('pe', aE);
  const D = attribute('pd', 'vec4'), E = attribute('pe', 'vec4'); // D: x y z tamanho · E: vx vy vz vida(0..1, ≥1 some)
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !aditivo });
  const c = uniform(new THREE.Color(cor));
  m.positionNode = Fn(() => {
    const p = D.xyz, s = D.w;
    const esconde = E.w.greaterThanEqual(1);
    const paraCam = normalize(cameraPosition.sub(p));
    if (tipo === 'faisca') {
      // risco alongado na direção da velocidade (motion blur barato)
      const v = E.xyz.add(vec3(0, 1e-4, 0));
      const lado = normalize(cross(v, paraCam));
      const pos = p.add(lado.mul(positionLocal.x.mul(s))).add(v.mul(positionLocal.y.mul(0.03)));
      return esconde.select(vec3(0, -1000, 0), pos);
    }
    const dir = normalize(cross(vec3(0, 1, 0), paraCam)), cima = cross(dir, paraCam).negate();
    return esconde.select(vec3(0, -1000, 0), p.add(dir.mul(positionLocal.x.mul(s))).add(cima.mul(positionLocal.y.mul(s))));
  })();
  if (tipo === 'faisca') {
    m.colorNode = mix(c, vec3(1, 0.95, 0.85), float(1).sub(E.w)).mul(float(4).mul(float(1).sub(E.w)).add(0.5));
    m.opacityNode = Fn(() => { const x = uv().x.sub(0.5); return exp(x.mul(x).mul(-40)).mul(float(1).sub(E.w)); })();
  } else {
    m.colorNode = c.mul(float(0.55).add(U.relampago.mul(0.4)));
    m.opacityNode = Fn(() => {
      const r = length(uv().sub(0.5)).mul(2);
      const n = mx_noise_float(vec3(uv().mul(3), E.w.mul(2).add(D.x))).mul(0.5).add(0.5);
      return smoothstep(1, 0.2, r).mul(n).mul(sin(E.w.mul(3.14159))).mul(0.28);
    })();
  }
  const malha = new THREE.Mesh(g, m);
  malha.frustumCulled = false; malha.renderOrder = 7; malha.userData.atmosfera = true;
  return { malha, dados, extra, aD, aE, cor: c, N };
}

// ------------------------------------------------------------------ feixe
function criarFeixe() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); // ao longo de +Z, 0..1
  const forca = uniform(0), cor = uniform(new THREE.Color('#7ff6ff'));
  const nucleo = new THREE.Mesh(g, new THREE.MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  nucleo.material.colorNode = mix(cor, vec3(1), 0.75).mul(forca.mul(6));
  nucleo.material.opacityNode = Fn(() => {
    const v = normalize(cameraPosition.sub(positionWorld));
    return pow(abs(dot(v, normalize(normalWorld))), 0.8).mul(clamp(forca, 0, 1));
  })();
  const halo = new THREE.Mesh(g, new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  halo.material.colorNode = cor.mul(forca.mul(2.2));
  halo.material.opacityNode = Fn(() => {
    const v = normalize(cameraPosition.sub(positionWorld));
    const borda = pow(abs(dot(v, normalize(normalWorld))), 2.5);
    // energia correndo pelo feixe
    const z = positionLocal.z;
    const onda = mx_noise_float(vec3(z.mul(3).sub(U.tempo.mul(40)), positionLocal.x.mul(4), positionLocal.y.mul(4))).mul(0.5).add(0.5);
    return borda.mul(onda.mul(0.7).add(0.3)).mul(clamp(forca, 0, 1)).mul(0.6);
  })();
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flare.material.colorNode = mix(cor, vec3(1), 0.5).mul(forca.mul(3));
  flare.material.opacityNode = Fn(() => {
    const d = uv().sub(0.5); const r = length(d).mul(2);
    const raios = exp(abs(d.y).mul(-60)).mul(exp(abs(d.x).mul(-3))).add(exp(abs(d.x).mul(-60)).mul(exp(abs(d.y).mul(-6))).mul(0.4));
    return clamp(exp(r.mul(r).mul(-12)).add(raios), 0, 1).mul(clamp(forca, 0, 1));
  })();
  const flareImpacto = flare.clone(); flareImpacto.material = flare.material;
  for (const o of [nucleo, halo, flare, flareImpacto]) { o.frustumCulled = false; o.renderOrder = 8; o.userData.atmosfera = true; }
  const luzOrigem = new THREE.PointLight(0x7ff6ff, 0, 18, 2), luzImpacto = new THREE.PointLight(0x7ff6ff, 0, 25, 2);
  // as luzes ficam FORA do grupo e sempre visíveis (intensidade 0 quando inativas): ligar/desligar
  // luz muda a contagem de luzes da cena e força a recompilação de todos os materiais
  const grupo = new THREE.Group(); grupo.add(nucleo, halo, flare, flareImpacto); grupo.userData.atmosfera = true;
  return { grupo, nucleo, halo, flare, flareImpacto, luzOrigem, luzImpacto, forca, cor };
}

// ------------------------------------------------------------------ gerenciador
export function criarEfeitos(cena) {
  const grupo = new THREE.Group(); grupo.name = '__efeitos'; grupo.userData.atmosfera = true;
  const faiscas = sistemaParticulas(900, { tipo: 'faisca', cor: '#ffb060' });
  const faiscasFeixe = sistemaParticulas(500, { tipo: 'faisca', cor: '#7ff6ff' });
  const fumaca = sistemaParticulas(160, { tipo: 'fumaca', aditivo: false, cor: '#9aa3ab' });
  const feixe = criarFeixe();
  const relampagoLuz = new THREE.DirectionalLight(0xc8d8ff, 0); relampagoLuz.position.set(-40, 120, -60);
  grupo.add(faiscas.malha, faiscasFeixe.malha, fumaca.malha, feixe.grupo, feixe.luzOrigem, feixe.luzImpacto, relampagoLuz, relampagoLuz.target);
  cena.cena.add(grupo);
  let ambienteBase = 1;

  function emitir(sis, lista, q, fps, instancias) {
    const { dados, extra, N } = sis; let k = 0;
    for (const e of lista) {
      const n = e.n || (sis === fumaca ? 40 : 160), dur = (e.duracao_s || (sis === fumaca ? 2.6 : 0.9)) * fps;
      const de = e.de ?? 0, ate = e.ate ?? de;
      // emissão ao longo de [de, ate] (rajada se de == ate)
      for (let i = 0; i < n && k < N; i++, k++) {
        const nasce = de + (ate - de) * rnd(i, 3.7) + (sis === fumaca ? 0 : rnd(i, 9.1) * 2);
        const idade = (q - nasce) / dur;
        if (idade < 0 || idade >= 1) { extra[k * 4 + 3] = 2; continue; }
        const o = pontoDe(e.em, instancias, e.deslocamento) || new THREE.Vector3();
        const t = idade * dur / fps;
        const dir = new THREE.Vector3(rnd(i, 1) - 0.5, rnd(i, 2) * 0.9 + 0.1, rnd(i, 3) - 0.5).normalize();
        if (e.direcao) dir.add(new THREE.Vector3(...e.direcao).multiplyScalar(1.2)).normalize();
        const v0 = (e.forca || 6) * (0.4 + rnd(i, 4) * 0.8);
        if (sis === fumaca) {
          const x = o.x + dir.x * 0.6 * t + (U.vento.value.x) * t * 0.8, z = o.z + dir.z * 0.6 * t + U.vento.value.y * t * 0.8;
          dados.set([x, o.y + t * (0.5 + rnd(i, 5) * 0.4), z, 0.5 + t * 1.2 * (e.escala || 1)], k * 4);
          extra.set([0, 1, 0, idade], k * 4);
        } else {
          const vy = dir.y * v0 - 9.8 * t;
          dados.set([o.x + dir.x * v0 * t, Math.max(o.y + dir.y * v0 * t - 4.9 * t * t, cena.solo ? cena.solo(o.x, o.z) + 0.01 : -99), o.z + dir.z * v0 * t, 0.012 + rnd(i, 6) * 0.012], k * 4);
          extra.set([dir.x * v0, vy, dir.z * v0, idade], k * 4);
        }
      }
    }
    for (; k < N; k++) extra[k * 4 + 3] = 2;
    sis.aD.needsUpdate = true; sis.aE.needsUpdate = true;
  }

  function atualizarFeixe(lista, q, instancias, cam) {
    const f = feixe; let ativo = null;
    for (const e of lista) if (q >= (e.de ?? 0) - (e.carga ?? 0) && q <= (e.ate ?? 0) + 6) { ativo = e; break; }
    if (!ativo) { f.grupo.visible = false; f.forca.value = 0; f.luzOrigem.intensity = 0; f.luzImpacto.intensity = 0; return null; }
    const a = pontoDe(ativo.origem, instancias, ativo.deslocamento_origem), b = pontoDe(ativo.destino, instancias, ativo.deslocamento_destino);
    if (!a || !b) { f.grupo.visible = false; f.luzOrigem.intensity = 0; f.luzImpacto.intensity = 0; return null; }
    f.grupo.visible = true; f.cor.value.set(ativo.cor || '#7ff6ff');
    f.luzOrigem.color.set(ativo.cor || '#7ff6ff'); f.luzImpacto.color.set(ativo.cor || '#7ff6ff');
    const de = ativo.de ?? 0, ate = ativo.ate ?? de + 12, carga = ativo.carga ?? 0;
    const disparo = q >= de && q <= ate;
    // carga: brilho crescente na boca da arma; disparo: feixe cheio com tremor; fim: some em 6 quadros
    const kCarga = q < de ? Math.max(0, 1 - (de - q) / Math.max(1, carga)) : 0;
    const kFim = q > ate ? Math.max(0, 1 - (q - ate) / 6) : 1;
    const tremor = 0.85 + 0.15 * Math.sin(q * 2.7) * Math.sin(q * 1.3 + 1);
    const forca = disparo ? tremor * Math.min(1, (q - de + 1) / 2) : q > ate ? kFim : 0;
    f.forca.value = forca;
    const L = a.distanceTo(b);
    const largura = (ativo.largura || 0.05) * (0.7 + forca * 0.5);
    for (const [m, s] of [[f.nucleo, largura * 0.35], [f.halo, largura * 2.4]]) { m.visible = forca > 0.01; m.position.copy(a); m.lookAt(b); m.scale.set(s, s, L); }
    f.flare.visible = true; f.flare.position.copy(a); f.flare.quaternion.copy(cam.quaternion);
    const sF = 0.25 + kCarga * 0.35 + forca * 1.4; f.flare.scale.setScalar(sF);
    f.flareImpacto.visible = forca > 0.01; f.flareImpacto.position.copy(b); f.flareImpacto.quaternion.copy(cam.quaternion); f.flareImpacto.scale.setScalar(1.6 * forca);
    // a carga usa o flare da boca mesmo antes do disparo
    if (!disparo && q < de) { f.forca.value = Math.max(f.forca.value, kCarga * 0.35); }
    f.luzOrigem.position.copy(a); f.luzOrigem.intensity = 4 * kCarga + 30 * forca;
    f.luzImpacto.position.copy(b).lerp(a, 0.04); f.luzImpacto.intensity = 45 * forca;
    return { a, b, forca, ativo };
  }

  return {
    grupo,
    prepararShot(shot) { ambienteBase = cena.cena.environmentIntensity ?? 1; void shot; },
    atualizar(shot, q, instancias, cam) {
      const fps = cena.fps || 24;
      const r = relampagoEm(shot?.ambiente?.raios, q);
      U.relampago.value = r;
      relampagoLuz.intensity = r * (shot?.ambiente?.forca_relampago ?? 2.5);
      if ('environmentIntensity' in cena.cena) cena.cena.environmentIntensity = ambienteBase * (1 + r * 1.5);
      const efs = shot?.efeitos || [];
      const fx = atualizarFeixe(efs.filter((e) => e.tipo === 'feixe'), q, instancias, cam);
      // faíscas: as declaradas + as do impacto do feixe (contínuas enquanto dispara)
      const lf = efs.filter((e) => e.tipo === 'faiscas');
      const lfx = fx && fx.forca > 0.05 ? [{ de: fx.ativo.de, ate: fx.ativo.ate, em: fx.b.toArray(), n: 420, forca: 7, direcao: fx.a.clone().sub(fx.b).normalize().toArray(), duracao_s: 0.6 }] : [];
      emitir(faiscas, lf, q, fps, instancias);
      emitir(faiscasFeixe, lfx, q, fps, instancias);
      emitir(fumaca, efs.filter((e) => e.tipo === 'fumaca'), q, fps, instancias);
    },
  };
}

void vec2; void vec4; void max;
