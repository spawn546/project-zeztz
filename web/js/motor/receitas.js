// Receitas procedurais: cada asset é uma lista ordenada de passos (formas, booleanas, espelho, array,
// tubo, torno). A mesma receita sempre gera a mesma malha; é isso que mantém EP01 e EP02 iguais.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Brush, Evaluator, SUBTRACTION, ADDITION, INTERSECTION } from 'three-bvh-csg';
import { terreno, montanhas, rocha, espalhar, espalharArvores, emBlocos } from './natureza.js';
import { aplicarRelevo } from './relevo.js';
import { placa, loft, feixe, casca } from './modelagem.js';
import { lago } from './agua.js';
import { materialTexturizado, materialTerreno } from './texturas.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const rad = THREE.MathUtils.degToRad;
const avaliador = new Evaluator();
avaliador.attributes = ['position', 'normal', 'uv'];

export const TIPOS_FORMA = ['importar', 'caixa', 'caixa_arredondada', 'cilindro', 'esfera', 'capsula', 'tubo', 'torno', 'cone', 'toro', 'terreno', 'montanhas', 'rocha', 'placa', 'loft', 'feixe', 'casca'];
export const TIPOS_MODIFICADOR = ['booleana', 'espelho', 'array', 'espalhar', 'incluir'];
/** Receitas da biblioteca do projeto, para o passo "incluir" (kits modulares). */
let BIBLIOTECA = {};
export function definirBiblioteca(b) { BIBLIOTECA = b || {}; }
const COM_CORES = new Set(['terreno', 'montanhas', 'rocha']);

/**
 * Malhas importadas (GLB do gerador 3D ou convertidas pelo Blender). A construção das receitas é
 * síncrona, então os GLBs são lidos antes (precarregarGLBs) e ficam neste cache: caminho → malhas.
 */
const GLBS = new Map();
export async function precarregarGLBs(caminhos, url = (c) => '/api/arquivo?caminho=' + encodeURIComponent(c)) {
  const carregador = new GLTFLoader();
  await Promise.all([...new Set(caminhos)].filter((c) => !GLBS.has(c)).map(async (c) => {
    try {
      const g = await carregador.loadAsync(url(c));
      const malhas = [];
      g.scene.updateMatrixWorld(true);
      // malha com esqueleto (rig automático): mantém skinIndex/skinWeight e o nome de cada junta, para o rig
      // do app religar os pesos aos próprios ossos pelo nome
      g.scene.traverse((o) => { if (o.isMesh) { const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); malhas.push({ nome: o.name, geo, cores: !!geo.attributes.color, material: o.material, juntas: o.isSkinnedMesh ? o.skeleton.bones.map((b) => b.name) : null }); } });
      GLBS.set(c, malhas);
    } catch (e) { console.warn('GLB não carregou', c, e); GLBS.set(c, []); }
  }));
}
export function arquivosImportados(receitas) { return Object.values(receitas || {}).flatMap((r) => (r?.passos || []).filter((p) => p.tipo === 'importar' && p.arquivo).map((p) => p.arquivo)); }

function importar(p, materiais, grupo, partes) {
  const malhas = GLBS.get(p.arquivo);
  if (!malhas) throw new Error(`importar: ${p.arquivo} não foi pré-carregado`);
  if (!malhas.length) throw new Error(`importar: ${p.arquivo} sem malhas`);
  const g = new THREE.Group(); g.name = p.nome; aplicarTransformacao(g, p);
  g.userData = { passo: p.nome, tipo: 'importar', material: p.material, osso: p.osso || null };
  for (const m of malhas) {
    let mat;
    // gerados com partes: cada parte (parte_0, parte_1…) pode ter seu material PBR, sem as cores pintadas
    const daParte = p.materiais_partes?.[m.nome];
    if (daParte && materiais[daParte]) mat = materiais[daParte];
    else if (p.material && materiais[p.material]) { mat = materiais[p.material]; if (m.cores && p.usar_cores !== false) { mat = mat.clone(); mat.vertexColors = true; } }
    else if (m.cores && p.usar_cores !== false) { mat = criarMaterial('importado', { cor: '#ffffff', rugosidade: p.rugosidade ?? 0.55, metalico: p.metalico ?? 0 }); mat.vertexColors = true; }
    else mat = m.material?.isMaterial ? m.material : materiais.__padrao;
    const me = new THREE.Mesh(m.geo, mat); me.name = `${p.nome}/${m.nome || 'malha'}`; me.castShadow = true; me.receiveShadow = true;
    me.userData = { passo: p.nome, material: daParte || p.material, osso: p.osso || null, tipo: 'importar' };
    if (m.juntas) {
      // pesos vindos do arquivo: a peça entra sozinha no rig (o montarRig só liga malhas, não grupos)
      Object.assign(me.userData, { osso: p.osso || 'quadril', vinculo: 'suave', juntasImportadas: m.juntas });
      aplicarTransformacao(me, p); grupo.add(me); partes.set(me.name, me); continue;
    }
    g.add(me);
  }
  if (g.children.length) { partes.set(p.nome, g); grupo.add(g); }
}

