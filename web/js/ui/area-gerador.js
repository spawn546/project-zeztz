// Área Gerar 3D: 1 a 4 vistas → malha com o Hunyuan3D local (2mini ou 2mv, em motores/), sem sair do app.
// O resultado aparece isolado num visualizador próprio (estúdio neutro, órbita livre, giro automático,
// malha de arame, vistas fixas). O monitor de desempenho mostra o que rouba CPU, RAM e placa e
// fecha o que não for essencial antes de gerar.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { h, limpar, secao, aviso } from './comum.js';

const QUALIDADES = [
  { id: 'rascunho', nome: 'Rascunho', passos: 5, octree: 192, faces: 20000, dica: 'Uns 20 s: para testar a imagem' },
  { id: 'padrao', nome: 'Padrão', passos: 8, octree: 256, faces: 40000, dica: 'Equilíbrio entre detalhe e tempo' },
  { id: 'detalhado', nome: 'Detalhe', passos: 12, octree: 384, faces: 90000, dica: 'Mais detalhe na superfície; usa mais memória da placa' },
];
const CATS = [['props', 'Prop'], ['personagens', 'Personagem'], ['cenarios', 'Cenário']];
const fmt = (n) => n == null ? '–' : n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + ' mil' : String(n);
const barra = (v, max, cor) => h('div.ger-barra', h('i', { style: { width: `${Math.min(100, (v / max) * 100)}%`, background: cor } }));

// ─── visualizador isolado ───
class Visualizador {
  constructor(pai) {
    this.tela = h('canvas.ger-tela', { 'aria-label': 'Visualizador do modelo gerado. Arraste para girar, roda para aproximar, botão direito para mover' });
    pai.append(this.tela);
    this.r = new THREE.WebGPURenderer({ canvas: this.tela, antialias: true });
    this.r.toneMapping = THREE.AgXToneMapping;
    this.cena = new THREE.Scene();
    this.cena.background = new THREE.Color('#15171b');
    this.cam = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
    this.cam.position.set(2.2, 1.3, 3.0);
    this.ctl = new OrbitControls(this.cam, this.tela);
    this.ctl.target.set(0, 0.5, 0); this.ctl.enableDamping = true; this.ctl.autoRotateSpeed = 1.6;
    const chave = new THREE.DirectionalLight('#fff4e8', 2.6); chave.position.set(2, 3, 2); chave.castShadow = true;
    chave.shadow.mapSize.set(2048, 2048); Object.assign(chave.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5 });
    const recorte = new THREE.DirectionalLight('#cfe0ff', 1.4); recorte.position.set(-2, 1.5, -2.5);
    this.cena.add(chave, recorte, new THREE.HemisphereLight('#dfe6f0', '#2a2522', 0.5));
    this.chao = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshStandardMaterial({ color: '#1b1e22', roughness: 0.95 }));
    this.chao.rotation.x = -Math.PI / 2; this.chao.receiveShadow = true;
    this.grade = new THREE.GridHelper(3.2, 16, '#3b414b', '#262a30'); this.grade.position.y = 0.001;
    this.cena.add(this.chao, this.grade);
    this.modelo = null; this.arame = false; this.cores = true; this.vivo = true;
    this.pronto = this.r.init().then(() => {
      const pm = new THREE.PMREMGenerator(this.r);
      this.cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      this.cena.environmentIntensity = 0.45;
      this.r.shadowMap.enabled = true;
      this.r.setAnimationLoop(() => this.quadro());
    });
    this.ro = new ResizeObserver(() => this.ajustar()); this.ro.observe(pai);
  }
  ajustar() { const p = this.tela.parentElement; if (!p) return; const w = p.clientWidth, hh = p.clientHeight; if (!w || !hh) return; this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, hh, false); this.cam.aspect = w / hh; this.cam.updateProjectionMatrix(); }
  quadro() { if (!this.vivo) return; this.ctl.update(); this.r.render(this.cena, this.cam); }
  /** imagem da tela para o espelho: desenha e lê no mesmo passo (WebGPU apaga depois de apresentar) */
  async capturar() { this.ctl.update(); await this.r.renderAsync(this.cena, this.cam); return this.tela.toDataURL('image/png'); }
  async carregar(url) {
    const g = await new GLTFLoader().loadAsync(url);
    if (this.modelo) { this.cena.remove(this.modelo); this.modelo.traverse((o) => { o.geometry?.dispose?.(); }); }
    const m = g.scene; let faces = 0, vertices = 0;
    m.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      const temCor = !!o.geometry.attributes.color || !!o.material?.map;
      // textura assada (gerador novo) vence as cores de vértice
      const mapa = o.material?.map || null;
      o.userData.matCor = new THREE.MeshStandardMaterial({ map: mapa, vertexColors: temCor && !mapa, color: mapa || temCor ? '#ffffff' : '#b9bec7', roughness: 0.7, metalness: 0.05 });
      o.userData.matBarro = new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.6 });
      o.material = o.userData.matCor; o.userData.temCor = temCor;
      faces += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; vertices += o.geometry.attributes.position.count;
    });
    const caixa = new THREE.Box3().setFromObject(m); const tam = caixa.getSize(new THREE.Vector3());
    const esc = 1 / Math.max(tam.x, tam.y, tam.z, 1e-6);
    m.scale.setScalar(esc); m.position.set(-(caixa.min.x + tam.x / 2) * esc, -caixa.min.y * esc, -(caixa.min.z + tam.z / 2) * esc);
    this.modelo = m; this.cena.add(m); this.aplicar(); this.vista('3/4');
    return { faces: Math.round(faces), vertices, temCor: m.children.some((o) => o.userData?.temCor) || !!m.getObjectByProperty?.('isMesh', true)?.userData.temCor };
  }
  aplicar() { this.modelo?.traverse((o) => { if (!o.isMesh) return; o.material = this.cores ? o.userData.matCor : o.userData.matBarro; o.material.wireframe = this.arame; }); }
  vista(v) {
    const d = 2.6, a = { frente: [0, 0.55, d], tras: [0, 0.55, -d], esquerda: [-d, 0.55, 0], direita: [d, 0.55, 0], topo: [0, d + 0.4, 0.001], baixo: [0, -d, 0.001], '3/4': [1.7, 1.05, 2.3] }[v];
    if (!a) return; this.cam.position.set(...a); this.ctl.target.set(0, 0.45, 0); this.ctl.update();
  }
  destruir() { this.vivo = false; this.ro.disconnect(); this.r.setAnimationLoop(null); this.r.dispose(); this.tela.remove(); }
}

