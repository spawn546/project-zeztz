// Física do shot com Rapier (Rust compilado para WASM, roda local). A simulação não roda ao vivo:
// ela é calculada uma vez e GRAVADA em keyframes (trilhas pos/rot por quadro, marcadas como
// gerado: 'fisica'), então preview e render final batem sempre e dá para corrigir na mão por cima.
// Impactos viram eventos de som do shot (material e força escolhem o som).
//
// shot.fisica = {
//   gravidade: 9.81, inicio: q, fim: q, subpassos: 4, chao: y | false,
//   corpos: [{ alvo, forma: 'auto'|'caixa'|'esfera'|'casco', massa, atrito, quique, vel: [x,y,z], giro: [x,y,z] °/s }],
//   explosoes: [{ q, pos: [x,y,z], forca, raio }],
//   sons: true
// }
// Colisores fixos: as peças de todas as instâncias que não são corpos e não têm esqueleto
// (cenário e props parados), como malha de triângulos. Vegetação instanciada fica de fora.
import * as THREE from 'three';

let RAPIER = null;
async function rapier() {
  if (RAPIER) return RAPIER;
  const m = await import('@dimforge/rapier3d-compat');
  const R = m.default || m;
  await R.init();
  return (RAPIER = R);
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

/** Triângulos de um objeto no mundo (todas as malhas, visíveis ou não, menos instanciadas). */
function triangulosMundo(raiz, filtro = () => true) {
  const pos = [], idx = [];
  raiz.updateMatrixWorld(true);
  raiz.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !filtro(o)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m?.transparent && (m.opacity ?? 1) < 0.5) return;
    const g = o.geometry, p = g.attributes.position; if (!p) return;
    const base = pos.length / 3;
    for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pos.push(_v.x, _v.y, _v.z); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
  });
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

/** Pontos e caixa do objeto no espaço local da raiz (com a escala da raiz aplicada). */
function geometriaLocal(raiz) {
  raiz.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(raiz.matrixWorld).invert();
  raiz.matrixWorld.decompose(_v, _q, _s);
  const escala = new THREE.Matrix4().makeScale(_s.x, _s.y, _s.z);
  const pts = [], caixa = new THREE.Box3();
  raiz.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const p = o.geometry.attributes.position; if (!p) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).premultiply(escala);
    const passo = Math.max(1, Math.floor(p.count / 1500));
    for (let i = 0; i < p.count; i += passo) { const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m); pts.push(v); caixa.expandByPoint(v); }
  });
  return { pts, caixa };
}

/** Família de som de impacto pelo material dominante da instância. */
function familiaSom(inst) {
  const mats = Object.entries(inst.receita?.materiais || {});
  const metal = mats.filter(([, m]) => (m.metalico ?? 0) >= 0.5).length;
  const madeira = mats.filter(([n, m]) => /madeira|tabua|caixote/i.test(n + (m.textura || ''))).length;
  const macio = mats.filter(([n]) => /tecido|borracha|espuma|saco|couro/i.test(n)).length;
  const max = Math.max(metal, madeira, macio);
  if (!max) return 'placa';
  return max === metal ? 'metal' : max === madeira ? 'madeira' : 'macio';
}
const SONS = {
  metal: ['impacto/metal_leve', 'impacto/metal_medio', 'impacto/metal_pesado'],
  madeira: ['impacto/madeira_leve', 'impacto/madeira_media', 'impacto/madeira_pesada'],
  macio: ['impacto/macio_medio', 'impacto/macio_medio', 'impacto/macio_pesado'],
  placa: ['impacto/placa_leve', 'impacto/placa_media', 'impacto/placa_pesada'],
};

/**
 * Simula o shot e devolve as trilhas e os eventos de som gerados (não grava nada).
 * cena: a Cena do estúdio (para posicionar tudo no quadro inicial); fps do projeto.
 */
