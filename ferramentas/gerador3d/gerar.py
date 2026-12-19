"""Gerador 3D local do Project Zeztz: imagem -> malha GLB com Hunyuan3D 2mini (turbo + FlashVDM).

Chamado pelo servidor (POST /api/gerador). Cada linha JSON no stdout atualiza a tela do app;
as barras do tqdm (stderr) viram o progresso da fase atual.

Cor: a imagem de entrada é projetada nos vértices pelo eixo cuja silhueta bate com a máscara
da imagem (a orientação da malha gerada não precisa ser adivinhada).
"""
import argparse
import json
import os
import sys
import time


def diga(**k):
    print(json.dumps(k, ensure_ascii=False), flush=True)


def silhueta_por_eixo(v, mascara, n=96):
    """Testa as 4 vistas horizontais (+Z, -Z, +X, -X), com e sem espelho, e devolve a que mais
    se parece com a máscara da imagem (IoU)."""
    import numpy as np
    from PIL import Image

    m = np.asarray(Image.fromarray(mascara).resize((n, n), Image.BILINEAR)) > 127
    melhor = None
    for eixo, (iu, sinal) in {'+Z': (0, 1), '-Z': (0, -1), '+X': (2, -1), '-X': (2, 1)}.items():
        u = v[:, iu] * sinal
        y = v[:, 1]
        for espelho in (False, True):
            uu = -u if espelho else u
            lo_u, hi_u = uu.min(), uu.max()
            lo_y, hi_y = y.min(), y.max()
            esc = max(hi_u - lo_u, hi_y - lo_y) + 1e-6
            cu = ((uu - (lo_u + hi_u) / 2) / esc + 0.5) * (n - 1)
            cy = ((hi_y + lo_y) / 2 - y) / esc * (n - 1) + (n - 1) / 2
            g = np.zeros((n, n), bool)
            g[np.clip(cy.astype(int), 0, n - 1), np.clip(cu.astype(int), 0, n - 1)] = True
            inter = (g & m).sum()
            uni = (g | m).sum() + 1
            iou = inter / uni
            if melhor is None or iou > melhor[0]:
                melhor = (iou, eixo, iu, sinal, espelho)
    return melhor


