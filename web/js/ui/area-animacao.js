// Área Animação: outliner (instâncias, peças, ossos, luzes, câmera), overrides com promover e
// reverter, propriedades da seleção e a timeline.
import { h, limpar, secao, campoSlider, campoVetor, campoCor, aviso } from './comum.js';
import { apontarPara, excluirSelecao } from './cena-edicao.js';
import { criarTimeline } from './timeline.js';
import { clonar } from '../estado.js';
import { controlesIK, cadeiaIK, IK_PREFIXO, avaliarTrilha } from '../motor/animacao.js';
import { cadeiasDe } from '../motor/ossos.js';
import { simularFisica, aplicarFisica } from '../motor/fisica.js';

export function outliner(ctx, raiz, { mostrarPartes = true, mostrarOssos = true } = {}) {
  const { estado, cena } = ctx;
  const abertos = outliner.abertos ||= new Set([...cena.instancias.keys()].filter((n) => cena.instancias.get(n).receita.tipo === 'personagem'));
  const sel = estado.selecao;
  const eSel = (s) => sel && sel.tipo === s.tipo && sel.instancia === s.instancia && sel.parte === s.parte && sel.osso === s.osso && sel.nome === s.nome && sel.cadeia === s.cadeia && !!sel.polo === !!s.polo;
  const naMulti = (s) => s.tipo === 'parte' && !s.parte && cena.multi?.has(s.instancia);
  const no = (s, rotulo, tipo, nivel, extra) => h('button.no' + (eSel(s) || naMulti(s) ? '.sel' : ''), { style: { paddingLeft: 6 + nivel * 14 + 'px' }, onclick: (e) => cena.selecionar(s, {}, e.ctrlKey || e.shiftKey || e.metaKey), dica: (extra?.dica ? extra.dica + ' · ' : '') + 'Ctrl ou Shift + clique soma à seleção; I isola a seleção' }, extra?.antes, h('span', rotulo), h('span.tipo', tipo));
  const itens = [];
  for (const inst of cena.instancias.values()) {
    const aberto = abertos.has(inst.nome);
    const s = { tipo: 'parte', instancia: inst.nome };
    itens.push(h('div.linha', { style: { gap: 0 } },
      h('button.olho', { 'aria-label': aberto ? 'Recolher' : 'Expandir', dica: aberto ? 'Recolher' : 'Mostrar peças e ossos', onclick: () => { aberto ? abertos.delete(inst.nome) : abertos.add(inst.nome); outliner(ctx, raiz, { mostrarPartes, mostrarOssos }); } }, aberto ? '▾' : '▸'),
      h('div', { style: { flex: 1, minWidth: 0 } }, no(s, inst.nome, `${inst.receita.tipo} v${inst.receita.versao}`, 0, { dica: `${inst.ref} · versão travada no shot` }))));
    if (!aberto) continue;
    if (mostrarOssos && inst.ossos) {
      const C = cadeiasDe(inst); const ativos = new Set(controlesIK(estado.shot || {}).filter((c) => c.inst === inst.nome).map((c) => c.cadeia));
      for (const ch of [...C.pernas, ...C.bracos]) itens.push(no({ tipo: 'ik', instancia: inst.nome, cadeia: ch.nome }, 'IK ' + ch.nome.replace('_', ' '), ativos.has(ch.nome) ? 'IK ativo' : 'alça', 1, { dica: 'Alça de IK: arraste a ponta (mão ou pé) e o membro segue; a direção do joelho ou cotovelo tem alça própria' }));
    }
    if (mostrarOssos && inst.ossos) for (const b of inst.ossos.keys()) itens.push(no({ tipo: 'osso', instancia: inst.nome, osso: b }, b, 'osso', 2));
    if (mostrarPartes) for (const p of inst.partes.keys()) itens.push(no({ tipo: 'parte', instancia: inst.nome, parte: p }, p, 'peça', 2));
  }
  const luzes = [...cena.luzes.values()].map((l) => no({ tipo: 'luz', nome: l.def.nome }, l.def.nome, l.def.tipo, 0));
  limpar(raiz, h('div.arvore', itens), h('div.lbl', { style: { padding: '8px 14px 4px' } }, 'Luzes'), h('div.arvore', luzes));
}

