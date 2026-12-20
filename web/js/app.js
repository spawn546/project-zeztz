// Estúdio: orquestra projeto, viewport, áreas de trabalho, ajustes com desfazer, overrides,
// tickets e a ponte de comandos do MCP (Claude opera o mesmo estúdio que você vê).
import * as THREE from 'three';
import { api, conectar } from './api.js';
import { estado, definir, emitir, ouvir, clonar } from './estado.js';
import { Cena, MODOS_VISUAIS, ISOLAMENTOS, definirCampoMaterial } from './motor/cena.js';
import { Motor, blobParaBase64 } from './motor/render.js';
import { h, limpar, aviso, iniciarDicas } from './ui/comum.js';
import { abrirTour, primeiraVez } from './ui/tour.js';
import { abrirBoasVindas, deveMostrarBoasVindas } from './ui/boas-vindas.js';
import { exportarGLB } from './motor/exportar.js';
import { validarAsset } from './motor/validador.js';
import { medirEstalos } from './motor/movimento.js';
import { testarTodas } from './motor/rig.js';
import * as Bandeja from './ui/bandeja.js';
import { atualizarNotificacoes, indicadorSalvo } from './ui/notificacoes.js';
import { menuAdicionar, excluirSelecao } from './ui/cena-edicao.js';
import { montarPainelCamera, atualizarMoldura } from './ui/camera.js';
import { iniciarDivisores } from './ui/divisores.js';
import Animacao from './ui/area-animacao.js';
import Modelagem from './ui/area-modelagem.js';
import Rig from './ui/area-rig.js';
import Luz from './ui/area-luz.js';
import Biblioteca from './ui/area-biblioteca.js';
import Revisao from './ui/area-revisao.js';
import { analisarSons, sugerirSons } from './motor/sons.js';
import Render from './ui/area-render.js';
import Gerador from './ui/area-gerador.js';
import { criarVoo } from './ui/voo.js';
import { instalarNavegacao } from './motor/navegacao.js';
import { carregarCatalogoTexturas } from './motor/texturas.js';
import { definirBiblioteca, precarregarGLBs, arquivosImportados } from './motor/receitas.js';
import { carregarAlturas } from './motor/relevo.js';

const AREAS = [Animacao, Modelagem, Rig, Luz, Biblioteca, Gerador, Revisao, Render];
// quem mais quer ouvir as mensagens do servidor (ex.: progresso do gerador 3D)
const ouvintesServidor = new Set();
const $ = (s) => document.querySelector(s);
// caminho → últimos textos que nós mesmos gravamos (ignora o eco do watcher). Vários, não só o último:
// com gravações rápidas (ajuste e desfazer em seguida) o eco da primeira chega depois da segunda.
const escritos = { m: new Map(), set(c, t) { const l = this.m.get(c) || []; l.push(t); if (l.length > 8) l.shift(); this.m.set(c, l); }, tem(c, t) { return !!this.m.get(c)?.includes(t); } };

const cena = new Cena($('#tela'));
const motor = new Motor(cena);
let area = null;
let salvoUI = null;

// ---------------- dados do projeto ----------------
async function carregarProjeto() {
  const p = await api.projeto();
  estado.manifesto = p.manifesto || {};
  { const r = estado.manifesto.resolucao; cena.proporcao = Array.isArray(r) && r[0] > 0 && r[1] > 0 ? r[0] / r[1] : 16 / 9; cena.fps = estado.manifesto.fps || 24; }
  estado.arquivos = p.arquivos || [];
  estado.assets = {}; estado.rigs = {}; estado.luzes = {}; estado.versoes = {};
  const lib = estado.arquivos.filter((a) => a.startsWith('biblioteca/') && a.endsWith('.json') && !a.startsWith('biblioteca/_versoes/'));
  // cópias congeladas de cada versão publicada: biblioteca/_versoes/<ref>/v<N>.json
  await Promise.all(estado.arquivos.filter((a) => a.startsWith('biblioteca/_versoes/')).map(async (a) => {
    const m = a.match(/^biblioteca\/_versoes\/(.+)\/v(\d+)\.json$/); if (!m) return;
    const j = await api.ler(a).catch(() => null); if (j) (estado.versoes[m[1]] ||= {})[+m[2]] = j;
  }));
  await Promise.all(lib.map(async (a) => {
    const ref = a.slice('biblioteca/'.length, -5);
    const j = await api.ler(a).catch(() => null);
    if (!j) return;
    if (ref.startsWith('rigs/')) estado.rigs[j.id || ref.slice(5)] = j;
    else if (ref.startsWith('luzes/')) estado.luzes[ref] = j;
    else estado.assets[ref] = j;
  }));
  definirBiblioteca(estado.assets);
  await precarregarGLBs(arquivosImportados(estado.assets));
  estado.shots = estado.arquivos.filter((a) => /^episodios\/[^/]+\/[^/]+\.json$/.test(a)).sort();
  if (!estado.shotCaminho || !estado.shots.includes(estado.shotCaminho)) estado.shotCaminho = localStorage.getItem('estudio.shot') || estado.shots[0];
  if (!estado.shots.includes(estado.shotCaminho)) estado.shotCaminho = estado.shots[0];
  // todos os shots em memória: trocar de shot é trocar de trecho da timeline, sem ler disco
  estado.dadosShots = {};
  await Promise.all(estado.shots.map(async (c) => { estado.dadosShots[c] = await api.ler(c).catch(() => null); }));
  montarSequencia();
  // luzes do episódio inteiro reservadas de uma vez: nenhuma troca de shot recompila materiais
  cena.reservarLuzes(Object.values(estado.dadosShots).filter(Boolean), estado.luzes);
  estado.tickets = await api.tickets().catch(() => []);
}

/**
 * Sequência do episódio: os shots em ordem de montagem (nome do arquivo), cada um um trecho
 * [ini, fim] da coreografia mestre. Shot com "montagem": false (ensaio) fica fora.
 */
function montarSequencia() {
  const pasta = (estado.shotCaminho || '').split('/').slice(0, -1).join('/');
  let t = 0;
  const itens = estado.shots.filter((c) => c.startsWith(pasta + '/') && estado.dadosShots?.[c] && estado.dadosShots[c].montagem !== false).map((c) => {
    const s = estado.dadosShots[c]; const [ini, fim] = s.quadros || [0, 120];
    const it = { caminho: c, id: s.id || c.split('/').pop().replace('.json', ''), ini, fim, dur: fim - ini + 1, t0: t };
    t += it.dur; return it;
  });
  estado.sequencia = { itens, total: t };
  emitir('sequencia');
}

/** Posição na sequência (quadro global da montagem) → shot e quadro local. */
function pontoDaSequencia(t) {
  const S = estado.sequencia; if (!S?.itens.length) return null;
  t = Math.max(0, Math.min(S.total - 1, t));
  const it = S.itens.find((x) => t < x.t0 + x.dur) || S.itens.at(-1);
  return { item: it, q: it.ini + Math.round(t - it.t0) };
}

