// Viewport: renderer WebGPU (cai para WebGL2 sozinho), câmeras, luzes do rig, isolamento,
// modos de visualização, seleção por clique e gizmo de transformação.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import { DynamicLighting } from 'three/addons/lighting/DynamicLighting.js';
import { construir } from './receitas.js';
import { pass, uniform } from 'three/tsl';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { montarRig, volumesRepouso, pesoDoOsso } from './rig.js';
import { avaliarShot, controlesIK, cadeiaIK, avaliarTrilha } from './animacao.js';
import { definirContexto, poloMundo, ikPolo, orientarMundo } from './ossos.js';
import { alturaTerreno } from './natureza.js';
import { criarUniformsVfx, aplicarVfx, atualizarVfx } from './vfx.js';
import { U, criarCeu, criarChuva, aplicarAmbiente, valorNoQuadro, criarPipeline, criarUniformsPos, aplicarPos } from './atmosfera.js';
import { molharInstancia, criarRespingos, escolherLuzesChuva, umidadeNoQuadro } from './chuva.js';
import { criarEfeitos, criarCone, atualizarCone, animarLuz } from './efeitos.js';
import { criarLotes, aplicarLotes, pecaDoLote } from './lotes.js';
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';

const rad = THREE.MathUtils.degToRad;
const AZUL = 0x5aa9ff;

// Raio acelerado por BVH em toda malha estática com mais de 2.000 triângulos: seleção por clique,
// zoom na direção do cursor, foco da câmera e consulta de chão deixam de testar triângulo por
// triângulo. A BVH de seleção é "indirect" (não reordena o índice) e fica fora de boundsTree:
// o path tracer só aceita a dele, direta, e a usa quando já existe.
const raioPadrao = THREE.Mesh.prototype.raycast;
THREE.Mesh.prototype.raycast = function (raio, hits) {
  const g = this.geometry;
  if (this.isSkinnedMesh || this.isInstancedMesh || this.isBatchedMesh || !g?.attributes?.position) return raioPadrao.call(this, raio, hits);
  if (g.boundsTree) return acceleratedRaycast.call(this, raio, hits);
  if (!g._bvhRaio) {
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (tris < 2000) return raioPadrao.call(this, raio, hits);
    Object.defineProperty(g, '_bvhRaio', { value: new MeshBVH(g, { indirect: true }), writable: true, configurable: true });
  }
  g.boundsTree = g._bvhRaio;
  try { return acceleratedRaycast.call(this, raio, hits); } finally { g.boundsTree = null; }
};

export const MODOS_VISUAIS = [
  { id: 'sombreado', nome: 'Sombreado', dica: 'Materiais e luzes do shot' },
  { id: 'argila', nome: 'Argila', dica: 'Tudo cinza fosco: julga forma e luz sem a cor atrapalhar' },
  { id: 'arame', nome: 'Arame', dica: 'Só as arestas: densidade da malha e topologia' },
  { id: 'normais', nome: 'Normais', dica: 'Cores pela direção da superfície: acha faces invertidas e quinas duras' },
  { id: 'xadrez', nome: 'UV', dica: 'Xadrez sobre o UV: estica ou comprime onde a textura vai distorcer' },
  { id: 'ossos', nome: 'Ossos', dica: 'Mostra o esqueleto e as juntas: clique numa junta para selecionar o osso' },
  { id: 'pesos', nome: 'Pesos', dica: 'Cor do quanto cada ponto segue o osso selecionado: azul nada, verde metade, vermelho tudo' },
];
export const ISOLAMENTOS = [
  { id: 'tudo', nome: 'Tudo', dica: 'Cena completa' },
  { id: 'personagem', nome: 'Só personagem', dica: 'Esconde cenário e props: só personagens e luzes' },
  { id: 'cenario', nome: 'Só cenário', dica: 'Esconde personagens: testa a luz do set vazio' },
  { id: 'objeto', nome: 'Só objeto', dica: 'Só o objeto selecionado' },
  { id: 'escolhidos', nome: 'Só a seleção', dica: 'Só os objetos selecionados ao apertar I (Ctrl ou Shift + clique soma objetos). I de novo volta a tudo' },
  { id: 'luzes', nome: 'Só luzes', dica: 'Tudo em argila para ver só o desenho da luz' },
  { id: 'turntable', nome: 'Turntable', dica: 'Personagem girando: confere o modelo de todos os lados' },
];

function texturaXadrez() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#2b2d33' : '#d9d9d6'; g.fillRect(x * 32, y * 32, 32, 32); }
  g.fillStyle = '#5aa9ff'; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Céu em gradiente (equiretangular) usado como ambiente no raster e no path tracing. */
function ceuGradiente(amb) {
  const w = 64, h = 32, d = new Float32Array(w * h * 4);
  const ceu = new THREE.Color(amb.ceu), hor = new THREE.Color(amb.horizonte), chao = new THREE.Color(amb.chao);
  const k = amb.intensidade ?? 1;
  for (let y = 0; y < h; y++) {
    const v = 1 - y / (h - 1); // 1 = topo
    const c = v > 0.5 ? hor.clone().lerp(ceu, Math.pow((v - 0.5) * 2, 0.7)) : chao.clone().lerp(hor, Math.pow(v * 2, 2));
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = c.r * k; d[i + 1] = c.g * k; d[i + 2] = c.b * k; d[i + 3] = 1; }
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.flipY = true; t.needsUpdate = true;
  return t;
}

export class Cena {
  constructor(canvas) {
    this.canvas = canvas;
    this.cena = new THREE.Scene();
    this.ajudantes = new THREE.Scene();
    this.instancias = new Map();
    this.luzes = new Map();
    this.modoVisual = 'sombreado';
    this.isolar = 'tudo';
    this.isolados = new Set(); // instâncias isoladas (modo 'escolhidos')
    this.ossosVisiveis = false; // botão Ossos: esqueleto dos personagens visível em qualquer modo
    this.multi = new Set();    // seleção múltipla: Ctrl ou Shift + clique soma/tira objetos (outliner e viewport)
    this.selecao = null;
    this.usarCameraShot = false;
    this.cameraShotDados = { pos: [3, 1.6, 3], alvo: [0, 1, 0] };
    this.aoSelecionar = () => {};
    this.aoTransformar = () => {};
    this.sujo = true;
    this.xadrez = null;
    /** lotes estáticos do cenário (lotes.js): ligados no raster, desligados no path tracing */
    this.lotesLigados = true;
    this.lotesBloqueados = false;
    this.lotesProntos = Promise.resolve();
  }

