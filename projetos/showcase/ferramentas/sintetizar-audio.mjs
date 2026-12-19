// Sintetiza o áudio da Caçada do zero, sem samples nem serviços: vozes mecânicas do tigre
// (rugido e rosnado de robô que se transforma), transformação, patas de metal, carga e disparo
// do feixe, e a trilha épica sincronizada com os eventos da montagem.
//
//   node projetos/showcase/ferramentas/sintetizar-audio.mjs            (efeitos + trilha)
//   node projetos/showcase/ferramentas/sintetizar-audio.mjs efeitos    (só efeitos)
//   node projetos/showcase/ferramentas/sintetizar-audio.mjs trilha     (só trilha)
//
// Efeitos vão para sons/biblioteca/sintese (e entram no catálogo da aplicação); a trilha vai para
// audio/trilha_epica.wav do projeto, lendo os pontos de sincronia de audio/cues_trilha.json
// (escrito por ferramentas/decupagem-cacada.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PROJETO = path.resolve(AQUI, '..');
const RAIZ = path.resolve(PROJETO, '..', '..');
const SR = 44100;
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ base
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const db = (x) => Math.pow(10, x / 20);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

class Buf {
  constructor(seg) { this.n = Math.ceil(seg * SR); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); }
  /** Soma um sinal mono (Float32Array) em t segundos com ganho e pan (-1..1, potência constante). */
  mix(sig, t, ganho = 1, pan = 0, sigR = null) {
    const i0 = Math.round(t * SR), a = (clamp(pan, -1, 1) + 1) * Math.PI / 4;
    const gl = Math.cos(a) * Math.SQRT2 * ganho, gr = Math.sin(a) * Math.SQRT2 * ganho;
    const R = sigR || sig;
    for (let i = 0; i < sig.length; i++) { const k = i0 + i; if (k < 0 || k >= this.n) continue; this.L[k] += sig[i] * gl; this.R[k] += R[i] * gr; }
  }
  mixBuf(b, t, ganho = 1) { const i0 = Math.round(t * SR); for (let i = 0; i < b.n; i++) { const k = i0 + i; if (k < 0 || k >= this.n) continue; this.L[k] += b.L[i] * ganho; this.R[k] += b.R[i] * ganho; } }
}

// polyBLEP: serra e quadrada sem serrilhado
function blep(t, dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }
class Osc {
  constructor(fase = 0) { this.ph = fase; }
  serra(f) { const dt = f / SR; let v = 2 * this.ph - 1 - blep(this.ph, dt); this.ph += dt; if (this.ph >= 1) this.ph -= 1; return v; }
  quadrada(f) { const dt = f / SR; let v = this.ph < 0.5 ? 1 : -1; v += blep(this.ph, dt); v -= blep((this.ph + 0.5) % 1, dt); this.ph += dt; if (this.ph >= 1) this.ph -= 1; return v; }
  seno(f) { const v = Math.sin(TAU * this.ph); this.ph += f / SR; if (this.ph >= 1) this.ph -= 1; return v; }
}

// biquad (RBJ), coeficientes recalculáveis por amostra
class Biq {
  constructor(tipo = 'lp', f = 1000, q = 0.707, g = 0) { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.tipo = tipo; this.set(f, q, g); }
  set(f, q = this.q, g = 0) {
    this.q = q; f = clamp(f, 10, SR * 0.45);
    const w = TAU * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, g / 40);
    let b0, b1, b2, a0, a1, a2;
    switch (this.tipo) {
      case 'hp': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'pk': b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; break;
      default: b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}

/** Envelope por pontos [[t, v], ...] com interpolação exponencial-ish (curva). */
function env(pts) {
  return (t) => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ta, va] = pts[i], [tb, vb] = pts[i + 1];
      if (t < tb) { const u = (t - ta) / (tb - ta || 1); return va + (vb - va) * (pts[i + 1][2] === 'lin' ? u : u * u * (3 - 2 * u)); }
    }
    return pts[pts.length - 1][1];
  };
}
const satura = (x, k = 1) => Math.tanh(x * k) / Math.tanh(k);