export function listaOverrides(ctx, raiz) {
  const ov = ctx.estado.shot?.overrides || [];
  const txt = (v) => (Array.isArray(v) ? v.map((x) => +(+x).toFixed(2)).join(', ') : typeof v === 'number' ? +v.toFixed(3) : v);
  limpar(raiz, secao(`Overrides do shot (${ov.length})`, null,
    !ov.length && h('p.lbl', { style: { margin: 0 } }, 'Ajustes que você faz em luz e material ficam aqui antes de virar padrão da biblioteca.'),
    ov.map((o) => h('div.cartao',
      h('div.linha', { style: { justifyContent: 'space-between' } }, h('span', { style: { fontSize: '12px' } }, `${o.alvo.replace(':', ' ')} · ${o.campo}`), h('span.etiqueta.aviso', o.quem)),
      h('span.etiqueta', { style: { color: 'var(--texto2)' } }, `${o.original != null ? txt(o.original) + ' → ' : ''}${txt(o.valor)}`),
      h('div.linha',
        h('button.tb.peq', { dica: 'Grava este valor na biblioteca: todo shot que usa o asset passa a usar', onclick: () => ctx.promoverOverride(o) }, 'Promover'),
        h('button.tb.peq', { dica: 'Volta ao valor da biblioteca', onclick: () => ctx.reverterOverride(o) }, 'Reverter'))))));
}

