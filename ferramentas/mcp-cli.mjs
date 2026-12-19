// Abre o estúdio num Chrome headless, fala com ele pelo MCP (como Claude) e executa uma lista
// de chamadas lidas de um JSON: [{ ferramenta, args, salvar? }]. Uso: node mcp-cli.mjs <chamadas.json> <saida-dir> [shot]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const [arqChamadas, saida = '../saidas/mcp', shot] = process.argv.slice(2);
fs.mkdirSync(saida, { recursive: true });
const nav = await chromium.launch({ headless: true, channel: 'chrome', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 1600, height: 900 } });
const erros = []; pag.on('pageerror', (e) => erros.push(e.message)); pag.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
await pag.addInitScript((s) => { localStorage.setItem('estudio.tour', '1'); if (s) localStorage.setItem('estudio.shot', s); }, shot || null);
await pag.goto('http://127.0.0.1:7878/?area=animacao', { waitUntil: 'networkidle' }); await pag.waitForTimeout(2500);
const mcp = spawn('../target/release/estudio.exe', ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '', id = 0; const pend = new Map();
mcp.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) { const m = JSON.parse(l); pend.get(m.id)?.(m); } } });
const rpc = (method, params) => new Promise((ok) => { const n = ++id; pend.set(n, ok); mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
const ini = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'cli', version: '1' } });
fs.writeFileSync(`${saida}/instrucoes.txt`, ini.result.instructions || '');
for (const [k, c] of JSON.parse(fs.readFileSync(arqChamadas, 'utf8')).entries()) {
  const r = await rpc('tools/call', { name: c.ferramenta, arguments: c.args || {} });
  const txt = r.error ? JSON.stringify(r.error) : (r.result.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('\n');
  const img = (r.result?.content || []).find((x) => x.type === 'image');
  if (img) fs.writeFileSync(`${saida}/${c.salvar || 'img' + k}.png`, Buffer.from(img.data, 'base64'));
  fs.writeFileSync(`${saida}/${c.salvar || 'r' + k}.json`, txt);
  console.log(`#${k} ${c.ferramenta} ${c.args?.nome || ''} ${r.result?.isError ? 'ERRO ' : ''}${txt.length}b ${txt.slice(0, 160).replace(/\s+/g, ' ')}`);
}
mcp.kill(); console.log('erros da página:', erros.length, erros.slice(0, 5).join(' | '));
await nav.close();
