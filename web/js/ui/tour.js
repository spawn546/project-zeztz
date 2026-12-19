// Tutorial de interface: tour geral na primeira abertura e um tour curto por área (Ajuda ou F1).
import { h } from './comum.js';

const GERAL = [
  { alvo: '#areas', titulo: 'Áreas de trabalho', texto: 'Cada etapa da produção tem sua área: Animação, Modelagem, Rig, Luz, Biblioteca, Revisão e Render. Todas mostram o mesmo shot.' },
  { alvo: '#viewport', titulo: 'Viewport ao vivo', texto: 'Arraste para orbitar, botão direito para mover, roda para zoom. Clique num objeto para selecionar. Tudo que Claude muda aparece aqui na hora.' },
  { alvo: '#barra-viewport', titulo: 'Ferramentas do viewport', texto: 'Mover, girar e escalar; modos de visualização (argila, arame, normais, UV, ossos) e isolamento para ver só o personagem, só o cenário ou só um objeto.' },
  { alvo: '#btn-bandeja', titulo: 'Bandeja de pedidos', texto: 'Clique num ponto do modelo, abra a bandeja e escreva o que quer mudar. O pedido vai para Claude com a captura, o objeto, o material e o quadro.' },
  { alvo: '#painel-baixo', titulo: 'Timeline', texto: 'Keys por camada: Base, Procedural e Correções. Cada trilha tem mudo (M), solo (S) e trava (L). Espaço toca, setas andam quadro a quadro.' },
  { alvo: '#lateral-dir', titulo: 'Propriedades', texto: 'Ajustes do que está selecionado. O que você muda vira override no shot: dá para promover para a biblioteca ou reverter.' },
  { alvo: '.alternador', titulo: 'Raster ou path tracing', texto: 'Raster é instantâneo. Path tracing é opcional: luz física refinando aos poucos, com amostras e rebatidas que você define na área Luz.' },
  { alvo: '#btn-ajuda', titulo: 'Ajuda', texto: 'Reabre o tour da área em que você está. Atalho: F1.' },
];

const POR_AREA = {
  modelagem: [
    { alvo: '#lateral-esq', titulo: 'Receita do modelo', texto: 'O modelo é uma lista de passos: formas, booleanas, espelho, array, tubo e torno. Desligue um passo para ver o efeito; clique para editar.' },
    { alvo: '#lateral-dir', titulo: 'Parâmetros do passo', texto: 'Tamanho, posição, raio e material do passo selecionado. Os sliders expostos no fim são os ajustes rápidos que a receita oferece.' },
  ],
  rig: [
    { alvo: '#lateral-esq', titulo: 'Pipeline de ossos', texto: 'Template, encaixe, orientação, vínculo, poses de teste e aprovação. Cada etapa mostra se passou.' },
    { alvo: '#lateral-dir', titulo: 'Poses de teste', texto: 'Aplica poses extremas e procura peças que se atravessam. O rig só é aprovado sem falha aberta.' },
  ],
  luz: [
    { alvo: '#lateral-esq', titulo: 'Luzes e isolamento', texto: 'Selecione uma luz para mover no viewport. Isole o set ou o personagem para testar a luz sem distração.' },
    { alvo: '#lateral-dir', titulo: 'Qualidade do path tracing', texto: 'Amostras por pixel, rebatidas, resolução, limite de fireflies e parada por tempo. Escolha um preset ou monte o seu.' },
  ],
  biblioteca: [
    { alvo: '#lateral-esq', titulo: 'Biblioteca da série', texto: 'Personagens, cenários, rigs de luz e templates versionados. Episódios travam a versão que usam, então EP01 e EP02 não divergem.' },
    { alvo: '#lateral-dir', titulo: 'Validador', texto: 'Confere orçamento de triângulos, materiais, rig aprovado e erros da receita antes de o asset entrar num shot.' },
  ],
  revisao: [
    { alvo: '#lateral-esq', titulo: 'Tickets', texto: 'Seus pedidos e o estado de cada um: aberto, aplicando, aguardando você, aprovado.' },
    { alvo: '#lateral-dir', titulo: 'Antes e depois', texto: 'Compare a captura do pedido com o estado atual, aprove ou devolva com um comentário.' },
  ],
  render: [
    { alvo: '#lateral-esq', titulo: 'Shots do episódio', texto: 'Escolha o que renderizar. Cada shot usa o preset dele, raster ou path tracing.' },
    { alvo: '#painel-baixo', titulo: 'Fila e log', texto: 'Quadros vão para o servidor e o FFmpeg monta MP4, WebM ou ProRes na pasta saidas do projeto.' },
  ],
};

let ativo = null;

