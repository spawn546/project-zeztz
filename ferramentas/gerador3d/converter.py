"""Roda dentro do Blender portátil (blender -b [arquivo.blend] --python converter.py -- origem destino.glb).
Converte .blend/.fbx/.obj/.gltf em GLB com malhas, esqueleto, pesos e ações, e lista o conteúdo no log (linhas ZEZTZ)."""
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
origem, destino = argv[0], argv[1]
ext = origem.lower().rsplit('.', 1)[-1]
if ext != 'blend':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if ext == 'fbx':
        bpy.ops.import_scene.fbx(filepath=origem)
    elif ext == 'obj':
        bpy.ops.wm.obj_import(filepath=origem)
    elif ext in ('glb', 'gltf'):
        bpy.ops.import_scene.gltf(filepath=origem)
    else:
        raise SystemExit(f'formato não suportado: {ext}')

for o in bpy.data.objects:
    extra = ''
    if o.type == 'MESH':
        extra = f' vertices={len(o.data.vertices)} faces={len(o.data.polygons)} materiais={[m.name for m in o.data.materials if m]}'
    elif o.type == 'ARMATURE':
        extra = f' ossos={len(o.data.bones)} raiz={[b.name for b in o.data.bones if not b.parent]}'
    print(f'ZEZTZ objeto {o.name} {o.type} pai={o.parent.name if o.parent else "-"} dim={tuple(round(x, 3) for x in o.dimensions)}{extra}')
for a in bpy.data.actions:
    print(f'ZEZTZ acao {a.name} quadros={tuple(a.frame_range)}')
for i in bpy.data.images:
    print(f'ZEZTZ imagem {i.name} {tuple(i.size)} empacotada={bool(i.packed_file)}')

# animações: cada ação vira um clipe (NLA), com o rig parado no repouso fora delas
bpy.ops.export_scene.gltf(filepath=destino, export_format='GLB', export_animations=True, export_skins=True,
                          export_apply=False, export_yup=True, export_animation_mode='ACTIONS')
print('ZEZTZ ok', destino)
