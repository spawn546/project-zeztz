// Área Rig: pipeline de ossos em etapas com checagem automática e aprovação travada, mais as
// ferramentas para mexer no esqueleto: mover juntas, criar ossos, espelhar, ligar peças a ossos,
// escolher vínculo rígido ou suave e pintar pesos. Tudo grava na receita do personagem.
import * as THREE from 'three';
import { h, limpar, secao, aviso, campoSlider } from './comum.js';
import { ETAPAS_RIG, aplicarPose, poseRepouso, checarPose, testarTodas } from '../motor/rig.js';
import { clonar } from '../estado.js';

const ABAS = [
  { id: 'poses', nome: 'Poses', dica: 'Poses de teste: colisões e perda de volume' },
  { id: 'ossos', nome: 'Ossos', dica: 'Mover juntas, criar ossos, espelhar e ligar peças' },
  { id: 'pesos', nome: 'Pesos', dica: 'Pincel de pesos para peças com vínculo suave' },
];

export default {
  id: 'rig', nome: 'Rig', dica: 'Ossos do personagem: editar esqueleto, pesos, poses de teste e aprovação',
  montar(ctx) {
    const { estado, cena } = ctx;
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir');
    const personagens = () => Object.keys(estado.assets).filter((r) => estado.assets[r].tipo === 'personagem');
    let ref = localStorage.getItem('estudio.rig.ref');
    if (!personagens().includes(ref)) ref = personagens()[0];
    let inst = null, pose = 'Repouso', resultados = null, aba = localStorage.getItem('estudio.rig.aba') || 'poses';
    let filhosJuntos = true;
    const pincel = { modo: 'somar', raio: 0.08, forca: 0.5 };
    const marcas = new THREE.Group(); cena.ajudantes.add(marcas);
    const modoAntes = cena.modoVisual;
    const vp = document.getElementById('viewport');
    const cursor = h('div.pincel-cursor', { style: { display: 'none' } }); vp.append(cursor);

    const receita = () => estado.assets[ref];
    async function gravarReceita(muda, desc) {
      const n = clonar(receita()); n.rig ||= {}; muda(n);
      if (n.rig.aprovado) { delete n.rig.aprovado; aviso('Rig reaberto: mudou depois da aprovação'); }
      estado.assets[ref] = n;
      await ctx.salvar(`biblioteca/${ref}.json`, n, desc);
      const sel = estado.selecao; previa();
      if (sel?.tipo === 'osso' && inst.ossos?.has(sel.osso)) cena.selecionar({ ...sel, instancia: '__previa' });
      desenhar();
    }

    function previa() {
      const r = receita(); if (!r) return;
      inst = cena.mostrarPrevia(r, { rigs: estado.rigs });
      cena.editandoOssos = aba === 'ossos';
      cena.definirModoVisual(aba === 'pesos' ? 'pesos' : 'ossos');
      if (inst.ossos) aplicarPoseAtual();
    }

    function aplicarPoseAtual() {
      poseRepouso(inst.ossos);
      if (aba === 'poses') aplicarPose(inst.ossos, inst.template.poses_teste?.[pose] || {});
      const r = checarPose(inst.raiz, inst.ossos, inst.template, inst.suaves);
      marcas.clear();
      if (aba === 'poses') for (const c of r.colisoes) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff8f8f, depthTest: false })); m.position.fromArray(c.ponto); m.renderOrder = 10; marcas.add(m); }
      cena.atualizarCaixaSel(); cena.atualizarJuntas(); cena.sujo = true; ctx.motor.mudou({ transformacoes: true });
      return r;
    }

    function etapas() {
      const r = receita(); const tpl = estado.rigs[r?.rig?.template];
      const st = {};
      st.template = tpl ? { ok: true, txt: `${tpl.id} v${tpl.versao} · ${inst?.ossos?.size || tpl.ossos.length} ossos` } : { ok: false, txt: 'sem template' };
      if (inst?.ossos) {
        const contagem = new Map(); for (const p of inst.partes.values()) if (p.userData.osso) contagem.set(p.userData.osso, (contagem.get(p.userData.osso) || 0) + 1);
        for (const s of inst.suaves || []) for (const b of s.userData.ossos || [s.userData.osso]) contagem.set(b, 1);
        // malha com pesos do arquivo (rig automático): cobre todo osso que recebe peso de algum vértice
        for (const sk of inst.suaves || []) if (sk.userData.juntasImportadas) { const si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, nomes = sk.skeleton.bones.map((b) => b.name); for (let v = 0; v < si.count; v++) for (let j = 0; j < 4; j++) if (sw.getComponent(v, j) > 0.2) contagem.set(nomes[si.getComponent(v, j)], 1); }
        const vazios = [...inst.ossos.keys()].filter((b) => !contagem.has(b) && /(mao|pe|cabeca|braco|antebraco|coxa|canela)/.test(b));
        const ajustes = Object.keys(r.rig?.posicoes || {}).length;
        st.encaixe = { ok: !vazios.length, txt: vazios.length ? `membros sem peça: ${vazios.join(', ')}` : `altura ${r.altura || 1} m${ajustes ? ` · ${ajustes} junta(s) ajustada(s)` : ''}` };
        inst.raiz.updateMatrixWorld(true);
        const assim = [];
        for (const b of inst.ossos.keys()) if (b.endsWith('_esq')) {
          const o = inst.ossos.get(b.replace('_esq', '_dir')); if (!o) continue;
          const pa = inst.ossos.get(b).getWorldPosition(new THREE.Vector3()), pb = o.getWorldPosition(new THREE.Vector3());
          if (Math.abs(pa.x + pb.x) > 0.01 || Math.abs(pa.y - pb.y) > 0.01 || Math.abs(pa.z - pb.z) > 0.01) assim.push(b.replace('_esq', ''));
        }
        st.orientacao = { ok: !assim.length, txt: assim.length ? `lados diferentes: ${assim.join(', ')} (use Espelhar)` : 'esquerda e direita espelhadas' };
        const sem = [...inst.partes.values()].filter((p) => !p.userData.osso).map((p) => p.name);
        const nSuave = inst.suaves?.length || 0;
        st.vinculo = { ok: !sem.length, txt: sem.length ? `sem osso: ${sem.join(', ')}` : `${inst.partes.size - nSuave} rígida(s) · ${nSuave} suave(s)` };
      }
      if (resultados) {
        const valem = Object.values(resultados).filter((v) => !v.dispensada), disp = Object.keys(resultados).filter((k) => resultados[k].dispensada);
        const col = valem.filter((v) => v.colisoes.length).length;
        const vol = valem.filter((v) => v.volumes?.some((x) => !x.ok)).length;
        st.poses = { ok: !col && !vol, txt: col || vol ? [col && `${col} pose(s) com colisão`, vol && `${vol} com perda de volume`].filter(Boolean).join(' · ') : `${valem.length} poses limpas${disp.length ? ` · dispensada(s): ${disp.join(', ')}` : ''}` };
      } else st.poses = { ok: null, txt: 'rode os testes' };
      const pendente = Object.values(st).some((x) => x.ok === false) || !resultados;
      st.aprovacao = r?.rig?.aprovado ? { ok: true, txt: `aprovado na v${r.rig.aprovado.versao}` } : { ok: pendente ? false : null, txt: pendente ? 'falta passar nas etapas' : 'pronto para aprovar' };
      return { st, pendente };
    }

    const icone = (ok) => h('span', { style: { width: '18px', height: '18px', borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', fontSize: '11px', background: ok === true ? '#1d3324' : ok === false ? '#3a1f1f' : '#26282c', color: ok === true ? 'var(--ok)' : ok === false ? 'var(--ruim)' : 'var(--fraco)' } }, ok === true ? '✓' : ok === false ? '!' : '·');

    function desenhar() {
      const { st, pendente } = etapas();
      const r = receita();
      limpar(esq,
        h('section.sec', h('label.lbl', { for: 'rig-asset' }, 'Personagem'),
          h('select.campo#rig-asset', { onchange: (e) => { ref = e.target.value; localStorage.setItem('estudio.rig.ref', ref); resultados = null; previa(); desenhar(); cena.enquadrar(inst?.raiz); } }, personagens().map((p) => h('option', { value: p, selected: p === ref }, `${p} · v${estado.assets[p].versao}`))),
          h('div.linha', h('span.rot', { dica: 'Rígido: cada peça segue um osso (robôs, armaduras). Suave: a malha dobra entre ossos com pesos (borracha, pele, tecido). Cada peça pode trocar na aba Ossos' }, 'Vínculo padrão'),
            h('div.alternador', { role: 'group', 'aria-label': 'Vínculo padrão' },
              h('button', { 'aria-pressed': String((r?.rig?.modo || 'rigido') === 'rigido'), onclick: () => gravarReceita((n) => { n.rig.modo = 'rigido'; }, 'vínculo rígido') }, 'Rígido'),
              h('button', { 'aria-pressed': String(r?.rig?.modo === 'suave'), onclick: () => gravarReceita((n) => { n.rig.modo = 'suave'; }, 'vínculo suave') }, 'Suave')))),
        secao('Pipeline de ossos', null, ETAPAS_RIG.map((e, i) => h('div.cartao', { dica: e.dica },
          h('div.linha', icone(st[e.id]?.ok), h('b', { style: { fontWeight: 500, fontSize: '12.5px' } }, `${i + 1}. ${e.nome}`)),
          h('span.etiqueta', { style: { color: 'var(--texto2)', paddingLeft: '26px' } }, st[e.id]?.txt || '')))),
        secao('Aprovação', null,
          h('button.cta', { disabled: pendente || !!r?.rig?.aprovado, dica: pendente ? 'Rode as poses de teste e resolva as falhas para liberar' : 'Trava o rig nesta versão do personagem', onclick: aprovar }, r?.rig?.aprovado ? `Aprovado (v${r.rig.aprovado.versao})` : 'Aprovar rig'),
          pendente && h('p.lbl', { style: { margin: 0 } }, 'Bloqueado: há etapa sem passar ou os testes não rodaram.'),
          r?.rig?.aprovado && h('button.tb', { dica: 'Reabre o rig para mudanças', onclick: reabrir }, 'Reabrir')));
      limpar(dir,
        h('div.abas', { role: 'tablist', style: { display: 'flex', gap: '4px', padding: '10px 12px 0' } },
          ABAS.map((a) => h('button.tb', { role: 'tab', 'aria-selected': String(aba === a.id), 'aria-pressed': String(aba === a.id), dica: a.dica, style: { flex: 1 }, onclick: () => trocarAba(a.id) }, a.nome))),
        aba === 'poses' ? painelPoses() : aba === 'ossos' ? painelOssos() : painelPesos());
    }

    function trocarAba(id) {
      aba = id; localStorage.setItem('estudio.rig.aba', id);
      cena.editandoOssos = id === 'ossos';
      cena.transform.setMode(id === 'ossos' ? 'translate' : 'rotate'); ctx.atualizarBarra();
      cena.definirModoVisual(id === 'pesos' ? 'pesos' : 'ossos');
      armarPincel(false);
      aplicarPoseAtual();
      const s = estado.selecao; if (s?.tipo === 'osso') cena.selecionar(s);
      desenhar();
    }

    // ---------- Poses ----------
    function painelPoses() {
      const poses = Object.keys(inst?.template?.poses_teste || {});
      const lim = inst?.template?.limites?.perda_volume_max ?? 0.08;
      return h('div',
        secao('Poses de teste', h('button.tb.peq', { dica: 'Roda todas as poses, procura peças que se atravessam e mede perda de volume nas malhas suaves', onclick: rodar }, 'Rodar todas'),
          h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' } },
            poses.map((p) => { const res = resultados?.[p]; return h('button.tb', { 'aria-pressed': String(p === pose), dica: res ? (res.ok ? 'Passou' : [...res.colisoes.map((c) => `${c.a} × ${c.b}`), ...(res.volumes || []).filter((v) => !v.ok).map((v) => `${v.malha} perde ${(v.perda * 100).toFixed(1)}%`)].join(', ')) : 'Aplica a pose no viewport', onclick: () => { pose = p; const r2 = aplicarPoseAtual(); if (resultados) resultados[p] = r2; desenhar(); } },
              p, res && h('span', { style: { marginLeft: '6px', color: res.ok ? 'var(--ok)' : 'var(--ruim)' } }, res.ok ? '✓' : '!')); }))),
        resultados && secao('Resultado', null,
          Object.entries(resultados).flatMap(([p, v]) => [
            ...v.colisoes.map((c) => h('div.etiqueta', { style: { color: 'var(--texto2)' } }, `${p}: ${c.a} × ${c.b}`)),
            ...(v.dispensada ? [h('div.etiqueta', { style: { color: 'var(--texto2)' } }, `${p}: dispensada (${v.dispensada})`)] : []),
            ...(v.dispensada ? [] : v.volumes || []).filter((x) => !x.ok).map((x) => h('div.etiqueta', { style: { color: 'var(--ruim)' } }, `${p}: ${x.malha} perde ${(x.perda * 100).toFixed(1)}% de volume (limite ${lim * 100}%)`)),
          ]).concat(Object.values(resultados).every((v) => v.ok) ? [h('span.etiqueta.ok', 'Todas as poses passaram')] : [])),
        secao('Testar à mão', null, h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, 'Clique numa junta amarela e gire com o gizmo (R). Isso não grava: para mudar o esqueleto use a aba Ossos.')));
    }

    // ---------- Ossos ----------
    function painelOssos() {
      const s = estado.selecao, r = receita();
      const osso = s?.tipo === 'osso' ? s.osso : null;
      const parte = s?.tipo === 'parte' && s.parte ? inst.partes.get(s.parte) : null;
      const extra = osso && (r.rig?.extras || []).some((e) => e.nome === osso);
      const ajustado = osso && r.rig?.posicoes?.[osso];
      const pos = osso && posAsset(osso);
      const nomes = [...(inst?.ossos?.keys() || [])];
      return h('div',
        secao('Editar esqueleto', null,
          h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, 'Clique numa junta e arraste (G) para mudar onde o osso gira. Clique numa peça para trocar o osso dela.'),
          h('label.linha', { dica: 'Ao mover uma junta, as juntas filhas vão junto (ex.: mover o ombro leva cotovelo e mão)' }, h('input', { type: 'checkbox', checked: filhosJuntos, onchange: (e) => { filhosJuntos = e.target.checked; } }), h('span.rot', 'Filhos vão junto'))),
        osso && secao(`Osso ${osso}`, h('span.etiqueta', extra ? 'extra' : ajustado ? 'ajustado' : 'template'),
          h('div.linha', h('span.rot', 'Posição'), h('span.etiqueta.mono', pos.map((v) => v.toFixed(3)).join('  '))),
          h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' } },
            /_(esq|dir)$/.test(osso) && h('button.tb', { dica: 'Copia a posição desta junta (e dos filhos) espelhada para o outro lado', onclick: () => espelhar(osso) }, 'Espelhar lado'),
            h('button.tb', { dica: 'Cria um osso filho desta junta, por exemplo uma antena, cauda ou dedo', onclick: () => novoOsso(osso) }, 'Novo osso filho'),
            ajustado && h('button.tb', { dica: 'Volta esta junta para a posição automática do template', onclick: () => gravarReceita((n) => { delete n.rig.posicoes[osso]; }, `junta ${osso} ao padrão`) }, 'Voltar ao padrão'),
            extra && h('button.tb', { dica: 'Remove este osso extra (e os filhos). Peças ligadas a ele ficam sem osso', onclick: () => removerOsso(osso) }, 'Remover osso')),
          h('div.lbl', { style: { marginTop: '6px' } }, 'Peças ligadas'),
          h('div.etiqueta', { style: { color: 'var(--texto2)', lineHeight: 1.6 } }, [...inst.partes.values()].filter((p) => p.userData.osso === osso).map((p) => p.name).join(', ') || 'nenhuma')),
        parte && secao(`Peça ${parte.name}`, h('span.etiqueta', parte.isSkinnedMesh ? 'suave' : 'rígida'),
          parte.userData.espelhoDe ? h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, `Esta peça é o espelho de ${parte.userData.espelhoDe}. Edite a original: o espelho acompanha.`) : [
            h('div.linha', h('span.rot', { dica: 'Osso que a peça segue' }, 'Osso'),
              h('select.campo', { 'aria-label': 'Osso da peça', onchange: (e) => vincular(parte, { osso: e.target.value || undefined }) },
                h('option', { value: '' }, 'nenhum'), nomes.map((n) => h('option', { value: n, selected: n === parte.userData.osso }, n)))),
            h('div.linha', h('span.rot', { dica: 'Rígida segue um osso só. Suave dobra entre o osso e os vizinhos, com pesos automáticos' }, 'Vínculo'),
              h('div.alternador', { role: 'group', 'aria-label': 'Vínculo da peça' },
                h('button', { 'aria-pressed': String(!parte.isSkinnedMesh), onclick: () => vincular(parte, { vinculo: 'rigido' }) }, 'Rígida'),
                h('button', { 'aria-pressed': String(!!parte.isSkinnedMesh), onclick: () => vincular(parte, { vinculo: 'suave' }) }, 'Suave'))),
          ]),
        secao(`Ossos (${nomes.length})`, null,
          h('div.arvore', { style: { padding: 0 } }, nomes.map((b) => h('button.no' + (osso === b ? '.sel' : ''), { onclick: () => cena.selecionar({ tipo: 'osso', instancia: '__previa', osso: b }) },
            h('span', b), r.rig?.posicoes?.[b] && h('span.tipo', 'ajustado'), (r.rig?.extras || []).some((e) => e.nome === b) && h('span.tipo', 'extra'))))));
    }

    /** Posição da junta no espaço do asset (a prévia fica na origem). */
    function posAsset(nome) {
      inst.raiz.updateMatrixWorld(true);
      return inst.raiz.worldToLocal(inst.ossos.get(nome).getWorldPosition(new THREE.Vector3())).toArray();
    }
    const descendentes = (nome) => { const out = []; inst.ossos.get(nome)?.traverse((b) => { if (b.isBone) out.push(b.name); }); return out; };
    const arred = (v) => v.map((x) => +x.toFixed(4));

    async function juntaMovida(nome) {
      const pos = { [nome]: arred(posAsset(nome)) };
      for (const f of descendentes(nome).slice(1)) pos[f] = arred(filhosJuntos ? posAsset(f) : inst.mundoOssos.get(f).toArray());
      await gravarReceita((n) => {
        n.rig.posicoes ||= {};
        for (const [b, p] of Object.entries(pos)) {
          const ex = (n.rig.extras || []).find((e) => e.nome === b);
          if (ex) ex.pos = p; else if (b === nome || filhosJuntos || n.rig.posicoes[b]) n.rig.posicoes[b] = p;
        }
      }, `mover junta ${nome}`);
      aviso(`Junta ${nome} ajustada. Ctrl+Z desfaz.`, 'ok');
    }

    async function espelhar(nome) {
      const lado = nome.endsWith('_esq') ? ['_esq', '_dir'] : ['_dir', '_esq'];
      const alvos = descendentes(nome).filter((b) => b.endsWith(lado[0]));
      await gravarReceita((n) => {
        n.rig.posicoes ||= {};
        for (const b of alvos) { const p = posAsset(b); n.rig.posicoes[b.replace(lado[0], lado[1])] = arred([-p[0], p[1], p[2]]); }
      }, `espelhar ${nome}`);
      aviso(`Espelhado para ${nome.replace(lado[0], lado[1])}`, 'ok');
    }

    async function novoOsso(pai) {
      const base = pai.replace(/_(esq|dir)$/, '');
      let nome = `${base}_ponta`, k = 2; while (inst.ossos.has(nome)) nome = `${base}_ponta${k++}`;
      const p = posAsset(pai);
      await gravarReceita((n) => { (n.rig.extras ||= []).push({ nome, pai, pos: arred([p[0], p[1] + 0.08, p[2]]) }); }, `novo osso ${nome}`);
      cena.selecionar({ tipo: 'osso', instancia: '__previa', osso: nome });
      aviso(`Osso ${nome} criado. Arraste a junta verde para posicionar.`, 'ok');
    }

    async function removerOsso(nome) {
      const fora = new Set(descendentes(nome));
      await gravarReceita((n) => { n.rig.extras = (n.rig.extras || []).filter((e) => !fora.has(e.nome)); }, `remover osso ${nome}`);
      cena.selecionar(null);
    }

    async function vincular(parte, muda) {
      const nome = parte.userData.passo;
      if (!receita().passos.some((x) => x.nome === nome)) return aviso(`Passo ${nome} não encontrado na receita`, 'erro');
      await gravarReceita((n) => {
        const p = n.passos.find((x) => x.nome === nome);
        Object.assign(p, muda);
        if (muda.vinculo === 'rigido') delete p.vinculo;
        if ('osso' in muda && !muda.osso) delete p.osso;
      }, `vínculo ${nome}`);
      cena.selecionar({ tipo: 'parte', instancia: '__previa', parte: nome });
    }

    // ---------- Pesos ----------
    function painelPesos() {
      const s = estado.selecao;
      const osso = s?.tipo === 'osso' ? s.osso : null;
      const suaves = inst?.suaves || [];
      const n = receita().rig?.pinceladas?.length || 0;
      armarPincel(!!osso && suaves.length > 0);
      return h('div',
        !suaves.length && secao('Sem peças suaves', null, h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, 'Pesos só existem em peças com vínculo suave. Troque o vínculo padrão para Suave, ou uma peça na aba Ossos.')),
        suaves.length > 0 && secao('Pincel de pesos', null,
          h('p.lbl', { style: { margin: 0, lineHeight: 1.5 } }, osso ? ['Pintando o osso ', h('b', osso), '. Arraste sobre a malha. Para girar a vista, arraste fora do modelo.'] : 'Clique numa junta para escolher o osso que vai pintar.'),
          h('div.legenda-pesos', h('span', '0'), h('i'), h('span', '1')),
          h('div.alternador', { role: 'group', 'aria-label': 'Modo do pincel' },
            [['somar', 'Somar', 'O osso passa a puxar mais essa região'], ['tirar', 'Tirar', 'O osso puxa menos; o resto vai para os vizinhos'], ['suavizar', 'Suavizar', 'Mistura com a vizinhança e tira degraus']].map(([id, rot, dica]) =>
              h('button', { 'aria-pressed': String(pincel.modo === id), dica, onclick: () => { pincel.modo = id; desenhar(); } }, rot))),
          campoSlider({ rotulo: 'Raio', unidade: 'm', min: 0.01, max: 0.4, passo: 0.005, valor: pincel.raio, dica: 'Tamanho do pincel', aoMudar: (v) => { pincel.raio = v; } }),
          campoSlider({ rotulo: 'Força', min: 0.05, max: 1, passo: 0.05, valor: pincel.forca, dica: 'Quanto cada passada muda', aoMudar: (v) => { pincel.forca = v; } }),
          h('div.linha', { style: { gap: '6px' } },
            h('span.etiqueta', `${n} pincelada(s)`),
            n > 0 && h('button.tb.peq', { dica: 'Desfaz a última passada', onclick: () => gravarReceita((r) => { r.rig.pinceladas.pop(); }, 'desfazer pincelada') }, 'Voltar uma'),
            n > 0 && h('button.tb.peq', { dica: 'Apaga todas as pinceladas e volta aos pesos automáticos', onclick: () => gravarReceita((r) => { r.rig.pinceladas = []; }, 'limpar pesos') }, 'Limpar'))),
        secao('Ossos', null, h('div.arvore', { style: { padding: 0 } }, [...(inst?.ossos?.keys() || [])].map((b) => h('button.no' + (osso === b ? '.sel' : ''), { onclick: () => cena.selecionar({ tipo: 'osso', instancia: '__previa', osso: b }) }, h('span', b))))));
    }

    let pintando = null, pincelArmado = false;
    function armarPincel(on) {
      pincelArmado = on;
      vp.classList.toggle('mira', on);
      if (!on) cursor.style.display = 'none';
    }
    // clique sobre a malha suave com o pincel armado não seleciona nada
    cena.aoClicarPincel = (r) => pincelArmado && aba === 'pesos' && r.intersectObjects(inst?.suaves || [], false).length > 0;
    const raio = new THREE.Raycaster();
    function acertar(e) {
      const r = cena.canvas.getBoundingClientRect();
      raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cena.cameraAtiva);
      return raio.intersectObjects(inst?.suaves || [], false)[0];
    }
    function moverCursor(e, hit) {
      if (!hit) { cursor.style.display = 'none'; return; }
      const r = cena.canvas.getBoundingClientRect();
      const p2 = hit.point.clone().add(new THREE.Vector3(pincel.raio, 0, 0).applyQuaternion(cena.cameraAtiva.quaternion));
      const a = hit.point.clone().project(cena.cameraAtiva), b = p2.project(cena.cameraAtiva);
      const px = Math.hypot((b.x - a.x) * r.width / 2, (b.y - a.y) * r.height / 2);
      Object.assign(cursor.style, { display: 'block', left: e.clientX - r.left + 'px', top: e.clientY - r.top + 'px', width: px * 2 + 'px', height: px * 2 + 'px' });
    }
    const aoBaixar = (e) => {
      if (!pincelArmado || aba !== 'pesos' || e.button !== 0) return;
      const hit = acertar(e); if (!hit) return;
      e.preventDefault(); e.stopImmediatePropagation();
      cena.controles.enabled = false;
      pintando = [];
      adicionar(hit);
    };
    function adicionar(hit) {
      const c = inst.raiz.worldToLocal(hit.point.clone()).toArray().map((v) => +v.toFixed(4));
      const ult = pintando[pintando.length - 1];
      if (ult && Math.hypot(c[0] - ult.centro[0], c[1] - ult.centro[1], c[2] - ult.centro[2]) < pincel.raio / 3) return;
      pintando.push({ osso: estado.selecao.osso, modo: pincel.modo, raio: +pincel.raio.toFixed(3), forca: +pincel.forca.toFixed(2), centro: c });
    }
    const aoMover = (e) => {
      if (!pincelArmado || aba !== 'pesos' || e.target !== cena.canvas) { if (!pintando) cursor.style.display = 'none'; return; }
      const hit = acertar(e); moverCursor(e, hit);
      if (pintando && hit) adicionar(hit);
    };
    const aoSoltar = async () => {
      if (!pintando) return;
      const novas = pintando; pintando = null; cena.controles.enabled = true;
      if (novas.length) await gravarReceita((n) => { (n.rig.pinceladas ||= []).push(...novas); }, `pintar pesos ${novas[0].osso}`);
    };
    cena.canvas.addEventListener('pointerdown', aoBaixar, true);
    addEventListener('pointermove', aoMover);
    addEventListener('pointerup', aoSoltar);

    function rodar() {
      if (aba !== 'poses') trocarAba('poses');
      resultados = testarTodas(inst.raiz, inst.ossos, inst.template, inst.suaves);
      aplicarPoseAtual(); desenhar();
      const f = Object.values(resultados).filter((v) => !v.ok).length;
      aviso(f ? `${f} pose(s) com problema` : 'Todas as poses passaram', f ? 'erro' : 'ok');
      return resultados;
    }
    async function aprovar() {
      const n = clonar(receita()); n.rig = { ...n.rig, aprovado: { versao: n.versao, em: new Date().toISOString().slice(0, 10), poses: Object.keys(resultados) } };
      estado.assets[ref] = n; await ctx.salvar(`biblioteca/${ref}.json`, n, `aprovar rig ${ref}`); desenhar(); aviso('Rig aprovado e travado', 'ok');
    }
    async function reabrir() { const n = clonar(receita()); delete n.rig.aprovado; estado.assets[ref] = n; await ctx.salvar(`biblioteca/${ref}.json`, n, `reabrir rig ${ref}`); desenhar(); }

    const offs = [
      ctx.ouvir('selecao', () => { if (aba === 'pesos') cena.aplicarVisual(); desenhar(); }),
      ctx.ouvir('cena', () => { previa(); desenhar(); }),
      ctx.ouvir('arquivo', (c) => { if (c === `biblioteca/${ref}.json`) { previa(); desenhar(); } }),
      ctx.ouvir('transformou', ({ obj }) => { if (obj?.isBone && aba === 'ossos') juntaMovida(obj.name); }),
    ];
    ctx.rig = { rodar, selecionarPersonagem: (r) => { ref = r; previa(); desenhar(); }, trocarAba, get inst() { return inst; } };
    previa(); desenhar(); cena.enquadrar(inst?.raiz);
    if (aba === 'ossos') { cena.transform.setMode('translate'); ctx.atualizarBarra(); }
    return {
      desmontar() {
        offs.forEach((f) => f()); cena.ajudantes.remove(marcas); cursor.remove(); armarPincel(false); cena.aoClicarPincel = null;
        cena.canvas.removeEventListener('pointerdown', aoBaixar, true); removeEventListener('pointermove', aoMover); removeEventListener('pointerup', aoSoltar);
        cena.editandoOssos = false; ctx.rig = null;
        cena.definirModoVisual(modoAntes); cena.fimPrevia(); ctx.motor.mudou({ cena: true });
      },
    };
  },
};