/** Vai a um ponto da sequência: troca de trecho (shot) se precisar, sem recarregar a cena. */
async function irSequencia(t) {
  const p = pontoDaSequencia(t); if (!p) return;
  if (p.item.caminho !== estado.shotCaminho) await abrirShot(p.item.caminho, p.q);
  else irQuadro(p.q);
}

async function abrirShot(caminho, quadro) {
  const outraPasta = caminho.split('/').slice(0, -1).join('/') !== (estado.shotCaminho || '').split('/').slice(0, -1).join('/');
  estado.shotCaminho = caminho;
  localStorage.setItem('estudio.shot', caminho);
  const cache = estado.dadosShots?.[caminho];
  estado.shot = cache ? clonar(cache) : await api.ler(caminho);
  if (quadro != null) estado.quadro = quadro;
  if (outraPasta) montarSequencia();
  montarCena();
  atualizarTrilha();
  emitir('shot', caminho);
}

function montarCena() {
  const s = estado.shot;
  if (!s) return;
  s.overrides ||= [];
  const rel = cena.carregarShot(s, estado);
  estado.relatorioCena = rel;
  rel.erros.forEach((e) => aviso(e, 'erro'));
  const [ini, fim] = s.quadros || [0, 120];
  estado.quadro = Math.min(Math.max(estado.quadro, ini), fim);
  cena.irQuadro(estado.quadro);
  if (!montarCena.feito) {
    // começa olhando pelo mesmo ponto da câmera do shot, mas com a câmera de trabalho livre
    cena.camera.position.fromArray(cena.cameraShotDados.pos); cena.controles.target.fromArray(cena.cameraShotDados.alvo);
    cena.camera.position.lerp(cena.controles.target, -0.35); cena.controles.update();
    montarCena.feito = true;
  }
  motor.mudou({ cena: true });
  emitir('cena');
}

// ---------------- salvar com desfazer ----------------
async function salvar(caminho, valor, descricao = 'ajuste', quem = 'você') {
  const texto = JSON.stringify(valor, null, 2);
  const antes = await api.ler(caminho).then((v) => JSON.stringify(v, null, 2)).catch(() => null);
  if (antes === texto) return;
  escritos.set(caminho, texto);
  if (estado.dadosShots && caminho.startsWith('episodios/')) { estado.dadosShots[caminho] = JSON.parse(texto); montarSequencia(); }
  salvoUI?.salvando();
  try { await api.escrever(caminho, texto); } catch (e) { salvoUI?.erro(e.message); aviso('Não salvou: ' + e.message, 'erro'); throw e; }
  salvoUI?.salvo(descricao);
  estado.ajustes.push({ caminho, antes, depois: texto, descricao, quem, em: Date.now() });
  estado.refazer = [];
  emitir('ajustes');
}

async function desfazer() {
  const a = estado.ajustes.pop(); if (!a) return aviso('Nada para desfazer');
  if (a.antes != null) { escritos.set(a.caminho, a.antes); await api.escrever(a.caminho, a.antes); }
  estado.refazer.push(a);
  await aplicarArquivoExterno(a.caminho, a.antes);
  aviso(`Desfeito: ${a.descricao}`); emitir('ajustes');
}
async function refazer() {
  const a = estado.refazer.pop(); if (!a) return aviso('Nada para refazer');
  escritos.set(a.caminho, a.depois); await api.escrever(a.caminho, a.depois);
  estado.ajustes.push(a);
  await aplicarArquivoExterno(a.caminho, a.depois);
  aviso(`Refeito: ${a.descricao}`); emitir('ajustes');
}

/** Botões de desfazer/refazer dizem o que vão fazer. */
function atualizarDesfazer() {
  const d = document.getElementById('btn-desfazer'), r = document.getElementById('btn-refazer');
  const ult = estado.ajustes.at(-1), prox = estado.refazer.at(-1);
  if (d) { d.dataset.dica = ult ? `Desfazer: ${ult.descricao} (${ult.quem}) | Ctrl+Z` : 'Nada para desfazer | Ctrl+Z'; d.disabled = !ult; d.setAttribute('aria-label', ult ? 'Desfazer ' + ult.descricao : 'Desfazer'); }
  if (r) { r.dataset.dica = prox ? `Refazer: ${prox.descricao} (${prox.quem}) | Ctrl+Shift+Z` : 'Nada para refazer | Ctrl+Shift+Z'; r.disabled = !prox; r.setAttribute('aria-label', prox ? 'Refazer ' + prox.descricao : 'Refazer'); }
}
/** Lista do histórico: desfeitos em cinza; clicar volta (ou avança) até aquele ponto. */
function abrirHistorico(bt) {
  document.getElementById('pop-historico')?.remove();
  const feitos = estado.ajustes.map((a, i) => ({ a, i, feito: true })), desfeitos = [...estado.refazer].reverse().map((a, i) => ({ a, i, feito: false }));
  const hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const r = bt.getBoundingClientRect();
  const pop = h('div.pop-historico', { id: 'pop-historico', role: 'menu', 'aria-label': 'Histórico de ajustes', style: { top: r.bottom + 6 + 'px', left: Math.max(8, r.right - 360) + 'px' } },
    h('div.pop-tit', 'Histórico desta sessão'),
    !feitos.length && !desfeitos.length && h('div.pop-vazio', 'Nenhum ajuste ainda.'),
    [...feitos.slice(-40), ...desfeitos].reverse().map(({ a, i, feito }) => h('button.pop-item' + (feito ? '' : '.desfeito'), {
      role: 'menuitem',
      onclick: async () => { pop.remove(); if (feito) { for (let k = estado.ajustes.length - 1; k > i; k--) await desfazer(); } else { for (let k = 0; k <= i; k++) await refazer(); } },
    }, h('span.pop-desc', a.descricao), h('span.pop-meta', `${a.quem} · ${hora(a.em)} · ${a.caminho.split('/').pop()}`))));
  document.body.append(pop);
  const fechar = (e) => { if (!pop.contains(e.target) && e.target !== bt) { pop.remove(); removeEventListener('pointerdown', fechar, true); } };
  addEventListener('pointerdown', fechar, true);
  addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { pop.remove(); removeEventListener('keydown', esc); } });
}