  async iniciar() {
    // pede à placa os limites de buffer que ela tem de verdade (o padrão do WebGPU é 128 MB por binding;
    // a cena com vegetação passa disso no path tracer)
    const requiredLimits = {};
    try {
      const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
      if (ad) for (const k of ['maxStorageBufferBindingSize', 'maxBufferSize']) requiredLimits[k] = ad.limits[k];
    } catch { /* sem adaptador: segue com o padrão */ }
    const r = new THREE.WebGPURenderer({ canvas: this.canvas, antialias: true, alpha: false, trackTimestamp: true, powerPreference: 'high-performance', requiredLimits });
    await r.init();
    // luzes sem sombra entram em arrays com laço no shader: shaders bem menores (o Chrome compila
    // cada um na placa em ~0,5 s com 16 luzes desenroladas) e mudar a quantidade de luzes não recompila.
    // Desligável: localStorage zeztz.luzDinamica = 0
    if (localStorage.getItem('zeztz.luzDinamica') !== '0') r.lighting = new DynamicLighting({ maxPointLights: 32, maxSpotLights: 32, maxDirectionalLights: 4 });
    r.toneMapping = THREE.AgXToneMapping;
    r.setClearColor(0x000000, 0); // passes sem fundo (ajudantes) saem com alfa 0 fora dos objetos; a cena tem fundo próprio
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer = r;
    this.webgpu = !!r.backend?.isWebGPUBackend;
    try { THREE.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init()); } catch (e) { console.warn('LTC', e); }

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 4000);
    this.camera.position.set(4.5, 2.6, 5.5);
    /** proporção do quadro final (largura/altura), vinda de projeto.resolucao */
    this.proporcao = 16 / 9;
    this.cameraShot = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 4000);
    this.cameraShot.name = 'câmera do shot';
    this.controles = new OrbitControls(this.camera, this.canvas);
    this.controles.target.set(0, 0.9, 0);
    this.controles.enableDamping = true;
    this.controles.maxDistance = 1500;
    // órbita mais responsiva: zoom em direção ao cursor, passo maior e menos arrasto
    this.controles.dampingFactor = 0.15;
    this.controles.zoomSpeed = 1.6;
    this.controles.zoomToCursor = true;
    this.controles.panSpeed = 1.2;
    this.controles.minDistance = 0.05;
    this.controles.addEventListener('change', () => { this.sujo = true; this.aoMoverCamera?.(); });
    this.controles.addEventListener('end', () => { if (this.pilotando) this.aoSoltarPiloto?.(); });

    this.grade = new THREE.GridHelper(20, 40, 0x3a3d44, 0x24262b);
    // atmosfera: céu de nuvens e chuva (ligados pelo ambiente do shot)
    this.ceu = criarCeu(U); this.ceu.visible = false;
    this.chuva = criarChuva(U); this.chuva.visible = false;
    // chuva que o mundo sente: respingos no chão e nos personagens; efeitos (relâmpago, feixe, faíscas, fumaça)
    this.respingos = criarRespingos(); this.respingos.grupo.visible = false; this.cena.add(this.respingos.grupo);
    this.efeitos = criarEfeitos(this);
    this.fps = 24;
    this.grade.material.transparent = true; this.grade.material.opacity = 0.6;
    this.ajudantes.add(this.grade);
    this.caixaSel = new THREE.Box3Helper(new THREE.Box3(), AZUL); this.caixaSel.visible = false;
    this.ajudantes.add(this.caixaSel);
    // ajudante da câmera do shot com alcance curto (a câmera real enxerga até 500 m)
    this.cameraGizmo = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 0.6);
    this.gizmoCam = new THREE.CameraHelper(this.cameraGizmo); this.ajudantes.add(this.gizmoCam);

    // alças de IK do animador: ponta da cadeia (losango) e direção do joelho ou cotovelo (bolinha)
    const matAlca = (cor) => new THREE.MeshBasicMaterial({ color: cor, depthTest: false, transparent: true, opacity: 0.9 });
    this.alcaIK = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), matAlca(0xffb020)); this.alcaIK.renderOrder = 999; this.alcaIK.visible = false; this.alcaIK.name = 'alça IK';
    this.alcaPolo = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), matAlca(0x9ac7ff)); this.alcaPolo.renderOrder = 999; this.alcaPolo.visible = false; this.alcaPolo.name = 'polo IK';
    this.linhaPolo = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0x9ac7ff, dashSize: 0.04, gapSize: 0.03, depthTest: false }));
    this.linhaPolo.renderOrder = 998; this.linhaPolo.visible = false;
    this.ajudantes.add(this.alcaIK, this.alcaPolo, this.linhaPolo);

    this.transform = new TransformControls(this.camera, this.canvas);
    this.transform.setSize(0.8);
    this.transform.addEventListener('dragging-changed', (e) => {
      this.controles.enabled = !e.value && !this.usarCameraShot;
      const o = this.transform.object;
      if (e.value && o) o.userData.antesArrasto = { pos: o.position.toArray(), rot: [o.rotation.x, o.rotation.y, o.rotation.z], escala: o.scale.toArray() };
      if (!e.value && o) this.aoTransformar(o, this.transform.mode);
    });
    this.transform.addEventListener('change', () => {
      const o = this.transform.object;
      if ((o === this.alcaIK || o === this.alcaPolo) && this.transform.dragging) { this.previaIK(); return; }
      const l = o?.userData.luz && this.luzes.get(o.userData.luz);
      if (l && this.transform.dragging) {
        l.luz.position.copy(o.position);
        if (this.transform.mode === 'rotate') { const a = this.alvoDoGizmo(l); if (l.luz.target) { l.luz.target.position.fromArray(a); l.luz.target.updateMatrixWorld(); } else l.luz.lookAt(new THREE.Vector3(...a)); }
        else if (l.def.alvo && l.luz.target) o.lookAt(new THREE.Vector3(...l.def.alvo));
        else if (l.def.alvo) l.luz.lookAt(new THREE.Vector3(...l.def.alvo));
        this.aoMudarLuz?.();
      }
      this.sujo = true; this.atualizarCaixaSel(); this.atualizarJuntas();
    });
    this.ajudantes.add(this.transform.getHelper());

    this.raio = new THREE.Raycaster();
    let ini = null;
    this.canvas.addEventListener('pointerdown', (e) => { ini = [e.clientX, e.clientY]; });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!ini || Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 4 || this.transform.dragging) return;
      this.clicar(e);
    });
    new ResizeObserver(() => this.redimensionar()).observe(this.canvas.parentElement);
    this.redimensionar();
  }

  redimensionar() {
    const el = this.canvas.parentElement;
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h || this.capturando) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.cameraShot.aspect = w / h; this.cameraShot.updateProjectionMatrix();
    this.sujo = true;
    this.aoRedimensionar?.();
  }

  // ---------- câmera do shot: pilotar e profundidade de campo ----------
  /** Pilotar: a câmera de trabalho assume a câmera do shot; soltar o mouse grava key. */
  pilotar(on) {
    this.pilotando = on;
    if (on) { this.usarCameraShot = false; this.sincronizarPiloto(); }
    this.transform.camera = this.cameraAtiva;
    this.controles.enabled = true;
    this.sujo = true;
  }

  sincronizarPiloto() {
    this.camera.position.copy(this.cameraShot.position);
    this.controles.target.fromArray(this.cameraShotDados.alvo);
    this.camera.fov = this.cameraShot.fov; this.camera.updateProjectionMatrix();
    this.controles.update();
    this.sujo = true;
  }

  /** Lente em mm (sensor full frame de 36 mm) nas duas câmeras quando pilotando. */
  definirLente(mm) {
    this.cameraShot.setFocalLength(mm);
    if (this.pilotando) { this.camera.fov = this.cameraShot.fov; this.camera.updateProjectionMatrix(); }
    this.sujo = true;
  }

  /** Converte lente, abertura (f/N) e distância de foco em parâmetros do nó de DOF. */
  parametrosDof(cam = this.shot?.camera || {}) {
    const f = (cam.lente_mm || 50) / 1000, N = cam.abertura || 4, s = Math.max(cam.foco_m || 4, 0.05), coc = 0.00003;
    const H = (f * f) / (N * coc) + f;
    const perto = (s * (H - f)) / (H + s - 2 * f);
    const longe = s < H ? (s * (H - f)) / (H - s) : Infinity;
    const faixa = Math.min(Number.isFinite(longe) ? (longe - perto) * 1.5 : 60, 60);
    return { foco: s, faixa: Math.max(faixa, 0.03), bokeh: Math.min(Math.max(((cam.lente_mm || 50) / N) / 8, 0.4), 10), perto, longe };
  }

  get dofLigado() { return !!this.shot?.camera?.dof && (this.usarCameraShot || this.pilotando); }
  /** pela câmera do shot o quadro passa pelo pós (DOF, bloom, cor, vinheta, grão) */
  get posLigado() { return (this.usarCameraShot || this.pilotando) && (!!this.shot?.pos || !!this.shot?.vfx || this.dofLigado); }
  get vfxLigado() { return !!this.shot?.vfx && (this.usarCameraShot || this.pilotando); }

  pipelinePos(cam) {
    this.posU ||= criarUniformsPos();
    this.pipes ||= new Map();
    const chave = cam.uuid + (this.dofLigado ? ':dof' : '') + (this.vfxLigado ? ':vfx' : '');
    if (!this.pipes.has(chave)) this.pipes.set(chave, criarPipeline(this.renderer, this.cena, cam, U, { ...this.posU, dof: this.dofLigado ? this.posU.dof : null, vfx: this.vfxLigado ? (this.vfxU ||= criarUniformsVfx()) : null, ajudantes: { cena: this.ajudantes, mostrar: (this.posU.mostrarAjudantes ||= uniform(1)) } }));
    if (this.dofLigado) { const d = this.parametrosDof(); this.posU.dof.foco.value = d.foco; this.posU.dof.faixa.value = d.faixa; this.posU.dof.bokeh.value = d.bokeh; }
    return this.pipes.get(chave);
  }

  pipelineDof(cam) {
    this.dofU ||= { foco: uniform(4), faixa: uniform(1), bokeh: uniform(2) };
    this.pipes ||= new Map();
    if (!this.pipes.has(cam)) {
      const sp = pass(this.cena, cam);
      const p = new THREE.RenderPipeline(this.renderer);
      p.outputNode = dof(sp.getTextureNode(), sp.getViewZNode(), this.dofU.foco, this.dofU.faixa, this.dofU.bokeh);
      this.pipes.set(cam, p);
    }
    const d = this.parametrosDof();
    this.dofU.foco.value = d.foco; this.dofU.faixa.value = d.faixa; this.dofU.bokeh.value = d.bokeh;
    return this.pipes.get(cam);
  }

  get cameraAtiva() { return this.usarCameraShot ? this.cameraShot : this.camera; }

  limpar() {
    // guarda as instâncias do shot que sai: o próximo shot com os mesmos assets as reaproveita
    // (reconstruir e recompilar os materiais custa minutos por troca de shot no render)
    this._pool = this.shot && !(this.shot.overrides || []).length ? new Map([...this.instancias.values()].filter((i) => i._chave).map((i) => [i._chave, i])) : null;
    const previa = this.previa;
    this.previa = null;
    if (previa?.esqueleto) this.ajudantes.remove(previa.esqueleto);
    if (previa?.juntas) this.ajudantes.remove(previa.juntas);
    for (const inst of this.instancias.values()) { this.cena.remove(inst.raiz); if (inst.esqueleto) this.ajudantes.remove(inst.esqueleto); if (inst.juntas) this.ajudantes.remove(inst.juntas); }
    // luzes não saem da cena: voltam para a reserva apagadas (mudar o conjunto de luzes recompila
    // todos os materiais; trocar de shot só muda intensidade, cor e posição)
    this.reservaCones ||= new Map();
    for (const l of this.luzes.values()) {
      this.devolverLuz(l); this.ajudantes.remove(l.gizmo);
      if (l.cone) { this.cena.remove(l.cone.cone); if (!this.reservaCones.has(l.cone.chave)) this.reservaCones.set(l.cone.chave, []); this.reservaCones.get(l.cone.chave).push(l.cone); }
    }
    this.instancias.clear(); this.luzes.clear(); this.blocosLonge = undefined;
    this.transform.detach();
  }

  /** Monta o shot: instancia assets pelas receitas, aplica rigs e o rig de luz, com overrides. */
  carregarShot(shot, { assets, rigs, luzes, versoes = {} }) {
    this.limpar();
    this.shot = shot;
    const relatorio = { erros: [], assets: {} };
    for (const a of shot.assets || []) {
      // usa a cópia congelada da versão travada no shot, se existir
      const receita = (a.versao != null && versoes[a.ref]?.[a.versao]) || assets[a.ref];
      if (!receita) { relatorio.erros.push(`asset ${a.ref} não encontrado`); continue; }
      const chave = !(shot.overrides || []).length ? [a.nome, a.ref, a.versao ?? '', JSON.stringify(a.escala ?? null)].join('|') : null;
      const reuso = chave && this._pool?.get(chave);
      if (reuso && reuso.receita === receita) {
        reuso.base = { pos: a.pos || [0, 0, 0], rot: a.rot || [0, 0, 0] };
        reuso.raiz.position.fromArray(reuso.base.pos); reuso.raiz.rotation.set(...reuso.base.rot.map(rad));
        this.cena.add(reuso.raiz);
        if (reuso.esqueleto) this.ajudantes.add(reuso.esqueleto);
        if (reuso.juntas) this.ajudantes.add(reuso.juntas);
        relatorio.assets[a.nome] = reuso.stats;
        this.instancias.set(a.nome, reuso);
        continue;
      }
      const { grupo, partes, erros, stats, materiais } = construir(receita);
      grupo.name = a.nome;
      grupo.userData = { ...grupo.userData, instancia: a.nome, ref: a.ref };
      const inst = { nome: a.nome, ref: a.ref, raiz: grupo, partes, materiais, receita, stats, _chave: chave, base: { pos: a.pos || [0, 0, 0], rot: a.rot || [0, 0, 0] } };
      if (receita.rig?.template && rigs[receita.rig.template]) {
        const v = this.aplicarRig(inst, rigs[receita.rig.template]);
        if (v.semOsso.length) relatorio.erros.push(`${a.nome}: peças sem osso ${v.semOsso.join(', ')}`);
      }
      erros.forEach((e) => relatorio.erros.push(`${a.nome} passo ${e.passo + 1} (${e.nome}): ${e.erro}`));
      relatorio.assets[a.nome] = stats;
      grupo.position.fromArray(inst.base.pos);
      grupo.rotation.set(...inst.base.rot.map(rad));
      if (a.escala != null) Array.isArray(a.escala) ? grupo.scale.fromArray(a.escala) : grupo.scale.setScalar(a.escala);
      this.cena.add(grupo);
      this.instancias.set(a.nome, inst);
    }
    this._pool = null;
    this.prepararChao();
    // chuva no shot: todos os materiais ganham umidade (poças só no cenário) e os personagens recebem respingos
    this._umidade = new Map();
    if (shot.ambiente?.chuva != null) { for (const inst of this.instancias.values()) molharInstancia(inst); this.respingos.prepararCorpos(this.instancias); }
    this.montarLuzes(luzes[shot.luz?.rig], shot.overrides || [], shot.luzes_extras || []);
    this.efeitos.prepararShot(shot);
    this.aplicarOverridesMateriais(shot.overrides || []);
    const cam = shot.camera || {};
    if (cam.lente_mm) this.cameraShot.setFocalLength(cam.lente_mm);
    const amb = shot.ambiente || {};
    aplicarAmbiente(U, amb);
    this.ceu.visible = !!amb.ceu; this.chuva.visible = amb.chuva != null;
    if (!this.ceu.parent) this.cena.add(this.ceu, this.chuva);
    this.posU ||= criarUniformsPos(); aplicarPos(this.posU, shot.pos);
    if (shot.vfx) { this.vfxU ||= criarUniformsVfx(); aplicarVfx(this.vfxU, shot.vfx); } else if (this.vfxU) aplicarVfx(this.vfxU, null);
    this.aplicarVisual();
    this.sujo = true;
    this.lotesProntos = this.prepararLotes(shot);
    return relatorio;
  }

  /** Junta as peças estáticas dos cenários em lotes (workers em paralelo) e troca quando prontos. */
  async prepararLotes(shot) {
    const lista = [...this.instancias.values()];
    try { await Promise.all(lista.map((i) => criarLotes(i))); } catch (e) { console.warn('lotes', e); }
    if (this.shot !== shot) return;
    this.atualizarLotes();
  }

  /** Lotes só no modo Sombreado com o shot inteiro: os outros modos trocam material por peça. */
  atualizarLotes() {
    const modo = this.isolar === 'luzes' ? 'argila' : this.modoVisual;
    const ligado = this.lotesLigados && !this.lotesBloqueados && modo === 'sombreado' && this.isolar !== 'objeto' && this.isolar !== 'escolhidos' && !this.previa;
    for (const inst of this.instancias.values()) aplicarLotes(inst, ligado);
    this.sujo = true;
  }

  definirLotes(ligado) { this.lotesBloqueados = !ligado; this.atualizarLotes(); }

  /** Função de chão para pés e patas: terreno pela fórmula exata, peças marcadas "chao" por raycast. */
  prepararChao() {
    this.cena.updateMatrixWorld(true);
    const terrenos = [], pecas = [];
    this.cena.traverse((m) => { if (m.userData?.chao) (m.userData.terrenoDef ? terrenos : pecas).push(m); });
    // raio contra o chão com BVH: sem ele cada consulta testava todos os triângulos (~10 ms na arena)
    // e os respingos da chuva, com milhares de consultas, travavam a reprodução por segundos
    // (a BVH nasce no primeiro raio: ver Mesh.prototype.raycast no topo do arquivo)
    const ray = new THREE.Raycaster(), v = new THREE.Vector3(), baixo = new THREE.Vector3(0, -1, 0), cache = new Map();
    const solo = (x, z) => {
      const k = `${Math.round(x * 20)},${Math.round(z * 20)}`;
      if (cache.has(k)) return cache.get(k);
      let h = -Infinity;
      for (const t of terrenos) { t.worldToLocal(v.set(x, 0, z)); const y = alturaTerreno(t.userData.terrenoDef, v.x, v.z); h = Math.max(h, t.localToWorld(v.set(v.x, y, v.z)).y); }
      if (pecas.length) { ray.set(v.set(x, 300, z), baixo); const hit = ray.intersectObjects(pecas, false)[0]; if (hit) h = Math.max(h, hit.point.y); }
      if (h === -Infinity) h = 0;
      if (cache.size > 2000000) cache.clear();
      cache.set(k, h); return h;
    };
    this.solo = solo;
    definirContexto({ fps: this.fps || 24, solo });
  }

  /**
   * Prévia isolada de um asset (Modelagem, Rig, Biblioteca): esconde o shot e mostra só a receita,
   * na origem, com as luzes do shot. `ate` mostra o estado até o passo N.
   */
  mostrarPrevia(receita, { ate, rigs = {}, comRig = true } = {}) {
    this.fimPrevia();
    const { grupo, partes, erros, stats, materiais } = construir(receita, { ate });
    grupo.userData.instancia = '__previa';
    const inst = { nome: '__previa', ref: receita.id, raiz: grupo, partes, materiais, receita, erros, stats, base: { pos: [0, 0, 0], rot: [0, 0, 0] } };
    const tpl = receita.rig?.template && rigs[receita.rig.template];
    if (comRig && tpl && ate == null) this.aplicarRig(inst, tpl);
    for (const i of this.instancias.values()) i.raiz.visible = false;
    this.cena.add(grupo);
    this.previa = inst;
    this.instancias.set('__previa', inst);
    this.aplicarVisual();
    for (const i of this.instancias.values()) if (i !== inst) i.raiz.visible = false;
    this.sujo = true;
    return inst;
  }

  fimPrevia() {
    const p = this.previa; if (!p) return;
    this.cena.remove(p.raiz);
    if (p.esqueleto) this.ajudantes.remove(p.esqueleto);
    if (p.juntas) this.ajudantes.remove(p.juntas);
    this.instancias.delete('__previa');
    if (this.selecao?.instancia === '__previa') this.selecionar(null);
    this.previa = null;
    this.aplicarVisual();
  }

  /** Monta o rig (rígido ou suave) e o ajudante de esqueleto de uma instância. */
  aplicarRig(inst, tpl) {
    const r = montarRig(inst.raiz, inst.partes, inst.receita, tpl);
    volumesRepouso(r.suaves);
    // poses do próprio personagem (as que o filme usa) entram nos testes; dispensadas ficam visíveis com o motivo
    const cfg = inst.receita.rig || {};
    if (cfg.poses_extras || cfg.poses_dispensadas) tpl = { ...tpl, poses_teste: { ...tpl.poses_teste, ...(cfg.poses_extras || {}) }, dispensadas: cfg.poses_dispensadas || {} };
    Object.assign(inst, { ossos: r.ossos, esqueletoObj: r.esqueleto, suaves: r.suaves, mundoOssos: r.mundo, listaOssos: r.lista, template: tpl, quadrilY: r.ossos.get('quadril')?.position.y ?? 0 });
    inst.esqueleto = new THREE.SkeletonHelper(inst.raiz);
    inst.esqueleto.material.depthTest = false; inst.esqueleto.material.transparent = true;
    inst.esqueleto.visible = this.modoVisual === 'ossos' || this.modoVisual === 'pesos';
    this.ajudantes.add(inst.esqueleto);
    // juntas clicáveis: uma esfera por osso, para selecionar e editar no viewport
    inst.juntas = new THREE.Group(); inst.juntas.visible = false;
    for (const b of r.ossos.values()) {
      const j = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial({ color: b.userData.extra ? 0x9ac7a0 : 0xf2c94c, depthTest: false, transparent: true }));
      j.renderOrder = 20; j.userData = { junta: b.name, instancia: inst.nome }; inst.juntas.add(j);
    }
    this.ajudantes.add(inst.juntas);
    return r;
  }

  atualizarJuntas() {
    for (const inst of this.instancias.values()) {
      if (!inst.juntas) continue;
      inst.juntas.visible = (this.modoVisual === 'ossos' || this.modoVisual === 'pesos' || this.ossosVisiveis) && inst.raiz.visible;
      if (!inst.juntas.visible) continue;
      for (const j of inst.juntas.children) {
        inst.ossos.get(j.userData.junta).getWorldPosition(j.position);
        const sel = this.selecao?.tipo === 'osso' && this.selecao.instancia === inst.nome && this.selecao.osso === j.userData.junta;
        j.material.color.set(sel ? 0x5aa9ff : j.userData.extra ? 0x9ac7a0 : 0xf2c94c);
        j.scale.setScalar(sel ? 1.6 : 1);
      }
    }
  }

  montarLuzes(rig, overrides, extras = []) {
    this.rigLuz = rig || { luzes: [] };
    const amb = rig?.ambiente || { ceu: '#808080', horizonte: '#404040', chao: '#202020', intensidade: 0.5 };
    // céu de ambiente e névoa são os mesmos objetos o episódio inteiro, só com valores novos:
    // trocar o objeto (ou ligar/desligar a névoa) recompila todos os materiais
    const ceu = ceuGradiente(amb);
    if (this.cena.environment?.userData?.ceuEstavel) { this.cena.environment.image.data.set(ceu.image.data); this.cena.environment.needsUpdate = true; }
    else { ceu.userData.ceuEstavel = true; this.cena.environment = ceu; }
    if (this.cena.background?.isColor) this.cena.background.set(amb.horizonte).multiplyScalar(0.6);
    else this.cena.background = new THREE.Color(amb.horizonte).multiplyScalar(0.6);
    const nev = this.shot?.ambiente?.nevoa;
    this.cena.fog ||= new THREE.FogExp2(0x000000, 0);
    this.cena.fog.color.set(nev?.cor || amb.horizonte);
    this.cena.fog.density = nev && nev.densidade > 0 ? nev.densidade : 0;
    const ov = (nome) => Object.fromEntries(overrides.filter((o) => o.alvo === `luz:${nome}`).map((o) => [o.campo, o.valor]));
    const todas = [...(rig?.luzes || []).map((d) => ({ d, extra: false })), ...extras.map((d) => ({ d, extra: true }))];
    for (const { d: d0, extra } of todas) {
      const d = { ...d0, ...(extra ? {} : ov(d0.nome)) };
      if (d.removida) continue;
      this.criarLuz(d, d0, extra);
    }
  }

  /** Vaga de luz: tipo + se projeta sombra. Luzes de vagas iguais são intercambiáveis sem recompilar. */
  static vagaLuz(d) { return `${['spot', 'area', 'direcional'].includes(d.tipo) ? d.tipo : 'ponto'}${d.sombra ? '+sombra' : ''}`; }

  /** Cria uma luz da vaga, já na cena, apagada. */
  novaLuzDaVaga(vaga) {
    const [tipo, sombra] = [vaga.replace('+sombra', ''), vaga.endsWith('+sombra')];
    let l;
    if (tipo === 'spot') { l = new THREE.SpotLight(0xffffff, 0, 0, rad(30), 0.4, 2); this.cena.add(l.target); }
    else if (tipo === 'area') l = new THREE.RectAreaLight(0xffffff, 0, 1, 1);
    else if (tipo === 'direcional') { l = new THREE.DirectionalLight(0xffffff, 0); this.cena.add(l.target); }
    else l = new THREE.PointLight(0xffffff, 0, 0, 2);
    if (sombra && l.shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; l.shadow.autoUpdate = false; }
    l.userData.vaga = vaga;
    this.cena.add(l);
    return l;
  }

  /** Apaga a luz e guarda na reserva (sombra para de ser desenhada). */
  devolverLuz(reg) {
    const l = reg.luz;
    l.intensity = 0; l.name = '';
    if (l.shadow) l.shadow.autoUpdate = false;
    this.reservaLuzes ||= new Map();
    const v = l.userData.vaga || Cena.vagaLuz(reg.def);
    if (!this.reservaLuzes.has(v)) this.reservaLuzes.set(v, []);
    this.reservaLuzes.get(v).push(l);
  }

  /**
   * Reserva de luzes do episódio: o máximo de cada vaga entre todos os shots, criado de uma vez.
   * Assim o primeiro shot já compila com o conjunto final e nenhuma troca de shot recompila.
   */
  reservarLuzes(shots, rigs) {
    const max = new Map();
    for (const s of shots) {
      const c = new Map();
      for (const d of [...(rigs[s.luz?.rig]?.luzes || []), ...(s.luzes_extras || [])]) { const v = Cena.vagaLuz(d); c.set(v, (c.get(v) || 0) + 1); }
      for (const [v, n] of c) max.set(v, Math.max(max.get(v) || 0, n));
    }
    this.reservaLuzes ||= new Map();
    const emUso = new Map();
    for (const r of this.luzes.values()) { const v = r.luz.userData.vaga; emUso.set(v, (emUso.get(v) || 0) + 1); }
    for (const [v, n] of max) {
      const lista = this.reservaLuzes.get(v) || [];
      for (let i = lista.length + (emUso.get(v) || 0); i < n; i++) lista.push(this.novaLuzDaVaga(v));
      this.reservaLuzes.set(v, lista);
    }
  }

  criarLuz(d, base = d, extra = false) {
    const vaga = Cena.vagaLuz(d);
    const l = this.reservaLuzes?.get(vaga)?.pop() || this.novaLuzDaVaga(vaga);
    l.color.set(d.cor);
    if (l.isSpotLight) { l.distance = d.alcance || 0; l.angle = rad(d.angulo || 30); l.penumbra = d.suavidade ?? 0.4; l.radius = d.raio ?? 0.1; }
    else if (l.isRectAreaLight) { l.width = d.largura || 1; l.height = d.altura || 1; }
    else if (l.isPointLight) l.distance = d.alcance || 0;
    l.name = d.nome;
    l.position.fromArray(d.pos);
    if (l.shadow && l.castShadow) l.shadow.autoUpdate = true;
    // desligada = intensidade 0 (esconder a luz muda o conjunto e recompila tudo)
    l.visible = true;
    l.intensity = d.ligada === false ? 0 : d.intensidade;
    // gizmo: losango + seta que mostra para onde a luz aponta (girar o gizmo gira a luz).
    // Fica com a luz da reserva: material novo a cada troca de shot seria compilado de novo.
    let gizmo = l.userData.gizmo;
    const formaGizmo = `${d.tipo}|${d.largura || 1}|${d.altura || 1}`;
    if (gizmo && gizmo.userData.forma === formaGizmo) {
      gizmo.rotation.set(0, 0, 0);
      gizmo.traverse((o) => o.material?.color?.set(d.cor));
    } else gizmo = null;
    if (!gizmo) {
    gizmo = new THREE.Group();
    gizmo.userData.forma = formaGizmo;
    l.userData.gizmo = gizmo;
    gizmo.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(d.cor), wireframe: true })));
    if (d.tipo !== 'ponto') {
      const seta = new THREE.Group();
      const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(d.cor) }));
      haste.rotation.x = Math.PI / 2; haste.position.z = 0.25;
      const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(d.cor) }));
      ponta.rotation.x = Math.PI / 2; ponta.position.z = 0.55;
      seta.add(haste, ponta); gizmo.add(seta);
      if (d.tipo === 'area') {
        const quadro = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(d.largura || 1, d.altura || 1)), new THREE.LineBasicMaterial({ color: new THREE.Color(d.cor) }));
        gizmo.add(quadro);
      }
    }
    }
    gizmo.traverse((o) => { o.userData.luz = d.nome; });
    gizmo.position.copy(l.position);
    gizmo.name = `gizmo:${d.nome}`;
    this.ajudantes.add(gizmo);
    if (l.parent !== this.cena) this.cena.add(l); // re-adicionar dispara removed/added e o three refaz as luzes
    const reg = { luz: l, gizmo, def: d, base, extra };
    if (l.isSpotLight && d.volume) {
      // cones reaproveitados por forma (alcance e ângulo entram no shader); cor e força são uniforms
      const chave = `${d.alcance_volume || Math.min(d.alcance || 18, 22)}|${d.angulo || 30}`;
      reg.cone = this.reservaCones?.get(chave)?.pop() || Object.assign(criarCone(l, d), { chave });
      reg.cone.forca.value = d.volume ?? 0.35; reg.cone.cor.value.set(d.cor || '#ffffff');
      reg.cone.cone.name = `cone:${d.nome}`;
      this.cena.add(reg.cone.cone);
    }
    this.luzes.set(d.nome, reg);
    this.mirarLuz(reg, d.alvo);
    return reg;
  }

  /** Aponta a luz (e o gizmo) para um ponto. */
  mirarLuz(reg, alvo) {
    const { luz: l, gizmo } = reg;
    if (!alvo || reg.def.tipo === 'ponto') return;
    const t = new THREE.Vector3(...alvo);
    if (l.target) { l.target.position.copy(t); l.target.updateMatrixWorld(); }
    else l.lookAt(t);
    gizmo.lookAt(t);
  }

  /** Converte a orientação do gizmo (eixo +Z) num ponto alvo, mantendo a distância anterior. */
  alvoDoGizmo(reg) {
    const dist = reg.def.alvo ? new THREE.Vector3(...reg.def.alvo).distanceTo(reg.gizmo.position) : 3;
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(reg.gizmo.quaternion);
    return reg.gizmo.position.clone().addScaledVector(dir, Math.max(dist, 0.5)).toArray().map((v) => +v.toFixed(3));
  }

  aplicarOverridesMateriais(overrides) {
    for (const o of overrides) {
      if (!o.alvo.startsWith('material:')) continue;
      const [inst, mat] = o.alvo.slice(9).split('/');
      const m = this.instancias.get(inst)?.materiais?.[mat];
      if (m) definirCampoMaterial(m, o.campo, o.valor);
    }
  }

  atualizarLuz(nome, campo, valor) {
    const l = this.luzes.get(nome); if (!l) return;
    l.def[campo] = valor;
    const L = l.luz;
    if (campo === 'pos') { L.position.fromArray(valor); l.gizmo.position.fromArray(valor); this.mirarLuz(l, l.def.alvo); }
    else if (campo === 'alvo') this.mirarLuz(l, valor);
    else if (campo === 'intensidade') L.intensity = l.def.ligada === false ? 0 : valor;
    else if (campo === 'cor') { L.color.set(valor); l.gizmo.traverse((o) => o.material?.color?.set(valor)); }
    else if (campo === 'angulo' && L.isSpotLight) L.angle = rad(valor);
    else if (campo === 'suavidade' && L.isSpotLight) L.penumbra = valor;
    else if (campo === 'raio' && L.isSpotLight) L.radius = valor;
    else if (campo === 'largura' && L.isRectAreaLight) L.width = valor;
    else if (campo === 'altura' && L.isRectAreaLight) L.height = valor;
    else if (campo === 'sombra' && L.shadow) {
      L.castShadow = valor; L.userData.vaga = Cena.vagaLuz(l.def);
      if (valor) { L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.02; L.shadow.autoUpdate = true; }
    }
    else if (campo === 'ligada') L.intensity = valor === false ? 0 : l.def.intensidade;
    this.sujo = true;
    this.aoMudarLuz?.();
  }

  /** Avalia a animação no quadro e posiciona a câmera do shot. */
  irQuadro(q) {
    if (!this.shot) return;
    this.quadroAtual = q;
    avaliarShot(this.shot, q, this.instancias, this.cameraShotDados);
    U.tempo.value = q / (this.fps || 24); U.quadro.value = q;
    U.chuva.value = valorNoQuadro(this.shot.ambiente?.chuva, q, 0);
    const amb = this.shot.ambiente || {};
    if (amb.chuva != null) {
      const qi = Math.round(q);
      if (!this._umidade.has(qi)) this._umidade.set(qi, umidadeNoQuadro((x) => valorNoQuadro(amb.chuva, x, 0), qi, this.fps || 24, amb.molhado_inicial ?? 0));
      U.molhado.value = this._umidade.get(qi);
    } else U.molhado.value = 0;
    const t = q / (this.fps || 24);
    for (const reg of this.luzes.values()) { animarLuz(reg, t); atualizarCone(reg); }
    this.efeitos.atualizar(this.shot, q, this.instancias, this.cameraAtiva);
    this.cameraShot.position.fromArray(this.cameraShotDados.pos);
    this.cameraShot.lookAt(new THREE.Vector3(...this.cameraShotDados.alvo));
    this.cameraShot.updateMatrixWorld();
    this.cameraGizmo.position.copy(this.cameraShot.position); this.cameraGizmo.quaternion.copy(this.cameraShot.quaternion);
    this.cameraGizmo.fov = this.cameraShot.fov; this.cameraGizmo.updateProjectionMatrix(); this.cameraGizmo.updateMatrixWorld();
    this.gizmoCam.update();
    this.posicionarAlcas();
    this.atualizarCaixaSel();
    this.atualizarJuntas();
    this.sujo = true;
  }

  /** Põe as alças da cadeia de IK selecionada onde a animação as deixa neste quadro (menos durante o arrasto). */
  posicionarAlcas() {
    const s = this.selecao, vis = s?.tipo === 'ik';
    this.alcaIK.visible = this.alcaPolo.visible = this.linhaPolo.visible = vis;
    if (!vis) return;
    const inst = this.instancias.get(s.instancia), ch = cadeiaIK(inst, s.cadeia);
    if (!ch) { this.alcaIK.visible = this.alcaPolo.visible = this.linhaPolo.visible = false; return; }
    const arrastando = this.transform.dragging ? this.transform.object : null;
    const c = controlesIK(this.shot).find((x) => x.inst === s.instancia && x.cadeia === s.cadeia);
    const q = this.quadroAtual ?? 0;
    inst.raiz.updateMatrixWorld(true);
    if (arrastando !== this.alcaIK) {
      const v = c?.alvo ? avaliarTrilha(c.alvo.keys, q) : null;
      v ? this.alcaIK.position.fromArray(v) : ch.C.getWorldPosition(this.alcaIK.position);
    }
    if (arrastando !== this.alcaPolo) {
      const v = c?.polo ? avaliarTrilha(c.polo.keys, q) : null;
      v ? this.alcaPolo.position.fromArray(v) : this.alcaPolo.position.copy(poloMundo(ch, inst.receita?.altura || 1));
    }
    const joelho = ch.B.getWorldPosition(new THREE.Vector3());
    this.linhaPolo.geometry.setFromPoints([joelho, this.alcaPolo.position.clone()]); this.linhaPolo.computeLineDistances();
  }

  /** Durante o arrasto de uma alça: a cadeia segue a alça ao vivo (a key só é gravada ao soltar). */
  previaIK() {
    const s = this.selecao; if (s?.tipo !== 'ik') return;
    this.irQuadro(this.quadroAtual ?? 0);
    const inst = this.instancias.get(s.instancia), ch = cadeiaIK(inst, s.cadeia); if (!ch) return;
    inst.raiz.updateMatrixWorld(true);
    const qp = ch.C.getWorldQuaternion(new THREE.Quaternion());
    ikPolo(ch.A, ch.B, ch.C, this.alcaIK.position.clone(), this.alcaPolo.position.clone(), 1);
    orientarMundo(ch.C, qp, 1);
    const joelho = ch.B.getWorldPosition(new THREE.Vector3());
    this.linhaPolo.geometry.setFromPoints([joelho, this.alcaPolo.position.clone()]); this.linhaPolo.computeLineDistances();
    this.sujo = true;
  }

  // ---------- visual ----------
  definirModoVisual(m) { this.modoVisual = m; this.aplicarVisual(); }
  definirIsolamento(i) { this.isolar = i; this.aplicarVisual(); }
  alternarOssos(v = !this.ossosVisiveis) { this.ossosVisiveis = v; this.aplicarVisual(); this.aoMudarVisual?.(); return v; }
  /** Nomes das instâncias selecionadas (a principal e as somadas com Ctrl/Shift). */
  selecionados() { const n = new Set(this.multi); if (this.selecao?.instancia) n.add(this.selecao.instancia); return n; }
  /** I: isola a seleção atual (qualquer objeto ou grupo). Com a seleção já isolada, volta a Tudo. */
  alternarIsolado() {
    const sel = this.selecionados();
    const igual = this.isolar === 'escolhidos' && sel.size === this.isolados.size && [...sel].every((n) => this.isolados.has(n));
    if (!sel.size || igual) { this.isolados = new Set(); this.isolar = 'tudo'; }
    else { this.isolados = sel; this.isolar = 'escolhidos'; this.ossosVisiveis = true; }
    this.aplicarVisual(); this.aoMudarVisual?.();
    // centraliza o grupo sem mexer em nada: cada objeto fica na posição real do mapa
    if (this.isolar === 'escolhidos') this.enquadrar([...this.isolados].map((n) => this.instancias.get(n)?.raiz).filter(Boolean));
    return this.isolar === 'escolhidos';
  }

  aplicarVisual() {
    const modo = this.isolar === 'luzes' ? 'argila' : this.modoVisual;
    if (!this.argila) {
      this.argila = new THREE.MeshStandardMaterial({ color: 0xb5b5b0, roughness: 0.85 });
      this.arame = new THREE.MeshBasicMaterial({ color: 0x9ac7ff, wireframe: true });
      this.normais = new THREE.MeshNormalMaterial();
      this.xadrez = new THREE.MeshStandardMaterial({ map: texturaXadrez(), roughness: 0.8 });
    }
    const sel = this.selecao;
    for (const inst of this.instancias.values()) {
      const tipo = inst.receita.tipo;
      let vis = true;
      if (this.isolar === 'personagem' || this.isolar === 'turntable') vis = tipo === 'personagem';
      else if (this.isolar === 'cenario') vis = tipo !== 'personagem';
      else if (this.isolar === 'objeto') vis = !!sel && sel.instancia === inst.nome;
      else if (this.isolar === 'escolhidos') vis = this.isolados.has(inst.nome);
      if (this.previa) vis = inst === this.previa;
      inst.raiz.visible = vis;
      inst.raiz.traverse((o) => {
        if (!o.isMesh) return;
        if (!o.userData.matOriginal) o.userData.matOriginal = o.material;
        o.material = modo === 'pesos' ? this.materialPeso(inst, o) : modo === 'argila' ? this.argila : modo === 'arame' ? this.arame : modo === 'normais' ? this.normais : modo === 'xadrez' ? this.xadrez : o.userData.matOriginal;
        if (this.isolar === 'objeto' && sel?.parte && vis) o.visible = o.name === sel.parte || o.userData.osso == null;
        else o.visible = true;
      });
      if (inst.esqueleto) inst.esqueleto.visible = (this.modoVisual === 'ossos' || this.modoVisual === 'pesos' || this.ossosVisiveis) && vis;
    }
    // isolar a seleção: fundo escuro liso (sem céu, névoa e chuva) para ler silhueta e esqueleto
    if (this.isolar === 'escolhidos') {
      if (!this._fundoSalvo) this._fundoSalvo = { bg: this.cena.background, nevoa: this.cena.fog?.density ?? 0, ceu: this.ceu.visible, chuva: this.chuva.visible };
      this.cena.background = new THREE.Color(0x0c0e12); if (this.cena.fog) this.cena.fog.density = 0; this.ceu.visible = false; this.chuva.visible = false;
    } else if (this._fundoSalvo) {
      const f = this._fundoSalvo; this._fundoSalvo = null;
      this.cena.background = f.bg; if (this.cena.fog) this.cena.fog.density = f.nevoa; this.ceu.visible = f.ceu; this.chuva.visible = f.chuva;
    }
    this.atualizarLotes();
    this.atualizarJuntas();
    this.controles.autoRotate = this.isolar === 'turntable';
    this.controles.autoRotateSpeed = 4;
    this.grade.visible = this.isolar !== 'luzes';
    this.sujo = true;
    this.aoMudarVisual?.();
  }

  /** Material do modo Pesos: rampa azul → verde → vermelho do osso selecionado. */
  materialPeso(inst, o) {
    if (!this.pesoMats) this.pesoMats = { vert: new THREE.MeshBasicMaterial({ vertexColors: true }), cheio: new THREE.MeshBasicMaterial({ color: 0xe5484d }), nada: new THREE.MeshBasicMaterial({ color: 0x1b2a5c }) };
    const osso = this.selecao?.tipo === 'osso' && this.selecao.instancia === inst.nome ? this.selecao.osso : null;
    if (!o.isSkinnedMesh) return o.userData.osso && o.userData.osso === osso ? this.pesoMats.cheio : this.pesoMats.nada;
    const idx = osso ? inst.esqueletoObj.bones.findIndex((b) => b.name === osso) : -1;
    const w = idx >= 0 ? pesoDoOsso(o, idx) : new Float32Array(o.geometry.attributes.position.count);
    const cor = new Float32Array(w.length * 3);
    const azul = new THREE.Color(0x1b2a5c), verde = new THREE.Color(0x3ccf6e), verm = new THREE.Color(0xe5484d), t = new THREE.Color();
    for (let i = 0; i < w.length; i++) {
      const v = w[i];
      if (v < 0.5) t.copy(azul).lerp(verde, v * 2); else t.copy(verde).lerp(verm, (v - 0.5) * 2);
      cor[i * 3] = t.r; cor[i * 3 + 1] = t.g; cor[i * 3 + 2] = t.b;
    }
    o.geometry.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    return this.pesoMats.vert;
  }

  // ---------- seleção ----------
  clicar(e) {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raio.setFromCamera(p, this.cameraAtiva);
    const juntas = [...this.instancias.values()].filter((i) => i.juntas?.visible).flatMap((i) => i.juntas.children);
    const hj = juntas.length && this.raio.intersectObjects(juntas, false)[0];
    if (hj) return this.selecionar({ tipo: 'osso', instancia: hj.object.userData.instancia, osso: hj.object.userData.junta });
    const gizmos = [...this.luzes.values()].map((l) => l.gizmo);
    const hg = this.raio.intersectObjects(gizmos, true)[0];
    if (hg) return this.selecionar({ tipo: 'luz', nome: hg.object.userData.luz }, { ponto: hg.point });
    if (this.aoClicarPincel?.(this.raio)) return;
    const visiveis = [];
    this.cena.traverseVisible((o) => { if (o.isMesh) visiveis.push(o); });
    const h = this.raio.intersectObjects(visiveis, false)[0];
    if (!h) return this.selecionar(null);
    if (h.object.userData.lote) h.object = pecaDoLote(h.object, h.faceIndex);
    let o = h.object, inst = null;
    while (o) { if (o.userData.instancia) { inst = o.userData.instancia; break; } o = o.parent; }
    const uv = h.uv ? [+h.uv.x.toFixed(3), +h.uv.y.toFixed(3)] : null;
    this.selecionar({ tipo: 'parte', instancia: inst, parte: h.object.name, material: h.object.userData.material }, { ponto: h.point.toArray().map((v) => +v.toFixed(3)), uv, tela: [e.clientX - r.left, e.clientY - r.top] }, e.ctrlKey || e.shiftKey || e.metaKey);
  }

  selecionar(sel, extra = {}, somar = false) {
    // Ctrl/Shift: soma ou tira da seleção múltipla; clique simples recomeça a seleção
    if (somar && sel?.instancia && this.selecao?.instancia) {
      if (this.multi.has(sel.instancia) || this.selecao.instancia === sel.instancia) { this.multi.delete(sel.instancia); if (this.selecao.instancia === sel.instancia) { const resto = [...this.multi]; sel = resto.length ? { tipo: 'parte', instancia: resto.at(-1) } : null; if (sel) this.multi.delete(sel.instancia); } }
      else this.multi.add(this.selecao.instancia);
    } else this.multi.clear();
    this.selecao = sel;
    this.transform.detach();
    if (sel?.tipo === 'luz') this.transform.attach(this.luzes.get(sel.nome).gizmo);
    else if (sel?.tipo === 'ik') { this.posicionarAlcas(); this.transform.attach(sel.polo ? this.alcaPolo : this.alcaIK); this.transform.setMode('translate'); }
    else if (sel?.tipo === 'osso') { const b = this.instancias.get(sel.instancia)?.ossos?.get(sel.osso); if (b) { this.transform.attach(b); if (!this.editandoOssos) this.transform.setMode('rotate'); } }
    else if (sel?.instancia) this.transform.attach(this.instancias.get(sel.instancia).raiz);
    this.atualizarCaixaSel();
    if (this.isolar === 'objeto' || this.modoVisual === 'pesos') this.aplicarVisual();
    this.atualizarJuntas();
    this.sujo = true;
    this.aoSelecionar(sel, extra);
  }

  objetoSelecionado() {
    const s = this.selecao; if (!s) return null;
    if (s.tipo === 'luz') return this.luzes.get(s.nome)?.gizmo;
    if (s.tipo === 'ik') return s.polo ? this.alcaPolo : this.alcaIK;
    const inst = this.instancias.get(s.instancia); if (!inst) return null;
    if (s.tipo === 'osso') return inst.ossos?.get(s.osso);
    return (s.parte && inst.raiz.getObjectByName(s.parte)) || inst.raiz;
  }

  atualizarCaixaSel() {
    const o = this.objetoSelecionado();
    if (!o) { this.caixaSel.visible = false; return; }
    this.caixaSel.box.setFromObject(o);
    if (this.caixaSel.box.isEmpty()) this.caixaSel.box.setFromCenterAndSize(o.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(0.1, 0.1, 0.1));
    this.caixaSel.visible = true;
  }

  enquadrar(o = this.objetoSelecionado()) {
    const b = new THREE.Box3();
    // céu, chuva e fundos (serra, terreno gigante) não entram: enquadra a área de ação
    const ignorar = (x) => { for (let p = x; p; p = p.parent) if (p.userData?.atmosfera || p.userData?.fundo) return true; return false; };
    if (Array.isArray(o)) o.forEach((x) => b.expandByObject(x)); else if (o) b.setFromObject(o); else this.cena.traverseVisible((x) => { if (x.isMesh && !ignorar(x)) b.expandByObject(x); });
    if (!o && b.getSize(new THREE.Vector3()).length() > 300) { const c0 = b.getCenter(new THREE.Vector3()); b.setFromCenterAndSize(c0, new THREE.Vector3(60, 10, 60)); }
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() * 0.6;
    const dir = this.camera.position.clone().sub(this.controles.target).normalize();
    if (!Number.isFinite(dir.y) || dir.y < 0.35) { dir.y = 0.35; dir.normalize(); } // nunca por baixo do chão
    this.controles.target.copy(c);
    this.camera.position.copy(c).addScaledVector(dir, Math.max(r / Math.tan(rad(this.camera.fov / 2)), 0.6));
    this.controles.update(); this.sujo = true;
  }

  /** Projeta um ponto do mundo para pixels do viewport (para pinos de ticket). */
  projetar(p) {
    const v = new THREE.Vector3(...p).project(this.cameraAtiva);
    const el = this.canvas;
    return v.z > 1 ? null : [(v.x + 1) / 2 * el.clientWidth, (1 - v.y) / 2 * el.clientHeight];
  }

  /** Compila de uma vez os pipelines de tudo que pode aparecer no shot: sem isso cada material
   *  compila na primeira vez que entra em quadro e o render trava minutos no meio do shot. */
  /**
   * Compila todos os materiais da cena sem travar a página (pipelines assíncronos do WebGPU),
   * com tudo visível e sem corte de câmera, para nenhum material compilar no meio da reprodução.
   */
  async compilarAsync(aoProgresso) {
    await this.lotesProntos;
    const mexidos = [];
    this.cena.traverse((o) => {
      if (o.isLight || o === this.ajudantes || o.parent === this.ajudantes) return;
      mexidos.push([o, o.frustumCulled, o.visible]);
      o.frustumCulled = false; o.visible = true;
    });
    // medição (window.__compilar): quantos programas e pipelines, e a maior trava da página
    const b = this.renderer.backend, dev = b.device, med = { programas: 0, pipelines: 0, pipeMaisLento: 0, travaMax: 0 };
    const fB = b.createNodeBuilder, fA = dev.createRenderPipelineAsync, fS = dev.createRenderPipeline;
    b.createNodeBuilder = function (...a) { med.programas++; return fB.apply(this, a); };
    dev.createRenderPipelineAsync = async function (...a) { med.pipelines++; const t = performance.now(); const x = await fA.apply(this, a); med.pipeMaisLento = Math.max(med.pipeMaisLento, performance.now() - t); return x; };
    dev.createRenderPipeline = function (...a) { med.pipelines++; return fS.apply(this, a); };
    let ultimo = performance.now(), rodando = true;
    const tique = () => { const n = performance.now(); med.travaMax = Math.max(med.travaMax, n - ultimo); ultimo = n; if (rodando) requestAnimationFrame(tique); };
    requestAnimationFrame(tique);
    const t0 = performance.now();
    try {
      if (this.renderer.compileAsync) await this.renderer.compileAsync(this.cena, this.cameraAtiva, null, aoProgresso ? (e) => aoProgresso(e.total ? e.loaded / e.total : 0) : null);
    } catch (e) { console.warn('compilarAsync', e); }
    finally {
      rodando = false; b.createNodeBuilder = fB; dev.createRenderPipelineAsync = fA; dev.createRenderPipeline = fS;
      med.ms = Math.round(performance.now() - t0); med.travaMax = Math.round(med.travaMax); med.pipeMaisLento = Math.round(med.pipeMaisLento);
      window.__compilar = med;
      for (const [o, fc, v] of mexidos) { o.frustumCulled = fc; o.visible = v; }
    }
    this.sujo = true;
  }

  async aquecer() {
    await this.lotesProntos;
    const mexidos = [];
    this.cena.traverse((o) => {
      // luzes ficam como estão: mudar o conjunto de luzes recompila tudo de novo
      if (o.isLight || o === this.ajudantes || o.parent === this.ajudantes) return;
      mexidos.push([o, o.frustumCulled, o.visible]);
      o.frustumCulled = false; o.visible = true;
    });
    try {
      this.desenharRaster(false);
      const gpu = this.renderer.backend?.device?.queue.onSubmittedWorkDone?.();
      await Promise.race([gpu, new Promise((r) => setTimeout(r, 120000))]);
    } finally { for (const [o, fc, v] of mexidos) { o.frustumCulled = fc; o.visible = v; } }
    this.sujo = true;
  }

  /**
   * Blocos de vegetação miúda longe da câmera não entram no desenho (grama a 80 m some no pixel).
   * Só no raster: o path tracer monta a cena inteira. Mudar visible de malha não recompila nada.
   */
  cortarPorDistancia(cam) {
    if (this.blocosLonge === undefined || this.blocosLonge.cena !== this.cena.children.length) {
      const lista = [];
      this.cena.traverse((o) => { if (o.userData?.distMax) { o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); lista.push(o); } });
      this.blocosLonge = lista; lista.cena = this.cena.children.length;
    }
    const p = cam.position, c = new THREE.Vector3();
    for (const o of this.blocosLonge) {
      if (!o.boundingSphere) continue;
      c.copy(o.boundingSphere.center).applyMatrix4(o.matrixWorld);
      o.visible = c.distanceTo(p) - o.boundingSphere.radius < o.userData.distMax;
    }
  }

  desenharRaster(ajudantes = true) {
    const r = this.renderer;
    r.autoClear = true;
    U.camPos.value.copy(this.cameraAtiva.position);
    U.invProj.value.copy(this.cameraAtiva.projectionMatrixInverse); U.camMundo.value.copy(this.cameraAtiva.matrixWorld);
    U.nuvensNoCeu.value = this.posLigado ? 0 : 1;
    this.ceu.position.copy(this.cameraAtiva.position);
    this.cortarPorDistancia(this.cameraAtiva);
    if (this.chuva.visible && U.chuva.value > 0.01) {
      this.cameraAtiva.updateMatrixWorld();
      this.respingos.atualizar(U.tempo.value, this.cameraAtiva, this.solo, U.chuva.value);
      escolherLuzesChuva(this.luzes, this.cameraAtiva);
    } else this.respingos.grupo.visible = false;
    if (this.posLigado) {
      // o loop é nosso (não setAnimationLoop): avança o quadro dos nós para o pass renderizar de novo
      r._nodes?.nodeFrame?.update();
      if (this.vfxLigado && this.vfxU) { const tam = r.getDrawingBufferSize(new THREE.Vector2()); atualizarVfx(this.vfxU, { cam: this.cameraAtiva, tempo: U.tempo.value, largura: tam.x, altura: tam.y }); }
      // ajudantes vão num passe do próprio pipeline (sem grade: ela não tem a profundidade da cena ali)
      const pipe = this.pipelinePos(this.cameraAtiva);
      const gradeAntes = this.grade.visible, visAntes = this.ajudantes.visible;
      this.grade.visible = false; this.ajudantes.visible = ajudantes;
      this.gizmoCam.visible = !this.usarCameraShot && !this.pilotando;
      this.posU.mostrarAjudantes.value = ajudantes ? 1 : 0;
      pipe.render();
      this.grade.visible = gradeAntes; this.ajudantes.visible = visAntes;
    }
    else r.render(this.cena, this.cameraAtiva);
    if (ajudantes && !this.posLigado) {
      r.autoClear = false;
      this.gizmoCam.visible = !this.usarCameraShot && !this.pilotando;
      const gradeAntes = this.grade.visible;
      if (this.usarCameraShot || this.pilotando) this.grade.visible = false; // pela câmera, vê só o quadro final
      r.render(this.ajudantes, this.cameraAtiva);
      this.grade.visible = gradeAntes;
      r.autoClear = true;
    }
  }

  estatisticas() {
    let tris = 0, malhas = 0;
    this.cena.traverseVisible((o) => { if (o.isMesh) { malhas++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
    return { triangulos: Math.round(tris), malhas, luzes: this.luzes.size, webgpu: this.webgpu };
  }
}

export function definirCampoMaterial(m, campo, v) {
  if (campo === 'cor') m.color.set(v);
  else if (campo === 'rugosidade') m.roughness = v;
  else if (campo === 'metalico') m.metalness = v;
  else if (campo === 'verniz') m.clearcoat = v;
  else if (campo === 'emissivo') m.emissive.set(v);
  else if (campo === 'intensidade_emissiva') m.emissiveIntensity = v;
  m.needsUpdate = true;
}
