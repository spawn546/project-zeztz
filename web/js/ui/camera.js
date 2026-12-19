// Painel da câmera do shot, por cima do viewport: olhar pela câmera, pilotar (mover a câmera
// vendo por ela, cada soltura vira key), lente, abertura, foco, profundidade de campo e moldura
// do quadro final com terços.
import { h, limpar, campoSlider, aviso } from './comum.js';
import { clonar } from '../estado.js';

const ABERTURAS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16];
const LENTES = [18, 24, 35, 50, 85, 135];

export function montarPainelCamera(ctx) {
  const { estado, cena } = ctx;
  const vp = document.getElementById('viewport');
  let p = document.getElementById('painel-camera');
  const ativo = cena.usarCameraShot || cena.pilotando;
  if (!ativo) { p?.remove(); atualizarMoldura(ctx); return; }
  if (!p) { p = h('div.painel-camera#painel-camera', { role: 'region', 'aria-label': 'Câmera do shot' }); vp.append(p); }
  const cam = estado.shot?.camera || {};
  const gravar = async (campo, valor, desc) => {
    const n = clonar(estado.shot); n.camera = { ...n.camera, [campo]: valor }; estado.shot = n; cena.shot = n;
    cena.sujo = true; await ctx.salvar(estado.shotCaminho, n, desc); desenhar();
  };
  const ao = (campo) => (v) => { estado.shot.camera = { ...estado.shot.camera, [campo]: v }; cena.shot = estado.shot; if (campo === 'lente_mm') cena.definirLente(v); cena.sujo = true; info(); };
  const infoEl = h('div.cam-info.mono');
  function info() {
    const d = cena.parametrosDof(estado.shot.camera || {});
    const fmtm = (x) => (Number.isFinite(x) ? `${x.toFixed(x < 10 ? 2 : 1)} m` : '∞');
    infoEl.textContent = estado.shot.camera?.dof ? `nítido de ${fmtm(d.perto)} a ${fmtm(d.longe)}` : 'profundidade de campo desligada: tudo nítido';
  }
  function desenhar() {
    const c = estado.shot?.camera || {};
    limpar(p,
      h('div.cam-topo',
        h('b', 'Câmera do shot'),
        h('div.alternador', { role: 'group', 'aria-label': 'Modo da câmera' },
          h('button', { 'aria-pressed': String(!cena.pilotando), dica: 'Só olhar pela câmera. Mexer no viewport não muda nada', onclick: () => { cena.pilotar(false); cena.usarCameraShot = true; cena.controles.enabled = false; ctx.atualizarBarra(); desenhar(); atualizarMoldura(ctx); } }, 'Olhar'),
          h('button', { 'aria-pressed': String(!!cena.pilotando), dica: 'Mover a câmera vendo por ela: girar (botão esquerdo), deslocar (direito), aproximar (roda). Ao soltar, grava key no quadro atual', onclick: () => { cena.pilotar(true); ctx.atualizarBarra(); desenhar(); atualizarMoldura(ctx); } }, 'Pilotar')),
        h('button.olho', { 'aria-label': 'Sair da câmera', dica: 'Voltar para a câmera de trabalho | C', onclick: () => ctx.alternarCameraShot(false) }, '✕')),
      cena.pilotando && h('p.cam-dica', 'Arraste no viewport para enquadrar. Cada vez que solta, vira key no quadro ', h('b', String(estado.quadro)), '.'),
      campoSlider({ rotulo: 'Lente', unidade: 'mm', min: 12, max: 200, passo: 1, valor: c.lente_mm || 50, dica: 'Distância focal: menor abre o campo e exagera a perspectiva, maior fecha e achata', aoMudar: ao('lente_mm'), aoSoltar: (v) => gravar('lente_mm', v, 'lente') }),
      h('div.chips', LENTES.map((mm) => h('button.chip', { 'aria-pressed': String((c.lente_mm || 50) === mm), dica: `Lente ${mm} mm`, onclick: () => { cena.definirLente(mm); gravar('lente_mm', mm, 'lente'); } }, mm))),
      h('div.linha', h('span.rot', { dica: 'Desfoca o que está fora da distância de foco, como numa câmera real' }, 'Profundidade de campo'),
        h('input', { type: 'checkbox', checked: !!c.dof, 'aria-label': 'Profundidade de campo', onchange: (e) => gravar('dof', e.target.checked, e.target.checked ? 'ligar profundidade de campo' : 'desligar profundidade de campo') })),
      h('div.linha', h('span.rot', { dica: 'Abertura do diafragma: f/1.4 desfoca muito o fundo, f/16 deixa quase tudo nítido' }, 'Abertura'),
        h('div.chips', ABERTURAS.map((n) => h('button.chip', { 'aria-pressed': String((c.abertura || 4) === n), disabled: !c.dof, onclick: () => gravar('abertura', n, `abertura f/${n}`) }, `f/${n}`)))),
      campoSlider({ rotulo: 'Foco', unidade: 'm', min: 0.2, max: 30, passo: 0.05, valor: c.foco_m || 4, dica: 'Distância até o plano nítido', aoMudar: ao('foco_m'), aoSoltar: (v) => gravar('foco_m', v, 'foco') }),
      h('div.linha', { style: { gap: '6px' } },
        h('button.tb', { dica: 'Clique num ponto do viewport e o foco vai para ele', onclick: () => focarNoClique(ctx, desenhar) }, 'Focar no clique'),
        h('button.tb', { dica: 'Põe o foco no objeto selecionado', onclick: () => focarSelecao(ctx, gravar) }, 'Focar na seleção')),
      infoEl,
      h('div.linha', { style: { gap: '6px' } },
        h('button.tb', { dica: 'Grava a posição atual da câmera como key neste quadro', onclick: async () => { if (!cena.pilotando) cena.pilotar(true); await ctx.gravarCamera('key câmera'); aviso(`Key de câmera no quadro ${estado.quadro}`, 'ok'); desenhar(); } }, 'Key aqui'),
        h('label.linha', { style: { gap: '4px', height: 'auto' }, dica: 'Linhas dos terços e área segura no quadro' }, h('input', { type: 'checkbox', checked: localStorage.getItem('estudio.tercos') !== '0', onchange: (e) => { localStorage.setItem('estudio.tercos', e.target.checked ? '1' : '0'); atualizarMoldura(ctx); } }), 'Terços')));
    info();
  }
  desenhar();
  atualizarMoldura(ctx);
}

