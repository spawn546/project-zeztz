// Avaliação determinística do shot no quadro q: camadas Base → Procedural → Correções.
// Mesmo quadro, mesmo resultado: o render final e o preview sempre batem.
import * as THREE from 'three';

const rad = THREE.MathUtils.degToRad;
export const CAMADAS = ['base', 'procedural', 'correcoes'];
export const ROTULO_CAMADA = { base: 'Base', procedural: 'Procedural', correcoes: 'Correções' };

export const INTERPOLACOES = {
  linear: (t) => t,
  suave: (t) => t * t * (3 - 2 * t),
  entrada: (t) => t * t,
  saida: (t) => 1 - (1 - t) * (1 - t),
  degrau: () => 0,
};

/** Valor da trilha no quadro q (keys ordenadas por q). A interpolação vale para o trecho que chega na key. */
export function avaliarTrilha(keys, q) {
  if (!keys.length) return null;
  if (q <= keys[0].q) return keys[0].v;
  const ult = keys[keys.length - 1];
  if (q >= ult.q) return ult.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (q >= a.q && q <= b.q) {
      const f = INTERPOLACOES[b.i || 'linear'] || INTERPOLACOES.linear;
      const t = f((q - a.q) / (b.q - a.q || 1));
      return Array.isArray(a.v) ? a.v.map((x, k) => x + (b.v[k] - x) * t) : a.v + (b.v - a.v) * t;
    }
  }
  return ult.v;
}

function rampa(q, de, ate, entrada = 8) {
  if (q < de || q > ate) return 0;
  return Math.min(1, (q - de) / entrada, (ate - q) / entrada);
}

/** Procedurais: ciclos parametrizados aplicados por cima da base. */
const PROCEDURAIS = {
  andar(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, 8);
    if (!peso || !alvo.ossos) return;
    const fase = ((q - p.de) / (p.ciclo || 24)) * Math.PI * 2;
    const s = Math.sin(fase), c = Math.cos(fase);
    const o = alvo.ossos;
    const add = (n, x = 0, y = 0, z = 0) => { const b = o.get(n); if (b) { b.rotation.x += rad(x) * peso; b.rotation.y += rad(y) * peso; b.rotation.z += rad(z) * peso; } };
    add('coxa_esq', -s * p.passada); add('coxa_dir', s * p.passada);
    add('canela_esq', Math.max(0, c) * p.passada * 1.1); add('canela_dir', Math.max(0, -c) * p.passada * 1.1);
    add('pe_esq', s * 8); add('pe_dir', -s * 8);
    add('braco_esq', s * p.balanco); add('braco_dir', -s * p.balanco);
    add('antebraco_esq', -Math.abs(s) * p.balanco * 0.4); add('antebraco_dir', -Math.abs(s) * p.balanco * 0.4);
    add('coluna', 0, s * 4, 0);
    const quadril = o.get('quadril');
    if (quadril) quadril.position.y = alvo.quadrilY + Math.abs(Math.cos(fase)) * (p.quique || 0) * peso;
  },
  respirar(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, 1);
    const b = alvo.ossos?.get('peito');
    if (b && peso) b.rotation.x += rad(Math.sin((q / (p.periodo || 60)) * Math.PI * 2) * (p.amplitude || 2)) * peso;
  },
  olhar_para(p, q, alvo) {
    const peso = rampa(q, p.de, p.ate, p.entrada || 12) * (p.peso ?? 1);
    const b = alvo.ossos?.get(p.osso || 'cabeca');
    if (!b || !peso) return;
    b.parent.updateMatrixWorld(true);
    const pos = b.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(...p.ponto).sub(pos).normalize();
    const invPai = new THREE.Quaternion().copy(b.parent.getWorldQuaternion(new THREE.Quaternion())).invert();
    dir.applyQuaternion(invPai);
    const alvoQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    // limita a 70° para não quebrar o pescoço
    const ang = 2 * Math.acos(Math.min(1, Math.abs(alvoQ.w)));
    if (ang > rad(70)) alvoQ.slerp(new THREE.Quaternion(), 1 - rad(70) / ang);
    b.quaternion.slerp(b.quaternion.clone().multiply(alvoQ), peso);
  },
};
export const TIPOS_PROCEDURAL = Object.keys(PROCEDURAIS);

/**
 * Aplica o shot no quadro q.
 * `instancias`: Map nome → { raiz: Object3D, ossos: Map, quadrilY }.
 * `camera`: { pos, alvo } é preenchido aqui para a câmera do shot.
 */
export function avaliarShot(shot, q, instancias, camera) {
  const mudo = (c) => shot.camadas?.[c]?.mudo;
  // 1) repouso
  for (const inst of instancias.values()) {
    if (inst.ossos) { for (const b of inst.ossos.values()) b.rotation.set(0, 0, 0); const qd = inst.ossos.get('quadril'); if (qd) qd.position.y = inst.quadrilY; }
    if (inst.base) { inst.raiz.position.fromArray(inst.base.pos); inst.raiz.rotation.set(rad(inst.base.rot[0]), rad(inst.base.rot[1]), rad(inst.base.rot[2])); }
  }
  const aplicar = (tr) => {
    if (tr.mudo || tr.oculto) return;
    const v = avaliarTrilha(tr.keys, q);
    if (v == null) return;
    const [nome, osso] = tr.alvo.split('.');
    if (nome === 'camera') { camera[tr.prop] = v; return; }
    const inst = instancias.get(nome);
    if (!inst) return;
    const obj = osso ? inst.ossos?.get(osso) : inst.raiz;
    if (!obj) return;
    if (tr.prop === 'pos') obj.position.fromArray(v);
    else if (tr.prop === 'rot') {
      if (osso && tr.camada !== 'base') { obj.rotation.x += rad(v[0]); obj.rotation.y += rad(v[1]); obj.rotation.z += rad(v[2]); }
      else obj.rotation.set(rad(v[0]), rad(v[1]), rad(v[2]));
    } else if (tr.prop === 'escala') obj.scale.fromArray(v);
  };
  const solo = (shot.trilhas || []).some((t) => t.solo);
  const valida = (t) => !solo || t.solo;
  // 2) base
  if (!mudo('base')) for (const t of shot.trilhas || []) if ((t.camada || 'base') === 'base' && valida(t)) aplicar(t);
  // 3) procedural
  if (!mudo('procedural')) for (const p of shot.procedurais || []) {
    if (p.mudo) continue;
    const inst = instancias.get(p.alvo);
    if (inst && PROCEDURAIS[p.tipo]) PROCEDURAIS[p.tipo](p, q, inst);
  }
  // 4) correções (somam rotação nos ossos)
  if (!mudo('correcoes')) for (const t of shot.trilhas || []) if (t.camada === 'correcoes' && valida(t)) aplicar(t);
}

/** Insere ou substitui uma key num quadro. */
export function colocarKey(trilha, q, v, i = 'suave') {
  const k = trilha.keys.findIndex((x) => x.q === q);
  if (k >= 0) trilha.keys[k].v = v; else { trilha.keys.push({ q, v, i }); trilha.keys.sort((a, b) => a.q - b.q); }
}
