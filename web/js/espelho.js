// Espelho da interface: deixa qualquer modelo ver e operar o estúdio sem navegador controlado
// (sem Chrome, sem DevTools, sem visão obrigatória). Tudo passa pela ponte que já existe:
// POST /api/comando { nome: 'espelho' | 'interagir', args } (ou as ferramentas MCP estudio_espelho
// e estudio_interagir), respondido por esta página aberta.
//
// espelho  → árvore em texto dos controles visíveis, cada um com uma referência (e12), mais o estado
//            (área, shot, quadro, seleção, avisos) e, se pedido, a imagem da tela inteira com as
//            referências marcadas por cima (para modelos com visão).
// interagir → age numa referência: clicar, digitar, escolher, marcar, tecla, rolar, ou clicar no
//            viewport 3D por coordenada relativa. Devolve o que mudou.

const REGIOES = [
  ['barra', 'header.topo'],
  ['esquerda', '#lateral-esq'],
  ['viewport', '#viewport'],
  ['direita', '#lateral-dir'],
  ['baixo', '#painel-baixo'],
];
const INTERATIVOS = 'button, input, select, textarea, a[href], canvas, [role="button"], [role="menuitem"], [role="tab"], [tabindex]:not([tabindex="-1"])';
const TEXTOS = 'h1, h2, h3, .cab, .lbl, label, p, .etiqueta, .vazio, .pop-tit';

let refs = new Map(); // 'e12' → elemento
let geracao = 0;

