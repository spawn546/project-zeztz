// Área Modelagem: o modelo é uma receita de passos. Ligar e desligar passo, ver até um passo,
// reordenar, editar parâmetros, sliders expostos e materiais. Tudo grava na biblioteca.
import { h, limpar, secao, campoSlider, campoVetor, campoCor, aviso } from './comum.js';
import { TIPOS_FORMA, TIPOS_MODIFICADOR } from '../motor/receitas.js';
import { clonar, pegar, colocar } from '../estado.js';

const PADRAO = {
  caixa: { tamanho: [0.3, 0.3, 0.3], pos: [0, 0.5, 0] }, caixa_arredondada: { tamanho: [0.3, 0.3, 0.3], raio: 0.05, pos: [0, 0.5, 0] },
  cilindro: { raio: 0.1, altura: 0.3, pos: [0, 0.5, 0] }, esfera: { raio: 0.1, pos: [0, 0.5, 0] }, capsula: { raio: 0.06, comprimento: 0.2, pos: [0, 0.5, 0] },
  cone: { raio: 0.1, altura: 0.3, pos: [0, 0.5, 0] }, toro: { raio: 0.15, espessura: 0.03, pos: [0, 0.5, 0] },
  tubo: { pontos: [[0, 0.3, 0], [0, 0.6, 0.1], [0, 0.9, 0]], raio: 0.02 }, torno: { pontos: [[0, 0], [0.1, 0.05], [0.08, 0.3], [0, 0.32]], pos: [0, 0, 0] },
  booleana: { alvo: '', operacao: 'subtrair', forma: { tipo: 'caixa', tamanho: [0.1, 0.1, 0.1], pos: [0, 0.5, 0.1] } },
  espelho: { alvos: [], eixo: 'x', trocar: ['_esq', '_dir'] }, array: { alvo: '', quantidade: 3, deslocamento: [0.5, 0, 0] },
};
const DICA_TIPO = {
  caixa: 'Caixa de quinas retas', caixa_arredondada: 'Caixa com bevel: o básico do hard surface', cilindro: 'Cilindro', esfera: 'Esfera', capsula: 'Cápsula: membros e juntas',
  cone: 'Cone', toro: 'Anel', tubo: 'Tubo ao longo de uma curva: cabos, canos, trilhos', torno: 'Perfil girado em volta do eixo Y: vasos, ganchos, garrafas',
  booleana: 'Recorta, soma ou intersecta uma forma num passo anterior', espelho: 'Duplica peças do outro lado, trocando _esq por _dir', array: 'Repete uma peça com deslocamento',
};

