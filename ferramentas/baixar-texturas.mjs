// Baixa materiais PBR CC0 do ambientCG (https://ambientcg.com) para texturas/ambientcg/<id>/
// e gera texturas/catalogo.json + texturas/LICENCAS.md. Idempotente: pula o que já existe.
// Uso: node baixar-texturas.mjs [resolucao=2K] [ids extras...]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..', 'texturas');
const RES = process.argv[2] || '2K';
const UA = { 'User-Agent': 'Mozilla/5.0 (Estudio3D texturas)' };
// id → [categoria, descrição de uso]
const MATERIAIS = {
  Grass001: ['chao', 'grama escura e densa (campo)'],
  Ground037: ['chao', 'terra úmida (trilha, lama)'],
  Snow015: ['chao', 'neve suja derretendo sobre grama'],
  Rock030: ['pedra', 'rocha cinza de penhasco'],
  Concrete048: ['construcao', 'piso de concreto (arena)'],
  Concrete034: ['construcao', 'concreto claro liso'],
  PaintedMetal017: ['metal', 'metal pintado com faixa de perigo e ferrugem'],
  PaintedMetal009: ['metal', 'metal pintado amarelo gasto'],
  MetalPlates006: ['metal', 'placas metálicas rebitadas'],
  DiamondPlate008A: ['metal', 'chapa xadrez antiderrapante'],
  CorrugatedSteel005: ['metal', 'aço corrugado (contêiner, galpão)'],
  Rust004: ['metal', 'ferrugem'],
  Metal032: ['metal', 'metal cinza liso'],
  Metal016: ['metal', 'aço branco arranhado (blindagem)'],
  Plastic010: ['sintetico', 'plástico branco liso'],
  Fabric048: ['tecido', 'tecido técnico de colete'],
  Rubber004: ['sintetico', 'borracha preta'],
  Bark014: ['natureza', 'casca de abeto'],
  Snow010A: ['chao', 'neve limpa'],
  Fence007A: ['metal', 'grade metálica vazada (passarela)'],
  Gravel041: ['chao', 'cascalho e pedrinhas'],
  Ground110: ['chao', 'terra seca com cascalho'],
  PaintedMetal012: ['metal', 'tinta branca lascada com ferrugem'],
  PaintedMetal010: ['metal', 'tinta branca gasta'],
  Leather037: ['sintetico', 'couro escuro'],
  Leather026: ['sintetico', 'couro escuro liso'],
  Plastic004: ['sintetico', 'plástico fosco claro'],
  Fabric004: ['tecido', 'fibra técnica escura'],
};
for (const id of process.argv.slice(3)) MATERIAIS[id] ||= ['extra', id];

const MAPAS = { Color: 'cor', NormalGL: 'normal', Roughness: 'rugosidade', AmbientOcclusion: 'ao', Metalness: 'metalico', Displacement: 'altura', Opacity: 'opacidade' };

async function info(id) {
  const r = await fetch(`https://ambientcg.com/api/v2/full_json?id=${id}&include=downloadData,tagData`, { headers: UA });
  const j = await r.json();
  return j.foundAssets?.[0];
}

fs.mkdirSync(RAIZ, { recursive: true });
const tmp = path.join(RAIZ, '_zip'); fs.mkdirSync(tmp, { recursive: true });
const catalogo = fs.existsSync(path.join(RAIZ, 'catalogo.json')) ? JSON.parse(fs.readFileSync(path.join(RAIZ, 'catalogo.json'), 'utf8')) : {};

for (const [id, [categoria, uso]] of Object.entries(MATERIAIS)) {
  const dest = path.join(RAIZ, 'ambientcg', id);
  if (catalogo[id] && fs.existsSync(dest)) { console.log('ok (já existe)', id); continue; }
  try {
    const a = await info(id);
    if (!a) { console.log('não encontrado', id); continue; }
    const dl = a.downloadFolders?.default?.downloadFiletypeCategories?.zip?.downloads?.find((d) => d.attribute === `${RES}-JPG`);
    if (!dl) { console.log('sem', RES, id); continue; }
    const zip = path.join(tmp, `${id}.zip`);
    if (!fs.existsSync(zip)) {
      const r = await fetch(dl.downloadLink, { headers: UA });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
    }
    const ex = path.join(tmp, id); fs.rmSync(ex, { recursive: true, force: true }); fs.mkdirSync(ex);
    execFileSync(process.platform === 'win32' ? 'C:\\Windows\\System32\\tar.exe' : 'tar', ['-xf', zip, '-C', ex]);
    fs.mkdirSync(dest, { recursive: true });
    const mapas = {};
    for (const f of fs.readdirSync(ex)) {
      const m = f.match(/_(Color|NormalGL|Roughness|AmbientOcclusion|Metalness|Displacement|Opacity)\.jpg$/i);
      if (!m) continue;
      const nome = MAPAS[m[1]];
      fs.copyFileSync(path.join(ex, f), path.join(dest, `${nome}.jpg`));
      mapas[nome] = `ambientcg/${id}/${nome}.jpg`;
    }
    fs.rmSync(ex, { recursive: true, force: true }); fs.rmSync(zip, { force: true });
    catalogo[id] = {
      id, categoria, uso, resolucao: RES, mapas,
      tamanho_m: a.dimensionX ? [a.dimensionX / 100, a.dimensionY / 100] : null,
      tags: (a.tags || []).filter((t) => !/^\d+$/.test(t)).slice(0, 10),
      origem: `ambientCG ${id}`, licenca: 'CC0 1.0', url: `https://ambientcg.com/view?id=${id}`,
    };
    fs.writeFileSync(path.join(RAIZ, 'catalogo.json'), JSON.stringify(catalogo, null, 2));
    console.log('baixado', id, Object.keys(mapas).join(','));
  } catch (e) { console.log('erro', id, e.message); }
}
try { fs.rmdirSync(tmp); } catch {} // só remove se vazio (zips com falha ficam para nova tentativa)
const lic = ['# Licenças das texturas', '', 'Todas CC0 1.0 (domínio público), de ambientCG.com. Crédito não obrigatório, mas registrado.', '',
  '| id | uso | link |', '|---|---|---|', ...Object.values(catalogo).map((c) => `| ${c.id} | ${c.uso} | ${c.url} |`)].join('\n');
fs.writeFileSync(path.join(RAIZ, 'LICENCAS.md'), lic + '\n');
console.log('total', Object.keys(catalogo).length);
