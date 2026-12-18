// Estado central do Estúdio: projeto, shot aberto, seleção, quadro atual e histórico de ajustes
// (desfazer/refazer). Toda mudança passa por `ajustar`, que grava o diff e salva no arquivo.

const ouvintes = new Map();

export const estado = {
  manifesto: {},
  arquivos: [],
  area: 'animacao',
  shotCaminho: null,
  shot: null,            // JSON do shot aberto
  assets: {},            // ref -> JSON do asset (receita)
  rigs: {},              // id -> template
  luzes: {},             // ref -> rig de luz
  quadro: 0,
  tocando: false,
  selecao: null,         // { tipo: 'objeto'|'osso'|'luz'|'camera', nome, asset, parte }
  modoVisual: 'sombreado',
  isolar: 'tudo',
  motor: 'raster',
  tickets: [],
  conectado: false,
  ajustes: [],           // pilha de desfazer: { caminho, antes, depois, descricao, quem }
  refazer: [],
};

export function ouvir(evento, fn) {
  if (!ouvintes.has(evento)) ouvintes.set(evento, new Set());
  ouvintes.get(evento).add(fn);
  return () => ouvintes.get(evento).delete(fn);
}

export function emitir(evento, dado) {
  for (const fn of ouvintes.get(evento) || []) {
    try { fn(dado); } catch (e) { console.error(evento, e); }
  }
}

export function definir(campo, valor) {
  if (estado[campo] === valor) return;
  estado[campo] = valor;
  emitir(campo, valor);
}

/** Lê um caminho "a.b.0.c" num objeto. */
export function pegar(obj, caminho) {
  return caminho.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

/** Escreve num caminho "a.b.0.c", criando objetos no meio. */
export function colocar(obj, caminho, valor) {
  const partes = caminho.split('.');
  let o = obj;
  for (let i = 0; i < partes.length - 1; i++) {
    const k = partes[i];
    if (o[k] == null) o[k] = /^\d+$/.test(partes[i + 1]) ? [] : {};
    o = o[k];
  }
  o[partes.at(-1)] = valor;
}

export const clonar = (v) => structuredClone(v);
