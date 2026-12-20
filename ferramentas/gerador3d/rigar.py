"""Rig automático de personagem gerado (roda dentro do Blender portátil, sem interface).

    blender -b --python rigar.py -- origem.glb destino.glb juntas.json template.json altura [juntas_medidas.json]

Com juntas_medidas.json (saída de juntas_por_pose.py), as juntas vêm da detecção de pose na vista frontal
e o passo 2 (fatias) é pulado. Chaves "osso__ponta" dão a cauda do osso (ponta dos dedos, topo da cabeça).

1. Importa a malha (já texturizada) e escala para a altura em metros.
2. Acha as juntas pela própria malha: fatias horizontais, agrupadas em X (braços, pernas, tronco).
3. Cria o esqueleto com os MESMOS nomes e hierarquia do template do app (rigs/humanoide.json).
4. Pesos automáticos (difusão de calor) numa cópia soldada: a malha texturizada tem vértices
   duplicados nas costuras do UV, e o cálculo por ilhas falha. Os pesos voltam por proximidade.
5. Exporta GLB com skin e grava as juntas (coordenadas glTF: Y para cima, frente +Z) para a receita.

Saída no stdout: linhas "ZEZTZ {json}".
"""
import json
import sys

import bpy
import numpy as np
from mathutils import Vector


def diga(**k):
    print('ZEZTZ ' + json.dumps(k, ensure_ascii=False), flush=True)


argv = sys.argv[sys.argv.index('--') + 1:]
origem, destino, saida_juntas, caminho_template, altura = argv[0], argv[1], argv[2], argv[3], float(argv[4])
medidas = json.load(open(argv[5], encoding='utf-8'))['juntas'] if len(argv) > 5 else None
template = json.load(open(caminho_template, encoding='utf-8'))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=origem)
malhas = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects:
    o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = malhas[0]
if len(malhas) > 1:
    bpy.ops.object.join()
corpo = bpy.context.view_layer.objects.active
corpo.name = 'corpo'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Blender é Z para cima; glTF é Y para cima e frente +Z  →  gl = (x, z, -y)
def para_gl(v):
    return np.c_[v[:, 0], v[:, 2], -v[:, 1]]


def para_bl(p):
    return Vector((p[0], -p[2], p[1]))


V = np.array([v.co[:] for v in corpo.data.vertices])
G = para_gl(V)
esc = altura / max(np.ptp(G[:, 1]), 1e-6)
G = (G - [0, G[:, 1].min(), 0]) * esc
G[:, 0] -= (G[:, 0].min() + G[:, 0].max()) / 2
G[:, 2] -= np.median(G[:, 2])
Vb = np.c_[G[:, 0], -G[:, 2], G[:, 1]]
for v, c in zip(corpo.data.vertices, Vb):
    v.co = c
H = altura


def fatia(y, meia=0.012 * 1.8):
    m = np.abs(G[:, 1] - y) < meia * H / 1.8
    return G[m]


def grupos_x(pts, folga=0.018):
    """Separa os pontos de uma fatia em grupos pelo vão em X (braço | tronco | braço)."""
    if len(pts) < 5:
        return []
    ordem = np.argsort(pts[:, 0]); xs = pts[ordem, 0]
    cortes = np.nonzero(np.diff(xs) > folga)[0]
    blocos = np.split(ordem, cortes + 1)
    return [pts[b] for b in blocos if len(b) >= 5]


tpl = {o['nome']: o for o in template['ossos']}
J = {n: np.array(o['pos'], float) * H for n, o in tpl.items()}
avisos = []
PONTAS = {}
if medidas:
    for n, p in medidas.items():
        if n.endswith('__ponta'):
            PONTAS[n[:-7]] = np.array(p, float)
        elif n in J:
            J[n] = np.array(p, float)
    falta = [n for n in J if n not in medidas]
    if falta:
        avisos.append('juntas pelo template (sem medida): ' + ', '.join(falta))

