// Teste ponta a ponta: abre o estúdio, fala com ele pelo MCP (estudio.exe mcp, stdio) como o Claude
// faria, captura um quadro, cria e lê ticket, renderiza um trecho em MP4 e exporta GLB.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const saida = process.argv[2] || 'qa-e2e';
fs.mkdirSync(saida, { recursive: true });
const nav = await chromium.launch({ headless: true, channel: 'chrome', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 1600, height: 900 } });
const erros = [];
pag.on('pageerror', (e) => erros.push(e.message));
pag.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
await pag.addInitScript((s) => { localStorage.setItem('estudio.tour', '1'); if (s) localStorage.setItem('estudio.shot', s); }, process.env.E2E_SHOT || null);
await pag.goto('http://127.0.0.1:7878/?area=animacao', { waitUntil: 'networkidle' });
await pag.waitForTimeout(2500);

const mcp = spawn('target/release/estudio.exe', ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '', id = 0; const pend = new Map();
mcp.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l); pend.get(m.id)?.(m); } });
const rpc = (method, params) => new Promise((ok) => { const n = ++id; pend.set(n, ok); mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
const tool = async (name, args) => { const r = await rpc('tools/call', { name, arguments: args }); if (r.error || r.result?.isError) throw new Error(name + ': ' + JSON.stringify(r.error || r.result.content)); return r.result.content; };

await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } });
const lista = await rpc('tools/list', {});
console.log('ferramentas:', lista.result.tools.map((t) => t.name).join(', '));
const est = await tool('estudio_comando', { nome: 'estado_cena' });
const e = JSON.parse(est[0].text);
console.log('estado: shot', e.shot, 'inst', e.instancias.map((i) => i.nome).join(','), 'tris', e.estatisticas.triangulos);
const cap = await tool('estudio_capturar', { quadro: +(process.env.E2E_QUADRO || 120), largura: 960, camera: 'shot' });
const img = cap.find((c) => c.type === 'image');
fs.writeFileSync(`${saida}/mcp-captura-q120.png`, Buffer.from(img.data, 'base64'));
console.log('captura MCP ok', img.data.length, 'b64');
const personagem = process.env.E2E_PERSONAGEM || 'pino';
const val = await tool('estudio_comando', { nome: 'validar', args: { asset: 'personagens/' + personagem } });
console.log('validar:', val[0].text.slice(0, 200));
const rig = await tool('estudio_comando', { nome: 'testar_rig', args: { asset: personagem } });
console.log('testar_rig:', rig[0].text.slice(0, 300));
const t0 = Date.now();
const ren = await tool('estudio_comando', { nome: 'renderizar_shot', args: { passo: +(process.env.E2E_PASSO || 4), resolucao: process.env.E2E_RES || '720p', formatos: ['mp4'] } });
console.log('render:', ren[0].text.slice(0, 400), `${((Date.now() - t0) / 1000).toFixed(1)}s`);
const glb = await tool('estudio_comando', { nome: 'exportar_glb', args: {} });
console.log('glb:', glb[0].text);
await pag.screenshot({ path: `${saida}/render-area.png` });
mcp.kill();
console.log('erros da página:', erros.length, erros.slice(0, 10).join('\n'));
await nav.close();
