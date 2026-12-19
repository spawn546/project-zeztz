// Divisores arrastáveis: largura dos painéis laterais e altura do painel de baixo, salvos no
// navegador. Duplo clique volta ao tamanho padrão. Também guarda o tamanho do texto dos painéis.
const PADRAO = { esq: 260, dir: 320, baixo: 260, fonte: 13 };
const LIMITES = { esq: [180, 520], dir: [240, 560], baixo: [120, 640] };

function ler() { try { return { ...PADRAO, ...JSON.parse(localStorage.getItem('estudio.layout') || '{}') }; } catch { return { ...PADRAO }; } }
function gravar(l) { localStorage.setItem('estudio.layout', JSON.stringify(l)); }

export function aplicarLayout(l = ler()) {
  const r = document.documentElement.style;
  r.setProperty('--larg-esq', l.esq + 'px');
  r.setProperty('--larg-dir', l.dir + 'px');
  r.setProperty('--alt-baixo', l.baixo + 'px');
  r.setProperty('--escala-painel', String(l.fonte / 13));
}

export function iniciarDivisores(aoMudar) {
  const l = ler();
  aplicarLayout(l);
  const criar = (chave, alvo, eixo, sinal, rotulo) => {
    const d = document.createElement('div');
    d.className = `divisor ${eixo === 'x' ? 'vertical' : 'horizontal'}`;
    d.setAttribute('role', 'separator');
    d.setAttribute('aria-label', rotulo);
    d.dataset.dica = `${rotulo}. Arraste para redimensionar, duplo clique volta ao padrão`;
    d.tabIndex = 0;
    alvo.insertAdjacentElement(sinal > 0 ? 'afterend' : 'beforebegin', d);
    let ini, base;
    const mover = (e) => {
      const delta = (eixo === 'x' ? e.clientX - ini : ini - e.clientY) * sinal;
      const [mn, mx] = LIMITES[chave];
      l[chave] = Math.round(Math.min(mx, Math.max(mn, base + delta)));
      aplicarLayout(l); aoMudar?.();
    };
    const soltar = () => { d.classList.remove('arrastando'); document.body.classList.remove('redimensionando'); removeEventListener('pointermove', mover); removeEventListener('pointerup', soltar); gravar(l); aoMudar?.(); };
    d.addEventListener('pointerdown', (e) => {
      e.preventDefault(); ini = eixo === 'x' ? e.clientX : e.clientY; base = l[chave];
      d.classList.add('arrastando'); document.body.classList.add('redimensionando');
      addEventListener('pointermove', mover); addEventListener('pointerup', soltar);
    });
    d.addEventListener('dblclick', () => { l[chave] = PADRAO[chave]; aplicarLayout(l); gravar(l); aoMudar?.(); });
    d.addEventListener('keydown', (e) => {
      const passo = e.shiftKey ? 40 : 10;
      const mais = eixo === 'x' ? (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0) : (e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0);
      if (!mais) return;
      e.preventDefault(); e.stopPropagation();
      const [mn, mx] = LIMITES[chave];
      l[chave] = Math.min(mx, Math.max(mn, l[chave] + mais * sinal * passo)); aplicarLayout(l); gravar(l); aoMudar?.();
    });
  };
  criar('esq', document.getElementById('lateral-esq'), 'x', 1, 'Largura do painel esquerdo');
  criar('dir', document.getElementById('lateral-dir'), 'x', -1, 'Largura do painel direito');
  criar('baixo', document.getElementById('painel-baixo'), 'y', -1, 'Altura do painel de baixo');
  // tamanho do texto dos painéis
  const fonte = document.getElementById('tam-fonte');
  if (fonte) {
    const pintar = () => fonte.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.fonte === l.fonte)));
    fonte.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; l.fonte = +b.dataset.fonte; aplicarLayout(l); gravar(l); pintar(); aoMudar?.(); });
    pintar();
  }
}
