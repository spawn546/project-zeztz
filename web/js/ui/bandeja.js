// Bandeja: pedido de mudança apontado no modelo. Leva para Claude a captura, o objeto, o material,
// o ponto (mundo e UV), o quadro e a câmera, para que ele reproduza exatamente o que você viu.
import { h, limpar, aviso } from './comum.js';
import { blobParaBase64 } from '../motor/render.js';

let painel = null, alvo = null, captura = null, referencia = null, pinos = null;

const TIPOS = [
  ['textura', 'Textura ou material'], ['forma', 'Forma do modelo'], ['luz', 'Luz'],
  ['animacao', 'Animação'], ['camera', 'Câmera'], ['outro', 'Outro'],
];

export const aberta = () => !!painel;

export function alternar(ctx) { painel ? fechar() : abrir(ctx); ctx.atualizarBarra(); }

export function fechar() { painel?.remove(); painel = null; captura = null; referencia = null; document.getElementById('btn-bandeja')?.setAttribute('aria-pressed', 'false'); }

export function abrir(ctx) {
  fechar();
  const { estado, cena } = ctx;
  alvo = estado.selecao && estado.selecao.tipo !== 'luz' ? { ...estado.selecao, ...(estado.ultimoClique || {}) } : estado.selecao ? { ...estado.selecao } : null;
  painel = h('div.bandeja', { role: 'dialog', 'aria-label': 'Bandeja de pedido', style: { right: '12px', top: '12px' } });
  document.getElementById('vp-sobreposicao').append(painel);
  desenhar(ctx);
  const sair = ctx.ouvir('selecao', ({ sel, extra }) => { if (!painel) return sair(); alvo = sel ? { ...sel, ...extra } : null; capturar(ctx).then(() => desenhar(ctx)); });
  capturar(ctx).then(() => desenhar(ctx));
}

async function capturar(ctx) {
  try {
    const blob = await ctx.motor.capturar({ largura: 960, camera: ctx.cena.usarCameraShot ? 'shot' : 'trabalho', motor: 'raster', ajudantes: false });
    captura = { blob, url: URL.createObjectURL(blob) };
  } catch (e) { console.warn(e); }
}

function desenhar(ctx) {
  if (!painel) return;
  const { estado } = ctx;
  const texto = painel.querySelector('textarea')?.value || '';
  const tipoAtual = painel.querySelector('select')?.value || (alvo?.tipo === 'luz' ? 'luz' : 'textura');
  const meta = alvo ? [
    ['objeto', alvo.tipo === 'luz' ? `luz ${alvo.nome}` : `${alvo.instancia || '?'}${alvo.parte ? ' / ' + alvo.parte : ''}`],
    alvo.material && ['material', alvo.material],
    alvo.uv && ['UV', alvo.uv.map((v) => v.toFixed(2)).join(', ')],
    alvo.ponto && ['ponto', alvo.ponto.map((v) => v.toFixed(2)).join(', ')],
  ].filter(Boolean) : [];
  limpar(painel,
    h('div.linha', { style: { justifyContent: 'space-between' } }, h('h2', { style: { margin: 0, fontSize: '13px' } }, 'Novo pedido para Claude'),
      h('button.tb.peq', { 'aria-label': 'Fechar bandeja', dica: 'Fecha sem enviar | Esc', onclick: fechar }, '✕')),
    !alvo && h('p', { style: { margin: 0, fontSize: '12px', color: 'var(--fraco)' } }, 'Clique no modelo para marcar o ponto exato. Sem ponto, o pedido vale para a vista inteira.'),
    captura && h('img', { src: captura.url, alt: 'Captura do viewport que vai junto com o pedido' }),
    h('div.meta', ...meta.flatMap(([k, v]) => [h('span', { style: { color: 'var(--fraco)' } }, k), h('span', v)]),
      h('span', { style: { color: 'var(--fraco)' } }, 'quadro'), h('span', String(estado.quadro)),
      h('span', { style: { color: 'var(--fraco)' } }, 'shot'), h('span', estado.shotCaminho.replace('episodios/', ''))),
    h('label.lbl', { for: 'band-tipo' }, 'O que mudar'),
    h('select.campo#band-tipo', { dica: 'Ajuda Claude a ir direto na receita certa' }, TIPOS.map(([v, n]) => h('option', { value: v, selected: v === tipoAtual }, n))),
    h('textarea', { placeholder: 'Ex.: o adesivo com o número 07 está grande demais e torto; centralize no peito e reduza 30%.', 'aria-label': 'Descrição do pedido', rows: 4 }, texto),
    h('div.linha',
      h('button.tb', { dica: 'Atualiza a captura com a vista atual', onclick: () => capturar(ctx).then(() => desenhar(ctx)) }, 'Recapturar'),
      h('label.tb', { dica: 'Imagem de como você quer que fique', style: { display: 'inline-flex', alignItems: 'center' } }, referencia ? 'Referência anexada' : 'Anexar referência',
        h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: (e) => { referencia = e.target.files[0]; desenhar(ctx); } }))),
    h('button.cta', { dica: 'Cria o ticket. Claude aplica e devolve antes e depois para você aprovar', onclick: () => enviar(ctx) }, 'Enviar para Claude'));
  painel.querySelector('textarea').value = texto;
}