// Freeverb (Schroeder-Moorer), estéreo
class Reverb {
  constructor({ sala = 0.86, amortecer = 0.3, largura = 1 } = {}) {
    const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], aps = [556, 441, 341, 225], esp = 23;
    const mk = (d) => ({ b: new Float32Array(d), i: 0, f: 0 });
    this.cL = combs.map(mk); this.cR = combs.map((d) => mk(d + esp));
    this.aL = aps.map(mk); this.aR = aps.map((d) => mk(d + esp));
    this.sala = sala; this.am = amortecer; this.larg = largura;
  }
  proc(xl, xr) {
    const x = (xl + xr) * 0.015;
    let ol = 0, or = 0;
    for (const c of this.cL) { const y = c.b[c.i]; c.f = y * (1 - this.am) + c.f * this.am; c.b[c.i] = x + c.f * this.sala; c.i = (c.i + 1) % c.b.length; ol += y; }
    for (const c of this.cR) { const y = c.b[c.i]; c.f = y * (1 - this.am) + c.f * this.am; c.b[c.i] = x + c.f * this.sala; c.i = (c.i + 1) % c.b.length; or += y; }
    for (const a of this.aL) { const b = a.b[a.i]; const y = -ol + b; a.b[a.i] = ol + b * 0.5; a.i = (a.i + 1) % a.b.length; ol = y; }
    for (const a of this.aR) { const b = a.b[a.i]; const y = -or + b; a.b[a.i] = or + b * 0.5; a.i = (a.i + 1) % a.b.length; or = y; }
    const w1 = this.larg / 2 + 0.5, w2 = (1 - this.larg) / 2;
    return [ol * w1 + or * w2, or * w1 + ol * w2];
  }
  /** Aplica no buffer inteiro: molhado com o ganho dado (seco fica). */
  aplicar(b, molhado = 0.3, pre = 0) {
    const d = Math.round(pre * SR), hL = new Float32Array(d + 1), hR = new Float32Array(d + 1); let hi = 0;
    for (let i = 0; i < b.n; i++) {
      let xl = b.L[i], xr = b.R[i];
      if (d > 0) { const tl = hL[hi], tr = hR[hi]; hL[hi] = xl; hR[hi] = xr; hi = (hi + 1) % (d + 1); xl = tl; xr = tr; }
      const [l, r] = this.proc(xl, xr); b.L[i] += l * molhado; b.R[i] += r * molhado;
    }
  }
}

function normalizar(b, pico = db(-0.5)) {
  let m = 0; for (let i = 0; i < b.n; i++) m = Math.max(m, Math.abs(b.L[i]), Math.abs(b.R[i]));
  const g = m > 0 ? pico / m : 1; for (let i = 0; i < b.n; i++) { b.L[i] *= g; b.R[i] *= g; }
  return b;
}
/** Limitador simples com ataque instantâneo e soltura suave (para a trilha não estourar). */
function limitar(b, teto = db(-1), soltar = 0.08) {
  let g = 1; const k = Math.exp(-1 / (soltar * SR));
  for (let i = 0; i < b.n; i++) {
    const a = Math.max(Math.abs(b.L[i]), Math.abs(b.R[i])), alvo = a > teto ? teto / a : 1;
    g = alvo < g ? alvo : alvo + (g - alvo) * k;
    b.L[i] *= g; b.R[i] *= g;
  }
}
function fadeFim(b, seg) { const n = Math.round(seg * SR); for (let i = 0; i < n; i++) { const k = b.n - n + i; if (k < 0) continue; const g = 1 - i / n; b.L[k] *= g; b.R[k] *= g; } }

function gravarWav(arquivo, b) {
  const n = b.n, dados = Buffer.alloc(44 + n * 4);
  dados.write('RIFF', 0); dados.writeUInt32LE(36 + n * 4, 4); dados.write('WAVE', 8); dados.write('fmt ', 12);
  dados.writeUInt32LE(16, 16); dados.writeUInt16LE(1, 20); dados.writeUInt16LE(2, 22); dados.writeUInt32LE(SR, 24);
  dados.writeUInt32LE(SR * 4, 28); dados.writeUInt16LE(4, 32); dados.writeUInt16LE(16, 34); dados.write('data', 36); dados.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    dados.writeInt16LE(Math.round(clamp(b.L[i], -1, 1) * 32767), 44 + i * 4);
    dados.writeInt16LE(Math.round(clamp(b.R[i], -1, 1) * 32767), 46 + i * 4);
  }
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, dados);
}

