// Utilitários de interface: criação de elementos, campos numéricos/cores, avisos e dicas.

/** h('button.tb', { dica: '...', onclick }, 'texto') */
export function h(sel, attrs = {}, ...filhos) {
  let id = null;
  const iid = sel.indexOf('#');
  if (iid >= 0) { id = sel.slice(iid + 1); sel = sel.slice(0, iid); }
  const [tag, ...classes] = sel.split('.');
  const el = document.createElement(tag || 'div');
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) { filhos.unshift(attrs); attrs = {}; }
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'dica') el.dataset.dica = v;
    else if (k === 'lado') el.dataset.lado = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat(Infinity)) {
    if (f == null || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}

export function limpar(el, ...filhos) { el.replaceChildren(...filhos.flat(Infinity).filter(Boolean)); return el; }

export const fmt = (v, c = 2) => (typeof v === 'number' ? (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('pt-BR') : v.toFixed(c).replace('.', ',')) : String(v));

/** Linha com rótulo, slider e valor numérico editável. */
export function campoSlider({ rotulo, valor, min = 0, max = 1, passo = 0.01, dica, aoMudar, aoSoltar, unidade = '' }) {
  const num = h('input.val', { type: 'number', value: +(+valor).toFixed(4), min, max, step: passo, 'aria-label': rotulo });
  const rng = h('input', { type: 'range', min, max, step: passo, value: valor, 'aria-label': rotulo });
  const set = (v, fim) => { v = Math.min(max, Math.max(min, +v)); rng.value = v; num.value = +v.toFixed(4); aoMudar?.(v); if (fim) aoSoltar?.(v); };
  rng.addEventListener('input', () => set(rng.value, false));
  rng.addEventListener('change', () => set(rng.value, true));
  num.addEventListener('change', () => set(num.value, true));
  return h('div.linha', { dica }, h('span.rot', rotulo + (unidade ? ` (${unidade})` : '')), rng, num);
}

/** Três números (x, y, z). */
export function campoVetor({ rotulo, valor, passo = 0.01, dica, aoMudar }) {
  const ins = valor.map((v, i) => {
    const e = h('input.val', { type: 'number', step: passo, value: +(+v).toFixed(4), 'aria-label': `${rotulo} ${'xyz'[i]}` });
    e.addEventListener('change', () => aoMudar(ins.map((x) => +x.value)));
    return e;
  });
  return h('div.grade3', { dica }, h('span.lbl', rotulo), ...ins);
}

export function campoCor({ rotulo, valor, dica, aoMudar, aoSoltar }) {
  const c = h('input.cor', { type: 'color', value: valor, 'aria-label': rotulo });
  const t = h('span.mono', { style: { fontSize: '12px', color: 'var(--texto2)' } }, valor);
  c.addEventListener('input', () => { t.textContent = c.value; aoMudar?.(c.value); });
  c.addEventListener('change', () => aoSoltar?.(c.value));
  return h('div.linha', { dica }, h('span.rot', rotulo), c, t);
}

export function secao(titulo, extra, ...corpo) {
  return h('section.sec', h('div.cab', h('h2', titulo), extra), ...corpo);
}

export function aviso(msg, tipo = '', { fixo = false, acao } = {}) {
  const pilha = document.getElementById('avisos');
  // mesmo texto seguido não repete; no máximo 4 na tela
  if (pilha.lastElementChild?.firstChild?.textContent === String(msg)) return;
  while (pilha.childElementCount >= 4) pilha.firstElementChild.remove();
  const fechar = () => el.remove();
  const el = h('div.aviso-item' + (tipo ? '.' + tipo : ''), { role: tipo === 'erro' ? 'alert' : 'status' },
    h('span', String(msg)),
    acao && h('button.tb.peq', { onclick: () => { acao.fazer(); fechar(); } }, acao.rotulo),
    h('button.aviso-x', { 'aria-label': 'Fechar aviso', onclick: fechar }, '×'));
  pilha.append(el);
  if (fixo) return el;
  // pausa enquanto o mouse está em cima, para dar tempo de ler
  let resta = tipo === 'erro' ? 9000 : 4500, t0 = Date.now(), timer = setTimeout(fechar, resta);
  el.onmouseenter = () => { clearTimeout(timer); resta -= Date.now() - t0; };
  el.onmouseleave = () => { t0 = Date.now(); timer = setTimeout(fechar, Math.max(1500, resta)); };
  return el;
}

// ---------- dicas (tooltip próprio, numa camada fixa: nunca é cortado por overflow) ----------
export function iniciarDicas() {
  const camada = document.getElementById('camada-dicas');
  let alvo = null, timer = 0;
  const mostrar = (el) => {
    const txt = el.dataset.dica; if (!txt) return;
    const [corpo, atalho] = txt.split(' | ');
    camada.replaceChildren(document.createTextNode(corpo), atalho ? h('kbd', atalho) : '');
    camada.classList.add('vis');
    const r = el.getBoundingClientRect(), c = camada.getBoundingClientRect();
    let x = el.dataset.lado === 'esq' ? r.right - c.width : r.left;
    let y = r.bottom + 8;
    x = Math.max(8, Math.min(x, innerWidth - c.width - 8));
    if (y + c.height > innerHeight - 8) y = r.top - c.height - 8;
    camada.style.left = x + 'px'; camada.style.top = y + 'px';
  };
  const esconder = () => { clearTimeout(timer); camada.classList.remove('vis'); alvo = null; };
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-dica]');
    if (el === alvo) return;
    esconder();
    if (!el) return;
    alvo = el; timer = setTimeout(() => mostrar(el), 250);
  });
  document.addEventListener('pointerdown', esconder);
  document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-dica]'); esconder(); if (el && el.matches(':focus-visible')) { alvo = el; mostrar(el); } });
  document.addEventListener('focusout', esconder);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') esconder(); });
}
