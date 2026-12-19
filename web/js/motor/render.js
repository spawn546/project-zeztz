// Motores de imagem: raster (sempre disponível) e path tracing opcional (WebGPU), com qualidade
// configurável. Também captura quadros em PNG para tickets, MCP e a fila de render.
import * as THREE from 'three';
import { U } from './atmosfera.js';
import { mapasClassicos } from './texturas.js';

export const CONFIG_PATH = [
  { id: 'amostras', nome: 'Amostras por pixel', min: 1, max: 4096, passo: 1, dica: 'Raios por pixel antes de parar. Mais amostras, menos ruído e mais tempo' },
  { id: 'rebatidas', nome: 'Rebatidas', min: 1, max: 32, passo: 1, dica: 'Quantas vezes a luz quica. Interiores pedem mais; 3 a 5 já dão luz indireta' },
  { id: 'vidro', nome: 'Rebatidas em vidro', min: 0, max: 64, passo: 1, dica: 'Passagens por superfícies transparentes e recortes, contadas à parte' },
  { id: 'escala', nome: 'Resolução do path', min: 0.25, max: 1, passo: 0.05, dica: 'Fração da resolução da tela. 0,5 converge 4x mais rápido' },
  { id: 'clamp', nome: 'Limite de fireflies', min: 0, max: 100, passo: 1, dica: 'Corta pixels estourados de luz indireta. 0 desliga' },
  { id: 'tempo_max_s', nome: 'Parar por tempo (s)', min: 0, max: 900, passo: 1, dica: 'Para o quadro neste tempo mesmo sem chegar nas amostras. 0 desliga' },
];

export class Motor {
  constructor(cena) {
    this.cena = cena;
    this.modo = 'raster';
    this.config = { amostras: 128, rebatidas: 5, vidro: 8, escala: 0.75, clamp: 10, tempo_max_s: 20, denoise: true };
    this.tracer = null;
    this.carregando = null;
    this.amostras = 0;
    this.inicio = 0;
    this.aoProgresso = () => {};
    /** baixa a resolução só enquanto a câmera ou a reprodução se movem (desligável) */
    this.previewAdaptativo = localStorage.getItem('zeztz.previewAdaptativo') !== '0';
  }

  get pathDisponivel() { return this.cena.webgpu; }

  async garantirTracer() {
    if (this.tracer) return this.tracer;
    if (!this.pathDisponivel) throw new Error('path tracing precisa de WebGPU; este navegador caiu para WebGL2');
    if (!this.carregando) this.carregando = (async () => {
      const { WebGPUPathTracer } = await import('/node_modules/three-gpu-pathtracer/src/webgpu/WebGPUPathTracer.js');
      const t = new WebGPUPathTracer(this.cena.renderer);
      t.renderDelay = 0; t.fadeDuration = 0; t.minSamples = 1;
      // BVH das geometrias montado em workers paralelos (núcleos da CPU), sem travar a página
      try {
        const { GenerateMeshBVHWorker } = await import('/node_modules/three-mesh-bvh/src/workers/GenerateMeshBVHWorker.js');
        t.setBVHWorker(GenerateMeshBVHWorker);
      } catch (e) { console.warn('BVH em worker indisponível, monta na linha principal', e); }
      this.tracer = t;
      if (this.config.denoise) await this.ligarDenoise(true).catch((e) => console.warn('denoise indisponível', e));
      return t;
    })();
    return this.carregando;
  }

  async ligarDenoise(on) {
    this.config.denoise = on;
    if (!this.tracer) return;
    if (!on) { this.tracer.setDenoiser(null); return; }
    const [{ OIDNDenoiser }, oidn] = await Promise.all([
      import('/node_modules/three-gpu-pathtracer/src/webgpu/denoise/OIDNDenoiser.js'),
      import('oidn-webgpu'),
    ]);
    this.tracer.setDenoiser(new OIDNDenoiser({ initUNetFromURL: oidn.initUNetFromURL, auxWeightsUrl: '/pesos/rt_hdr_alb_nrm_small.tza' }));
  }