// ------------------------------------------------------------------ peças sonoras
/** Clique metálico: ruído curto excitando ressonadores inarmônicos (catraca, encaixe de placa). */
function clique(dur, freqs, decai, seed, brilho = 1) {
  const n = Math.round(dur * SR), out = new Float32Array(n), r = rng(seed);
  const fs_ = freqs.map((f) => { const b = new Biq('bp', f, 30 + r() * 30); return b; });
  for (let i = 0; i < n; i++) {
    const t = i / SR, ex = i < SR * 0.004 ? (r() * 2 - 1) * (1 - i / (SR * 0.004)) : 0;
    let y = 0; fs_.forEach((b, k) => { y += b.run(ex) * Math.exp(-t / (decai * (1 - k * 0.12))); });
    out[i] = y * 6 * brilho + ex * 0.3;
  }
  return out;
}
/** Servo: zumbido de motor com harmônicos, frequência por envelope. */
function servo(dur, f0, f1, seed, aspereza = 0.4) {
  const n = Math.round(dur * SR), out = new Float32Array(n), o = new Osc(), o2 = new Osc(0.3), r = rng(seed), bp = new Biq('bp', 1800, 1.4), hp = new Biq('hp', 300, 0.7);
  for (let i = 0; i < n; i++) {
    const u = i / n, f = f0 * Math.pow(f1 / f0, u * u * (3 - 2 * u)) * (1 + 0.004 * Math.sin(TAU * 31 * i / SR));
    const a = Math.sin(Math.PI * Math.min(1, u * 6)) * (u < 0.85 ? 1 : (1 - u) / 0.15);
    let y = o.quadrada(f) * 0.5 + o2.serra(f * 2.01) * 0.35 + (r() * 2 - 1) * aspereza * 0.3;
    bp.set(f * 3, 1.2); y = bp.run(y) * 1.6 + hp.run(y) * 0.25;
    out[i] = satura(y * a, 1.5) * 0.6;
  }
  return out;
}
/** Pancada grave: seno com queda de afinação (bumbo, pata pesada, taiko). */
function baque(dur, fA, fB, queda, decai, seed, ruido = 0.3, corRuido = 900) {
  const n = Math.round(dur * SR), out = new Float32Array(n), o = new Osc(), r = rng(seed), bp = new Biq('bp', corRuido, 0.9);
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = fB + (fA - fB) * Math.exp(-t / queda);
    const corpo = o.seno(f) * Math.exp(-t / decai);
    const pele = bp.run(r() * 2 - 1) * Math.exp(-t / 0.035) * ruido * 3;
    out[i] = satura(corpo * 1.4 + pele, 1.3);
  }
  return out;
}

/** Voz mecânica (rugido ou rosnado de robô): fonte áspera + formantes + modulação em anel + catracas. */
function vozMecha({ dur, f0, f0pico, fry, formantes, anel, pico = 0.35, seed = 1, catracas = 18, servoF = [420, 980], brilho = 1 }) {
  const b = new Buf(dur + 1.6), r = rng(seed), n = Math.round(dur * SR);
  const o1 = new Osc(), o2 = new Osc(0.21), o3 = new Osc(0.6), oa = new Osc(), sub = new Osc();
  const F = formantes.map(([f, q]) => new Biq('bp', f, q));
  const hp = new Biq('hp', 45, 0.7), lpR = new Biq('lp', 5000, 0.7);
  const ampE = env([[0, 0], [0.06, 1], [pico, 1], [dur * 0.7, 0.75], [dur, 0]]);
  const fE = env([[0, f0 * 0.8], [pico, f0pico], [dur * 0.6, f0 * 1.05], [dur, f0 * 0.7]]);
  const vog = env([[0, 0.6], [pico, 1.15], [dur, 0.75]]); // abre a boca no pico
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = fE(t) * (1 + 0.02 * Math.sin(TAU * 5.3 * t) + 0.012 * (r() - 0.5));
    const raspa = 0.55 + 0.45 * Math.sign(Math.sin(TAU * fry * t + 2 * Math.sin(TAU * fry * 0.37 * t))); // fritura vocal, irregular
    let src = (o1.serra(f) * 0.6 + o2.quadrada(f * 1.005) * 0.35 + o3.serra(f * 0.497) * 0.5) * raspa + (r() * 2 - 1) * 0.35;
    let y = 0; const v = vog(t);
    F.forEach((bq, k) => { bq.set(formantes[k][0] * v, formantes[k][1]); y += bq.run(src) * formantes[k][2]; });
    const metal = y * oa.seno(anel * (1 + 0.15 * Math.sin(TAU * 0.7 * t))); // anel: o timbre de máquina
    y = y * 0.55 + metal * 0.75 + sub.seno(f * 0.5) * 0.35;
    y = satura(hp.run(y) * 2.2, 2.2) * ampE(t);
    L[i] = lpR.run(y) * brilho + y * (1 - brilho);
    R[i] = L[i];
  }
  // leve diferença estéreo (dois atrasos curtos) para ter corpo
  const Rd = new Float32Array(n); const d = Math.round(0.011 * SR); for (let i = 0; i < n; i++) Rd[i] = R[i] * 0.85 + (i >= d ? L[i - d] * 0.25 : 0);
  b.mix(L, 0, 0.9, 0, Rd);
  // servos e catracas por cima: a mandíbula de placas abrindo
  b.mix(servo(Math.min(0.7, dur * 0.4), servoF[0], servoF[1], seed + 7), 0.02, 0.22, -0.3);
  b.mix(servo(Math.min(0.9, dur * 0.5), servoF[1], servoF[0] * 0.8, seed + 9), dur * 0.62, 0.18, 0.3);
  for (let k = 0; k < catracas; k++) {
    const t = pico * 0.4 + (k / catracas) * (dur * 0.55) + r() * 0.03;
    b.mix(clique(0.12, [1800 + r() * 2500, 3200 + r() * 3000, 900 + r() * 700], 0.018, seed * 31 + k, 0.5), t, 0.05 + r() * 0.05, r() * 1.4 - 0.7);
  }
  new Reverb({ sala: 0.8, amortecer: 0.45 }).aplicar(b, 0.22, 0.015);
  return normalizar(b, db(-0.8));
}