/** Material PBR a partir da definição da receita. */
export function criarMaterial(nome, d = {}) {
  if (d.textura || d.listras) { const t = materialTexturizado(nome, d); if (t) return t; }
  // node material: a chuva (chuva.js) troca cor, rugosidade e verniz por nós
  const m = new THREE.MeshPhysicalNodeMaterial({
    name: nome,
    color: new THREE.Color(d.cor || '#808080'),
    roughness: d.rugosidade ?? 0.5,
    metalness: d.metalico ?? 0,
    clearcoat: d.verniz ?? 0,
    clearcoatRoughness: 0.15,
  });
  if (d.emissivo) { m.emissive = new THREE.Color(d.emissivo); m.emissiveIntensity = d.intensidade_emissiva ?? 1; }
  if (d.transmissao) { m.transmission = d.transmissao; m.ior = d.ior ?? 1.45; m.thickness = d.espessura ?? 0.1; }
  m.userData.def = d;
  return m;
}

function geometria(p, suave) {
  const t = p.tamanho || [1, 1, 1];
  // peças suaves precisam de anéis ao longo do comprimento para dobrar bonito
  const aneis = (comp) => p.segmentos_altura ?? (suave ? Math.max(2, Math.round(comp / 0.02)) : 1);
  switch (p.tipo) {
    case 'caixa': return new THREE.BoxGeometry(t[0], t[1], t[2]);
    case 'caixa_arredondada': {
      const r = Math.min(p.raio ?? 0.05, Math.min(...t) / 2 - 1e-4);
      return new RoundedBoxGeometry(t[0], t[1], t[2], p.segmentos ?? 4, r);
    }
    case 'cilindro': return new THREE.CylinderGeometry(p.raio_topo ?? p.raio ?? 0.5, p.raio ?? 0.5, p.altura ?? 1, p.segmentos ?? 32, aneis(p.altura ?? 1), !!p.aberto || p.lado === 'dentro');
    case 'cone': return new THREE.ConeGeometry(p.raio ?? 0.5, p.altura ?? 1, p.segmentos ?? 32);
    case 'esfera': return new THREE.SphereGeometry(p.raio ?? 0.5, p.segmentos ?? 32, Math.round((p.segmentos ?? 32) * 0.75));
    case 'capsula': return new THREE.CapsuleGeometry(p.raio ?? 0.1, p.comprimento ?? 0.3, 8, 24, aneis(p.comprimento ?? 0.3));
    case 'toro': return new THREE.TorusGeometry(p.raio ?? 0.5, p.espessura ?? 0.1, 16, p.arco ? Math.max(12, Math.round(48 * p.arco / 360)) : 48, THREE.MathUtils.degToRad(p.arco ?? 360));
    case 'tubo': {
      const curva = new THREE.CatmullRomCurve3(p.pontos.map((v) => new THREE.Vector3(...v)), false, 'catmullrom', 0.3);
      return new THREE.TubeGeometry(curva, p.segmentos ?? Math.max(24, p.pontos.length * 16), p.raio ?? 0.05, 12, false);
    }
    case 'torno': return new THREE.LatheGeometry(p.pontos.map(([x, y]) => new THREE.Vector2(x, y)), p.segmentos ?? 32);
    case 'terreno': return terreno(p);
    case 'montanhas': return montanhas(p);
    case 'rocha': return rocha(p);
    case 'placa': return placa(p);
    case 'loft': return loft(p);
    case 'feixe': return feixe(p);
    case 'casca': return casca(p);
    default: throw new Error(`tipo de forma desconhecido: ${p.tipo}`);
  }
}

function aplicarTransformacao(obj, p) {
  if (p.pos) obj.position.set(...p.pos);
  if (p.rot) obj.rotation.set(rad(p.rot[0]), rad(p.rot[1]), rad(p.rot[2]));
  if (p.escala) Array.isArray(p.escala) ? obj.scale.set(...p.escala) : obj.scale.setScalar(p.escala);
}