/** Painel de propriedades da seleção (usado também por outras áreas). */
export function propriedades(ctx, raiz) {
  const { estado, cena } = ctx;
  const s = estado.selecao;
  const r2d = (v) => +(v * 180 / Math.PI).toFixed(2);
  if (!s) {
    const cam = estado.shot?.camera || {};
    return limpar(raiz,
      secao('Nada selecionado', null, h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, 'Clique num objeto no viewport ou no outliner. Com a câmera do shot ativa (C), Inserir key grava a posição da câmera.')),
      secao('Câmera do shot', null,
        campoSlider({ rotulo: 'Lente', unidade: 'mm', valor: cam.lente_mm || 35, min: 12, max: 135, passo: 1, dica: 'Distância focal. 24 abre, 35 natural, 85 retrato',
          aoMudar: (v) => { cena.cameraShot.setFocalLength(v); cena.sujo = true; },
          aoSoltar: async (v) => { const n = clonar(estado.shot); n.camera = { ...n.camera, lente_mm: v }; estado.shot = n; await ctx.salvar(estado.shotCaminho, n, 'lente'); } }),
        h('button.tb', { dica: 'Grava posição e alvo atuais da câmera de trabalho como key da câmera do shot', onclick: () => keyCameraDaVista(ctx) }, 'Key da câmera a partir da vista')));
  }
  if (s.tipo === 'luz') return propriedadesLuz(ctx, raiz, s.nome);
  if (s.tipo === 'ik') return propriedadesIK(ctx, raiz, s);
  const inst = cena.instancias.get(s.instancia);
  if (!inst) return limpar(raiz);
  if (s.tipo === 'osso') {
    const b = inst.ossos.get(s.osso); const lim = inst.template?.limites_juntas?.[s.osso];
    return limpar(raiz, secao(`Osso ${s.osso}`, h('span.etiqueta', inst.nome),
      h('div.grade3', h('span.lbl', 'Rotação °'), ...[b.rotation.x, b.rotation.y, b.rotation.z].map((v) => h('span.val', { style: { display: 'flex', alignItems: 'center' } }, r2d(v)))),
      lim && h('div.linha', { style: { flexWrap: 'wrap', gap: '6px' }, dica: 'Limites de rotação do template de rig: a avaliação prende o osso aqui, mesmo que uma key peça mais' }, h('span.lbl', 'Limites'), ...['x', 'y', 'z'].filter((e) => lim[e]).map((e) => h('span.etiqueta', `${e} ${lim[e][0]}° a ${lim[e][1]}°`))),
      h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, 'Gire com o gizmo (R) e grave com Inserir key: na camada Correções a key guarda só a diferença, sem estragar a animação base.')));
  }
  const parte = s.parte && inst.raiz.getObjectByName(s.parte);
  const matNome = parte?.userData.material;
  const mat = matNome && inst.materiais[matNome];
  const alvoMat = `material:${inst.nome}/${matNome}`;
  const valor = (campo, padrao) => ctx.lerOverride(alvoMat, campo)?.valor ?? mat?.userData.def?.[campo] ?? padrao;
  const orig = (campo, padrao) => mat?.userData.def?.[campo] ?? padrao;
  const base = estado.shot.assets.find((a) => a.nome === inst.nome);
  limpar(raiz,
    secao(parte ? `Peça ${s.parte}` : inst.nome, h('span.etiqueta', `${inst.ref}@v${inst.receita.versao}`),
      campoVetor({ rotulo: 'Posição', valor: base?.pos || [0, 0, 0], dica: 'Posição base da instância no shot (a animação soma por cima)',
        aoMudar: async (v) => { const n = clonar(estado.shot); n.assets.find((a) => a.nome === inst.nome).pos = v; estado.shot = n; ctx.montarCena(); await ctx.salvar(estado.shotCaminho, n, `posição ${inst.nome}`); } }),
      campoVetor({ rotulo: 'Rotação °', valor: base?.rot || [0, 0, 0], passo: 1, dica: 'Rotação base em graus',
        aoMudar: async (v) => { const n = clonar(estado.shot); n.assets.find((a) => a.nome === inst.nome).rot = v; estado.shot = n; ctx.montarCena(); await ctx.salvar(estado.shotCaminho, n, `rotação ${inst.nome}`); } })),
    mat && secao(`Material ${matNome}`, h('span.etiqueta', { dica: 'Mudanças aqui viram override do shot' }, 'override'),
      campoCor({ rotulo: 'Cor', valor: valor('cor', '#808080'), dica: 'Cor base (albedo)', aoMudar: (v) => ctx.preverOverride(alvoMat, 'cor', v), aoSoltar: (v) => ctx.definirOverride(alvoMat, 'cor', v, orig('cor')) }),
      campoSlider({ rotulo: 'Rugosidade', valor: valor('rugosidade', 0.5), dica: '0 espelho, 1 fosco', aoMudar: (v) => ctx.preverOverride(alvoMat, 'rugosidade', v), aoSoltar: (v) => ctx.definirOverride(alvoMat, 'rugosidade', v, orig('rugosidade')) }),
      campoSlider({ rotulo: 'Metálico', valor: valor('metalico', 0), dica: '0 dielétrico (plástico, tinta), 1 metal puro', aoMudar: (v) => ctx.preverOverride(alvoMat, 'metalico', v), aoSoltar: (v) => ctx.definirOverride(alvoMat, 'metalico', v, orig('metalico')) }),
      campoSlider({ rotulo: 'Verniz', valor: valor('verniz', 0), dica: 'Camada de verniz brilhante por cima', aoMudar: (v) => ctx.preverOverride(alvoMat, 'verniz', v), aoSoltar: (v) => ctx.definirOverride(alvoMat, 'verniz', v, orig('verniz')) })),
    !inst.ossos && secaoFisica(ctx, inst, () => propriedades(ctx, raiz)),
    parte && secao('Origem', null, h('span.etiqueta', { style: { color: 'var(--texto2)' } }, `passo "${parte.userData.passo}" · ${parte.userData.tipo || ''}${parte.userData.osso ? ' · osso ' + parte.userData.osso : ''}`),
      h('button.tb', { dica: 'Abre a receita do modelo neste passo', onclick: () => { estado.passoModelagem = { ref: inst.ref, passo: parte.userData.origem || parte.userData.passo }; ctx.trocarArea('modelagem'); } }, 'Abrir na Modelagem')));
}