function focarNoClique(ctx, depois) {
  const { cena, estado } = ctx;
  aviso('Clique no ponto que deve ficar nítido');
  document.getElementById('viewport').classList.add('mira');
  cena.aoClicarPincel = (raio) => {
    cena.aoClicarPincel = null;
    document.getElementById('viewport').classList.remove('mira');
    const vis = []; cena.cena.traverseVisible((o) => { if (o.isMesh) vis.push(o); });
    const hit = raio.intersectObjects(vis, false)[0];
    if (!hit) { aviso('Nada ali para focar'); return true; }
    const d = +hit.point.distanceTo(cena.cameraAtiva.position).toFixed(2);
    const n = clonar(estado.shot); n.camera = { ...n.camera, foco_m: d, dof: true }; estado.shot = n; cena.shot = n; cena.sujo = true;
    ctx.salvar(estado.shotCaminho, n, `foco ${d} m`).then(depois);
    aviso(`Foco em ${d} m`, 'ok');
    return true;
  };
}

function focarSelecao(ctx, gravar) {
  const o = ctx.cena.objetoSelecionado();
  if (!o) return aviso('Selecione um objeto primeiro');
  const p = o.getWorldPosition(new ctx.cena.camera.position.constructor());
  gravar('foco_m', +p.distanceTo(ctx.cena.cameraAtiva.position).toFixed(2), 'foco na seleção');
}

/** Moldura 16:9 do quadro final, com terços, desenhada por cima do viewport. */
export function atualizarMoldura(ctx) {
  const { cena } = ctx;
  const vp = document.getElementById('viewport');
  let m = document.getElementById('moldura-camera');
  if (!(cena.usarCameraShot || cena.pilotando)) { m?.remove(); return; }
  if (!m) { m = h('div.moldura#moldura-camera', { 'aria-hidden': 'true' }); vp.append(m); }
  const W = vp.clientWidth, H = vp.clientHeight, asp = cena.proporcao || 16 / 9;
  // a captura final usa o mesmo fov vertical; com o viewport mais largo que 16:9 o quadro fica no centro
  let w = W, hh = W / asp; if (hh > H) { hh = H; w = H * asp; }
  Object.assign(m.style, { left: (W - w) / 2 + 'px', top: (H - hh) / 2 + 'px', width: w + 'px', height: hh + 'px' });
  m.classList.toggle('tercos', localStorage.getItem('estudio.tercos') !== '0');
  m.classList.toggle('pilotando', !!cena.pilotando);
}
