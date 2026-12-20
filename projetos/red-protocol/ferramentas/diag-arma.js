// Diagnóstico da empunhadura: com o shot aberto, mede em alguns quadros a direção do cano (+Z do fuzil),
// a distância da coronha ao ombro direito e das mãos ao fuzil. Uso: Espelho {acao:'ferramenta', valor:'diag-arma'}.
export async function gerar({ THREE, estudio, log }) {
  const cena = estudio.cena, out = [];
  for (const q of [1120, 1160, 1200, 1240, 1300, 1400]) {
    cena.irQuadro(q);
    const rif = cena.instancias.get('rifle').raiz, op = cena.instancias.get('operator');
    rif.updateMatrixWorld(true);
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(rif.getWorldQuaternion(new THREE.Quaternion()));
    const coronha = rif.localToWorld(new THREE.Vector3(0, 0, -0.31));
    const w = (n) => op.ossos.get(n).getWorldPosition(new THREE.Vector3());
    const ombro = w('braco_dir'), maoD = w('mao_dir'), maoE = w('mao_esq'), grip = rif.getWorldPosition(new THREE.Vector3());
    const f = (v) => v.toArray().map((x) => +x.toFixed(2));
    out.push({ q, inclinacao_graus: +(Math.asin(dir.y) * 180 / Math.PI).toFixed(1), dir: f(dir), coronha_ombro_m: +coronha.distanceTo(ombro).toFixed(2), maoD_grip_m: +maoD.distanceTo(grip).toFixed(2), maoE_grip_m: +maoE.distanceTo(grip).toFixed(2), ombro: f(ombro), ombroE: f(w('braco_esq')), maoE: f(maoE), olho_acima_mira_m: +(w('cabeca').y + 0.07 - rif.localToWorld(new THREE.Vector3(0, 0.17, -0.1)).y).toFixed(2), cabeca_a_frente_da_coronha_m: +(w('cabeca').clone().sub(coronha).dot(dir)).toFixed(2), coronha: f(coronha), grip: f(grip) });
  }
  log(JSON.stringify(out));
  return out;
}
