// Área Luz: isolamento para testar luz, luzes do rig com overrides, motor do shot e a qualidade
// do path tracing (presets ou próprio: amostras, rebatidas, resolução, fireflies, tempo).
import * as THREE from 'three';
import { h, limpar, secao, campoSlider, campoCor, aviso } from './comum.js';
import { propriedadesLuz, listaOverrides } from './area-animacao.js';
import { ISOLAMENTOS } from '../motor/cena.js';
import { CONFIG_PATH } from '../motor/render.js';
import { clonar } from '../estado.js';
import { adicionarLuz, ICONES } from './cena-edicao.js';

export default {
  id: 'luz', nome: 'Luz', dica: 'Luzes, isolamento do set ou do personagem e qualidade do path tracing',
  montar(ctx) {
    const { estado, cena, motor } = ctx;
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir');
    const presets = Object.entries(estado.manifesto.presets_render || {}).filter(([, p]) => p.motor === 'path');
    const props = h('div'), progresso = h('div.etiqueta', { style: { color: 'var(--texto2)' } }), ovs = h('div');

    function presetAtual() {
      const c = motor.config;
      const p = presets.find(([, v]) => ['amostras', 'rebatidas', 'vidro', 'escala', 'clamp', 'tempo_max_s'].every((k) => v[k] === c[k]));
      return p ? p[0] : 'Próprio';
    }

    async function gravarRender(extra) {
      const n = clonar(estado.shot); n.render = { ...n.render, ...extra }; estado.shot = n;
      await ctx.salvar(estado.shotCaminho, n, 'render do shot');
    }

    function aplicarPreset(nome) {
      const p = estado.manifesto.presets_render[nome];
      const { motor: _m, ...cfg } = p; void _m;
      motor.aplicarConfig(cfg);
      gravarRender({ preset: nome, config: undefined });
      desenhar();
    }

    function estimativa() {
      const c = motor.config;
      // referência medida: ~1 amostra/quadro a 1080p com 5 rebatidas em GPU de 8 GB, por volta de 60 ms
      const ms = 60 * (c.escala ** 2) * (0.5 + c.rebatidas / 10);
      const s = Math.min((c.amostras * ms) / 1000, c.tempo_max_s || Infinity);
      return s;
    }

    function secaoNevoa() {
      const nv = estado.shot?.ambiente?.nevoa || { densidade: 0, cor: '#5a6470' };
      const aplicar = (n) => { cena.cena.fog = n.densidade > 0 ? new THREE.FogExp2(new THREE.Color(n.cor), n.densidade) : null; cena.sujo = true; };
      const gravar = async (campo, v) => { const n = clonar(estado.shot); n.ambiente = { ...n.ambiente, nevoa: { ...nv, ...(n.ambiente?.nevoa || {}), [campo]: v } }; estado.shot = n; aplicar(n.ambiente.nevoa); await ctx.salvar(estado.shotCaminho, n, 'névoa'); };
      return secao('Névoa e atmosfera', null,
        campoSlider({ rotulo: 'Densidade', min: 0, max: 0.3, passo: 0.002, valor: nv.densidade, dica: 'Névoa que engole o fundo e dá profundidade. 0 desliga', aoMudar: (v) => aplicar({ ...nv, densidade: v }), aoSoltar: (v) => gravar('densidade', v) }),
        campoCor({ rotulo: 'Cor', valor: nv.cor, dica: 'Cor da névoa: puxe para a cor da luz principal', aoMudar: (v) => aplicar({ ...nv, cor: v }), aoSoltar: (v) => gravar('cor', v) }));
    }

    function desenhar() {
      const lista = [...cena.luzes.values()];
      const modoShot = estado.shot?.render?.motor || 'raster';
      limpar(esq,
        secao('Isolamento', null, h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' } },
          ISOLAMENTOS.map((i) => h('button.tb', { 'aria-pressed': String(cena.isolar === i.id), dica: i.dica, onclick: () => { cena.definirIsolamento(i.id); motor.mudou({ cena: true }); desenhar(); } }, i.nome)))),
        secao('Adicionar luz', null, h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' } },
          [['ponto', 'Ponto', 'Lâmpada para todos os lados'], ['spot', 'Spot', 'Cone com direção: key, rim, refletor'], ['area', 'Área', 'Painel de luz macia'], ['direcional', 'Sol', 'Luz paralela e distante']].map(([t, n, dc]) =>
            h('button.tb', { dica: dc + '. Entra perto do centro da vista, apontando para ele', style: { justifyContent: 'flex-start', gap: '6px' }, onclick: () => adicionarLuz(ctx, t) }, h('span.icone-menu', { html: ICONES[t] }), n)))),
        secao(`Luzes (${lista.length})`, h('span.etiqueta', { style: { color: 'var(--fraco)' } }, estado.shot?.luz?.rig),
          h('div.arvore', { style: { padding: 0 } }, lista.map((l) => h('div.linha', { style: { gap: '2px' } },
            h('input', { type: 'checkbox', checked: l.def.ligada !== false, 'aria-label': `${l.def.nome} ligada`, dica: 'Liga ou desliga (override do shot)', onchange: (e) => ctx.definirOverride(`luz:${l.def.nome}`, 'ligada', e.target.checked, true) }),
            h('button.no' + (estado.selecao?.nome === l.def.nome ? '.sel' : ''), { onclick: () => cena.selecionar({ tipo: 'luz', nome: l.def.nome }), dica: 'Selecione e arraste o gizmo no viewport' },
              h('i', { style: { width: '10px', height: '10px', borderRadius: '50%', background: l.def.cor, flex: 'none' } }), h('span', l.def.nome), h('span.tipo', l.extra ? `${l.def.tipo} · shot` : l.def.tipo)))))),
        secaoNevoa(),
        secao('Motor deste shot', null,
          h('div.alternador', { role: 'group', 'aria-label': 'Motor do render final' },
            h('button', { 'aria-pressed': String(modoShot === 'raster'), dica: 'Render final por raster: segundos por quadro, sombras e reflexos aproximados', onclick: () => { gravarRender({ motor: 'raster' }); ctx.definirMotor('raster'); desenhar(); } }, 'Raster'),
            h('button', { 'aria-pressed': String(modoShot === 'path'), dica: 'Render final por path tracing: luz física, mais lento', onclick: () => { gravarRender({ motor: 'path' }); ctx.definirMotor('path'); desenhar(); } }, 'Path tracing')),
          h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, 'O botão no topo só troca o preview. Aqui define o que a fila de render usa.')),
        ovs);
      listaOverrides(ctx, ovs);
      const sel = estado.selecao?.tipo === 'luz' ? estado.selecao.nome : null;
      if (sel) propriedadesLuz(ctx, props, sel); else limpar(props, secao('Luz', null, h('p.lbl', { style: { margin: 0 } }, 'Selecione uma luz na lista ou clique no gizmo dela no viewport.')));
      const pa = presetAtual();
      limpar(dir, props,
        secao('Qualidade do path tracing', h('span.etiqueta', { style: { color: 'var(--texto2)' } }, pa),
          !motor.pathDisponivel && h('p.etiqueta.ruim', { style: { margin: 0 } }, 'Sem WebGPU neste navegador: path tracing indisponível.'),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' } },
            presets.map(([n, p]) => h('button.tb.peq', { 'aria-pressed': String(pa === n), dica: `${p.amostras} amostras · ${p.rebatidas} rebatidas · ${Math.round(p.escala * 100)}% · até ${p.tempo_max_s}s`, onclick: () => aplicarPreset(n) }, n)),
            h('button.tb.peq', { 'aria-pressed': String(pa === 'Próprio'), dica: 'Use os controles abaixo para montar o seu' }, 'Próprio')),
          CONFIG_PATH.map((c) => campoSlider({ rotulo: c.nome, valor: motor.config[c.id], min: c.min, max: c.max, passo: c.passo, dica: c.dica,
            aoSoltar: (v) => { motor.aplicarConfig({ [c.id]: v }); gravarRender({ preset: 'Próprio', config: { ...motor.config } }); desenhar(); } })),
          h('div.linha', { dica: 'Remove o ruído no fim com Open Image Denoise (roda na GPU)' }, h('span.rot', 'Denoise'),
            h('input', { type: 'checkbox', checked: motor.config.denoise, 'aria-label': 'Denoise', onchange: async (e) => { await motor.ligarDenoise(e.target.checked).catch((x) => aviso('Denoise: ' + x.message, 'erro')); motor.aplicarConfig(); } })),
          h('div.cartao',
            h('span.etiqueta', { style: { color: 'var(--texto2)' } }, `Estimativa: ~${estimativa() < 1 ? '<1' : Math.round(estimativa())} s por quadro em 1080p nesta GPU`),
            progresso,
            h('button.tb', { dica: 'Liga o path tracing no viewport com esta qualidade', onclick: () => ctx.definirMotor('path') }, 'Ver no viewport'))));
    }

    const off = [
      ctx.ouvir('selecao', desenhar), ctx.ouvir('cena', desenhar), ctx.ouvir('overrides', desenhar), ctx.ouvir('motor', desenhar),
      ctx.ouvir('tique', () => { if (motor.modo === 'path') progresso.textContent = `${motor.amostras} de ${motor.config.amostras} amostras · ${((performance.now() - motor.inicio) / 1000).toFixed(1)} s`; else progresso.textContent = 'Preview em raster'; }),
    ];
    if (estado.shot?.render?.config) motor.aplicarConfig(estado.shot.render.config);
    else if (estado.shot?.render?.preset && estado.manifesto.presets_render?.[estado.shot.render.preset]?.motor === 'path') { const { motor: _m, ...c } = estado.manifesto.presets_render[estado.shot.render.preset]; void _m; motor.aplicarConfig(c); }
    desenhar();
    return { desmontar() { off.forEach((f) => f()); } };
  },
};
