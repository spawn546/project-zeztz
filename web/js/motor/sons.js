// Som: lê a animação do shot quadro a quadro e encontra os momentos que fazem barulho
// (pé tocando o chão, decolagem e aterrissagem de pulo, junta girando rápido, mão cortando o ar,
// câmera em movimento brusco, objeto parando de repente). Cada evento sai com posição na tela
// (pan), distância da câmera e intensidade. sugerirSons transforma isso em shot.sons usando a
// biblioteca da aplicação (sons/catalogo.json), seguindo as regras de docs/INSTRUCOES.md.
import * as THREE from 'three';

const REGIOES = {
  tronco: /^(quadril|coluna|peito)$/, cabeca: /^(pescoco|cabeca)$/,
  braco_esq: /_esq$/, braco_dir: /_dir$/,
};
const PERNA = /^(coxa|canela|pe)_/;

function regiaoDoOsso(nome) {
  if (nome.includes('__')) return null; // auxiliares (meia junta)
  if (PERNA.test(nome)) return 'perna_' + (nome.endsWith('_esq') ? 'esq' : 'dir');
  for (const [r, re] of Object.entries(REGIOES)) if (re.test(nome)) return r;
  return null;
}

/** Contexto sonoro de um asset: receita.som manda; sem ele, deduz pelo id, descrição e materiais. */
export function contextoSom(receita = {}) {
  const s = { ...(receita.som || {}) };
  const texto = `${receita.id || ''} ${receita.descricao || ''}`.toLowerCase();
  if (receita.tipo === 'cenario') {
    s.piso ||= /hangar|f[áa]brica|garagem|palco|est[úu]dio/.test(texto) ? 'concreto' : /grama|campo|parque/.test(texto) ? 'grama' : /neve/.test(texto) ? 'neve' : /casa|quarto|sala/.test(texto) ? 'madeira' : 'concreto';
    s.ambiente ||= /hangar/.test(texto) ? 'hangar' : /palco|est[úu]dio/.test(texto) ? 'palco' : /nave|espa[çc]o/.test(texto) ? 'nave_zumbido' : /externo|campo|rua|parque/.test(texto) ? 'externo_vento' : 'sala';
  } else {
    const mats = Object.values(receita.materiais || {});
    const metal = mats.length && mats.filter((m) => (m.metalico || 0) >= 0.5).length / mats.length >= 0.3;
    s.corpo ||= /rob[ôo]|androide|mec[âa]nic|droid/.test(texto) ? 'robo' : metal ? 'metal' : receita.rig ? 'humano' : 'objeto';
    s.material ||= s.corpo === 'robo' || s.corpo === 'metal' ? 'metal' : /madeira/.test(texto) ? 'madeira' : /vidro/.test(texto) ? 'vidro' : 'macio';
  }
  return s;
}

/**
 * Percorre o shot e devolve { fps, quadros, contexto, eventos }.
 * irQuadro(q) tem de posar a cena inteira (personagens e câmera do shot) no quadro q.
 */
