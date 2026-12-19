"""Gerador 3D local do Project Zeztz: 1 a 4 vistas -> malha GLB com Hunyuan3D (2mini para uma imagem,
2mv para frente/esquerda/costas/direita; turbo + FlashVDM).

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


# direção da câmera (do objeto para a câmera) e vetor "direita" da imagem, com Y para cima.
# Visto de +Z, a direita da imagem é +X (sistema destro do glTF): nunca espelha.
EIXOS = {'+Z': ((0, 0, 1), (1, 0, 0)), '-Z': ((0, 0, -1), (-1, 0, 0)), '+X': ((1, 0, 0), (0, 0, -1)), '-X': ((-1, 0, 0), (0, 0, 1))}
OPOSTO = {'+Z': '-Z', '-Z': '+Z', '+X': '-X', '-X': '+X'}


def so_objeto_principal(img):
    """Folhas de referência trazem detalhes ampliados, setas e textos: fica só a maior mancha
    (e as que tenham ao menos 8% dela, como peças soltas do mesmo objeto)."""
    import numpy as np
    from PIL import Image
    from scipy import ndimage
    rgba = np.asarray(img).copy()
    rot, n = ndimage.label(rgba[:, :, 3] > 40)
    if n <= 1:
        return img
    tam = ndimage.sum(np.ones_like(rot), rot, index=np.arange(1, n + 1))
    manter = np.isin(rot, 1 + np.nonzero(tam >= 0.08 * tam.max())[0])
    rgba[~manter, 3] = 0
    return Image.fromarray(rgba)


def recorte_alfa(rgba):
    """Caixa quadrada em volta do objeto (como o modelo normaliza cada vista)."""
    import numpy as np
    a = rgba[:, :, 3]
    ys, xs = np.nonzero(a > 127)
    if len(xs) < 10:
        return None
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    return (x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0) + 1


def projetar(v, eixo, caixa, ref=None):
    """Posição em pixels de cada ponto na imagem da vista, mais a profundidade (para a câmera).
    O enquadramento vem dos vértices da malha (ref), como o modelo normaliza cada vista."""
    import numpy as np
    ref = v if ref is None else ref
    c, r = (np.array(x, float) for x in EIXOS[eixo])
    ur, yr = ref @ r, ref[:, 1]
    u, y, z = v @ r, v[:, 1], v @ c
    esc = max(np.ptp(ur), np.ptp(yr)) + 1e-6
    cx, cy, lado = caixa
    px = cx + (u - (ur.min() + ur.max()) / 2) / esc * lado
    py = cy + ((yr.min() + yr.max()) / 2 - y) / esc * lado
    return px, py, z


def iou(v, eixo, rgba, caixa, n=96):
    import numpy as np
    px, py, _ = projetar(v, eixo, caixa)
    cx, cy, lado = caixa
    gx = np.clip(((px - cx) / lado + 0.5) * (n - 1), 0, n - 1).astype(int)
    gy = np.clip(((py - cy) / lado + 0.5) * (n - 1), 0, n - 1).astype(int)
    g = np.zeros((n, n), bool); g[gy, gx] = True
    from PIL import Image
    x0, y0 = int(cx - lado / 2), int(cy - lado / 2)
    a = Image.fromarray(rgba[:, :, 3]).crop((x0, y0, x0 + int(lado), y0 + int(lado))).resize((n, n), Image.BILINEAR)
    m = np.asarray(a) > 127
    return (g & m).sum() / ((g | m).sum() + 1)


def achar_eixos(v, vistas):
    """Frente pela silhueta; costas oposta; laterais pelas duas direções que sobram."""
    import itertools
    caixas = {k: recorte_alfa(x) for k, x in vistas.items()}
    notas = {k: {e: iou(v, e, vistas[k], caixas[k]) for e in EIXOS} for k in vistas if caixas[k]}
    if 'frente' not in notas:
        return {}, {}, caixas
    lados = [k for k in ('esquerda', 'direita') if k in notas]
    melhor = None
    for f in EIXOS:
        sobra = [e for e in EIXOS if e not in (f, OPOSTO[f])]
        for perm in itertools.permutations(sobra, len(lados)):
            esc = {'frente': f, **dict(zip(lados, perm))}
            if 'costas' in notas: esc['costas'] = OPOSTO[f]
            t = sum(notas[k][e] for k, e in esc.items())
            if melhor is None or t > melhor[0]: melhor = (t, esc)
    esc = melhor[1]
    return esc, {k: round(float(notas[k][e]), 3) for k, e in esc.items()}, caixas


def colorir(malha, vistas):
    """Mistura as vistas por vértice: cada uma pesa pelo quanto a face olha para a câmera dela,
    e só onde o vértice não está escondido atrás de outra parte (z-buffer simples)."""
    import numpy as np
    v = np.asarray(malha.vertices); nrm = np.asarray(malha.vertex_normals)
    vistas = {k: np.asarray(x.convert('RGBA')) for k, x in vistas.items()}
    eixos, notas, caixas = achar_eixos(v, vistas)
    if not eixos:
        return None
    # personagem quase simétrico: sem vista de um lado, usa a do outro espelhada (peso menor)
    pesos_vista = {'frente': 1.6}
    for lado, outro in (('esquerda', 'direita'), ('direita', 'esquerda')):
        if outro in eixos and lado not in eixos:
            vistas[lado] = vistas[outro][:, ::-1].copy(); caixas[lado] = recorte_alfa(vistas[lado])
            eixos[lado] = OPOSTO[eixos[outro]]; pesos_vista[lado] = 0.6; notas[lado] = 'espelhada'
    soma = np.zeros((len(v), 3)); peso = np.zeros(len(v))
    for k, e in eixos.items():
        rgba = vistas[k]; H, W = rgba.shape[:2]
        px, py, z = projetar(v, e, caixas[k])
        ix, iy = np.clip(px.astype(int), 0, W - 1), np.clip(py.astype(int), 0, H - 1)
        # z-buffer numa grade grossa: vértice visível se está perto do mais próximo da câmera
        n = 160; cx, cy, lado = caixas[k]
        gx = np.clip(((px - cx) / lado + 0.5) * (n - 1), 0, n - 1).astype(int)
        gy = np.clip(((py - cy) / lado + 0.5) * (n - 1), 0, n - 1).astype(int)
        zb = np.full((n, n), -np.inf); np.maximum.at(zb, (gy, gx), z)
        vis = z >= zb[gy, gx] - 0.03 * np.ptp(z)
        olha = np.clip(nrm @ np.array(EIXOS[e][0], float), 0, 1)
        w = vis * (olha ** 3) * (rgba[iy, ix, 3] > 127) * pesos_vista.get(k, 1.0)
        soma += rgba[iy, ix, :3] * w[:, None]; peso += w
    cor = np.zeros((len(v), 3))
    ok = peso > 1e-4
    cor[ok] = soma[ok] / peso[ok, None]
    if (~ok).any() and ok.any():  # sem vista: copia do vizinho colorido mais próximo
        from scipy.spatial import cKDTree
        _, j = cKDTree(v[ok]).query(v[~ok])
        cor[~ok] = cor[ok][j]
    # o glTF guarda COLOR_0 em espaço linear: converte do sRGB da imagem (senão tudo sai desbotado)
    c = cor / 255
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    malha.metadata['cor_srgb'] = cor
    malha.metadata['_proj'] = (vistas, eixos, caixas, pesos_vista)
    malha.visual.vertex_colors = np.c_[np.round(lin * 255), np.full(len(v), 255)].astype(np.uint8)
    return {'eixos': eixos, 'iou_silhueta': notas, 'vistas': list(eixos), 'cobertura': round(float(ok.mean()), 3)}


def assar_textura(malha, res=2048):
    """Textura de verdade: abre UV (xatlas), e cada texel busca a cor nas vistas onde aparece.
    Visibilidade por vista com mapa de triângulos (pintor), peso pelo ângulo; quando as vistas
    discordam no brilho, a mais escura vence (reflexo pintado na ilustração muda com a vista)."""
    import numpy as np, trimesh, xatlas
    from PIL import Image, ImageDraw
    from scipy import ndimage
    vistas, eixos, caixas, pesos_vista = malha.metadata['_proj']
    v = np.asarray(malha.vertices, float); f = np.asarray(malha.faces)
    vmap, f2, uv = xatlas.parametrize(v.astype(np.float32), f.astype(np.uint32))
    v2, n2 = v[vmap], np.asarray(malha.vertex_normals)[vmap]
    # 1) qual triângulo cobre cada texel (y da imagem para baixo; UV do glTF exportado pelo trimesh vira)
    P = np.c_[uv[:, 0] * res, (1 - uv[:, 1]) * res]
    tri = Image.new('I', (res, res), -1); d = ImageDraw.Draw(tri)
    for t, (a, b, c) in enumerate(f2):
        d.polygon([tuple(P[a]), tuple(P[b]), tuple(P[c])], fill=t, outline=t)
    ids = np.asarray(tri, dtype=np.int64)
    ty, tx = np.nonzero(ids >= 0); t = ids[ty, tx]
    # baricêntricas do centro do texel
    A, B, C = P[f2[t, 0]], P[f2[t, 1]], P[f2[t, 2]]
    q = np.c_[tx + 0.5, ty + 0.5]
    v0, v1, vq = B - A, C - A, q - A
    den = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]; den[np.abs(den) < 1e-12] = 1e-12
    l1 = (vq[:, 0] * v1[:, 1] - v1[:, 0] * vq[:, 1]) / den
    l2 = (v0[:, 0] * vq[:, 1] - vq[:, 0] * v0[:, 1]) / den
    bc = np.clip(np.c_[1 - l1 - l2, l1, l2], 0, 1); bc /= bc.sum(1, keepdims=True)
    pos = np.einsum('ni,nij->nj', bc, v2[f2[t]])
    nor = np.einsum('ni,nij->nj', bc, n2[f2[t]]); nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    # 2) cor de cada vista onde o texel aparece
    cols, ws = [], []
    for k, e in eixos.items():
        rgba = vistas[k]; H, W = rgba.shape[:2]
        fx, fy, fz = projetar(v2, e, caixas[k], ref=v)
        prof = Image.new('I', (W, H), -1); dd = ImageDraw.Draw(prof)
        zf = fz[f2].mean(1)
        for i in np.argsort(zf):  # do fundo para a frente: fica o mais perto da câmera
            a, b, c = f2[i]
            dd.polygon([(fx[a], fy[a]), (fx[b], fy[b]), (fx[c], fy[c])], fill=int(i))
        vis_id = np.asarray(prof, dtype=np.int64)
        px, py, pz = projetar(pos, e, caixas[k], ref=v)
        ix, iy = np.clip(px.astype(int), 0, W - 1), np.clip(py.astype(int), 0, H - 1)
        frente_id = vis_id[iy, ix]
        zvis = np.where(frente_id >= 0, zf[np.maximum(frente_id, 0)], -np.inf)
        visivel = (pz >= zvis - 0.012 * np.ptp(fz)) & (rgba[iy, ix, 3] > 160)
        olha = np.clip(nor @ np.array(EIXOS[e][0], float), 0, 1)
        w = visivel * olha ** 4 * pesos_vista.get(k, 1.0)
        cols.append(rgba[iy, ix, :3].astype(float)); ws.append(w)
    cols, ws = np.stack(cols), np.stack(ws)  # (vistas, texels, 3), (vistas, texels)
    lum = cols @ np.array([0.2126, 0.7152, 0.0722])
    lmin = np.where(ws > 0.05 * ws.max(0, keepdims=True), lum, np.inf).min(0)
    ws = ws * np.exp(-np.clip(lum - lmin, 0, None) / 28.0)
    tot = ws.sum(0)
    cor = (cols * ws[..., None]).sum(0) / np.maximum(tot, 1e-9)[:, None]
    # onde nenhuma vista real olha de frente, copiar o pixel mais próximo vira camuflagem (traseira
    # sem referência). Em vez disso: paleta de k tons tirada só do que foi visto, rótulo por face
    # espalhado pela malha a partir das faces vistas, e a cor lisa do tom entra na proporção da
    # falta de confiança. Hard surface fica com painéis limpos; o que foi visto fica como na imagem.
    sem = tot < 1e-4
    conf = np.clip((tot - 0.04) / 0.3, 0, 1); conf = conf * conf * (3 - 2 * conf)
    nf = len(f2)
    fconf = np.bincount(t, conf, nf) / np.maximum(np.bincount(t, None, nf), 1)
    fcor = np.stack([np.bincount(t, cor[:, c] * conf, nf) for c in range(3)], 1) / np.maximum(np.bincount(t, conf, nf), 1e-9)[:, None]
    from scipy.cluster.vq import kmeans2
    vistas_f = fconf > 0.5
    if vistas_f.sum() >= 50:
        centros, _ = kmeans2(fcor[vistas_f] / 255.0, 4, minit='++', seed=7)
        centros = centros * 255.0
        rot = np.full(nf, -1)
        rot[vistas_f] = np.argmin(((fcor[vistas_f, None, :] - centros[None]) ** 2).sum(-1), 1)
        # mediana (média de vermelho com branco dá rosa) e tons de destaque (saturados) não se espalham:
        # luz vermelha em painel visto não vira traseira vermelha
        for k in range(4):
            if (rot == k).any():
                centros[k] = np.median(fcor[rot == k], 0)
        sat = (centros.max(1) - centros.min(1)) / np.maximum(centros.max(1), 1)
        destaque = sat > 0.35
        if destaque.all():
            destaque[:] = False
        adj = trimesh.Trimesh(v2, f2, process=False).face_adjacency
        for _ in range(400):  # espalha rótulos pelas faces vizinhas até cobrir tudo
            falta = rot < 0
            if not falta.any():
                break
            votos = np.zeros((nf, 4))
            for x, y in ((0, 1), (1, 0)):
                ok = (rot[adj[:, y]] >= 0) & ~destaque[np.maximum(rot[adj[:, y]], 0)]
                np.add.at(votos, (adj[ok, x], rot[adj[ok, y]]), 1)
            pega = falta & (votos.sum(1) > 0)
            if not pega.any():
                break
            rot[pega] = votos[pega].argmax(1)
        cont = np.bincount(rot[rot >= 0], minlength=4).astype(float); cont[destaque] = -1
        rot[rot < 0] = cont.argmax()
        # limpa salpicos só nas faces de pouca confiança
        for _ in range(4):
            votos = np.zeros((nf, 4)); votos[np.arange(nf), rot] += 1.5
            np.add.at(votos, (adj[:, 0], rot[adj[:, 1]]), 1); np.add.at(votos, (adj[:, 1], rot[adj[:, 0]]), 1)
            rot = np.where(fconf < 0.5, votos.argmax(1), rot)
        liso = centros[rot[t]]
    else:
        cv = np.asarray(malha.metadata['cor_srgb'], float)[vmap]
        liso = np.einsum('ni,nij->nj', bc, cv[f2[t]])
    cor = np.where(sem[:, None], liso, conf[:, None] * cor + (1 - conf[:, None]) * liso)
    img = np.zeros((res, res, 3), float); img[ty, tx] = cor
    # 3) estende as bordas das ilhas de UV (sem costura escura no mipmap)
    vazio = ids < 0
    _, (iy2, ix2) = ndimage.distance_transform_edt(vazio, return_indices=True)
    img = img[iy2, ix2]
    textura = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    mat = trimesh.visual.material.PBRMaterial(baseColorTexture=textura, roughnessFactor=0.72, metallicFactor=0.05)
    nova = trimesh.Trimesh(v2, f2, process=False, visual=trimesh.visual.TextureVisuals(uv=uv, material=mat))
    return nova, textura, {'textura': f'{res}x{res}', 'texels_com_vista': round(float(1 - sem.mean()), 3), 'texels_confiaveis': round(float((conf > 0.5).mean()), 3)}


def separar_partes(malha, k, alvo=None):
    """Agrupa as cores em k tons e divide a malha por tom: cada parte vira um material
    trocável no app (metal branco, carbono, luz vermelha...)."""
    import numpy as np, trimesh
    from scipy.cluster.vq import kmeans2
    cv = np.asarray(malha.metadata.get('cor_srgb', np.asarray(malha.visual.vertex_colors)[:, :3]), float) / 255
    cf = cv[malha.faces].mean(1)
    np.random.seed(7)
    centros, rot = kmeans2(cf, k, minit='++', seed=7)
    # suaviza: cada face fica com o rótulo mais comum entre ela e as vizinhas (tira salpicos)
    viz = malha.face_adjacency
    for _ in range(3):
        votos = np.zeros((len(cf), k)); votos[np.arange(len(cf)), rot] += 1.5
        np.add.at(votos, (viz[:, 0], rot[viz[:, 1]]), 1); np.add.at(votos, (viz[:, 1], rot[viz[:, 0]]), 1)
        rot = votos.argmax(1)
    cena, partes = trimesh.Scene(), []
    ordem = np.argsort([-(rot == i).sum() for i in range(k)])
    for n, i in enumerate(ordem):
        f = np.nonzero(rot == i)[0]
        if not len(f):
            continue
        sub = (alvo if alvo is not None else malha).submesh([f], append=True)
        nome = f'parte_{n}'
        cena.add_geometry(sub, node_name=nome, geom_name=nome)
        c = (np.clip(centros[i], 0, 1) * 255).astype(int)
        partes.append({'nome': nome, 'cor': '#%02x%02x%02x' % tuple(c), 'faces': int(len(f))})
    return cena, partes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--imagem', required=True)
    ap.add_argument('--esquerda'); ap.add_argument('--costas'); ap.add_argument('--direita')
    ap.add_argument('--partes', type=int, default=0)
    ap.add_argument('--textura', type=int, default=2048, help='lado da textura assada; 0 = só cor nos vértices')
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

    diga(fase='preparando as imagens', progresso=0.03)
    from PIL import Image
    caminhos = {'frente': a.imagem, 'esquerda': a.esquerda, 'costas': a.costas, 'direita': a.direita}
    vistas = {}
    for k, c in caminhos.items():
        if not c:
            continue
        img = Image.open(c)
        tem_alfa = img.mode == 'RGBA' and img.getchannel('A').getextrema()[0] < 250
        img = img.convert('RGBA')
        if max(img.size) < 768:  # recorte pequeno de ficha: amplia (menos serrilhado na textura)
            f_ = 768 / max(img.size); img = img.resize((round(img.width * f_), round(img.height * f_)), Image.LANCZOS)
        if not a.sem_remover_fundo and not tem_alfa:
            diga(fase=f'removendo o fundo ({k})', progresso=0.06)
            from hy3dgen.rembg import BackgroundRemover
            img = BackgroundRemover()(img.convert('RGB'))
        img = so_objeto_principal(img)
        img.save(os.path.join(a.saida, 'entrada-sem-fundo.png' if k == 'frente' else f'{k}-sem-fundo.png'))
        vistas[k] = img
    multi = len(vistas) > 1

    diga(fase='carregando o modelo na placa', progresso=0.12)
    import torch
    from hy3dgen.shapegen import (DegenerateFaceRemover, FaceReducer, FloaterRemover,
                                  Hunyuan3DDiTFlowMatchingPipeline)
    torch.cuda.reset_peak_memory_stats()
    if multi:
        motor = 'Hunyuan3D-2mv turbo (FlashVDM)'
        pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
            'tencent/Hunyuan3D-2mv', subfolder='hunyuan3d-dit-v2-mv-turbo', use_safetensors=True, device='cuda')
        entrada = {{'frente': 'front', 'esquerda': 'left', 'costas': 'back', 'direita': 'right'}[k]: x for k, x in vistas.items()}
    else:
        motor = 'Hunyuan3D-2mini turbo (FlashVDM)'
        pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
            'tencent/Hunyuan3D-2mini', subfolder='hunyuan3d-dit-v2-mini-turbo', use_safetensors=True, device='cuda')
        entrada = vistas['frente']
    pipe.enable_flashvdm(mc_algo='mc')

    diga(fase='gerando a forma (difusão)', progresso=0.25)
    malha = pipe(image=entrada, num_inference_steps=a.passos, octree_resolution=a.octree, num_chunks=8000,
                 generator=torch.manual_seed(a.semente), output_type='trimesh')[0]
    pico = torch.cuda.max_memory_allocated() / 2**20
    del pipe
    torch.cuda.empty_cache()

    diga(fase='limpando a malha', progresso=0.8)
    malha = FloaterRemover()(malha)
    malha = DegenerateFaceRemover()(malha)
    if len(malha.faces) > a.faces:
        malha = FaceReducer()(malha, max_facenum=a.faces)

    # chão em y=0 e altura 1 (o app escala depois)
    import numpy as np
    v = np.asarray(malha.vertices)
    malha.vertices = (v - [(v[:, 0].min() + v[:, 0].max()) / 2, v[:, 1].min(), (v[:, 2].min() + v[:, 2].max()) / 2]) / max(np.ptp(v[:, 1]), 1e-6)

    info = {}
    if not a.sem_cor:
        diga(fase='projetando a cor das vistas', progresso=0.88)
        info = colorir(malha, vistas) or {}

    saida = malha
    if not a.sem_cor and 'eixos' in info and a.textura:
        diga(fase='assando a textura', progresso=0.91)
        saida, textura, extra = assar_textura(malha, a.textura)
        textura.save(os.path.join(a.saida, 'textura.png'))
        info.update(extra)
    if a.partes and not a.sem_cor and 'eixos' in info:
        diga(fase='separando as partes por cor', progresso=0.96)
        saida, info['partes'] = separar_partes(malha, a.partes, alvo=saida)

    for k in ('_proj', 'cor_srgb'):  # só uso interno, não vai para o arquivo
        malha.metadata.pop(k, None)
    glb = os.path.join(a.saida, f'{a.nome}.glb')
    saida.export(glb)
    b = malha.bounds
    meta = {
        'nome': a.nome, 'glb': f'{a.nome}.glb', 'entrada': 'entrada.png', 'entrada_sem_fundo': 'entrada-sem-fundo.png',
        'motor': motor, 'faces': int(len(malha.faces)), 'vertices': int(len(malha.vertices)),
        'caixa': [list(map(float, b[0])), list(map(float, b[1]))],
        'parametros': {'passos': a.passos, 'octree': a.octree, 'semente': a.semente, 'faces_max': a.faces, 'partes': a.partes},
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
