// Área Rig: pipeline de ossos em etapas com checagem automática e aprovação travada.
import * as THREE from 'three';
import { h, limpar, secao, aviso } from './comum.js';
import { ETAPAS_RIG, aplicarPose, poseRepouso, checarPose, testarTodas } from '../motor/rig.js';
import { clonar } from '../estado.js';

export default {
  id: 'rig', nome: 'Rig', dica: 'Pipeline de ossos: template, encaixe, vínculo, poses de teste e aprovação',
  montar(ctx) {
    const { estado, cena } = ctx;
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir');
    const personagens = Object.keys(estado.assets).filter((r) => estado.assets[r].tipo === 'personagem');
    let ref = personagens[0], inst = null, pose = 'Repouso', resultados = null;
    const marcas = new THREE.Group(); cena.ajudantes.add(marcas);
    const modoAntes = cena.modoVisual;

    function previa() {
      const r = estado.assets[ref]; if (!r) return;
      inst = cena.mostrarPrevia(r, { rigs: estado.rigs });
      cena.definirModoVisual('ossos');
      if (inst.ossos) aplicarPoseAtual();
    }

    function aplicarPoseAtual() {
      poseRepouso(inst.ossos); aplicarPose(inst.ossos, inst.template.poses_teste?.[pose] || {});
      const r = checarPose(inst.raiz, inst.ossos, inst.template);
      marcas.clear(); r.colisoes.map((c) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff8f8f, depthTest: false })); m.position.fromArray(c.ponto); m.renderOrder = 10; marcas.add(m); return m; });
      cena.atualizarCaixaSel(); cena.sujo = true; ctx.motor.mudou({ transformacoes: true });
      return r;
    }

    function etapas() {
      const r = estado.assets[ref]; const tpl = estado.rigs[r?.rig?.template];
      const st = {};
      st.template = tpl ? { ok: true, txt: `${tpl.id} v${tpl.versao} · ${tpl.ossos.length} ossos` } : { ok: false, txt: 'sem template' };
      if (inst?.ossos) {
        const contagem = new Map(); for (const p of inst.partes.values()) if (p.userData.osso) contagem.set(p.userData.osso, (contagem.get(p.userData.osso) || 0) + 1);
        const vazios = [...inst.ossos.keys()].filter((b) => !contagem.has(b) && /(mao|pe|cabeca|braco|antebraco|coxa|canela)/.test(b));
        st.encaixe = { ok: !vazios.length, txt: vazios.length ? `membros sem peça: ${vazios.join(', ')}` : `escala ${r.altura || 1} m` };
        inst.raiz.updateMatrixWorld(true);
        const assim = [];
        for (const b of inst.ossos.keys()) if (b.endsWith('_esq')) {
          const o = inst.ossos.get(b.replace('_esq', '_dir')); if (!o) continue;
          const pa = inst.ossos.get(b).getWorldPosition(new THREE.Vector3()), pb = o.getWorldPosition(new THREE.Vector3());
          if (Math.abs(pa.x + pb.x) > 0.01 || Math.abs(pa.y - pb.y) > 0.01) assim.push(b.replace('_esq', ''));
        }
        st.orientacao = { ok: !assim.length, txt: assim.length ? `lados diferentes: ${assim.join(', ')}` : 'esquerda e direita espelhadas' };
        const sem = [...inst.partes.values()].filter((p) => !p.userData.osso).map((p) => p.name);
        st.vinculo = { ok: !sem.length, txt: sem.length ? `sem osso: ${sem.join(', ')}` : `rígido · ${inst.partes.size} peças` };
      }
      if (resultados) {
        const falhas = Object.entries(resultados).filter(([, v]) => !v.ok);
        st.poses = { ok: !falhas.length, txt: falhas.length ? `${falhas.length} pose(s) com colisão` : `${Object.keys(resultados).length} poses limpas` };
      } else st.poses = { ok: null, txt: 'rode os testes' };
      const pendente = Object.values(st).some((x) => x.ok === false) || !resultados;
      st.aprovacao = r?.rig?.aprovado ? { ok: true, txt: `aprovado na v${r.rig.aprovado.versao}` } : { ok: pendente ? false : null, txt: pendente ? 'falta passar nas etapas' : 'pronto para aprovar' };
      return { st, pendente };
    }

    function desenhar() {
      const { st, pendente } = etapas();
      const r = estado.assets[ref];
      const icone = (ok) => h('span', { style: { width: '18px', height: '18px', borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', fontSize: '11px', background: ok === true ? '#1d3324' : ok === false ? '#3a1f1f' : '#26282c', color: ok === true ? 'var(--ok)' : ok === false ? 'var(--ruim)' : 'var(--fraco)' } }, ok === true ? '✓' : ok === false ? '!' : '·');
      limpar(esq,
        h('section.sec', h('label.lbl', { for: 'rig-asset' }, 'Personagem'),
          h('select.campo#rig-asset', { onchange: (e) => { ref = e.target.value; resultados = null; previa(); desenhar(); } }, personagens.map((p) => h('option', { value: p, selected: p === ref }, `${p} · v${estado.assets[p].versao}`)))),
        secao('Pipeline de ossos', null, ETAPAS_RIG.map((e, i) => h('div.cartao', { dica: e.dica },
          h('div.linha', icone(st[e.id]?.ok), h('b', { style: { fontWeight: 500, fontSize: '12.5px' } }, `${i + 1}. ${e.nome}`)),
          h('span.etiqueta', { style: { color: 'var(--texto2)', paddingLeft: '26px' } }, st[e.id]?.txt || '')))),
        secao('Aprovação', null,
          h('button.cta', { disabled: pendente || !!r?.rig?.aprovado, dica: pendente ? 'Rode as poses de teste e resolva as falhas para liberar' : 'Trava o rig nesta versão do personagem', onclick: aprovar }, r?.rig?.aprovado ? `Aprovado (v${r.rig.aprovado.versao})` : 'Aprovar rig'),
          pendente && h('p.lbl', { style: { margin: 0 } }, 'Bloqueado: há etapa sem passar ou os testes não rodaram.'),
          r?.rig?.aprovado && h('button.tb', { dica: 'Reabre o rig para mudanças', onclick: reabrir }, 'Reabrir')));
      const poses = Object.keys(inst?.template?.poses_teste || {});
      limpar(dir,
        secao('Poses de teste', h('button.tb.peq', { dica: 'Roda todas as poses e procura peças que se atravessam', onclick: rodar }, 'Rodar todas'),
          h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' } },
            poses.map((p) => { const res = resultados?.[p]; return h('button.tb', { 'aria-pressed': String(p === pose), dica: res ? (res.ok ? 'Sem colisões' : res.colisoes.map((c) => `${c.a} × ${c.b}`).join(', ')) : 'Aplica a pose no viewport', onclick: () => { pose = p; const r2 = aplicarPoseAtual(); if (resultados) resultados[p] = r2; desenhar(); } },
              p, res && h('span', { style: { marginLeft: '6px', color: res.ok ? 'var(--ok)' : 'var(--ruim)' } }, res.ok ? '✓' : res.colisoes.length)); }))),
        resultados && secao('Colisões', null, Object.entries(resultados).flatMap(([p, v]) => v.colisoes.map((c) => h('div.etiqueta', { style: { color: 'var(--texto2)' } }, `${p}: ${c.a} × ${c.b}`))).concat(Object.values(resultados).every((v) => v.ok) ? [h('span.etiqueta.ok', 'Nenhuma colisão nas poses')] : [])),
        secao('Ossos', null, h('p.lbl', { style: { margin: 0 } }, 'Clique num osso e gire com o gizmo para testar à mão. Não grava.'),
          h('div.arvore', { style: { padding: 0 } }, [...(inst?.ossos?.keys() || [])].map((b) => h('button.no' + (estado.selecao?.osso === b ? '.sel' : ''), { onclick: () => cena.selecionar({ tipo: 'osso', instancia: '__previa', osso: b }) }, h('span', b))))));
    }

    function rodar() {
      resultados = testarTodas(inst.raiz, inst.ossos, inst.template);
      aplicarPoseAtual(); desenhar();
      const f = Object.values(resultados).filter((v) => !v.ok).length;
      aviso(f ? `${f} pose(s) com colisão` : 'Todas as poses passaram');
    }
    async function aprovar() {
      const n = clonar(estado.assets[ref]); n.rig = { ...n.rig, aprovado: { versao: n.versao, em: new Date().toISOString().slice(0, 10), poses: Object.keys(resultados) } };
      estado.assets[ref] = n; await ctx.salvar(`biblioteca/${ref}.json`, n, `aprovar rig ${ref}`); desenhar(); aviso('Rig aprovado e travado');
    }
    async function reabrir() { const n = clonar(estado.assets[ref]); delete n.rig.aprovado; estado.assets[ref] = n; await ctx.salvar(`biblioteca/${ref}.json`, n, `reabrir rig ${ref}`); desenhar(); }

    const offs = [ctx.ouvir('selecao', desenhar), ctx.ouvir('cena', () => { previa(); desenhar(); })];
    previa(); desenhar(); cena.enquadrar(inst?.raiz);
    return { desmontar() { offs.forEach((f) => f()); cena.ajudantes.remove(marcas); cena.definirModoVisual(modoAntes); cena.fimPrevia(); ctx.motor.mudou({ cena: true }); } };
  },
};
