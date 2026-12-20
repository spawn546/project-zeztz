// Passa o fuzil para edição manual: em cada shot do EP01, grava a pose atual do fuzil (calculada pelo
// procedural empunhar) como chaves base de pos/rot a cada 15 quadros e desliga o empunhar.
// As mãos continuam presas ao fuzil (alcancar), então mover o fuzil no gizmo leva as mãos junto.
export async function gerar({ THREE, estudio, api, log }) {
  const e = estudio, cena = e.cena, feitos = [];
  const lista = e.estado.shots.filter((c) => /^episodios\/EP01\/SH0\d0\.json$/.test(c));
  for (const caminho of lista) {
    const shot = await api.ler(caminho); const s = typeof shot === 'string' ? JSON.parse(shot) : shot;
    e.estado.shot = JSON.parse(JSON.stringify(s)); await e.ctx.montarCena?.(); await new Promise((r) => setTimeout(r, 50));
    const [q0, q1] = s.quadros, P = [], R = [];
    for (let q = q0; ; q = Math.min(q + 15, q1)) {
      cena.irQuadro(q);
      const r = cena.instancias.get('rifle').raiz; r.updateMatrixWorld(true);
      const p = r.getWorldPosition(new THREE.Vector3()), eu = new THREE.Euler().setFromQuaternion(r.getWorldQuaternion(new THREE.Quaternion()), 'XYZ');
      P.push({ q, v: p.toArray().map((x) => +x.toFixed(4)), i: 'suave' });
      R.push({ q, v: [eu.x, eu.y, eu.z].map((x) => +THREE.MathUtils.radToDeg(x).toFixed(2)), i: 'suave' });
      if (q === q1) break;
    }
    s.trilhas = (s.trilhas || []).filter((t) => t.alvo !== 'rifle');
    s.trilhas.push({ alvo: 'rifle', prop: 'pos', camada: 'base', keys: P }, { alvo: 'rifle', prop: 'rot', camada: 'base', keys: R });
    for (const p of s.procedurais || []) if (p.tipo === 'empunhar') p.mudo = true;
    s.arma_manual = true;
    await api.escrever(caminho, s); feitos.push(caminho.split('/').pop());
  }
  log('fuzil manual em: ' + feitos.join(', '));
  return feitos;
}