def colorir(malha, img_rgba):
    import numpy as np

    rgba = np.asarray(img_rgba.convert('RGBA'))
    a = rgba[:, :, 3]
    ys, xs = np.nonzero(a > 127)
    if len(xs) < 10:
        return None
    # recorte quadrado em torno do objeto, como a malha é normalizada
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    lado = max(x1 - x0, y1 - y0) + 1
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    v = np.asarray(malha.vertices)
    iou, eixo, iu, sinal, espelho = silhueta_por_eixo(v, a[int(max(cy - lado / 2, 0)):int(cy + lado / 2) + 1, int(max(cx - lado / 2, 0)):int(cx + lado / 2) + 1])
    u = v[:, iu] * sinal * (-1 if espelho else 1)
    y = v[:, 1]
    lo_u, hi_u, lo_y, hi_y = u.min(), u.max(), y.min(), y.max()
    esc = max(hi_u - lo_u, hi_y - lo_y) + 1e-6
    px = cx + (u - (lo_u + hi_u) / 2) / esc * lado
    py = cy + ((hi_y + lo_y) / 2 - y) / esc * lado
    H, W = a.shape
    px = np.clip(px.astype(int), 0, W - 1)
    py = np.clip(py.astype(int), 0, H - 1)
    cor = rgba[py, px].astype(np.float32)
    # pixel transparente (borda): puxa a cor média do objeto
    media = rgba[a > 127][:, :3].mean(0)
    transp = cor[:, 3] < 128
    cor[transp, :3] = media
    # lado de trás e laterais escurecem um pouco: a imagem só mostra a frente
    n = np.asarray(malha.vertex_normals)
    frente = n[:, iu] * sinal * (1 if not espelho else 1)
    fator = np.clip(0.72 + 0.28 * np.clip(frente, 0, 1), 0.72, 1.0)
    cor[:, :3] *= fator[:, None]
    cor[:, 3] = 255
    malha.visual.vertex_colors = cor.astype(np.uint8)
    return {'eixo_frente': eixo, 'espelho': bool(espelho), 'iou_silhueta': round(float(iou), 3)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--imagem', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--nome', required=True)
    ap.add_argument('--passos', type=int, default=8)
    ap.add_argument('--octree', type=int, default=256)
    ap.add_argument('--semente', type=int, default=1234)
    ap.add_argument('--faces', type=int, default=40000)
    ap.add_argument('--sem-remover-fundo', action='store_true')
    ap.add_argument('--sem-cor', action='store_true')
    a = ap.parse_args()
    t0 = time.time()

    diga(fase='preparando a imagem', progresso=0.03)
    from PIL import Image
    img = Image.open(a.imagem)
    tem_alfa = img.mode == 'RGBA' and img.getchannel('A').getextrema()[0] < 250
    img = img.convert('RGBA')
    if not a.sem_remover_fundo and not tem_alfa:
        diga(fase='removendo o fundo', progresso=0.06)
        from hy3dgen.rembg import BackgroundRemover
        img = BackgroundRemover()(img.convert('RGB'))
    img.save(os.path.join(a.saida, 'entrada-sem-fundo.png'))

    diga(fase='carregando o modelo na placa', progresso=0.12)
    import torch
    from hy3dgen.shapegen import (DegenerateFaceRemover, FaceReducer, FloaterRemover,
                                  Hunyuan3DDiTFlowMatchingPipeline)
    torch.cuda.reset_peak_memory_stats()
    pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
        'tencent/Hunyuan3D-2mini', subfolder='hunyuan3d-dit-v2-mini-turbo', use_safetensors=True, device='cuda')
    pipe.enable_flashvdm(mc_algo='mc')

    diga(fase='gerando a forma (difusão)', progresso=0.25)
    malha = pipe(image=img, num_inference_steps=a.passos, octree_resolution=a.octree, num_chunks=8000,
                 generator=torch.manual_seed(a.semente), output_type='trimesh')[0]
    pico = torch.cuda.max_memory_allocated() / 2**20
    del pipe
    torch.cuda.empty_cache()

    diga(fase='limpando a malha', progresso=0.8)
    malha = FloaterRemover()(malha)
    malha = DegenerateFaceRemover()(malha)
    if len(malha.faces) > a.faces:
        malha = FaceReducer()(malha, max_facenum=a.faces)

    info = {}
    if not a.sem_cor:
        diga(fase='projetando a cor da imagem', progresso=0.9)
        info = colorir(malha, img) or {}

    # chão em y=0 e altura 1 (o app escala depois)
    import numpy as np
    v = np.asarray(malha.vertices)
    malha.vertices = (v - [(v[:, 0].min() + v[:, 0].max()) / 2, v[:, 1].min(), (v[:, 2].min() + v[:, 2].max()) / 2]) / max(np.ptp(v[:, 1]), 1e-6)

    glb = os.path.join(a.saida, f'{a.nome}.glb')
    malha.export(glb)
    b = malha.bounds
    meta = {
        'nome': a.nome, 'glb': f'{a.nome}.glb', 'entrada': 'entrada.png', 'entrada_sem_fundo': 'entrada-sem-fundo.png',
        'motor': 'Hunyuan3D-2mini turbo (FlashVDM)', 'faces': int(len(malha.faces)), 'vertices': int(len(malha.vertices)),
        'caixa': [list(map(float, b[0])), list(map(float, b[1]))],
        'parametros': {'passos': a.passos, 'octree': a.octree, 'semente': a.semente, 'faces_max': a.faces},
        'vram_pico_mb': round(pico), 'duracao_s': round(time.time() - t0, 1), 'criado': int(time.time()), **info,
    }
    with open(os.path.join(a.saida, 'meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    diga(fase='pronto', progresso=1.0, resultado=meta)


if __name__ == '__main__':
    try:
        main()
    except Exception as x:  # o app mostra a mensagem
        import traceback
        traceback.print_exc()
        diga(fase='falhou', erro=f'{type(x).__name__}: {x}')
        sys.exit(1)
