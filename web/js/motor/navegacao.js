// Navegação do viewport (feedback: "não consegui chegar perto do tigre na tela de animação").
//
// O zoom do OrbitControls aproxima de um ALVO fixo e trava ao chegar nele: numa cena grande o alvo
// costuma estar longe do que se quer ver. Aqui a roda aproxima do PONTO SOB O CURSOR (superfície
// real, lida pela profundidade da cena) e o pivô da órbita vai para a profundidade desse ponto sem
// girar a vista. Nunca trava: sem superfície sob o cursor, anda uma fração fixa para a frente.
//
//   roda             aproxima/afasta do ponto sob o cursor (passa através do pivô antigo)
//   duplo clique     voa até a superfície clicada e passa a orbitar em volta dela
//   roda (no voo)    muda a velocidade · a velocidade inicial vem da distância real à cena
//
// A profundidade usa raycast nas peças (sem grama instanciada nem céu) e o terreno pela fórmula
// exata (ray march), porque o terreno tem mais de um milhão de triângulos.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _f = new THREE.Vector3();

export function instalarNavegacao(cena, { sairDaCameraShot = () => {} } = {}) {
  const cam = cena.camera, ctl = cena.controles, tela = cena.canvas;
  ctl.enableZoom = false;
  const ray = new THREE.Raycaster();
  let pegaveis = null, pegaveisChave = '';

  /** Peças que contam para a profundidade (cacheado até a cena mudar). */
  function listaPegaveis() {
    const chave = `${cena.instancias.size}:${[...cena.instancias.keys()].join(',')}:${cena.cena.children.length}`;
    if (pegaveis && chave === pegaveisChave) return pegaveis;
    pegaveis = []; pegaveisChave = chave;
    const fora = (o) => { for (let p = o; p; p = p.parent) if (p.userData?.atmosfera || p.userData?.fundo || p.userData?.terrenoDef) return true; return false; };
    cena.cena.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !fora(o)) pegaveis.push(o); });
    return pegaveis;
  }

  /** Terreno pela fórmula: anda pelo raio até cruzar o chão (passo cresce com a distância). */
  function marcharTerreno(origem, dir, max = 800) {
    if (!cena.solo) return null;
    let t = 0.05, antes = origem.y - cena.solo(origem.x, origem.z);
    if (antes < 0) return null;
    while (t < max) {
      _v.copy(origem).addScaledVector(dir, t);
      const h = _v.y - cena.solo(_v.x, _v.z);
      if (h < 0) {
        // refina por bisseção entre o passo anterior e este
        let a = t - Math.max(0.05, t * 0.04), b = t;
        for (let i = 0; i < 12; i++) { const m = (a + b) / 2; _v.copy(origem).addScaledVector(dir, m); if (_v.y - cena.solo(_v.x, _v.z) < 0) b = m; else a = m; }
        return origem.clone().addScaledVector(dir, b);
      }
      antes = h; t += Math.max(0.05, t * 0.04);
    }
    void antes;
    return null;
  }

  /** Ponto da cena sob a posição de tela (NDC), ou null. */
  function profundidade(ndc) {
    ray.setFromCamera(ndc, cam);
    const visiveis = listaPegaveis().filter((o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; });
    const hit = ray.intersectObjects(visiveis, false)[0];
    const chao = cena.previa ? null : marcharTerreno(ray.ray.origin, ray.ray.direction, hit ? hit.distance : 800);
    if (chao && (!hit || chao.distanceTo(cam.position) < hit.distance)) return chao;
    return hit ? hit.point.clone() : null;
  }
  cena.profundidade = profundidade;

  const ndcDe = (e) => { const r = tela.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };

  // ---------------- roda: zoom até o ponto sob o cursor
  let gesto = null;
  tela.addEventListener('wheel', (e) => {
    if (cena.vooAtivo) return; // o voo usa a roda para a velocidade
    e.preventDefault();
    if (cena.usarCameraShot && !cena.pilotando) sairDaCameraShot();
    const agora = performance.now();
    const m = [e.clientX, e.clientY];
    if (!gesto || agora - gesto.t > 350 || Math.hypot(m[0] - gesto.m[0], m[1] - gesto.m[1]) > 6) {
      const ndc = ndcDe(e);
      const p = profundidade(ndc);
      ray.setFromCamera(ndc, cam);
      gesto = { p, dir: ray.ray.direction.clone(), m };
    }
    gesto.t = agora;
    const passos = THREE.MathUtils.clamp(Math.abs(e.deltaY) / 100, 0.2, 3) * (e.shiftKey ? 0.35 : 1);
    const dentro = e.deltaY < 0;
    cam.getWorldDirection(_f);
    let delta;
    if (gesto.p) {
      const d = cam.position.distanceTo(gesto.p);
      const k = 1 - Math.pow(0.8, passos); // ~20% da distância por clique da roda
      // aproximando, para a 3 cm da superfície; afastando, cresce na mesma proporção
      delta = dentro ? Math.min(d * k, Math.max(0, d - 0.03)) : -d * (1 / (1 - k) - 1);
      _v.copy(gesto.p).sub(cam.position).normalize();
    } else {
      const d = Math.max(cam.position.distanceTo(ctl.target), 2);
      delta = (dentro ? 1 : -1) * d * 0.2 * passos;
      _v.copy(gesto.dir);
    }
    cam.position.addScaledVector(_v, delta);
    // pivô da órbita na profundidade do ponto, sobre o eixo de visão (a vista não gira)
    const prof = gesto.p ? Math.max(0.05, _v.copy(gesto.p).sub(cam.position).dot(_f)) : Math.max(0.5, ctl.target.distanceTo(cam.position));
    ctl.target.copy(cam.position).addScaledVector(_f, prof);
    ctl.update();
    cena.sujo = true;
    // pilotando a câmera do shot: a roda também vira key quando para de girar
    if (cena.pilotando) { clearTimeout(gesto.fim); gesto.fim = setTimeout(() => cena.aoSoltarPiloto?.(), 450); }
  }, { passive: false });

  // ---------------- duplo clique: voa até a superfície e orbita em volta dela
  let anim = null;
  tela.addEventListener('dblclick', (e) => {
    if (cena.vooAtivo || cena.transform.dragging) return;
    if (cena.usarCameraShot && !cena.pilotando) sairDaCameraShot();
    const p = profundidade(ndcDe(e));
    if (!p) return;
    const d0 = cam.position.distanceTo(p);
    const dist = THREE.MathUtils.clamp(d0 * 0.35, 0.8, 6);
    const dir = cam.position.clone().sub(p).normalize();
    const ini = { pos: cam.position.clone(), alvo: ctl.target.clone() }, fim = { pos: p.clone().addScaledVector(dir, dist), alvo: p };
    const t0 = performance.now(); cancelAnimationFrame(anim);
    const passo = (t) => {
      const u = Math.min(1, (t - t0) / 420), s = u * u * (3 - 2 * u);
      cam.position.lerpVectors(ini.pos, fim.pos, s); ctl.target.lerpVectors(ini.alvo, fim.alvo, s);
      ctl.update(); cena.sujo = true;
      if (u < 1) anim = requestAnimationFrame(passo);
    };
    anim = requestAnimationFrame(passo);
  });

  return { profundidade };
}