export default {
  id: 'gerador', nome: 'Gerar 3D', dica: 'Gerar um modelo 3D a partir de uma imagem, na sua placa de vídeo (Hunyuan3D local: uma vista no 2mini, várias no 2mv)',
  montar(ctx) {
    const esq = document.getElementById('lateral-esq'), dir = document.getElementById('lateral-dir');
    const vp = document.getElementById('viewport');
    const palco = h('div.ger-palco'); vp.append(palco);
    const vis = new Visualizador(palco);
    window.__capturasEspelho = { ...(window.__capturasEspelho || {}), '.ger-tela': () => vis.capturar() };
    const st = { qual: localStorage.getItem('zeztz.gerador.qual') || 'padrao', cat: 'props', nome: '', semente: 1234, fundo: true, cor: true, imagem: null, imagemNome: '', vistas: {}, partes: 0,
      inst: null, trabalho: null, modelos: [], atual: null, info: null, giro: false, desemp: null, fechando: new Set() };
    let vivo = true;

    // ─── barra do visualizador ───
    const barraV = h('div.ger-barra-vis',
      ['frente', 'direita', 'tras', 'esquerda', 'topo', '3/4'].map((v) => h('button.tb.peq', { onclick: () => vis.vista(v), dica: `Vista ${v}` }, { frente: 'Frente', direita: 'Direita', tras: 'Trás', esquerda: 'Esquerda', topo: 'Topo', '3/4': '3/4' }[v])),
      h('span.sep'),
      h('button.tb.peq#ger-giro', { 'aria-pressed': 'false', dica: 'Gira o modelo sozinho', onclick: (e) => { st.giro = !st.giro; vis.ctl.autoRotate = st.giro; e.currentTarget.setAttribute('aria-pressed', String(st.giro)); } }, 'Girar'),
      h('button.tb.peq', { 'aria-pressed': 'false', dica: 'Mostra a malha de arame (topologia)', onclick: (e) => { vis.arame = !vis.arame; vis.aplicar(); e.currentTarget.setAttribute('aria-pressed', String(vis.arame)); } }, 'Arame'),
      h('button.tb.peq', { 'aria-pressed': 'true', dica: 'Cor projetada da imagem ou barro cinza (para ler só a forma)', onclick: (e) => { vis.cores = !vis.cores; vis.aplicar(); e.currentTarget.setAttribute('aria-pressed', String(vis.cores)); } }, 'Cor'));
    palco.append(barraV);
    const infoVis = h('div.ger-info-vis.mono'); palco.append(infoVis);
    const vazio = h('div.ger-vazio', h('b', 'Nenhum modelo aberto'), h('span', 'Escolha uma imagem à esquerda e clique em Gerar. O resultado aparece aqui, isolado; arraste para ver de todos os ângulos.'));
    palco.append(vazio);

    async function abrirModelo(m) {
      st.atual = m; desenharDir();
      try {
        const r = await vis.carregar(`/api/arquivo?caminho=${encodeURIComponent(`biblioteca/gerados/${m.nome}/${m.glb}`)}&t=${m.criado}`);
        st.info = r; vazio.hidden = true;
        limpar(infoVis, `${m.nome} · ${fmt(r.faces)} faces · ${fmt(r.vertices)} vértices${m.vram_pico_mb ? ` · placa ${(m.vram_pico_mb / 1024).toFixed(1)} GB` : ''}${m.duracao_s ? ` · ${m.duracao_s} s` : ''}`);
      } catch (e) { aviso('Não abriu o modelo: ' + e.message, 'erro'); }
    }

    async function lerEstado() {
      const r = await fetch('/api/gerador').then((x) => x.json()).catch(() => null);
      if (!r) return;
      st.inst = r; st.trabalho = r.trabalho && Object.keys(r.trabalho).length ? r.trabalho : null;
      st.modelos = await fetch('/api/gerador/modelos').then((x) => x.json()).catch(() => []);
      if (!st.atual && st.modelos[0]) abrirModelo(st.modelos[0]);
      desenharEsq(); desenharDir();
    }

    async function lerDesempenho() {
      st.desemp = await fetch('/api/sistema/desempenho').then((x) => x.json()).catch(() => null);
      desenharDesempenho();
    }

    function escolherArquivo(f, vista) {
      if (!f || !f.type.startsWith('image/')) return aviso('Escolha uma imagem PNG ou JPG', 'erro');
      const leitor = new FileReader();
      if (vista) { leitor.onload = () => { st.vistas[vista] = leitor.result; desenharEsq(); }; return leitor.readAsDataURL(f); }
      leitor.onload = () => { st.imagem = leitor.result; st.imagemNome = f.name; if (!st.nome) st.nome = f.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40); desenharEsq(); };
      leitor.readAsDataURL(f);
    }

    async function gerar() {
      if (!st.imagem) return aviso('Escolha uma imagem primeiro', 'erro');
      if (!st.nome.trim()) return aviso('Dê um nome ao modelo', 'erro');
      const q = QUALIDADES.find((x) => x.id === st.qual);
      const r = await fetch('/api/gerador', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        imagem_b64: st.imagem, nome: st.nome, categoria: st.cat, passos: q.passos, octree: q.octree, faces: q.faces, semente: st.semente, remover_fundo: st.fundo, cor: st.cor, vistas: st.vistas, partes: st.partes }) }).then((x) => x.json());
      if (r.erro) return aviso(r.erro, 'erro');
      aviso('Geração iniciada na placa de vídeo', 'ok');
    }

    async function usarNaBiblioteca(m) {
      const cat = st.cat; const ref = `${cat}/${m.nome}`;
      const receita = { id: m.nome, tipo: { props: 'prop', personagens: 'personagem', cenarios: 'cenario' }[cat], versao: 1, origem: 'gerado',
        descricao: `Gerado por IA (${m.motor}) a partir de ${m.vistas?.length > 1 ? m.vistas.length + ' vistas' : 'uma imagem'}`, materiais: {},
        passos: [{ nome: 'malha', tipo: 'importar', arquivo: `biblioteca/gerados/${m.nome}/${m.glb}`, escala: 1,
          ...(m.partes ? { materiais_partes: {}, partes_cores: Object.fromEntries(m.partes.map((x) => [x.nome, x.cor])) } : {}) }] };
      await ctx.api.escrever(`biblioteca/${ref}.json`, receita);
      aviso(`Na biblioteca como ${ref}. A cena recarrega com ele disponível em + Adicionar.`, 'ok', { fixo: true });
    }

    async function fechar(p) {
      st.fechando.add(p.nome); desenharDesempenho();
      const r = await fetch('/api/sistema/encerrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nome: p.nome }) }).then((x) => x.json()).catch((e) => ({ erro: e.message }));
      st.fechando.delete(p.nome);
      if (r.erro) aviso(r.erro, 'erro'); else aviso(`${p.nome}: ${r.encerrados} processo(s) fechado(s)`, 'ok');
      lerDesempenho();
    }

    async function liberarTudo() {
      const alvo = (st.desemp?.processos || []).filter((p) => p.pode_fechar);
      if (!alvo.length) return aviso('Nada pesado para fechar agora', 'ok');
      if (!confirm(`Fechar estes programas para liberar a máquina?\n\n${alvo.map((p) => `• ${p.nome}${p.tipo ? ` (${p.tipo})` : ''}`).join('\n')}\n\nTrabalho não salvo neles pode ser perdido.`)) return;
      for (const p of alvo) await fechar(p);
    }

    const caixaDesemp = h('div');
    function desenharDesempenho() {
      const d = st.desemp;
      if (!d) return limpar(caixaDesemp, h('p.lbl', 'Medindo…'));
      const g = d.gpu || {};
      const pesados = d.processos.filter((p) => !p.protegido).slice(0, 10);
      limpar(caixaDesemp,
        h('div.ger-medidores',
          h('span.lbl', 'CPU'), barra(d.cpu, 100, d.cpu > 70 ? 'var(--ruim)' : 'var(--sel)'), h('span.mono.etiqueta', `${Math.round(d.cpu)}%`),
          h('span.lbl', 'RAM'), barra(d.ram_usada_mb, d.ram_total_mb, 'var(--prata)'), h('span.mono.etiqueta', `${(d.ram_usada_mb / 1024).toFixed(1)}/${(d.ram_total_mb / 1024).toFixed(0)} GB`),
          g.nome && [h('span.lbl', 'Placa'), barra(g.uso || 0, 100, (g.uso || 0) > 60 ? 'var(--key)' : 'var(--sel)'), h('span.mono.etiqueta', `${g.uso ?? 0}%`),
            h('span.lbl', 'VRAM'), barra(g.vram_usada_mb, g.vram_total_mb, g.vram_usada_mb / g.vram_total_mb > 0.6 ? 'var(--ruim)' : 'var(--prata)'), h('span.mono.etiqueta', `${(g.vram_usada_mb / 1024).toFixed(1)}/${(g.vram_total_mb / 1024).toFixed(0)} GB`)]),
        g.nome && h('p.lbl', { style: { margin: '4px 0 8px' } }, `${g.nome}${g.temperatura ? ` · ${g.temperatura} °C` : ''}${g.watts ? ` · ${Math.round(g.watts)} W` : ''}`),
        h('div.ger-procs', pesados.length ? pesados.map((p) => h('div.ger-proc',
          h('div', h('b', p.nome.replace(/\.exe$/i, '')),
            h('span.lbl.mono', { dica: 'CPU · RAM · memória da placa' }, [`${p.cpu}% CPU`, `${fmt(p.ram_mb)} MB`, p.vram_mb && `${fmt(p.vram_mb)} MB placa`].filter(Boolean).join(' · ')),
            (p.tipo || p.processos > 1) && h('span.lbl', [p.tipo, p.processos > 1 && `${p.processos} processos`].filter(Boolean).join(' · '))),
          p.pode_fechar ? h('button.tb.peq', { disabled: st.fechando.has(p.nome), dica: `Fecha todos os processos de ${p.nome}`, onclick: () => fechar(p) }, st.fechando.has(p.nome) ? '…' : 'Fechar') : h('span'))) : h('p.lbl', 'Nada pesado rodando.')),
        h('button.tb', { style: { marginTop: '8px', width: '100%' }, dica: 'Fecha os programas pesados que não são do sistema, do navegador do estúdio nem do Claude', onclick: liberarTudo }, 'Liberar a máquina'));
    }

    function desenharEsq() {
      const i = st.inst, t = st.trabalho;
      const rodando = t?.rodando;
      const naoInstalado = i && !i.instalado;
      limpar(esq,
        secao('Imagem', null,
          h('label.ger-solta' + (st.imagem ? '.tem' : ''), {
            ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('sobre'); }, ondragleave: (e) => e.currentTarget.classList.remove('sobre'),
            ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove('sobre'); escolherArquivo(e.dataTransfer.files[0]); } },
            h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: (e) => escolherArquivo(e.target.files[0]) }),
            st.imagem ? h('img', { src: st.imagem, alt: 'Imagem de entrada' }) : h('span', 'Solte uma imagem aqui ou clique para escolher'),
            st.imagem && h('span.lbl', st.imagemNome)),
          h('div.ger-vistas', ['esquerda', 'costas', 'direita'].map((v) => h('label.ger-solta.peq' + (st.vistas[v] ? '.tem' : ''), {
            dica: `Vista ${v} do mesmo objeto (opcional). Com mais de uma vista o gerador usa o Hunyuan3D-2mv, mais fiel em todos os lados`,
            ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('sobre'); }, ondragleave: (e) => e.currentTarget.classList.remove('sobre'),
            ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove('sobre'); escolherArquivo(e.dataTransfer.files[0], v); } },
            h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: (e) => escolherArquivo(e.target.files[0], v) }),
            st.vistas[v] ? h('img', { src: st.vistas[v], alt: `Vista ${v}` }) : null,
            h('span.lbl', v[0].toUpperCase() + v.slice(1)),
            st.vistas[v] && h('button.tb.peq.ger-tirar', { dica: 'Tirar esta vista', onclick: (e) => { e.preventDefault(); delete st.vistas[v]; desenharEsq(); } }, '×')))),
          h('p.lbl', 'A grande é a frente. As outras vistas são opcionais: vistas retas (frente, lado, costas) da mesma pose melhoram a forma e a cor de todos os lados. Fundo liso; ele é removido sozinho.')),
        secao('Modelo', null,
          h('label.lbl', { for: 'ger-nome' }, 'Nome'),
          h('input.campo#ger-nome', { value: st.nome, maxlength: 40, placeholder: 'ex.: drone-scout', oninput: (e) => { st.nome = e.target.value; } }),
          h('label.lbl', 'Tipo'),
          h('div.alternador', { role: 'group' }, CATS.map(([id, n]) => h('button', { 'aria-pressed': String(st.cat === id), onclick: () => { st.cat = id; desenharEsq(); } }, n))),
          h('label.lbl', 'Qualidade'),
          h('div.alternador', { role: 'group' }, QUALIDADES.map((q) => h('button', { 'aria-pressed': String(st.qual === q.id), dica: q.dica, onclick: () => { st.qual = q.id; localStorage.setItem('zeztz.gerador.qual', q.id); desenharEsq(); } }, q.nome))),
          h('div.linha', { style: { gap: '12px', flexWrap: 'wrap' } },
            h('label.linha', { dica: 'Remove o fundo da imagem antes de gerar (desligue se a imagem já for PNG transparente)' }, h('input', { type: 'checkbox', checked: st.fundo, onchange: (e) => { st.fundo = e.target.checked; } }), 'Remover fundo'),
            h('label.linha', { dica: 'Pinta a malha com as cores da imagem (projeção de frente)' }, h('input', { type: 'checkbox', checked: st.cor, onchange: (e) => { st.cor = e.target.checked; } }), 'Cor da imagem')),
          h('label.lbl', { for: 'ger-partes' }, 'Separar em partes por cor'),
          h('select.campo#ger-partes', { dica: 'Divide o modelo pelos tons principais; cada parte recebe um material PBR próprio na receita (metal, carbono, luz)', onchange: (e) => { st.partes = +e.target.value; } },
            [[0, 'Não separar'], [3, '3 partes'], [4, '4 partes'], [6, '6 partes'], [8, '8 partes']].map(([n, t]) => h('option', { value: n, selected: st.partes === n }, t))),
          h('label.lbl', { for: 'ger-semente' }, 'Semente'),
          h('div.linha', h('input.campo.mono#ger-semente', { type: 'number', value: st.semente, style: { width: '110px' }, onchange: (e) => { st.semente = +e.target.value || 0; } }),
            h('button.tb.peq', { dica: 'Outra variação da mesma imagem', onclick: () => { st.semente = Math.floor(Math.random() * 99999); desenharEsq(); } }, 'Sortear'))),
        secao('Gerar', null,
          naoInstalado && h('p.ger-aviso', 'O gerador ainda não está instalado nesta máquina. Rode ', h('code', 'bash ferramentas/gerador3d/instalar.sh'), ' (baixa Python, torch e os pesos, uns 8 GB).'),
          rodando
            ? [h('div.ger-progresso', h('div.ger-fase', t.fase), barra((t.progresso || 0) + (t.sub || 0) * 0.5, 1, 'var(--cta)'), h('span.lbl', `${Math.round(((t.progresso || 0) + (t.sub || 0) * 0.5) * 100)}% · ${Math.max(0, Math.round(Date.now() / 1000 - t.inicio))} s`)),
              h('button.tb.perigo', { onclick: () => fetch('/api/gerador/cancelar', { method: 'POST' }) }, 'Cancelar')]
            : h('button.cta', { style: { width: '100%' }, disabled: naoInstalado || !st.imagem, onclick: gerar }, 'Gerar modelo 3D'),
          t && !rodando && t.fase === 'falhou' && h('p.ger-aviso', 'Falhou: ', t.erro || (t.log || []).slice(-3).join(' · '))),
        secao('Desempenho da máquina', h('button.tb.peq', { onclick: lerDesempenho, dica: 'Medir de novo' }, 'Atualizar'), caixaDesemp));
      desenharDesempenho();
    }

    function desenharDir() {
      limpar(dir,
        secao('Modelos gerados', h('span.etiqueta', String(st.modelos.length)),
          !st.modelos.length ? h('p.vazio', { style: { padding: 0 } }, 'Os modelos gerados neste projeto aparecem aqui.')
            : h('div.ger-lista', st.modelos.map((m) => h('button.ger-item' + (st.atual?.nome === m.nome ? '.sel' : ''), { onclick: () => abrirModelo(m) },
              h('img', { src: `/api/arquivo?caminho=${encodeURIComponent(`biblioteca/gerados/${m.nome}/${m.entrada_sem_fundo || m.entrada}`)}`, alt: '' }),
              h('div', h('b', m.nome), h('span.lbl', `${fmt(m.faces)} faces · ${m.duracao_s ?? '?'} s`)))))),
        st.atual && secao(st.atual.nome, null,
          h('dl.ger-dados',
            [['Motor', st.atual.motor], ['Faces', fmt(st.atual.faces)], ['Vértices', fmt(st.atual.vertices)], ['Memória da placa (pico)', st.atual.vram_pico_mb ? `${(st.atual.vram_pico_mb / 1024).toFixed(2)} GB` : '–'],
              ['Tempo', `${st.atual.duracao_s ?? '–'} s`], ['Passos / octree', `${st.atual.parametros?.passos} / ${st.atual.parametros?.octree}`], ['Semente', st.atual.parametros?.semente],
              ['Vistas', st.atual.eixos ? Object.entries(st.atual.iou_silhueta || {}).map(([k, v]) => `${k} ${typeof v === 'number' ? Math.round(v * 100) + '%' : v}`).join(' · ') : st.atual.eixo_frente ? `frente ${Math.round((st.atual.iou_silhueta || 0) * 100)}%` : '–'],
              ['Cor cobre', st.atual.cobertura != null ? `${Math.round(st.atual.cobertura * 100)}% da malha` : '–'],
              ['Partes', st.atual.partes ? st.atual.partes.length : 'não separado']]
              .map(([k, v]) => [h('dt.lbl', k), h('dd.mono', String(v ?? '–'))])),
          h('button.cta', { style: { width: '100%' }, dica: 'Cria a receita na biblioteca do projeto (tipo escolhido à esquerda) usando esta malha', onclick: () => usarNaBiblioteca(st.atual) }, 'Usar na biblioteca'),
          h('a.tb', { style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '100%', marginTop: '6px' }, download: st.atual.glb, href: `/api/arquivo?caminho=${encodeURIComponent(`biblioteca/gerados/${st.atual.nome}/${st.atual.glb}`)}` }, 'Baixar GLB')));
    }

    const tirar = ctx.ouvirServidor?.((m) => { if (m.tipo === 'gerador' && vivo) { const antes = st.trabalho?.rodando; st.trabalho = m.estado; if (antes && !m.estado.rodando) { lerEstado().then(() => { if (m.estado.resultado) abrirModelo(m.estado.resultado); }); } else desenharEsq(); } });
    const relogio = setInterval(() => { if (st.trabalho?.rodando) desenharEsq(); }, 1000);
    const medidor = setInterval(lerDesempenho, 4000);
    lerEstado(); lerDesempenho();
    return {
      desmontar() { vivo = false; delete window.__capturasEspelho?.['.ger-tela']; clearInterval(relogio); clearInterval(medidor); tirar?.(); vis.destruir(); palco.remove(); },
    };
  },
};