// geometrias já tesseladas e deslocadas: cópias de um kit (muros, contêineres) reusam a mesma
const cacheGeo = new Map();
function malha(p, materiais, modoRig) {
  let mat = materiais[p.material] || materiais.__padrao;
  const def = mat.userData?.def;
  const comRelevo = def?.textura && p.tipo !== 'terreno' && p.tipo !== 'montanhas' && p.relevo !== false;
  let g;
  if (comRelevo) {
    const { pos, rot, escala, nome, osso, ossos, vinculo, ...forma } = p;
    const k = JSON.stringify([forma, def, (p.vinculo || modoRig) === 'suave']);
    g = cacheGeo.get(k);
    if (!g) { g = aplicarRelevo(geometria(p, (p.vinculo || modoRig) === 'suave'), def); if (cacheGeo.size > 3000) cacheGeo.clear(); cacheGeo.set(k, g); }
    void pos; void rot; void escala; void nome; void osso; void ossos; void vinculo;
  } else g = geometria(p, (p.vinculo || modoRig) === 'suave');
  if (p.lado === 'dentro' || p.lado === 'duplo') { mat = mat.clone(); mat.side = p.lado === 'dentro' ? THREE.BackSide : THREE.DoubleSide; }
  if ((p.tipo === 'terreno' || p.tipo === 'montanhas') && p.texturas) { const mt = materialTerreno(p); if (mt) mat = mt; else { mat = mat.clone(); mat.vertexColors = true; } }
  else if (COM_CORES.has(p.tipo)) { mat = mat.clone(); mat.vertexColors = true; if (!p.material) mat.color.set('#ffffff'); }
  const m = new THREE.Mesh(g, mat);
  m.name = p.nome;
  aplicarTransformacao(m, p);
  m.castShadow = p.lado !== 'dentro'; m.receiveShadow = true;
  m.userData = { passo: p.nome, material: p.material, osso: p.osso || null, tipo: p.tipo, vinculo: p.vinculo || null, ossos: p.ossos || null, rigidez: p.rigidez || null, preservar_volume: p.preservar_volume ?? null, inflar: p.inflar ?? null, fundo: p.fundo ?? (p.tipo === 'montanhas' || p.tipo === 'terreno') };
  // chão: onde pés e patas pisam (terreno usa a função de altura exata; o resto é raycast)
  if (p.chao || p.tipo === 'terreno') m.userData.chao = true;
  if (p.tipo === 'terreno') m.userData.terrenoDef = p;
  return m;
}

const OPERACOES = { subtrair: SUBTRACTION, somar: ADDITION, intersectar: INTERSECTION };

function booleana(passo, partes, materiais) {
  const alvo = partes.get(passo.alvo);
  if (!alvo) throw new Error(`booleana: alvo "${passo.alvo}" não existe antes deste passo`);
  const forma = malha({ nome: '__corte', ...passo.forma }, materiais);
  forma.updateMatrixWorld(); alvo.updateMatrixWorld();
  const a = new Brush(alvo.geometry, alvo.material); a.position.copy(alvo.position); a.rotation.copy(alvo.rotation); a.scale.copy(alvo.scale); a.updateMatrixWorld();
  const b = new Brush(forma.geometry, alvo.material); b.position.copy(forma.position); b.rotation.copy(forma.rotation); b.scale.copy(forma.scale); b.updateMatrixWorld();
  // o resultado sai no espaço local do primeiro pincel (o alvo), então a malha fica no lugar
  const r = avaliador.evaluate(a, b, OPERACOES[passo.operacao] ?? SUBTRACTION);
  r.geometry.clearGroups();
  alvo.geometry.dispose();
  alvo.geometry = r.geometry;
  alvo.userData.booleanas = (alvo.userData.booleanas || 0) + 1;
}

function trocarNome(nome, [de, para]) { return nome.includes(de) ? nome.replace(de, para) : nome + '_espelho'; }

function espelho(passo, partes, grupo) {
  const eixo = { x: 0, y: 1, z: 2 }[passo.eixo || 'x'];
  for (const n of passo.alvos) {
    const o = partes.get(n);
    if (!o) throw new Error(`espelho: "${n}" não existe`);
    const c = o.clone();
    c.geometry = o.geometry.clone();
    c.name = passo.trocar ? trocarNome(o.name, passo.trocar) : o.name + '_espelho';
    const troca = (n) => (n && passo.trocar ? trocarNome(n, passo.trocar) : n);
    c.userData = { ...o.userData, passo: c.name, osso: troca(o.userData.osso), ossos: o.userData.ossos ? o.userData.ossos.map(troca) : null, origem: passo.nome, espelhoDe: o.name };
    const p = c.position.toArray(); p[eixo] = -p[eixo]; c.position.fromArray(p);
    if (eixo === 0) { c.rotation.y = -c.rotation.y; c.rotation.z = -c.rotation.z; }
    partes.set(c.name, c); grupo.add(c);
  }
}