export function abrirTour(area = 'animacao', { intro = false } = {}) {
  fecharTour();
  const passos = area === 'animacao' ? GERAL : POR_AREA[area] || GERAL;
  const camada = document.getElementById('camada-tour');
  let i = intro ? -1 : 0;
  const fechar = () => { fecharTour(); localStorage.setItem('estudio.tour', '1'); };
  const tecla = (e) => {
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest('button'))) ir(i + 1);
    else if (e.key === 'ArrowLeft') ir(i - 1);
  };
  document.addEventListener('keydown', tecla);
  ativo = { tecla };
  const ir = (n) => {
    if (n >= passos.length) return fechar();
    i = Math.max(intro ? -1 : 0, n);
    if (i === -1) {
      camada.replaceChildren(h('div.fundo', h('div.cartao-tour', { style: { position: 'static' }, role: 'dialog', 'aria-label': 'Boas-vindas' },
        h('span', { html: "<svg width=\"40\" height=\"40\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\"><path d=\"M11 4.6 8.2 1.4M13 4.6l2.8-3.2\" stroke=\"#b9c1cc\" stroke-width=\"1.1\" stroke-linecap=\"round\"/><path d=\"M12 3.2c4.4 0 7.6 2.9 7.6 7.2v2.9c0 3.4-2.2 6.2-5 7.7H9.4c-2.8-1.5-5-4.3-5-7.7v-2.9c0-4.3 3.2-7.2 7.6-7.2z\" fill=\"#121417\" stroke=\"#b9c1cc\" stroke-width=\"1.1\"/><path d=\"M11.3 8.9 5.5 8.3c-.4 2.7.7 5.1 3.2 6.4l2.6-1.7z\" fill=\"#e5173a\"/><path d=\"M12.7 8.9l5.8-.6c.4 2.7-.7 5.1-3.2 6.4l-2.6-1.7z\" fill=\"#e5173a\"/><path d=\"M6.4 9.6l3.6.4M7 11.6l3 .6M14 10l3.6-.4M14 12.2l3-.6\" stroke=\"#ff8a9b\" stroke-width=\".5\" opacity=\".8\"/><path d=\"M12 3.6v5.6\" stroke=\"#b9c1cc\" stroke-width=\".9\"/><path d=\"M10.2 17.4h3.6M10.7 18.9h2.6\" stroke=\"#7d8693\" stroke-width=\".9\" stroke-linecap=\"round\"/></svg>" }),
        h('h2', 'Bem-vindo ao Project Zeztz'),
        h('p', 'Aqui você e Claude fazem animação 3D do zero em three.js: modelos por receita, rig, animação por camadas, luz raster ou path tracing e render para vídeo.'),
        h('p', 'O tour leva 1 minuto. Passe o mouse em qualquer botão para ver o que ele faz.'),
        h('div.linha', { style: { justifyContent: 'flex-end', marginTop: '6px' } },
          h('button.tb', { onclick: fechar }, 'Pular'),
          h('button.cta', { onclick: () => ir(0), autofocus: true }, 'Começar o tour')))));
      camada.querySelector('.cta').focus();
      return;
    }
    const p = passos[i];
    const el = document.querySelector(p.alvo);
    const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2 - 100, top: innerHeight / 2 - 50, width: 200, height: 100, right: innerWidth / 2 + 100, bottom: innerHeight / 2 + 50 };
    const pad = 4;
    const vazado = h('div.vazado', { style: { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' } });
    const cartao = h('div.cartao-tour', { role: 'dialog', 'aria-label': p.titulo },
      h('div.linha', { style: { justifyContent: 'space-between' } }, h('h2', p.titulo), h('span.mono', { style: { fontSize: '11px', color: '#9ac7ff' } }, `${i + 1} de ${passos.length}`)),
      h('p', p.texto),
      h('div.linha', { style: { justifyContent: 'space-between', marginTop: '4px' } },
        h('button.tb', { onclick: fechar }, 'Fechar'),
        h('div.linha', i > 0 && h('button.tb', { onclick: () => ir(i - 1) }, 'Voltar'), h('button.cta', { onclick: () => ir(i + 1) }, i === passos.length - 1 ? 'Concluir' : 'Próximo'))));
    camada.replaceChildren(vazado, cartao);
    const c = cartao.getBoundingClientRect();
    let x = r.right + 16, y = r.top;
    if (x + c.width > innerWidth - 12) x = r.left - c.width - 16;
    if (x < 12) { x = Math.min(Math.max(12, r.left), innerWidth - c.width - 12); y = r.bottom + 16; if (y + c.height > innerHeight - 12) y = r.top - c.height - 16; }
    y = Math.max(12, Math.min(y, innerHeight - c.height - 12));
    cartao.style.left = x + 'px'; cartao.style.top = y + 'px';
    cartao.querySelector('.cta').focus();
  };
  ir(i);
}

export function fecharTour() {
  if (ativo) document.removeEventListener('keydown', ativo.tecla);
  ativo = null;
  document.getElementById('camada-tour').replaceChildren();
}

export const primeiraVez = () => !localStorage.getItem('estudio.tour');
