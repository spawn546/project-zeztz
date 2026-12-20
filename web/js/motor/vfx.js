// Módulo de VFX: último estágio antes do render, depois da graduação de cor do shot.
// Só existe quando o shot tem `vfx` (não pesa nos shots sem ele). Tudo é uniform: trocar
// preset, LUT ou intensidade não recompila o shader.
//
// shot.vfx = {
//   preset: 'bodycam' | 'drone' | 'filme' | 'vhs' | 'termico' | 'visao_noturna' | 'limpo',
//   lut: 'bodycam' (biblioteca web/luts) | 'luts/minha.cube' (pasta do projeto), lut_forca 0..1,
//   lente: distorção barril (+) ou almofada (-), zoom (>= 1, esconde as bordas do tremor e da lente),
//   aberracao: separação RGB nas bordas, nitidez: 0..2,
//   tremor: { amp, freq, rot (graus) }  câmera na mão, pelo tempo do shot (determinístico),
//   ruido, ruido_cor, linhas (scanlines), bombeio (exposição automática oscilando),
//   vinheta, barras (letterbox 0..0.2), flash (0..1),
//   hud: { tipo: 'bodycam' | 'drone' | 'drone_recon' (dados vivos alinhados ao overlay drone-recon.png) | 'nenhum', unidade, data: 'AAAA-MM-DD HH:MM:SS', texto },
//   overlay: 'vfx/overlays/drone-recon.png'  imagem da pasta do projeto (PNG com alfa), esticada no quadro,
//            desenhada por baixo dos dados vivos do HUD (rumo, altitude, tempo). Sem hud, aparece sozinha.
// }
// Qualquer campo sobrepõe o preset. O mesmo quadro sempre sai igual (tempo do shot, nunca relógio).
import * as THREE from 'three';
import { Fn, uniform, vec2, vec3, vec4, float, texture, texture3D, screenUV, screenCoordinate, hash, floor, sin, cos, mix, clamp, dot, length, smoothstep, abs, convertToTexture, mx_noise_float } from 'three/tsl';
import { LUTCubeLoader } from 'three/addons/loaders/LUTCubeLoader.js';

export const PRESETS = {
  limpo: { lut: null, lut_forca: 0, lente: 0, zoom: 1, aberracao: 0, nitidez: 0, tremor: { amp: 0, freq: 1, rot: 0 }, ruido: 0, ruido_cor: 0, linhas: 0, bombeio: 0, vinheta: 0, barras: 0, flash: 0, hud: { tipo: 'nenhum' } },
  bodycam: { lut: 'bodycam', lut_forca: 1, lente: 0.34, zoom: 1.1, aberracao: 0.006, nitidez: 0.9, tremor: { amp: 0.011, freq: 1.7, rot: 1.1 }, ruido: 0.075, ruido_cor: 0.035, linhas: 0, bombeio: 0.07, vinheta: 0.55, barras: 0, flash: 0, hud: { tipo: 'bodycam', unidade: 'UNIDADE 07', data: '2026-12-19 23:14:07' } },
  drone: { lut: 'drone', lut_forca: 1, lente: 0.06, zoom: 1.03, aberracao: 0.0015, nitidez: 0.5, tremor: { amp: 0.0025, freq: 0.6, rot: 0.25 }, ruido: 0.03, ruido_cor: 0.01, linhas: 0, bombeio: 0.02, vinheta: 0.25, barras: 0, flash: 0, hud: { tipo: 'drone', unidade: 'ZTZ-D2' } },
  filme: { lut: 'filme_quente', lut_forca: 0.85, lente: 0.02, zoom: 1.01, aberracao: 0.0008, nitidez: 0.1, tremor: { amp: 0, freq: 1, rot: 0 }, ruido: 0.045, ruido_cor: 0, linhas: 0, bombeio: 0, vinheta: 0.35, barras: 0.12, flash: 0, hud: { tipo: 'nenhum' } },
  vhs: { lut: 'vhs', lut_forca: 1, lente: 0.08, zoom: 1.04, aberracao: 0.009, nitidez: -0.4, tremor: { amp: 0.002, freq: 3, rot: 0.1 }, ruido: 0.09, ruido_cor: 0.05, linhas: 0.22, bombeio: 0.03, vinheta: 0.45, barras: 0, flash: 0, hud: { tipo: 'nenhum' } },
  termico: { lut: 'termico', lut_forca: 1, lente: 0.05, zoom: 1.03, aberracao: 0, nitidez: 0.3, tremor: { amp: 0.002, freq: 0.6, rot: 0.2 }, ruido: 0.05, ruido_cor: 0, linhas: 0, bombeio: 0, vinheta: 0.3, barras: 0, flash: 0, hud: { tipo: 'drone', unidade: 'ZTZ-D2 IR' } },
  visao_noturna: { lut: 'visao_noturna', lut_forca: 1, lente: 0.2, zoom: 1.06, aberracao: 0.002, nitidez: 0.4, tremor: { amp: 0.006, freq: 1.3, rot: 0.6 }, ruido: 0.14, ruido_cor: 0, linhas: 0.08, bombeio: 0.05, vinheta: 0.85, barras: 0, flash: 0, hud: { tipo: 'nenhum' } },
};

