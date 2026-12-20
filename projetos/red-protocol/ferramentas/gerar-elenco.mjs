// Envoltórios dos modelos gerados (drones e fuzil): escala real, origem no centro (drones) ou no punho (fuzil).
// Uso: node projetos/red-protocol/ferramentas/gerar-elenco.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'biblioteca');
const prop = (id, descricao, passo, som) => ({ id, tipo: 'prop', versao: 1, origem: 'gerado', descricao, som, materiais: {}, passos: [passo] });
const imp = (nome, escala, pos, rot = [0, 0, 0]) => ({ nome: 'corpo', tipo: 'importar', arquivo: `biblioteca/gerados/${nome}/${nome}.glb`, pos, rot, escala: [escala, escala, escala] });
const L = [
  // altura real: scout 0,8 m, sentinel 1,6 m, colossus 3,4 m (modelos normalizados com 1 de altura, base em y 0)
  prop('drone_scout', 'Scout: drone pequeno e rápido, visor vermelho, aletas laterais', imp('drone-scout', 0.8, [0, -0.4, 0]), { corpo: 'objeto', material: 'metal' }),
  prop('drone_sentinel', 'Sentinel: drone médio com núcleo vermelho e placas laterais', imp('drone-sentinel', 1.6, [0, -0.8, 0]), { corpo: 'objeto', material: 'metal' }),
  prop('drone_colossus', 'Colossus: drone grande, núcleo exposto', imp('drone-colossus', 3.4, [0, -1.7, 0]), { corpo: 'objeto', material: 'metal' }),
  // fuzil de 0,95 m; cano em +Z (o empunhar aponta +Z); origem no punho
  // a textura assada do fuzil saiu manchada (camuflagem): polímero grafite uniforme até os materiais por parte
  { ...prop('rifle', 'Advanced Kinetic Rifle: fuzil cinético preto e grafite, detalhes vermelhos', { ...imp('rifle-cinetico', 0.37, [0, -0.17, 0.09], [0, -90, 0]), material: 'polimero', usar_cores: false }, { corpo: 'objeto', material: 'metal' }),
    materiais: { polimero: { textura: 'MetalPlates006', repeticao_m: 0.4, cor: '#2b2d31', metalico: 0.35, rugosidade: 0.55, relevo: 0.4 } } },
];
for (const p of L) fs.writeFileSync(path.join(RAIZ, 'props', p.id + '.json'), JSON.stringify(p, null, 1));
console.log(L.map((p) => p.id).join(', '));