/** Um arquivo mudou (por Claude, por desfazer ou por outro editor): atualiza só o que depende dele. */
async function aplicarArquivoExterno(caminho, texto) {
  if (!caminho.endsWith('.json')) return;
  const v = texto != null ? JSON.parse(texto) : await api.ler(caminho).catch(() => null);
  if (!v) return;
  if (estado.dadosShots && caminho.startsWith('episodios/')) { estado.dadosShots[caminho] = v; montarSequencia(); }
  if (caminho === estado.shotCaminho) { estado.shot = clonar(v); montarCena(); }
  else if (caminho.startsWith('biblioteca/_versoes/')) {
    const m = caminho.match(/^biblioteca\/_versoes\/(.+)\/v(\d+)\.json$/); if (m) (estado.versoes[m[1]] ||= {})[+m[2]] = v;
  } else if (caminho.startsWith('biblioteca/')) {
    const ref = caminho.slice(11, -5);
    if (ref.startsWith('rigs/')) estado.rigs[v.id || ref.slice(5)] = v;
    else if (ref.startsWith('luzes/')) estado.luzes[ref] = v;
    else estado.assets[ref] = v;
    montarCena();
  } else if (caminho.startsWith('episodios/') && !estado.shots.includes(caminho)) estado.shots.push(caminho);
  emitir('arquivo', caminho);
}

// ---------------- overrides (ajustes ao vivo que viram referência) ----------------
function lerOverride(alvo, campo) { return estado.shot.overrides.find((o) => o.alvo === alvo && o.campo === campo); }

/** Aplica ao vivo sem salvar (enquanto arrasta um slider). */
function preverOverride(alvo, campo, valor) {
  if (alvo.startsWith('luz:')) { cena.atualizarLuz(alvo.slice(4), campo, valor); motor.mudou({ luzes: true }); }
  else if (alvo.startsWith('material:')) {
    const [inst, mat] = alvo.slice(9).split('/');
    const m = cena.instancias.get(inst)?.materiais?.[mat];
    if (m) { definirCampoMaterial(m, campo, valor); cena.sujo = true; motor.mudou({ materiais: true }); }
  }
}

async function definirOverride(alvo, campo, valor, original) {
  const s = clonar(estado.shot);
  const reg = alvo.startsWith('luz:') && cena.luzes.get(alvo.slice(4));
  if (reg?.extra) { // luz criada neste shot: não é override, é a própria luz
    const l = s.luzes_extras.find((x) => x.nome === reg.def.nome); l[campo] = valor;
    preverOverride(alvo, campo, valor); estado.shot = s;
    await salvar(estado.shotCaminho, s, `luz ${reg.def.nome} ${campo}`); emitir('overrides'); return;
  }
  s.overrides ||= [];
  const i = s.overrides.findIndex((o) => o.alvo === alvo && o.campo === campo);
  const o = { alvo, campo, valor, original: i >= 0 ? s.overrides[i].original : original, quem: 'você', em: Date.now() };
  if (i >= 0) s.overrides[i] = o; else s.overrides.push(o);
  preverOverride(alvo, campo, valor);
  estado.shot = s;
  await salvar(estado.shotCaminho, s, `${alvo} ${campo}`);
  emitir('overrides');
}

async function reverterOverride(o) {
  const s = clonar(estado.shot);
  s.overrides = s.overrides.filter((x) => !(x.alvo === o.alvo && x.campo === o.campo));
  estado.shot = s;
  await salvar(estado.shotCaminho, s, `reverter ${o.alvo} ${o.campo}`);
  montarCena(); emitir('overrides');
}

/** Promove o override para a biblioteca (rig de luz ou material do asset) e tira do shot. */
async function promoverOverride(o) {
  if (o.alvo.startsWith('luz:')) {
    const ref = estado.shot.luz?.rig;
    const rig = clonar(estado.luzes[ref]);
    const l = rig.luzes.find((x) => x.nome === o.alvo.slice(4));
    l[o.campo] = o.valor; rig.versao = (rig.versao || 1) + 1;
    await salvar(`biblioteca/${ref}.json`, rig, `promover ${o.alvo} ${o.campo}`);
    estado.luzes[ref] = rig;
  } else if (o.alvo.startsWith('material:')) {
    const [inst, mat] = o.alvo.slice(9).split('/');
    const ref = estado.shot.assets.find((a) => a.nome === inst)?.ref;
    const a = clonar(estado.assets[ref]);
    a.materiais[mat][o.campo] = o.valor; a.versao = (a.versao || 1) + 1;
    await salvar(`biblioteca/${ref}.json`, a, `promover ${o.alvo} ${o.campo}`);
    estado.assets[ref] = a;
  }
  const s = clonar(estado.shot);
  s.overrides = s.overrides.filter((x) => !(x.alvo === o.alvo && x.campo === o.campo));
  estado.shot = s;
  await salvar(estado.shotCaminho, s, 'override promovido');
  montarCena(); emitir('overrides');
  aviso('Promovido para a biblioteca: os próximos shots já usam esse valor');
}

// ---------------- quadro e reprodução ----------------
function irQuadro(q) {
  const [ini, fim] = estado.shot?.quadros || [0, 120];
  q = Math.round(Math.min(fim, Math.max(ini, q)));
  estado.quadro = q;
  cena.shot = estado.shot;
  cena.irQuadro(q);
  if (motor.modo === 'path') motor.mudou({ transformacoes: true, camera: cena.usarCameraShot });
  emitir('quadro', q);
}

let ultimoTique = 0, acumulado = 0;
function tocar(on = !estado.tocando) { definir('tocando', on); ultimoTique = performance.now(); acumulado = 0; }

function laco(t) {
  requestAnimationFrame(laco);
  if (estado.tocando && estado.shot) {
    const fps = estado.manifesto.fps || 24;
    acumulado += (t - ultimoTique) / 1000; ultimoTique = t;
    const n = Math.floor(acumulado * fps);
    if (n > 0) {
      acumulado -= n / fps;
      const [ini, fim] = estado.shot.quadros;
      let q = estado.quadro + n;
      if (q > fim) {
        // tocando a sequência: passa para o próximo trecho (shot) sem recarregar; no fim, volta ao início
        const S = estado.sequencia, i = S?.itens.findIndex((x) => x.caminho === estado.shotCaminho) ?? -1;
        if (estado.tocarSequencia !== false && i >= 0 && S.itens.length > 1) {
          const prox = S.itens[(i + 1) % S.itens.length];
          if (!laco.trocando) { laco.trocando = true; abrirShot(prox.caminho, prox.ini).finally(() => { laco.trocando = false; }); }
          q = null;
        } else q = ini;
      }
      if (q != null) irQuadro(q);
    }
  }
  if (!estado.renderRodando) motor.passo(); // no render a captura desenha cada quadro; o laço só duplicaria o trabalho da GPU
  emitir('tique');
}

// ---------------- interface fixa ----------------
function atualizarTrilha() {
  const s = estado.shot;
  const partes = (estado.shotCaminho || '').replace('episodios/', '').replace('.json', '').split('/');
  limpar($('#trilha'), h('span', estado.manifesto.nome || 'Projeto'), h('span', '/'),
    h('select.campo.mono', { style: { height: '26px', fontSize: '12px' }, 'aria-label': 'Shot aberto', dica: 'Shot aberto. Troque aqui para abrir outro',
      onchange: (e) => abrirShot(e.target.value) },
      estado.shots.map((c) => h('option', { value: c, selected: c === estado.shotCaminho }, c.replace('episodios/', '').replace('.json', '')))),
    s?.portao && h('span', { dica: 'Portão atual do shot (aprovação na Revisão)' }, '· portão ', h('b', { animatic: 'Animatic', layout: 'Layout', animacao: 'Animação', look: 'Look', final: 'Final' }[s.portao] || s.portao)));
  void partes;
}