export function propriedadesLuz(ctx, raiz, nome) {
  const l = ctx.cena.luzes.get(nome); if (!l) return limpar(raiz);
  const d = l.def, alvo = `luz:${nome}`;
  const campo = (c, extra) => campoSlider({ ...extra, valor: d[c] ?? extra.padrao, aoMudar: (v) => ctx.preverOverride(alvo, c, v), aoSoltar: (v) => ctx.definirOverride(alvo, c, v, l.base[c]) });
  limpar(raiz,
    secao(`Luz ${nome}`, h('span.etiqueta', d.tipo),
      h('div.linha', h('span.rot', 'Ligada'), h('input', { type: 'checkbox', checked: d.ligada !== false, 'aria-label': 'Luz ligada', onchange: (e) => ctx.definirOverride(alvo, 'ligada', e.target.checked, true) })),
      campoCor({ rotulo: 'Cor', valor: d.cor, dica: 'Cor da luz', aoMudar: (v) => ctx.preverOverride(alvo, 'cor', v), aoSoltar: (v) => ctx.definirOverride(alvo, 'cor', v, l.base.cor) }),
      campo('intensidade', { rotulo: 'Intensidade', min: 0, max: d.tipo === 'area' ? 50 : 1000, passo: 0.5, dica: d.tipo === 'area' ? 'Nits (área)' : 'Candelas: com decaimento físico, cai com o quadrado da distância' }),
      d.tipo === 'spot' && campo('angulo', { rotulo: 'Abertura', unidade: '°', min: 2, max: 89, passo: 1, padrao: 30, dica: 'Ângulo do cone' }),
      d.tipo === 'spot' && campo('suavidade', { rotulo: 'Borda', min: 0, max: 1, passo: 0.01, padrao: 0.4, dica: 'Suavidade da borda do cone' }),
      d.tipo === 'spot' && campo('raio', { rotulo: 'Tamanho', unidade: 'm', min: 0, max: 2, passo: 0.01, padrao: 0.1, dica: 'Tamanho físico da fonte: sombra mais macia no path tracing' }),
      campoVetor({ rotulo: 'Posição', valor: d.pos, dica: 'Também dá para arrastar o gizmo no viewport (G)', aoMudar: (v) => ctx.definirOverride(alvo, 'pos', v, l.base.pos) }),
      d.tipo !== 'ponto' && campoVetor({ rotulo: 'Aponta para', valor: d.alvo || [0, 0, 0], dica: 'Ponto para onde a luz aponta. Ou gire o gizmo no viewport (R)', aoMudar: (v) => ctx.definirOverride(alvo, 'alvo', v, l.base.alvo) }),
      d.tipo !== 'ponto' && h('div.linha', h('span.rot', { dica: 'Aponta a luz para o centro de um objeto da cena' }, 'Mirar em'),
        h('select.campo', { 'aria-label': 'Mirar a luz em', onchange: (e) => { if (e.target.value) apontarPara(ctx, nome, e.target.value); e.target.value = ''; } },
          h('option', { value: '' }, 'escolha um objeto'), [...ctx.cena.instancias.keys()].filter((n) => n !== '__previa').map((n) => h('option', { value: n }, n)))),
      d.tipo === 'area' && campo('largura', { rotulo: 'Largura', unidade: 'm', min: 0.1, max: 10, passo: 0.05, padrao: 1, dica: 'Largura do painel' }),
      d.tipo === 'area' && campo('altura', { rotulo: 'Altura', unidade: 'm', min: 0.1, max: 10, passo: 0.05, padrao: 1, dica: 'Altura do painel' }),
      l.luz.shadow && h('div.linha', h('span.rot', { dica: 'Projeta sombra (custa desempenho)' }, 'Sombra'), h('input', { type: 'checkbox', checked: !!d.sombra, 'aria-label': 'Sombra', onchange: (e) => ctx.definirOverride(alvo, 'sombra', e.target.checked, !!l.base.sombra) })),
      h('div.linha', { style: { gap: '6px', marginTop: '4px' } },
        h('button.tb', { dica: 'Mover a luz no viewport | G', onclick: () => { ctx.cena.transform.setMode('translate'); ctx.atualizarBarra(); } }, 'Mover'),
        d.tipo !== 'ponto' && h('button.tb', { dica: 'Girar o gizmo no viewport aponta a luz | R', onclick: () => { ctx.cena.transform.setMode('rotate'); ctx.atualizarBarra(); } }, 'Girar'),
        h('button.tb', { dica: l.extra ? 'Apaga esta luz do shot | Delete' : 'Tira esta luz deste shot (continua no rig de luz) | Delete', onclick: () => excluirSelecao(ctx) }, 'Excluir')),
      l.extra && h('p.lbl', { style: { margin: '4px 0 0', lineHeight: 1.5 } }, 'Luz criada neste shot.')));
}