  aplicarConfig(c = {}) {
    Object.assign(this.config, c);
    const t = this.tracer; if (!t) return;
    t.maxSamples = this.config.amostras;
    t.maxBounces = this.config.rebatidas;
    t.maxTransparentBounces = this.config.vidro;
    t.renderScale = this.config.escala;
    t.clampIndirect = this.config.clamp || 0;
    t.reset(); this.reiniciarContagem();
  }

  reiniciarContagem() { this.amostras = 0; this.inicio = performance.now(); }

  /**
   * O path tracer só entende materiais clássicos: materiais de nós (texturas triplanares, terreno em camadas,
   * grama com vento) viram substitutos clássicos com a cor média da textura, e céu/chuva saem da cena
   * (o céu entra como ambiente). Desfeito ao voltar para o raster.
   */
  trocarParaPath(ligar) {
    const c = this.cena.cena;
    // lotes estáticos só no raster: o path tracer troca material peça por peça
    this.cena.definirLotes?.(!ligar);
    if (ligar) {
      if (this._trocas) return;
      this._trocas = [];
      // ceuGradiente usa flipY=true (certo no raster); o path tracer lê a equiretangular sem flip: dá uma cópia sem flip
      const env = c.environment;
      if (env?.isDataTexture && env.flipY) {
        this._envPath ||= new WeakMap();
        let f = this._envPath.get(env);
        if (!f) { f = env.clone(); f.flipY = false; f.needsUpdate = true; this._envPath.set(env, f); }
        this._trocas.push([c, 'environment', env]); c.environment = f;
      }
      this._subs ||= new Map();
      c.traverse((o) => {
        if (o.userData?.atmosfera) { this._trocas.push([o, 'visible', o.visible]); o.visible = false; return; }
        if (!o.isMesh || !o.material?.isNodeMaterial) return;
        const m = o.material;
        if (!this._subs.has(m)) {
          const media = m.userData.mapaCor?.userData?.media;
          const cor = new THREE.Color(m.userData.corPath || '#ffffff');
          if (media) cor.copy(media).multiply(m.color || new THREE.Color(1, 1, 1)); else if (m.color && !m.userData.corPath) cor.copy(m.color);
          const def = m.userData.def;
          const terreno = m.userData.textura === 'terreno';
          // mapas reais (UV em metros gravado na malha); terreno: cor por vértice + normal da terra ladrilhada
          const mapas = terreno ? (() => { const x = mapasClassicos({ textura: def?.texturas?.terra || def?.texturas?.grama }); return { normalMap: x.normalMap }; })() : mapasClassicos(def);
          const sub = new THREE.MeshStandardMaterial({
            color: mapas.map && o.geometry.attributes.uv ? (m.color?.clone() || new THREE.Color(1, 1, 1)) : cor, roughness: (m.roughness ?? 0.8) * (1 - 0.65 * (U.molhado?.value || 0)), metalness: m.metalness ?? 0, side: m.side,
            vertexColors: !!o.geometry.attributes.color && (m.vertexColors || terreno),
            emissive: m.emissive?.clone() || new THREE.Color(0), emissiveIntensity: m.emissiveIntensity ?? 1,
            transparent: false, alphaTest: m.alphaTest || 0,
          });
          if (o.geometry.attributes.uv) Object.assign(sub, mapas);
          if (mapas.alphaMap && o.geometry.attributes.uv) sub.alphaTest = 0.5;
          if (def?.listras && sub.map) sub.color.set(1, 1, 1);
          this._subs.set(m, sub);
        }
        this._trocas.push([o, 'material', m]); o.material = this._subs.get(m);
      });
    } else if (this._trocas) {
      for (const [o, k, v] of this._trocas.reverse()) o[k] = v;
      this._trocas = null; this.cena.sujo = true;
    }
  }

  async definirModo(m) {
    if (m !== 'path') this.trocarParaPath(false);
    if (m === 'path') {
      await this.garantirTracer();
      this.aplicarConfig();
      this.trocarParaPath(true);
      await this.tracer.setScene(this.cena.cena, this.cena.cameraAtiva);
      this.reiniciarContagem();
    }
    this.modo = m;
    this.cena.sujo = true;
  }

