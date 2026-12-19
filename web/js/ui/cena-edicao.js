// Montar a cena pela interface: adicionar luzes e objetos (formas rápidas ou da biblioteca),
// excluir, apontar luz para a seleção. Tudo vira dado do shot (ou da biblioteca) e tem desfazer.
import * as THREE from 'three';
import { h, limpar, aviso } from './comum.js';
import { clonar } from '../estado.js';

const LUZES = [
  { tipo: 'ponto', nome: 'Ponto', dica: 'Lâmpada que ilumina para todos os lados', d: { intensidade: 40, cor: '#ffe2c0', alcance: 0 } },
  { tipo: 'spot', nome: 'Spot', dica: 'Cone de luz com direção: key, rim, refletor', d: { intensidade: 150, cor: '#ffffff', angulo: 30, suavidade: 0.4, raio: 0.2, sombra: true } },
  { tipo: 'area', nome: 'Área', dica: 'Painel retangular de luz macia: fill, softbox, janela', d: { intensidade: 6, cor: '#dbe7ff', largura: 1.5, altura: 1 } },
  { tipo: 'direcional', nome: 'Sol', dica: 'Luz paralela e distante, como o sol', d: { intensidade: 2, cor: '#fff4e0', sombra: true } },
];
const FORMAS = [
  { tipo: 'caixa_arredondada', nome: 'Caixa', dica: 'Caixa com quinas suavizadas', p: { tamanho: [0.6, 0.6, 0.6], raio: 0.03 }, y: 0.3 },
  { tipo: 'cilindro', nome: 'Cilindro', dica: 'Cilindro: barril, coluna, cano', p: { raio: 0.3, altura: 0.9 }, y: 0.45 },
  { tipo: 'esfera', nome: 'Esfera', dica: 'Esfera', p: { raio: 0.3 }, y: 0.3 },
  { tipo: 'capsula', nome: 'Cápsula', dica: 'Cápsula', p: { raio: 0.2, comprimento: 0.5 }, y: 0.45 },
  { tipo: 'cone', nome: 'Cone', dica: 'Cone', p: { raio: 0.3, altura: 0.6 }, y: 0.3 },
  { tipo: 'toro', nome: 'Anel', dica: 'Anel (toro)', p: { raio: 0.3, espessura: 0.08 }, y: 0.38 },
  { tipo: 'caixa', nome: 'Placa', dica: 'Placa fina: parede, piso, painel', p: { tamanho: [2, 0.05, 2] }, y: 0.025 },
];

function nomeLivre(base, usados) { let n = base, k = 2; while (usados.has(n)) n = `${base}_${k++}`; return n; }

/** Ponto no chão à frente da câmera de trabalho (onde novos objetos aparecem). */
function pontoNoChao(ctx) {
  const t = ctx.cena.controles.target.clone();
  return [+t.x.toFixed(2), 0, +t.z.toFixed(2)];
}

export async function adicionarLuz(ctx, tipo) {
  const { estado, cena } = ctx;
  const mod = LUZES.find((l) => l.tipo === tipo);
  const n = clonar(estado.shot);
  n.luzes_extras ||= [];
  const nome = nomeLivre(mod.nome, new Set([...cena.luzes.keys()]));
  const alvo = cena.controles.target.toArray().map((v) => +v.toFixed(2));
  const dir = cena.camera.position.clone().sub(cena.controles.target).normalize();
  const pos = cena.controles.target.clone().addScaledVector(dir, 2).add(new THREE.Vector3(0, 2, 0)).toArray().map((v) => +v.toFixed(2));
  n.luzes_extras.push({ nome, tipo, pos, alvo, ...mod.d });
  estado.shot = n; ctx.montarCena();
  await ctx.salvar(estado.shotCaminho, n, `adicionar luz ${nome}`);
  cena.selecionar({ tipo: 'luz', nome });
  aviso(`Luz ${nome} adicionada. Arraste para mover, R para girar e apontar.`, 'ok');
}

export async function adicionarForma(ctx, tipo) {
  const { estado, cena } = ctx;
  const f = FORMAS.find((x) => x.tipo === tipo);
  const id = nomeLivre(f.nome.toLowerCase(), new Set(Object.keys(estado.assets).map((r) => r.split('/')[1])));
  const ref = `props/${id}`;
  const receita = { id, tipo: 'prop', versao: 1, origem: 'receita', descricao: `${f.nome} criada no viewport`,
    materiais: { base: { cor: '#9a9ca3', rugosidade: 0.6, metalico: 0 } },
    passos: [{ nome: id, tipo: f.tipo, ...clonar(f.p), pos: [0, f.y, 0], material: 'base' }] };
  estado.assets[ref] = receita;
  await ctx.salvar(`biblioteca/${ref}.json`, receita, `novo prop ${id}`);
  await colocarNoShot(ctx, ref, receita);
}

export async function colocarNoShot(ctx, ref, receita = ctx.estado.assets[ref]) {
  const { estado, cena } = ctx;
  const n = clonar(estado.shot);
  const nome = nomeLivre(receita.id, new Set(n.assets.map((a) => a.nome)));
  n.assets.push({ nome, ref, versao: receita.versao, pos: pontoNoChao(ctx), rot: [0, 0, 0] });
  estado.shot = n; ctx.montarCena();
  await ctx.salvar(estado.shotCaminho, n, `adicionar ${nome}`);
  cena.selecionar({ tipo: 'parte', instancia: nome });
  aviso(`${nome} entrou na cena. Mova com G, gire com R, escale com S.`, 'ok');
}

