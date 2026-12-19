// Gera as LUTs 3D (.cube, 33³) da biblioteca do módulo de VFX em web/luts.
// Cada LUT é uma função cor → cor no espaço de exibição (sRGB 0..1). Qualquer .cube de fora
// (DaVinci, Photoshop, etc.) pode ser posto na mesma pasta ou na pasta luts/ do projeto.
//   node ferramentas/gerar-luts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = path.join(RAIZ, 'web', 'luts');
const N = 33;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const sat = (c, s) => { const l = lum(c); return c.map((x) => l + (x - l) * s); };
const curvaS = (x, k) => { const y = x - 0.5; return clamp(0.5 + y * k / (1 + Math.abs(y) * (k - 1) * 2) * (1 + (k - 1) * 0.0)); };
const contraste = (c, k) => c.map((x) => curvaS(x, k));
const levantar = (c, preto, branco = 1) => c.map((x) => preto + x * (branco - preto));
const tingir = (c, sombra, luz) => { const l = lum(c); const ws = (1 - l) ** 2, wl = l ** 2; return c.map((x, i) => x + sombra[i] * ws + luz[i] * wl); };
const joelho = (c, ini) => c.map((x) => (x < ini ? x : ini + (1 - ini) * (1 - Math.exp(-(x - ini) / (1 - ini) * 1.6)) / (1 - Math.exp(-1.6))));
const paleta = (pts, t) => { for (let i = 0; i < pts.length - 1; i++) { const [ta, ca] = pts[i], [tb, cb] = pts[i + 1]; if (t <= tb) return mix(ca, cb, (t - ta) / (tb - ta)); } return pts[pts.length - 1][1]; };

const LUTS = {
  // câmera corporal: sensor barato, verde-ciano nas sombras, pouca cor, preto levantado e realces estourando
  bodycam: (c) => { c = sat(c, 0.5); c = tingir(c, [-0.03, 0.025, 0.02], [0.02, 0.03, -0.01]); c = contraste(c, 1.35); c = levantar(c, 0.035, 1.0); return joelho(c, 0.82); },
  // drone: limpo, frio e nítido, um pouco menos de saturação
  drone: (c) => { c = sat(c, 0.82); c = tingir(c, [-0.01, 0.0, 0.025], [0.0, 0.01, 0.015]); c = contraste(c, 1.12); return joelho(c, 0.88); },
  // cinema laranja e azul
  filme_quente: (c) => { c = tingir(c, [-0.03, 0.01, 0.05], [0.06, 0.02, -0.04]); c = sat(c, 1.08); c = contraste(c, 1.15); return joelho(c, 0.9); },
  // noite azulada, pretos densos
  noite_azul: (c) => { c = sat(c, 0.6); c = tingir(c, [-0.02, 0.0, 0.06], [-0.02, 0.01, 0.04]); c = contraste(c, 1.2); return c.map((x) => x * 0.92); },
  // fita VHS: cor lavada, quente, pretos cinza
  vhs: (c) => { c = sat(c, 0.72); c = tingir(c, [0.03, 0.0, 0.02], [0.04, 0.02, -0.02]); c = contraste(c, 0.88); return levantar(c, 0.07, 0.94); },
  // bleach bypass: metálico e duro
  bleach: (c) => { const l = lum(c); c = mix(c, [l, l, l], 0.55); return contraste(c, 1.45); },
  // câmera térmica (paleta ferro): a luminância vira temperatura
  termico: (c) => paleta([[0, [0.02, 0.0, 0.08]], [0.25, [0.35, 0.0, 0.55]], [0.5, [0.85, 0.15, 0.2]], [0.75, [1.0, 0.6, 0.0]], [1, [1.0, 1.0, 0.85]]], clamp(lum(c) * 1.1)),
  // visão noturna verde
  visao_noturna: (c) => { const l = clamp(Math.pow(lum(c), 0.6) * 1.4); return [l * 0.35, l, l * 0.3]; },
};

fs.mkdirSync(DESTINO, { recursive: true });
for (const [nome, f] of Object.entries(LUTS)) {
  const linhas = [`TITLE "${nome}"`, '# Project Zeztz, gerado por ferramentas/gerar-luts.mjs (CC0)', `LUT_3D_SIZE ${N}`, 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1'];
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const o = f([r / (N - 1), g / (N - 1), b / (N - 1)]).map((x) => clamp(x).toFixed(5));
    linhas.push(o.join(' '));
  }
  fs.writeFileSync(path.join(DESTINO, `${nome}.cube`), linhas.join('\n') + '\n');
}
fs.writeFileSync(path.join(DESTINO, 'catalogo.json'), JSON.stringify({ luts: Object.keys(LUTS) }, null, 1));
console.log(`${Object.keys(LUTS).length} LUTs em ${DESTINO}`);
