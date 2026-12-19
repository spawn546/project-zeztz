// Área Revisão: tickets (seus pedidos e o que Claude fez), antes e depois com cortina arrastável,
// aprovação ou devolução, e os portões do shot.
import { h, limpar, secao, aviso } from './comum.js';
import { blobParaBase64 } from '../motor/render.js';
import { clonar } from '../estado.js';
import { medirEstalos } from '../motor/movimento.js';

export const PORTOES = [
  { id: 'animatic', nome: 'Animatic', dica: 'Tempo e enquadramentos aprovados' },
  { id: 'layout', nome: 'Layout', dica: 'Câmera e posição dos assets' },
  { id: 'animacao', nome: 'Animação', dica: 'Movimento final dos personagens' },
  { id: 'look', nome: 'Look', dica: 'Luz, materiais e render' },
  { id: 'final', nome: 'Final', dica: 'Pronto para exportar' },
];
const STATUS = {
  aberto: ['Aberto', 'var(--texto2)'], aplicando: ['Claude aplicando', 'var(--sel)'], aguardando: ['Aguardando você', 'var(--key)'],
  aprovado: ['Aprovado', 'var(--ok)'], devolvido: ['Devolvido', 'var(--ruim)'], fechado: ['Fechado', 'var(--fraco)'],
};

