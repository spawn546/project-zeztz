// Área Render: fila de shots do episódio, render quadro a quadro pela câmera do shot (raster ou
// path tracing conforme o shot), FFmpeg no servidor para MP4/WebM/ProRes e montagem do episódio.
import { h, limpar, secao, aviso, campoSlider } from './comum.js';
import { clonar } from '../estado.js';
import { exportarGLB } from '../motor/exportar.js';
import { sonsParaRender } from '../motor/sons.js';
import { PRESETS, resolverVfx } from '../motor/vfx.js';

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
    let shotsInfo = {}, rodando = !!estado.renderRodando;
    // cancelar mora no estado: sobrevive a sair e voltar da área enquanto o loop antigo continua
    const relSaida = (p) => { const r = p.replace(/\\/g, '/'); const i = r.lastIndexOf('saidas/'); return i >= 0 ? r.slice(i) : r; };
    const cancelado = () => !!estado.cancelarRender;
    const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
    const dur = (ms) => { const s = Math.round(ms / 1000); return s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}` : s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}` : `${s} s`; };
    const salvarCfg = () => localStorage.setItem('estudio.render', JSON.stringify(cfg));
    const escrever = (msg) => { log.push(`${new Date().toLocaleTimeString('pt-BR')} ${msg}`); if (log.length > 300) log.shift(); desenharBaixo(); };

    async function lerShots() {
      await Promise.all(estado.shots.map(async (c) => { shotsInfo[c] = c === estado.shotCaminho ? estado.shot : await api.ler(c).catch(() => null); }));
      desenhar();
    }

    function duracao(s) { const [a, b] = s?.quadros || [0, 0]; return (b - a + 1) / (estado.manifesto.fps || 24); }
    const tc = (seg) => `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(Math.round(seg % 60)).padStart(2, '0')}`;

    /** Trilha de áudio do shot aberto (voz, música, efeitos): entra no vídeo final. */
    function secaoAudio() {
      const s = estado.shot; const au = s?.audio || {};
      const arquivos = estado.arquivos.filter((a) => /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(a));
      const gravar = async (muda) => { const n = clonar(estado.shot); n.audio = { ...n.audio, ...muda }; if (!n.audio.arquivo) delete n.audio; estado.shot = n; await ctx.salvar(estado.shotCaminho, n, 'áudio do shot'); desenhar(); };
      const entrada = h('input', { type: 'file', accept: 'audio/*', style: { display: 'none' }, onchange: async (e) => {
        const a = e.target.files[0]; if (!a) return;
        const destino = `audio/${a.name.replace(/[^\w.\-]+/g, '_')}`;
        await api.salvarBinario(destino, a); if (!estado.arquivos.includes(destino)) estado.arquivos.push(destino);
        await gravar({ arquivo: destino }); aviso(`Áudio anexado ao ${s.id}`, 'ok');
      } });
      return secao(`Áudio do ${s?.id || 'shot'}`, null,
        h('select.campo', { 'aria-label': 'Arquivo de áudio do shot', dica: 'Voz, música ou efeitos que entram no vídeo deste shot. Arquivos ficam na pasta audio do projeto', onchange: (e) => gravar({ arquivo: e.target.value || undefined }) },
          h('option', { value: '' }, 'sem áudio'), arquivos.map((a) => h('option', { value: a, selected: a === au.arquivo }, a.replace('audio/', '')))),
        h('button.tb', { dica: 'Envia um arquivo de áudio do seu computador para o projeto', onclick: () => entrada.click() }, 'Anexar áudio…'), entrada,
        au.arquivo && campoSlider({ rotulo: 'Começa em', unidade: 's', min: 0, max: 120, passo: 0.1, valor: au.inicio_s || 0, dica: 'Pula o começo do arquivo: o shot usa o áudio a partir daqui', aoSoltar: (v) => gravar({ inicio_s: v }) }),
        au.arquivo && campoSlider({ rotulo: 'Volume', min: 0, max: 2, passo: 0.05, valor: au.volume ?? 1, dica: '1 mantém o volume original', aoSoltar: (v) => gravar({ volume: v }) }),
        au.arquivo && h('audio', { controls: true, src: `/api/arquivo?caminho=${encodeURIComponent(au.arquivo)}`, style: { width: '100%', height: '32px' } }));
    }

    /** Módulo de VFX do shot aberto: último estágio antes do render (só pela câmera do shot). */
    let lutsBiblioteca = null;
    function secaoVfx() {
      const s = estado.shot; if (!s) return null;
      if (!lutsBiblioteca) { lutsBiblioteca = []; fetch('/luts/catalogo.json').then((r) => r.json()).then((j) => { lutsBiblioteca = j.luts; desenhar(); }).catch(() => {}); }
      const lutsProjeto = estado.arquivos.filter((a) => /\.cube$/i.test(a));
      const v = s.vfx, c = resolverVfx(v);
      const gravar = async (muda, descricao = 'VFX') => {
        const n = clonar(estado.shot);
        n.vfx = muda === null ? undefined : { ...(n.vfx || {}), ...muda };
        if (!n.vfx) delete n.vfx;
        estado.shot = n; await ctx.salvar(estado.shotCaminho, n, descricao); ctx.cena.usarCameraShot = true; await ctx.montarCena(); desenhar();
      };
      const sl = (rotulo, campo, min, max, passo, dica, ler = (x) => x[campo], escrever = (x) => ({ [campo]: x })) => campoSlider({ rotulo, min, max, passo, valor: ler(c), dica, aoSoltar: (x) => gravar(escrever(x)) });
      return secao('VFX do ' + s.id, h('span.etiqueta', { style: { color: 'var(--texto2)' }, dica: 'Só aparece pela câmera do shot e no render' }, v ? 'ligado' : 'desligado'),
        h('label.lbl', 'Preset'),
        h('select.campo', { 'aria-label': 'Preset de VFX', dica: 'Câmera corporal, drone, filme, VHS, térmica ou visão noturna. Os campos abaixo ajustam por cima do preset', onchange: (e) => (e.target.value ? gravar({ preset: e.target.value }, 'VFX: preset ' + e.target.value) : gravar(null, 'VFX desligado')) },
          h('option', { value: '' }, 'sem VFX'), Object.keys(PRESETS).map((k) => h('option', { value: k, selected: v?.preset === k }, k.replace('_', ' ')))),
        c && [
          h('label.lbl', 'LUT'),
          h('select.campo', { 'aria-label': 'LUT de cor', dica: 'Tabela de cor 3D (.cube). As da biblioteca ficam em web/luts; as do projeto, em qualquer pasta dele', onchange: (e) => gravar({ lut: e.target.value || null }, 'VFX: LUT') },
            h('option', { value: '' }, 'nenhuma'), (lutsBiblioteca || []).map((l) => h('option', { value: l, selected: c.lut === l }, l.replace('_', ' '))), lutsProjeto.map((l) => h('option', { value: l, selected: c.lut === l }, l))),
          sl('Força da LUT', 'lut_forca', 0, 1, 0.05, 'Mistura entre a cor graduada e a LUT'),
          sl('Lente', 'lente', -0.3, 0.8, 0.01, 'Distorção de barril (positivo, lente grande-angular) ou almofada (negativo)'),
          sl('Zoom', 'zoom', 1, 1.3, 0.01, 'Recorta as bordas que a lente e o tremor deixariam vazias'),
          sl('Aberração', 'aberracao', 0, 0.02, 0.0005, 'Separação de vermelho e azul nas bordas'),
          sl('Nitidez', 'nitidez', -1, 2, 0.05, 'Nitidez digital de câmera barata; negativo amacia'),
          sl('Tremor', 'tremor', 0, 0.03, 0.0005, 'Câmera na mão: amplitude do balanço', (x) => x.tremor.amp, (x) => ({ tremor: { ...(estado.shot.vfx?.tremor || {}), amp: x } })),
          sl('Ruído', 'ruido', 0, 0.25, 0.005, 'Ruído de sensor, mais forte no escuro'),
          sl('Ruído de cor', 'ruido_cor', 0, 0.15, 0.005, 'Pontos coloridos do sensor'),
          sl('Linhas', 'linhas', 0, 0.5, 0.01, 'Linhas de varredura (VHS, monitor)'),
          sl('Exposição oscilando', 'bombeio', 0, 0.2, 0.005, 'Exposição automática procurando o ponto'),
          sl('Vinheta', 'vinheta', 0, 1, 0.01, 'Escurece as bordas'),
          sl('Barras', 'barras', 0, 0.2, 0.005, 'Faixas pretas de cinema'),
          h('label.lbl', 'HUD'),
          h('select.campo', { 'aria-label': 'HUD', dica: 'Interface do aparelho desenhada por cima da imagem', onchange: (e) => gravar({ hud: { ...(estado.shot.vfx?.hud || {}), tipo: e.target.value } }, 'VFX: HUD') },
            ['nenhum', 'bodycam', 'drone'].map((k) => h('option', { value: k, selected: (c.hud?.tipo || 'nenhum') === k }, k))),
          c.hud?.tipo !== 'nenhum' && h('input.campo', { 'aria-label': 'Texto do HUD', placeholder: 'texto extra no HUD', value: c.hud?.texto || '', dica: 'Linha de texto livre (identificação, missão, alvo)', onchange: (e) => gravar({ hud: { ...(estado.shot.vfx?.hud || {}), texto: e.target.value } }, 'VFX: texto do HUD') }),
          c.hud?.tipo !== 'nenhum' && h('input.campo', { 'aria-label': 'Identificação no HUD', placeholder: 'identificação', value: c.hud?.unidade || '', dica: 'Nome da unidade ou do drone', onchange: (e) => gravar({ hud: { ...(estado.shot.vfx?.hud || {}), unidade: e.target.value } }, 'VFX: identificação') }),
        ]);
    }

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
          h('label.lbl', 'Pasta de destino'),
          h('div.linha', { style: { gap: '6px' } },
            h('span.etiqueta.mono', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', direction: 'rtl', textAlign: 'left' }, dica: cfg.pasta || 'Pasta saidas dentro do projeto' }, cfg.pasta || 'saidas do projeto'),
            h('button.tb.peq', { dica: 'Escolher em qual pasta do computador os vídeos e o GLB são salvos', onclick: async () => {
              const r = await fetch('/api/sistema/escolher-pasta?titulo=' + encodeURIComponent('Onde salvar o render') + (cfg.pasta ? '&inicial=' + encodeURIComponent(cfg.pasta) : '')).then((x) => x.json()).catch(() => ({}));
              if (r.pasta) { cfg.pasta = r.pasta; salvarCfg(); desenhar(); }
            } }, 'Escolher…'),
            cfg.pasta && h('button.tb.peq', { 'aria-label': 'Voltar para a pasta saidas do projeto', dica: 'Voltar para a pasta saidas do projeto', onclick: () => { delete cfg.pasta; salvarCfg(); desenhar(); } }, '×')),
          h('label.linha', { dica: 'Exporta também a cena com a animação em GLB, para abrir em qualquer visualizador', style: { fontSize: '12px' } },
            h('input', { type: 'checkbox', checked: cfg.glb, onchange: (e) => { cfg.glb = e.target.checked; salvarCfg(); } }), 'Arquivo da animação (GLB)')),
        secaoAudio(),
        secaoVfx(),
        secao('Renderizar', null,
          h('button.cta', { disabled: rodando || !marcados.size, dica: 'Um vídeo por shot marcado, na pasta de destino', onclick: () => rodarFila(false) }, rodando ? 'Renderizando…' : `Renderizar ${plural(marcados.size, 'shot', 'shots')}`),
          h('button.tb', { disabled: rodando || marcados.size < 2, dica: 'Junta os shots marcados, em ordem, num vídeo só', onclick: () => rodarFila(true) }, 'Montar episódio'),
          rodando && h('button.tb.perigo', { disabled: cancelado(), dica: 'Para no fim do quadro atual; os quadros já feitos ficam na pasta do job', onclick: () => { estado.cancelarRender = true; desenhar(); } }, cancelado() ? 'Cancelando…' : 'Cancelar render')));
      desenharBaixo();
    }

    function desenharBaixo() {
      if (estado.area !== 'render') return; // o loop continua em segundo plano sem pisar na timeline das outras áreas
      limpar(baixo,
        h('div', { style: { display: 'flex', flex: 1, minHeight: 0 } },
          h('div', { style: { flex: 1.3, overflowY: 'auto', borderRight: '1px solid var(--borda)' } },
            h('table.tabela', h('thead', h('tr', ['Job', 'Motor', 'Quadros', 'Progresso', 'Saída'].map((x) => h('th', x)))),
              h('tbody', !fila.length ? h('tr', h('td', { colSpan: 5, style: { color: 'var(--fraco)' } }, 'Fila vazia.'))
                : fila.slice().reverse().map((j) => h('tr',
                  h('td.mono', j.nome), h('td', j.motor), h('td.mono', `${j.feitos}/${j.total}`, j.eta && h('div', { style: { fontSize: '10.5px', color: 'var(--fraco)' } }, j.eta)),
                  h('td', h('div.linha', h('div.barra-prog' + (j.status === 'codificando' ? '.indeterminada' : ''), { style: { flex: 1 } }, h('div', { style: { width: `${(j.feitos / j.total) * 100}%`, background: j.erro ? 'var(--ruim)' : '' } })), h('span.mono', { style: { fontSize: '11px', width: '38px' } }, `${Math.round((j.feitos / j.total) * 100)}%`))),
                  h('td.mono', { style: { fontSize: '11px', color: j.erro ? 'var(--ruim)' : 'var(--texto2)' } }, j.erro || (j.saidas?.length ? j.saidas.map((s) => h('a', { href: `/api/arquivo?caminho=${encodeURIComponent(relSaida(s.arquivo))}`, target: '_blank', style: { color: 'var(--sel)', marginRight: '8px' } }, s.arquivo.split(/[\\/]/).pop())) : j.status === 'codificando' ? 'codificando vídeo…' : j.status))))))),
          h('div', { style: { flex: 1, overflowY: 'auto', padding: '8px 12px', fontFamily: 'var(--mono)', fontSize: '11px', color: 'var(--texto2)', lineHeight: 1.6 } },
            log.length ? log.slice(-80).map((l) => h('div', l)) : h('div', { style: { color: 'var(--fraco)' } }, 'Log do render aparece aqui.'))));
      const l = baixo.querySelector('div > div:last-child'); if (l) l.scrollTop = l.scrollHeight;
    }

    /** Renderiza um shot (ou continua um job de episódio). Também é chamado pelo MCP. */
    async function renderizarShot({ caminho = estado.shotCaminho, job, inicioN = 0, largura, passo = cfg.passo, motorForcado } = {}) {
      if (caminho !== estado.shotCaminho) await ctx.abrirShot(caminho);
      const s = estado.shot;
      // vertical: a resolução nomeada vale para o lado curto (1080p vertical = 1080x1920)
      const w = largura || (motor.cena.proporcao < 1 ? RESOLUCOES[cfg.res][1] : RESOLUCOES[cfg.res][0]);
      const m = motorForcado || s.render?.motor || 'raster';
      if (m === 'path' && s.render?.config) motor.aplicarConfig(s.render.config);
      const [ini, fim] = s.quadros;
      if (m === 'raster') { ctx.irQuadro(ini); const ta = performance.now(); await motor.cena.aquecer?.(); escrever(`${s.id}: materiais compilados em ${((performance.now() - ta) / 1000).toFixed(1)} s`); }
      const nome = job || `${s.episodio}_${s.id}_${Date.now().toString(36)}`;
      const item = { nome, motor: m, total: Math.floor((fim - ini) / passo) + 1, feitos: 0, status: 'rendendo' };
      fila.push(item); desenharBaixo();
      escrever(`${s.id}: ${item.total} quadros, ${m}, ${w}px`);
      const t0 = performance.now();
      const qAntes = estado.quadro;
      let n = inicioN;
      for (let q = ini; q <= fim; q += passo) {
        if (cancelado()) throw new Error('cancelado por você');
        ctx.irQuadro(q);
        const tc = performance.now();
        const blob = await motor.capturar({ largura: w, camera: 'shot', motor: m, manter: true });
        const te = performance.now();
        await api.enviarQuadro(nome, n++, blob);
        console.debug('[render]', s.id, q, 'captura', Math.round(te - tc), 'envio', Math.round(performance.now() - te));
        item.feitos++;
        const porQ = (performance.now() - t0) / item.feitos;
        item.eta = `${dur(performance.now() - t0)} · ${(porQ / 1000).toFixed(1)} s/quadro · faltam ~${dur(porQ * (item.total - item.feitos))}`;
        document.title = `${Math.round((item.feitos / item.total) * 100)}% · ${s.id} · Project Zeztz`;
        if (item.feitos % 12 === 0 || item.feitos === item.total) { escrever(`${s.id}: ${item.feitos}/${item.total} · ${((performance.now() - t0) / item.feitos / 1000).toFixed(2)} s/quadro`); }
        else desenharBaixo();
      }
      ctx.irQuadro(qAntes);
      const fpsShot = estado.manifesto.fps || 24;
      const sons = sonsParaRender(s.sons, await ctx.catalogoSons(), ini, fpsShot, (inicioN * passo) / fpsShot);
      return { item, proximoN: n, sons };
    }

    async function finalizar(item, nome, passo, sons = []) {
      item.status = 'codificando'; desenharBaixo();
      const fps = Math.round((estado.manifesto.fps || 24) / passo);
      const au = nome.includes("_montagem_") ? estado.manifesto.audio_episodio : estado.shot?.audio;
      const r = await api.finalizarRender(item.nome, { fps, formatos: cfg.formatos.length ? cfg.formatos : ['mp4'], nome, sons, ...(cfg.pasta ? { pasta: cfg.pasta } : {}), ...(au?.arquivo ? { audio: au.arquivo, audio_inicio: au.inicio_s || 0, audio_volume: au.volume ?? 1 } : {}) });
      if (sons.length) escrever(`som: ${sons.length} eventos mixados`);
      if (au?.arquivo) escrever(`áudio: ${au.arquivo}`);
      item.saidas = r.saidas; item.status = 'pronto';
      r.saidas.forEach((x) => escrever(`pronto: ${x.arquivo}`));
      return r;
    }

    async function rodarFila(montar) {
      if (rodando) { aviso('Já existe um render em andamento', 'erro'); return []; }
      rodando = estado.renderRodando = true; estado.cancelarRender = false; desenhar();
      const segurar = (e) => { e.preventDefault(); e.returnValue = ''; };
      addEventListener('beforeunload', segurar);
      document.body.classList.add('renderizando');
      const tituloAntes = 'Project Zeztz';
      const caminhoAntes = estado.shotCaminho;
      // a câmera do shot fica ligada o job inteiro: alternar viewport/shot a cada quadro liga e
      // desliga o pós-processo e recompila o pipeline (dezenas de segundos por quadro)
      const camAntes = ctx.cena.usarCameraShot; ctx.cena.usarCameraShot = true;
      const resultados = [];
      try {
        const ordem = estado.shots.filter((c) => marcados.has(c));
        if (montar) {
          const job = `${(shotsInfo[ordem[0]]?.episodio || 'EP')}_montagem_${Date.now().toString(36)}`;
          let n = 0, ultimo; const sons = [];
          for (const c of ordem) { const r = await renderizarShot({ caminho: c, job, inicioN: n }); n = r.proximoN; ultimo = r.item; ultimo.status = 'parcial'; sons.push(...r.sons); }
          ultimo.total = n; ultimo.feitos = n;
          resultados.push(await finalizar(ultimo, job, cfg.passo, sons));
        } else for (const c of ordem) {
          const { item, sons } = await renderizarShot({ caminho: c });
          const s = estado.shot;
          resultados.push(await finalizar(item, `${s.episodio}_${s.id}`, cfg.passo, sons));
          if (cfg.glb) { const bin = await exportarGLB(ctx.cena, s, { fps: estado.manifesto.fps || 24 }); const g = await api.salvarBinario(`${s.episodio}_${s.id}.glb`, new Blob([bin]), cfg.pasta); ctx.irQuadro(estado.quadro); escrever(`GLB: ${g.arquivo}`); }
        }
        aviso('Render concluído: arquivos em ' + (cfg.pasta || 'saidas do projeto'), 'ok', { fixo: true });
        try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('Project Zeztz', { body: 'Render concluído' }); } catch {}
      } catch (e) {
        escrever('erro: ' + e.message); aviso('Render parou: ' + e.message, 'erro');
        const ult = fila[fila.length - 1]; if (ult && ult.status !== 'pronto') ult.erro = e.message;
      } finally {
        ctx.cena.usarCameraShot = camAntes;
        ctx.cena.capturando = false; ctx.cena.redimensionar(); ctx.cena.sujo = true;
        rodando = estado.renderRodando = false; estado.cancelarRender = false;
        removeEventListener('beforeunload', segurar);
        document.body.classList.remove('renderizando'); document.title = tituloAntes;
        if (estado.shotCaminho !== caminhoAntes) await ctx.abrirShot(caminhoAntes);
        desenhar();
      }
      return resultados;
    }

    ctx.renderizarShot = async (a = {}) => {
      if (a.caminho) { marcados.clear(); marcados.add(a.caminho); }
      if (a.caminhos) { marcados.clear(); a.caminhos.forEach((c) => marcados.add(c)); }
      if (a.formatos) cfg.formatos = a.formatos;
      if (a.passo) cfg.passo = a.passo;
      if (a.pasta !== undefined) cfg.pasta = a.pasta || undefined;
      if (a.resolucao != null) cfg.res = RESOLUCOES.findIndex((r) => r[2] === a.resolucao || r[0] === a.resolucao) >= 0 ? RESOLUCOES.findIndex((r) => r[2] === a.resolucao || r[0] === a.resolucao) : cfg.res;
      desenhar();
      const r = await rodarFila(!!a.montar);
      return { ok: true, saidas: (r || []).flatMap((x) => x.saidas || []), log: log.slice(-10) };
    };

    const offs = [ctx.ouvir('arquivo', lerShots)];
    desenhar(); lerShots();
    return { desmontar() { offs.forEach((f) => f()); } };
  },
};