/** Transformação: cascata de catracas acelerando, servos subindo e o encaixe final. */
function transformar(seed = 3) {
  const b = new Buf(2.6), r = rng(seed);
  let t = 0.02, passo = 0.11;
  while (t < 1.25) {
    const f = 1200 + r() * 3800;
    b.mix(clique(0.14, [f, f * 1.47, f * 2.21, 600 + r() * 600], 0.02 + r() * 0.02, seed * 7 + Math.round(t * 1000), 0.8), t, 0.35 + r() * 0.2, r() * 1.6 - 0.8);
    t += passo; passo = Math.max(0.028, passo * 0.9);
  }
  b.mix(servo(1.1, 300, 1400, seed + 1, 0.5), 0.05, 0.45, -0.25);
  b.mix(servo(0.9, 520, 2100, seed + 2, 0.5), 0.35, 0.35, 0.3);
  // encaixe final: pancada + chapa ressoando
  b.mix(baque(1.0, 160, 48, 0.05, 0.28, seed + 3, 0.6, 1400), 1.3, 0.9);
  b.mix(clique(1.0, [310, 742, 1188, 1930, 2710], 0.35, seed + 4, 0.7), 1.3, 0.55, 0.1);
  b.mix(servo(0.35, 2400, 700, seed + 5, 0.2), 1.28, 0.25, -0.2);
  new Reverb({ sala: 0.82, amortecer: 0.35 }).aplicar(b, 0.25, 0.01);
  return normalizar(b, db(-1));
}

/** Pata de metal: baque grave + chapa + chiado hidráulico. Variações por semente. */
function pataMetal(seed) {
  const b = new Buf(0.9), r = rng(seed);
  b.mix(baque(0.6, 120 + r() * 30, 38 + r() * 8, 0.03, 0.13, seed, 0.7, 500 + r() * 300), 0, 0.9);
  b.mix(clique(0.5, [280 + r() * 80, 690 + r() * 120, 1310 + r() * 200, 2240 + r() * 300], 0.09, seed + 1, 0.8), 0.003, 0.35);
  const n = Math.round(0.22 * SR), h = new Float32Array(n), hp = new Biq('hp', 3500, 0.8);
  for (let i = 0; i < n; i++) h[i] = hp.run(r() * 2 - 1) * Math.exp(-i / SR / 0.06) * (i < 400 ? i / 400 : 1);
  b.mix(h, 0.03 + r() * 0.02, 0.12, r() - 0.5);
  return normalizar(b, db(-1));
}

/** Carga do feixe: zumbido subindo com vibrato e capacitor apitando. */
function cargaFeixe(seed = 11, dur = 1.1) {
  const b = new Buf(dur + 0.6), n = Math.round(dur * SR), o = new Osc(), o2 = new Osc(0.4), o3 = new Osc(), r = rng(seed);
  const L = new Float32Array(n), bp = new Biq('bp', 2000, 3);
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / SR, f = 180 * Math.pow(14, u * u) * (1 + 0.03 * Math.sin(TAU * (8 + 30 * u) * t));
    const a = Math.min(1, u * 3) * (0.4 + 0.6 * u);
    let y = o.serra(f) * 0.4 + o2.seno(f * 2) * 0.5 + o3.seno(f * 3.01) * 0.25 + (r() * 2 - 1) * 0.15 * u;
    bp.set(f * 2.5, 2.5); y = y * 0.5 + bp.run(y) * 0.8;
    L[i] = satura(y * a * 1.4, 1.6);
  }
  b.mix(L, 0, 0.8);
  new Reverb({ sala: 0.7, amortecer: 0.4 }).aplicar(b, 0.15);
  return normalizar(b, db(-1.5));
}

