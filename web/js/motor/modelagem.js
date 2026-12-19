// Primitivas de modelagem orgânica e hard surface para receitas:
//   placa  contorno 2D extrudado com chanfro, curvável (armaduras, painéis, solas, perfis)
//   loft   seções elípticas/quadradas ao longo de uma curva (troncos, mangas, músculos, garras)
//   feixe  fibras em fuso ao longo de uma curva (musculatura exposta)
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { tesselar } from './relevo.js';

const rad = THREE.MathUtils.degToRad;
const catmull = (p0, p1, p2, p3, t) => {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
};
/** Interpola um escalar por índice de seção (mesma parametrização uniforme da CatmullRomCurve3). */
function escalar(vals, t) {
  const n = vals.length; if (n === 1) return vals[0];
  const x = t * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i;
  return catmull(vals[Math.max(0, i - 1)], vals[i], vals[i + 1], vals[Math.min(n - 1, i + 2)], f);
}

// ------------------------------------------------------------------ placa
/**
 * { contorno: [[x, y], ...] (m, plano XY), furos: [[[x, y]...]], espessura, chanfro,
 *   curvar: { raio, eixo: "y" | "x" }, curvar2: {...}, quina: graus (vinco das normais) }
 * A placa fica centrada na espessura (z de -e/2 a +e/2); a face "de fora" é +Z.
 */
export function placa(p) {
  const pts = (p.contorno || [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]]).map(([x, y]) => new THREE.Vector2(x, y));
  const forma = new THREE.Shape(pts);
  for (const f of p.furos || []) forma.holes.push(new THREE.Path(f.map(([x, y]) => new THREE.Vector2(x, y))));
  const e = p.espessura ?? 0.02, ch = Math.min(p.chanfro ?? 0.006, e * 0.45);
  const prof = Math.max(1e-4, e - 2 * ch);
  let g = new THREE.ExtrudeGeometry(forma, { depth: prof, bevelEnabled: ch > 0, bevelThickness: ch, bevelSize: ch, bevelOffset: -ch, bevelSegments: p.segmentos_chanfro ?? 2, curveSegments: 16 });
  g.translate(0, 0, -prof / 2);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-5);
  if (p.curvar || p.curvar2) {
    g = tesselar(g, p.passo_curva ?? 0.03, 30000);
    for (const c of [p.curvar, p.curvar2]) if (c) curvar(g, c);
  }
  g = toCreasedNormals(g.index ? g.toNonIndexed() : g, rad(p.quina ?? 32));
  return g;
}

/** Enrola a geometria num cilindro de raio R (eixo paralelo a Y ou X, centro em z = -R). */
function curvar(g, { raio, eixo = 'y' }) {
  const R = raio, pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (eixo === 'y') { const a = x / R; pos.setXYZ(i, (R + z) * Math.sin(a), y, (R + z) * Math.cos(a) - R); }
    else { const a = y / R; pos.setXYZ(i, x, (R + z) * Math.sin(a), (R + z) * Math.cos(a) - R); }
  }
  pos.needsUpdate = true;
}