/** Configuração final: preset + campos do shot. */
export function resolverVfx(vfx) {
  if (!vfx) return null;
  const base = PRESETS[vfx.preset] || PRESETS.limpo;
  return { ...base, ...vfx, tremor: { ...base.tremor, ...(vfx.tremor || {}) }, hud: { ...base.hud, ...(vfx.hud || {}) } };
}

const lutIdentidade = (() => {
  const t = new THREE.Data3DTexture(new Uint8Array([0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1].map((x) => x * 255)), 2, 2, 2);
  t.type = THREE.UnsignedByteType; // mesmo tipo das LUTs do LUTCubeLoader: trocar a textura não muda o shader t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
})();

export function criarUniformsVfx() {
  const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 1280;
  const hud = new THREE.CanvasTexture(canvas); hud.colorSpace = THREE.NoColorSpace; hud.flipY = false; // screenUV tem origem no topo hud.minFilter = THREE.LinearFilter; hud.generateMipmaps = false;
  return {
    lutTex: texture3D(lutIdentidade), lutTam: uniform(2), lutForca: uniform(0),
    lente: uniform(0), zoom: uniform(1), aberracao: uniform(0), nitidez: uniform(0),
    tremorAmp: uniform(0), tremorFreq: uniform(1), tremorRot: uniform(0),
    ruido: uniform(0), ruidoCor: uniform(0), linhas: uniform(0), bombeio: uniform(0),
    vinheta: uniform(0), barras: uniform(0), flash: uniform(0), hudForca: uniform(0),
    aspecto: uniform(9 / 16), texel: uniform(new THREE.Vector2(1 / 1080, 1 / 1920)),
    hudTex: texture(hud), _hud: { canvas, tex: hud, chave: '' }, _luts: new Map(), _cfg: null,
  };
}

/** shot.vfx → uniforms (e carrega a LUT pedida em segundo plano). */
export function aplicarVfx(V, vfx) {
  const c = resolverVfx(vfx); V._cfg = c;
  if (!c) return;
  V.lutForca.value = c.lut ? c.lut_forca ?? 1 : 0;
  V.lente.value = c.lente; V.zoom.value = Math.max(1, c.zoom); V.aberracao.value = c.aberracao; V.nitidez.value = c.nitidez;
  V.tremorAmp.value = c.tremor.amp; V.tremorFreq.value = c.tremor.freq; V.tremorRot.value = THREE.MathUtils.degToRad(c.tremor.rot);
  V.ruido.value = c.ruido; V.ruidoCor.value = c.ruido_cor; V.linhas.value = c.linhas; V.bombeio.value = c.bombeio;
  V.vinheta.value = c.vinheta; V.barras.value = c.barras; V.flash.value = c.flash;
  V.hudForca.value = (c.hud?.tipo && c.hud.tipo !== 'nenhum') || c.overlay ? 1 : 0; V._hud.chave = '';
  if (c.overlay) carregarOverlay(V, c.overlay);
  if (c.lut) carregarLut(V, c.lut);
}