// ------------------------------------------------------------------ física
/** Liga a instância como corpo físico do shot e simula/grava as keys. */
function secaoFisica(ctx, inst, redesenhar) {
  const { estado } = ctx; const F = estado.shot.fisica || {};
  const c = (F.corpos || []).find((x) => x.alvo === inst.nome);
  const mudar = async (fn, desc) => {
    const n = clonar(estado.shot); n.fisica = clonar(n.fisica || {}); n.fisica.corpos ||= [];
    fn(n.fisica, n); if (!n.fisica.corpos.length && !n.fisica.explosoes?.length) delete n.fisica;
    estado.shot = n; await ctx.salvar(estado.shotCaminho, n, desc); redesenhar();
  };
  const campo = (rot, k, padrao, min, max, passo, dica) => campoSlider({ rotulo: rot, valor: c[k] ?? padrao, min, max, passo, dica,
    aoSoltar: (v) => mudar((f) => { f.corpos.find((x) => x.alvo === inst.nome)[k] = v; }, `física ${inst.nome} ${k}`) });
  return secao('Física', c ? h('span.etiqueta', { style: { color: 'var(--ok)' } }, 'corpo') : null,
    h('div.linha', h('span.rot', { dica: 'A instância cai, quica e bate no cenário. A simulação é gravada em keys (trilhas pos e rot), então o render bate com o preview' }, 'Corpo físico'),
      h('input', { type: 'checkbox', checked: !!c, 'aria-label': 'Corpo físico', onchange: (e) => mudar((f) => { f.corpos = f.corpos.filter((x) => x.alvo !== inst.nome); if (e.target.checked) f.corpos.push({ alvo: inst.nome, forma: 'auto', massa: 5, quique: 0.2, atrito: 0.6 }); }, e.target.checked ? `física em ${inst.nome}` : `tira física de ${inst.nome}`) })),
    c && [
      h('label.lbl', 'Forma do colisor'),
      h('select.campo', { 'aria-label': 'Forma do colisor', dica: 'auto: casco convexo para peças compactas, caixa para as compridas', onchange: (e) => mudar((f) => { f.corpos.find((x) => x.alvo === inst.nome).forma = e.target.value; }, 'forma do colisor') },
        ['auto', 'caixa', 'esfera', 'casco'].map((v) => h('option', { value: v, selected: (c.forma || 'auto') === v }, v))),
      campo('Massa', 'massa', 5, 0.1, 500, 0.1, 'Quilos'),
      campo('Quique', 'quique', 0.2, 0, 1, 0.01, '0 não quica, 1 quica sem perder energia'),
      campo('Atrito', 'atrito', 0.6, 0, 1.5, 0.01, 'Quanto escorrega no chão'),
      h('div.linha', { style: { gap: '6px', flexWrap: 'wrap', marginTop: '4px' } },
        h('button.tb', { dica: 'Simula do início ao fim do shot e grava keys de posição e rotação de todos os corpos (troca as keys geradas antes), mais os sons de impacto', onclick: (e) => simularEGravar(ctx, e.currentTarget) }, 'Simular e gravar'),
        h('button.tb', { dica: 'Explosão no quadro atual, no centro deste objeto, empurrando os corpos próximos', onclick: () => mudar((f) => { inst.raiz.updateMatrixWorld(true); const m = inst.raiz.matrixWorld.elements; (f.explosoes ||= []).push({ q: estado.quadro, pos: [m[12], m[13] - 0.3, m[14]].map((x) => +x.toFixed(2)), forca: 12, raio: 4 }); }, `explosão q${estado.quadro}`) }, 'Explosão aqui')),
      F.explosoes?.length && h('span.etiqueta', { style: { color: 'var(--texto2)' } }, `explosões: ${F.explosoes.map((x) => 'q' + x.q).join(', ')}`),
    ]);
}
export async function simularEGravar(ctx, botao) {
  const { estado, cena } = ctx; const qAntes = estado.quadro;
  if (botao) { botao.disabled = true; botao.textContent = 'Simulando…'; }
  try {
    const r = await simularFisica(cena, estado.shot, { fps: estado.manifesto.fps || 24, aoProgresso: (f) => { if (botao) botao.textContent = `Simulando… ${Math.round(f * 100)}%`; } });
    const n = aplicarFisica(clonar(estado.shot), r);
    estado.shot = n; ctx.irQuadro(qAntes);
    await ctx.salvar(estado.shotCaminho, n, `simulação física (${r.relatorio.corpos.length} corpos)`);
    aviso(`Física gravada: ${r.relatorio.corpos.length} corpos, ${r.relatorio.impactos} sons de impacto, ${r.relatorio.ms} ms`, 'ok');
    return r.relatorio;
  } catch (e) { aviso('Simulação falhou: ' + e.message, 'erro'); throw e; } finally { if (botao) { botao.disabled = false; botao.textContent = 'Simular e gravar'; } }
}