// ------------------------------------------------------------------ loft
/** Superfície paramétrica de um loft: ponto(t, θ, afastamento). θ em graus: 0 = lado -X, 90 = direção ref, 180 = +X. */
export function superficieLoft(p) {
  const S = p.secoes || [];
  const cs = S.map((s) => new THREE.Vector3(...s.c));
  const curva = new THREE.CatmullRomCurve3(cs, false, 'catmullrom', 0.5);
  const col = (f, d) => S.map((s) => f(s) ?? d);
  const rl = col((s) => (Array.isArray(s.r) ? s.r[0] : s.r), 0.05), rf = col((s) => (Array.isArray(s.r) ? s.r[1] : s.r), 0.05);
  const qs = col((s) => s.q, 0), gs = col((s) => s.giro, 0), ox = col((s) => s.d?.[0], 0), oy = col((s) => s.d?.[1], 0);
  const ref0 = new THREE.Vector3(...(p.ref || [0, 0, 1])).normalize();
  const quadro = (t) => {
    const c = curva.getPoint(t), tg = curva.getTangent(t).normalize();
    let ref = ref0.clone(); if (Math.abs(ref.dot(tg)) > 0.97) ref = Math.abs(tg.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const lat = new THREE.Vector3().crossVectors(tg, ref).normalize();
    const fr = new THREE.Vector3().crossVectors(lat, tg).normalize();
    return { c, tg, lat, fr, a1: Math.max(1e-4, escalar(rl, t)), a2: Math.max(1e-4, escalar(rf, t)), n: 2 + Math.max(0, escalar(qs, t)) * 8, giro: rad(escalar(gs, t)), dx: escalar(ox, t), dy: escalar(oy, t) };
  };
  const ponto = (Q, th, off = 0) => {
    const a = th + Q.giro, co = Math.cos(a), si = Math.sin(a);
    const u = Math.sign(co) * Math.abs(co) ** (2 / Q.n), v = Math.sign(si) * Math.abs(si) ** (2 / Q.n);
    return Q.c.clone().addScaledVector(Q.lat, u * (Q.a1 + off) + Q.dx).addScaledVector(Q.fr, v * (Q.a2 + off) + Q.dy);
  };
  return { curva, quadro, ponto };
}

/**
 * { secoes: [{ c: [x, y, z], r: [rl, rf] | r, q: 0..1 (0 elipse, 1 quase quadrado), giro: graus, d: [dl, df] }],
 *   ref: [0, 0, 1] (direção de "frente" das seções), segmentos, aneis, tampas }
 * rl = raio lateral, rf = raio na direção ref.
 */
export function loft(p) {
  if ((p.secoes || []).length < 2) return new THREE.SphereGeometry(0.05);
  const { quadro, ponto } = superficieLoft(p);
  const N = p.segmentos ?? 28, A = p.aneis ?? Math.max(16, p.secoes.length * 10);
  const pos = [], idx = [], centros = [];
  for (let j = 0; j <= A; j++) {
    const Q = quadro(j / A); centros.push(Q.c);
    for (let i = 0; i < N; i++) { const P = ponto(Q, (i / N) * Math.PI * 2); pos.push(P.x, P.y, P.z); }
  }
  for (let j = 0; j < A; j++) for (let i = 0; i < N; i++) {
    const a = j * N + i, b = j * N + ((i + 1) % N), c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  if (p.tampas !== false) for (const [j, inv] of [[0, true], [A, false]]) {
    const c = centros[j], k = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + ((i + 1) % N); if (inv) idx.push(k, a, b); else idx.push(k, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ casca
/**
 * Placa de armadura recortada da superfície de um loft (encaixa exatamente no corpo):
 * { secoes, ref, t: [t0, t1] (0..1 ao longo do loft), ang: [θ0, θ1] (graus, ver superficieLoft),
 *   espessura, afastamento (folga sobre a superfície), chanfro (m), facetas: [nt, nθ] (poucas = facetado), quina: graus,
 *   cortes: [c0, c1, c2, c3] recorte diagonal dos cantos (fração 0..0.5) }
 */
export function casca(p) {
  const { quadro, ponto } = superficieLoft(p);
  const [t0, t1] = p.t || [0, 1], [g0, g1] = (p.ang || [60, 120]).map(rad);
  const e = p.espessura ?? 0.025, o = p.afastamento ?? 0.006, ch = p.chanfro ?? Math.min(0.012, e * 0.6);
  const [nt, na] = p.facetas || [6, 6];
  const cortes = p.cortes || [0, 0, 0, 0];
  // comprimento aproximado para converter o chanfro (m) em parâmetro
  const Qm = quadro((t0 + t1) / 2), Lt = quadro(t0).c.distanceTo(quadro(t1).c) || 1e-3;
  const La = Math.abs(g1 - g0) * ((Qm.a1 + Qm.a2) / 2) || 1e-3;
  const dt = Math.min(0.45, ch / Lt) * (t1 - t0), da = Math.min(0.45, ch / La) * (g1 - g0);
  // contorno do recorte no espaço (s, r) ∈ [0,1]² com cantos chanfrados
  const contorno = (enc) => {
    const pts = [], c = cortes.map((x) => Math.max(x, 0.0001));
    const cantos = [[0, 0, c[0]], [1, 0, c[1]], [1, 1, c[2]], [0, 1, c[3]]];
    for (let k = 0; k < 4; k++) {
      const [x, y, cc] = cantos[k], sx = x ? -1 : 1, sy = y ? -1 : 1;
      if (k % 2 === 0) { pts.push([x, y + sy * cc], [x + sx * cc, y]); } else { pts.push([x + sx * cc, y], [x, y + sy * cc]); }
    }
    return pts;
  };
  const camada = (off, encolhe) => (s, r) => {
    const t = t0 + dt * encolhe + (t1 - t0 - 2 * dt * encolhe) * s;
    const g = g0 + da * encolhe + (g1 - g0 - 2 * da * encolhe) * r;
    return ponto(quadro(t), g, off);
  };
  const fora = camada(o + e, 1), dentro = camada(o, 0);
  // grade interna (s, r) recortada pelos cantos: triangula com THREE.ShapeUtils sobre os pontos da grade + contorno
  const borda = contorno().map(([x, y]) => new THREE.Vector2(x, y));
  const internos = [];
  for (let i = 1; i < nt; i++) for (let j = 1; j < na; j++) {
    const v = new THREE.Vector2(i / nt, j / na);
    if (dentroPoligono(v, borda)) internos.push(v);
  }
  // borda refinada (subdivide cada aresta do contorno conforme a faceta)
  const bordaFina = [];
  for (let k = 0; k < borda.length; k++) {
    const a = borda[k], b = borda[(k + 1) % borda.length];
    const n = Math.max(1, Math.round(Math.max(Math.abs(b.x - a.x) * nt, Math.abs(b.y - a.y) * na)));
    for (let m = 0; m < n; m++) bordaFina.push(a.clone().lerp(b, m / n));
  }
  const tris = triangularComPontos(bordaFina, internos);
  const todos = [...bordaFina, ...internos];
  const pos = [];
  const push = (v) => pos.push(v.x, v.y, v.z);
  for (const [a, b, c] of tris) {
    const A = todos[a], B = todos[b], C = todos[c];
    push(fora(A.x, A.y)); push(fora(B.x, B.y)); push(fora(C.x, C.y));
    push(dentro(A.x, A.y)); push(dentro(C.x, C.y)); push(dentro(B.x, B.y));
  }
  for (let k = 0; k < bordaFina.length; k++) {
    const a = bordaFina[k], b = bordaFina[(k + 1) % bordaFina.length];
    const fa = fora(a.x, a.y), fb = fora(b.x, b.y), da_ = dentro(a.x, a.y), db = dentro(b.x, b.y);
    push(fa); push(da_); push(fb); push(fb); push(da_); push(db);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // garante normais para fora: se a face de fora aponta para o eixo, inverte tudo
  g.computeVertexNormals();
  const Pm = fora(0.5, 0.5), Nm = new THREE.Vector3().subVectors(Pm, dentro(0.5, 0.5));
  const tri0 = tris.find(() => true);
  if (tri0) {
    const A = fora(todos[tri0[0]].x, todos[tri0[0]].y), B = fora(todos[tri0[1]].x, todos[tri0[1]].y), C = fora(todos[tri0[2]].x, todos[tri0[2]].y);
    const n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
    if (n.dot(Nm) < 0) { const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } }
  }
  g = toCreasedNormals(mergeVertices(g, 1e-6), rad(p.quina ?? 20));
  return g;
}

function dentroPoligono(v, pts) {
  let d = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > v.y) !== (b.y > v.y) && v.x < ((b.x - a.x) * (v.y - a.y)) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}

/** Triangulação de Delaunay (Bowyer-Watson) dos pontos, mantendo só triângulos dentro do contorno. */
function triangularComPontos(borda, internos) {
  const P = [...borda, ...internos].map((v) => [v.x, v.y]);
  const n = P.length;
  const sup = [[-10, -10], [10, -10], [0.5, 20]];
  const pts = [...P, ...sup];
  let T = [[n, n + 1, n + 2]];
  const circ = (t) => {
    const [ax, ay] = pts[t[0]], [bx, by] = pts[t[1]], [cx, cy] = pts[t[2]];
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
    return [ux, uy, (ax - ux) ** 2 + (ay - uy) ** 2];
  };
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const ruins = [], bons = [];
    for (const t of T) { const [ux, uy, r2] = circ(t); ((x - ux) ** 2 + (y - uy) ** 2 < r2 - 1e-12 ? ruins : bons).push(t); }
    const arestas = new Map();
    for (const t of ruins) for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
      const k = a < b ? a + ',' + b : b + ',' + a;
      arestas.has(k) ? arestas.delete(k) : arestas.set(k, [a, b]);
    }
    T = bons;
    for (const [a, b] of arestas.values()) T.push([a, b, i]);
  }
  const poli = borda;
  const out = [];
  for (const t of T) {
    if (t.some((k) => k >= n)) continue;
    const cx = (pts[t[0]][0] + pts[t[1]][0] + pts[t[2]][0]) / 3, cy = (pts[t[0]][1] + pts[t[1]][1] + pts[t[2]][1]) / 3;
    if (!dentroPoligono(new THREE.Vector2(cx, cy), poli)) continue;
    // orientação anti-horária no espaço (s, r)
    const [ax, ay] = pts[t[0]], [bx, by] = pts[t[1]], [cx2, cy2] = pts[t[2]];
    out.push((bx - ax) * (cy2 - ay) - (by - ay) * (cx2 - ax) > 0 ? t : [t[0], t[2], t[1]]);
  }
  return out;
}

// ------------------------------------------------------------------ feixe de fibras
/**
 * { pontos: [[x, y, z], ...], raio: envelope (m), fibras, raio_fibra, torcao: voltas, pontas: 0..1, semente, ref }
 * Cada fibra é um tubo em fuso: grosso no meio, fino nas pontas, levemente torcido em volta do eixo.
 */
export function feixe(p) {
  const base = new THREE.CatmullRomCurve3((p.pontos || [[0, 0, 0], [0, 0.3, 0]]).map((v) => new THREE.Vector3(...v)));
  let s = (p.semente ?? 3) * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const F = p.fibras ?? 24, R = p.raio ?? 0.06, rf = p.raio_fibra ?? R * 0.22;
  const ref0 = new THREE.Vector3(...(p.ref || [0, 0, 1])).normalize();
  const amostras = 14, geos = [];
  for (let f = 0; f < F; f++) {
    const a0 = rnd() * Math.PI * 2, r0 = Math.sqrt(0.15 + 0.85 * rnd()), tw = (p.torcao ?? 0.15) * Math.PI * 2 * (rnd() * 0.6 + 0.7);
    const pts = [];
    for (let k = 0; k <= amostras; k++) {
      const t = k / amostras, c = base.getPoint(t), tg = base.getTangent(t);
      let ref = ref0.clone(); if (Math.abs(ref.dot(tg)) > 0.97) ref = new THREE.Vector3(1, 0, 0);
      const lat = new THREE.Vector3().crossVectors(tg, ref).normalize(), fr = new THREE.Vector3().crossVectors(lat, tg).normalize();
      const env = (p.pontas ?? 0.25) + (1 - (p.pontas ?? 0.25)) * Math.sin(Math.PI * t) ** 0.7;
      const a = a0 + tw * t, r = r0 * R * env;
      pts.push(c.clone().addScaledVector(lat, Math.cos(a) * r * (p.achatar ?? 1)).addScaledVector(fr, Math.sin(a) * r));
    }
    const cur = new THREE.CatmullRomCurve3(pts);
    const raio = rf * (0.7 + rnd() * 0.6);
    const tb = new THREE.TubeGeometry(cur, 18, raio, 6, false);
    // afina as pontas da fibra (fuso)
    const ps = tb.attributes.position, nAnel = 7;
    for (let k = 0; k <= 18; k++) {
      const t = k / 18, e = 0.35 + 0.65 * Math.sin(Math.PI * t) ** 0.6, c = cur.getPoint(t);
      for (let i = 0; i < nAnel; i++) { const v = k * nAnel + i; ps.setXYZ(v, c.x + (ps.getX(v) - c.x) * e, c.y + (ps.getY(v) - c.y) * e, c.z + (ps.getZ(v) - c.z) * e); }
    }
    tb.deleteAttribute('uv'); tb.computeVertexNormals();
    geos.push(tb);
  }
  return mergeGeometries(geos);
}