/** O disparo: estalo, golpe grave e o feixe "TCHUUUUUUM" descendo, largo, distorcido e com cauda longa. */
function feixeTchum(seed = 21) {
  const dur = 2.6, b = new Buf(dur + 2.2), n = Math.round(dur * SR), r = rng(seed);
  // estalo de abertura
  b.mix(baque(0.9, 220, 34, 0.025, 0.32, seed, 1.0, 2600), 0, 1.0);
  const nn = Math.round(0.05 * SR), cr = new Float32Array(nn); for (let i = 0; i < nn; i++) cr[i] = (r() * 2 - 1) * Math.exp(-i / SR / 0.012);
  b.mix(cr, 0, 0.9);
  // feixe: FM com portadora descendo, índice abrindo e fechando, mais coro (3 vozes desafinadas)
  const vozes = [[1, 0], [1.012, -0.6], [0.988, 0.6]];
  for (const [det, pan] of vozes) {
    const oc = new Osc(r()), om = new Osc(r()), os = new Osc(r()), lp = new Biq('lp', 9000, 0.9), L = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR, u = t / dur;
      const fc = (1900 * Math.exp(-t / 0.38) + 150) * det;
      const idx = 4.5 * Math.exp(-t / 0.5) + 0.8;
      const mod = om.seno(fc * 1.5) * idx * fc;
      const s = Math.sin(TAU * oc.ph); oc.ph += (fc + mod) / SR; oc.ph -= Math.floor(oc.ph);
      const a = (t < 0.012 ? t / 0.012 : 1) * Math.pow(1 - u, 1.4) * (1 + 0.25 * Math.sin(TAU * (22 - 14 * u) * t));
      lp.set(9000 * Math.exp(-t / 0.9) + 500, 0.9);
      L[i] = satura(lp.run(s * 0.8 + os.serra(fc * 0.5) * 0.45) * a * 1.8, 2.4);
    }
    b.mix(L, 0.004, 0.55, pan);
  }
  // corpo grave que segura o "UUUM"
  const sub = new Osc(), ns = Math.round(2.2 * SR), S = new Float32Array(ns);
  for (let i = 0; i < ns; i++) { const t = i / SR; S[i] = sub.seno(52 + 40 * Math.exp(-t / 0.2)) * Math.exp(-t / 0.9) * (t < 0.01 ? t / 0.01 : 1); }
  b.mix(S, 0, 0.85);
  // ar sendo rasgado: ruído com banda descendo
  const nr = Math.round(1.8 * SR), Rr = new Float32Array(nr), bp = new Biq('bp', 4000, 1.2);
  for (let i = 0; i < nr; i++) { const t = i / SR; bp.set(5000 * Math.exp(-t / 0.5) + 300, 1.2); Rr[i] = bp.run(r() * 2 - 1) * Math.exp(-t / 0.6) * 1.6; }
  b.mix(Rr, 0.01, 0.4, 0.2);
  new Reverb({ sala: 0.9, amortecer: 0.25, largura: 1 }).aplicar(b, 0.32, 0.02);
  for (let i = 0; i < b.n; i++) { b.L[i] = satura(b.L[i] * 1.6, 1.2); b.R[i] = satura(b.R[i] * 1.6, 1.2); }
  return normalizar(b, db(-0.3));
}

// ------------------------------------------------------------------ trilha
/**
 * Trilha épica: drone grave, ostinato de cordas em semicolcheias, taikos, metais "BRAAM" nos
 * golpes, coro nos clímax, subidas antes dos impactos e um silêncio depois do tiro.
 * cues: { total_s, galope, corredor, portico, pega, rugido, ataque, impacto } em segundos da montagem.
 */