# ---------------------------------------------------------------- detecção por fatias (sem medidas)
def detectar_por_fatias():
  global J
  for n in ('quadril', 'coluna', 'peito', 'pescoco', 'cabeca'):
      f = fatia(J[n][1])
      if len(f):
          J[n][0] = 0.0
          J[n][2] = float(np.median(f[:, 2]))

  # pernas: dois grupos nas alturas do joelho e do tornozelo
  for lado, s in (('esq', 1), ('dir', -1)):
      for osso, y in ((f'coxa_{lado}', J[f'coxa_{lado}'][1] - 0.06 * H), (f'canela_{lado}', J[f'canela_{lado}'][1]), (f'pe_{lado}', J[f'pe_{lado}'][1] + 0.03 * H)):
          gs = [g for g in grupos_x(fatia(y)) if np.sign(g[:, 0].mean()) == s]
          if gs:
              g = max(gs, key=lambda g: abs(g[:, 0].mean()) if osso.startswith('pe') else len(g))
              J[osso][0] = float(np.median(g[:, 0]))
              J[osso][2] = float(np.median(g[:, 2])) if not osso.startswith('pe') else float(np.percentile(g[:, 2], 30))
          else:
              avisos.append(f'{osso}: sem grupo na fatia')

  # braços: o trecho em que o braço está solto do tronco (3 grupos na fatia) dá o punho; o ombro sai
  # da borda do tronco; o cotovelo fica na reta ombro → punho (manga larga encosta no corpo)
  ys = np.arange(0.35 * H, 0.75 * H, 0.01 * H)
  for lado, s in (('esq', 1), ('dir', -1)):
      soltos = []
      for y in ys:
          gs = [g for g in grupos_x(fatia(y)) if np.sign(g[:, 0].mean()) == s]
          if len(gs) >= 2:
              g = max(gs, key=lambda g: abs(g[:, 0].mean()))
              soltos.append((y, g[:, 0].mean(), np.median(g[:, 2])))
      yb = J[f'braco_{lado}'][1]
      f = fatia(yb - 0.02 * H)
      borda = np.percentile(np.abs(f[:, 0]), 97) if len(f) else 0.13 * H
      J[f'braco_{lado}'] = np.array([s * (borda - 0.035 * H), yb, float(np.median(f[:, 2])) if len(f) else 0.0])
      J[f'ombro_{lado}'] = np.array([s * 0.45 * abs(J[f'braco_{lado}'][0]), J[f'ombro_{lado}'][1], J[f'braco_{lado}'][2]])
      if soltos:
          y0 = soltos[0][0]  # ponta dos dedos
          perto = [t for t in soltos if t[0] <= y0 + 0.07 * H]
          punho = np.array([np.mean([t[1] for t in perto]), y0 + 0.055 * H, np.mean([t[2] for t in perto])])
          J[f'mao_{lado}'] = punho
      else:
          avisos.append(f'braço {lado} colado ao corpo: punho pelo template')
      ombro, punho = J[f'braco_{lado}'], J[f'mao_{lado}']
      t = (ombro[1] - J[f'antebraco_{lado}'][1]) / max(ombro[1] - punho[1], 1e-6)
      J[f'antebraco_{lado}'] = ombro + (punho - ombro) * t + [0, 0, -0.01 * H]  # cotovelo um pouco para trás

  # personagem simétrico: média dos lados (as fatias têm ruído)
  for n in list(J):
      if n.endswith('_esq'):
          d = n[:-4] + '_dir'
          x = (abs(J[n][0]) + abs(J[d][0])) / 2; y = (J[n][1] + J[d][1]) / 2; z = (J[n][2] + J[d][2]) / 2
          J[n] = np.array([x, y, z]); J[d] = np.array([-x, y, z])


if not medidas:
    detectar_por_fatias()

# ---------------------------------------------------------------- esqueleto
arm_d = bpy.data.armatures.new('esqueleto')
arm = bpy.data.objects.new('esqueleto', arm_d)
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
filhos = {}
for o in template['ossos']:
    if o['pai']:
        filhos.setdefault(o['pai'], []).append(o['nome'])