/** Overlay do projeto (cacheado por caminho). Quando termina de carregar, o HUD redesenha. */
const OVERLAYS = new Map();
export function carregarOverlay(V, caminho) {
  if (!OVERLAYS.has(caminho)) {
    const img = new Image();
    const pr = new Promise((ok) => { img.onload = () => ok(img); img.onerror = () => { console.warn('overlay não carregou', caminho); ok(null); }; });
    img.src = '/api/arquivo?caminho=' + encodeURIComponent(caminho);
    OVERLAYS.set(caminho, { img, pr });
  }
  const o = OVERLAYS.get(caminho); V._overlay = o; o.pr.then(() => { V._hud.chave = ''; });
  return o.pr;
}

/** LUT da biblioteca (web/luts/nome.cube) ou do projeto (caminho com barra). Cacheada. */
export function carregarLut(V, nome) {
  const usar = (lut) => { V.lutTex.value = lut.texture3D; V.lutTam.value = lut.size; };
  if (V._luts.has(nome)) { const l = V._luts.get(nome); if (l.texture3D) usar(l); return l.pronta; }
  const url = nome.includes('/') ? `/api/arquivo?caminho=${encodeURIComponent(nome)}` : `/luts/${nome}.cube`;
  const reg = {};
  reg.pronta = fetch(url).then((r) => { if (!r.ok) throw new Error(`LUT ${nome}: ${r.status}`); return r.text(); }).then((txt) => {
    const lut = new LUTCubeLoader().parse(txt);
    lut.texture3D.needsUpdate = true;
    Object.assign(reg, lut);
    if (V._cfg?.lut === nome) usar(lut);
    return lut;
  }).catch((e) => { console.warn('[vfx]', e.message); });
  V._luts.set(nome, reg);
  return reg.pronta;
}

/** O estágio no grafo do pós: recebe a cor já graduada (sRGB) e devolve a imagem final. */
export function estagioVfx(cor, V, U) {
  const tex = convertToTexture(cor);
  return Fn(() => {
    const t = U.tempo.mul(V.tremorFreq);
    // câmera na mão: duas oitavas de ruído suave por eixo
    const nx = mx_noise_float(vec3(t, 0.13, 3.7)).add(mx_noise_float(vec3(t.mul(2.7), 5.1, 1.1)).mul(0.35));
    const ny = mx_noise_float(vec3(t, 7.9, 2.3)).add(mx_noise_float(vec3(t.mul(2.3), 9.4, 6.2)).mul(0.35));
    const nr = mx_noise_float(vec3(t.mul(0.8), 3.3, 8.8));
    let p = screenUV.sub(0.5).mul(vec2(V.aspecto, 1));
    const a = nr.mul(V.tremorRot), ca = cos(a), sa = sin(a);
    p = vec2(p.x.mul(ca).sub(p.y.mul(sa)), p.x.mul(sa).add(p.y.mul(ca)));
    p = p.div(V.zoom);
    // lente: barril pelo raio ao quadrado (normalizado na altura)
    const r2 = dot(p, p);
    p = p.mul(float(1).add(V.lente.mul(r2)).div(float(1).add(V.lente.mul(0.25))));
    const uvc = p.div(vec2(V.aspecto, 1)).add(0.5).add(vec2(nx, ny).mul(V.tremorAmp));
    // aberração cromática: canais deslocados para fora, crescendo com a distância ao centro
    const dir = p.div(vec2(V.aspecto, 1)).mul(V.aberracao).mul(float(1).add(r2.mul(2)));
    const amostra = (u) => tex.sample(clamp(u, 0.0005, 0.9995));
    let c = vec3(amostra(uvc.add(dir)).r, amostra(uvc).g, amostra(uvc.sub(dir)).b);
    // nitidez (máscara de desfoque com 4 vizinhos); negativa amacia
    const px = V.texel;
    const viz = amostra(uvc.add(vec2(px.x, 0))).rgb.add(amostra(uvc.sub(vec2(px.x, 0))).rgb).add(amostra(uvc.add(vec2(0, px.y))).rgb).add(amostra(uvc.sub(vec2(0, px.y))).rgb).mul(0.25);
    c = c.add(c.sub(viz).mul(V.nitidez.mul(1.5)));
    c = clamp(c, 0, 1);
    // LUT 3D
    const uvw = vec3(float(0.5).div(V.lutTam)).add(c.mul(float(1).sub(float(1).div(V.lutTam))));
    c = mix(c, V.lutTex.sample(uvw).rgb, V.lutForca);
    // exposição automática "procurando" o ponto, ruído de sensor (luma e cor), linhas de varredura
    c = c.mul(float(1).add(mx_noise_float(vec3(U.tempo.mul(0.9), 4.4, 0.7)).mul(V.bombeio)));
    const sc = floor(screenCoordinate.xy);
    const sem = U.quadro.mul(131.7);
    const nl = hash(sc.x.add(sc.y.mul(8192)).add(sem)).sub(0.5);
    const lumi = dot(c, vec3(0.2126, 0.7152, 0.0722));
    const pesoRuido = float(1.2).sub(lumi); // sensor barato: ruído aparece mais no escuro
    c = c.add(nl.mul(V.ruido).mul(pesoRuido));
    c = c.add(vec3(hash(sc.x.mul(3).add(sc.y.mul(7919)).add(sem.mul(2))), hash(sc.x.mul(5).add(sc.y.mul(6151)).add(sem.mul(3))), hash(sc.x.mul(11).add(sc.y.mul(4099)).add(sem.mul(5)))).sub(0.5).mul(V.ruidoCor).mul(pesoRuido));
    c = c.mul(float(1).sub(V.linhas.mul(sin(screenCoordinate.y.mul(Math.PI)).mul(0.5).add(0.5))));
    // vinheta forte de lente pequena
    const d = screenUV.sub(0.5).mul(vec2(V.aspecto.mul(1.6), 1));
    c = c.mul(float(1).sub(smoothstep(0.3, 0.95, length(d)).mul(V.vinheta)));
    c = mix(c, vec3(1), V.flash);
    // HUD por cima (canvas, sem lente nem tremor: é a tela do aparelho)
    const h = V.hudTex.sample(screenUV);
    c = mix(c, h.rgb, h.a.mul(V.hudForca));
    // barras de cinema
    const fora = abs(screenUV.y.sub(0.5)).greaterThan(float(0.5).sub(V.barras));
    return vec4(fora.select(vec3(0), clamp(c, 0, 1)), 1);
  })();
}