function trilha(cues) {
  const T = cues.total_s + 1.5, b = new Buf(T), bpm = 100, sem = 60 / bpm / 4; // semicolcheia
  const r = rng(77);
  // intensidade por trecho (0..1)
  const I = env([
    [0, 0.22], [2.2, 0.34], [cues.galope - 1.5, 0.42], [cues.galope, 0.55], [cues.portico, 0.72], [cues.pega - 0.5, 0.7], [cues.pega + 0.4, 0.38],
    [cues.rugido - 0.3, 0.55], [cues.rugido, 0.88], [cues.ataque, 0.9], [cues.impacto - 0.05, 1], [cues.impacto + 0.6, 0.15], [T, 0.1],
  ]);
  const tonica = 38; // Ré 1 (D2 = 38)
  // 1. drone: ré grave com quinta, serras filtradas
  {
    const n = b.n, L = new Float32Array(n), R = new Float32Array(n), os = [new Osc(), new Osc(0.3), new Osc(0.6), new Osc(0.1)], lp = new Biq('lp', 200, 0.9), lp2 = new Biq('lp', 200, 0.9), sub = new Osc();
    for (let i = 0; i < n; i++) {
      const t = i / SR, k = I(t), corte = 120 + 600 * k;
      lp.set(corte); lp2.set(corte * 1.1);
      const f = mtof(tonica - 12);
      const a = os[0].serra(f) + os[1].serra(f * 1.007) + os[2].serra(f * 1.5) * 0.6;
      const c = os[3].serra(f * 0.996) + os[1].serra(f * 1.503) * 0.0;
      const s = sub.seno(f) * 0.9;
      const g = (0.25 + 0.5 * k) * (t > cues.impacto && t < cues.impacto + 0.7 ? 0.05 : 1);
      L[i] = (lp.run(a) * 0.3 + s * 0.5) * g; R[i] = (lp2.run(c + a * 0.5) * 0.3 + s * 0.5) * g;
    }
    b.mix(L, 0, 0.5, 0, R);
  }
  // 2. ostinato de cordas (ré menor), de galope até o impacto
  {
    const padrao = [0, 0, 3, 0, 7, 0, 3, 0, 0, 0, 5, 0, 8, 7, 5, 3]; // graus em semitons sobre ré
    const ini = 2.2, fim = cues.impacto;
    let k = 0;
    for (let t = Math.max(0, ini); t < fim; t += sem, k++) {
      const it = I(t); if (it < 0.3) continue;
      if (t < cues.galope && k % 2) continue; // antes do galope, só colcheias: tensão sem pressa
      const nota = tonica + 12 + padrao[k % 16] + (it > 0.85 && k % 2 ? 12 : 0);
      const dur = sem * 0.95, n = Math.round((dur + 0.1) * SR), L = new Float32Array(n), R = new Float32Array(n);
      const vs = [new Osc(r()), new Osc(r()), new Osc(r())], lp = new Biq('lp', 800, 1.1), lp2 = new Biq('lp', 800, 1.1);
      const f = mtof(nota), acento = k % 4 === 0 ? 1.25 : 0.85;
      for (let i = 0; i < n; i++) {
        const tt = i / SR, a = Math.min(1, tt / 0.006) * Math.exp(-tt / (0.09 + 0.06 * it));
        lp.set(500 + 3800 * it * Math.exp(-tt / 0.12)); lp2.set(520 + 3600 * it * Math.exp(-tt / 0.12));
        const x1 = vs[0].serra(f * 0.996) + vs[1].serra(f * 1.004), x2 = vs[2].serra(f) + vs[1].serra(f * 2.002) * 0.3;
        L[i] = lp.run(x1) * a * acento; R[i] = lp2.run(x2) * a * acento;
      }
      b.mix(L, t, 0.11 * (0.5 + it), -0.15, R);
      if (it > 0.75) b.mix(R, t, 0.06, 0.4, L); // dobra em oitava quando cresce
    }
  }
  // 3. taikos
  {
    const taiko = (t, g, seed) => b.mix(baque(1.2, 115, 46, 0.06, 0.45, seed, 0.55, 260), t, g, (rng(seed)() - 0.5) * 0.5);
    const batida = sem * 4;
    // coração lento antes do galope
    for (let t = 0.4; t < cues.galope; t += batida * 2) { taiko(t, 0.35, 900 + Math.round(t * 10)); taiko(t + batida * 0.45, 0.22, 950 + Math.round(t * 10)); }
    // marcha de guerra a partir do galope
    for (let t = cues.galope, k = 0; t < cues.impacto - 0.05; t += batida / 2, k++) {
      const it = I(t); if (t > cues.pega + 0.4 && t < cues.rugido - 1.6) continue; // respira na pega
      const forte = k % 4 === 0, meio = k % 4 === 2;
      if (forte || meio || it > 0.85) taiko(t, (forte ? 0.75 : meio ? 0.5 : 0.35) * (0.6 + 0.5 * it), 1000 + k);
    }
    // rufo antes do impacto
    for (let t = cues.impacto - 1.2, k = 0; t < cues.impacto - 0.05; t += sem * 0.5, k++) taiko(t, 0.18 + 0.5 * (k / 24), 2000 + k);
  }
  // 4. BRAAM: metais graves no rugido, no ataque e no impacto
  {
    const braam = (t, dur, g, corte = 2600) => {
      const n = Math.round((dur + 0.8) * SR), L = new Float32Array(n), R = new Float32Array(n), notas = [tonica - 12, tonica - 5, tonica, tonica + 3, tonica + 7];
      const os = notas.flatMap((m) => [new Osc(r()), new Osc(r())]), lp = new Biq('lp', 300, 1.2), lp2 = new Biq('lp', 300, 1.2);
      for (let i = 0; i < n; i++) {
        const tt = i / SR, a = Math.min(1, tt / 0.03) * (tt < dur ? 1 - 0.35 * tt / dur : Math.max(0, 0.65 - (tt - dur) / 0.8 * 0.65));
        const fc = 140 + corte * Math.exp(-tt / 0.35) + 300 * Math.exp(-tt / 2);
        lp.set(fc, 1.3); lp2.set(fc * 1.05, 1.3);
        let xl = 0, xr = 0; notas.forEach((m, j) => { const f = mtof(m); xl += os[j * 2].serra(f * 0.997); xr += os[j * 2 + 1].serra(f * 1.003); });
        L[i] = satura(lp.run(xl * 0.3) * 2.2, 2) * a; R[i] = satura(lp2.run(xr * 0.3) * 2.2, 2) * a;
      }
      b.mix(L, t, g, -0.2, R);
    };
    braam(cues.rugido, 2.2, 0.75);
    braam(cues.ataque, 1.1, 0.55, 1800);
    braam(cues.impacto, 1.4, 0.95, 3200);
  }
  // 5. coro "aah" nos clímax e no fim
  {
    const coro = (t0, dur, notas, g, ataque = 1.2) => {
      const n = Math.round((dur + 1.5) * SR), L = new Float32Array(n), R = new Float32Array(n);
      const vs = notas.flatMap(() => [new Osc(r()), new Osc(r()), new Osc(r())]);
      const form = [[800, 6, 1], [1150, 7, 0.6], [2900, 9, 0.25]];
      const FL = form.map(([f, q]) => new Biq('bp', f, q)), FR = form.map(([f, q]) => new Biq('bp', f * 1.02, q));
      for (let i = 0; i < n; i++) {
        const tt = i / SR, a = Math.min(1, tt / ataque) * (tt < dur ? 1 : Math.max(0, 1 - (tt - dur) / 1.5));
        let xl = 0, xr = 0;
        notas.forEach((m, j) => { const f = mtof(m) * (1 + 0.006 * Math.sin(TAU * (5 + j * 0.3) * tt + j)); xl += vs[j * 3].serra(f * 0.995) + vs[j * 3 + 1].serra(f * 1.005) * 0.7; xr += vs[j * 3 + 2].serra(f) + vs[j * 3 + 1].serra(f * 1.002) * 0.5; });
        let yl = 0, yr = 0; FL.forEach((bq, k) => { yl += bq.run(xl) * form[k][2]; }); FR.forEach((bq, k) => { yr += bq.run(xr) * form[k][2]; });
        L[i] = yl * a; R[i] = yr * a;
      }
      b.mix(L, t0, g, 0, R);
    };
    coro(cues.rugido + 0.2, cues.ataque - cues.rugido, [tonica + 12, tonica + 15, tonica + 19, tonica + 24], 0.12, 0.9);
    coro(cues.ataque, cues.impacto - cues.ataque, [tonica + 12, tonica + 17, tonica + 20, tonica + 24], 0.15, 0.4);
    coro(cues.impacto + 0.9, Math.max(1.5, T - cues.impacto - 2.2), [tonica + 10, tonica + 14, tonica + 17, tonica + 22], 0.11, 1.6); // fim: si bemol maior, alívio
  }
  // 6. subidas (riser) antes dos golpes e tique-taque de tensão na pega
  {
    const riser = (tFim, dur, g) => {
      const n = Math.round(dur * SR), L = new Float32Array(n), R = new Float32Array(n), bp = new Biq('bp', 300, 2), bp2 = new Biq('bp', 300, 2), o = new Osc();
      for (let i = 0; i < n; i++) { const u = i / n, f = 200 * Math.pow(40, u); bp.set(f, 2.5); bp2.set(f * 1.1, 2.5); const a = u * u; const tom = o.seno(80 * Math.pow(6, u)) * 0.4; L[i] = (bp.run(r() * 2 - 1) * 2 + tom) * a; R[i] = (bp2.run(r() * 2 - 1) * 2 + tom) * a; }
      b.mix(L, tFim - dur, g, 0, R);
    };
    riser(cues.galope, 2.0, 0.22);
    riser(cues.rugido, 2.4, 0.3);
    riser(cues.impacto, 1.8, 0.38);
    for (let t = cues.pega - 0.2; t < cues.rugido - 0.4; t += sem) {
      const k = Math.round((t - cues.pega) / sem);
      b.mix(clique(0.06, [3200, 5100], 0.01, 4000 + k, 0.6), t, k % 4 === 0 ? 0.08 : 0.04, k % 2 ? 0.35 : -0.35);
    }
    // batimento grave na pega
    for (let t = cues.pega + 0.1; t < cues.rugido - 0.2; t += 0.75) { b.mix(baque(0.4, 70, 40, 0.03, 0.12, 5000 + Math.round(t * 10), 0.1), t, 0.35); b.mix(baque(0.4, 65, 38, 0.03, 0.1, 5100 + Math.round(t * 10), 0.1), t + 0.22, 0.25); }
  }
  // 7. impacto: subgrave enorme
  b.mix(baque(3.0, 90, 28, 0.08, 1.1, 6001, 0.8, 180), cues.impacto, 1.0);
  new Reverb({ sala: 0.9, amortecer: 0.3, largura: 1 }).aplicar(b, 0.28, 0.025);
  fadeFim(b, 1.2);
  // compressão: o impacto não pode deixar o resto da trilha baixo
  normalizar(b, 1); limitar(b, db(-8), 0.2); normalizar(b, db(-0.5)); limitar(b, db(-1));
  return b;
}

