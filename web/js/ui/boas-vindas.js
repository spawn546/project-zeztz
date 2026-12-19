// Tela de boas-vindas: mostra os projetos da pasta projetos/ (capa, formato, shots, última mudança)
// e abre o escolhido. Aparece ao abrir o estúdio numa aba nova (antes de carregar a cena, então
// trocar de projeto aqui não custa nada) e pelo logo do topo (aí a troca recarrega a página).
import { h, limpar } from './comum.js';

const quando = (s) => {
  if (!s) return '';
  const d = (Date.now() / 1000 - s) / 86400;
  if (d < 1 / 24) return 'agora há pouco';
  if (d < 1) return `há ${Math.round(d * 24)} h`;
  if (d < 2) return 'ontem';
  if (d < 30) return `há ${Math.round(d)} dias`;
  return new Date(s * 1000).toLocaleDateString('pt-BR');
};
const formato = (r) => {
  if (!Array.isArray(r)) return '';
  const [w, h2] = r; return `${w}×${h2} · ${w < h2 ? 'vertical' : w === h2 ? 'quadrado' : 'horizontal'}`;
};

/** Mostra a tela e resolve com a pasta escolhida ({ pasta, trocou }). */
export function abrirBoasVindas({ antesDeCarregar = false } = {}) {
  return new Promise((resolver) => {
    const raiz = h('div.bv', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bv-titulo' });
    document.body.append(raiz);
    let dados = null, criando = false, erro = '';

    const fechar = (r) => { raiz.remove(); removeEventListener('keydown', tecla); resolver(r); };
    const tecla = (e) => { if (e.key === 'Escape' && !antesDeCarregar) fechar({ pasta: dados?.aberto, trocou: false }); };
    addEventListener('keydown', tecla);

    async function abrir(p) {
      if (p.pasta === dados.aberto) return fechar({ pasta: p.pasta, trocou: false });
      const r = await fetch('/api/projetos/abrir', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pasta: p.pasta }) }).then((x) => x.json());
      if (r.erro) { erro = r.erro; return desenhar(); }
      localStorage.removeItem('estudio.shot');
      fechar({ pasta: p.pasta, trocou: true });
    }

    async function criar(form) {
      const f = new FormData(form);
      const r = await fetch('/api/projetos/novo', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nome: f.get('nome'), vertical: f.get('formato') === 'vertical', fps: +f.get('fps') }) }).then((x) => x.json());
      if (r.erro) { erro = r.erro; return desenhar(); }
      await carregar();
      abrir({ pasta: r.pasta });
    }

    function cartao(p) {
      const capa = p.capa ? `/api/projetos/capa?pasta=${encodeURIComponent(p.pasta)}&arquivo=${encodeURIComponent(p.capa)}` : null;
      const vertical = Array.isArray(p.resolucao) && p.resolucao[0] < p.resolucao[1];
      return h('button.bv-cartao' + (p.aberto ? '.aberto' : ''), { onclick: () => abrir(p), 'aria-label': `Abrir ${p.nome || p.pasta}` },
        h('div.bv-capa' + (vertical ? '.vertical' : ''), capa ? h('img', { src: capa, alt: '', loading: 'lazy' }) : h('span.bv-sem-capa', (p.nome || p.pasta).slice(0, 1).toUpperCase())),
        h('div.bv-info',
          h('div.bv-nome', p.nome || p.pasta, p.aberto && h('span.bv-tag', 'aberto por último')),
          p.descricao && h('div.bv-desc', p.descricao),
          h('div.bv-meta.mono', [formato(p.resolucao), p.fps && `${p.fps} fps`, `${p.shots} shot${p.shots === 1 ? '' : 's'}`].filter(Boolean).join(' · ')),
          h('div.bv-meta.mono', `projetos/${p.pasta} · ${quando(p.modificado)}`)));
    }

    function desenhar() {
      if (!dados) return limpar(raiz, h('div.bv-caixa', h('p.lbl', 'Lendo os projetos…')));
      limpar(raiz, h('div.bv-caixa',
        h('header.bv-topo',
          h('div', h('div.bv-marca', 'Project ', h('b', 'Zeztz')), h('h1#bv-titulo', 'Projetos'), h('p.lbl', 'Escolha um projeto para abrir. Cada projeto é uma pasta em projetos/ com shots, biblioteca e referências.')),
          !antesDeCarregar && h('button.tb', { onclick: () => fechar({ pasta: dados.aberto, trocou: false }) }, 'Voltar ao projeto aberto')),
        erro && h('p.bv-erro', { role: 'alert' }, erro),
        h('div.bv-grade',
          dados.projetos.map(cartao),
          criando
            ? h('form.bv-cartao.bv-novo-form', { onsubmit: (e) => { e.preventDefault(); criar(e.target); } },
              h('label.lbl', { for: 'bv-nome' }, 'Nome do projeto'),
              h('input.campo#bv-nome', { name: 'nome', required: true, maxlength: 60, autofocus: true, placeholder: 'Ex.: Curta da Haze' }),
              h('label.lbl', 'Formato'),
              h('div.linha', ['horizontal', 'vertical'].map((f) => h('label.linha', h('input', { type: 'radio', name: 'formato', value: f, checked: f === 'horizontal' }), f === 'horizontal' ? 'Horizontal 16:9' : 'Vertical 9:16'))),
              h('label.lbl', { for: 'bv-fps' }, 'Quadros por segundo'),
              h('select.campo#bv-fps', { name: 'fps' }, [24, 25, 30, 60].map((f) => h('option', { value: f, selected: f === 24 }, f))),
              h('div.linha', { style: { marginTop: '8px' } }, h('button.cta', { type: 'submit' }, 'Criar e abrir'), h('button.tb', { type: 'button', onclick: () => { criando = false; desenhar(); } }, 'Cancelar')))
            : h('button.bv-cartao.bv-novo', { onclick: () => { criando = true; erro = ''; desenhar(); } }, h('span.bv-mais', '+'), h('span', 'Novo projeto')))));
      raiz.querySelector('#bv-nome')?.focus();
    }

    async function carregar() {
      dados = await fetch('/api/projetos').then((x) => x.json()).catch((e) => ({ projetos: [], erro: e.message }));
      desenhar();
    }
    desenhar(); carregar();
  });
}

/** Mostrar ao abrir? Só numa aba nova, e nunca quando a URL já diz o que fazer (automação e testes). */
export function deveMostrarBoasVindas() {
  const q = new URLSearchParams(location.search);
  if (q.has('boasvindas')) return true;
  if (q.has('semtour') || q.has('direto') || q.has('area')) return false;
  if (sessionStorage.getItem('zeztz.sessao')) return false;
  return true;
}