// ------------------------------------------------------------------ controles de IK
const nomeIK = (s) => `${s.instancia}.${IK_PREFIXO}${s.cadeia}`;
/** Grava uma key numa trilha do controle de IK (alvo, polo ou peso) no quadro atual. */
export async function keyIK(ctx, s, prop, v, descricao) {
  const { estado } = ctx; const n = clonar(estado.shot); const q = estado.quadro; const alvo = nomeIK(s);
  let t = n.trilhas.find((x) => x.alvo === alvo && x.prop === prop);
  if (t?.travada) return aviso('Trilha travada: destrave (L) para editar', 'erro');
  if (!t) { t = { alvo, prop, camada: 'base', keys: [] }; n.trilhas.push(t); }
  const val = Array.isArray(v) ? v.map((x) => +x.toFixed(3)) : +(+v).toFixed(3);
  const i = t.keys.findIndex((k) => k.q === q); const k = { q, v: val, i: 'suave' };
  i >= 0 ? (t.keys[i] = k) : t.keys.push(k); t.keys.sort((a, b) => a.q - b.q);
  estado.shot = n; ctx.irQuadro(q);
  await ctx.salvar(estado.shotCaminho, n, descricao || `IK ${s.cadeia} ${prop} q${q}`);
}

export function propriedadesIK(ctx, raiz, s) {
  const { estado, cena } = ctx;
  const inst = cena.instancias.get(s.instancia), ch = cadeiaIK(inst, s.cadeia);
  if (!ch) return limpar(raiz, secao('IK', null, h('p.lbl', 'Cadeia não encontrada no rig.')));
  const c = controlesIK(estado.shot).find((x) => x.inst === s.instancia && x.cadeia === s.cadeia);
  const perna = cadeiasDe(inst).pernas.includes(ch), junta = perna ? 'joelho' : 'cotovelo', ponta = perna ? 'pé' : 'mão', aPonta = perna ? 'o pé' : 'a mão';
  const q = estado.quadro;
  const pesoAgora = c?.peso ? (c.peso.keys.length ? +(+avaliarTrilha(c.peso.keys, q)).toFixed(2) : 1) : (c?.alvo ? 1 : 0);
  const nk = (t) => t?.keys.length || 0;
  const sel = (polo) => cena.selecionar({ ...s, polo: polo || undefined });
  limpar(raiz, secao(`IK ${s.cadeia.replace('_', ' ')}`, h('span.etiqueta', { style: { color: c?.alvo ? 'var(--ok)' : 'var(--texto2)' } }, c?.alvo ? 'ativo' : 'sem keys'),
    h('div.alternador', { role: 'group', 'aria-label': 'Alça selecionada' },
      h('button', { 'aria-pressed': String(!s.polo), dica: `Arraste no viewport para pôr ${aPonta} onde quiser | G`, onclick: () => sel(false) }, `Ponta (${ponta})`),
      h('button', { 'aria-pressed': String(!!s.polo), dica: `Arraste para escolher para onde o ${junta} aponta`, onclick: () => sel(true) }, `Direção do ${junta}`)),
    h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, `Arraste a alça no viewport: soltar grava uma key no quadro ${q}. ${aPonta[0].toUpperCase() + aPonta.slice(1)} mantém a orientação; o ${junta} dobra para o lado da bolinha azul.`),
    campoSlider({ rotulo: 'FK ↔ IK', valor: pesoAgora, min: 0, max: 1, passo: 0.05, dica: '0: o membro segue só a animação dos ossos (FK). 1: a alça manda (IK). Grava key no quadro atual, então dá para trocar no meio do shot',
      aoSoltar: (v) => keyIK(ctx, s, 'peso', v, `IK ${s.cadeia} FK/IK ${v} q${q}`) }),
    h('div.linha', { style: { gap: '6px', flexWrap: 'wrap' } },
      h('button.tb', { dica: 'Grava as duas alças onde estão agora, neste quadro (segura o membro parado daqui em diante)', onclick: async () => { await keyIK(ctx, s, 'alvo', cena.alcaIK.position.toArray()); await keyIK(ctx, s, 'polo', cena.alcaPolo.position.toArray()); } }, 'Key das alças'),
      c && h('button.tb', { dica: 'Apaga todas as trilhas deste controle de IK (o membro volta à animação dos ossos)', onclick: async () => {
        const n = clonar(estado.shot); const alvo = nomeIK(s); n.trilhas = n.trilhas.filter((t) => t.alvo !== alvo);
        estado.shot = n; ctx.irQuadro(q); await ctx.salvar(estado.shotCaminho, n, `apaga IK ${s.cadeia}`); propriedadesIK(ctx, raiz, s);
      } }, 'Apagar controle')),
    h('span.etiqueta', { style: { color: 'var(--texto2)' } }, `keys: ponta ${nk(c?.alvo)} · ${junta} ${nk(c?.polo)} · FK/IK ${nk(c?.peso)}`)));
}

