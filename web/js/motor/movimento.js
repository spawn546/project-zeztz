// Validador de movimento: acha estalos (trancos) na animação do shot.
// Para cada osso de cada personagem, e para a câmera do shot, mede quanto ele gira no mundo de um
// quadro para o seguinte; um estalo é quando esse giro muda de repente (aceleração angular):
// |giro(q) - giro(q-1)| acima do limite, em graus por quadro. Pega IK que vira, pé que recua,
// troca de passada brusca e corte de câmera escondido. Dedos e garras ficam de fora (ruído).
import * as THREE from 'three';

const IGNORAR = /dedo|garra/;

/**
 * cena: a Cena do estúdio; de/ate: quadros (padrão: o shot inteiro); limite: graus por quadro.
 * aoProgresso(fracao) é chamado entre lotes; a função cede o navegador a cada lote.
 * Devolve { total, estalos: [{ q, alvo, giro, antes }], porAlvo: [{ alvo, n, pior, q }], quadros: [{ q, n }] }.
 */
export async function medirEstalos(cena, { de, ate, limite = 25, limiteCam = 8, aoProgresso } = {}) {
  const shot = cena.shot; if (!shot) throw new Error('nenhum shot aberto');
  const [a, b] = shot.quadros;
  de = Math.max(a, de ?? a); ate = Math.min(b, ate ?? b);
  const prev = new Map(), giro = new Map(), estalos = [];
  const qw = new THREE.Quaternion();
  const medir = (chave, quat, lim, q) => {
    const p = prev.get(chave);
    if (!p) { prev.set(chave, quat.clone()); return; }
    const ang = (2 * Math.acos(Math.min(1, Math.abs(p.dot(quat)))) * 180) / Math.PI;
    const g = giro.get(chave);
    if (g != null && Math.abs(ang - g) > lim) estalos.push({ q, alvo: chave, giro: Math.round(ang), antes: Math.round(g) });
    giro.set(chave, ang);
    p.copy(quat);
  };
  const LOTE = 12;
  for (let q = de; q <= ate; q++) {
    cena.irQuadro(q);
    for (const [nome, inst] of cena.instancias) {
      if (!inst.ossos) continue;
      for (const [k, o] of inst.ossos) {
        if (IGNORAR.test(k)) continue;
        o.getWorldQuaternion(qw); medir(`${nome}.${k}`, qw, limite, q);
      }
    }
    cena.cameraShot.getWorldQuaternion(qw); medir('câmera', qw, limiteCam, q);
    if ((q - de) % LOTE === LOTE - 1) { aoProgresso?.((q - de) / (ate - de || 1)); await new Promise((r) => setTimeout(r, 0)); }
  }
  const grupos = new Map();
  for (const e of estalos) {
    const g = grupos.get(e.alvo) || { alvo: e.alvo, n: 0, pior: 0, q: e.q };
    g.n++; const salto = Math.abs(e.giro - e.antes); if (salto > g.pior) { g.pior = salto; g.q = e.q; }
    grupos.set(e.alvo, g);
  }
  const porQuadro = new Map(); for (const e of estalos) porQuadro.set(e.q, (porQuadro.get(e.q) || 0) + 1);
  return {
    de, ate, limite, total: estalos.length,
    estalos,
    porAlvo: [...grupos.values()].sort((x, y) => y.n - x.n || y.pior - x.pior),
    quadros: [...porQuadro.entries()].sort((x, y) => y[1] - x[1]).map(([q, n]) => ({ q, n })),
  };
}
