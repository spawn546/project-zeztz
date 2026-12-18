// Exporta o shot como GLB com a animação assada quadro a quadro (raízes, ossos e câmera do shot),
// para abrir em qualquer visualizador ou motor sem depender do Estúdio.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

export async function exportarGLB(cena, shot, { animacao = true, fps = 24 } = {}) {
  const raiz = cena.cena;
  const cam = cena.cameraShot;
  const camPai = cam.parent;
  raiz.add(cam);
  const animacoes = [];
  try {
    if (animacao) {
      const [ini, fim] = shot.quadros || [0, 0];
      const alvos = [cam];
      for (const inst of cena.instancias.values()) { alvos.push(inst.raiz); if (inst.ossos) alvos.push(...inst.ossos.values()); }
      const dados = new Map(alvos.map((o) => [o, { p: [], q: [], s: [] }]));
      const tempos = [];
      for (let q = ini; q <= fim; q++) {
        cena.irQuadro(q);
        tempos.push((q - ini) / fps);
        for (const o of alvos) {
          const d = dados.get(o);
          d.p.push(...o.position.toArray()); d.q.push(...o.quaternion.toArray()); d.s.push(...o.scale.toArray());
        }
      }
      const trilhas = [];
      for (const [o, d] of dados) {
        trilhas.push(new THREE.VectorKeyframeTrack(`${o.uuid}.position`, tempos, d.p));
        trilhas.push(new THREE.QuaternionKeyframeTrack(`${o.uuid}.quaternion`, tempos, d.q));
      }
      animacoes.push(new THREE.AnimationClip(`${shot.episodio || 'EP'}_${shot.id}`, -1, trilhas));
    }
    const exp = new GLTFExporter();
    return await exp.parseAsync(raiz, { binary: true, animations: animacoes, onlyVisible: false });
  } finally {
    if (camPai) camPai.add(cam); else raiz.remove(cam);
  }
}
