// Prévia só de áudio da montagem: junta os sons de todos os shots (como o render faz) com a trilha
// do episódio e grava saidas/previa_audio_EP01.wav. Para ouvir a mixagem sem renderizar o vídeo.
//   node projetos/showcase/ferramentas/previa-audio.mjs [video.mp4]
// Com um vídeo, também grava saidas/previa_av_EP01.mp4 (vídeo existente + áudio novo).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PROJETO = path.resolve(AQUI, '..');
const RAIZ = path.resolve(PROJETO, '..', '..');
const FF = path.join(RAIZ, 'ferramentas/node_modules/ffmpeg-static/ffmpeg.exe');
const proj = JSON.parse(fs.readFileSync(path.join(PROJETO, 'projeto.json'), 'utf8'));
const fps = proj.fps || 24;
const cat = JSON.parse(fs.readFileSync(path.join(RAIZ, 'sons/catalogo.json'), 'utf8'));
const arq = new Map(cat.sons.map((s) => [s.id, s.arquivo]));

const pasta = path.join(PROJETO, 'episodios/EP01');
const shots = fs.readdirSync(pasta).filter((f) => /^SH\d+\.json$/.test(f)).sort().map((f) => JSON.parse(fs.readFileSync(path.join(pasta, f), 'utf8'))).filter((s) => s.montagem !== false);
let t0 = 0; const evs = [];
for (const s of shots) {
  const [ini, fim] = s.quadros;
  for (const e of [...(s.sons?.ambiente || []), ...(s.sons?.eventos || [])]) {
    const a = arq.get(e.som); if (!a || e.mudo) continue;
    const fimShot = (fim - ini + 1) / fps;
    const t = t0 + (e.q - ini) / fps;
    // ambiente em laço dura o shot; evento curto toca inteiro (até dur_s)
    evs.push({ arquivo: path.join(RAIZ, 'sons', a), t, vol: e.volume ?? 1, pan: e.pan ?? 0, laco: !!e.laco, dur: e.laco ? Math.max(0.1, t0 + fimShot - t) : e.dur_s, ini: e.inicio_s || 0 });
  }
  t0 += (fim - ini + 1) / fps;
}
const total = t0;
const args = ['-y', '-loglevel', 'error'];
let filtro = '', k = 0; const saidas = [];
const fmt = 'aformat=sample_rates=44100:channel_layouts=stereo';
const ganhos = (pan, v) => { const a = (Math.max(-1, Math.min(1, pan)) + 1) * Math.PI / 4; return [v * Math.cos(a) * Math.SQRT2, v * Math.sin(a) * Math.SQRT2]; };
const au = proj.audio_episodio;
if (au?.arquivo) { args.push('-i', path.join(PROJETO, au.arquivo)); filtro += `[${k}:a]${fmt},volume=${au.volume ?? 1}[m];`; saidas.push('[m]'); k++; }
for (const e of evs) {
  if (e.laco) args.push('-stream_loop', '-1');
  args.push('-i', e.arquivo);
  const [l, r] = ganhos(e.pan, e.vol), ms = Math.max(0, Math.round(e.t * 1000));
  const trecho = e.ini || e.dur ? `atrim=start=${e.ini.toFixed(3)}${e.dur ? `:duration=${e.dur.toFixed(3)}` : ''},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,${e.dur ? `afade=t=out:st=${Math.max(0, e.dur - 0.08).toFixed(3)}:d=0.08,` : ''}` : '';
  filtro += `[${k}:a]${fmt},${trecho}adelay=${ms}|${ms},pan=stereo|c0=${l.toFixed(3)}*c0|c1=${r.toFixed(3)}*c1[e${k}];`;
  saidas.push(`[e${k}]`); k++;
}
filtro += `${saidas.join('')}amix=inputs=${saidas.length}:normalize=0:duration=longest,apad=whole_dur=${total.toFixed(3)},atrim=0:${total.toFixed(3)},alimiter=limit=0.89:level=false[mix]`;
const fFiltro = path.join(PROJETO, 'saidas', '.previa_filtro.txt');
fs.writeFileSync(fFiltro, filtro);
const saida = path.join(PROJETO, 'saidas', 'previa_audio_EP01.wav');
let r = spawnSync(FF, [...args, '-filter_complex_script', fFiltro, '-map', '[mix]', saida], { encoding: 'utf8' });
if (r.status) { console.error(r.stderr.split('\n').slice(-6).join('\n')); process.exit(1); }
console.log(`${evs.length} eventos, ${total.toFixed(1)} s → ${saida}`);
const video = process.argv[2];
if (video) {
  const av = path.join(PROJETO, 'saidas', 'previa_av_EP01.mp4');
  r = spawnSync(FF, ['-y', '-loglevel', 'error', '-i', video, '-i', saida, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', av], { encoding: 'utf8' });
  if (r.status) { console.error(r.stderr); process.exit(1); }
  console.log('→ ' + av);
}
fs.rmSync(fFiltro, { force: true });