function montarAreas() {
  limpar($('#areas'), AREAS.map((a) => h('button', { 'data-area': a.id, dica: a.dica, onclick: () => trocarArea(a.id) }, a.nome)));
}

function trocarArea(id) {
  if (area?.id === id) return;
  area?.inst?.desmontar?.();
  const def = AREAS.find((a) => a.id === id) || AREAS[0];
  document.querySelectorAll('#areas button').forEach((b) => b.setAttribute('aria-current', b.dataset.area === def.id ? 'page' : 'false'));
  ['#lateral-esq', '#lateral-dir', '#painel-baixo'].forEach((s) => { limpar($(s)); $(s).classList.remove('oculto'); });
  area = { id: def.id, inst: def.montar(ctx) };
  estado.area = def.id;
  document.body.dataset.area = def.id;
  localStorage.setItem('estudio.area', def.id);
  if (!$('#painel-baixo').childElementCount) $('#painel-baixo').classList.add('oculto');
  cena.redimensionar();
}

function montarBarraViewport() {
  const b = $('#barra-viewport');
  const modoT = (m, rot, dica) => h('button.tb', { 'data-transf': m, dica, 'aria-pressed': String(cena.transform.mode === m), onclick: () => { cena.transform.setMode(m); atualizarBarra(); } }, rot);
  const vis = h('select.campo', { 'aria-label': 'Modo de visualização', dica: 'Como o viewport desenha a cena', onchange: (e) => { cena.definirModoVisual(e.target.value); motor.modo === 'path' && motor.mudou({ materiais: true }); } },
    MODOS_VISUAIS.map((m) => h('option', { value: m.id }, m.nome)));
  const iso = h('select.campo', { 'aria-label': 'Isolamento', dica: 'Mostra só parte da cena para testar luz, modelo ou animação', onchange: (e) => { cena.definirIsolamento(e.target.value); motor.mudou({ cena: true }); } },
    ISOLAMENTOS.map((m) => h('option', { value: m.id }, m.nome)));
  const add = h('button.tb.destaque', { id: 'btn-adicionar', dica: 'Adicionar luz, forma ou asset da biblioteca na cena | Shift+A', onclick: (e) => menuAdicionar(ctx, e.currentTarget) }, '+ Adicionar');
  limpar(b, add, h('span.sep'),
    modoT('translate', 'Mover', 'Move o objeto selecionado | G'), modoT('rotate', 'Girar', 'Gira o objeto ou osso selecionado | R'), modoT('scale', 'Escalar', 'Escala o objeto selecionado | S'),
    h('span.sep'), vis, iso,
    h('button.tb', { id: 'btn-camshot', dica: 'Olhar pela câmera do shot: lente, foco, abertura e profundidade de campo | C', onclick: () => alternarCameraShot() }, 'Câmera do shot'),
    h('button.tb', { dica: 'Enquadra a seleção, ou a cena toda | F', onclick: () => cena.enquadrar() }, 'Enquadrar'),
    h('button.tb', { dica: 'Isola a seleção: um objeto ou vários (Ctrl/Shift + clique soma). De novo, volta a tudo | I', onclick: () => { const on = cena.alternarIsolado(); motor.mudou({ cena: true }); aviso(on ? 'Isolados: ' + [...cena.isolados].join(', ') : 'Mostrando tudo', 'info'); } }, 'Isolar'),
    h('button.tb#btn-ossos', { 'aria-pressed': 'false', dica: 'Mostra ou esconde o esqueleto dos personagens (as juntas viram alvos de clique para girar ossos) | O', onclick: () => { cena.alternarOssos(); motor.mudou({ cena: true }); } }, 'Ossos'),
    h('span.sep'),
    h('button.tb', { id: 'btn-desfazer', 'aria-label': 'Desfazer', dica: 'Desfaz o último ajuste, seu ou de Claude | Ctrl+Z', onclick: desfazer }, '↶'),
    h('button.tb', { id: 'btn-refazer', 'aria-label': 'Refazer', dica: 'Refaz | Ctrl+Shift+Z', onclick: refazer }, '↷'),
    h('button.tb', { id: 'btn-historico', 'aria-label': 'Histórico de ajustes', 'aria-haspopup': 'true', dica: 'Lista dos ajustes desta sessão, seus e de Claude. Clique num deles para voltar até ali', onclick: (e) => abrirHistorico(e.currentTarget) }, 'Histórico'),
    h('button.tb', { 'aria-label': 'Excluir seleção', dica: 'Exclui a luz ou o objeto selecionado do shot | Delete', onclick: () => excluirSelecao(ctx) }, 'Excluir'),
    h('span', { style: { flex: 1 } }),
    h('button.tb', { id: 'btn-bandeja', dica: 'Pedir uma mudança a Claude sobre o ponto clicado: textura, forma, luz ou animação | T', onclick: () => Bandeja.alternar(ctx) }, 'Bandeja'));
  atualizarBarra();
  ouvir('ajustes', atualizarDesfazer); atualizarDesfazer();
  cena.aoMudarVisual = () => { vis.value = cena.modoVisual; iso.value = cena.isolar; $('#btn-ossos')?.setAttribute('aria-pressed', String(!!cena.ossosVisiveis)); };
}

function atualizarBarra() {
  document.querySelectorAll('[data-transf]').forEach((x) => x.setAttribute('aria-pressed', String(cena.transform.mode === x.dataset.transf)));
  $('#btn-camshot')?.setAttribute('aria-pressed', String(cena.usarCameraShot));
  $('#motor-raster').setAttribute('aria-pressed', String(motor.modo === 'raster'));
  $('#motor-path').setAttribute('aria-pressed', String(motor.modo === 'path'));
  $('#btn-bandeja')?.setAttribute('aria-pressed', String(Bandeja.aberta()));
}

function alternarCameraShot(on = !(cena.usarCameraShot || cena.pilotando)) {
  if (cena.pilotando) cena.pilotar(false);
  cena.usarCameraShot = on;
  cena.transform.camera = cena.cameraAtiva;
  cena.controles.enabled = !on;
  cena.sujo = true;
  motor.mudou({ camera: true });
  atualizarBarra();
  montarPainelCamera(ctx);
}