export default {
  id: 'modelagem', nome: 'Modelagem', dica: 'Modelos do zero por receita procedural: passos, parâmetros, booleanas, espelho e materiais',
  montar(ctx) {
    const { estado, cena } = ctx;
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir');
    const refs = Object.keys(estado.assets).sort();
    let ref = estado.passoModelagem?.ref || refs.find((r) => estado.assets[r].tipo === 'personagem') || refs[0];
    let sel = 0, ateAqui = false;
    if (estado.passoModelagem?.passo) { const i = estado.assets[ref]?.passos.findIndex((p) => p.nome === estado.passoModelagem.passo); if (i >= 0) sel = i; }
    estado.passoModelagem = null;
    const receita = () => estado.assets[ref];
    const caminho = () => `biblioteca/${ref}.json`;

    async function gravar(n, desc) {
      estado.assets[ref] = n;
      previa();
      await ctx.salvar(caminho(), n, desc);
      desenhar();
    }

    let ultimoInst = null;
    function previa() {
      const r = receita(); if (!r) return;
      ultimoInst = cena.mostrarPrevia(r, { ate: ateAqui ? sel + 1 : undefined, rigs: estado.rigs, comRig: false });
      const p = r.passos[sel];
      if (p && ultimoInst.partes.get(p.nome)) cena.selecionar({ tipo: 'parte', instancia: '__previa', parte: p.nome });
      ctx.motor.mudou({ cena: true });
    }

    function desenhar() {
      const r = receita();
      if (!r) return limpar(esq, h('p.vazio', 'Nenhum asset na biblioteca. Peça a Claude: "crie a receita de um personagem".'));
      const st = ultimoInst?.stats || { triangulos: 0, partes: 0 };
      const erros = ultimoInst?.erros || [];
      const orc = estado.manifesto.orcamentos?.[r.tipo]?.triangulos;
      limpar(esq,
        h('section.sec',
          h('label.lbl', { for: 'mod-asset' }, 'Asset'),
          h('select.campo#mod-asset', { dica: 'Receita aberta para edição', onchange: (e) => { ref = e.target.value; sel = 0; previa(); desenhar(); } },
            refs.map((x) => h('option', { value: x, selected: x === ref }, `${x} · v${estado.assets[x].versao}`))),
          h('div.linha', { style: { justifyContent: 'space-between' } },
            h('span.etiqueta', { style: { color: orc && st.triangulos > orc ? 'var(--ruim)' : 'var(--texto2)' }, dica: orc ? `Orçamento do tipo ${r.tipo}: ${orc.toLocaleString('pt-BR')}` : '' }, `${st.triangulos.toLocaleString('pt-BR')} tris · ${st.partes} peças`),
            h('button.tb.peq', { 'aria-pressed': String(ateAqui), dica: 'Mostra o modelo só até o passo selecionado', onclick: () => { ateAqui = !ateAqui; previa(); desenhar(); } }, 'Ver até aqui'))),
        h('section.sec', h('div.cab', h('h2', `Receita (${r.passos.length} passos)`)),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
            r.passos.map((p, i) => {
              const erro = erros.find((e) => e.passo === i);
              return h('div.no' + (i === sel ? '.sel' : ''), { style: { cursor: 'pointer', opacity: p.desligado ? 0.45 : 1 }, role: 'button', tabindex: 0,
                onclick: () => { sel = i; previa(); desenhar(); }, onkeydown: (e) => { if (e.key === 'Enter') { sel = i; previa(); desenhar(); } }, dica: erro ? `Erro: ${erro.erro}` : DICA_TIPO[p.tipo] },
                h('span.mono', { style: { width: '20px', color: 'var(--fraco)', fontSize: '11px' } }, String(i + 1)),
                h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: erro ? 'var(--ruim)' : '' } }, p.nome),
                h('span.tipo', p.tipo.replace('_', ' ')),
                h('input', { type: 'checkbox', checked: !p.desligado, 'aria-label': `Passo ${p.nome} ligado`, dica: 'Liga ou desliga o passo sem apagar',
                  onclick: (e) => e.stopPropagation(),
                  onchange: (e) => { const n = clonar(r); n.passos[i].desligado = !e.target.checked || undefined; gravar(n, `${e.target.checked ? 'ligar' : 'desligar'} ${p.nome}`); } }));
            })),
          h('div.linha',
            h('button.tb.peq', { dica: 'Sobe o passo (a ordem importa: booleana e espelho usam o que veio antes)', onclick: () => mover(-1) }, '↑'),
            h('button.tb.peq', { dica: 'Desce o passo', onclick: () => mover(1) }, '↓'),
            h('button.tb.peq', { dica: 'Duplica o passo selecionado', onclick: duplicar }, 'Duplicar'),
            h('button.tb.peq', { dica: 'Apaga o passo selecionado (Ctrl+Z desfaz)', onclick: apagar }, 'Apagar')),
          h('div.linha',
            h('select.campo#mod-novo', { 'aria-label': 'Tipo do novo passo', dica: 'Tipo do passo a adicionar', style: { flex: 1 } },
              h('optgroup', { label: 'Formas' }, TIPOS_FORMA.map((t) => h('option', { value: t }, t.replace('_', ' ')))),
              h('optgroup', { label: 'Modificadores' }, TIPOS_MODIFICADOR.map((t) => h('option', { value: t }, t)))),
            h('button.tb.peq', { dica: 'Adiciona depois do passo selecionado', onclick: adicionar }, 'Adicionar'))));
      painelDireito(r);
    }

    function painelDireito(r) {
      const p = r.passos[sel];
      const campos = [];
      if (p) {
        campos.push(h('div.linha', h('span.rot', 'Nome'), h('input.val', { value: p.nome, style: { flex: 1, width: 'auto' }, 'aria-label': 'Nome do passo', onchange: (e) => editar('nome', e.target.value) })));
        for (const [k, v] of Object.entries(p)) {
          if (['nome', 'tipo', 'desligado'].includes(k)) continue;
          if (k === 'material') campos.push(h('div.linha', h('span.rot', 'Material'), h('select.campo', { style: { flex: 1 }, 'aria-label': 'Material', onchange: (e) => editar(k, e.target.value) }, Object.keys(r.materiais || {}).map((m) => h('option', { value: m, selected: m === v }, m)))));
          else if (k === 'operacao') campos.push(h('div.linha', h('span.rot', 'Operação'), h('select.campo', { style: { flex: 1 }, onchange: (e) => editar(k, e.target.value) }, ['subtrair', 'somar', 'intersectar'].map((m) => h('option', { value: m, selected: m === v }, m)))));
          else if (k === 'alvo' && typeof v === 'string') campos.push(h('div.linha', h('span.rot', 'Alvo'), h('select.campo', { style: { flex: 1 }, onchange: (e) => editar(k, e.target.value) }, r.passos.slice(0, sel).filter((x) => !TIPOS_MODIFICADOR.includes(x.tipo)).map((x) => h('option', { value: x.nome, selected: x.nome === v }, x.nome)))));
          else if (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number')) campos.push(campoVetor({ rotulo: k, valor: v, passo: k === 'rot' ? 1 : 0.01, aoMudar: (nv) => editar(k, nv) }));
          else if (typeof v === 'number') campos.push(campoSlider({ rotulo: k, valor: v, min: 0, max: k === 'quantidade' ? 20 : Math.max(1, v * 3), passo: k === 'quantidade' ? 1 : 0.005, aoMudar: (nv) => { const n = clonar(r); n.passos[sel][k] = nv; estado.assets[ref] = n; previa(); }, aoSoltar: (nv) => editar(k, nv) }));
          else if (typeof v === 'string') campos.push(h('div.linha', h('span.rot', k), h('input.val', { value: v, style: { flex: 1, width: 'auto' }, onchange: (e) => editar(k, e.target.value) })));
          else campos.push(h('label.lbl', k), h('textarea.mono', { rows: 3, 'aria-label': k, style: { fontSize: '11px' }, onchange: (e) => { try { editar(k, JSON.parse(e.target.value)); } catch { aviso('JSON inválido em ' + k, 'erro'); } } }, JSON.stringify(v)));
        }
      }
      const expostos = (r.expostos || []).map((x) => {
        const obj = x.material ? r.materiais[x.material] : r.passos.find((s) => s.nome === x.passo);
        if (!obj) return null;
        const v = pegar(obj, x.campo);
        return campoSlider({ rotulo: x.rotulo, valor: v, min: x.min, max: x.max, passo: (x.max - x.min) / 200, unidade: x.unidade, dica: 'Ajuste rápido exposto pela receita',
          aoMudar: (nv) => { const n = clonar(r); colocar(x.material ? n.materiais[x.material] : n.passos.find((s) => s.nome === x.passo), x.campo, nv); estado.assets[ref] = n; previa(); },
          aoSoltar: (nv) => { const n = clonar(r); colocar(x.material ? n.materiais[x.material] : n.passos.find((s) => s.nome === x.passo), x.campo, +nv.toFixed(4)); gravar(n, x.rotulo); } });
      });
      const mats = Object.entries(r.materiais || {}).map(([nome, m]) => h('details', { style: { borderTop: '1px solid var(--borda)', padding: '6px 0' } },
        h('summary', { style: { cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '8px' } }, h('i', { style: { width: '12px', height: '12px', borderRadius: '3px', background: m.cor, display: 'inline-block' } }), nome),
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '6px' } },
          campoCor({ rotulo: 'Cor', valor: m.cor, aoSoltar: (v) => editarMat(nome, 'cor', v) }),
          campoSlider({ rotulo: 'Rugosidade', valor: m.rugosidade ?? 0.5, aoSoltar: (v) => editarMat(nome, 'rugosidade', v) }),
          campoSlider({ rotulo: 'Metálico', valor: m.metalico ?? 0, aoSoltar: (v) => editarMat(nome, 'metalico', v) }),
          campoSlider({ rotulo: 'Verniz', valor: m.verniz ?? 0, aoSoltar: (v) => editarMat(nome, 'verniz', v) }))));
      limpar(dir,
        p && secao(`Passo ${sel + 1}: ${p.tipo.replace('_', ' ')}`, null, h('p.lbl', { style: { margin: 0 } }, DICA_TIPO[p.tipo] || ''), ...campos),
        expostos.filter(Boolean).length && secao('Ajustes rápidos', null, expostos),
        secao(`Materiais (${Object.keys(r.materiais || {}).length})`, h('button.tb.peq', { dica: 'Cria um material novo na receita', onclick: novoMaterial }, 'Novo'), mats),
        secao('Versão', h('span.etiqueta', `v${r.versao}`),
          h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, 'Edições ficam em trabalho. Publique uma versão quando aprovar: shots travados na versão anterior avisam que há atualização.'),
          h('button.tb', { dica: 'Sobe a versão do asset e registra no histórico', onclick: publicar }, `Publicar v${(r.versao || 1) + 1}`)));
    }

    const editar = (k, v) => { const n = clonar(receita()); n.passos[sel][k] = v; gravar(n, `${n.passos[sel].nome}.${k}`); };
    const editarMat = (m, k, v) => { const n = clonar(receita()); n.materiais[m][k] = v; gravar(n, `material ${m}.${k}`); };
    function mover(d) { const n = clonar(receita()); const j = sel + d; if (j < 0 || j >= n.passos.length) return; [n.passos[sel], n.passos[j]] = [n.passos[j], n.passos[sel]]; sel = j; gravar(n, 'reordenar passos'); }
    function duplicar() { const n = clonar(receita()); const c = clonar(n.passos[sel]); c.nome += '_copia'; n.passos.splice(sel + 1, 0, c); sel++; gravar(n, 'duplicar passo'); }
    function apagar() { const n = clonar(receita()); const [x] = n.passos.splice(sel, 1); sel = Math.max(0, sel - 1); gravar(n, `apagar ${x.nome}`); }
    function adicionar() {
      const tipo = document.getElementById('mod-novo').value; const n = clonar(receita());
      const nomes = new Set(n.passos.map((p) => p.nome)); let nome = tipo, k = 2; while (nomes.has(nome)) nome = `${tipo}_${k++}`;
      const p = { nome, tipo, ...clonar(PADRAO[tipo]) };
      if (!TIPOS_MODIFICADOR.includes(tipo)) p.material = Object.keys(n.materiais || {})[0];
      if (tipo === 'booleana' || tipo === 'array') p.alvo = n.passos[sel]?.nome || '';
      if (tipo === 'espelho') p.alvos = [n.passos[sel]?.nome].filter(Boolean);
      n.passos.splice(sel + 1, 0, p); sel++; gravar(n, `adicionar ${nome}`);
    }
    function novoMaterial() { const n = clonar(receita()); n.materiais ||= {}; let k = 1; while (n.materiais['material_' + k]) k++; n.materiais['material_' + k] = { cor: '#9a9ca3', rugosidade: 0.5, metalico: 0 }; gravar(n, 'novo material'); }
    async function publicar() {
      const antiga = clonar(receita());
      const n = clonar(receita()); n.versao = (n.versao || 1) + 1; (n.changelog ||= []).push({ versao: n.versao, em: new Date().toISOString().slice(0, 10), quem: 'você' });
      // congela a versão anterior: shots travados nela continuam iguais
      const v = antiga.versao || 1;
      if (!estado.versoes?.[ref]?.[v]) { await ctx.salvar(`biblioteca/_versoes/${ref}/v${v}.json`, antiga, `congelar ${ref} v${v}`); (estado.versoes[ref] ||= {})[v] = antiga; }
      await ctx.salvar(`biblioteca/_versoes/${ref}/v${n.versao}.json`, n, `congelar ${ref} v${n.versao}`); (estado.versoes[ref] ||= {})[n.versao] = n;
      gravar(n, `publicar v${n.versao}`);
      aviso(`${ref} publicado na v${n.versao}. Shots travados em v${v} continuam iguais até você atualizar na Biblioteca.`, 'ok');
    }

    const offs = [
      ctx.ouvir('arquivo', (c) => { if (c === caminho()) { previa(); desenhar(); } }),
      ctx.ouvir('cena', () => { previa(); desenhar(); }),
      ctx.ouvir('selecao', ({ sel: s }) => { if (s?.instancia === '__previa' && s.parte) { const i = receita().passos.findIndex((p) => p.nome === s.parte || p.nome === ultimoInst?.partes.get(s.parte)?.userData.origem); if (i >= 0 && i !== sel) { sel = i; desenhar(); } } }),
    ];
    previa(); desenhar(); cena.enquadrar(ultimoInst.raiz);
    return { desmontar() { offs.forEach((f) => f()); cena.fimPrevia(); ctx.motor.mudou({ cena: true }); } };
  },
};