eb = {}
for o in template['ossos']:
    b = arm_d.edit_bones.new(o['nome'])
    cab = J[o['nome']]
    fs = filhos.get(o['nome'], [])
    if o['nome'] in PONTAS:
        cauda = PONTAS[o['nome']]
    elif o['nome'] == 'quadril':
        cauda = J['coluna']
    elif fs:
        # filho principal: o da mesma cadeia (para o peito, o pescoço)
        prefer = [f for f in fs if f.split('_')[0] in ('coluna', 'coluna2', 'peito', 'pescoco', 'cabeca', 'dedos', 'artelho')] or fs
        cauda = J[prefer[0]] if len(fs) == 1 or prefer != fs else np.mean([J[f] for f in fs], 0)
    elif o['nome'] == 'cabeca':
        cauda = cab + [0, 0.12 * H / 1.8, 0]
    elif o['nome'].startswith('pe'):
        cauda = cab + [0, -0.03 * H / 1.8, 0.12 * H / 1.8]
    else:
        pai = J[o['pai']]
        cauda = cab + (cab - pai) * 0.45
    if np.linalg.norm(cauda - cab) < 1e-3:
        cauda = cab + [0, 0.05, 0]
    b.head, b.tail = para_bl(cab), para_bl(cauda)
    eb[o['nome']] = b
for o in template['ossos']:
    if o['pai']:
        eb[o['nome']].parent = eb[o['pai']]
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- pesos numa cópia soldada
bpy.ops.object.select_all(action='DESELECT')
corpo.select_set(True); bpy.context.view_layer.objects.active = corpo
bpy.ops.object.duplicate()
solda = bpy.context.view_layer.objects.active
solda.name = 'solda'
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
solda.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')

def sem_peso(o):
    return sum(1 for v in o.data.vertices if not any(g.weight > 1e-4 for g in v.groups))

falhas = sem_peso(solda)
if falhas > 0.02 * len(solda.data.vertices):
    # malha com buracos ou pedaços soltos: remalha por voxel só para achar os pesos
    avisos.append(f'calor falhou em {falhas} vértices: refazendo por voxel')
    bpy.ops.object.select_all(action='DESELECT')
    solda.select_set(True); bpy.context.view_layer.objects.active = solda
    for gname in [g.name for g in solda.vertex_groups]:
        solda.vertex_groups.remove(solda.vertex_groups[gname])
    solda.parent = None
    for m in list(solda.modifiers):
        solda.modifiers.remove(m)
    vox = solda.modifiers.new('voxel', 'REMESH'); vox.mode = 'VOXEL'; vox.voxel_size = 0.012 * H / 1.8
    bpy.ops.object.modifier_apply(modifier='voxel')
    bpy.ops.object.select_all(action='DESELECT')
    solda.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    falhas = sem_peso(solda)

# transfere os grupos para a malha texturizada (vértice mais próximo, misturado pela face)
for o in template['ossos']:
    corpo.vertex_groups.new(name=o['nome'])
dt = corpo.modifiers.new('pesos', 'DATA_TRANSFER')
dt.object = solda
dt.use_vert_data = True
dt.data_types_verts = {'VGROUP_WEIGHTS'}
dt.vert_mapping = 'POLYINTERP_NEAREST'
dt.layers_vgroup_select_src = 'ALL'
dt.layers_vgroup_select_dst = 'NAME'
bpy.ops.object.select_all(action='DESELECT')
corpo.select_set(True); bpy.context.view_layer.objects.active = corpo
bpy.ops.object.modifier_apply(modifier='pesos')
bpy.ops.object.vertex_group_normalize_all(lock_active=False)
bpy.data.objects.remove(solda, do_unlink=True)

corpo.parent = arm
mod = corpo.modifiers.new('esqueleto', 'ARMATURE'); mod.object = arm
sem = sem_peso(corpo)

# ---------------------------------------------------------------- autoteste (mesmas poses e medida do app)
from mathutils import Matrix
import math


def volume_atual():
    dg = bpy.context.evaluated_depsgraph_get()
    me = corpo.evaluated_get(dg).to_mesh()
    P = np.array([v.co[:] for v in me.vertices])
    me.calc_loop_triangles()
    T = np.array([t.vertices[:] for t in me.loop_triangles])
    corpo.evaluated_get(dg).to_mesh_clear()
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    return abs(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)