/** Grava a vista atual (pilotando) como key da câmera do shot no quadro atual. */
async function gravarCamera(desc = 'câmera') {
  const n = clonar(estado.shot); const q = estado.quadro;
  const put = (prop, v) => {
    let t = n.trilhas.find((x) => x.alvo === 'camera' && x.prop === prop && (x.camada || 'base') === 'base');
    if (!t) { t = { alvo: 'camera', prop, camada: 'base', keys: [] }; n.trilhas.push(t); }
    if (t.travada) throw new Error('trilha da câmera travada');
    const i = t.keys.findIndex((k) => k.q === q); const k = { q, v: v.map((x) => +x.toFixed(3)), i: 'suave' };
    i >= 0 ? (t.keys[i] = { ...t.keys[i], v: k.v }) : t.keys.push(k); t.keys.sort((a, b) => a.q - b.q);
    return t.keys.length;
  };
  let nk;
  try { nk = put('pos', cena.camera.position.toArray()); put('alvo', cena.controles.target.toArray()); } catch (e) { return aviso(e.message, 'erro'); }
  estado.shot = n; cena.shot = n; cena.irQuadro(q);
  await salvar(estado.shotCaminho, n, `${desc} q${q}`);
  return nk;
}

async function definirMotor(m) {
  if (m === 'path' && !motor.pathDisponivel) return aviso('Path tracing precisa de WebGPU. Este navegador está em WebGL2; use o Chrome ou Edge atualizado.', 'erro');
  try { await motor.definirModo(m); } catch (e) { aviso('Path tracing falhou: ' + e.message, 'erro'); console.error(e); }
  atualizarBarra(); emitir('motor');
}

function atualizarInfo() {
  const st = cena.estatisticas();
  const fps = estado.manifesto.fps || 24;
  const q = estado.quadro;
  const tc = `${String(Math.floor(q / fps / 60)).padStart(2, '0')}:${String(Math.floor(q / fps) % 60).padStart(2, '0')}:${String(q % fps).padStart(2, '0')}`;
  limpar($('#vp-info'),
    h('span', `quadro ${q} · ${tc}`),
    h('span', `${st.triangulos.toLocaleString('pt-BR')} tris`),
    h('span', motor.modo === 'path' ? `path · ${motor.tracer?.complete ? 'pronto' : `${motor.amostras}/${motor.config.amostras}`}` : `raster · ${st.webgpu ? 'WebGPU' : 'WebGL2'}`),
    cena.pilotando ? h('span.ao-vivo', 'pilotando a câmera') : cena.usarCameraShot && h('span', 'câmera do shot'));
}

function statusClaude() {
  const abertos = estado.tickets.filter((t) => ['aberto', 'aplicando'].includes(t.status));
  const aplicando = estado.tickets.find((t) => t.status === 'aplicando');
  const aguardando = estado.tickets.filter((t) => t.status === 'aguardando').length;
  $('#status-claude').classList.toggle('ativo', !!aplicando);
  $('#status-claude').classList.toggle('off', !estado.conectado);
  $('#status-claude').setAttribute('role', estado.conectado ? '' : 'alert');
  $('#status-texto').textContent = !estado.conectado ? 'servidor desconectado' : aplicando ? `Claude: ticket ${aplicando.id}` : aguardando ? `${aguardando} aguardando você` : abertos.length ? `${abertos.length} aberto(s)` : 'em dia';
  $('#status-claude').dataset.dica = `${abertos.length} ticket(s) aberto(s), ${aguardando} aguardando sua aprovação. Clique para abrir a Revisão.`;
}

