// Popup discreto do andamento dos pedidos: na fila (com posição), Claude executando, devolvido
// e de volta à fila, pronto para você revisar. Compara o estado anterior de cada ticket.
import { h } from './comum.js';

const anteriores = new Map();
let primeira = true;
const ativos = new Map(); // id → elemento do popup

const NA_FILA = ['aberto', 'devolvido'];

function fila(tickets) {
  return tickets.filter((t) => NA_FILA.includes(t.status)).sort((a, b) => (a.devolvido_em || a.criado_em || a.id) - (b.devolvido_em || b.criado_em || b.id));
}

function textoPara(t, tickets, antes) {
  const f = fila(tickets); const pos = f.findIndex((x) => x.id === t.id) + 1;
  const executando = tickets.find((x) => x.status === 'aplicando');
  switch (t.status) {
    case 'aberto': return { icone: 'fila', titulo: 'Pedido na fila', sub: pos === 1 && !executando ? 'É o próximo: Claude começa assim que pegar' : `Posição ${pos} na fila${executando ? ` · Claude está no #${executando.id}` : ''}`, fixo: false };
    case 'devolvido': return { icone: 'volta', titulo: 'Devolvido para Claude', sub: `Voltou para a fila na posição ${pos} com o seu comentário`, fixo: false };
    case 'aplicando': return { icone: 'gira', titulo: antes === 'devolvido' ? 'Claude retomou o pedido' : 'Claude começou o pedido', sub: 'Executando agora. Você vê as mudanças ao vivo no viewport', fixo: true };
    case 'aguardando': return { icone: 'pronto', titulo: 'Pronto para você revisar', sub: 'Compare antes e depois e aprove ou devolva', fixo: true, acao: 'Revisar' };
    case 'aprovado': return { icone: 'ok', titulo: 'Pedido aprovado', sub: 'Fechado', fixo: false };
    default: return null;
  }
}

const ICONE = {
  fila: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  volta: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  pronto: '<path d="M20 6 9 17l-5-5"/>',
  ok: '<path d="M20 6 9 17l-5-5"/>',
};

export function atualizarNotificacoes(ctx, tickets) {
  const camada = document.getElementById('notificacoes');
  for (const t of tickets) {
    const antes = anteriores.get(t.id);
    anteriores.set(t.id, t.status);
    if (primeira) { if (['aplicando', 'aguardando'].includes(t.status)) mostrar(ctx, camada, t, tickets, null); continue; }
    if (antes === t.status) { if (NA_FILA.includes(t.status) && ativos.has(t.id)) mostrar(ctx, camada, t, tickets, antes, true); continue; }
    mostrar(ctx, camada, t, tickets, antes);
  }
  primeira = false;
}

function mostrar(ctx, camada, t, tickets, antes, soAtualizar = false) {
  const info = textoPara(t, tickets, antes);
  const velho = ativos.get(t.id);
  if (!info) { velho?.remove(); ativos.delete(t.id); return; }
  if (soAtualizar && !velho) return;
  const fechar = () => { el.classList.add('saindo'); setTimeout(() => el.remove(), 180); ativos.delete(t.id); };
  const el = h('div.notif.' + info.icone, { role: 'status' },
    h('span.notif-icone', info.icone === 'gira' ? h('span.girando') : { html: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONE[info.icone]}</svg>` }),
    h('div.notif-corpo',
      h('div.notif-titulo', info.titulo, h('span.mono', ` #${t.id}`)),
      h('div.notif-assunto', t.titulo),
      h('div.notif-sub', info.sub)),
    h('div.notif-acoes',
      info.acao && h('button.tb.peq', { onclick: () => { ctx.estado.ticketAberto = t.id; ctx.trocarArea('revisao'); ctx.emitir('tickets'); fechar(); } }, info.acao),
      h('button.olho', { 'aria-label': 'Fechar aviso', dica: 'Fechar', onclick: fechar }, '✕')));
  if (velho) velho.replaceWith(el); else camada.prepend(el);
  ativos.set(t.id, el);
  // enquanto executa ou aguarda, fica; os outros somem sozinhos
  for (const [id, e] of ativos) if (id !== t.id && e.dataset.fixo !== '1' && !e.isConnected) ativos.delete(id);
  el.dataset.fixo = info.fixo ? '1' : '0';
  if (!info.fixo) setTimeout(() => { if (ativos.get(t.id) === el) fechar(); }, 7000);
  // passou de aplicando para outro estado: o popup antigo é substituído acima
}

/** Indicador de salvamento no topo: "salvando…" e "salvo". */
export function indicadorSalvo() {
  const el = document.getElementById('salvo');
  let timer;
  return {
    salvando() { clearTimeout(timer); el.textContent = 'salvando…'; el.className = 'salvo salvando'; },
    salvo(desc) { el.textContent = 'salvo'; el.className = 'salvo ok'; el.dataset.dica = `Último ajuste salvo: ${desc}. Ctrl+Z desfaz`; timer = setTimeout(() => { el.className = 'salvo'; }, 2500); },
    erro(msg) { el.textContent = 'não salvou'; el.className = 'salvo erro'; el.dataset.dica = msg; },
  };
}
