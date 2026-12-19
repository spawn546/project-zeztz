// Monta a biblioteca de sons da aplicação (sons/biblioteca) a partir dos pacotes CC0 baixados
// em sons/_baixados e de sons sintetizados aqui mesmo com FFmpeg (servo, ambiente, whoosh).
// Gera sons/catalogo.json (id, arquivo, categoria, tags, duração, origem, licença) e sons/LICENCAS.md.
// Uso (de ferramentas/): node montar-sons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const raiz = path.resolve(import.meta.dirname, '..');
const sons = path.join(raiz, 'sons');
const baixados = path.join(sons, '_baixados');
const bib = path.join(sons, 'biblioteca');
const ffmpeg = path.join(raiz, 'ferramentas/node_modules/ffmpeg-static/ffmpeg.exe');
fs.rmSync(bib, { recursive: true, force: true });

const PACOTES = {
  'impact-sounds': 'Kenney Impact Sounds', 'sci-fi-sounds': 'Kenney Sci-fi Sounds',
  'rpg-audio': 'Kenney RPG Audio', 'interface-sounds': 'Kenney Interface Sounds',
};

// nome do arquivo Kenney (sem número) -> [categoria, nome, tags]
const MAPA = [
  [/^footstep_concrete/, 'passo', 'concreto', ['passo', 'duro', 'concreto', 'piso']],
  [/^footstep_wood/, 'passo', 'madeira', ['passo', 'madeira', 'assoalho']],
  [/^footstep_carpet/, 'passo', 'carpete', ['passo', 'macio', 'carpete', 'interno']],
  [/^footstep_grass/, 'passo', 'grama', ['passo', 'grama', 'externo']],
  [/^footstep_snow/, 'passo', 'neve', ['passo', 'neve', 'externo']],
  [/^footstep\d/, 'passo', 'generico', ['passo', 'generico', 'terra']],
  [/^impactMetal_light/, 'impacto', 'metal_leve', ['impacto', 'metal', 'leve', 'robo']],
  [/^impactMetal_medium/, 'impacto', 'metal_medio', ['impacto', 'metal', 'medio', 'robo']],
  [/^impactMetal_heavy/, 'impacto', 'metal_pesado', ['impacto', 'metal', 'pesado', 'robo', 'aterrissagem']],
  [/^impactPlate_light/, 'impacto', 'placa_leve', ['impacto', 'metal', 'placa', 'leve']],
  [/^impactPlate_medium/, 'impacto', 'placa_media', ['impacto', 'metal', 'placa']],
  [/^impactPlate_heavy/, 'impacto', 'placa_pesada', ['impacto', 'metal', 'placa', 'pesado']],
  [/^impactTin/, 'impacto', 'lata', ['impacto', 'metal', 'lata', 'leve']],
  [/^impactWood_light/, 'impacto', 'madeira_leve', ['impacto', 'madeira', 'leve']],
  [/^impactWood_medium/, 'impacto', 'madeira_media', ['impacto', 'madeira']],
  [/^impactWood_heavy/, 'impacto', 'madeira_pesada', ['impacto', 'madeira', 'pesado']],
  [/^impactPlank/, 'impacto', 'tabua', ['impacto', 'madeira']],
  [/^impactGlass_light/, 'impacto', 'vidro_leve', ['impacto', 'vidro', 'leve']],
  [/^impactGlass_medium/, 'impacto', 'vidro_medio', ['impacto', 'vidro']],
  [/^impactGlass_heavy/, 'impacto', 'vidro_pesado', ['impacto', 'vidro', 'pesado']],
  [/^impactPunch_medium/, 'impacto', 'soco_medio', ['impacto', 'corpo', 'soco']],
  [/^impactPunch_heavy/, 'impacto', 'soco_pesado', ['impacto', 'corpo', 'soco', 'pesado']],
  [/^impactSoft_medium/, 'impacto', 'macio_medio', ['impacto', 'macio', 'tecido', 'queda']],
  [/^impactSoft_heavy/, 'impacto', 'macio_pesado', ['impacto', 'macio', 'queda', 'pesado']],
  [/^impactGeneric_light/, 'impacto', 'generico_leve', ['impacto', 'generico', 'leve']],
  [/^impactBell/, 'impacto', 'sino', ['impacto', 'metal', 'sino', 'ressonante']],
  [/^impactMining/, 'impacto', 'picareta', ['impacto', 'pedra', 'metal']],
  [/^impactMetal\d/, 'impacto', 'metal_seco', ['impacto', 'metal', 'seco']],
  [/^cloth/, 'roupa', 'tecido', ['roupa', 'tecido', 'movimento']],
  [/^doorOpen/, 'objeto', 'porta_abre', ['porta', 'abre']],
  [/^doorClose/, 'objeto', 'porta_fecha', ['porta', 'fecha']],
  [/^creak/, 'objeto', 'rangido', ['rangido', 'madeira']],
  [/^drawKnife|^knifeSlice/, 'objeto', 'lamina', ['lamina', 'metal']],
  [/^metalPot/, 'objeto', 'panela', ['metal', 'cozinha']],
  [/^bookFlip/, 'objeto', 'livro_folhear', ['livro', 'papel']],
  [/^bookPlace/, 'objeto', 'livro_pousar', ['livro', 'pousar']],
  [/^glass/, 'objeto', 'vidro', ['vidro']],
  [/^laserSmall/, 'scifi', 'laser_pequeno', ['laser', 'tiro']],
  [/^laserLarge/, 'scifi', 'laser_grande', ['laser', 'tiro', 'pesado']],
  [/^laserRetro/, 'scifi', 'laser_retro', ['laser', 'retro']],
  [/^forceField/, 'scifi', 'campo_forca', ['energia', 'escudo']],
  [/^computerNoise/, 'scifi', 'computador', ['computador', 'dados', 'robo']],
  [/^glitch/, 'scifi', 'glitch', ['glitch', 'digital', 'robo']],
  [/^thrusterFire/, 'scifi', 'propulsor', ['propulsor', 'jato']],
  [/^spaceEngineSmall/, 'motor', 'nave_pequena', ['motor', 'nave', 'loop']],
  [/^spaceEngineLow/, 'motor', 'nave_grave', ['motor', 'nave', 'grave', 'loop']],
  [/^spaceEngineLarge/, 'motor', 'nave_grande', ['motor', 'nave', 'loop']],
  [/^spaceEngine\d/, 'motor', 'nave', ['motor', 'nave', 'loop']],
  [/^engineCircular/, 'motor', 'circular', ['motor', 'loop']],
  [/^explosionCrunch/, 'explosao', 'seca', ['explosao']],
  [/^lowFrequency_explosion/, 'explosao', 'grave', ['explosao', 'grave']],
  [/^click/, 'interface', 'clique', ['interface', 'clique', 'botao']],
  [/^confirmation/, 'interface', 'confirma', ['interface', 'ok']],
  [/^error/, 'interface', 'erro', ['interface', 'erro']],
  [/^switch/, 'interface', 'interruptor', ['interface', 'interruptor']],
  [/^toggle/, 'interface', 'alterna', ['interface']],
  [/^select/, 'interface', 'seleciona', ['interface']],
  [/^tick/, 'interface', 'tique', ['interface', 'relogio']],
  [/^(maximize|minimize|open|close|back|question|scroll|drop|pluck|scratch|glass)/, null],
];

