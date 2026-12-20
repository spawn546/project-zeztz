// Libera o esqueleto dos braços para pose manual: nos shots com o Operator parado (SH030, SH040), grava a pose
// atual dos braços (resolvida pelo IK) como chaves base a cada 15 quadros e desliga o IK automático (alcancar).
// Depois disso girar um osso (R) com chave (K) fica; nada puxa de volta. SH050 (caminhada) fica no procedural.
const OSSOS = ['ombro_dir', 'braco_dir', 'antebraco_dir', 'mao_dir', 'ombro_esq', 'braco_esq', 'antebraco_esq', 'mao_esq'];
export async function gerar({ THREE, estudio, api, log, shots = ['SH030', 'SH040'] }) {
  const e = estudio, cena = e.cena, feitos = [];
  for (const id of shots) {
    const caminho = `episodios/EP01/${id}.json`;
    const x = await api.ler(caminho); const s = typeof x === 'string' ? JSON.parse(x) : x;
    e.estado.shot = JSON.parse(JSON.stringify(s)); await e.ctx.montarCena?.(); await new Promise((r) => setTimeout(r, 50));
    const [q0, q1] = s.quadros, K = Object.fromEntries(OSSOS.map((o) => [o, []]));
    for (let q = q0; ; q = Math.min(q + 15, q1)) {
      cena.irQuadro(q);
      const op = cena.instancias.get('operator');
      for (const o of OSSOS) { const b = op.ossos.get(o); if (b) K[o].push({ q, v: [b.rotation.x, b.rotation.y, b.rotation.z].map((r) => +THREE.MathUtils.radToDeg(r).toFixed(2)), i: 'suave' }); }
      if (q === q1) break;
    }
    s.trilhas = (s.trilhas || []).filter((t) => !OSSOS.some((o) => t.alvo === `operator.${o}` && t.camada === 'base'));
    for (const o of OSSOS) if (K[o].length) s.trilhas.push({ alvo: `operator.${o}`, prop: 'rot', camada: 'base', keys: K[o] });
    for (const p of s.procedurais || []) if (p.tipo === 'alcancar' && p.alvo === 'operator') p.mudo = true;
    s.bracos_manuais = true;
    await api.escrever(caminho, s); feitos.push(id);
  }
  log('braços manuais em: ' + feitos.join(', '));
  return feitos;
}
