// Validador de assets: roda antes de um asset entrar num shot e quando Claude pede (MCP).
import { construir } from './receitas.js';

const ORC_PADRAO = { personagem: { triangulos: 20000 }, cenario: { triangulos: 150000 }, prop: { triangulos: 8000 } };

export function validarAsset(receita, manifesto = {}, rigs = {}) {
  const itens = [];
  const add = (ok, regra, detalhe, nivel = ok ? 'ok' : 'falha') => itens.push({ regra, ok, nivel, detalhe });
  const { stats, erros, grupo } = construir(receita);
  const orc = (manifesto.orcamentos || ORC_PADRAO)[receita.tipo] || {};
  if (orc.triangulos) add(stats.triangulos <= orc.triangulos, 'Orçamento de triângulos', `${stats.triangulos.toLocaleString('pt-BR')} de ${orc.triangulos.toLocaleString('pt-BR')}`);
  add(erros.length === 0, 'Receita executa sem erro', erros.length ? erros.map((e) => `passo ${e.passo + 1} (${e.nome}): ${e.erro}`).join('; ') : `${receita.passos?.length || 0} passos`);
  const usados = new Set(); grupo.traverse((o) => { if (o.isMesh) usados.add(o.userData.material); });
  const definidos = Object.keys(receita.materiais || {});
  const faltando = [...usados].filter((m) => m && !definidos.includes(m));
  add(!faltando.length, 'Materiais definidos', faltando.length ? `faltando: ${faltando.join(', ')}` : `${definidos.length} materiais`);
  const sobrando = definidos.filter((m) => !usados.has(m));
  if (sobrando.length) add(true, 'Materiais sem uso', sobrando.join(', '), 'aviso');
  for (const [n, m] of Object.entries(receita.materiais || {})) {
    const lum = luminancia(m.cor || '#808080');
    if (m.metalico < 0.5 && (lum < 0.02 || lum > 0.9)) add(false, `Albedo de ${n}`, `luminância ${lum.toFixed(2)} fora de 0,02 a 0,9 (PBR)`, 'aviso');
  }
  if (receita.tipo === 'personagem') {
    const tpl = receita.rig?.template;
    add(!!(tpl && rigs[tpl]), 'Template de rig', tpl ? (rigs[tpl] ? tpl : `template ${tpl} não existe`) : 'sem rig');
    const semOsso = []; grupo.traverse((o) => { if (o.isMesh && !o.userData.osso) semOsso.push(o.name); });
    add(!semOsso.length, 'Toda peça tem osso', semOsso.length ? `sem osso: ${semOsso.join(', ')}` : 'todas vinculadas');
    add(!!receita.rig?.aprovado, 'Rig aprovado', receita.rig?.aprovado ? `v${receita.rig.aprovado.versao}` : 'ainda não aprovado na área Rig', receita.rig?.aprovado ? 'ok' : 'aviso');
  }
  const falhas = itens.filter((i) => i.nivel === 'falha').length;
  return { asset: receita.id, versao: receita.versao, ok: falhas === 0, falhas, itens, estatisticas: stats };
}

function luminancia(hex) {
  const c = parseInt(hex.slice(1), 16);
  const l = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * l((c >> 16) & 255) + 0.7152 * l((c >> 8) & 255) + 0.0722 * l(c & 255);
}
