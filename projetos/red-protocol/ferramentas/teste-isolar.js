// Teste do isolamento por seleção múltipla: seleciona operator, soma rifle (como Ctrl+clique), isola e conta o que ficou visível.
export async function gerar({ estudio, log }) {
  const c = estudio.cena;
  c.selecionar({ tipo: 'parte', instancia: 'operator' });
  c.selecionar({ tipo: 'parte', instancia: 'rifle' }, {}, true);
  const on = c.alternarIsolado();
  const vis = [...c.instancias.values()].filter((i) => i.raiz.visible).map((i) => i.nome);
  log(JSON.stringify({ isolou: on, selecionados: [...c.selecionados()], visiveis: vis }));
  return { on, vis };
}