  /** Avisa o tracer do que mudou (chamado pela app). */
  async mudou(o = {}) {
    const t = this.tracer; if (!t || this.modo !== 'path') return;
    if (o.cena) { this.trocarParaPath(false); this.trocarParaPath(true); await t.setScene(this.cena.cena, this.cena.cameraAtiva); }
    if (o.transformacoes) t.updateTransforms();
    if (o.materiais) t.updateMaterials();
    if (o.luzes) t.updateLights();
    if (o.ambiente) t.updateEnvironment();
    if (o.camera) { t.setCamera(this.cena.cameraAtiva); t.updateCamera(); }
    this.reiniciarContagem();
  }

  passo() {
    const c = this.cena;
    if (this.modo === 'path' && this.tracer) {
      const lim = this.config.tempo_max_s;
      const passou = (performance.now() - this.inicio) / 1000;
      this.tracer.pause = !!(lim && passou > lim);
      const pronto = this.tracer.complete || this.tracer.pause;
      this.tracer.renderSample();
      if (!pronto) this.amostras = Math.min(this.amostras + 1, this.config.amostras);
      this.aoProgresso({ amostras: this.amostras, alvo: this.config.amostras, segundos: passou, completo: this.tracer.complete || this.tracer.pause });
      return;
    }
    // só desenha quando algo mudou: antes o amortecimento da órbita fazia redesenhar a cena
    // inteira 60x por segundo mesmo parada, ocupando GPU e CPU à toa
    const mexeu = c.controles.update();
    const agora = performance.now();
    if (c.sujo || c.extras > 0 || mexeu) {
      this.resolucaoAdaptativa(agora, true);
      c.desenharRaster(true);
      this.medirGpu(agora);
      // o pós-processo (profundidade de campo) compila no primeiro uso: redesenha mais alguns quadros
      c.extras = c.sujo && c.posLigado ? 4 : Math.max(0, (c.extras || 0) - 1);
      c.sujo = false;
      this.ultimoDesenho = agora;
    } else this.resolucaoAdaptativa(agora, false);
  }

  /** Tempo de GPU por quadro (média móvel), medido quando a fila termina o trabalho enviado. */
  medirGpu(t0) {
    const fila = this.cena.renderer.backend?.device?.queue;
    if (!fila?.onSubmittedWorkDone || this._medindo) return;
    this._medindo = true;
    fila.onSubmittedWorkDone().then(() => {
      this._medindo = false;
      const ms = performance.now() - t0;
      this.msQuadro = this.msQuadro ? this.msQuadro * 0.8 + ms * 0.2 : ms;
    });
  }

  /**
   * Preview adaptativo: em movimento (órbita, voo, reprodução) baixa a resolução em degraus se o
   * quadro passa de ~42 ms (abaixo de 24 fps); parado por 0,35 s, desenha um quadro na resolução cheia. O render
   * final não passa por aqui (captura fixa a própria resolução).
   */
  resolucaoAdaptativa(agora, desenhando) {
    const c = this.cena, r = c.renderer;
    if (!this.previewAdaptativo) { if (this.escalaPreview !== 1) this.definirEscalaPreview(1); return; }
    const DEGRAUS = [1, 0.85, 0.7, 0.55];
    this.escalaPreview ??= 1; this._degrau ??= 0;
    if (desenhando) {
      const ms = this.msQuadro || 0;
      if (ms > 42 && this._degrau < DEGRAUS.length - 1 && agora - (this._trocaEscala || 0) > 400) { this._degrau++; this._trocaEscala = agora; }
      else if (ms && ms < 26 && this._degrau > 0 && agora - (this._trocaEscala || 0) > 1500) { this._degrau--; this._trocaEscala = agora; }
      const alvo = DEGRAUS[this._degrau];
      if (alvo !== this.escalaPreview) this.definirEscalaPreview(alvo);
    } else if (this.escalaPreview !== 1 && agora - (this.ultimoDesenho || 0) > 350) {
      // parado: quadro nítido na resolução cheia (o degrau fica guardado para o próximo movimento)
      this.definirEscalaPreview(1); c.sujo = true;
    }
    void r;
  }

