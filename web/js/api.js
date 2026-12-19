// Conversa com o servidor local (Rust): arquivos do projeto, tickets, render e a ponte de comandos.

async function resp(r) {
  const t = await r.text();
  let v; try { v = t ? JSON.parse(t) : {}; } catch { v = t; }
  if (!r.ok) throw new Error((v && v.erro) || `HTTP ${r.status}`);
  return v;
}

export const api = {
  saude: () => fetch('/api/saude').then(resp),
  projeto: () => fetch('/api/projeto').then(resp),
  ler: (caminho) => fetch('/api/arquivo?caminho=' + encodeURIComponent(caminho), { cache: 'no-store' }).then(resp),
  escrever: (caminho, valor) => fetch('/api/arquivo?caminho=' + encodeURIComponent(caminho), {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: typeof valor === 'string' ? valor : JSON.stringify(valor, null, 2),
  }).then(resp),
  historico: (caminho) => fetch('/api/historico?caminho=' + encodeURIComponent(caminho)).then(resp),
  tickets: () => fetch('/api/tickets').then(resp),
  criarTicket: (t) => fetch('/api/tickets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(t) }).then(resp),
  atualizarTicket: (id, m) => fetch(`/api/tickets/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) }).then(resp),
  salvarBinario: (caminho, blob, pasta) => fetch('/api/binario?caminho=' + encodeURIComponent(caminho) + (pasta ? '&pasta=' + encodeURIComponent(pasta) : ''), { method: 'POST', body: blob }).then(resp),
  enviarQuadro: (job, n, blob) => fetch(`/api/render/${job}/quadro/${n}`, { method: 'POST', body: blob }).then(resp),
  finalizarRender: (job, opcoes) => fetch(`/api/render/${job}/finalizar`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(opcoes) }).then(resp),
  responderComando: (id, v) => fetch(`/api/comando/${id}/resposta`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) }).then(resp),
};

/** WebSocket com reconexão: avisa mudanças de arquivo, tickets e comandos do MCP. */
export function conectar(aoMensagem, aoEstado) {
  let ws;
  const abrir = () => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => aoEstado(true);
    ws.onclose = () => { aoEstado(false); setTimeout(abrir, 1500); };
    ws.onmessage = (e) => { try { aoMensagem(JSON.parse(e.data)); } catch (x) { console.error(x); } };
  };
  abrir();
}
