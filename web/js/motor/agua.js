// Lago: espelho de verdade (reflector) com ondulação procedural guiada pelo TEMPO DO SHOT (U.tempo),
// nunca pelo relógio, então o mesmo quadro sai igual no viewport e no render.
//
// Passo de receita:
//   { tipo: "lago", nome, centro: [x, z], raio: [rx, rz] | tamanho: [w, d], nivel: y, semente,
//     cor_raso: "#..", cor_fundo: "#..", transparencia: 0..1, ondas: 0..1, escala_ondas: m, vento: [x, z],
//     margem: m (faixa de água rasa na borda), resolucao: 0.25..1 (do espelho) }
// A forma é uma elipse irregular (ruído na borda) para não parecer piscina.
import * as THREE from 'three';
import {
  Fn, uniform, vec2, vec3, vec4, float, positionWorld, cameraPosition, normalize, dot, max, pow, mix, reflector,
  mx_fractal_noise_float, smoothstep, length, uv, clamp,
} from 'three/tsl';
import { U } from './atmosfera.js';
import { aleatorio } from './natureza.js';

function formaLago(p) {
  const rnd = aleatorio(p.semente ?? 5);
  const [rx, rz] = p.raio || (p.tamanho ? [p.tamanho[0] / 2, p.tamanho[1] / 2] : [20, 13]);
  const n = 96, fase = [rnd() * 6, rnd() * 6, rnd() * 6], pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + 0.08 * Math.sin(a * 2 + fase[0]) + 0.05 * Math.sin(a * 3 + fase[1]) + 0.03 * Math.sin(a * 5 + fase[2]);
    pts.push(new THREE.Vector2(Math.cos(a) * rx * k, Math.sin(a) * rz * k));
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts), 1);
  g.rotateX(-Math.PI / 2);
  // uv = distância relativa à borda (0 no centro, 1 na margem), usada para a água rasa
  const ps = g.attributes.position, uvs = new Float32Array(ps.count * 2);
  for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), z = ps.getZ(i); uvs[i * 2] = Math.min(1, Math.hypot(x / rx, z / rz)); uvs[i * 2 + 1] = 0; }
  // subdivide em leque para a variação ficar suave (ShapeGeometry só liga a borda)
  const cx = new Float32Array((n * 3) * 3), cu = new Float32Array((n * 3) * 2);
  let o = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (const [x, z, r] of [[0, 0, 0], [b.x, b.y, 1], [a.x, a.y, 1]]) { cx[o * 3] = x; cx[o * 3 + 1] = 0; cx[o * 3 + 2] = z; cu[o * 2] = r; cu[o * 2 + 1] = 0; o++; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(cx, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(cu, 2));
  const nr = new Float32Array(cx.length); for (let i = 1; i < nr.length; i += 3) nr[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
  g.dispose();
  return geo;
}

export function lago(p) {
  const geo = formaLago(p);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, fog: true });
  const raso = uniform(new THREE.Color(p.cor_raso || '#3d5a63')), fundo = uniform(new THREE.Color(p.cor_fundo || '#0b1820'));
  const ondas = uniform(p.ondas ?? 0.5), escala = uniform(p.escala_ondas ?? 3.5), transp = uniform(p.transparencia ?? 0.35);
  const vento = uniform(new THREE.Vector2(...(p.vento || [0.6, 0.25])));
  const espelho = reflector({ resolutionScale: p.resolucao ?? 0.5 });
  const altura = Fn(([xz]) => {
    const t = U.tempo;
    const a = mx_fractal_noise_float(vec3(xz.div(escala).add(vento.mul(t).mul(0.35)), t.mul(0.15)), 3, 2.0, 0.5);
    const b = mx_fractal_noise_float(vec3(xz.div(escala.mul(0.27)).sub(vento.mul(t).mul(0.9)), t.mul(0.4).add(7)), 2, 2.0, 0.5);
    return a.add(b.mul(0.35));
  });
  mat.colorNode = Fn(() => {
    const xz = positionWorld.xz, e = float(0.08);
    const h0 = altura(xz), hx = altura(xz.add(vec2(e, 0))), hz = altura(xz.add(vec2(0, e)));
    const n = normalize(vec3(h0.sub(hx).mul(ondas).mul(2.2), 1, h0.sub(hz).mul(ondas).mul(2.2)));
    const olho = normalize(cameraPosition.sub(positionWorld));
    const dist = length(cameraPosition.sub(positionWorld));
    espelho.uvNode = espelho.uvNode.add(n.xz.mul(float(0.02).add(float(1.2).div(dist.add(4)))));
    const cosT = max(dot(olho, n), 0);
    const fresnel = float(0.02).add(float(0.98).mul(pow(float(1).sub(cosT), 5)));
    const borda = uv().x;
    const corpo = mix(fundo, raso, smoothstep(0.55, 1.0, borda));
    // brilho do sol baixo na água
    const refl = n.mul(dot(olho, n).mul(2)).sub(olho);
    const sol = pow(max(dot(normalize(refl), normalize(U.solDir)), 0), 180).mul(U.luzSol).mul(6);
    const cor = mix(corpo, espelho.rgb, clamp(fresnel.add(0.25), 0, 1)).add(vec3(1.0, 0.6, 0.35).mul(sol));
    return vec4(cor, 1);
  })();
  // água rasa na margem deixa ver o fundo; o meio é mais opaco
  mat.opacityNode = Fn(() => mix(float(1).sub(transp.mul(0.4)), float(1).sub(transp), smoothstep(0.7, 1.0, uv().x)))();
  const m = new THREE.Mesh(geo, mat);
  espelho.target.rotateX(-Math.PI / 2); // o plano do espelho é o +Z do alvo: deita para olhar para cima
  m.add(espelho.target);
  m.name = p.nome; m.receiveShadow = true;
  m.position.set(p.centro?.[0] ?? 0, p.nivel ?? 0, p.centro?.[1] ?? 0);
  m.userData = { passo: p.nome, tipo: 'lago', agua: true };
  return m;
}