  definirEscalaPreview(e) {
    const c = this.cena;
    this.escalaPreview = e;
    c.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * e); // já redimensiona o canvas
    this.aoEscalaPreview?.(e);
  }

  /**
   * Renderiza um quadro final em PNG (sem ajudantes) na resolução pedida.
   * No path tracing, acumula até as amostras ou o tempo do preset.
   */
  async capturar({ largura = 1280, altura, camera = 'shot', ajudantes = false, motor, manter = false } = {}) {
    const c = this.cena;
    const usar = motor || this.modo;
    const antes = { shot: c.usarCameraShot, w: c.canvas.width, h: c.canvas.height, pr: c.renderer.getPixelRatio() };
    c.usarCameraShot = camera === 'shot';
    const cam = c.cameraAtiva;
    const asp = cam === c.cameraShot ? c.proporcao : c.canvas.clientWidth / c.canvas.clientHeight;
    altura = altura || Math.round(largura / asp);
    c.capturando = true;
    // num job de render o tamanho fica fixo entre quadros (manter): redimensionar o canvas a cada
    // quadro realoca todos os alvos do pós-processo e a GPU engasga a cada dezena de quadros
    if (c.renderer.getPixelRatio() !== 1) c.renderer.setPixelRatio(1);
    if (c.canvas.width !== largura || c.canvas.height !== altura) c.renderer.setSize(largura, altura, false);
    const aspAntes = cam.aspect; cam.aspect = largura / altura; cam.updateProjectionMatrix();
    let blob;
    try {
      if (usar === 'path' && this.pathDisponivel) {
        await this.garantirTracer();
        this.aplicarConfig();
        this.trocarParaPath(true);
        await this.tracer.setScene(c.cena, cam);
        this.tracer.renderScale = 1;
        const lim = (this.config.tempo_max_s || 600) * 1000, t0 = performance.now();
        while (!this.tracer.complete && performance.now() - t0 < lim) {
          this.tracer.renderSample();
          await quadroOuTempo();
        }
        this.tracer.renderSample();
        blob = await paraBlob(c.canvas);
      } else {
        // o 1º quadro depois de abrir um shot compila pipelines e o toBlob desse quadro pode se perder:
        // espera a GPU, redesenha e tenta de novo
        for (let tent = 1; ; tent++) {
          c.desenharRaster(ajudantes);
          if (c.posLigado) { await quadroOuTempo(); c.desenharRaster(ajudantes); }
          try { blob = await paraBlob(c.canvas); break; } catch (err) {
            console.warn('[captura] tentativa', tent, err.message);
            if (tent >= 4) throw err;
            const gpu = c.renderer.backend?.device?.queue.onSubmittedWorkDone?.();
            await Promise.race([gpu, new Promise((r) => setTimeout(r, 5000))]);
          }
        }
      }
    } finally {
      c.capturando = false;
      if (manter && usar !== 'path') { c.sujo = false; return blob; }
      cam.aspect = aspAntes; cam.updateProjectionMatrix();
      c.renderer.setPixelRatio(antes.pr);
      c.usarCameraShot = antes.shot;
      c.redimensionar();
      if (this.tracer && this.modo === 'path') { this.aplicarConfig(); await this.tracer.setScene(c.cena, c.cameraAtiva); }
      else this.trocarParaPath(false);
      c.sujo = true;
    }
    return blob;
  }
}

/** toBlob tira a cópia do canvas na hora da chamada, antes do navegador apresentar o quadro. */
function paraBlob(canvas, limite = 8000) {
  return new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('toBlob sem resposta')), limite);
    canvas.toBlob((b) => { clearTimeout(t); b ? ok(b) : falha(new Error('canvas vazio')); }, 'image/png');
  });
}


export async function blobParaBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Um quadro do navegador, ou 100 ms se a aba estiver escondida (lá o requestAnimationFrame para). */
function quadroOuTempo() {
  return new Promise((r) => { const t = setTimeout(r, 100); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
}