export default {
  id: 'revisao', nome: 'Revisão', dica: 'Tickets, antes e depois, aprovação e portões do shot',
  montar(ctx) {
    const { estado, cena, api } = ctx;
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir');
    let filtro = 'pendentes', depoisUrl = null;
    // medição de estalos por shot (some quando o shot muda de arquivo)
    let medicao = null, medindo = null;

    function secaoMovimento() {
      const s = estado.shot; if (!s) return null;
      const m = medicao?.caminho === estado.shotCaminho && medicao.texto === JSON.stringify(s) ? medicao.r : null;
      const desatualizada = medicao?.caminho === estado.shotCaminho && !m;
      const bt = h('button.tb', { disabled: !!medindo, dica: 'Passa por todos os quadros do shot e acha estalos: ossos ou câmera que mudam de giro de repente (IK que vira, pé que recua, passada brusca)', onclick: medir },
        medindo ? `Medindo… ${Math.round(medindo * 100)}%` : m ? 'Medir de novo' : 'Medir estalos');
      const corpo = [bt];
      if (desatualizada) corpo.push(h('p.vazio', { style: { padding: 0 } }, 'O shot mudou depois da última medição.'));
      if (m) {
        corpo.push(h('div.linha', { style: { justifyContent: 'space-between' } },
          h('span', { style: { fontSize: '12.5px' } }, m.total ? `${m.total} estalos em ${m.quadros.length} quadros` : 'Nenhum estalo'),
          h('span.etiqueta', { style: { color: 'var(--texto2)' } }, `acima de ${m.limite}°/quadro`)));
        if (m.quadros.length) corpo.push(h('label.lbl', 'Piores quadros'), h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px' } },
          m.quadros.slice(0, 16).map(({ q, n }) => h('button.tb', { dica: `${n} estalos neste quadro: ir até ele`, onclick: () => ctx.irQuadro(q) }, `q${q} · ${n}`))));
        if (m.porAlvo.length) corpo.push(h('label.lbl', 'Por osso'), h('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
          m.porAlvo.slice(0, 12).map((g) => h('button.pop-item', { style: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' }, dica: `Pior salto de ${g.pior}° no quadro ${g.q}: ir até ele`, onclick: () => ctx.irQuadro(g.q) },
            h('span.mono', { style: { fontSize: '12px' } }, g.alvo), h('span.etiqueta', `${g.n}× · pior ${g.pior}° em q${g.q}`)))));
      }
      return secao(`Movimento do ${s.id}`, m ? h('span.etiqueta', { style: { color: m.total ? 'var(--ruim)' : 'var(--ok)' } }, m.total ? 'estalos' : 'limpo') : null, ...corpo);
    }
    async function medir() {
      if (medindo) return;
      const caminho = estado.shotCaminho, texto = JSON.stringify(estado.shot), qAntes = estado.quadro;
      medindo = 0.001; desenhar();
      try {
        const r = await medirEstalos(cena, { aoProgresso: (f) => { medindo = Math.max(0.001, f); const b = dir.querySelector('[data-medindo]'); if (b) b.textContent = `Medindo… ${Math.round(f * 100)}%`; } });
        medicao = { caminho, texto, r };
      } catch (e) { aviso('Não mediu: ' + e.message, 'erro'); }
      medindo = null; ctx.irQuadro(qAntes); desenhar();
    }

    function desenhar() {
      const ts = estado.tickets.slice().sort((a, b) => b.id - a.id);
      const lista = ts.filter((t) => filtro === 'todos' || (filtro === 'pendentes' ? !['aprovado', 'fechado'].includes(t.status) : t.shot === estado.shotCaminho));
      if (!estado.ticketAberto || !ts.some((t) => t.id === estado.ticketAberto)) estado.ticketAberto = lista[0]?.id;
      limpar(esq,
        h('section.sec', h('div.alternador', { role: 'group', 'aria-label': 'Filtro de tickets' },
          [['pendentes', 'Pendentes'], ['shot', 'Deste shot'], ['todos', 'Todos']].map(([v, n]) => h('button', { 'aria-pressed': String(filtro === v), onclick: () => { filtro = v; desenhar(); } }, n)))),
        h('section.sec', { style: { gap: '6px' } }, !lista.length ? h('p.vazio', { style: { padding: 0 } }, 'Sem tickets aqui. Abra a Bandeja (T) no viewport para pedir uma mudança.')
          : lista.map((t) => h('button.cartao' + (t.id === estado.ticketAberto ? '.sel' : ''), { onclick: () => { estado.ticketAberto = t.id; depoisUrl = null; desenhar(); }, dica: t.texto },
            h('div.linha', { style: { justifyContent: 'space-between' } }, h('b.mono', { style: { fontWeight: 500 } }, `#${t.id}`), h('span.etiqueta', { style: { color: STATUS[t.status]?.[1] } }, STATUS[t.status]?.[0] || t.status)),
            h('span', { style: { fontSize: '12.5px' } }, t.titulo),
            h('span.etiqueta', { style: { color: 'var(--fraco)' } }, `${(t.shot || '').replace('episodios/', '').replace('.json', '')} · q${t.quadro} · ${t.tipo || ''}`)))));
      detalhe(ts.find((t) => t.id === estado.ticketAberto));
    }

    function detalhe(t) {
      const s = estado.shot;
      const idx = PORTOES.findIndex((p) => p.id === s?.portao);
      const portoes = secao(`Portões do ${s?.id || 'shot'}`, null,
        h('div', { style: { display: 'flex', gap: '4px' } }, PORTOES.map((p, i) => h('div', { dica: p.dica, style: { flex: 1, textAlign: 'center', fontSize: '11px', padding: '6px 0', borderRadius: '5px', background: i < idx ? '#1d3324' : i === idx ? 'var(--sel-fundo)' : '#1f2024', color: i < idx ? 'var(--ok)' : i === idx ? 'var(--sel-texto)' : 'var(--fraco)' } }, p.nome))),
        idx < PORTOES.length - 1 && h('button.tb', { dica: 'Aprova o portão atual e libera o próximo', onclick: () => avancarPortao(idx) }, `Aprovar ${PORTOES[idx]?.nome || 'Animatic'}`));
      const mov = secaoMovimento(); mov?.querySelector('button.tb')?.setAttribute('data-medindo', '');
      if (!t) return limpar(dir, portoes, mov);
      const antes = `/api/tickets/${t.id}/captura`;
      const comp = h('div', { style: { position: 'relative', borderRadius: '6px', overflow: 'hidden', background: '#0c0d0f', aspectRatio: '16/9', userSelect: 'none' } });
      if (t.captura) {
        const imgA = h('img', { src: antes, alt: 'Antes: captura do pedido', style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } });
        comp.append(imgA);
        if (depoisUrl) {
          const corte = h('div', { style: { position: 'absolute', inset: 0, clipPath: 'inset(0 0 0 50%)' } }, h('img', { src: depoisUrl, alt: 'Depois: estado atual', style: { width: '100%', height: '100%', objectFit: 'cover' } }));
          const linha = h('div', { style: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: '2px', background: 'var(--sel)' } });
          comp.append(corte, linha, h('span.etiqueta', { style: { position: 'absolute', left: '6px', top: '6px', background: '#000a', padding: '2px 5px', borderRadius: '4px' } }, 'antes'),
            h('span.etiqueta', { style: { position: 'absolute', right: '6px', top: '6px', background: '#000a', padding: '2px 5px', borderRadius: '4px' } }, 'depois'));
          const mover = (e) => { const r = comp.getBoundingClientRect(); const p = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)); corte.style.clipPath = `inset(0 0 0 ${p}%)`; linha.style.left = p + '%'; };
          comp.addEventListener('pointerdown', (e) => { comp.setPointerCapture(e.pointerId); mover(e); comp.onpointermove = mover; });
          comp.addEventListener('pointerup', () => { comp.onpointermove = null; });
          comp.dataset.dica = 'Arraste para comparar antes e depois';
        }
      } else comp.append(h('p.vazio', 'Ticket sem captura'));
      const comentario = h('textarea', { rows: 3, placeholder: 'Comentário para Claude (obrigatório ao devolver)', 'aria-label': 'Comentário' });
      limpar(dir,
        secao(`#${t.id} ${t.titulo}`, h('span.etiqueta', { style: { color: STATUS[t.status]?.[1] } }, STATUS[t.status]?.[0] || t.status),
          comp,
          h('div.linha',
            h('button.tb', { dica: 'Renderiza o estado atual na mesma câmera e quadro do pedido', onclick: () => capturarDepois(t) }, depoisUrl ? 'Recapturar depois' : 'Comparar com agora'),
            h('button.tb', { dica: 'Leva o viewport ao quadro e à câmera do pedido', onclick: () => irParaTicket(t) }, 'Ir ao ponto')),
          h('p', { style: { margin: 0, fontSize: '12.5px', lineHeight: 1.55, color: 'var(--texto)' } }, t.texto),
          h('div.meta.mono', { style: { display: 'grid', gridTemplateColumns: '70px 1fr', gap: '3px 8px', fontSize: '11px', color: 'var(--texto2)' } },
            ...[['alvo', t.alvo ? [t.alvo.instancia, t.alvo.parte || t.alvo.luz || t.alvo.osso].filter(Boolean).join(' / ') : 'vista'], ['material', t.alvo?.material], ['UV', t.uv?.join(', ')], ['quadro', t.quadro], ['tipo', t.tipo]].filter(([, v]) => v != null).flatMap(([k, v]) => [h('span', { style: { color: 'var(--fraco)' } }, k), h('span', String(v))]))),
        t.resposta && secao('O que Claude fez', null, h('p', { style: { margin: 0, fontSize: '12.5px', lineHeight: 1.55 } }, t.resposta),
          t.arquivos && h('div.etiqueta', { style: { color: 'var(--fraco)' } }, [].concat(t.arquivos).join(', '))),
        t.arbitro && secao('Árbitro', h('span.etiqueta', { style: { color: t.arbitro.ok ? 'var(--ok)' : 'var(--ruim)' } }, t.arbitro.ok ? 'dentro' : 'fora'),
          (t.arbitro.criterios || []).map((c) => h('div.linha', h('span', { style: { color: c.ok ? 'var(--ok)' : 'var(--ruim)', width: '14px' } }, c.ok ? '✓' : '!'), h('span', { style: { fontSize: '12px' } }, c.nome), c.nota && h('span.etiqueta', { style: { color: 'var(--fraco)', marginLeft: 'auto' } }, c.nota)))),
        secao('Decisão', null, comentario,
          h('div.linha',
            h('button.cta', { disabled: !['aguardando', 'aberto', 'devolvido'].includes(t.status), dica: t.arbitro && !t.arbitro.ok ? 'O árbitro reprovou um critério: aprovar mesmo assim fica registrado' : 'Fecha o ticket como aprovado', onclick: () => decidir(t, 'aprovado', comentario.value) }, t.arbitro && !t.arbitro.ok ? 'Aprovar mesmo assim' : 'Aprovar'),
            h('button.tb', { dica: 'Devolve para Claude com seu comentário', onclick: () => { if (!comentario.value.trim()) { aviso('Escreva o que ainda está errado'); comentario.focus(); return; } decidir(t, 'devolvido', comentario.value); } }, 'Devolver'),
            h('button.tb', { dica: 'Fecha sem aplicar', onclick: () => decidir(t, 'fechado', comentario.value) }, 'Fechar'))),
        portoes, mov);
    }

    async function irParaTicket(t) {
      if (t.shot && t.shot !== estado.shotCaminho) await ctx.abrirShot(t.shot);
      ctx.irQuadro(t.quadro ?? 0);
      if (t.camera?.tipo === 'shot') ctx.alternarCameraShot(true);
      else if (t.camera?.pos) { ctx.alternarCameraShot(false); cena.camera.position.fromArray(t.camera.pos); cena.controles.target.fromArray(t.camera.alvo); cena.controles.update(); }
      cena.sujo = true;
    }

    async function capturarDepois(t) {
      await irParaTicket(t);
      const blob = await ctx.motor.capturar({ largura: 960, camera: t.camera?.tipo === 'shot' ? 'shot' : 'trabalho', motor: 'raster' });
      depoisUrl = URL.createObjectURL(blob);
      desenhar();
      void blobParaBase64;
    }

    async function decidir(t, status, comentario) {
      await api.atualizarTicket(t.id, { status, comentario_usuario: comentario || undefined, decidido_em: Date.now() });
      await ctx.atualizarTickets(); aviso(`Ticket #${t.id}: ${STATUS[status][0].toLowerCase()}`);
    }

    async function avancarPortao(idx) {
      const n = clonar(estado.shot); const prox = PORTOES[Math.max(0, idx + 1)];
      n.portao = prox.id; (n.portoes_aprovados ||= []).push({ portao: PORTOES[Math.max(0, idx)].id, em: new Date().toISOString().slice(0, 10), quem: 'você' });
      estado.shot = n; await ctx.salvar(estado.shotCaminho, n, `portão ${prox.id}`); desenhar();
    }

    const offs = [ctx.ouvir('tickets', desenhar), ctx.ouvir('cena', desenhar)];
    ctx.atualizarTickets().then(desenhar);
    desenhar();
    return { desmontar() { offs.forEach((f) => f()); } };
  },
};