export function analisarSons({ cena, shot, irQuadro, fps = 24 }) {
  const [ini, fim] = shot.quadros;
  const cam = cena.cameraShot;
  const insts = [...cena.instancias.values()].filter((i) => i.nome !== '__previa');
  const v = new THREE.Vector3(), q4 = new THREE.Quaternion();
  const serie = new Map(insts.map((i) => [i.nome, { raiz: [], pes: {}, maos: {}, regioes: {}, quats: new Map() }]));
  const camPos = [], camQuat = [];
  for (let q = ini; q <= fim; q++) {
    irQuadro(q);
    for (const i of insts) {
      i.raiz.updateMatrixWorld(true);
      const s = serie.get(i.nome);
      s.raiz.push(i.raiz.getWorldPosition(v).toArray());
      if (!i.ossos) continue;
      for (const [nome, o] of i.ossos) {
        if (/^pe_(esq|dir)$/.test(nome)) (s.pes[nome] ||= []).push(o.getWorldPosition(v).toArray());
        if (/^mao_(esq|dir)$/.test(nome)) (s.maos[nome] ||= []).push(o.getWorldPosition(v).toArray());
        const r = regiaoDoOsso(nome); if (!r) continue;
        const lista = s.quats.get(nome) || []; lista.push(o.quaternion.clone()); s.quats.set(nome, lista);
      }
    }
    camPos.push(cam.position.toArray()); camQuat.push(cam.quaternion.clone());
  }
  const n = fim - ini + 1;
  const eventos = [];
  // pan, distância e fator de volume pelo ponto no mundo, vistos da câmera do shot no quadro q
  const espacial = (q, p) => {
    const k = q - ini;
    cam.position.fromArray(camPos[k]); cam.quaternion.copy(camQuat[k]); cam.updateMatrixWorld(true);
    const w = new THREE.Vector3(...p); const d = w.distanceTo(cam.position);
    const ndc = w.clone().project(cam);
    const naTela = Math.abs(ndc.x) <= 1.1 && Math.abs(ndc.y) <= 1.1 && ndc.z < 1;
    return { pan: +THREE.MathUtils.clamp(ndc.x * 0.7, -0.8, 0.8).toFixed(2), distancia: +d.toFixed(2), fator: +THREE.MathUtils.clamp(3 / Math.max(d, 1), 0.2, 1).toFixed(2), na_tela: naTela };
  };
  const contexto = { personagens: {}, cenario: null };
  for (const i of insts) {
    const c = contextoSom(i.receita);
    if (i.receita?.tipo === 'cenario') contexto.cenario = { nome: i.nome, ...c }; else contexto.personagens[i.nome] = c;
  }
  contexto.cenario ||= { nome: null, ...contextoSom({ tipo: 'cenario' }) };

  for (const i of insts) {
    const s = serie.get(i.nome);
    // ---------- pés: contato com o chão ----------
    const pes = Object.entries(s.pes);
    if (pes.length) {
      const ys = pes.flatMap(([, a]) => a.map((p) => p[1])).sort((a, b) => a - b);
      const chao = ys[Math.floor(ys.length * 0.05)];
      // pulo: os dois pés a mais de 15 cm do chão por 6+ quadros (a fase aérea da corrida não chega a isso)
      const noAr = (k) => pes.every(([, a]) => a[k][1] > chao + 0.15);
      let k = 0; const pulos = [];
      while (k < n) {
        if (noAr(k)) { let j = k; while (j < n && noAr(j)) j++; if (j - k >= 6 && k > 0) pulos.push([k, j]); k = j; } else k++;
      }
      // o pulo começa quando o último pé sai do chão (abaixo de 8 cm) e termina quando o primeiro volta
      const perto = (k) => pes.some(([, a]) => a[k][1] < chao + 0.08);
      for (const p of pulos) { while (p[0] > 0 && !perto(p[0] - 1)) p[0]--; while (p[1] < n && !perto(p[1])) p[1]++; }
      for (const [a, b] of pulos) {
        const meio = s.raiz[a].map((_, x) => (s.raiz[a][x] + (s.raiz[Math.min(b, n - 1)][x])) / 2);
        eventos.push({ q: ini + a, tipo: 'decolagem', alvo: i.nome, intensidade: 1, ...espacial(ini + a, meio) });
        if (b < n) {
          const pe = pes[0][1]; const vy = ((pe[b - 2]?.[1] ?? pe[b][1]) - pe[b][1]) * fps / 2;
          eventos.push({ q: ini + b, tipo: 'aterrissagem', alvo: i.nome, intensidade: +THREE.MathUtils.clamp(vy / 2, 1, 2).toFixed(2), ...espacial(ini + b, pe[b]) });
        }
      }
      const dentroDePulo = (kk) => pulos.some(([a, b]) => kk >= a - 2 && kk <= b + 3);
      // passo: ponto mais baixo de cada passada, perto do chão (8 cm) e depois de o pé ter subido 4 cm+.
      // Pelo mínimo, e não pelo contato, porque um ciclo procedural pode não encostar exatamente no chão.
      for (const [nome, a] of pes) {
        const y = a.map((p) => p[1]);
        let ultimo = -99;
        for (let kk = 1; kk < n - 1; kk++) {
          const pico = Math.max(...y.slice(Math.max(0, kk - 20, ultimo), kk)); // só a passada atual
          const minimo = y[kk] <= y[kk - 1] && y[kk] < y[kk + 1] - 1e-4 && y[Math.max(0, kk - 3)] - y[kk] > 0.01; // vinha descendo
          if (!minimo || y[kk] > chao + 0.08 || pico - y[kk] < 0.04 || kk - ultimo < 6 || dentroDePulo(kk)) continue;
          const vy = Math.max(0, (y[Math.max(0, kk - 2)] - y[kk]) * fps / 2);
          eventos.push({ q: ini + kk, tipo: 'passo', alvo: i.nome, pe: nome, intensidade: +THREE.MathUtils.clamp(vy / 0.6, 0.4, 1.6).toFixed(2), altura_cm: +((y[kk] - chao) * 100).toFixed(1), ...espacial(ini + kk, a[kk]) });
          ultimo = kk;
        }
      }
    }
    // ---------- juntas: giro rápido por região ----------
    const porRegiao = {};
    for (const [nome, lista] of s.quats) {
      const r = regiaoDoOsso(nome);
      const vel = porRegiao[r] ||= new Array(n).fill(0);
      for (let kk = 1; kk < n; kk++) vel[kk] = Math.max(vel[kk], lista[kk].angleTo(lista[kk - 1]) * fps);
    }
    for (const [r, vel] of Object.entries(porRegiao)) {
      let kk = 1;
      while (kk < n) {
        if (vel[kk] < 1.2) { kk++; continue; }
        let j = kk, pico = 0, folga = 0;
        while (j < n && (vel[j] >= 1.2 || folga < 3)) { if (vel[j] >= 1.2) folga = 0; else folga++; pico = Math.max(pico, vel[j]); j++; }
        const fimSeg = j - folga;
        if (fimSeg - kk >= 3) {
          const ref = r.startsWith('perna') ? s.pes['pe_' + r.slice(6)] : r.startsWith('braco') ? s.maos['mao_' + r.slice(6)] : null;
          const p = ref?.[kk] || s.raiz[kk].map((x, ix) => ix === 1 ? x + 1 : x);
          eventos.push({ q: ini + kk, q_fim: ini + fimSeg, tipo: 'junta', regiao: r, alvo: i.nome, intensidade: +(pico / 3).toFixed(2), duracao_s: +((fimSeg - kk) / fps).toFixed(2), ...espacial(ini + kk, p) });
        }
        kk = j;
      }
    }
    // ---------- mãos cortando o ar ----------
    for (const [nome, a] of Object.entries(s.maos)) {
      const vel = a.map((p, kk) => kk ? Math.hypot(p[0] - a[kk - 1][0], p[1] - a[kk - 1][1], p[2] - a[kk - 1][2]) * fps : 0);
      for (let kk = 2; kk < n - 1; kk++) {
        if (vel[kk] > 2.5 && vel[kk] >= vel[kk - 1] && vel[kk] > vel[kk + 1] && !eventos.some((e) => e.tipo === 'movimento_rapido' && e.alvo === i.nome && Math.abs(e.q - (ini + kk)) < 6))
          eventos.push({ q: ini + kk - 2, tipo: 'movimento_rapido', alvo: i.nome, parte: nome, intensidade: +(vel[kk] / 4).toFixed(2), ...espacial(ini + kk, a[kk]) });
      }
    }
    // ---------- objeto sem rig que para de repente (queda, batida) ----------
    if (!i.ossos && i.receita?.tipo !== 'cenario') {
      const vel = s.raiz.map((p, kk) => kk ? Math.hypot(...p.map((x, ix) => x - s.raiz[kk - 1][ix])) * fps : 0);
      for (let kk = 2; kk < n; kk++) if (vel[kk - 2] > 1 && vel[kk] < 0.15) eventos.push({ q: ini + kk, tipo: 'parada_brusca', alvo: i.nome, intensidade: +Math.min(2, vel[kk - 2] / 2).toFixed(2), ...espacial(ini + kk, s.raiz[kk]) });
    }
  }
  // ---------- câmera: movimento brusco ----------
  for (let kk = 2; kk < n - 1; kk++) {
    const lin = (a) => Math.hypot(...camPos[a].map((x, ix) => x - camPos[a - 1][ix])) * fps;
    const ang = (a) => camQuat[a].angleTo(camQuat[a - 1]) * fps;
    const forca = (a) => lin(a) / 3 + ang(a) / 1.5;
    if (forca(kk) > 1 && forca(kk) >= forca(kk - 1) && forca(kk) > forca(kk + 1) && !eventos.some((e) => e.tipo === 'camera' && Math.abs(e.q - (ini + kk)) < 12))
      eventos.push({ q: ini + kk - 3, tipo: 'camera', intensidade: +Math.min(1.5, forca(kk)).toFixed(2), pan: 0, fator: 1, na_tela: true });
  }
  eventos.sort((a, b) => a.q - b.q);
  return { fps, quadros: [ini, fim], contexto, eventos };
}