async function keyCameraDaVista(ctx) {
  const { estado, cena } = ctx; const n = clonar(estado.shot); const q = estado.quadro;
  const put = (prop, v) => {
    let t = n.trilhas.find((x) => x.alvo === 'camera' && x.prop === prop && (x.camada || 'base') === 'base');
    if (!t) { t = { alvo: 'camera', prop, camada: 'base', keys: [] }; n.trilhas.push(t); }
    if (t.travada) throw new Error('trilha da câmera travada');
    const i = t.keys.findIndex((k) => k.q === q); const k = { q, v: v.map((x) => +x.toFixed(3)), i: 'suave' };
    i >= 0 ? (t.keys[i] = k) : t.keys.push(k); t.keys.sort((a, b) => a.q - b.q);
  };
  try { put('pos', cena.camera.position.toArray()); put('alvo', cena.controles.target.toArray()); } catch (e) { return aviso(e.message, 'erro'); }
  estado.shot = n; ctx.irQuadro(q);
  await ctx.salvar(estado.shotCaminho, n, `key câmera q${q}`);
  aviso(`Key de câmera no quadro ${q}`);
}

export default {
  id: 'animacao', nome: 'Animação', dica: 'Outliner, timeline por camadas e ajustes ao vivo do shot',
  montar(ctx) {
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir'), baixo = document.getElementById('painel-baixo');
    const arvore = h('div'), ovs = h('div'), props = h('div');
    const etiquetaShot = h('span.etiqueta', { style: { color: 'var(--fraco)' } }, ctx.estado.shot?.id);
    limpar(esq, h('section.sec', h('div.cab', h('h2', 'Outliner'), etiquetaShot)), arvore, ovs);
    limpar(dir, props);
    const tl = criarTimeline(ctx, baixo);
    const tudo = () => { etiquetaShot.textContent = ctx.estado.shot?.id || ''; outliner(ctx, arvore); listaOverrides(ctx, ovs); propriedades(ctx, props); };
    const offs = [
      ctx.ouvir('selecao', () => { outliner(ctx, arvore); propriedades(ctx, props); }),
      ctx.ouvir('cena', tudo), ctx.ouvir('overrides', () => listaOverrides(ctx, ovs)),
      ctx.ouvir('quadro', () => { if (['osso', 'ik'].includes(ctx.estado.selecao?.tipo)) propriedades(ctx, props); }),
      ctx.ouvir('transformou', async ({ obj }) => {
        const s = ctx.estado.selecao; if (!s) return;
        if (s.tipo === 'osso') return tl.inserirKey(s, 'correcoes');
        if (s.tipo === 'ik') { await keyIK(ctx, s, s.polo ? 'polo' : 'alvo', obj.position.toArray()); return propriedades(ctx, props); }
        const temTrilha = ctx.estado.shot.trilhas.some((t) => t.alvo === s.instancia && t.prop === 'pos');
        if (temTrilha) return tl.inserirKey({ tipo: 'parte', instancia: s.instancia }, 'base');
        const n = clonar(ctx.estado.shot); const a = n.assets.find((x) => x.nome === s.instancia);
        a.pos = obj.position.toArray().map((v) => +v.toFixed(3)); a.rot = [obj.rotation.x, obj.rotation.y, obj.rotation.z].map((v) => +(v * 180 / Math.PI).toFixed(2));
        ctx.estado.shot = n; ctx.montarCena(); await ctx.salvar(ctx.estado.shotCaminho, n, `mover ${s.instancia}`); propriedades(ctx, props);
      }),
    ];
    tudo();
    return { desmontar() { offs.forEach((f) => f()); tl.desmontar(); } };
  },
};