// ---------------- ponte de comandos (MCP → navegador) ----------------
let _catalogoSons = null;
async function catalogoSons() { return (_catalogoSons ||= await fetch("/api/sons").then((r) => r.json())); }
const COMANDOS = {
  async estado_cena() {
    const inst = [...cena.instancias.values()].map((i) => ({ nome: i.nome, ref: i.ref, versao: i.receita.versao, partes: [...i.partes.keys()], ossos: i.ossos ? [...i.ossos.keys()] : [], pos: i.raiz.position.toArray() }));
    return { shot: estado.shotCaminho, quadro: estado.quadro, quadros: estado.shot?.quadros, area: estado.area, motor: motor.modo, modo_visual: cena.modoVisual, isolar: cena.isolar, selecao: cena.selecao, instancias: inst, luzes: [...cena.luzes.values()].map((l) => l.def), overrides: estado.shot?.overrides, estatisticas: cena.estatisticas(), erros: estado.relatorioCena?.erros, camera_trabalho: { pos: cena.camera.position.toArray(), alvo: cena.controles.target.toArray() } };
  },
  async capturar(a = {}) {
    const antes = { q: estado.quadro, vis: cena.modoVisual, iso: cena.isolar, sel: cena.selecao };
    if (a.quadro != null) irQuadro(a.quadro);
    if (a.modo) cena.definirModoVisual(a.modo);
    if (a.objeto) { const [inst, parte] = a.objeto.split('/'); cena.selecionar({ tipo: 'parte', instancia: inst, parte }); }
    if (a.isolar) cena.definirIsolamento(a.isolar);
    if (a.camera_trabalho?.pos) { cena.camera.position.fromArray(a.camera_trabalho.pos); if (a.camera_trabalho.alvo) cena.controles.target.fromArray(a.camera_trabalho.alvo); cena.controles.update(); }
    if (a.enquadrar) cena.enquadrar();
    const amostrasAntes = motor.config.amostras;
    if (a.amostras) motor.config.amostras = a.amostras;
    try {
      const blob = await motor.capturar({ largura: a.largura || 1280, camera: a.camera || (cena.usarCameraShot ? 'shot' : 'trabalho'), motor: a.motor, ajudantes: !!a.ajudantes });
      return { png: await blobParaBase64(blob), quadro: estado.quadro };
    } finally {
      motor.config.amostras = amostrasAntes;
      if (a.restaurar !== false) { cena.definirModoVisual(antes.vis); cena.definirIsolamento(antes.iso); cena.selecionar(antes.sel); irQuadro(antes.q); }
    }
  },
  async selecionar(a) { const [inst, parte] = (a.objeto || '').split('/'); cena.selecionar(a.luz ? { tipo: 'luz', nome: a.luz } : a.osso ? { tipo: 'osso', instancia: inst, osso: a.osso } : inst ? { tipo: 'parte', instancia: inst, parte } : null); return { ok: true }; },
  async isolar(a) { if (a.marcar) { cena.isolados = new Set(a.marcar); } cena.definirIsolamento(a.modo); return { ok: true }; },
  async modo_visual(a) { cena.definirModoVisual(a.modo); return { ok: true }; },
  async ir_quadro(a) { irQuadro(a.quadro); return { ok: true, quadro: estado.quadro }; },
  async abrir(a) { await abrirShot(a.caminho); return { ok: true }; },
  async area(a) { trocarArea(a.area); return { ok: true }; },
  async motor(a) { await definirMotor(a.motor); if (a.config) motor.aplicarConfig(a.config); return { ok: true, motor: motor.modo }; },
  async validar(a) {
    const ref = a.asset; const r = estado.assets[ref];
    if (!r) throw new Error('asset não existe: ' + ref);
    return validarAsset(r, estado.manifesto, estado.rigs);
  },
  async testar_rig(a) {
    const inst = cena.instancias.get(a.asset); if (!inst?.ossos) throw new Error('instância sem rig: ' + a.asset);
    const r = testarTodas(inst.raiz, inst.ossos, inst.template, inst.suaves || []);
    cena.irQuadro(estado.quadro);
    return r;
  },
  async renderizar_shot(a) { trocarArea('render'); return ctx.renderizarShot(a); },
  /** Câmera do shot: lente, foco, abertura e profundidade de campo; olhar ou pilotar. */
  async camera(a = {}) {
    const n = clonar(estado.shot); n.camera = { ...n.camera };
    for (const k of ['lente_mm', 'foco_m', 'abertura', 'dof']) if (a[k] !== undefined) n.camera[k] = a[k];
    estado.shot = n; cena.shot = n; if (a.lente_mm) cena.definirLente(a.lente_mm);
    await salvar(estado.shotCaminho, n, 'câmera (Claude)', 'claude');
    if (a.ver !== undefined) alternarCameraShot(!!a.ver);
    return { camera: n.camera, profundidade: cena.parametrosDof(n.camera) };
  },
  /** Espelho da interface: árvore de controles em texto com referências, estado e imagem marcada. */
  async espelho(a = {}) {
    const { espelho } = await import('./espelho.js');
    const vp = document.getElementById('tela').getBoundingClientRect();
    return espelho(a, { capturarViewport: async () => blobParaBase64(await motor.capturar({ largura: Math.max(240, Math.round(Math.min(vp.width, cena.usarCameraShot ? vp.height * (cena.proporcao || 1) : vp.width) * (a.escala || 1))), camera: cena.usarCameraShot ? 'shot' : 'trabalho', ajudantes: !cena.usarCameraShot })) });
  },
  /** Age numa referência do espelho: clicar, digitar, escolher, marcar, rolar, arrastar, tecla, passar. */
  async interagir(a = {}) { const { interagir } = await import('./espelho.js'); return interagir(a); },
  /** Simula a física do shot (shot.fisica) e grava keys e sons de impacto. */
  async simular_fisica() {
    const { simularEGravar } = await import('./ui/area-animacao.js');
    return simularEGravar(ctx);
  },
  /** Acha estalos (trancos) na animação: ossos e câmera que mudam de giro de repente. */
  async medir_estalos(a = {}) {
    const qAntes = estado.quadro;
    const r = await medirEstalos(cena, { de: a.de, ate: a.ate, limite: a.limite ?? 25, limiteCam: a.limite_camera ?? 8 });
    irQuadro(qAntes);
    return { de: r.de, ate: r.ate, limite: r.limite, total: r.total, piores_quadros: r.quadros.slice(0, 20), por_osso: r.porAlvo.slice(0, 30), amostra: r.estalos.slice(0, 40) };
  },
  /** Lê a animação do shot e devolve os eventos sonoros e a sugestão de sons (não grava). */
  async analisar_sons(a = {}) {
    const qAntes = estado.quadro;
    const fps = estado.manifesto.fps || 24;
    const an = analisarSons({ cena, shot: estado.shot, irQuadro: (q) => cena.irQuadro(q), fps });
    irQuadro(qAntes);
    const sugestao = sugerirSons(an, await catalogoSons());
    const resumo = {}; an.eventos.forEach((e) => { resumo[e.tipo] = (resumo[e.tipo] || 0) + 1; });
    return { shot: estado.shotCaminho, fps, quadros: an.quadros, contexto: an.contexto, resumo, eventos: a.completo === false ? undefined : an.eventos, sugestao, atual: estado.shot.sons || null };
  },
  /** Grava shot.sons: os sons passados (ids da biblioteca) ou, sem nada, a sugestão automática. */
  async aplicar_sons(a = {}) {
    const cat = await catalogoSons(); const ids = new Set(cat.sons.map((s) => s.id));
    let sons = a.sons;
    if (!sons) sons = (await COMANDOS.analisar_sons({ completo: false })).sugestao;
    const invalidos = [...(sons.ambiente || []), ...(sons.eventos || [])].filter((e) => !ids.has(e.som)).map((e) => e.som);
    if (invalidos.length) throw new Error('sons fora da biblioteca: ' + [...new Set(invalidos)].join(', '));
    const n = clonar(estado.shot); n.sons = sons; estado.shot = n; cena.shot = n;
    await salvar(estado.shotCaminho, n, `sons do shot (${(sons.eventos || []).length} eventos)`, 'claude');
    return { ok: true, eventos: (sons.eventos || []).length, ambiente: (sons.ambiente || []).map((x) => x.som) };
  },
  /** Adiciona uma luz ao shot: { tipo: ponto|spot|area|direcional, pos, alvo, cor, intensidade, nome }. */
  async adicionar_luz(a = {}) {
    const n = clonar(estado.shot); n.luzes_extras ||= [];
    const nome = a.nome || `${a.tipo || 'ponto'}_${n.luzes_extras.length + 1}`;
    n.luzes_extras.push({ tipo: 'ponto', intensidade: 40, cor: '#ffffff', pos: [0, 3, 2], ...a, nome });
    estado.shot = n; montarCena(); await salvar(estado.shotCaminho, n, `luz ${nome} (Claude)`, 'claude');
    return { luzes: [...cena.luzes.keys()] };
  },
  async exportar_glb(a = {}) {
    const bin = await exportarGLB(cena, estado.shot, { animacao: a.animacao !== false, fps: estado.manifesto.fps || 24 });
    const nome = `${estado.shot.episodio || 'EP'}_${estado.shot.id}.glb`;
    const r = await api.salvarBinario(nome, new Blob([bin]));
    cena.irQuadro(estado.quadro);
    return r;
  },
  async recarregar() { await carregarProjeto(); await abrirShot(estado.shotCaminho); return { ok: true }; },
};

async function tratarComando(m) {
  let resposta;
  try { resposta = await COMANDOS[m.nome]?.(m.args || {}) ?? { erro: `comando desconhecido: ${m.nome}. Conhecidos: ${Object.keys(COMANDOS).join(', ')}` }; }
  catch (e) { resposta = { erro: e.message }; console.error(e); }
  await api.responderComando(m.id, resposta).catch(() => {});
}

// ---------------- contexto passado às áreas ----------------
const ctx = {
  ouvirServidor: (f) => { ouvintesServidor.add(f); return () => ouvintesServidor.delete(f); },
  estado, cena, motor, api, ouvir, emitir, salvar, desfazer, refazer, irQuadro, tocar, abrirShot, montarCena, irSequencia, pontoDaSequencia,
  definirOverride, preverOverride, reverterOverride, promoverOverride, lerOverride, definirMotor, alternarCameraShot, trocarArea,
  atualizarBarra, gravarCamera, catalogoSons, recarregarProjeto: async () => { await carregarProjeto(); await abrirShot(estado.shotCaminho); },
  async atualizarTickets() { estado.tickets = await api.tickets().catch(() => estado.tickets); statusClaude(); atualizarNotificacoes(ctx, estado.tickets); emitir('tickets'); },
  renderizarShot: null, // definido pela área Render
};