export async function simularFisica(cena, shot, { fps = 24, aoProgresso } = {}) {
  const R = await rapier();
  const F = shot.fisica || {};
  const corposDef = (F.corpos || []).filter((c) => cena.instancias.has(c.alvo));
  if (!corposDef.length) throw new Error('nenhum corpo físico no shot (shot.fisica.corpos)');
  const [a, b] = shot.quadros;
  const q0 = Math.max(a, F.inicio ?? a), q1 = Math.min(b, F.fim ?? b);
  const sub = Math.max(1, Math.min(16, F.subpassos ?? 4));
  const t0 = performance.now();

  // a cena no quadro inicial, sem as trilhas que a própria física gerou antes
  const limpo = { ...shot, trilhas: (shot.trilhas || []).filter((t) => t.gerado !== 'fisica') };
  const shotAntes = cena.shot; cena.shot = limpo; cena.irQuadro(q0);

  const mundo = new R.World({ x: 0, y: -(F.gravidade ?? 9.81), z: 0 });
  mundo.timestep = 1 / (fps * sub);
  const fila = new R.EventQueue(true);
  const nomesCorpos = new Set(corposDef.map((c) => c.alvo));

  // colisores fixos
  let fixos = 0;
  for (const inst of cena.instancias.values()) {
    if (nomesCorpos.has(inst.nome) || inst.ossos || inst.nome.startsWith('__')) continue;
    const { pos, idx } = triangulosMundo(inst.raiz);
    if (idx.length < 3) continue;
    const corpo = mundo.createRigidBody(R.RigidBodyDesc.fixed());
    mundo.createCollider(R.ColliderDesc.trimesh(pos, idx).setFriction(0.8), corpo);
    fixos++;
  }
  if (F.chao !== false && (typeof F.chao === 'number' || !fixos)) {
    const chao = mundo.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, (typeof F.chao === 'number' ? F.chao : 0) - 0.5, 0));
    mundo.createCollider(R.ColliderDesc.cuboid(500, 0.5, 500).setFriction(0.8), chao);
  }

  // corpos dinâmicos
  const corpos = [];
  for (const c of corposDef) {
    const inst = cena.instancias.get(c.alvo);
    inst.raiz.updateMatrixWorld(true);
    inst.raiz.matrixWorld.decompose(_v, _q, _s);
    const desc = R.RigidBodyDesc.dynamic().setTranslation(_v.x, _v.y, _v.z).setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w })
      .setCcdEnabled(true).setLinearDamping(c.amortecimento ?? 0.05).setAngularDamping(c.amortecimento_giro ?? 0.1);
    if (c.vel) desc.setLinvel(...c.vel);
    if (c.giro) desc.setAngvel({ x: THREE.MathUtils.degToRad(c.giro[0]), y: THREE.MathUtils.degToRad(c.giro[1]), z: THREE.MathUtils.degToRad(c.giro[2]) });
    const corpo = mundo.createRigidBody(desc);
    const { pts, caixa } = geometriaLocal(inst.raiz);
    if (caixa.isEmpty()) continue;
    const centro = caixa.getCenter(new THREE.Vector3()), meia = caixa.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    let forma = c.forma || 'auto';
    if (forma === 'auto') forma = Math.max(meia.x, meia.y, meia.z) / Math.max(1e-3, Math.min(meia.x, meia.y, meia.z)) < 1.25 && pts.length > 200 ? 'casco' : 'caixa';
    let cd = null;
    if (forma === 'esfera') cd = R.ColliderDesc.ball(Math.max(meia.x, meia.y, meia.z)).setTranslation(centro.x, centro.y, centro.z);
    else if (forma === 'casco') cd = R.ColliderDesc.convexHull(new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z])));
    if (!cd) cd = R.ColliderDesc.cuboid(Math.max(meia.x, 0.005), Math.max(meia.y, 0.005), Math.max(meia.z, 0.005)).setTranslation(centro.x, centro.y, centro.z);
    cd.setFriction(c.atrito ?? 0.6).setRestitution(c.quique ?? 0.2).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(1);
    if (c.massa) cd.setMass(c.massa); else cd.setDensity(c.densidade ?? 500);
    const col = mundo.createCollider(cd, corpo);
    corpos.push({ def: c, inst, corpo, col, escala: _s.toArray(), familia: familiaSom(inst), pos: [], rot: [], ultimoSom: -99, parado: 0 });
  }
  const porColisor = new Map(corpos.map((k) => [k.col.handle, k]));

  // passo a passo, quadro a quadro
  const eventos = [];
  const euler = new THREE.Euler();
  const grava = (k, q) => {
    const t = k.corpo.translation(), r = k.corpo.rotation();
    _q.set(r.x, r.y, r.z, r.w); euler.setFromQuaternion(_q, 'XYZ');
    k.pos.push({ q, v: [t.x, t.y, t.z].map((x) => +x.toFixed(4)), i: 'linear' });
    k.rot.push({ q, v: [euler.x, euler.y, euler.z].map((x) => +THREE.MathUtils.radToDeg(x).toFixed(2)), i: 'linear' });
  };
  for (const k of corpos) grava(k, q0);
  for (let q = q0 + 1; q <= q1; q++) {
    for (const ex of F.explosoes || []) if (ex.q === q) {
      const c = new THREE.Vector3(...ex.pos), raio = ex.raio ?? 4;
      for (const k of corpos) {
        const t = k.corpo.translation(); const d = new THREE.Vector3(t.x, t.y, t.z).sub(c); const dist = d.length();
        if (dist > raio) continue;
        // forca: variação de velocidade em m/s no centro (cai até 0 na borda do raio); giro determinístico
        const dv = (ex.forca ?? 12) * (1 - dist / raio), m = k.corpo.mass();
        d.normalize().add(new THREE.Vector3(0, 0.35, 0)).normalize().multiplyScalar(dv * m);
        k.corpo.applyImpulse({ x: d.x, y: d.y, z: d.z }, true);
        const g = dv * m * 0.08, h = (k.inst.nome.length * 0.37) % 1;
        k.corpo.applyTorqueImpulse({ x: g * (h - 0.5), y: g * 0.3, z: g * (0.5 - ((h * 7) % 1)) }, true);
      }
    }
    const forcas = new Map();
    for (let s = 0; s < sub; s++) {
      mundo.step(fila);
      fila.drainContactForceEvents((e) => {
        const f = e.totalForceMagnitude() * mundo.timestep; // impulso do sub-passo
        for (const h of [e.collider1(), e.collider2()]) { const k = porColisor.get(h); if (k) forcas.set(k, Math.max(forcas.get(k) || 0, f)); }
      });
    }
    for (const k of corpos) {
      const dorme = k.corpo.isSleeping();
      if (!dorme || !k.parado) grava(k, q);
      k.parado = dorme ? 1 : 0;
      // som: impulso por massa (variação de velocidade em m/s) acima de 0,8 e não repetido em 5 quadros
      const dv = (forcas.get(k) || 0) / Math.max(0.05, k.corpo.mass());
      if (F.sons !== false && dv > 0.8 && q - q0 > 3 && q - k.ultimoSom > 5) { // primeiros quadros: só acomodação
        k.ultimoSom = q;
        const nivel = dv > 6 ? 2 : dv > 2.5 ? 1 : 0;
        const variante = String(1 + ((q * 7 + k.inst.nome.length * 13) % 5)).padStart(2, '0');
        eventos.push({ som: `${SONS[k.familia][nivel]}_${variante}`, q, volume: +Math.min(1.4, 0.35 + dv * 0.12).toFixed(2), pan: 0, gerado: 'fisica', alvo: k.inst.nome });
      }
    }
    if ((q - q0) % 24 === 0) { aoProgresso?.((q - q0) / (q1 - q0 || 1)); await new Promise((r) => setTimeout(r, 0)); }
  }
  cena.shot = shotAntes;
  for (const k of corpos) { k.massa = k.corpo.mass(); k.forma = k.col.shape.type; }
  mundo.free(); fila.free();

  const trilhas = [];
  for (const k of corpos) {
    trilhas.push({ alvo: k.inst.nome, prop: 'pos', camada: 'base', gerado: 'fisica', keys: k.pos });
    trilhas.push({ alvo: k.inst.nome, prop: 'rot', camada: 'base', gerado: 'fisica', keys: k.rot });
  }
  return {
    trilhas, eventos,
    relatorio: { quadros: [q0, q1], corpos: corpos.map((k) => ({ alvo: k.inst.nome, massa: +k.massa.toFixed(2), forma: ["esfera", "caixa"][k.forma] || (k.forma === 9 ? "casco" : String(k.forma)), keys: k.pos.length, sons: eventos.filter((e) => e.alvo === k.inst.nome).length })), colisores_fixos: fixos, impactos: eventos.length, ms: Math.round(performance.now() - t0) },
  };
}

/** Aplica o resultado no shot: troca só o que a física gerou antes (trilhas e sons marcados). */
export function aplicarFisica(shot, r) {
  const alvos = new Set(r.trilhas.map((t) => t.alvo));
  shot.trilhas = (shot.trilhas || []).filter((t) => !(t.gerado === 'fisica' || (alvos.has(t.alvo) && ['pos', 'rot'].includes(t.prop) && (t.camada || 'base') === 'base')));
  shot.trilhas.push(...r.trilhas);
  if (r.eventos.length || shot.sons?.eventos?.some((e) => e.gerado === 'fisica')) {
    shot.sons ||= {}; shot.sons.eventos = (shot.sons.eventos || []).filter((e) => e.gerado !== 'fisica').concat(r.eventos);
  }
  return shot;
}