/** Escolhe sons da biblioteca para cada evento (regras em docs/INSTRUCOES.md, seção Som). */
export function sugerirSons(analise, catalogo) {
  const grupos = {};
  for (const s of catalogo.sons) (grupos[s.grupo] ||= []).push(s.id);
  const giro = {};
  const pegar = (grupo, reserva) => {
    const g = grupos[grupo] ? grupo : reserva; const lista = grupos[g]; if (!lista) return null;
    giro[g] = ((giro[g] ?? -1) + 1) % lista.length; return lista[giro[g]];
  };
  const { contexto, eventos, quadros } = analise;
  const piso = contexto.cenario.piso || 'concreto';
  const vol = (base, e) => +Math.min(1, base * (e.fator ?? 1) * (e.na_tela === false ? 0.6 : 1)).toFixed(2);
  const saida = [];
  const locomocao = (alvo, q) => eventos.some((x) => x.tipo === 'passo' && x.alvo === alvo && Math.abs(x.q - q) < 14);
  const servoFeito = [];
  const add = (e, som, volume, motivo, extra = {}) => { if (som) saida.push({ q: e.q, som, volume, pan: e.pan ?? 0, motivo, ...extra }); };
  for (const e of eventos) {
    const p = contexto.personagens[e.alvo] || {};
    const robo = p.corpo === 'robo' || p.corpo === 'metal';
    switch (e.tipo) {
      case 'passo':
        add(e, pegar(`passo/${piso}`, 'passo/generico'), vol(0.5 * e.intensidade, e), `${e.pe} toca o chão`);
        if (robo) add(e, pegar('impacto/metal_leve'), vol(0.22 * e.intensidade, e), 'camada metálica do pé de robô');
        break;
      case 'decolagem':
        add(e, robo ? pegar('servo/grave') : pegar('roupa/tecido'), vol(0.45, e), 'impulso do pulo');
        break;
      case 'aterrissagem':
        add(e, pegar(`passo/${piso}`, 'passo/generico'), vol(0.8, e), 'pés voltam ao chão');
        add(e, robo ? pegar('impacto/metal_pesado') : pegar('impacto/macio_pesado'), vol(0.85 * Math.min(1.3, e.intensidade), e) + 0.15, 'peso do corpo na aterrissagem');
        break;
      case 'junta': {
        if (!robo) break; // carne não zumbe: só robôs e máquinas têm servo
        // andando ou correndo, braço e perna balançam o tempo todo: os passos já contam a história
        if (e.regiao !== 'tronco' && e.regiao !== 'cabeca' && locomocao(e.alvo, e.q) && e.intensidade < 1.3) break;
        // regiões que giram juntas (dois braços, duas pernas) viram um servo só
        const familia = e.regiao.replace(/_(esq|dir)$/, '');
        const junto = servoFeito.find((x) => x.alvo === e.alvo && x.familia === familia && Math.abs(x.q - e.q) <= 3);
        if (junto) { junto.ev.volume = +Math.min(0.32, junto.ev.volume + 0.04).toFixed(2); junto.ev.pan = +((junto.ev.pan + (e.pan ?? 0)) / 2).toFixed(2); break; }
        const grupo = e.regiao === 'tronco' ? 'servo/grave' : e.duracao_s < 0.45 ? 'servo/curto' : e.duracao_s < 1 ? 'servo/medio' : 'servo/longo';
        add(e, pegar(grupo), vol(THREE.MathUtils.clamp(0.14 + 0.1 * e.intensidade, 0.14, 0.32), e), `servo ${e.regiao} (${e.duracao_s}s)`);
        servoFeito.push({ alvo: e.alvo, familia, q: e.q, ev: saida[saida.length - 1] });
        break;
      }
      case 'movimento_rapido':
        if (locomocao(e.alvo, e.q) && e.intensidade < 1.6) break; // balanço natural da corrida
        add(e, robo ? pegar('whoosh/curto') : pegar('roupa/tecido'), vol(0.25 * Math.min(1.5, e.intensidade), e), `${e.parte} corta o ar`);
        break;
      case 'parada_brusca':
        add(e, pegar(`impacto/${p.material === 'metal' ? 'metal_medio' : p.material === 'madeira' ? 'madeira_media' : p.material === 'vidro' ? 'vidro_medio' : 'macio_medio'}`), vol(0.6 * e.intensidade, e), 'objeto bate e para');
        break;
      case 'camera':
        add(e, pegar('whoosh/medio'), +(0.18 * e.intensidade).toFixed(2), 'câmera em movimento brusco');
        break;
    }
  }
  const amb = pegar(`ambiente/${contexto.cenario.ambiente}`, 'ambiente/sala');
  return {
    versao: 1, gerado: 'analisar_sons',
    ambiente: amb ? [{ q: quadros[0], som: amb, volume: 0.35, laco: true, motivo: `cama do cenário (${contexto.cenario.ambiente})` }] : [],
    eventos: saida,
  };
}

/** Converte shot.sons em eventos do servidor (segundos, arquivo da biblioteca). */
export function sonsParaRender(sons, catalogo, inicioQ, fps, deslocamento_s = 0) {
  if (!sons) return [];
  const arq = new Map(catalogo.sons.map((s) => [s.id, s.arquivo]));
  const lista = [];
  for (const e of [...(sons.ambiente || []), ...(sons.eventos || [])]) {
    if (e.mudo) continue;
    const arquivo = arq.get(e.som); if (!arquivo) continue;
    lista.push({ arquivo, t: +(deslocamento_s + (e.q - inicioQ) / fps).toFixed(3), volume: e.volume ?? 1, pan: e.pan ?? 0, laco: !!e.laco, ...(e.duracao_q ? { duracao: e.duracao_q / fps } : e.dur_s ? { duracao: e.dur_s } : {}), ...(e.inicio_s ? { inicio: e.inicio_s } : {}) });
  }
  return lista;
}