// ---------------- teclado ----------------
function teclado(e) {
  if (e.target.closest('input, textarea, select, [contenteditable], [role=menu], #camada-tour')) return;
  const k = e.key.toLowerCase();
  // com foco num botão, Espaço e Enter ativam o botão e Delete não apaga a seleção às cegas
  if (e.target.closest('button, a, [role=button], [role=menuitem], [role=separator]') && [' ', 'enter', 'delete'].includes(k)) return;
  // durante o render só valem Esc e F1: o resto mexeria no quadro e na cena que estão sendo capturados
  if (estado.renderRodando && !['escape', 'f1'].includes(k)) return;
  if (e.key === '?' ) { e.preventDefault(); abrirAtalhos(); return; }
  if (e.key === 'F1') { e.preventDefault(); abrirTour(estado.area); }
  else if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? refazer() : desfazer(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); refazer(); }
  else if (e.ctrlKey || e.metaKey || e.altKey) return;
  else if (e.shiftKey && k === 'a') { e.preventDefault(); menuAdicionar(ctx, $('#btn-adicionar')); }
  else if (k === 'delete') excluirSelecao(ctx);
  else if (k === ' ') { e.preventDefault(); tocar(); }
  else if (k === 'arrowright') irQuadro(estado.quadro + (e.shiftKey ? 10 : 1));
  else if (k === 'arrowleft') irQuadro(estado.quadro - (e.shiftKey ? 10 : 1));
  else if (k === 'home') irQuadro(estado.shot?.quadros?.[0] ?? 0);
  else if (k === 'end') irQuadro(estado.shot?.quadros?.[1] ?? 0);
  else if (k === 'g') { cena.transform.setMode('translate'); atualizarBarra(); }
  else if (k === 'r') { cena.transform.setMode('rotate'); atualizarBarra(); }
  else if (k === 's') { cena.transform.setMode('scale'); atualizarBarra(); }
  else if (k === 'f') cena.enquadrar();
  else if (k === 'o') { cena.alternarOssos(); motor.mudou({ cena: true }); }
  else if (k === 'i') { const on = cena.alternarIsolado(); motor.mudou({ cena: true }); aviso(on ? 'Isolados: ' + [...cena.isolados].join(', ') + ' (I volta a tudo)' : 'Mostrando tudo', 'info'); }
  else if (k === 'c') alternarCameraShot();
  else if (k === 't') Bandeja.alternar(ctx);
  else if (k === 'escape') { cena.selecionar(null); Bandeja.fechar(); }
}

// ---------------- início ----------------
async function iniciar() {
  iniciarDicas();
  salvoUI = indicadorSalvo();
  await cena.iniciar();
  iniciarDivisores(() => { cena.redimensionar(); atualizarMoldura(ctx); });
  cena.aoRedimensionar = () => atualizarMoldura(ctx);
  const voo = criarVoo({ cena, viewport: $('#viewport'), sairDaCameraShot: () => { if (cena.usarCameraShot || cena.pilotando) alternarCameraShot(false); } });
  instalarNavegacao(cena, { sairDaCameraShot: () => { if (cena.usarCameraShot || cena.pilotando) alternarCameraShot(false); } });
  window.__estudio = { cena, motor, estado, ctx, THREE, voo };
  montarAreas();
  montarBarraViewport();
  cena.aoSelecionar = (sel, extra) => { estado.selecao = sel; estado.ultimoClique = extra; emitir('selecao', { sel, extra }); };
  cena.aoMoverCamera = () => { if (motor.modo === 'path') motor.mudou({ camera: true }); };
  cena.aoSoltarPiloto = async () => { const n = await gravarCamera('pilotar câmera'); if (n === 1) aviso('Câmera fixada aqui. Mude de quadro e mova de novo para animar.', 'ok'); else if (n) aviso(`Key de câmera no quadro ${estado.quadro}`, 'ok'); };
  cena.aoMudarLuz = () => { if (motor.modo === 'path') motor.mudou({ luzes: true }); };
  cena.aoTransformar = (obj, modo) => {
    const s = estado.selecao;
    if (s?.tipo === 'luz') {
      const reg = cena.luzes.get(s.nome);
      if (modo === 'rotate') return definirOverride(`luz:${s.nome}`, 'alvo', cena.alvoDoGizmo(reg), reg.base.alvo);
      return definirOverride(`luz:${s.nome}`, 'pos', obj.position.toArray().map((v) => +v.toFixed(3)), reg.base.pos);
    }
    emitir('transformou', { obj, modo });
  };
  motor.aoProgresso = () => {};
  $('#motor-raster').onclick = () => definirMotor('raster');
  $('#motor-path').onclick = () => definirMotor('path');
  $('#btn-ajuda').onclick = () => abrirTour(estado.area);
  // o CTA do topo leva à área Render (com o shot aberto marcado); o disparo é lá, vendo resolução e formatos
  $('#btn-render').onclick = () => { trocarArea('render'); document.querySelector('#lateral-dir .cta')?.focus(); };
  $('#status-claude').onclick = () => trocarArea('revisao');
  addEventListener('keydown', teclado);
  ouvir('quadro', () => { if (cena.pilotando) cena.sincronizarPiloto(); });
  ouvir('tique', () => { if (performance.now() - (atualizarInfo.t || 0) > 120) { atualizarInfo.t = performance.now(); atualizarInfo(); Bandeja.desenharPinos(ctx); } });

  conectar(async (m) => {
    ouvintesServidor.forEach((f) => { try { f(m); } catch (e) { console.error(e); } });
    if (m.tipo === 'arquivo') {
      if (!/\.[a-z0-9]+$/i.test(m.caminho) || m.caminho.startsWith('tickets/')) return; // pasta, ou ticket (tem popup próprio)
      const texto = await api.ler(m.caminho).then((v) => JSON.stringify(v, null, 2)).catch(() => null);
      if (texto != null && escritos.tem(m.caminho, texto)) return; // eco da nossa própria escrita
      if (!estado.arquivos.includes(m.caminho)) estado.arquivos.push(m.caminho);
      await aplicarArquivoExterno(m.caminho, texto);
      if (texto != null) aviso(`Atualizado por fora: ${m.caminho}`);
    } else if (m.tipo === 'ticket') ctx.atualizarTickets();
    else if (m.tipo === 'comando') tratarComando(m);
    else if (m.tipo === 'projeto' && estado.iniciado && !estado.renderRodando) location.reload(); // trocado por fora (MCP ou outra aba)
  }, (on) => { estado.conectado = on; statusClaude(); });

  // boas-vindas antes de carregar a cena: trocar de projeto aqui é de graça
  if (deveMostrarBoasVindas()) { carga.esconder?.(); await abrirBoasVindas({ antesDeCarregar: true }); }
  sessionStorage.setItem('zeztz.sessao', '1');
  document.querySelector('.marca').onclick = async () => { const r = await abrirBoasVindas(); if (r.trocou) location.reload(); };
  const boot = performance.now(), etapas = [];
  const etapa = async (nome, rotulo, f) => {
    carga.passo(rotulo); await quadro();
    const t = performance.now(); const r = await f(); etapas.push([nome, Math.round(performance.now() - t)]); return r;
  };
  await etapa('texturas', 'Catálogo de texturas', carregarCatalogoTexturas);
  await etapa('alturas', 'Mapas de relevo', carregarAlturas);
  await etapa('projeto', 'Projeto e shots', carregarProjeto);
  if (!estado.shots.length) { carga.fim(); estadoVazio(); return; }
  await etapa('cena', 'Montando a cena', () => abrirShot(estado.shotCaminho));
  await etapa('lotes', 'Juntando peças estáticas', () => cena.lotesProntos);
  await etapa('imagens', 'Texturas da cena', () => esperarTexturas((f) => carga.passo(`Texturas da cena (${Math.round(f * 100)}%)`, f)));
  await etapa('shaders', 'Compilando materiais na placa', () => cena.compilarAsync((f) => carga.passo(`Compilando materiais na placa (${Math.round(f * 100)}%)`, f)));
  trocarArea(new URLSearchParams(location.search).get('area') || localStorage.getItem('estudio.area') || 'animacao');
  statusClaude();
  requestAnimationFrame(laco);
  carga.fim();
  estado.iniciado = true;
  window.__boot = { total: Math.round(performance.now() - boot), ...Object.fromEntries(etapas) };
  console.info('[boot]', JSON.stringify(window.__boot));
  if (primeiraVez() && !new URLSearchParams(location.search).has('semtour')) abrirTour('animacao', { intro: true });
}