// ------------------------------------------------------------------ saída
const EFEITOS = [
  { id: 'sintese/rugido_mecha_01', tags: ['tigre', 'rugido', 'robo', 'mecanico', 'transformacao'], gerar: () => vozMecha({ dur: 2.9, f0: 62, f0pico: 92, fry: 27, formantes: [[650, 4, 1], [1080, 5, 0.7], [2500, 7, 0.35], [3600, 9, 0.2]], anel: 170, pico: 0.45, seed: 1, catracas: 22 }) },
  { id: 'sintese/rugido_mecha_02', tags: ['tigre', 'rugido', 'robo', 'mecanico'], gerar: () => vozMecha({ dur: 2.2, f0: 70, f0pico: 105, fry: 31, formantes: [[720, 4, 1], [1200, 5, 0.6], [2700, 7, 0.35]], anel: 230, pico: 0.3, seed: 5, catracas: 14 }) },
  { id: 'sintese/rosnado_mecha_01', tags: ['tigre', 'rosnado', 'robo', 'grave'], gerar: () => vozMecha({ dur: 2.4, f0: 44, f0pico: 52, fry: 19, formantes: [[420, 4, 1], [760, 5, 0.6], [2100, 7, 0.2]], anel: 95, pico: 0.9, seed: 9, catracas: 8, servoF: [260, 520], brilho: 0.6 }) },
  { id: 'sintese/rosnado_mecha_02', tags: ['tigre', 'rosnado', 'robo', 'curto'], gerar: () => vozMecha({ dur: 1.3, f0: 50, f0pico: 64, fry: 23, formantes: [[480, 4, 1], [820, 5, 0.6], [2300, 7, 0.2]], anel: 120, pico: 0.35, seed: 13, catracas: 6, servoF: [300, 600], brilho: 0.7 }) },
  { id: 'sintese/transformar_01', tags: ['transformacao', 'robo', 'catraca', 'servo'], gerar: () => transformar(3) },
  { id: 'sintese/transformar_02', tags: ['transformacao', 'robo', 'catraca', 'servo'], gerar: () => transformar(8) },
  ...[1, 2, 3, 4, 5, 6].map((k) => ({ id: `sintese/pata_metal_0${k}`, tags: ['passo', 'tigre', 'metal', 'pesado', 'robo'], gerar: () => pataMetal(100 + k * 17) })),
  { id: 'sintese/carga_feixe_01', tags: ['arma', 'carga', 'feixe', 'scifi'], gerar: () => cargaFeixe(11) },
  { id: 'sintese/feixe_tchum_01', tags: ['arma', 'disparo', 'feixe', 'laser', 'forte'], gerar: () => feixeTchum(21) },
  { id: 'sintese/feixe_tchum_02', tags: ['arma', 'disparo', 'feixe', 'laser', 'forte'], gerar: () => feixeTchum(34) },
];