def posar(pose):
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for nome, (rx, ry, rz) in pose.items():
        pb = arm.pose.bones.get(nome)
        if not pb:
            continue
        # o app gira o osso em torno dos eixos do pai em glTF (ossos sem rotação de repouso): X, Y, Z glTF → X, -Z... em Blender
        R = (Matrix.Rotation(math.radians(rz), 4, Vector((0, -1, 0))) @ Matrix.Rotation(math.radians(ry), 4, Vector((0, 0, 1)))
             @ Matrix.Rotation(math.radians(rx), 4, Vector((1, 0, 0))))
        h = pb.head.copy()
        pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix
        bpy.context.view_layer.update()


limite = template.get('limites', {}).get('perda_volume_max', 0.08)
poses = template.get('poses_teste', {})


def medir():
    posar({}); v0 = volume_atual(); pior = (0, '')
    for nome, pose in poses.items():
        if not pose:
            continue
        posar(pose); d = 1 - volume_atual() / v0
        if abs(d) > abs(pior[0]):
            pior = (d, nome)
    posar({})
    return pior


def suavizar_pesos(repeticoes, fator):
    """Laplaciano dos pesos sobre as arestas (soldando vértices de costura pela posição), 4 maiores, normaliza."""
    me = corpo.data; n = len(me.vertices); G = len(corpo.vertex_groups)
    W = np.zeros((n, G), np.float32)
    for v in me.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    co = np.array([v.co[:] for v in me.vertices])
    _, rep, inv = np.unique(np.round(co, 5), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel(); m = len(rep)
    E = np.array([e.vertices[:] for e in me.edges]); E = inv[E]; E = E[E[:, 0] != E[:, 1]]
    Wm = np.zeros((m, G), np.float32); np.add.at(Wm, inv, W); cnt = np.bincount(inv, minlength=m)[:, None]; Wm /= np.maximum(cnt, 1)
    grau = np.bincount(E.ravel(), minlength=m)[:, None].astype(np.float32)
    for _ in range(repeticoes):
        S = np.zeros_like(Wm); np.add.at(S, E[:, 0], Wm[E[:, 1]]); np.add.at(S, E[:, 1], Wm[E[:, 0]])
        viz = S / np.maximum(grau, 1)
        Wm = np.where(grau > 0, Wm + fator * (viz - Wm), Wm)
    W = Wm[inv]
    corte = -np.sort(-W, axis=1)[:, 3:4]
    W = np.where(W >= corte, W, 0); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    for gi, vg in enumerate(corpo.vertex_groups):
        vg.remove(list(range(n)))
        idx = np.nonzero(W[:, gi] > 1e-4)[0]
        for w in np.unique(np.round(W[idx, gi], 3)):
            vg.add(idx[np.round(W[idx, gi], 3) == w].tolist(), float(w), 'REPLACE')


pior = medir(); suavizacoes = 0
bpy.ops.object.select_all(action='DESELECT')
corpo.select_set(True); bpy.context.view_layer.objects.active = corpo
while abs(pior[0]) > limite * 0.9 and suavizacoes < 12:
    suavizar_pesos(3, 0.6)
    suavizacoes += 1
    pior = medir()
    diga(fase='suavizando', passo=suavizacoes, pior_pose=pior[1], variacao=round(pior[0], 4))
if abs(pior[0]) > limite:
    avisos.append(f'{pior[1]}: volume varia {pior[0]*100:.1f}% (limite {limite*100:.0f}%)')

bpy.ops.object.select_all(action='DESELECT')
corpo.select_set(True); arm.select_set(True)
bpy.ops.export_scene.gltf(filepath=destino, export_format='GLB', use_selection=True, export_skins=True,
                          export_animations=False, export_apply=False, export_yup=True)
json.dump({'altura': altura, 'juntas': {n: [round(float(x), 4) for x in p] for n, p in J.items()}, 'avisos': avisos,
           'vertices_sem_peso': sem, 'pior_pose': pior[1], 'variacao_volume': round(float(pior[0]), 4), 'suavizacoes': suavizacoes}, open(saida_juntas, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
diga(fase='pronto', vertices=len(corpo.data.vertices), sem_peso=sem, avisos=avisos)
