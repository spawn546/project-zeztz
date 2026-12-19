// Timeline: dope sheet e editor de curvas em canvas, com camadas, mudo/solo/trava por trilha,
// procedurais como barras e marcadores. Arrastar key muda o quadro; nas curvas, o valor.
import { h, limpar, aviso } from './comum.js';
import { avaliarTrilha, CAMADAS, ROTULO_CAMADA, colocarKey, TIPOS_PROCEDURAL, PADROES_PROCEDURAL } from '../motor/animacao.js';
import { clonar } from '../estado.js';

const LINHA = 28, REGUA = 24;
const COR_CAMADA = { base: '#f2c94c', procedural: '#9ac7a0', correcoes: '#c39bff' };

export function criarTimeline(ctx, raiz) {
  const { estado } = ctx;
  let modo = 'dope', trilhaSel = 0, keySel = null, arrasto = null;
  // janela visível da timeline (zoom e arrasto); null = o shot inteiro
  let vista = null, vistaShot = null;
  const canvas = h('canvas', { 'aria-label': 'Trilhas de animação' });
  const rotulos = h('div.tl-rotulos');
  const areaTrilhas = h('div.tl-trilhas', canvas);
  const corpo = h('div.tl-corpo', { style: { overflowY: 'auto' } }, rotulos, areaTrilhas);
  const campoQ = h('input.val', { type: 'number', 'aria-label': 'Quadro atual', dica: 'Quadro atual. Setas andam 1, Shift+setas 10', style: { width: '64px' }, onchange: (e) => ctx.irQuadro(+e.target.value) });
  const btTocar = h('button.tb', { 'aria-label': 'Tocar', dica: 'Tocar e pausar | Espaço', style: { width: '40px' }, onclick: () => ctx.tocar() }, '▶');
  const camadaNova = h('select.campo', { 'aria-label': 'Camada para keys novas', dica: 'Camada onde entram as keys que você cria. Correções somam por cima sem estragar a base' },
    CAMADAS.filter((c) => c !== 'procedural').map((c) => h('option', { value: c, selected: c === 'correcoes' }, ROTULO_CAMADA[c])));
  const btModo = h('div.alternador', { role: 'group', 'aria-label': 'Modo da timeline' },
    h('button', { dica: 'Keys por trilha', onclick: () => { modo = 'dope'; desenharTudo(); } }, 'Dope sheet'),
    h('button', { dica: 'Curvas de valor da trilha selecionada; arraste a key na vertical para mudar o valor', onclick: () => { modo = 'curvas'; desenharTudo(); } }, 'Curvas'));
  const mudos = h('div.linha', { style: { gap: '4px' } });

  // ---- faixa da sequência: o episódio inteiro, cada shot um trecho; clicar/arrastar navega por tudo
  const seqCanvas = h('canvas', { 'aria-label': 'Sequência do episódio: clique ou arraste para ir a qualquer ponto' });
  const seqTempo = h('span.mono', { style: { fontSize: '11px', color: 'var(--texto2)', minWidth: '118px', textAlign: 'right' } });
  const btSeq = h('button.tb', { dica: 'Tocar a sequência inteira (passa de um shot para o outro) ou só o shot aberto em loop', onclick: () => { estado.tocarSequencia = estado.tocarSequencia === false; localStorage.setItem('zeztz.tocarSequencia', estado.tocarSequencia ? '1' : '0'); desenharTudo(); } });
  estado.tocarSequencia = localStorage.getItem('zeztz.tocarSequencia') !== '0';
  const seq = h('div.tl-seq', h('div.tl-seq-rot', btSeq, seqTempo), seqCanvas);
  const tSeq = () => { const S = estado.sequencia; const it = S?.itens.find((x) => x.caminho === estado.shotCaminho); return it ? it.t0 + (estado.quadro - it.ini) : null; };
  const fmt = (q) => { const s = q / (estado.manifesto.fps || 24); return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
  function desenharSeq() {
    const S = estado.sequencia; const W = seqCanvas.clientWidth, H = seqCanvas.clientHeight; if (!W || !H) return;
    const dpr = devicePixelRatio || 1; seqCanvas.width = W * dpr; seqCanvas.height = H * dpr;
    const g = seqCanvas.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, W, H);
    btSeq.textContent = estado.tocarSequencia ? 'Sequência' : 'Só o shot';
    btSeq.setAttribute('aria-pressed', String(!!estado.tocarSequencia));
    if (!S?.itens.length) { seqTempo.textContent = ''; return; }
    const x = (t) => 6 + (t / S.total) * (W - 12);
    for (const it of S.itens) {
      const a = x(it.t0), b = x(it.t0 + it.dur), atual = it.caminho === estado.shotCaminho;
      g.fillStyle = atual ? '#0e2a1e' : '#1b1e24'; g.fillRect(a + 1, 4, b - a - 2, H - 8);
      g.strokeStyle = atual ? '#3ee08f' : '#3d434d'; g.lineWidth = 1; g.strokeRect(a + 1.5, 4.5, b - a - 3, H - 9);
      g.fillStyle = atual ? '#3ee08f' : '#8b93a0'; g.font = '11px Geist, sans-serif'; g.textBaseline = 'middle';
      if (b - a > 30) g.fillText(it.id, a + 6, H / 2);
    }
    const t = tSeq();
    if (t != null) { const px = x(t); g.fillStyle = '#ff3355'; g.fillRect(px - 1, 0, 2, H); seqTempo.textContent = `${fmt(t)} / ${fmt(S.total)}`; }
  }
  let seqArrasto = false, seqPendente = null, seqIndo = false;
  const seqIr = async (e) => {
    const S = estado.sequencia; if (!S?.itens.length) return;
    const r = seqCanvas.getBoundingClientRect();
    seqPendente = Math.round(((e.clientX - r.left - 6) / (r.width - 12)) * S.total);
    if (seqIndo) return; // arrastando rápido: só o último ponto conta
    seqIndo = true;
    try { while (seqPendente != null) { const t = seqPendente; seqPendente = null; await ctx.irSequencia(t); desenharSeq(); } } finally { seqIndo = false; }
  };
  seqCanvas.addEventListener('pointerdown', (e) => { seqArrasto = true; seqCanvas.setPointerCapture(e.pointerId); seqIr(e); });
  seqCanvas.addEventListener('pointermove', (e) => { if (seqArrasto) seqIr(e); });
  seqCanvas.addEventListener('pointerup', () => { seqArrasto = false; });

  limpar(raiz,
    h('div.tl-barra',
      h('button.tb', { 'aria-label': 'Voltar ao início', dica: 'Volta ao primeiro quadro | Home', onclick: () => ctx.irQuadro(estado.shot.quadros[0]) }, '|◀'),
      h('button.tb', { 'aria-label': 'Key anterior', dica: 'Vai à key anterior da trilha selecionada', onclick: () => pularKey(-1) }, '◀◆'),
      btTocar,
      h('button.tb', { 'aria-label': 'Próxima key', dica: 'Vai à próxima key da trilha selecionada', onclick: () => pularKey(1) }, '◆▶'),
      campoQ,
      h('span.sep'), btModo,
      h('span.sep'), h('span.lbl', 'Camada'), camadaNova, mudos,
      h('span', { style: { flex: 1 } }),
      h('select.campo', { 'aria-label': 'Adicionar movimento procedural', dica: 'Adiciona um movimento pronto (andar, correr, pular, agachar, acenar) ao personagem selecionado, começando no quadro atual. Arraste a barra para ajustar',
        onchange: (e) => { const t = e.target.value; e.target.value = ''; if (t) adicionarProcedural(t); } },
        h('option', { value: '' }, '+ Movimento'), TIPOS_PROCEDURAL.map((t) => h('option', { value: t }, t.replace('_', ' ')))),
      h('button.tb', { dica: 'Grava key da seleção no quadro atual, na camada escolhida | K', onclick: () => inserirKey() }, 'Inserir key'),
      h('button.tb', { dica: 'Apaga a key selecionada | Delete', onclick: () => apagarKey() }, 'Apagar key')),
    seq,
    corpo);

  async function adicionarProcedural(tipo) {
    const n = clonar(estado.shot);
    const comOssos = [...ctx.cena.instancias.values()].filter((i) => i.ossos && i.nome !== '__previa');
    const sel = estado.selecao?.instancia;
    const alvo = comOssos.find((i) => i.nome === sel)?.nome || comOssos[0]?.nome;
    if (!alvo) return aviso('Nenhum personagem com rig neste shot');
    const de = estado.quadro, dur = { pular: 30, acenar: 48, agachar: 60 }[tipo] || 96;
    const ate = Math.min(de + dur, n.quadros[1]);
    (n.procedurais ||= []).push({ tipo, alvo, de, ate, ...clonar(PADROES_PROCEDURAL[tipo] || {}) });
    estado.shot = n; ctx.irQuadro(estado.quadro);
    await ctx.salvar(estado.shotCaminho, n, `procedural ${tipo}`);
    aviso(`${tipo} em ${alvo}, quadros ${de} a ${ate}`, 'ok');
    desenharTudo();
  }

  const linhas = () => {
    const s = estado.shot; if (!s) return [];
    const r = (s.trilhas || []).map((t, i) => ({ tipo: 'trilha', t, i, nome: `${t.alvo} · ${t.prop}`, camada: t.camada || 'base' }));
    (s.procedurais || []).forEach((p, i) => r.push({ tipo: 'proc', p, i, nome: `${p.alvo} · ${p.tipo}`, camada: 'procedural' }));
    return r;
  };

  function desenharMudos() {
    const s = estado.shot;
    limpar(mudos, CAMADAS.map((c) => h('button.tb.peq', { 'aria-pressed': String(!s.camadas?.[c]?.mudo), dica: `Liga ou desliga a camada ${ROTULO_CAMADA[c]} inteira`,
      style: { borderColor: COR_CAMADA[c] + '66' },
      onclick: async () => { const n = clonar(s); n.camadas ||= {}; n.camadas[c] = { ...(n.camadas[c] || {}), mudo: !n.camadas[c]?.mudo }; estado.shot = n; ctx.irQuadro(estado.quadro); await ctx.salvar(estado.shotCaminho, n, `camada ${c}`); desenharTudo(); } }, ROTULO_CAMADA[c])));
  }

  function desenharRotulos() {
    const ls = linhas();
    const flag = (l, k, letra, dica) => {
      const obj = l.tipo === 'trilha' ? l.t : l.p;
      return h('button', { 'aria-pressed': String(!!obj[k]), 'aria-label': dica, dica, onclick: async (e) => {
        e.stopPropagation();
        const n = clonar(estado.shot); const alvo = l.tipo === 'trilha' ? n.trilhas[l.i] : n.procedurais[l.i];
        alvo[k] = !alvo[k]; estado.shot = n; ctx.irQuadro(estado.quadro); await ctx.salvar(estado.shotCaminho, n, `${k} ${l.nome}`); desenharTudo();
      } }, letra);
    };
    limpar(rotulos, h('div.tl-regua-esp'), ls.map((l, k) => h('div.tl-rotulo' + (k === trilhaSel ? '.sel' : ''), { onclick: () => { trilhaSel = k; desenharTudo(); }, dica: `Camada ${ROTULO_CAMADA[l.camada]}` },
      h('i', { style: { width: '6px', height: '6px', borderRadius: '50%', background: COR_CAMADA[l.camada], flex: 'none' } }),
      h('span', l.nome),
      flag(l, 'mudo', 'M', 'Mudo: ignora esta trilha'),
      l.tipo === 'trilha' && flag(l, 'solo', 'S', 'Solo: toca só as trilhas em solo'),
      l.tipo === 'trilha' && flag(l, 'travada', 'L', 'Trava: protege as keys contra edição, sua ou de Claude'))));
  }

  const janela = () => {
    const [a, b] = estado.shot.quadros;
    if (vistaShot !== estado.shotCaminho) { vista = null; vistaShot = estado.shotCaminho; }
    if (!vista) return [a, b];
    const larg = Math.max(4, Math.min(b - a, vista[1] - vista[0]));
    const i = Math.min(Math.max(a, vista[0]), b - larg);
    return [i, i + larg];
  };
  /** Zoom em torno do quadro qc (fator < 1 aproxima). */
  function zoom(fator, qc) {
    const [a, b] = estado.shot.quadros, [i, f] = janela();
    const larg = Math.min(b - a, Math.max(4, (f - i) * fator));
    const u = (qc - i) / (f - i || 1);
    vista = larg >= b - a ? null : [qc - u * larg, qc - u * larg + larg];
    desenhar();
  }
  function deslocar(dq) { const [i, f] = janela(); if (!vista && f - i >= estado.shot.quadros[1] - estado.shot.quadros[0]) return; vista = [i + dq, f + dq]; desenhar(); }
  const escala = () => {
    const [ini, fim] = janela(); const w = areaTrilhas.clientWidth - 24;
    return { x: (q) => 12 + ((q - ini) / (fim - ini || 1)) * w, q: (x) => ini + ((x - 12) / w) * (fim - ini), ini, fim };
  };

  function desenhar() {
    const s = estado.shot; if (!s) return;
    const ls = linhas();
    const W = areaTrilhas.clientWidth, H = Math.max(corpo.clientHeight, REGUA + ls.length * LINHA + 8);
    areaTrilhas.style.height = H + 'px';
    const dpr = devicePixelRatio || 1;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const E = escala();
    // régua
    g.fillStyle = '#121417'; g.fillRect(0, 0, W, REGUA);
    g.font = '11px "Geist Mono", monospace'; g.textBaseline = 'middle';
    const bruto = (E.fim - E.ini) / (W / 60);
    const passo = bruto > 6 ? Math.ceil(bruto / 12) * 12 : [1, 2, 4, 6].find((x) => x >= bruto) || 6;
    for (let q = Math.ceil(E.ini / passo) * passo; q <= E.fim; q += passo / 2) {
      const x = E.x(q), grande = q % passo === 0;
      g.strokeStyle = grande ? '#4a515c' : '#30353d'; g.beginPath(); g.moveTo(x, grande ? 12 : 18); g.lineTo(x, H); g.stroke();
      if (grande) { g.fillStyle = '#9a9ca3'; const fpsR = estado.manifesto?.fps || 24; g.fillText(`${q}  ${(q / fpsR).toFixed(1)}s`, x + 3, 8); }
    }
    for (const m of s.marcadores || []) { const x = E.x(m.q); g.fillStyle = '#9ac7ff'; g.beginPath(); g.moveTo(x - 4, 14); g.lineTo(x + 4, 14); g.lineTo(x, 22); g.fill(); }
    if (modo === 'dope') {
      ls.forEach((l, k) => {
        const y = REGUA + k * LINHA + LINHA / 2;
        if (k === trilhaSel) { g.fillStyle = '#0e2a1e'; g.fillRect(0, y - LINHA / 2, W, LINHA); }
        g.strokeStyle = '#23272d'; g.beginPath(); g.moveTo(0, y + LINHA / 2); g.lineTo(W, y + LINHA / 2); g.stroke();
        const apagado = (l.tipo === 'trilha' ? l.t.mudo : l.p.mudo) || s.camadas?.[l.camada]?.mudo;
        g.globalAlpha = apagado ? 0.3 : 1;
        if (l.tipo === 'proc') {
          const x0 = E.x(l.p.de), x1 = E.x(l.p.ate);
          g.fillStyle = '#9ac7a033'; g.fillRect(x0, y - 7, x1 - x0, 14); g.strokeStyle = '#9ac7a0'; g.strokeRect(x0 + 0.5, y - 6.5, x1 - x0 - 1, 13);
          g.fillStyle = '#cfe8d2'; g.fillText(l.p.tipo, x0 + 6, y);
        } else {
          const keys = l.t.keys;
          for (let i = 0; i + 1 < keys.length; i++) { g.strokeStyle = COR_CAMADA[l.camada] + '55'; g.beginPath(); g.moveTo(E.x(keys[i].q), y); g.lineTo(E.x(keys[i + 1].q), y); g.stroke(); }
          keys.forEach((kk, ki) => {
            const x = E.x(kk.q), sel = keySel && keySel.linha === k && keySel.key === ki;
            g.fillStyle = sel ? '#ffffff' : COR_CAMADA[l.camada];
            g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.closePath(); g.fill();
            if (l.t.travada) { g.strokeStyle = '#0c0d0f'; g.stroke(); }
          });
        }
        g.globalAlpha = 1;
      });
    } else desenharCurvas(g, ls[trilhaSel], E, W, H);
    // cabeça de leitura
    const xq = E.x(estado.quadro);
    g.strokeStyle = '#ff3355'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xq, 0); g.lineTo(xq, H); g.stroke(); g.lineWidth = 1;
    g.fillStyle = '#ff3355'; g.fillRect(xq - 17, 2, 34, 16); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.fillText(String(estado.quadro), xq, 10); g.textAlign = 'left';
  }

  let faixa = null;
  function desenharCurvas(g, l, E, W, H) {
    faixa = null;
    if (!l || l.tipo !== 'trilha') { g.fillStyle = '#9a9ca3'; g.fillText('Selecione uma trilha com keys para ver as curvas.', 16, REGUA + 24); return; }
    const keys = l.t.keys; const n = Array.isArray(keys[0]?.v) ? keys[0].v.length : 1;
    let mn = Infinity, mx = -Infinity;
    for (let q = E.ini; q <= E.fim; q++) { const v = [].concat(avaliarTrilha(keys, q)); v.forEach((x) => { mn = Math.min(mn, x); mx = Math.max(mx, x); }); }
    if (mx - mn < 1e-3) { mx += 1; mn -= 1; }
    const pad = (mx - mn) * 0.12; mn -= pad; mx += pad;
    const y = (v) => REGUA + 8 + (1 - (v - mn) / (mx - mn)) * (H - REGUA - 16);
    faixa = { mn, mx, y, yinv: (py) => mn + (1 - (py - REGUA - 8) / (H - REGUA - 16)) * (mx - mn) };
    g.strokeStyle = '#3a4049'; g.beginPath(); g.moveTo(0, y(0)); g.lineTo(W, y(0)); g.stroke();
    const cores = ['#ff8f8f', '#9ac7a0', '#9ac7ff'];
    for (let c = 0; c < n; c++) {
      g.strokeStyle = cores[c]; g.beginPath();
      for (let q = E.ini; q <= E.fim; q++) { const v = [].concat(avaliarTrilha(keys, q))[c]; q === E.ini ? g.moveTo(E.x(q), y(v)) : g.lineTo(E.x(q), y(v)); }
      g.stroke();
      keys.forEach((k, ki) => { const v = [].concat(k.v)[c]; g.fillStyle = keySel?.key === ki && keySel.comp === c ? '#ffffff' : cores[c]; g.fillRect(E.x(k.q) - 4, y(v) - 4, 8, 8); });
    }
    g.fillStyle = '#9a9ca3'; g.fillText(`${l.nome} · x vermelho, y verde, z azul · ${mx.toFixed(2)} a ${mn.toFixed(2)}`, 16, REGUA + 12);
  }

  function acharKey(px, py) {
    const ls = linhas(), E = escala();
    if (modo === 'dope') {
      const k = Math.floor((py - REGUA) / LINHA); const l = ls[k];
      if (!l || l.tipo !== 'trilha') return { linha: k };
      const ki = l.t.keys.findIndex((kk) => Math.abs(E.x(kk.q) - px) < 7);
      return { linha: k, key: ki >= 0 ? ki : null };
    }
    const l = ls[trilhaSel]; if (!l || l.tipo !== 'trilha' || !faixa) return { linha: trilhaSel };
    const n = [].concat(l.t.keys[0]?.v).length;
    for (let ki = 0; ki < l.t.keys.length; ki++) for (let c = 0; c < n; c++) {
      const k = l.t.keys[ki];
      if (Math.abs(E.x(k.q) - px) < 6 && Math.abs(faixa.y([].concat(k.v)[c]) - py) < 6) return { linha: trilhaSel, key: ki, comp: c };
    }
    return { linha: trilhaSel };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top;
    if (e.button === 1) { e.preventDefault(); arrasto = { tipo: 'pan', x0: px, janela: janela() }; canvas.setPointerCapture(e.pointerId); return; }
    if (py < REGUA) { arrasto = { tipo: 'cabeca' }; ctx.irQuadro(escala().q(px)); canvas.setPointerCapture(e.pointerId); return; }
    const a = acharKey(px, py);
    if (modo === 'dope' && a.linha >= 0 && a.linha < linhas().length) trilhaSel = a.linha;
    keySel = a.key != null ? a : null;
    if (keySel) {
      const l = linhas()[keySel.linha];
      if (l.t.travada) { aviso('Trilha travada: destrave (L) para editar'); keySel = null; }
      else { arrasto = { tipo: modo === 'dope' ? 'key' : 'valor', copia: clonar(estado.shot) }; canvas.setPointerCapture(e.pointerId); }
    } else { arrasto = { tipo: 'cabeca' }; ctx.irQuadro(escala().q(px)); canvas.setPointerCapture(e.pointerId); }
    desenharTudo();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!arrasto) return;
    const r = canvas.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top;
    if (arrasto.tipo === 'cabeca') return ctx.irQuadro(escala().q(px));
    if (arrasto.tipo === 'pan') { const [i, f] = arrasto.janela; const dq = -((px - arrasto.x0) / (areaTrilhas.clientWidth - 24)) * (f - i); vista = [i + dq, f + dq]; return desenhar(); }
    const l = linhas()[keySel.linha]; const k = l.t.keys[keySel.key];
    if (arrasto.tipo === 'key') { k.q = Math.round(Math.min(escala().fim, Math.max(escala().ini, escala().q(px)))); }
    else if (faixa) { const v = +faixa.yinv(py).toFixed(3); if (Array.isArray(k.v)) k.v[keySel.comp] = v; else k.v = v; }
    arrasto.mudou = true;
    ctx.irQuadro(estado.quadro); desenhar();
  });
  canvas.addEventListener('pointerup', async () => {
    const a = arrasto; arrasto = null;
    if (a?.mudou) {
      const l = linhas()[keySel.linha]; const k = l.t.keys[keySel.key];
      l.t.keys.sort((x, y) => x.q - y.q); keySel.key = l.t.keys.indexOf(k);
      await ctx.salvar(estado.shotCaminho, estado.shot, `key ${l.nome} q${k.q}`);
    }
  });
  // Ctrl+roda: zoom no cursor; Shift+roda (ou roda horizontal): arrasta; botão do meio: arrasta
  canvas.addEventListener('wheel', (e) => {
    const r = canvas.getBoundingClientRect(); const px = e.clientX - r.left;
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0025), escala().q(px)); return; }
    const dx = e.shiftKey ? e.deltaY : e.deltaX;
    if (dx) { e.preventDefault(); const [i, f] = janela(); deslocar((dx / (areaTrilhas.clientWidth - 24)) * (f - i)); }
  }, { passive: false });
  canvas.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
  canvas.addEventListener('dblclick', (e) => {
    const r = canvas.getBoundingClientRect();
    if (e.clientY - r.top < REGUA) { vista = null; desenhar(); return; }
    const a = acharKey(e.clientX - r.left, e.clientY - r.top);
    if (a.key != null) { const l = linhas()[a.linha]; ctx.irQuadro(l.t.keys[a.key].q); }
  });

  function pularKey(dir) {
    const l = linhas()[trilhaSel]; if (!l || l.tipo !== 'trilha') return;
    const qs = l.t.keys.map((k) => k.q);
    const alvo = dir > 0 ? qs.find((q) => q > estado.quadro) : [...qs].reverse().find((q) => q < estado.quadro);
    if (alvo != null) ctx.irQuadro(alvo);
  }

  async function apagarKey() {
    if (!keySel) return aviso('Selecione uma key na timeline');
    const n = clonar(estado.shot); const l = linhas()[keySel.linha];
    if (l.t.travada) return aviso('Trilha travada');
    n.trilhas[l.i].keys.splice(keySel.key, 1);
    if (!n.trilhas[l.i].keys.length) n.trilhas.splice(l.i, 1);
    estado.shot = n; keySel = null; ctx.irQuadro(estado.quadro);
    await ctx.salvar(estado.shotCaminho, n, `apagar key ${l.nome}`); desenharTudo();
  }

  /** Grava key do que está selecionado: instância (pos/rot), osso (rot), câmera do shot (pos/alvo). */
  async function inserirKey(sel = estado.selecao, camada = camadaNova.value) {
    const { cena } = ctx; const n = clonar(estado.shot); const q = estado.quadro;
    const r = (o) => [o.rotation.x, o.rotation.y, o.rotation.z].map((v) => +(v * 180 / Math.PI).toFixed(2));
    const achar = (alvo, prop, cam) => {
      let t = n.trilhas.find((x) => x.alvo === alvo && x.prop === prop && (x.camada || 'base') === cam);
      if (t?.travada) throw new Error('trilha travada');
      if (!t) { t = { alvo, prop, camada: cam, keys: [] }; n.trilhas.push(t); }
      return t;
    };
    try {
      if (!sel) {
        if (!cena.usarCameraShot) return aviso('Selecione um objeto ou osso, ou ative a câmera do shot');
      } else if (sel.tipo === 'osso') {
        const b = cena.instancias.get(sel.instancia).ossos.get(sel.osso);
        const tr = achar(`${sel.instancia}.${sel.osso}`, 'rot', camada === 'base' ? 'base' : 'correcoes');
        const atual = r(b);
        if (tr.camada === 'correcoes') {
          // correção é aditiva: guarda só a diferença para a pose sem esta correção
          const tmp = clonar(n); tmp.trilhas.forEach((t) => { if (t.alvo === tr.alvo && t.camada === 'correcoes') t.mudo = true; });
          cena.shot = tmp; cena.irQuadro(q);
          const sem = r(b);
          colocarKey(tr, q, atual.map((v, i) => +(v - sem[i]).toFixed(2)));
        } else colocarKey(tr, q, atual);
      } else if (sel.instancia) {
        const o = cena.instancias.get(sel.instancia).raiz;
        colocarKey(achar(sel.instancia, 'pos', 'base'), q, o.position.toArray().map((v) => +v.toFixed(3)));
        colocarKey(achar(sel.instancia, 'rot', 'base'), q, r(o));
      } else return aviso('Keys de luz entram pela área Luz como override');
    } catch (e) { return aviso(e.message, 'erro'); }
    estado.shot = n; ctx.irQuadro(q);
    await ctx.salvar(estado.shotCaminho, n, `key q${q}`); desenharTudo();
  }

  function desenharTudo() {
    if (!estado.shot) return;
    btModo.children[0].setAttribute('aria-pressed', String(modo === 'dope'));
    btModo.children[1].setAttribute('aria-pressed', String(modo === 'curvas'));
    campoQ.value = estado.quadro; campoQ.min = estado.shot.quadros[0]; campoQ.max = estado.shot.quadros[1];
    btTocar.textContent = estado.tocando ? '❚❚' : '▶';
    desenharMudos(); desenharRotulos(); desenhar(); desenharSeq();
  }

  const offs = [
    ctx.ouvir('quadro', () => { campoQ.value = estado.quadro; desenhar(); desenharSeq(); }),
    ctx.ouvir('sequencia', desenharSeq),
    ctx.ouvir('shot', desenharTudo),
    ctx.ouvir('tocando', desenharTudo),
    ctx.ouvir('cena', desenharTudo),
    ctx.ouvir('arquivo', desenharTudo),
  ];
  const ro = new ResizeObserver(() => { desenhar(); desenharSeq(); }); ro.observe(areaTrilhas); ro.observe(seqCanvas);
  const tecla = (e) => { if (e.target.closest('input,textarea,select')) return; if (e.key === 'Delete') apagarKey(); else if (e.key.toLowerCase() === 'k' && !e.ctrlKey) inserirKey(); };
  addEventListener('keydown', tecla);
  desenharTudo();
  return { inserirKey, desenharTudo, desmontar() { offs.forEach((f) => f()); ro.disconnect(); removeEventListener('keydown', tecla); } };
}
