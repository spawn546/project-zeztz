"""Validação visual do rig: posa o personagem rigado nas poses de teste e renderiza frente e 3/4 de cada uma.

    blender -b --python validar_rig.py -- personagem-rig.glb template.json pasta_saida [pose ...]

Gera pasta_saida/<pose>-frente.png e <pose>-34.png (workbench, sem interface) e mede, por pose, o quanto
cada osso estica a malha: a maior razão entre o comprimento de uma aresta posada e o de repouso
(>1,6 é malha estourando). Saída no stdout: linhas "ZEZTZ {json}".
As rotações seguem a convenção do app (graus em torno dos eixos glTF X, Y, Z do pai), como em rigar.py.
"""
import json, math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
glb, caminho_template, pasta = argv[0], argv[1], argv[2]
template = json.load(open(caminho_template, encoding='utf-8'))
poses = template.get('poses_teste', {})
if len(argv) > 3:
    poses = {k: v for k, v in poses.items() if k in argv[3:]}
os.makedirs(pasta, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
corpo = next(o for o in bpy.context.scene.objects if o.type == 'MESH')


def posar(pose):
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for nome, (rx, ry, rz) in pose.items():
        pb = arm.pose.bones.get(nome)
        if not pb:
            continue
        R = (Matrix.Rotation(math.radians(rz), 4, Vector((0, -1, 0))) @ Matrix.Rotation(math.radians(ry), 4, Vector((0, 0, 1)))
             @ Matrix.Rotation(math.radians(rx), 4, Vector((1, 0, 0))))
        h = pb.head.copy()
        pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix
        bpy.context.view_layer.update()


def vertices_posados():
    dg = bpy.context.evaluated_depsgraph_get()
    ev = corpo.evaluated_get(dg); me = ev.to_mesh()
    P = np.array([(ev.matrix_world @ v.co)[:] for v in me.vertices])
    ev.to_mesh_clear()
    return P


E = np.array([e.vertices[:] for e in corpo.data.edges])
posar({}); P0 = vertices_posados()
L0 = np.linalg.norm(P0[E[:, 0]] - P0[E[:, 1]], axis=1); ok = L0 > 1e-5

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
sc.display.shading.show_cavity = True
sc.render.resolution_x, sc.render.resolution_y = 600, 900
sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.05, 0.055, 0.07)
cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'ORTHO'; cam_d.ortho_scale = 2.3
cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
alt = P0[:, 2].max()
VISTAS = {'frente': ((0, -6, alt / 2 + 0.05), (math.pi / 2, 0, 0)),
          '34': ((4.2, -4.2, alt / 2 + 0.05), (math.pi / 2, 0, math.radians(45)))}
relatorio = {}
for nome, pose in {'Repouso': {}, **poses}.items():
    posar(pose)
    P = vertices_posados()
    L = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1)
    r = np.where(ok, L / np.where(ok, L0, 1), 1)
    estouradas = int((r > 1.6).sum())
    relatorio[nome] = {'estica_max': round(float(r.max()), 2), 'arestas_estouradas': estouradas,
                       'pct_estouradas': round(100 * estouradas / ok.sum(), 3)}
    seguro = ''.join(c if c.isalnum() else '-' for c in nome).strip('-').lower()
    for v, (loc, rot) in VISTAS.items():
        cam.location = loc; cam.rotation_euler = rot
        sc.render.filepath = os.path.join(pasta, f'{seguro}-{v}.png')
        bpy.ops.render.render(write_still=True)
    print('ZEZTZ ' + json.dumps({'pose': nome, **relatorio[nome]}, ensure_ascii=False), flush=True)
json.dump(relatorio, open(os.path.join(pasta, 'relatorio.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
