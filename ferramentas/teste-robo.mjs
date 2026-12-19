// Teste do pipeline de ossos com o robô Kovo (SH020): animação quadro a quadro pela câmera do
// shot, área Rig (poses, ossos, pesos), luzes, câmera com profundidade de campo, popups de
// pedido e divisores. Uso: node ferramentas/teste-robo.mjs [pasta-saida]
import { chromium } from 'playwright';
import fs from 'node:fs';

const saida = process.argv[2] || 'qa-robo';
fs.mkdirSync(saida, { recursive: true });
const navegador = await chromium.launch({ headless: true, channel: process.env.QA_CANAL || 'chrome', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const pagina = await navegador.newPage({ viewport: { width: 1600, height: 900 } });
const erros = [];
pagina.on('console', (m) => { if (['error', 'warning'].includes(m.type())) erros.push(`[${m.type()}] ${m.text()}`); });
pagina.on('response', (x) => { if (x.status() === 404) erros.push('[404] ' + x.url()); });
pagina.on('pageerror', (e) => erros.push(`[pageerror] ${e.message}\n${e.stack}`));
await pagina.addInitScript(() => { localStorage.setItem('estudio.tour', '1'); localStorage.setItem('estudio.shot', 'episodios/EP01/SH020.json'); localStorage.removeItem('estudio.layout'); });
await pagina.goto('http://127.0.0.1:7878/?area=animacao', { waitUntil: 'networkidle' });
await pagina.waitForTimeout(3000);
const E = (fn, arg) => pagina.evaluate(fn, arg);
const foto = async (nome, ms = 500) => { await pagina.waitForTimeout(ms); await pagina.screenshot({ path: `${saida}/${nome}.png` }); };
const r = {};

r.cena = await E(() => { const { cena } = window.__estudio; const k = cena.instancias.get('kovo'); return { inst: [...cena.instancias.keys()], ossos: k?.ossos?.size, suaves: k?.suaves?.map((s) => s.name), luzes: [...cena.luzes.keys()], nevoa: !!cena.cena.fog }; });

// animação pela câmera do shot, com profundidade de campo
await E(() => window.__estudio.ctx.alternarCameraShot(true));
for (const q of [0, 70, 150, 200, 214, 240, 290]) {
  await E((q) => window.__estudio.ctx.irQuadro(q), q);
  await foto(`anim-q${q}`, 400);
}
// medidas: pés no chão durante o agachamento (IK)
r.ik = await E(() => {
  const { cena, ctx, THREE } = window.__estudio; const out = {};
  for (const q of [170, 200, 214]) {
    ctx.irQuadro(q); const k = cena.instancias.get('kovo'); k.raiz.updateMatrixWorld(true);
    const pe = k.ossos.get('pe_esq').getWorldPosition(new THREE.Vector3()); const qd = k.ossos.get('quadril').getWorldPosition(new THREE.Vector3());
    out[q] = { pe_y: +pe.y.toFixed(3), quadril_y: +qd.y.toFixed(3), joelho: +THREE.MathUtils.radToDeg(k.ossos.get('canela_esq').rotation.x).toFixed(1) };
  }
  ctx.irQuadro(240); const k = cena.instancias.get('kovo'); k.raiz.updateMatrixWorld(true);
  out.pulo_240 = +k.ossos.get('pe_esq').getWorldPosition(new THREE.Vector3()).y.toFixed(3);
  return out;
});
// painel de câmera: pilotar
await E(() => { const c = window.__estudio.cena; c.pilotar(true); window.__estudio.ctx.atualizarBarra(); });
await E(() => import('/js/ui/camera.js').then((m) => m.montarPainelCamera(window.__estudio.ctx)));
await foto('camera-pilotar');
r.camera = await E(() => { const c = window.__estudio.cena; return { pilotando: c.pilotando, dof: c.dofLigado, param: c.parametrosDof(), painel: !!document.getElementById('painel-camera'), moldura: !!document.getElementById('moldura-camera') }; });
await E(() => window.__estudio.ctx.alternarCameraShot(false));

// luzes: adicionar spot, girar gizmo para apontar
await E(() => import('/js/ui/cena-edicao.js').then((m) => m.adicionarLuz(window.__estudio.ctx, 'spot')));
await pagina.waitForTimeout(600);
r.luz = await E(() => { const { cena, estado } = window.__estudio; const nomes = [...cena.luzes.keys()]; const extra = estado.shot.luzes_extras; return { nomes, extras: extra?.map((l) => l.nome) }; });
await E(() => window.__estudio.ctx.trocarArea('luz'));
await foto('luz-com-extra', 900);
// menu adicionar
await pagina.click('#btn-adicionar'); await foto('menu-adicionar', 300); await pagina.keyboard.press('Escape'); await pagina.mouse.click(800, 450);

// popups de pedido
await E(async () => {
  const { ctx } = window.__estudio;
  const t = await ctx.api.criarTicket({ titulo: 'Teste do popup: deixar o visor mais azul', texto: 'teste automático', tipo: 'textura', shot: 'episodios/EP01/SH020.json', quadro: 0 });
  window.__ticketTeste = t.id;
});
await pagina.waitForTimeout(800); await foto('popup-fila', 100);
await E(() => window.__estudio.ctx.api.atualizarTicket(window.__ticketTeste, { status: 'aplicando', por: 'claude' }));
await pagina.waitForTimeout(800); await foto('popup-aplicando', 100);
await E(() => window.__estudio.ctx.api.atualizarTicket(window.__ticketTeste, { status: 'aguardando', resposta: 'Teste: nada mudou' }));
await pagina.waitForTimeout(800); await foto('popup-aguardando', 100);
await E(() => window.__estudio.ctx.api.atualizarTicket(window.__ticketTeste, { status: 'fechado', resposta: 'teste encerrado' }));

// área Rig com o Kovo
await E(() => { localStorage.setItem('estudio.rig.ref', 'personagens/kovo'); localStorage.setItem('estudio.rig.aba', 'poses'); window.__estudio.ctx.trocarArea('rig'); });
await pagina.waitForTimeout(1500);
r.poses = await E(() => { const res = window.__estudio.ctx.rig.rodar(); return Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { ok: v.ok, colisoes: v.colisoes.map((c) => `${c.a}×${c.b}`), volumes: v.volumes }])); });
await foto('rig-poses', 600);
for (const p of ['Agachar', 'Cotovelo 130°']) {
  await pagina.getByRole('button', { name: p }).first().click(); await foto(`rig-pose-${p.replace(/\W+/g, '')}`, 500);
}
await E(() => window.__estudio.ctx.rig.trocarAba('ossos'));
await E(() => window.__estudio.cena.selecionar({ tipo: 'osso', instancia: '__previa', osso: 'antebraco_esq' }));
await foto('rig-ossos', 600);
// mover a junta do cotovelo 3 cm para baixo, como o gizmo faria, e conferir que gravou
r.editarOsso = await E(async () => {
  const { cena, estado, ctx } = window.__estudio;
  const b = cena.instancias.get('__previa').ossos.get('antebraco_esq');
  b.position.y -= 0.03; cena.aoTransformar(b, 'translate');
  await new Promise((ok) => setTimeout(ok, 800));
  return { posicoes: estado.assets['personagens/kovo'].rig.posicoes };
});
await E(() => window.__estudio.ctx.desfazer()); await pagina.waitForTimeout(600);
r.depoisDesfazer = await E(() => window.__estudio.estado.assets['personagens/kovo'].rig.posicoes || null);
await E(() => window.__estudio.ctx.rig.trocarAba('pesos'));
await E(() => window.__estudio.cena.selecionar({ tipo: 'osso', instancia: '__previa', osso: 'antebraco_esq' }));
await E(() => { const c = window.__estudio.cena; c.camera.position.set(0.9, 1.2, 0.9); c.controles.target.set(0.36, 1.13, 0); c.controles.update(); c.sujo = true; });
await foto('rig-pesos', 700);