const catalogo = [];
const duracao = (f) => { try { execFileSync(ffmpeg, ['-hide_banner', '-i', f], { stdio: 'pipe' }); } catch (e) { const m = String(e.stderr).match(/Duration: (\d+):(\d+):([\d.]+)/); return m ? +(m[1] * 3600 + m[2] * 60 + +m[3]).toFixed(3) : 0; } return 0; };
const contagem = {};
function registrar(cat, nome, tags, origem, licenca, origemArq, gerar) {
  const n = String((contagem[cat + nome] = (contagem[cat + nome] || 0) + 1)).padStart(2, '0');
  const rel = `biblioteca/${cat}/${nome}_${n}.ogg`;
  const dest = path.join(sons, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (gerar) gerar(dest); else fs.copyFileSync(origemArq, dest);
  catalogo.push({ id: `${cat}/${nome}_${n}`, arquivo: rel, categoria: cat, grupo: `${cat}/${nome}`, tags, duracao: duracao(dest), origem, licenca });
}

for (const [pasta, origem] of Object.entries(PACOTES)) {
  const dir = path.join(baixados, pasta);
  if (!fs.existsSync(dir)) { console.log('falta pacote', pasta); continue; }
  const todos = []; const andar = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => e.isDirectory() ? andar(path.join(d, e.name)) : e.name.endsWith('.ogg') && todos.push(path.join(d, e.name)));
  andar(dir);
  for (const f of todos.sort()) {
    const base = path.basename(f, '.ogg');
    const m = MAPA.find(([re]) => re.test(base));
    if (!m || !m[1]) continue;
    registrar(m[1], m[2], m[3], origem, 'CC0 1.0', f);
  }
}

