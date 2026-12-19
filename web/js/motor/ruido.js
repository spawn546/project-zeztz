// Ruído por textura: uma imagem 256² periódica (gradiente de Perlin) gerada uma vez na CPU.
// Substitui mx_noise_float nos materiais repetidos: o ruído procedural entra inteiro no código de
// cada shader (dezenas de instruções por chamada) e era boa parte dos segundos de compilação no
// carregamento. Uma amostra de textura custa uma instrução e o shader fica pequeno.
// Canais: r = 16 células por volta, g = 32, b = 8, a = 4 (para escalas diferentes sem repetir).
import * as THREE from 'three';
import { texture, vec2 } from 'three/tsl';

const TAM = 256;

function perlinPeriodico(P, semente) {
  // gradientes aleatórios numa grade P×P que se repete
  const r = (() => { let s = semente >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();
  const gx = new Float32Array(P * P), gy = new Float32Array(P * P);
  for (let i = 0; i < P * P; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const g = (ix, iy, dx, dy) => { const k = ((iy % P + P) % P) * P + ((ix % P + P) % P); return gx[k] * dx + gy[k] * dy; };
    const n00 = g(x0, y0, fx, fy), n10 = g(x0 + 1, y0, fx - 1, fy), n01 = g(x0, y0 + 1, fx, fy - 1), n11 = g(x0 + 1, y0 + 1, fx - 1, fy - 1);
    const u = fade(fx), v = fade(fy);
    return (n00 + (n10 - n00) * u) + ((n01 + (n11 - n01) * u) - (n00 + (n10 - n00) * u)) * v; // ~[-0.7, 0.7]
  };
}

function criarTextura() {
  const dados = new Uint8Array(TAM * TAM * 4);
  const canais = [[16, 11], [32, 23], [8, 37], [4, 51]].map(([P, s]) => [P, perlinPeriodico(P, s)]);
  for (let y = 0; y < TAM; y++) for (let x = 0; x < TAM; x++) {
    canais.forEach(([P, f], c) => {
      const v = f((x / TAM) * P, (y / TAM) * P) / 0.7; // ≈ [-1, 1]
      dados[(y * TAM + x) * 4 + c] = Math.round(Math.min(1, Math.max(0, v * 0.5 + 0.5)) * 255);
    });
  }
  const t = new THREE.DataTexture(dados, TAM, TAM, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}

export const texRuido = criarTextura();
const CELULAS = { r: 16, g: 32, b: 8, a: 4 };

/**
 * Ruído 2D em [-1, 1] com `freq` células por unidade de coordenada (como mx_noise_float(p * freq)).
 * canal escolhe a grade (a periodicidade some na prática com o deslocamento).
 */
export function ruido2(p, freq = 1, canal = 'r', deslocar = [0, 0]) {
  const n = CELULAS[canal];
  return texture(texRuido, p.mul(freq / n).add(vec2(...deslocar)))[canal].mul(2).sub(1);
}