// ------------------------------------------------------------------ HUD
const dois = (n) => String(Math.floor(n)).padStart(2, '0');
function somarSegundos(data, s) {
  const d = new Date((data || '2026-12-19 23:14:07').replace(' ', 'T') + 'Z');
  if (isNaN(d)) return data;
  d.setUTCSeconds(d.getUTCSeconds() + Math.floor(s));
  return `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())} ${dois(d.getUTCHours())}:${dois(d.getUTCMinutes())}:${dois(d.getUTCSeconds())}`;
}

/** Redesenha o HUD quando o conteúdo muda. cam: câmera usada no quadro; tempo em segundos do shot. */
export function atualizarVfx(V, { cam, tempo, largura, altura }) {
  const c = V._cfg; if (!c) return;
  if (largura && altura) { V.aspecto.value = largura / altura; V.texel.value.set(1 / largura, 1 / altura); }
  const hud = c.hud || {};
  const ov = c.overlay && V._overlay?.img?.complete && V._overlay.img.naturalWidth ? V._overlay.img : null;
  if ((!hud.tipo || hud.tipo === 'nenhum') && !c.overlay) return;
  const { canvas, tex } = V._hud;
  const W = largura >= altura ? 1280 : 720, H = largura >= altura ? 720 : 1280;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; tex.dispose(); }
  const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
  const rumo = (Math.round(THREE.MathUtils.radToDeg(Math.atan2(dir.x, -dir.z)) + 360) % 360);
  const pr = V._prev, dt = pr ? tempo - pr.t : 0;
  let hs = V._vel?.hs ?? 0, vs = V._vel?.vs ?? 0;
  if (pr && dt > 0 && dt < 0.25) { hs = Math.hypot(cam.position.x - pr.x, cam.position.z - pr.z) / dt; vs = (cam.position.y - pr.y) / dt; V._vel = { hs, vs }; }
  V._prev = { t: tempo, x: cam.position.x, y: cam.position.y, z: cam.position.z };
  const info = { hs: hs.toFixed(1), vs: vs.toFixed(1), d: Math.hypot(cam.position.x, cam.position.z).toFixed(0), tipo: hud.tipo, seg: Math.floor(tempo + (hud.inicio_s || 0)), pisca: Math.floor(tempo * 2) % 2, rumo, alt: cam.position.y.toFixed(1), x: cam.position.x.toFixed(1), z: cam.position.z.toFixed(1), texto: hud.texto || '', W, H, ov: ov ? c.overlay : '', pitch: Math.round(THREE.MathUtils.radToDeg(Math.asin(Math.max(-1, Math.min(1, dir.y))))) };
  const chave = JSON.stringify(info);
  if (chave === V._hud.chave) return;
  V._hud.chave = chave;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, W, H);
  const u = Math.min(W, H) / 640; // unidade de tamanho: igual em vertical e horizontal
  const fonte = (px, peso = 600) => `${peso} ${Math.round(px * u)}px "JetBrains Mono", "Consolas", monospace`;
  const texto = (s, x, y, alinhar = 'left', px = 26, cor = 'rgba(240,244,246,0.92)') => {
    g.font = fonte(px); g.textAlign = alinhar; g.textBaseline = 'top';
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(s, x + 2 * u, y + 2 * u); g.fillStyle = cor; g.fillText(s, x, y);
  };
  const m = 40 * u;
  if (ov) g.drawImage(ov, 0, 0, W, H);
  if (hud.tipo === 'bodycam') {
    if (info.pisca) { g.fillStyle = '#ff2a2a'; g.beginPath(); g.arc(W - m - 120 * u, m + 14 * u, 9 * u, 0, Math.PI * 2); g.fill(); }
    texto('REC', W - m, m, 'right', 28);
    texto(somarSegundos(hud.data, tempo), W - m, m + 40 * u, 'right', 24);
    texto(hud.unidade || 'UNIDADE 07', W - m, m + 74 * u, 'right', 22);
    if (info.texto) texto(info.texto, m, H - m - 30 * u, 'left', 22);
    // bateria
    g.strokeStyle = 'rgba(240,244,246,0.85)'; g.lineWidth = 2 * u; g.strokeRect(m, m + 4 * u, 46 * u, 22 * u); g.fillStyle = 'rgba(240,244,246,0.85)';
    for (let i = 0; i < 3; i++) g.fillRect(m + (4 + i * 14) * u, m + 8 * u, 10 * u, 14 * u);
    g.fillRect(m + 46 * u, m + 10 * u, 4 * u, 10 * u);
  } else if (hud.tipo === 'drone_recon') {
    // posições iguais às do LAYOUT de projetos/*/ferramentas/gerar-overlays.py
    const cor = 'rgba(214,245,255,0.95)', cx = W / 2;
    g.strokeStyle = cor; g.lineWidth = 2 * u;
    const fy = 0.095 * H, larg = 0.62 * W;
    for (let a = -40; a <= 40; a += 5) {
      const graus = (info.rumo + a + 360) % 360, x = cx + (a / 40) * larg / 2, alto = graus % 15 === 0 ? 14 : 7;
      g.beginPath(); g.moveTo(x, fy + 32 * (H / 1920) * 1.5 - alto * u); g.lineTo(x, fy + 32 * (H / 1920) * 1.5); g.stroke();
      if (graus % 30 === 0) texto(['N', '030', '060', 'E', '120', '150', 'S', '210', '240', 'W', '300', '330'][graus / 30], x, fy - 4 * u, 'center', 15, cor);
    }
    texto(String(info.rumo).padStart(3, '0'), cx, fy + 52 * (H / 1920) * 1.5, 'center', 18, cor);
    // altitude e gimbal: marcador correndo nas réguas
    const y0 = 0.36 * H, y1 = 0.64 * H;
    const marca = (x, frac, lado, rot) => {
      const y = y1 - (y1 - y0) * Math.max(0, Math.min(1, frac));
      g.fillStyle = cor; g.beginPath(); g.moveTo(x + lado * 4 * u, y); g.lineTo(x + lado * 16 * u, y - 7 * u); g.lineTo(x + lado * 16 * u, y + 7 * u); g.closePath(); g.fill();
      texto(rot, x + lado * 22 * u, y - 9 * u, lado > 0 ? 'left' : 'right', 16, cor);
    };
    marca(0.085 * W, info.alt / 120, 1, info.alt + 'm');
    marca(0.915 * W, (info.pitch + 90) / 120, -1, info.pitch + '°');
    // telemetria
    const ty = 0.875 * H;
    [info.alt + 'm', info.d + 'm', info.hs + 'm/s', info.vs + 'm/s'].forEach((v, i) => texto(v, [0.17, 0.39, 0.61, 0.83][i] * W, ty + 16 * (H / 1920) * 1.5, 'center', 17, cor));
    // REC e tempo
    if (info.pisca) { g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(0.80 * W, 0.035 * H + 7 * u, 6 * u, 0, Math.PI * 2); g.fill(); }
    texto('REC ' + dois(info.seg / 3600) + ':' + dois((info.seg / 60) % 60) + ':' + dois(info.seg % 60), 0.94 * W, 0.035 * H - 2 * u, 'right', 15, cor);
    if (info.texto) texto(info.texto, cx, 0.82 * H, 'center', 16, cor);
  } else if (hud.tipo === 'drone') {
    const cor = 'rgba(214,245,255,0.9)';
    g.strokeStyle = cor; g.lineWidth = 2.5 * u;
    // cantos do quadro
    const k = 60 * u, b = 70 * u;
    [[b, b, 1, 1], [W - b, b, -1, 1], [b, H - b, 1, -1], [W - b, H - b, -1, -1]].forEach(([x, y, sx, sy]) => { g.beginPath(); g.moveTo(x, y + k * sy); g.lineTo(x, y); g.lineTo(x + k * sx, y); g.stroke(); });
    // mira
    const cx = W / 2, cy = H / 2, r = 28 * u;
    g.beginPath(); g.moveTo(cx - r * 2, cy); g.lineTo(cx - r * 0.6, cy); g.moveTo(cx + r * 0.6, cy); g.lineTo(cx + r * 2, cy); g.moveTo(cx, cy - r * 2); g.lineTo(cx, cy - r * 0.6); g.moveTo(cx, cy + r * 0.6); g.lineTo(cx, cy + r * 2); g.stroke();
    g.beginPath(); g.arc(cx, cy, 3 * u, 0, Math.PI * 2); g.fillStyle = cor; g.fill();
    // fita de rumo
    const fy = b + 30 * u, larg = W * 0.6;
    for (let a = -40; a <= 40; a += 5) {
      const graus = (info.rumo + a + 360) % 360, x = cx + (a / 40) * larg / 2, alto = graus % 15 === 0 ? 16 : 8;
      g.beginPath(); g.moveTo(x, fy); g.lineTo(x, fy + alto * u); g.stroke();
      if (graus % 30 === 0) texto(['N', '030', '060', 'L', '120', '150', 'S', '210', '240', 'O', '300', '330'][graus / 30], x, fy + 20 * u, 'center', 18, cor);
    }
    texto(String(info.rumo).padStart(3, '0') + '°', cx, fy + 46 * u, 'center', 22, cor);
    texto(`ALT ${info.alt} m`, b, H / 2 - 12 * u, 'left', 22, cor);
    texto(`X ${info.x}  Z ${info.z}`, b, H - b - 70 * u, 'left', 18, cor);
    texto(hud.unidade || 'ZTZ-D2', W - b, H - b - 70 * u, 'right', 18, cor);
    if (info.pisca) { g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(W - b - 70 * u, b + 108 * u, 8 * u, 0, Math.PI * 2); g.fill(); }
    texto('REC', W - b, b + 96 * u, 'right', 22, cor);
    texto(`${dois(info.seg / 60)}:${dois(info.seg % 60)}`, b, b + 96 * u, 'left', 22, cor);
    if (info.texto) texto(info.texto, cx, H - b - 34 * u, 'center', 20, cor);
  }
  tex.needsUpdate = true;
}
