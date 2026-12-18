// Pipeline de rig: template de esqueleto → encaixe na malha → vínculo (rígido por peça) →
// poses de teste com checagem automática → aprovação. Cada etapa devolve um relatório que a UI
// e o Claude (via MCP) leem igual.
import * as THREE from 'three';

const rad = THREE.MathUtils.degToRad;

export const ETAPAS_RIG = [
  { id: 'template', nome: 'Template', dica: 'Escolhe o esqueleto base (humanoide, quadrúpede, braço mecânico)' },
  { id: 'encaixe', nome: 'Encaixe', dica: 'Escala pela altura do asset e alinha cada osso às peças vinculadas a ele' },
  { id: 'orientacao', nome: 'Orientação', dica: 'Confere eixos dos ossos: o eixo de dobra precisa ser o mesmo em todo membro' },
  { id: 'vinculo', nome: 'Vínculo', dica: 'Liga peças aos ossos. Modo rígido para hard surface, pesos suaves para pele e tecido' },
  { id: 'poses', nome: 'Poses de teste', dica: 'Aplica poses extremas e mede colisões e perda de volume' },
  { id: 'aprovacao', nome: 'Aprovação', dica: 'Trava a versão do rig. Só aprova sem falha aberta' },
];

/** Cria os ossos do template escalados pela altura e encaixados nas peças. */
export function criarEsqueleto(template, altura, partes) {
  const ossos = new Map();
  const mundo = new Map();
  for (const d of template.ossos) {
    const p = new THREE.Vector3(...d.pos).multiplyScalar(altura);
    // encaixe: membros laterais seguem o X médio das peças vinculadas ao osso
    const ligadas = [...partes.values()].filter((m) => m.userData.osso === d.nome);
    if (ligadas.length && Math.abs(p.x) > 0.01) {
      p.x = ligadas.reduce((s, m) => s + m.position.x, 0) / ligadas.length;
    }
    mundo.set(d.nome, p);
  }
  let raiz = null;
  for (const d of template.ossos) {
    const b = new THREE.Bone();
    b.name = d.nome;
    const p = mundo.get(d.nome);
    if (d.pai) { b.position.copy(p).sub(mundo.get(d.pai)); ossos.get(d.pai).add(b); }
    else { b.position.copy(p); raiz = b; }
    ossos.set(d.nome, b);
  }
  return { raiz, ossos };
}

/** Vínculo rígido: cada peça vira filha do seu osso, mantendo a posição no mundo. */
export function vincularRigido(grupo, raiz, partes) {
  grupo.add(raiz);
  grupo.updateMatrixWorld(true);
  const semOsso = [];
  for (const m of partes.values()) {
    const nome = m.userData.osso;
    const osso = nome && raiz.getObjectByName(nome);
    if (!osso) { if (nome) semOsso.push(m.name); continue; }
    osso.attach(m);
  }
  return { semOsso };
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

/**
 * Checagem de pose: procura peças de ossos não vizinhos que se atravessam (caixas envolventes
 * encolhidas em 15% para não acusar contato encostado).
 */
export function checarPose(grupo, ossos, template) {
  grupo.updateMatrixWorld(true);
  const pai = new Map(template.ossos.map((o) => [o.nome, o.pai]));
  const vizinhos = (a, b) => a === b || pai.get(a) === b || pai.get(b) === a || pai.get(a) === pai.get(b);
  const caixas = [];
  grupo.traverse((m) => {
    if (!m.isMesh || !m.userData.osso) return;
    const c = new THREE.Box3().setFromObject(m);
    const centro = c.getCenter(new THREE.Vector3()); const t = c.getSize(new THREE.Vector3()).multiplyScalar(0.85);
    caixas.push({ m, osso: m.userData.osso, c: new THREE.Box3().setFromCenterAndSize(centro, t) });
  });
  const colisoes = [];
  for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) {
    const a = caixas[i], b = caixas[j];
    if (vizinhos(a.osso, b.osso)) continue;
    if (a.c.intersectsBox(b.c)) {
      const inter = a.c.clone().intersect(b.c).getSize(new THREE.Vector3());
      const vol = inter.x * inter.y * inter.z;
      if (vol > 1e-5) colisoes.push({ a: a.m.name, b: b.m.name, ponto: a.c.clone().intersect(b.c).getCenter(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)), volume: +vol.toFixed(6) });
    }
  }
  return { colisoes, ok: colisoes.length === 0 };
}

/** Roda todas as poses do template e monta o relatório da etapa "Poses de teste". */
export function testarTodas(grupo, ossos, template) {
  const r = {};
  for (const [nome, pose] of Object.entries(template.poses_teste || {})) {
    poseRepouso(ossos); aplicarPose(ossos, pose);
    r[nome] = checarPose(grupo, ossos, template);
  }
  poseRepouso(ossos);
  return r;
}
