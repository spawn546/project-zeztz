// Área Render: fila de shots do episódio, render quadro a quadro pela câmera do shot (raster ou
// path tracing conforme o shot), FFmpeg no servidor para MP4/WebM/ProRes e montagem do episódio.
import { h, limpar, secao, aviso } from './comum.js';
import { exportarGLB } from '../motor/exportar.js';

const RESOLUCOES = [[1280, 720, '720p'], [1920, 1080, '1080p'], [2560, 1440, '1440p'], [3840, 2160, '4K']];

export default {
  id: 'render', nome: 'Render', dica: 'Fila de render, export de vídeo e montagem do episódio',
  montar(ctx) {
    const { estado, motor, api } = ctx;
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir'), baixo = document.getElementById('painel-baixo');
    const cfg = Object.assign({ res: 0, passo: 1, formatos: ['mp4'], glb: false }, JSON.parse(localStorage.getItem('estudio.render') || '{}'));
    const marcados = new Set([estado.shotCaminho]);
    const fila = ctx.estado.filaRender ||= [];
    const log = ctx.estado.logRender ||= [];
    let shotsInfo = {}, rodando = !!estado.renderRodando, cancelar = false;
    const salvarCfg = () => localStorage.setItem('estudio.render', JSON.stringify(cfg));
    const escrever = (msg) => { log.push(`${new Date().toLocaleTimeString('pt-BR')} ${msg}`); if (log.length > 300) log.shift(); desenharBaixo(); };

    async function lerShots() {
      await Promise.all(estado.shots.map(async (c) => { shotsInfo[c] = c === estado.shotCaminho ? estado.shot : await api.ler(c).catch(() => null); }));
      desenhar();
    }

    function duracao(s) { const [a, b] = s?.quadros || [0, 0]; return (b - a + 1) / (estado.manifesto.fps || 24); }
    const tc = (seg) => `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(Math.round(seg % 60)).padStart(2, '0')}`;

    function desenhar() {
      const total = [...marcados].reduce((s, c) => s + duracao(shotsInfo[c]), 0);
      limpar(esq,
        secao('Shots', h('span.etiqueta', { style: { color: 'var(--texto2)' }, dica: 'Duração somada dos shots marcados' }, tc(total)),
          estado.shots.map((c) => { const s = shotsInfo[c]; return h('label.cartao' + (marcados.has(c) ? '.sel' : ''), { style: { cursor: 'pointer' } },
            h('div.linha', h('input', { type: 'checkbox', checked: marcados.has(c), onchange: (e) => { e.target.checked ? marcados.add(c) : marcados.delete(c); desenhar(); } }),
              h('b', { style: { fontWeight: 500 } }, c.replace('episodios/', '').replace('.json', '')), h('span.etiqueta', { style: { marginLeft: 'auto' } }, tc(duracao(s)))),
            s && h('span.etiqueta', { style: { color: 'var(--fraco)' } }, `${s.render?.motor === 'path' ? 'path · ' + (s.render.preset || 'Próprio') : 'raster'} · portão ${s.portao || '?'}`)); })));
      limpar(dir,
        secao('Saída', null,
          h('label.lbl', 'Resolução'),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' } }, RESOLUCOES.map(([, , n], i) => h('button.tb.peq', { 'aria-pressed': String(cfg.res === i), onclick: () => { cfg.res = i; salvarCfg(); desenhar(); } }, n))),
          h('label.lbl', 'Quadros'),
          h('div.alternador', { role: 'group' },
            h('button', { 'aria-pressed': String(cfg.passo === 1), dica: 'Todos os quadros', onclick: () => { cfg.passo = 1; salvarCfg(); desenhar(); } }, 'Todos'),
            h('button', { 'aria-pressed': String(cfg.passo === 2), dica: 'Um sim, um não: prova rápida pela metade do tempo', onclick: () => { cfg.passo = 2; salvarCfg(); desenhar(); } }, 'Prova (1 em 2)')),
          h('label.lbl', 'Formatos'),
          h('div.linha', { style: { flexWrap: 'wrap' } }, [['mp4', 'MP4 H.264', 'Para enviar e publicar'], ['webm', 'WebM VP9', 'Para web'], ['prores', 'ProRes 422 HQ', 'Para edição e cor']].map(([f, n, d]) => h('label.linha', { dica: d, style: { fontSize: '12px' } },
            h('input', { type: 'checkbox', checked: cfg.formatos.includes(f), onchange: (e) => { cfg.formatos = e.target.checked ? [...cfg.formatos, f] : cfg.formatos.filter((x) => x !== f); salvarCfg(); } }), n))),
          h('label.linha', { dica: 'Exporta também a cena com a animação em GLB, para abrir em qualquer visualizador', style: { fontSize: '12px' } },
            h('input', { type: 'checkbox', checked: cfg.glb, onchange: (e) => { cfg.glb = e.target.checked; salvarCfg(); } }), 'Arquivo da animação (GLB)')),
        secao('Renderizar', null,
          h('button.cta', { disabled: rodando || !marcados.size, dica: 'Um vídeo por shot marcado, na pasta saidas do projeto', onclick: () => rodarFila(false) }, `Renderizar ${marcados.size} shot(s)`),
          h('button.tb', { disabled: rodando || marcados.size < 2, dica: 'Junta os shots marcados, em ordem, num vídeo só', onclick: () => rodarFila(true) }, 'Montar episódio'),
          rodando && h('button.tb', { onclick: () => { cancelar = true; } }, 'Cancelar')));
      desenharBaixo();
    }

    function desenharBaixo() {
      limpar(baixo,
        h('div', { style: { display: 'flex', flex: 1, minHeight: 0 } },
          h('div', { style: { flex: 1.3, overflowY: 'auto', borderRight: '1px solid var(--borda)' } },
            h('table.tabela', h('thead', h('tr', ['Job', 'Motor', 'Quadros', 'Progresso', 'Saída'].map((x) => h('th', x)))),
              h('tbody', !fila.length ? h('tr', h('td', { colSpan: 5, style: { color: 'var(--fraco)' } }, 'Fila vazia.'))
                : fila.slice().reverse().map((j) => h('tr',
                  h('td.mono', j.nome), h('td', j.motor), h('td.mono', `${j.feitos}/${j.total}`),
                  h('td', h('div.linha', h('div.barra-prog', { style: { flex: 1 } }, h('div', { style: { width: `${(j.feitos / j.total) * 100}%`, background: j.erro ? 'var(--ruim)' : '' } })), h('span.mono', { style: { fontSize: '11px', width: '38px' } }, `${Math.round((j.feitos / j.total) * 100)}%`))),
                  h('td.mono', { style: { fontSize: '11px', color: j.erro ? 'var(--ruim)' : 'var(--texto2)' } }, j.erro || (j.saidas || []).map((s) => s.arquivo.split(/[\\/]/).pop()).join(', ') || j.status)))))),
          h('div', { style: { flex: 1, overflowY: 'auto', padding: '8px 12px', fontFamily: 'var(--mono)', fontSize: '11px', color: 'var(--texto2)', lineHeight: 1.6 } },
            log.length ? log.slice(-80).map((l) => h('div', l)) : h('div', { style: { color: 'var(--fraco)' } }, 'Log do render aparece aqui.'))));
      const l = baixo.querySelector('div > div:last-child'); if (l) l.scrollTop = l.scrollHeight;
    }

    /** Renderiza um shot (ou continua um job de episódio). Também é chamado pelo MCP. */
    async function renderizarShot({ caminho = estado.shotCaminho, job, inicioN = 0, largura, passo = cfg.passo, motorForcado } = {}) {
      if (caminho !== estado.shotCaminho) await ctx.abrirShot(caminho);
      const s = estado.shot;
      const [w] = largura ? [largura] : RESOLUCOES[cfg.res];
      const m = motorForcado || s.render?.motor || 'raster';
      if (m === 'path' && s.render?.config) motor.aplicarConfig(s.render.config);
      const [ini, fim] = s.quadros;
      const nome = job || `${s.episodio}_${s.id}_${Date.now().toString(36)}`;
      const item = { nome, motor: m, total: Math.floor((fim - ini) / passo) + 1, feitos: 0, status: 'rendendo' };
      fila.push(item); desenharBaixo();
      escrever(`${s.id}: ${item.total} quadros, ${m}, ${w}px`);
      const t0 = performance.now();
      const qAntes = estado.quadro;
      let n = inicioN;
      for (let q = ini; q <= fim; q += passo) {
        if (cancelar) throw new Error('cancelado');
        ctx.irQuadro(q);
        const blob = await motor.capturar({ largura: w, camera: 'shot', motor: m });
        await api.enviarQuadro(nome, n++, blob);
        item.feitos++;
        if (item.feitos % 12 === 0 || item.feitos === item.total) { escrever(`${s.id}: ${item.feitos}/${item.total} · ${((performance.now() - t0) / item.feitos / 1000).toFixed(2)} s/quadro`); }
        else desenharBaixo();
      }
      ctx.irQuadro(qAntes);
      return { item, proximoN: n };
    }

    async function finalizar(item, nome, passo) {
      item.status = 'codificando'; desenharBaixo();
      const fps = Math.round((estado.manifesto.fps || 24) / passo);
      const r = await api.finalizarRender(item.nome, { fps, formatos: cfg.formatos.length ? cfg.formatos : ['mp4'], nome });
      item.saidas = r.saidas; item.status = 'pronto';
      r.saidas.forEach((x) => escrever(`pronto: ${x.arquivo}`));
      return r;
    }

    async function rodarFila(montar) {
      if (rodando) return; rodando = estado.renderRodando = true; cancelar = false; desenhar();
      const caminhoAntes = estado.shotCaminho;
      const resultados = [];
      try {
        const ordem = estado.shots.filter((c) => marcados.has(c));
        if (montar) {
          const job = `${(shotsInfo[ordem[0]]?.episodio || 'EP')}_montagem_${Date.now().toString(36)}`;
          let n = 0, ultimo;
          for (const c of ordem) { const r = await renderizarShot({ caminho: c, job, inicioN: n }); n = r.proximoN; ultimo = r.item; ultimo.status = 'parcial'; }
          ultimo.total = n; ultimo.feitos = n;
          resultados.push(await finalizar(ultimo, job, cfg.passo));
        } else for (const c of ordem) {
          const { item } = await renderizarShot({ caminho: c });
          const s = estado.shot;
          resultados.push(await finalizar(item, `${s.episodio}_${s.id}`, cfg.passo));
          if (cfg.glb) { const bin = await exportarGLB(ctx.cena, s, { fps: estado.manifesto.fps || 24 }); const g = await api.salvarBinario(`${s.episodio}_${s.id}.glb`, new Blob([bin])); ctx.irQuadro(estado.quadro); escrever(`GLB: ${g.arquivo}`); }
        }
        aviso('Render concluído: arquivos na pasta saidas do projeto');
      } catch (e) {
        escrever('erro: ' + e.message); aviso('Render parou: ' + e.message, 'erro');
        const ult = fila[fila.length - 1]; if (ult && ult.status !== 'pronto') ult.erro = e.message;
      } finally {
        rodando = estado.renderRodando = false;
        if (estado.shotCaminho !== caminhoAntes) await ctx.abrirShot(caminhoAntes);
        desenhar();
      }
      return resultados;
    }

    ctx.renderizarShot = async (a = {}) => {
      if (a.caminho) { marcados.clear(); marcados.add(a.caminho); }
      if (a.formatos) cfg.formatos = a.formatos;
      if (a.passo) cfg.passo = a.passo;
      if (a.resolucao != null) cfg.res = RESOLUCOES.findIndex((r) => r[2] === a.resolucao || r[0] === a.resolucao) >= 0 ? RESOLUCOES.findIndex((r) => r[2] === a.resolucao || r[0] === a.resolucao) : cfg.res;
      desenhar();
      const r = await rodarFila(!!a.montar);
      return { ok: true, saidas: r.flatMap((x) => x.saidas || []), log: log.slice(-10) };
    };

    const offs = [ctx.ouvir('arquivo', lerShots)];
    desenhar(); lerShots();
    return { desmontar() { offs.forEach((f) => f()); } };
  },
};