// um quadro para a tela de carga aparecer; com a aba escondida o rAF para, então 100 ms bastam
const quadro = () => new Promise((r) => { const t = setTimeout(r, 100); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });

/** Tela de carregamento: etapa atual e barra; some quando a cena está pronta para o primeiro quadro. */
const carga = (() => {
  const el = document.getElementById('carregando');
  const txt = el?.querySelector('.carga-etapa'), barra = el?.querySelector('.carga-barra i');
  let n = 0; const total = 7;
  return {
    passo(rotulo, sub) {
      if (!el) return;
      if (sub == null) n++;
      txt.textContent = rotulo;
      barra.style.width = `${Math.min(100, ((n - 1 + (sub ?? 0)) / total) * 100)}%`;
    },
    fim() { if (!el) return; barra.style.width = '100%'; el.classList.add('saindo'); setTimeout(() => el.remove(), 400); },
  };
})();

/** Espera as imagens das texturas da cena chegarem (com progresso), no máximo 60 s. */
async function esperarTexturas(aoProgresso) {
  const texs = new Set();
  cena.cena.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture) texs.add(v); });
  const lista = [...texs]; if (!lista.length) return;
  const pronta = (t) => { const i = t.image || t.source?.data; return !!i && (i.complete !== false) && (i.width || i.naturalWidth || i.data); };
  const limite = performance.now() + 60000;
  while (performance.now() < limite) {
    const k = lista.filter(pronta).length; aoProgresso(k / lista.length);
    if (k === lista.length) return;
    await new Promise((r) => setTimeout(r, 120));
  }
}

/** Projeto sem shots: em vez de painéis em branco, explica o próximo passo. */
function estadoVazio() {
  const pedido = 'Crie o primeiro shot deste projeto: um episódio EP01 com um cenário, um personagem e uma câmera.';
  $('#vp-sobreposicao').replaceChildren(h('div.vazio-centro',
    h('h2', 'Este projeto ainda não tem shots'),
    h('p', 'Um shot é uma tomada: cenário, personagens, luz, câmera e animação. Peça o primeiro a Claude, que monta tudo a partir de receitas.'),
    h('div.linha', { style: { justifyContent: 'center' } },
      h('button.cta', { onclick: async () => { await navigator.clipboard?.writeText(pedido).catch(() => {}); aviso('Pedido copiado: cole na conversa com Claude', 'ok'); } }, 'Copiar pedido para Claude'),
      h('button.tb', { onclick: () => location.reload() }, 'Recarregar'))));
  statusClaude();
}

/** Lista de atalhos (tecla ?). */
function abrirAtalhos() {
  const camada = $('#camada-tour');
  if (camada.querySelector('.atalhos')) { camada.replaceChildren(); return; }
  const L = [['Espaço', 'tocar / pausar'], ['← →', 'quadro anterior / seguinte (Shift: 10)'], ['Home / End', 'início / fim do shot'], ['Ctrl + roda na timeline', 'zoom no cursor (duplo clique na régua volta ao shot inteiro)'], ['Shift + roda ou botão do meio', 'arrasta a timeline'], ['G R S', 'mover, girar, escalar'], ['F', 'enquadrar a seleção'], ['Ctrl/Shift + clique', 'soma objetos à seleção (outliner e viewport)'], ['I', 'isola a seleção (qualquer objeto ou grupo); de novo, volta a tudo'], ['O', 'mostra / esconde os ossos'], ['C', 'câmera do shot'], ['V', 'voar (WASD, Q/E desce e sobe)'], ['K', 'inserir key'], ['Shift+A', 'adicionar à cena'], ['T', 'pedir a Claude (bandeja)'], ['Delete', 'excluir a seleção'], ['Ctrl+Z / Ctrl+Y', 'desfazer / refazer'], ['F1', 'tour da área'], ['?', 'esta lista']];
  const fechar = () => { camada.replaceChildren(); removeEventListener('keydown', esc, true); };
  const esc = (e) => { if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); e.stopPropagation(); fechar(); } };
  addEventListener('keydown', esc, true);
  camada.replaceChildren(h('div.fundo', { onclick: (e) => { if (e.target === e.currentTarget) fechar(); } }, h('div.cartao-tour.atalhos', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Atalhos de teclado', style: { position: 'static' } },
    h('h2', 'Atalhos'), h('dl', L.map(([k, d]) => [h('dt', h('kbd', k)), h('dd', d)])),
    h('div.linha', { style: { justifyContent: 'flex-end' } }, h('button.tb', { onclick: fechar }, 'Fechar')))));
  camada.querySelector('button').focus();
}

iniciar().catch((e) => { console.error(e); carga.fim(); const el = aviso('Falha ao iniciar: ' + e.message, 'erro', { fixo: true, acao: { rotulo: 'Tentar de novo', fazer: () => location.reload() } }); });
