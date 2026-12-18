// Área Biblioteca: assets da série por categoria, prévia isolada, validador e uso por episódio
// (qual shot trava qual versão), para EP01 e EP02 não divergirem.
import { h, limpar, secao, aviso } from './comum.js';
import { validarAsset } from '../motor/validador.js';
import { clonar } from '../estado.js';

const CATEGORIAS = [
  { id: 'personagens', nome: 'Personagens', dica: 'Receitas de personagens com rig' },
  { id: 'cenarios', nome: 'Cenários', dica: 'Sets e ambientes' },
  { id: 'props', nome: 'Props', dica: 'Objetos de cena' },
  { id: 'luzes', nome: 'Rigs de luz', dica: 'Setups de luz reutilizáveis' },
  { id: 'rigs', nome: 'Templates de rig', dica: 'Esqueletos base' },
];

export default {
  id: 'biblioteca', nome: 'Biblioteca', dica: 'Assets versionados da série, validador e uso por episódio',
  montar(ctx) {
    const { estado, cena } = ctx;
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir');
    let cat = 'personagens', ref = null, usos = null;

    const itens = (c) => {
      if (c === 'luzes') return Object.keys(estado.luzes).map((r) => ({ ref: r, d: estado.luzes[r] }));
      if (c === 'rigs') return Object.values(estado.rigs).map((d) => ({ ref: 'rigs/' + d.id, d }));
      return Object.keys(estado.assets).filter((r) => r.startsWith(c + '/')).map((r) => ({ ref: r, d: estado.assets[r] }));
    };

    async function carregarUsos() {
      usos = {};
      await Promise.all(estado.shots.map(async (c) => {
        const s = c === estado.shotCaminho ? estado.shot : await ctx.api.ler(c).catch(() => null);
        if (!s) return;
        for (const a of s.assets || []) (usos[a.ref] ||= []).push({ shot: c, versao: a.versao });
        if (s.luz?.rig) (usos[s.luz.rig] ||= []).push({ shot: c, versao: null });
      }));
      desenhar();
    }

    function desenhar() {
      const lista = itens(cat);
      if (!ref || !lista.some((i) => i.ref === ref)) ref = lista[0]?.ref || null;
      limpar(esq,
        secao('Categorias', null, h('div.arvore', { style: { padding: 0 } }, CATEGORIAS.map((c) => h('button.no' + (c.id === cat ? '.sel' : ''), { dica: c.dica, onclick: () => { cat = c.id; ref = null; desenhar(); previa(); } }, h('span', c.nome), h('span.tipo', String(itens(c.id).length)))))),
        secao(CATEGORIAS.find((c) => c.id === cat).nome, null,
          !lista.length ? h('p.vazio', { style: { padding: 0 } }, 'Vazio. Peça a Claude para criar um asset desta categoria ou crie pela Modelagem.')
            : lista.map(({ ref: r, d }) => h('button.cartao' + (r === ref ? '.sel' : ''), { onclick: () => { ref = r; desenhar(); previa(); }, dica: d.descricao || r },
              h('div.linha', { style: { justifyContent: 'space-between' } }, h('b', { style: { fontWeight: 500 } }, d.id || r), h('span.etiqueta', `v${d.versao ?? 1}`)),
              h('span.lbl', d.descricao ? d.descricao.slice(0, 70) + (d.descricao.length > 70 ? '…' : '') : r)))));
      inspetor();
    }

    function inspetor() {
      if (!ref) return limpar(dir);
      const ehReceita = estado.assets[ref];
      const d = ehReceita || estado.luzes[ref] || estado.rigs[ref.replace('rigs/', '')];
      const u = usos?.[ref] || [];
      const blocos = [secao(d.id || ref, h('span.etiqueta', `v${d.versao ?? 1}`), h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, d.descricao || ''),
        h('span.etiqueta', { style: { color: 'var(--texto2)' } }, `origem: ${d.origem || 'receita'} · ${ref}`))];
      if (ehReceita) {
        const v = validarAsset(d, estado.manifesto, estado.rigs);
        blocos.push(secao('Validador', h('span.etiqueta', { style: { color: v.ok ? 'var(--ok)' : 'var(--ruim)' } }, v.ok ? 'aprovado' : `${v.falhas} falha(s)`),
          v.itens.map((i) => h('div.linha', { style: { alignItems: 'flex-start' }, dica: i.detalhe },
            h('span', { style: { width: '16px', flex: 'none', color: i.nivel === 'ok' ? 'var(--ok)' : i.nivel === 'aviso' ? 'var(--key)' : 'var(--ruim)' } }, i.nivel === 'ok' ? '✓' : '!'),
            h('div', { style: { minWidth: 0 } }, h('div', { style: { fontSize: '12px' } }, i.regra), h('div.etiqueta', { style: { color: 'var(--fraco)', overflowWrap: 'anywhere' } }, i.detalhe))))));
        blocos.push(secao('Ações', null, h('div.linha', { style: { flexWrap: 'wrap' } },
          h('button.tb', { dica: 'Abre a receita na Modelagem', onclick: () => { estado.passoModelagem = { ref }; ctx.trocarArea('modelagem'); } }, 'Abrir na Modelagem'),
          d.tipo === 'personagem' && h('button.tb', { dica: 'Abre o pipeline de ossos', onclick: () => ctx.trocarArea('rig') }, 'Abrir no Rig'),
          h('button.tb', { dica: 'Coloca este asset no shot aberto, na origem', onclick: () => adicionarAoShot(d) }, 'Usar no shot'))));
      }
      blocos.push(secao('Uso por episódio', null,
        usos == null ? h('span.lbl', 'Lendo os shots…') : !u.length ? h('span.lbl', 'Nenhum shot usa este asset ainda.')
          : u.map((x) => {
            const atrasado = x.versao != null && d.versao != null && x.versao < d.versao;
            return h('div.linha', { style: { justifyContent: 'space-between' } },
              h('span.etiqueta', { style: { color: 'var(--texto2)' } }, x.shot.replace('episodios/', '').replace('.json', '')),
              h('span.etiqueta', { style: { color: atrasado ? 'var(--key)' : 'var(--fraco)' } }, x.versao != null ? `trava v${x.versao}` : 'usa'),
              atrasado && h('button.tb.peq', { dica: `Atualiza este shot para a v${d.versao}. Antes, compare os golden frames`, onclick: () => atualizarVersao(x.shot, d.versao) }, `Atualizar para v${d.versao}`));
          })));
      limpar(dir, blocos);
    }

    async function atualizarVersao(caminho, versao) {
      const s = clonar(caminho === estado.shotCaminho ? estado.shot : await ctx.api.ler(caminho));
      s.assets.filter((a) => a.ref === ref).forEach((a) => { a.versao = versao; });
      if (caminho === estado.shotCaminho) estado.shot = s;
      await ctx.salvar(caminho, s, `${ref} → v${versao} em ${caminho}`);
      aviso('Versão atualizada no shot'); carregarUsos();
    }

    async function adicionarAoShot(d) {
      const s = clonar(estado.shot);
      let nome = d.id, k = 2; while (s.assets.some((a) => a.nome === nome)) nome = `${d.id}_${k++}`;
      s.assets.push({ nome, ref, versao: d.versao, pos: [0, 0, 0], rot: [0, 0, 0] });
      estado.shot = s; await ctx.salvar(estado.shotCaminho, s, `adicionar ${nome}`); ctx.montarCena();
      aviso(`${nome} entrou no shot ${s.id}`); carregarUsos();
    }

    function previa() {
      if (ref && estado.assets[ref]) { const i = cena.mostrarPrevia(estado.assets[ref], { rigs: estado.rigs }); cena.enquadrar(i.raiz); }
      else cena.fimPrevia();
      ctx.motor.mudou({ cena: true });
    }

    const offs = [ctx.ouvir('arquivo', () => { desenhar(); carregarUsos(); }), ctx.ouvir('cena', () => previa())];
    desenhar(); previa(); carregarUsos();
    return { desmontar() { offs.forEach((f) => f()); cena.fimPrevia(); ctx.motor.mudou({ cena: true }); } };
  },
};
