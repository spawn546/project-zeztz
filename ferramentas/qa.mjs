// QA visual do Estúdio: abre o app num Chromium com WebGPU, passa por todas as áreas, tira prints
// e junta erros do console. Uso: node ferramentas/qa.mjs [pasta-saida] [--path]
import { chromium } from 'playwright';
import fs from 'node:fs';

const saida = process.argv[2] || 'qa';
const usarPath = process.argv.includes('--path');
fs.mkdirSync(saida, { recursive: true });
const navegador = await chromium.launch({
  headless: true,
  channel: process.env.QA_CANAL || 'chrome',
  args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-features=Vulkan'],
});
const pagina = await navegador.newPage({ viewport: { width: 1600, height: 900 } });
const erros = [];
pagina.on('console', (m) => { if (['error', 'warning'].includes(m.type())) erros.push(`[${m.type()}] ${m.text()}`); });
pagina.on('pageerror', (e) => erros.push(`[pageerror] ${e.message}`));
await pagina.addInitScript(() => localStorage.setItem('estudio.tour', '1'));
await pagina.goto('http://127.0.0.1:7878/?area=animacao', { waitUntil: 'networkidle' });
await pagina.waitForTimeout(2500);
const info = await pagina.evaluate(() => ({ webgpu: window.__estudio?.cena?.webgpu, gpu: !!navigator.gpu, inst: [...(window.__estudio?.cena?.instancias?.keys() || [])] }));
console.log('info', JSON.stringify(info));
for (const area of ['animacao', 'modelagem', 'rig', 'luz', 'biblioteca', 'revisao', 'render']) {
  await pagina.evaluate((a) => window.__estudio.ctx.trocarArea(a), area);
  await pagina.waitForTimeout(1200);
  await pagina.screenshot({ path: `${saida}/${area}.png` });
}
await pagina.evaluate(() => window.__estudio.ctx.trocarArea('animacao'));
await pagina.evaluate(() => window.__estudio.ctx.irQuadro(100));
await pagina.waitForTimeout(500);
await pagina.screenshot({ path: `${saida}/animacao-q100.png` });
await pagina.evaluate(() => { window.__estudio.ctx.alternarCameraShot(true); });
await pagina.waitForTimeout(500);
await pagina.screenshot({ path: `${saida}/camera-shot.png` });
await pagina.click('#btn-ajuda'); await pagina.waitForTimeout(400); await pagina.screenshot({ path: `${saida}/tour-1.png` });
await pagina.keyboard.press('ArrowRight'); await pagina.keyboard.press('ArrowRight'); await pagina.keyboard.press('ArrowRight'); await pagina.waitForTimeout(400); await pagina.screenshot({ path: `${saida}/tour-4.png` });
await pagina.keyboard.press('Escape');
await pagina.hover('#btn-render'); await pagina.waitForTimeout(500); await pagina.screenshot({ path: `${saida}/dica.png`, clip: { x: 1100, y: 0, width: 500, height: 160 } });
if (usarPath) {
  await pagina.evaluate(() => window.__estudio.ctx.definirMotor('path'));
  await pagina.waitForTimeout(15000);
  await pagina.screenshot({ path: `${saida}/path.png` });
}
fs.writeFileSync(`${saida}/console.txt`, erros.join('\n'));
console.log(`erros/avisos: ${erros.length}`);
console.log(erros.slice(0, 30).join('\n'));
await navegador.close();