function array(passo, partes, grupo) {
  const o = partes.get(passo.alvo);
  if (!o) throw new Error(`array: "${passo.alvo}" não existe`);
  const d = new THREE.Vector3(...(passo.deslocamento || [1, 0, 0]));
  for (let i = 1; i < (passo.quantidade ?? 2); i++) {
    const c = o.clone();
    c.name = `${o.name}_${i + 1}`;
    c.position.addScaledVector(d, i);
    if (passo.giro) c.rotation.y += rad(passo.giro * i);
    c.userData = { ...o.userData, passo: c.name, origem: passo.nome };
    partes.set(c.name, c); grupo.add(c);
  }
}

/**
 * Constrói o asset. Devolve { grupo, partes, erros, stats }.
 * `ate` limita a execução até o passo N (para ver o estado de um passo intermediário).
 */
export function construir(receita, { ate = Infinity, ligados, profundidade = 0 } = {}) {
  const grupo = new THREE.Group();
  grupo.name = receita.id;
  grupo.userData = { asset: receita.id, tipo: receita.tipo, versao: receita.versao };
  const materiais = { __padrao: criarMaterial('padrão', { cor: '#9a9ca3', rugosidade: 0.6 }) };
  for (const [n, d] of Object.entries(receita.materiais || {})) materiais[n] = criarMaterial(n, d);
  const partes = new Map();
  const erros = [];
  (receita.passos || []).forEach((p, i) => {
    if (i >= ate) return;
    if (p.desligado || (ligados && ligados[i] === false)) return;
    try {
      if (p.tipo === 'booleana') booleana(p, partes, materiais);
      else if (p.tipo === 'espelho') espelho(p, partes, grupo);
      else if (p.tipo === 'array') array(p, partes, grupo);
      else if (p.tipo === 'importar') importar(p, materiais, grupo, partes);
      else if (p.tipo === 'incluir') {
        // { ref: "props/barreira", pos, rot, escala } ou { ref, copias: [{ pos, rot, escala }, ...] }
        const sub = BIBLIOTECA[p.ref];
        if (!sub) throw new Error(`receita ${p.ref} não está na biblioteca`);
        if (profundidade > 4) throw new Error('incluir aninhado demais (ciclo?)');
        const copias = p.copias || [{ pos: p.pos, rot: p.rot, escala: p.escala }];
        const sg = new THREE.Group(); sg.name = p.nome; sg.userData = { passo: p.nome, tipo: 'incluir', ref: p.ref };
        copias.forEach((cp, k) => {
          const { grupo: g2 } = construir(sub, { profundidade: profundidade + 1 });
          g2.name = `${p.nome}#${k}`; aplicarTransformacao(g2, cp); sg.add(g2);
        });
        partes.set(p.nome, sg); grupo.add(sg);
      }
      else if (p.tipo === 'lago') { const m = lago(p); partes.set(p.nome, m); grupo.add(m); }
      else if (p.tipo === 'espalhar') {
        const tdef = receita.passos.find((x) => x.tipo === 'terreno' && (!p.terreno || x.nome === p.terreno));
        const mr = (materiais[p.material] || criarMaterial('rocha', { cor: '#ffffff', rugosidade: 0.9 })).clone(); mr.vertexColors = true;
        const im = p.forma === 'arvore' ? espalharArvores(p, tdef, criarMaterial('casca', { textura: p.textura_tronco || 'Bark014', repeticao_m: 1.2, cor: '#9a8f86' })) : emBlocos(espalhar(p, tdef, mr), p.forma === 'grama' || p.forma === 'flor' || !p.forma ? 12 : 20, p.forma === 'grama' || p.forma === 'flor' || !p.forma ? 75 : p.forma === 'pedrinha' ? 60 : 0); im.name = p.nome; im.userData = { passo: p.nome, tipo: 'espalhar', material: p.material };
        if (p.pos) im.position.set(...p.pos);
        partes.set(p.nome, im); grupo.add(im);
      }
      else { const m = malha(p, materiais, receita.rig?.modo); partes.set(p.nome, m); grupo.add(m); }
    } catch (e) { erros.push({ passo: i, nome: p.nome, erro: e.message }); }
  });
  let tris = 0;
  const geoVistas = new Set(); // blocos de instâncias dividem a mesma geometria: conta uma vez
  grupo.traverse((o) => { if (o.isMesh && !geoVistas.has(o.geometry)) { geoVistas.add(o.geometry); tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
  return { grupo, partes, materiais, erros, stats: { triangulos: Math.round(tris), partes: partes.size } };
}

export { mergeVertices };