async function enviar(ctx) {
  const { estado, cena, api } = ctx;
  const texto = painel.querySelector('textarea').value.trim();
  if (!texto) { aviso('Escreva o que você quer mudar'); painel.querySelector('textarea').focus(); return; }
  const t = {
    titulo: texto.split(/[.\n]/)[0].slice(0, 80),
    texto,
    tipo: painel.querySelector('select').value,
    shot: estado.shotCaminho,
    quadro: estado.quadro,
    alvo: alvo ? { tipo: alvo.tipo, instancia: alvo.instancia, parte: alvo.parte, material: alvo.material, luz: alvo.nome, osso: alvo.osso } : null,
    ponto: alvo?.ponto || null,
    uv: alvo?.uv || null,
    camera: { tipo: cena.usarCameraShot ? 'shot' : 'trabalho', pos: cena.camera.position.toArray(), alvo: cena.controles.target.toArray() },
    modo_visual: cena.modoVisual,
    status: 'aberto',
    autor: 'você',
  };
  if (captura) t.captura = await blobParaBase64(captura.blob);
  if (referencia) {
    const nome = `referencias/${Date.now()}-${referencia.name.replace(/[^\w.-]/g, '_')}`;
    await api.salvarBinario(nome, referencia).catch(() => {});
    t.referencia = 'saidas/' + nome;
  }
  const r = await api.criarTicket(t);
  aviso(`Ticket ${r.id} criado. Claude vê o pedido pelo MCP (estudio_tickets).`);
  fechar(); ctx.atualizarBarra(); ctx.atualizarTickets();
}

/** Pinos dos tickets abertos do shot, projetados no viewport. */
export function desenharPinos(ctx) {
  const { estado, cena } = ctx;
  if (!pinos) { pinos = h('div', { style: { position: 'absolute', inset: 0, pointerEvents: 'none' } }); document.getElementById('vp-sobreposicao').append(pinos); }
  const lista = estado.tickets.filter((t) => t.shot === estado.shotCaminho && t.ponto && !['aprovado', 'fechado'].includes(t.status));
  const filhos = [];
  for (const t of lista) {
    const p = cena.projetar(t.ponto); if (!p) continue;
    filhos.push(h('button.pino-ticket', { style: { left: p[0] + 'px', top: p[1] + 'px', pointerEvents: 'auto', cursor: 'pointer', background: t.status === 'aguardando' ? '#f2c94c' : '' }, dica: `Ticket ${t.id} · ${t.status}: ${t.titulo}`, onclick: () => { estado.ticketAberto = t.id; ctx.trocarArea('revisao'); ctx.emitir('tickets'); } }, String(t.id)));
  }
  limpar(pinos, filhos);
}