// ---------- Freesound (só CC0, escolhidos para o showcase; id e autor ficam no catálogo) ----------
const FREESOUND = {
  536761: ['animal', 'rosnado_grave', ['rosnado', 'fera', 'grave', 'ameaca']], 366672: ['animal', 'rosnado_reverb', ['rosnado', 'fera', 'monstro', 'reverb']],
  263115: ['animal', 'rugido_tigre', ['rugido', 'tigre', 'felino']], 439280: ['animal', 'tigre_bravo', ['rosnado', 'tigre', 'felino', 'longo', 'bufar']],
  410343: ['animal', 'rugido_gutural', ['rugido', 'fera', 'gutural']],
  514224: ['respiracao', 'exausta', ['respiracao', 'cansado', 'humano', 'longo']], 395563: ['respiracao', 'ofegante', ['respiracao', 'ofegante', 'humano']],
  843335: ['respiracao', 'correndo', ['respiracao', 'correndo', 'humano']], 332821: ['corpo', 'batimento', ['coracao', 'tensao', 'loop']],
  619052: ['clima', 'trovao_continuo', ['trovao', 'tempestade', 'longo']], 474604: ['clima', 'trovao_rumor', ['trovao', 'rumor', 'chuva']],
  200272: ['clima', 'chuva_forte', ['chuva', 'forte', 'rural', 'loop']], 553733: ['clima', 'vento_campo', ['vento', 'campo', 'externo', 'loop']],
  877970: ['clima', 'vento_uivo', ['vento', 'uivo', 'frio', 'loop']],
  635052: ['grama', 'corrida_panico', ['grama', 'passos', 'correndo', 'panico']], 400705: ['grama', 'passos_capim', ['grama', 'passos', 'capim']],
  364712: ['grama', 'farfalhar', ['grama', 'farfalhar', 'espreita']], 81793: ['grama', 'vento_capim', ['grama', 'vento', 'loop']],
  651108: ['arma', 'feixe_grande', ['feixe', 'energia', 'disparo', 'carga']], 514082: ['arma', 'carga', ['carga', 'energia', 'arma']],
  881254: ['arma', 'laser_continuo', ['laser', 'feixe', 'continuo']],
  881276: ['faisca', 'eletrica', ['faisca', 'eletrica', 'dano']], 524588: ['faisca', 'fios', ['faisca', 'cabo', 'dano']],
  322021: ['servo', 'motor_real', ['servo', 'motor', 'robo', 'gravado']], 813063: ['servo', 'mecanismo', ['servo', 'mecanismo', 'robo', 'gravado']],
  505670: ['servo', 'mech', ['servo', 'mech', 'robo', 'gravado', 'curto']],
  813054: ['passo', 'robo_pesado', ['passo', 'robo', 'pesado', 'metal']], 815039: ['passo', 'robo_pesado', ['passo', 'robo', 'pesado', 'metal']],
  255111: ['impacto', 'estrondo_cinema', ['impacto', 'estrondo', 'cinema', 'grave']], 879283: ['impacto', 'explosao_distante', ['explosao', 'distante', 'grave']],
};
{
  const dir = path.join(baixados, 'freesound');
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const id = +f.split('_')[0]; const m = FREESOUND[id]; if (!m) continue;
    const autor = f.includes('__') ? f.split('__')[1] : 'freesound';
    registrar(m[0], m[1], m[2], `Freesound #${id} por ${autor}`, 'CC0 1.0', null, (dest) => execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', path.join(dir, f), '-ar', '44100', '-c:a', 'libvorbis', '-q:a', '6', dest]));
  }
}

