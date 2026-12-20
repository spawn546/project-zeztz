// Diagnóstico do esqueleto carregado: lista ossos do operador e a posição de mundo de juntas-chave.
export async function gerar({ estudio, log }) {
  const inst = estudio.cena.instancias.get('operator');
  const nomes = [...inst.ossos.keys()];
  const W = (n) => { const b = inst.ossos.get(n); if (!b) return null; const v = b.getWorldPosition(new estudio.THREE.Vector3()); return v.toArray().map((x) => +x.toFixed(3)); };
  log(JSON.stringify({ n: nomes.length, nomes, mao_dir: W('mao_dir'), dedos_dir: W('dedos_dir'), coluna2: W('coluna2') }));
}