const visivel = (el) => {
  if (!el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05;
};
const limpo = (t, n = 90) => { t = (t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

function descrever(el, ref) {
  const tag = el.tagName.toLowerCase();
  const rot = limpo(el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('placeholder') || '', 60);
  const dica = limpo(el.dataset?.dica || el.getAttribute('title') || '', 110);
  const est = [];
  if (el.disabled) est.push('desligado');
  if (el.getAttribute('aria-pressed') === 'true' || el.classList.contains('sel')) est.push('ativo');
  let tipo = { button: 'botão', a: 'link', select: 'lista', textarea: 'texto', canvas: 'tela' }[tag] || el.getAttribute('role') || tag;
  let extra = '';
  if (tag === 'input') {
    const t = el.type;
    if (t === 'checkbox' || t === 'radio') { tipo = 'caixa'; est.push(el.checked ? 'marcada' : 'desmarcada'); }
    else if (t === 'range') { tipo = 'deslizante'; extra = ` = ${el.value} (${el.min} a ${el.max})`; }
    else { tipo = t === 'number' ? 'número' : 'campo'; extra = ` = "${limpo(el.value, 40)}"`; }
  } else if (tag === 'select') {
    const ops = [...el.options].map((o) => o.text.trim());
    extra = ` = "${limpo(el.selectedOptions[0]?.text, 40)}" opções: ${ops.slice(0, 14).map((o) => `"${limpo(o, 24)}"`).join(', ')}${ops.length > 14 ? ` (+${ops.length - 14})` : ''}`;
  } else if (tag === 'textarea') extra = ` = "${limpo(el.value, 60)}"`;
  else if (tag === 'canvas') { const r = el.getBoundingClientRect(); extra = ` ${Math.round(r.width)}x${Math.round(r.height)} (clique por coordenada: x e y de 0 a 1)`; }
  return `[${ref}] ${tipo}${rot && tipo !== 'campo' ? ` "${rot}"` : ''}${extra}${est.length ? ' (' + est.join(', ') + ')' : ''}${dica ? ` · ${dica}` : ''}`;
}

/** Árvore em texto por região da tela; refaz as referências. */
export function arvore() {
  refs = new Map(); geracao++;
  let n = 0;
  const linhas = [];
  const vistos = new Set();
  const regiaoDe = (el) => { for (const [nome, sel] of REGIOES) { const r = document.querySelector(sel); if (r?.contains(el)) return nome; } return 'flutuante'; };
  const porRegiao = new Map();
  const todos = [...document.querySelectorAll(`${INTERATIVOS}, ${TEXTOS}`)];
  for (const el of todos) {
    if (vistos.has(el) || !visivel(el)) continue;
    // texto dentro de um controle já sai no rótulo do controle
    if (!el.matches(INTERATIVOS) && el.closest(INTERATIVOS)) continue;
    if (!el.matches(INTERATIVOS)) { let p = el.parentElement, dentro = false; while (p) { if (vistos.has(p)) { dentro = true; break; } p = p.parentElement; } if (dentro) continue; }
    vistos.add(el);
    const reg = regiaoDe(el);
    let linha;
    if (el.matches(INTERATIVOS)) { const ref = 'e' + ++n; refs.set(ref, el); el.dataset.espelho = ref; linha = descrever(el, ref); }
    else { const t = limpo(el.innerText, 140); if (!t) continue; linha = (el.matches('h1, h2, h3, .cab') ? '## ' : '') + t; }
    if (!porRegiao.has(reg)) porRegiao.set(reg, []);
    porRegiao.get(reg).push(linha);
  }
  const NOMES = { barra: 'Barra do topo', esquerda: 'Painel esquerdo', viewport: 'Viewport', direita: 'Painel direito', baixo: 'Painel de baixo (timeline)', flutuante: 'Janelas e avisos' };
  for (const [reg, ls] of porRegiao) {
    // repetição em sequência (ex.: 200 ossos no outliner) vira um resumo para não afogar o modelo
    linhas.push(`# ${NOMES[reg] || reg}`);
    linhas.push(...ls.slice(0, 160));
    if (ls.length > 160) linhas.push(`… mais ${ls.length - 160} itens (role a região ou filtre)`);
  }
  return { texto: linhas.join('\n'), total: n, geracao };
}

function estadoUI() {
  const E = window.__estudio; if (!E) return {};
  const { estado, cena } = E;
  return {
    area: document.querySelector('#areas [aria-current="page"], #areas .sel, #areas [aria-pressed="true"]')?.innerText?.trim() || estado.area,
    shot: estado.shotCaminho, quadro: estado.quadro, quadros: estado.shot?.quadros,
    selecao: estado.selecao, camera_do_shot: !!cena.usarCameraShot, motor: E.motor?.modo,
    avisos: [...document.querySelectorAll('#avisos > *')].map((a) => limpo(a.innerText, 140)).filter(Boolean),
    janela: [innerWidth, innerHeight],
  };
}

// ------------------------------------------------------------------ imagem da tela inteira
const PROPS = ['display', 'position', 'top', 'left', 'right', 'bottom', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'margin', 'padding', 'border', 'border-radius', 'box-sizing', 'box-shadow', 'background-color', 'background-image', 'color', 'opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-align', 'text-overflow', 'white-space',
  'overflow', 'overflow-x', 'overflow-y', 'flex', 'flex-direction', 'flex-wrap', 'align-items', 'justify-content', 'gap', 'grid-template-columns',
  'grid-template-rows', 'grid-column', 'grid-row', 'z-index', 'transform', 'visibility', 'clip-path', 'outline', 'vertical-align', 'object-fit', 'inset', 'aspect-ratio'];

async function imagemTela({ escala = 1, marcar = true, viewportPng = null } = {}) {
  const extras = new Map();
  for (const [sel, f] of Object.entries(window.__capturasEspelho || {})) { const el = document.querySelector(sel); if (el) { try { extras.set(el, await f()); } catch { /* sem captura */ } } }
  const W = innerWidth, H = innerHeight;
  // 1) clone com estilos calculados embutidos (o SVG não enxerga as folhas de estilo da página)
  const orig = [document.body, ...document.body.querySelectorAll('*')];
  const clone = document.body.cloneNode(true);
  const copias = [clone, ...clone.querySelectorAll('*')];
  for (let i = 0; i < orig.length; i++) {
    const o = orig[i], c = copias[i]; if (!c || c.nodeType !== 1) continue;
    if (o.tagName === 'SCRIPT') { c.remove(); continue; }
    const s = getComputedStyle(o);
    c.setAttribute('style', PROPS.map((p) => `${p}:${s.getPropertyValue(p)}`).join(';'));
    c.removeAttribute('class');
    if (o.tagName === 'INPUT' || o.tagName === 'TEXTAREA') c.setAttribute('value', o.value);
    if (o.tagName === 'INPUT' && (o.type === 'checkbox' || o.type === 'radio')) o.checked ? c.setAttribute('checked', '') : c.removeAttribute('checked');
    if (o.tagName === 'TEXTAREA') c.textContent = o.value;
    if (o.tagName === 'SELECT') [...c.options].forEach((op, k) => (k === o.selectedIndex ? op.setAttribute('selected', '') : op.removeAttribute('selected')));
    if (o.tagName === 'CANVAS') {
      let src = '';
      // o viewport entra depois, desenhado por cima: uma imagem grande dentro do SVG impede a decodificação
      try { src = o.id === 'tela' ? '' : extras.get(o) || o.toDataURL('image/png'); } catch { /* canvas sem leitura */ }
      const img = document.createElement('img'); img.setAttribute('src', src); img.setAttribute('style', c.getAttribute('style'));
      c.replaceWith(img);
    }
    if (o.scrollTop || o.scrollLeft) c.setAttribute('data-rolagem', `${o.scrollTop},${o.scrollLeft}`);
  }
  // rolagem: o SVG não guarda scrollTop, então os filhos da região rolada sobem pelo mesmo tanto
  clone.querySelectorAll('[data-rolagem]').forEach((c) => {
    const [t, l] = c.getAttribute('data-rolagem').split(',').map(Number);
    for (const f of c.children) f.setAttribute('style', (f.getAttribute('style') || '') + `;transform:translate(${-l}px,${-t}px)`);
    c.removeAttribute('data-rolagem');
  });
  const xml = new XMLSerializer().serializeToString(clone).replace(/^<body/, '<div').replace(/<\/body>\s*$/, '</div>');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${W}px;height:${H}px;overflow:hidden;background:${getComputedStyle(document.body).backgroundColor}">${xml}</div></foreignObject></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = Math.round(W * escala); cv.height = Math.round(H * escala);
  const g = cv.getContext('2d'); g.scale(escala, escala); g.drawImage(img, 0, 0);
  // 2) o viewport 3D por cima, no lugar exato (o SVG às vezes perde imagens grandes)
  const vp = document.querySelector('canvas[aria-label^="Viewport"]');
  // o viewport só entra se estiver visível de fato (uma área pode cobri-lo com a própria tela)
  const cobre = (() => { if (!vp) return true; const r = vp.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && t !== vp && !t.closest?.('.vp-sobreposicao'); })();
  if (vp && viewportPng && !cobre) { const r = vp.getBoundingClientRect(); const vi = new Image(); vi.src = viewportPng; await vi.decode(); const k = Math.min(r.width / vi.width, r.height / vi.height), w = vi.width * k, hh = vi.height * k; g.fillStyle = '#000'; g.fillRect(r.left, r.top, r.width, r.height); g.drawImage(vi, r.left + (r.width - w) / 2, r.top + (r.height - hh) / 2, w, hh); } // encaixa sem esticar (câmera do shot é 9:16)
  // 3) marcas: caixa e número de cada referência (para apontar com interagir)
  if (marcar) {
    g.font = 'bold 10px monospace'; g.textBaseline = 'top';
    for (const [ref, el] of refs) {
      if (!visivel(el)) continue;
      const r = el.getBoundingClientRect();
      g.strokeStyle = 'rgba(255,60,120,.85)'; g.lineWidth = 1; g.strokeRect(r.left + 0.5, r.top + 0.5, r.width - 1, r.height - 1);
      const w = g.measureText(ref).width + 4;
      g.fillStyle = 'rgba(255,60,120,.92)'; g.fillRect(r.left, Math.max(0, r.top - 11), w, 11);
      g.fillStyle = '#fff'; g.fillText(ref, r.left + 2, Math.max(0, r.top - 10));
    }
  }
  return cv.toDataURL('image/png');
}

/** Comando espelho: árvore em texto (sempre) e imagem (opcional). */
export async function espelho(a = {}, { capturarViewport } = {}) {
  const t = arvore();
  const r = { estado: estadoUI(), arvore: t.texto, referencias: t.total, geracao: t.geracao };
  if (a.imagem !== false) {
    let vp = null;
    // viewport pesado (compilando shaders, cena grande) não pode segurar a resposta inteira
    try { vp = await Promise.race([capturarViewport?.(), new Promise((_, n) => setTimeout(() => n(new Error('viewport demorou mais de 45 s')), 45000))]); }
    catch (e) { r.aviso_viewport = e.message; }
    if (vp && !vp.startsWith('data:')) vp = 'data:image/png;base64,' + vp;
    try { r.png = await imagemTela({ escala: a.escala || 1, marcar: a.marcar !== false, viewportPng: vp }); }
    catch (e) { r.aviso_imagem = 'imagem da interface falhou: ' + e.message; if (vp) r.png = vp; }
  }
  return r;
}

// ------------------------------------------------------------------ ações
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
function ponteiro(el, tipo, x, y, extra = {}) {
  el.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: tipo === 'pointerup' ? 0 : 1, ...extra }));
}

