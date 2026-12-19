// Utilidades de modelagem para os geradores de personagem (matemática de posição e orientação).
export const r3 = (v) => v.map((x) => Math.round(x * 10000) / 10000);
export const sub = (a, b) => a.map((x, i) => x - b[i]);
export const add = (...vs) => vs.reduce((a, b) => a.map((x, i) => x + b[i]));
export const mul = (a, k) => a.map((x) => x * k);
export const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const len = (a) => Math.hypot(...a);
export const norm = (a) => mul(a, 1 / (len(a) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const espX = (v) => [-v[0], v[1], v[2]];
const deg = (r) => (r * 180) / Math.PI;

/** Euler XYZ (graus) de uma base ortonormal (colunas x, y, z do objeto no mundo). */
export function eulerBase(xa, ya, za) {
  const m11 = xa[0], m12 = ya[0], m13 = za[0], m22 = ya[1], m23 = za[1], m32 = ya[2], m33 = za[2];
  const y = Math.asin(Math.max(-1, Math.min(1, m13)));
  let x, z;
  if (Math.abs(m13) < 0.9999999) { x = Math.atan2(-m23, m33); z = Math.atan2(-m12, m11); }
  else { x = Math.atan2(m32, m22); z = 0; }
  return r3([deg(x), deg(y), deg(z)]);
}

/** Orientação com +Z do objeto apontando para n e +Y o mais perto possível de "cima". */
export function orientar(n, cima = [0, 1, 0]) {
  const z = norm(n);
  let x = cross(cima, z); if (len(x) < 1e-6) x = cross([0, 0, 1], z);
  x = norm(x); const y = cross(z, x);
  return eulerBase(x, y, z);
}

/** Orientação com +Y do objeto ao longo de d e +Z o mais perto possível de "frente". */
export function alinharY(d, frente = [0, 0, 1]) {
  const y = norm(d);
  let x = cross(y, frente); if (len(x) < 1e-6) x = cross(y, [1, 0, 0]);
  x = norm(x); const z = cross(x, y);
  return eulerBase(x, y, z);
}

/** Espelha uma euler XYZ pelo plano X = 0. */
export const espRot = (r) => (r ? [r[0], -r[1], -r[2]] : r);

/** Contornos 2D prontos (plano XY, centrados). */
export const C2 = {
  ret: (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]],
  /** retângulo com cantos chanfrados (c = tamanho do corte) */
  chanf: (w, h, c) => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]],
  hex: (r, ach = 1) => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2 + Math.PI / 6) * r, Math.sin((i / 6) * Math.PI * 2 + Math.PI / 6) * r * ach]),
  elipse: (rx, ry, n = 28) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * rx, Math.sin((i / n) * Math.PI * 2) * ry]),
  /** trapézio: base inferior wb, superior wt, altura h, deslocamento do topo dx */
  trap: (wb, wt, h, dx = 0) => [[-wb / 2, -h / 2], [wb / 2, -h / 2], [wt / 2 + dx, h / 2], [-wt / 2 + dx, h / 2]],
  /** polígono livre já em lista */
  poli: (pts) => pts,
};

/** Construtor de passos com nomes únicos e espelhamento automático de peças "_esq". */
export function Construtor() {
  const passos = []; let k = 0;
  const nome = (n) => `${n}_${++k}`;
  const p = (o) => { if (!o.nome.includes('#')) o.nome = nome(o.nome); passos.push(o); return o; };
  /** adiciona uma peça e, se lado for informado, a cópia espelhada com o osso trocado */
  const par = (o) => {
    p({ ...o });
    const c = JSON.parse(JSON.stringify(o));
    c.nome = o.nome.replace(/_esq/g, '_dir');
    if (c.osso) c.osso = c.osso.replace(/_esq$/, '_dir');
    if (c.ossos) c.ossos = c.ossos.map((s) => s.replace(/_esq$/, '_dir'));
    if (c.pos) c.pos = espX(c.pos);
    if (c.rot) c.rot = espRot(c.rot);
    if (c.pontos) c.pontos = c.pontos.map(espX);
    if (c.secoes) c.secoes = c.secoes.map((s) => ({ ...s, c: espX(s.c), d: s.d ? [-s.d[0], s.d[1]] : s.d }));
    if (c.ref) c.ref = espX(c.ref);
    if (c.tipo === 'casca' && c.ang) c.ang = [180 - c.ang[1], 180 - c.ang[0]];
    if (c.tipo === 'casca' && c.cortes) c.cortes = [c.cortes[1], c.cortes[0], c.cortes[3], c.cortes[2]];
    // placas: o contorno é desenhado no espaço local; espelhar a rotação já inverte o lado, mas o contorno
    // assimétrico precisa ser espelhado em X para manter a mesma silhueta vista de fora
    if (c.tipo === 'placa' && c.espelhar_contorno !== false) c.contorno = c.contorno.map(([x, y]) => [-x, y]).reverse();
    p(c);
  };
  return { passos, p, par, nome };
}
