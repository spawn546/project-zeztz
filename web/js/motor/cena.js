// Viewport: renderer WebGPU (cai para WebGL2 sozinho), câmeras, luzes do rig, isolamento,
// modos de visualização, seleção por clique e gizmo de transformação.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import { construir } from './receitas.js';
import { criarEsqueleto, vincularRigido } from './rig.js';
import { avaliarShot } from './animacao.js';

const rad = THREE.MathUtils.degToRad;
const AZUL = 0x5aa9ff;

export const MODOS_VISUAIS = [
  { id: 'sombreado', nome: 'Sombreado', dica: 'Materiais e luzes do shot' },
  { id: 'argila', nome: 'Argila', dica: 'Tudo cinza fosco: julga forma e luz sem a cor atrapalhar' },
  { id: 'arame', nome: 'Arame', dica: 'Só as arestas: densidade da malha e topologia' },
  { id: 'normais', nome: 'Normais', dica: 'Cores pela direção da superfície: acha faces invertidas e quinas duras' },
  { id: 'xadrez', nome: 'UV', dica: 'Xadrez sobre o UV: estica ou comprime onde a textura vai distorcer' },
  { id: 'ossos', nome: 'Ossos', dica: 'Mostra o esqueleto por cima do modelo' },
];
export const ISOLAMENTOS = [
  { id: 'tudo', nome: 'Tudo', dica: 'Cena completa' },
  { id: 'personagem', nome: 'Só personagem', dica: 'Esconde cenário e props: só personagens e luzes' },
  { id: 'cenario', nome: 'Só cenário', dica: 'Esconde personagens: testa a luz do set vazio' },
  { id: 'objeto', nome: 'Só objeto', dica: 'Só o objeto selecionado' },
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
    this.selecao = null;
    this.usarCameraShot = false;
    this.cameraShotDados = { pos: [3, 1.6, 3], alvo: [0, 1, 0] };
    this.aoSelecionar = () => {};
    this.aoTransformar = () => {};
    this.sujo = true;
    this.xadrez = null;
  }

  async iniciar() {
    const r = new THREE.WebGPURenderer({ canvas: this.canvas, antialias: true, alpha: false, trackTimestamp: true });
    await r.init();
    r.toneMapping = THREE.AgXToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer = r;
    this.webgpu = !!r.backend?.isWebGPUBackend;
    try { THREE.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init()); } catch (e) { console.warn('LTC', e); }

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
    this.camera.position.set(4.5, 2.6, 5.5);
    this.cameraShot = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 500);
    this.cameraShot.name = 'câmera do shot';
    this.controles = new OrbitControls(this.camera, this.canvas);
    this.controles.target.set(0, 0.9, 0);
    this.controles.enableDamping = true;
    this.controles.addEventListener('change', () => { this.sujo = true; this.aoMoverCamera?.(); });

    this.grade = new THREE.GridHelper(20, 40, 0x3a3d44, 0x24262b);
    this.grade.material.transparent = true; this.grade.material.opacity = 0.6;
    this.ajudantes.add(this.grade);
    this.caixaSel = new THREE.Box3Helper(new THREE.Box3(), AZUL); this.caixaSel.visible = false;
    this.ajudantes.add(this.caixaSel);
    // ajudante da câmera do shot com alcance curto (a câmera real enxerga até 500 m)
    this.cameraGizmo = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 0.6);
    this.gizmoCam = new THREE.CameraHelper(this.cameraGizmo); this.ajudantes.add(this.gizmoCam);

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
      const l = o?.userData.luz && this.luzes.get(o.userData.luz);
      if (l && this.transform.dragging) { l.luz.position.copy(o.position); this.aoMudarLuz?.(); }
      this.sujo = true; this.atualizarCaixaSel();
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

  get cameraAtiva() { return this.usarCameraShot ? this.cameraShot : this.camera; }

  limpar() {
    const previa = this.previa;
    this.previa = null;
    if (previa?.esqueleto) this.ajudantes.remove(previa.esqueleto);
    for (const inst of this.instancias.values()) { this.cena.remove(inst.raiz); if (inst.esqueleto) this.ajudantes.remove(inst.esqueleto); }
    for (const l of this.luzes.values()) { this.cena.remove(l.luz); if (l.luz.target) this.cena.remove(l.luz.target); this.ajudantes.remove(l.gizmo); }
    this.instancias.clear(); this.luzes.clear();
    this.transform.detach();
  }

  /** Monta o shot: instancia assets pelas receitas, aplica rigs e o rig de luz, com overrides. */
  carregarShot(shot, { assets, rigs, luzes }) {
    this.limpar();
    this.shot = shot;
    const relatorio = { erros: [], assets: {} };
    for (const a of shot.assets || []) {
      const receita = assets[a.ref];
      if (!receita) { relatorio.erros.push(`asset ${a.ref} não encontrado`); continue; }
      const { grupo, partes, erros, stats, materiais } = construir(receita);
      grupo.name = a.nome;
      grupo.userData = { ...grupo.userData, instancia: a.nome, ref: a.ref };
      const inst = { nome: a.nome, ref: a.ref, raiz: grupo, partes, materiais, receita, base: { pos: a.pos || [0, 0, 0], rot: a.rot || [0, 0, 0] } };
      if (receita.rig?.template && rigs[receita.rig.template]) {
        const tpl = rigs[receita.rig.template];
        const { raiz, ossos } = criarEsqueleto(tpl, receita.altura || 1, partes);
        const v = vincularRigido(grupo, raiz, partes);
        inst.ossos = ossos; inst.template = tpl; inst.quadrilY = ossos.get('quadril')?.position.y ?? 0;
        if (v.semOsso.length) relatorio.erros.push(`${a.nome}: peças sem osso ${v.semOsso.join(', ')}`);
        inst.esqueleto = new THREE.SkeletonHelper(grupo); inst.esqueleto.visible = false;
        inst.esqueleto.material.color = new THREE.Color(0xf2c94c); inst.esqueleto.material.depthTest = false;
        this.ajudantes.add(inst.esqueleto);
      }
      erros.forEach((e) => relatorio.erros.push(`${a.nome} passo ${e.passo + 1} (${e.nome}): ${e.erro}`));
      relatorio.assets[a.nome] = stats;
      grupo.position.fromArray(inst.base.pos);
      grupo.rotation.set(...inst.base.rot.map(rad));
      this.cena.add(grupo);
      this.instancias.set(a.nome, inst);
    }
    this.montarLuzes(luzes[shot.luz?.rig], shot.overrides || []);
    this.aplicarOverridesMateriais(shot.overrides || []);
    const cam = shot.camera || {};
    if (cam.lente_mm) this.cameraShot.setFocalLength(cam.lente_mm);
    this.aplicarVisual();
    this.sujo = true;
    return relatorio;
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
    if (comRig && tpl && ate == null) {
      const { raiz, ossos } = criarEsqueleto(tpl, receita.altura || 1, partes);
      vincularRigido(grupo, raiz, partes);
      inst.ossos = ossos; inst.template = tpl; inst.quadrilY = ossos.get('quadril')?.position.y ?? 0;
      inst.esqueleto = new THREE.SkeletonHelper(grupo);
      inst.esqueleto.material.color = new THREE.Color(0xf2c94c); inst.esqueleto.material.depthTest = false;
      inst.esqueleto.visible = this.modoVisual === 'ossos';
      this.ajudantes.add(inst.esqueleto);
    }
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
    this.instancias.delete('__previa');
    if (this.selecao?.instancia === '__previa') this.selecionar(null);
    this.previa = null;
    this.aplicarVisual();
  }

  montarLuzes(rig, overrides) {
    if (!rig) return;
    this.rigLuz = rig;
    const amb = rig.ambiente || { ceu: '#808080', horizonte: '#404040', chao: '#202020', intensidade: 0.5 };
    this.cena.environment = ceuGradiente(amb);
    this.cena.background = new THREE.Color(amb.horizonte).multiplyScalar(0.6);
    const ov = (nome) => Object.fromEntries(overrides.filter((o) => o.alvo === `luz:${nome}`).map((o) => [o.campo, o.valor]));
    for (const d0 of rig.luzes || []) {
      const d = { ...d0, ...ov(d0.nome) };
      let l;
      if (d.tipo === 'spot') {
        l = new THREE.SpotLight(d.cor, d.intensidade, d.alcance || 0, rad(d.angulo || 30), d.suavidade ?? 0.4, 2);
        l.radius = d.raio ?? 0.1;
        this.cena.add(l.target);
      } else if (d.tipo === 'area') {
        l = new THREE.RectAreaLight(d.cor, d.intensidade, d.largura || 1, d.altura || 1);
      } else if (d.tipo === 'direcional') {
        l = new THREE.DirectionalLight(d.cor, d.intensidade); this.cena.add(l.target);
      } else {
        l = new THREE.PointLight(d.cor, d.intensidade, d.alcance || 0, 2);
      }
      l.name = d.nome;
      l.position.fromArray(d.pos);
      if (d.alvo) { if (l.target) l.target.position.fromArray(d.alvo); else l.lookAt(new THREE.Vector3(...d.alvo)); }
      if (d.sombra && l.shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; }
      l.visible = d.ligada !== false;
      const gizmo = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(d.cor), wireframe: true }));
      gizmo.position.copy(l.position);
      gizmo.userData = { luz: d.nome };
      gizmo.name = `gizmo:${d.nome}`;
      this.ajudantes.add(gizmo);
      this.cena.add(l);
      this.luzes.set(d.nome, { luz: l, gizmo, def: d, base: d0 });
    }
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
    if (campo === 'pos') { L.position.fromArray(valor); l.gizmo.position.fromArray(valor); }
    else if (campo === 'alvo' && L.target) L.target.position.fromArray(valor);
    else if (campo === 'intensidade') L.intensity = valor;
    else if (campo === 'cor') { L.color.set(valor); l.gizmo.material.color.set(valor); }
    else if (campo === 'angulo' && L.isSpotLight) L.angle = rad(valor);
    else if (campo === 'suavidade' && L.isSpotLight) L.penumbra = valor;
    else if (campo === 'raio' && L.isSpotLight) L.radius = valor;
    else if (campo === 'ligada') L.visible = valor;
    this.sujo = true;
    this.aoMudarLuz?.();
  }

  /** Avalia a animação no quadro e posiciona a câmera do shot. */
  irQuadro(q) {
    if (!this.shot) return;
    avaliarShot(this.shot, q, this.instancias, this.cameraShotDados);
    this.cameraShot.position.fromArray(this.cameraShotDados.pos);
    this.cameraShot.lookAt(new THREE.Vector3(...this.cameraShotDados.alvo));
    this.cameraShot.updateMatrixWorld();
    this.cameraGizmo.position.copy(this.cameraShot.position); this.cameraGizmo.quaternion.copy(this.cameraShot.quaternion);
    this.cameraGizmo.fov = this.cameraShot.fov; this.cameraGizmo.updateProjectionMatrix(); this.cameraGizmo.updateMatrixWorld();
    this.gizmoCam.update();
    this.atualizarCaixaSel();
    this.sujo = true;
  }

  // ---------- visual ----------
  definirModoVisual(m) { this.modoVisual = m; this.aplicarVisual(); }
  definirIsolamento(i) { this.isolar = i; this.aplicarVisual(); }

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
      if (this.previa) vis = inst === this.previa;
      inst.raiz.visible = vis;
      inst.raiz.traverse((o) => {
        if (!o.isMesh) return;
        if (!o.userData.matOriginal) o.userData.matOriginal = o.material;
        o.material = modo === 'argila' ? this.argila : modo === 'arame' ? this.arame : modo === 'normais' ? this.normais : modo === 'xadrez' ? this.xadrez : o.userData.matOriginal;
        if (this.isolar === 'objeto' && sel?.parte && vis) o.visible = o.name === sel.parte || o.userData.osso == null;
        else o.visible = true;
      });
      if (inst.esqueleto) inst.esqueleto.visible = this.modoVisual === 'ossos' && vis;
    }
    this.controles.autoRotate = this.isolar === 'turntable';
    this.controles.autoRotateSpeed = 4;
    this.grade.visible = this.isolar !== 'luzes';
    this.sujo = true;
    this.aoMudarVisual?.();
  }

  // ---------- seleção ----------
  clicar(e) {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raio.setFromCamera(p, this.cameraAtiva);
    const gizmos = [...this.luzes.values()].map((l) => l.gizmo);
    const hg = this.raio.intersectObjects(gizmos, false)[0];
    if (hg) return this.selecionar({ tipo: 'luz', nome: hg.object.userData.luz }, { ponto: hg.point });
    const visiveis = [];
    this.cena.traverseVisible((o) => { if (o.isMesh) visiveis.push(o); });
    const h = this.raio.intersectObjects(visiveis, false)[0];
    if (!h) return this.selecionar(null);
    let o = h.object, inst = null;
    while (o) { if (o.userData.instancia) { inst = o.userData.instancia; break; } o = o.parent; }
    const uv = h.uv ? [+h.uv.x.toFixed(3), +h.uv.y.toFixed(3)] : null;
    this.selecionar({ tipo: 'parte', instancia: inst, parte: h.object.name, material: h.object.userData.material }, { ponto: h.point.toArray().map((v) => +v.toFixed(3)), uv, tela: [e.clientX - r.left, e.clientY - r.top] });
  }

  selecionar(sel, extra = {}) {
    this.selecao = sel;
    this.transform.detach();
    if (sel?.tipo === 'luz') this.transform.attach(this.luzes.get(sel.nome).gizmo);
    else if (sel?.tipo === 'osso') { const b = this.instancias.get(sel.instancia)?.ossos?.get(sel.osso); if (b) { this.transform.attach(b); this.transform.setMode('rotate'); } }
    else if (sel?.instancia) this.transform.attach(this.instancias.get(sel.instancia).raiz);
    this.atualizarCaixaSel();
    if (this.isolar === 'objeto') this.aplicarVisual();
    this.sujo = true;
    this.aoSelecionar(sel, extra);
  }

  objetoSelecionado() {
    const s = this.selecao; if (!s) return null;
    if (s.tipo === 'luz') return this.luzes.get(s.nome)?.gizmo;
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
    if (o) b.setFromObject(o); else this.cena.traverseVisible((x) => { if (x.isMesh) b.expandByObject(x); });
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() * 0.6;
    const dir = this.camera.position.clone().sub(this.controles.target).normalize();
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

  desenharRaster(ajudantes = true) {
    const r = this.renderer;
    r.autoClear = true;
    r.render(this.cena, this.cameraAtiva);
    if (ajudantes) {
      r.autoClear = false;
      this.gizmoCam.visible = !this.usarCameraShot;
      r.render(this.ajudantes, this.cameraAtiva);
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