function gerarEfeitos() {
  const catArq = path.join(RAIZ, 'sons', 'catalogo.json');
  const cat = JSON.parse(fs.readFileSync(catArq, 'utf8'));
  cat.sons = cat.sons.filter((s) => !s.id.startsWith('sintese/'));
  for (const e of EFEITOS) {
    const t0 = Date.now(), b = e.gerar();
    const rel = `biblioteca/${e.id}.wav`;
    gravarWav(path.join(RAIZ, 'sons', rel), b);
    cat.sons.push({ id: e.id, arquivo: rel, categoria: 'sintese', grupo: e.id.replace(/_\d+$/, ''), tags: e.tags, duracao: +(b.n / SR).toFixed(2), origem: 'Project Zeztz (sintetizado por projetos/showcase/ferramentas/sintetizar-audio.mjs)', licenca: 'CC0 1.0' });
    console.log(`${e.id}  ${(b.n / SR).toFixed(2)} s  ${Date.now() - t0} ms`);
  }
  cat.gerado_em = new Date().toISOString();
  fs.writeFileSync(catArq, JSON.stringify(cat, null, 1));
}

function gerarTrilha() {
  const cues = JSON.parse(fs.readFileSync(path.join(PROJETO, 'audio', 'cues_trilha.json'), 'utf8'));
  const t0 = Date.now(), b = trilha(cues);
  gravarWav(path.join(PROJETO, 'audio', 'trilha_epica.wav'), b);
  console.log(`trilha_epica.wav  ${(b.n / SR).toFixed(1)} s  ${Date.now() - t0} ms  cues ${JSON.stringify(cues)}`);
}

const qual = process.argv[2] || 'tudo';
if (qual === 'tudo' || qual === 'efeitos') gerarEfeitos();
if (qual === 'tudo' || qual === 'trilha') gerarTrilha();