// ---------- sintetizados (FFmpeg, deterministas, licença CC0 do próprio Estúdio) ----------
const sint = (filtro, dur) => (dest) => execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', filtro, '-t', String(dur), '-ac', '1', '-ar', '44100', '-c:a', 'libvorbis', '-q:a', '5', dest]);
const ORIG = 'Estúdio (sintetizado)';
// servo: tom com vibrato e harmônicos, subida e descida de frequência, ataque e soltura curtos
for (const [nome, f0, f1, dur, tags] of [
  ['curto', 520, 760, 0.35, ['servo', 'robo', 'curto', 'junta']], ['curto', 610, 880, 0.3, ['servo', 'robo', 'curto', 'junta']], ['curto', 450, 640, 0.4, ['servo', 'robo', 'curto', 'junta']],
  ['medio', 480, 820, 0.8, ['servo', 'robo', 'medio', 'junta']], ['medio', 560, 700, 0.9, ['servo', 'robo', 'medio', 'junta']],
  ['longo', 420, 900, 1.6, ['servo', 'robo', 'longo', 'junta']], ['grave', 160, 260, 0.9, ['servo', 'robo', 'grave', 'quadril', 'pesado']], ['grave', 140, 220, 0.6, ['servo', 'robo', 'grave', 'pesado']],
]) {
  const k = (f1 - f0) / dur;
  const expr = `aevalsrc='(0.45*sin(2*PI*(${f0}*t+${k / 2}*t*t+3*sin(2*PI*31*t)))+0.2*sin(4*PI*(${f0}*t+${k / 2}*t*t))+0.08*(random(0)-0.5))*min(1,t/0.03)*min(1,(${dur}-t)/0.08)':s=44100:d=${dur}`;
  registrar('servo', nome, tags, ORIG, 'CC0 1.0', null, sint(expr + ',highpass=f=120,lowpass=f=5000,volume=0.8', dur));
}
// whoosh: ruído com filtro passa-banda varrendo, envelope em sino
for (const [nome, dur, tags] of [['curto', 0.35, ['whoosh', 'movimento', 'rapido', 'braco']], ['curto', 0.45, ['whoosh', 'movimento', 'rapido']], ['medio', 0.7, ['whoosh', 'movimento', 'camera', 'transicao']], ['longo', 1.2, ['whoosh', 'camera', 'transicao']]]) {
  const expr = `anoisesrc=c=pink:a=0.9:d=${dur}:r=44100,lowpass=f=2400,highpass=f=300,volume='sin(PI*t/${dur})^2':eval=frame`;
  registrar('whoosh', nome, tags, ORIG, 'CC0 1.0', null, sint(expr, dur));
}
// ambientes (camas em loop de 20 s, emendáveis): sala, hangar, palco, externo, nave
for (const [nome, filtro, tags] of [
  ['sala', 'anoisesrc=c=brown:a=0.25:r=44100,lowpass=f=700,highpass=f=40', ['ambiente', 'interno', 'silencioso', 'loop']],
  ['palco', 'anoisesrc=c=brown:a=0.3:r=44100,lowpass=f=500,highpass=f=35,aecho=0.6:0.5:120|260:0.3|0.2', ['ambiente', 'interno', 'estudio', 'reverb', 'loop']],
  ['hangar', 'anoisesrc=c=brown:a=0.35:r=44100,lowpass=f=900,highpass=f=30,aecho=0.7:0.6:300|700:0.35|0.25', ['ambiente', 'interno', 'grande', 'industrial', 'reverb', 'loop']],
  ['externo_vento', "anoisesrc=c=pink:a=0.25:r=44100,lowpass=f=1200,highpass=f=80,volume='0.6+0.4*sin(2*PI*0.1*t)':eval=frame", ['ambiente', 'externo', 'vento', 'loop']],
  ['nave_zumbido', "aevalsrc='0.12*sin(2*PI*55*t)+0.06*sin(2*PI*110*t)+0.03*sin(2*PI*165*t)':s=44100,lowpass=f=400", ['ambiente', 'nave', 'zumbido', 'scifi', 'loop']],
]) registrar('ambiente', nome, tags, ORIG, 'CC0 1.0', null, sint(filtro, 20));

fs.writeFileSync(path.join(sons, 'catalogo.json'), JSON.stringify({ versao: 1, gerado_em: new Date().toISOString().slice(0, 10), sons: catalogo }, null, 1));
const porOrigem = {}; catalogo.forEach((s) => (porOrigem[s.origem] = (porOrigem[s.origem] || 0) + 1));
fs.writeFileSync(path.join(sons, 'LICENCAS.md'), `# Licenças dos sons

Todos os sons de sons/biblioteca podem ser usados em projetos comerciais sem atribuição.

| Origem | Sons | Licença | Fonte |
|---|---|---|---|
${Object.entries(porOrigem).map(([o, n]) => `| ${o} | ${n} | CC0 1.0 (domínio público) | ${o.startsWith('Kenney') ? 'https://kenney.nl/assets (category: Audio)' : o.startsWith('Freesound') ? 'https://freesound.org/s/' + o.match(/#(\d+)/)[1] + '/' : 'ferramentas/montar-sons.mjs (FFmpeg)'} |`).join('\n')}

Kenney (www.kenney.nl) não exige crédito, mas agradecer é bem-vindo.
Para trazer sons de outros bancos, use só licença CC0 ou equivalente e registre aqui (ver docs/INSTRUCOES.md, seção Som).
`);
const cats = {}; catalogo.forEach((s) => (cats[s.categoria] = (cats[s.categoria] || 0) + 1));
console.log(catalogo.length, 'sons', JSON.stringify(cats));
