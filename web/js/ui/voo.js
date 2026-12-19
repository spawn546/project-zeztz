// Modo voo do viewport: navegação livre estilo jogo, ligada por um botão no canto do viewport (ou V).
//   W A S D   anda para frente, esquerda, trás, direita (na direção para onde olha)
//   Q / E     desce / sobe
//   Shift     4x mais rápido · Alt 4x mais lento
//   arrastar  (botão esquerdo ou direito) olha em volta
//   roda      ajusta a velocidade
//   Esc ou V  sai e devolve a órbita no ponto para onde estava olhando
import * as THREE from 'three';

const TECLAS = new Set(['w', 'a', 's', 'd', 'q', 'e', 'shift', 'alt']);

export function criarVoo({ cena, viewport, aoMudar = () => {}, sairDaCameraShot = () => {} }) {
  const cam = cena.camera, ctl = cena.controles;
  const apertadas = new Set();
  let ativo = false, velocidade = 8, arrastando = false, ultimo = null, tAnterior = 0, distOrbita = 10, acel = 0;
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const v = new THREE.Vector3(), frente = new THREE.Vector3(), direita = new THREE.Vector3();

  const botao = document.createElement('button');
  botao.className = 'vp-voo';
  botao.title = 'Modo voo: WASD anda, Q/E desce/sobe, arraste para olhar, roda muda a velocidade, Shift corre | V';
  viewport.appendChild(botao);
  const hud = document.createElement('div');
  hud.className = 'vp-voo-hud mono'; hud.hidden = true;
  viewport.appendChild(hud);
  const desenhar = () => {
    botao.classList.toggle('ativo', ativo);
    botao.innerHTML = ativo ? '<span class="ic-voo"></span>Sair do voo' : '<span class="ic-voo"></span>Voar (WASD)';
    hud.hidden = !ativo;
    hud.textContent = `voo · ${velocidade.toFixed(velocidade < 10 ? 1 : 0)} m/s · WASD Q/E · arraste para olhar · roda: velocidade · Esc sai`;
  };

  function ligar() {
    if (ativo) return;
    sairDaCameraShot();
    ativo = true;
    distOrbita = cam.position.distanceTo(ctl.target) || 10;
    // velocidade inicial pela distância REAL até o que está no centro da tela (não pelo alvo da órbita,
    // que pode estar a 100 m): perto de um personagem anda devagar, num plano aberto anda rápido
    const p = cena.profundidade?.(new THREE.Vector2(0, 0));
    const d = p ? cam.position.distanceTo(p) : distOrbita;
    velocidade = THREE.MathUtils.clamp(d * 0.5, 0.4, 60);
    cena.vooAtivo = true; acel = 0;
    ctl.enabled = false;
    euler.setFromQuaternion(cam.quaternion);
    tAnterior = performance.now();
    requestAnimationFrame(passo);
    desenhar(); aoMudar(true);
  }
  function desligar() {
    if (!ativo) return;
    ativo = false; apertadas.clear(); arrastando = false; cena.vooAtivo = false;
    cam.getWorldDirection(frente);
    ctl.target.copy(cam.position).addScaledVector(frente, Math.min(distOrbita, 50));
    ctl.enabled = true; ctl.update();
    cena.sujo = true;
    desenhar(); aoMudar(false);
  }
  const alternar = () => (ativo ? desligar() : ligar());

  function passo(t) {
    if (!ativo) return;
    requestAnimationFrame(passo);
    const dt = Math.min((t - tAnterior) / 1000, 0.1); tAnterior = t;
    v.set(0, 0, 0);
    cam.getWorldDirection(frente);
    direita.crossVectors(frente, cam.up).normalize();
    if (apertadas.has('w')) v.add(frente);
    if (apertadas.has('s')) v.sub(frente);
    if (apertadas.has('d')) v.add(direita);
    if (apertadas.has('a')) v.sub(direita);
    if (apertadas.has('e')) v.y += 1;
    if (apertadas.has('q')) v.y -= 1;
    if (v.lengthSq() === 0) { acel = 0; return; }
    // arranque suave: 0 a 100% em ~0,35 s (toque curto = ajuste fino, segurar = cruzeiro)
    acel = Math.min(1, acel + dt / 0.35);
    const mult = (apertadas.has('shift') ? 4 : apertadas.has('alt') ? 0.25 : 1) * (0.15 + 0.85 * acel * acel);
    cam.position.addScaledVector(v.normalize(), velocidade * mult * dt);
    cam.updateMatrixWorld();
    cena.sujo = true;
  }

  // teclado em captura: no voo, WASD/QE não chegam aos atalhos (S escala, etc.)
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const k = e.key.toLowerCase();
    if (k === 'v' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopImmediatePropagation(); alternar(); return; }
    if (!ativo) return;
    if (k === 'escape') { e.preventDefault(); e.stopImmediatePropagation(); desligar(); return; }
    if (TECLAS.has(k) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopImmediatePropagation(); apertadas.add(k); }
  }, true);
  addEventListener('keyup', (e) => { apertadas.delete(e.key.toLowerCase()); }, true);
  addEventListener('blur', () => apertadas.clear());

  const tela = cena.canvas;
  tela.addEventListener('pointerdown', (e) => {
    if (!ativo) return;
    arrastando = true; ultimo = [e.clientX, e.clientY];
    tela.setPointerCapture(e.pointerId);
  });
  tela.addEventListener('pointermove', (e) => {
    if (!ativo || !arrastando) return;
    const dx = e.clientX - ultimo[0], dy = e.clientY - ultimo[1]; ultimo = [e.clientX, e.clientY];
    euler.setFromQuaternion(cam.quaternion);
    euler.y -= dx * 0.0035; euler.x -= dy * 0.0035;
    euler.x = THREE.MathUtils.clamp(euler.x, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
    cam.quaternion.setFromEuler(euler); cam.updateMatrixWorld();
    cena.sujo = true;
  });
  const soltar = () => { arrastando = false; };
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', soltar);
  tela.addEventListener('contextmenu', (e) => { if (ativo) e.preventDefault(); });
  tela.addEventListener('wheel', (e) => {
    if (!ativo) return;
    e.preventDefault(); e.stopImmediatePropagation();
    velocidade = THREE.MathUtils.clamp(velocidade * (e.deltaY < 0 ? 1.25 : 0.8), 0.2, 400);
    desenhar();
  }, { capture: true, passive: false });

  botao.addEventListener('click', (e) => { e.stopPropagation(); alternar(); botao.blur(); });
  desenhar();
  return { ligar, desligar, alternar, get ativo() { return ativo; } };
}