// divisores: aumenta o painel direito
const div = await pagina.$('.divisor.vertical:nth-of-type(2)');
const dvs = await pagina.$$('.divisor.vertical');
r.divisores = dvs.length;
const bx = await dvs[1].boundingBox();
await pagina.mouse.move(bx.x + 2, bx.y + 200); await pagina.mouse.down(); await pagina.mouse.move(bx.x - 120, bx.y + 200, { steps: 6 }); await pagina.mouse.up();
r.layout = await E(() => localStorage.getItem('estudio.layout'));
await pagina.click('#tam-fonte button[data-fonte="15"]');
await foto('layout-largo', 500);
await E(() => localStorage.removeItem('estudio.layout'));
void div;

// limpa o que o teste criou no shot
await E(async () => { const { estado, ctx } = window.__estudio; const n = JSON.parse(JSON.stringify(estado.shot)); delete n.luzes_extras; estado.shot = n; await ctx.salvar(estado.shotCaminho, n, 'limpar teste'); });
fs.writeFileSync(`${saida}/resultado.json`, JSON.stringify(r, null, 2));
fs.writeFileSync(`${saida}/console.txt`, erros.join('\n'));
console.log(JSON.stringify(r, null, 1).slice(0, 6000));
console.log('erros:', erros.length); erros.slice(0, 15).forEach((e) => console.log(e.slice(0, 400)));
await navegador.close();