export async function excluirSelecao(ctx) {
  const { estado, cena } = ctx;
  const s = estado.selecao;
  if (!s) return aviso('Selecione uma luz ou um objeto para excluir');
  const n = clonar(estado.shot);
  if (s.tipo === 'luz') {
    const reg = cena.luzes.get(s.nome);
    if (reg?.extra) n.luzes_extras = n.luzes_extras.filter((l) => l.nome !== s.nome);
    else { n.overrides ||= []; n.overrides.push({ alvo: `luz:${s.nome}`, campo: 'removida', valor: true, original: false, quem: 'você', em: Date.now() }); }
  } else if (s.instancia && s.instancia !== '__previa' && s.tipo !== 'osso') {
    n.assets = n.assets.filter((a) => a.nome !== s.instancia);
  } else return aviso('Ossos se editam na área Rig');
  cena.selecionar(null);
  estado.shot = n; ctx.montarCena();
  await ctx.salvar(estado.shotCaminho, n, `excluir ${s.nome || s.instancia}`);
  aviso(`Excluído${s.tipo === 'luz' && !cena.luzes.get(s.nome)?.extra ? ' do shot (a luz continua no rig; reverta em Overrides)' : ''}. Ctrl+Z desfaz.`);
}

/** Aponta a luz selecionada para o centro do objeto escolhido. */
export function apontarPara(ctx, nomeLuz, alvoInst) {
  const inst = ctx.cena.instancias.get(alvoInst);
  if (!inst) return;
  const c = new THREE.Box3().setFromObject(inst.raiz).getCenter(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3));
  ctx.definirOverride(`luz:${nomeLuz}`, 'alvo', c, ctx.cena.luzes.get(nomeLuz).base.alvo);
}

/** Menu "Adicionar" da barra do viewport. */
export function menuAdicionar(ctx, botao) {
  const existente = document.getElementById('menu-adicionar');
  if (existente) { existente.remove(); return; }
  const r = botao.getBoundingClientRect();
  const fechar = (devolver = true) => { menu.remove(); removeEventListener('pointerdown', fora, true); if (devolver) botao?.focus(); };
  const fora = (e) => { if (!menu.contains(e.target) && e.target !== botao) fechar(false); };
  const item = (rot, dica, fn, icone) => h('button.item-menu', { role: 'menuitem', tabindex: '-1', dica, onclick: () => { fechar(false); fn(); } }, icone && h('span.icone-menu', { html: icone }), rot);
  const lib = Object.entries(ctx.estado.assets).filter(([, a]) => a.tipo !== 'personagem' || true);
  const menu = h('div.menu#menu-adicionar', { role: 'menu', 'aria-label': 'Adicionar à cena', style: { left: r.left + 'px', top: r.bottom + 6 + 'px' } },
    h('div.menu-grupo', 'Luz'),
    h('div.menu-grade', LUZES.map((l) => item(l.nome, l.dica, () => adicionarLuz(ctx, l.tipo), ICONES[l.tipo]))),
    h('div.menu-grupo', 'Forma rápida'),
    h('div.menu-grade', FORMAS.map((f) => item(f.nome, f.dica + '. Vira um prop na biblioteca', () => adicionarForma(ctx, f.tipo), ICONES.forma))),
    h('div.menu-grupo', 'Da biblioteca'),
    h('div.menu-lista', lib.map(([ref, a]) => item(`${a.id}`, `${ref} · v${a.versao}${a.descricao ? ' · ' + a.descricao : ''}`, () => colocarNoShot(ctx, ref), ICONES[a.tipo] || ICONES.forma))));
  document.body.append(menu);
  const m = menu.getBoundingClientRect();
  if (m.right > innerWidth - 8) menu.style.left = innerWidth - m.width - 8 + 'px';
  // teclado: foco entra no menu, setas navegam, Esc fecha e devolve o foco ao botão
  const itens = [...menu.querySelectorAll('[role=menuitem]')];
  const focar = (i) => itens[(i + itens.length) % itens.length]?.focus();
  menu.addEventListener('keydown', (e) => {
    const i = itens.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); focar(i + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); focar(i - 1); }
    else if (e.key === 'Home') { e.preventDefault(); focar(0); }
    else if (e.key === 'End') { e.preventDefault(); focar(-1); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
    else if (e.key === 'Tab') fechar(false);
  });
  focar(0);
  setTimeout(() => addEventListener('pointerdown', fora, true));
}

const s = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONES = {
  ponto: s('<circle cx="12" cy="11" r="4"/><path d="M12 2v2M12 18v4M3 11h2M19 11h2M5.6 4.6l1.4 1.4M17 16l1.4 1.4M5.6 17.4 7 16M17 6l1.4-1.4"/>'),
  spot: s('<path d="M9 3h6l-1 5h-4z"/><path d="M10 8 5 20h14L14 8"/>'),
  area: s('<rect x="4" y="5" width="16" height="10" rx="1"/><path d="M8 19l-1 2M12 19v2M16 19l1 2"/>'),
  direcional: s('<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  forma: s('<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M12 12 20 7.5M12 12v9M12 12 4 7.5"/>'),
  personagem: s('<circle cx="12" cy="6" r="3"/><path d="M8 21v-6l-2-4h12l-2 4v6"/>'),
  cenario: s('<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/>'),
  prop: s('<rect x="5" y="7" width="14" height="12" rx="1"/><path d="M5 11h14M10 7V5h4v2"/>'),
};
export { ICONES };
