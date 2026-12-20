"""Renderiza a vista frontal ortográfica do personagem (Blender, sem interface), com a MESMA normalização do
rigar.py (altura em metros, pés no chão, centrado em X, mediana de Z em 0), para detectar as juntas na imagem.

    blender -b --python vista_frontal.py -- origem.glb saida.png altura

Imagem 1024 x 2048; o quadro cobre 1,1 x altura na vertical, centrado em (0, altura/2).
Também grava saida.vertices.npy (vértices normalizados, glTF: Y para cima, frente +Z) para o passo seguinte.
"""
import sys
import bpy
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
origem, saida, altura = argv[0], argv[1], float(argv[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=origem)
malhas = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects:
    o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = malhas[0]
if len(malhas) > 1:
    bpy.ops.object.join()
corpo = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
V = np.array([v.co[:] for v in corpo.data.vertices])
G = np.c_[V[:, 0], V[:, 2], -V[:, 1]]
G = (G - [0, G[:, 1].min(), 0]) * (altura / max(np.ptp(G[:, 1]), 1e-6))
G[:, 0] -= (G[:, 0].min() + G[:, 0].max()) / 2
G[:, 2] -= np.median(G[:, 2])
for v, c in zip(corpo.data.vertices, np.c_[G[:, 0], -G[:, 2], G[:, 1]]):
    v.co = c
np.save(saida.rsplit('.', 1)[0] + '.vertices.npy', G)

cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'ORTHO'; cam_d.ortho_scale = altura * 1.1
cam = bpy.data.objects.new('cam', cam_d); bpy.context.scene.collection.objects.link(cam)
cam.location = (0, -10, altura / 2); cam.rotation_euler = (1.5707963, 0, 0)  # olha para +Y (o personagem olha para -Y)
sc = bpy.context.scene; sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'FLAT'; sc.display.shading.color_type = 'TEXTURE'
sc.render.resolution_x, sc.render.resolution_y = 1024, 2048
sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.85, 0.85, 0.85)
sc.render.filepath = saida
bpy.ops.render.render(write_still=True)
print('ZEZTZ vista pronta', flush=True)