/** Comando interagir: { ref, acao, valor, x, y, tecla }. */
export async function interagir(a = {}) {
  const antes = arvore().texto;
  const el = a.ref ? refs.get(a.ref) || document.querySelector(`[data-espelho="${a.ref}"]`) : null;
  const acao = a.acao || (a.tecla ? 'tecla' : 'clicar');
  // recarregar a página (código do motor mudou): responde antes e recarrega logo depois
  if (acao === 'recarregar') { setTimeout(() => location.reload(), 150); return { acao, ok: true, aviso: 'recarregando; peça o espelho de novo em ~45 s' }; }
  // rodar uma ferramenta do projeto (ferramentas/<nome>.js, que exporta gerar()) dentro do estúdio, sem navegador externo.
  // Responde na hora; o andamento fica em 'ferramenta_estado' (decupagens levam minutos).
  if (acao === 'ferramenta') {
    const nome = String(a.valor || '').replace(/[^\w.-]/g, '');
    if (!nome) throw new Error('diga o nome da ferramenta em valor (ex.: decupagem-red)');
    const st = (window.__ferramenta = { nome, estado: 'rodando', log: [], inicio: Date.now() });
    (async () => {
      try {
        const txt = await (await fetch('/api/arquivo?caminho=' + encodeURIComponent('ferramentas/' + nome + '.js'), { cache: 'no-store' })).text();
        const m = await import(URL.createObjectURL(new Blob([txt], { type: 'text/javascript' })));
        const r = await m.gerar({ THREE: await import('three'), estudio: window.__estudio, api: (await import('/js/api.js')).api, log: (x) => st.log.push(String(x)), ...(a.opcoes || {}) });
        st.resultado = r && JSON.parse(JSON.stringify(r, (k, v) => (k === 'shots' ? undefined : v))); st.estado = 'pronto';
      } catch (e) { st.estado = 'erro'; st.erro = e.stack || String(e); }
      st.segundos = Math.round((Date.now() - st.inicio) / 1000);
    })();
    return { acao, ok: true, aviso: 'rodando; acompanhe com acao ferramenta_estado' };
  }
  if (acao === 'ferramenta_estado') return { acao, ok: true, ...(window.__ferramenta || { estado: 'nenhuma' }) };
  if (acao !== 'tecla' && acao !== 'recarregar' && acao !== 'ferramenta' && acao !== 'ferramenta_estado' && !el) throw new Error(`referência ${a.ref} não existe mais: peça o espelho de novo`);
  if (el?.disabled) throw new Error(`${a.ref} está desligado`);
  const r = el?.getBoundingClientRect();
  switch (acao) {
    case 'clicar': case 'duplo': {
      el.scrollIntoView?.({ block: 'nearest' });
      if (el.tagName === 'CANVAS' || a.x != null) {
        const x = r.left + (a.x ?? 0.5) * r.width, y = r.top + (a.y ?? 0.5) * r.height;
        ponteiro(el, 'pointerdown', x, y); ponteiro(el, 'pointerup', x, y);
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
        if (acao === 'duplo') el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: x, clientY: y }));
      } else { el.focus?.(); el.click(); if (acao === 'duplo') el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }
      break;
    }
    case 'digitar': {
      el.focus(); el.value = String(a.valor ?? '');
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      if (a.enter) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      // deslizantes do estúdio gravam ao soltar
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      break;
    }
    case 'escolher': {
      const v = String(a.valor ?? '');
      const op = [...el.options].find((o) => o.value === v) || [...el.options].find((o) => o.text.trim().toLowerCase() === v.toLowerCase());
      if (!op) throw new Error(`opção "${v}" não existe em ${a.ref}`);
      el.value = op.value; el.dispatchEvent(new Event('change', { bubbles: true }));
      break;
    }
    case 'marcar': {
      const quer = a.valor == null ? !el.checked : !!a.valor;
      if (el.checked !== quer) el.click();
      break;
    }
    case 'rolar': { let c = el; while (c && c !== document.body && !(c.scrollHeight > c.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(c).overflowY))) c = c.parentElement; (c && c !== document.body ? c : document.scrollingElement).scrollBy({ top: a.valor ?? 300 }); break; }
    case 'arrastar': {
      // arrastar no viewport ou numa timeline: de (x,y) até (x2,y2), coordenadas relativas
      const p = (fx, fy) => [r.left + fx * r.width, r.top + fy * r.height];
      const [x1, y1] = p(a.x ?? 0.5, a.y ?? 0.5), [x2, y2] = p(a.x2 ?? 0.5, a.y2 ?? 0.5);
      ponteiro(el, 'pointerdown', x1, y1);
      for (let i = 1; i <= 8; i++) { ponteiro(el, 'pointermove', x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8); await espera(16); }
      ponteiro(el, 'pointerup', x2, y2);
      break;
    }
    case 'tecla': {
      const alvo = el || document.activeElement || document.body;
      const [mods, tecla] = (() => { const p = String(a.tecla || a.valor).split('+'); return [p.slice(0, -1).map((m) => m.toLowerCase()), p.at(-1)]; })();
      const ev = { key: tecla, bubbles: true, cancelable: true, ctrlKey: mods.includes('ctrl'), shiftKey: mods.includes('shift'), altKey: mods.includes('alt'), metaKey: mods.includes('meta') };
      alvo.dispatchEvent(new KeyboardEvent('keydown', ev)); alvo.dispatchEvent(new KeyboardEvent('keyup', ev));
      break;
    }
    case 'passar': { const x = r.left + r.width / 2, y = r.top + r.height / 2; el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: x, clientY: y })); el.dispatchEvent(new PointerEvent('pointerenter', { clientX: x, clientY: y })); el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: x, clientY: y })); break; }
    default: throw new Error(`ação desconhecida: ${acao}. Use clicar, duplo, digitar, escolher, marcar, rolar, arrastar, tecla, passar`);
  }
  await espera(a.esperar_ms ?? 350);
  const depois = arvore();
  // diferença simples por linha: o que apareceu e o que sumiu (sem as referências, que mudam)
  const sem = (t) => new Set(t.split('\n').map((l) => l.replace(/^\[e\d+\] /, '')));
  const A = sem(antes), B = sem(depois.texto);
  return {
    ok: true, acao, ref: a.ref, estado: estadoUI(),
    apareceu: [...B].filter((l) => !A.has(l)).slice(0, 40), sumiu: [...A].filter((l) => !B.has(l)).slice(0, 40),
    arvore: a.arvore === false ? undefined : depois.texto, geracao: depois.geracao,
  };
}
