"""Juntas do esqueleto por detecção de pose (MediaPipe, local) na vista frontal do próprio modelo.

    python juntas_por_pose.py frente.png altura saida.json

X e Y de cada junta saem da imagem (ombro, cotovelo, pulso, nós dos dedos, polegar, quadril, joelho,
tornozelo, calcanhar, ponta do pé). Z sai da malha: centro do corte do membro naquele ponto. A coluna fica
para trás do centro do tronco (como numa pessoa), em 3 segmentos. Simetriza esquerda/direita.
Grava também uma imagem de conferência (saida-conferencia.png) com o esqueleto sobre a vista.
"""
import json, os, sys
import numpy as np
import cv2
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
img_p, H, saida = sys.argv[1], float(sys.argv[2]), sys.argv[3]
G = np.load(img_p.rsplit('.', 1)[0] + '.vertices.npy')
img = cv2.imread(img_p); h, w = img.shape[:2]
esc = H * 1.1 / h  # metros por pixel (ortho_scale cobre a altura da imagem)

det = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=os.path.join(RAIZ, 'motores', 'pesos', 'mediapipe', 'pose_landmarker_heavy.task')),
    running_mode=vision.RunningMode.IMAGE, num_poses=1))
r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(img, cv2.COLOR_BGR2RGB)))
if not r.pose_landmarks:
    sys.exit('nenhuma pose detectada na vista frontal')
L = r.pose_landmarks[0]


def xy(i):
    """Ponto da imagem → (x, y) em metros. O personagem olha para a câmera: a esquerda DELE fica à direita da imagem."""
    return np.array([(L[i].x * w - w / 2) * esc, H / 2 + (h / 2 - L[i].y * h) * esc])


def z_do_corte(x, y, raio=0.035 * H / 1.8, fundo=0.5):
    """Z no ponto (x, y): corte da malha perto dali; `fundo` 0 = costas, 1 = frente, 0.5 = centro do membro."""
    m = (np.abs(G[:, 0] - x) < raio) & (np.abs(G[:, 1] - y) < raio)
    if m.sum() < 5:
        m = (np.abs(G[:, 0] - x) < raio * 2) & (np.abs(G[:, 1] - y) < raio * 2)
    if m.sum() < 5:
        return 0.0
    zs = G[m, 2]
    a, b = np.percentile(zs, 5), np.percentile(zs, 95)
    return float(a + (b - a) * fundo)


def j3(p, fundo=0.5):
    return np.array([p[0], p[1], z_do_corte(p[0], p[1], fundo=fundo)])


# MediaPipe: 11/12 ombro esq/dir, 13/14 cotovelo, 15/16 pulso, 17/18 mínimo, 19/20 indicador, 21/22 polegar,
# 23/24 quadril, 25/26 joelho, 27/28 tornozelo, 29/30 calcanhar, 31/32 ponta do pé, 7/8 orelhas
J = {}
for lado, o, c, p, mi, ind, pol, q, jo, t, ca, pe in (('esq', 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31), ('dir', 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32)):
    J[f'braco_{lado}'] = j3(xy(o))
    J[f'antebraco_{lado}'] = j3(xy(c))
    J[f'mao_{lado}'] = j3(xy(p))
    nos = (xy(mi) + xy(ind)) / 2
    J[f'dedos_{lado}'] = j3(nos)
    # ponta dos dedos: continua a mão pelo mesmo rumo até a borda da malha
    d = nos - xy(p); d /= max(np.linalg.norm(d), 1e-6)
    J[f'dedos_{lado}__ponta'] = j3(nos + d * 0.09 * H / 1.8)
    J[f'polegar_{lado}'] = j3(xy(p) + (xy(pol) - xy(p)) * 0.35)
    J[f'polegar_{lado}__ponta'] = j3(xy(pol))
    J[f'coxa_{lado}'] = j3(xy(q))
    J[f'canela_{lado}'] = j3(xy(jo))
    J[f'pe_{lado}'] = j3(xy(t))
    bola = xy(pe) + (xy(ca) - xy(pe)) * 0.25
    J[f'artelho_{lado}'] = np.array([bola[0], max(bola[1], 0.03 * H / 1.8), 0.0])
    J[f'artelho_{lado}__ponta'] = np.array([xy(pe)[0], 0.02 * H / 1.8, 0.0])
# pés: Z pela malha perto do chão (calcanhar atrás, ponta à frente)
for lado in ('esq', 'dir'):
    x = J[f'pe_{lado}'][0]
    m = (np.abs(G[:, 0] - x) < 0.05 * H / 1.8) & (G[:, 1] < 0.05 * H / 1.8)
    if m.sum() > 5:
        zmin, zmax = np.percentile(G[m, 2], 3), np.percentile(G[m, 2], 97)
        J[f'pe_{lado}'][2] = zmin + (zmax - zmin) * 0.25
        J[f'artelho_{lado}'][2] = zmin + (zmax - zmin) * 0.72
        J[f'artelho_{lado}__ponta'][2] = zmax

# coluna: do meio dos quadris ao meio dos ombros, para trás do centro do tronco (vértebras ficam nas costas)
qm = (J['coxa_esq'] + J['coxa_dir']) / 2; om = (J['braco_esq'] + J['braco_dir']) / 2
orelhas = (xy(7) + xy(8)) / 2
for nome, t, fundo in (('quadril', 0.0, 0.45), ('coluna', 0.3, 0.35), ('coluna2', 0.58, 0.32), ('peito', 0.82, 0.35)):
    y = qm[1] + (om[1] - qm[1]) * t
    J[nome] = np.array([0.0, y, z_do_corte(0.0, y, raio=0.06 * H / 1.8, fundo=fundo)])
y_pesc = om[1] + 0.03 * H / 1.8
J['pescoco'] = np.array([0.0, y_pesc, z_do_corte(0.0, y_pesc, fundo=0.4)])
y_cab = orelhas[1] - 0.045 * H / 1.8
J['cabeca'] = np.array([0.0, y_cab, z_do_corte(0.0, y_cab, fundo=0.45)])
J['cabeca__ponta'] = np.array([0.0, G[:, 1].max(), J['cabeca'][2]])
# clavícula: sai perto da base do pescoço, no nível do ombro
for lado, s in (('esq', 1), ('dir', -1)):
    J[f'ombro_{lado}'] = np.array([s * 0.02 * H / 1.8, J[f'braco_{lado}'][1] + 0.01 * H / 1.8, J['peito'][2] + 0.02 * H / 1.8])

# simetria: média dos lados (o personagem é simétrico e a detecção tem ruído)
for n in list(J):
    if '_esq' in n:
        d = n.replace('_esq', '_dir')
        x = (abs(J[n][0]) + abs(J[d][0])) / 2; y = (J[n][1] + J[d][1]) / 2; z = (J[n][2] + J[d][2]) / 2
        J[n] = np.array([x, y, z]); J[d] = np.array([-x, y, z])

doc = {'altura': H, 'origem': 'MediaPipe Pose na vista frontal + Z pelo corte da malha', 'juntas': {n: [round(float(v), 4) for v in p] for n, p in J.items()}}
json.dump(doc, open(saida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# conferência: juntas e ossos sobre a vista
def px(p):
    return int(w / 2 + p[0] / esc), int(h / 2 - (p[1] - H / 2) / esc)
PAIS = {'coluna': 'quadril', 'coluna2': 'coluna', 'peito': 'coluna2', 'pescoco': 'peito', 'cabeca': 'pescoco'}
for l in ('esq', 'dir'):
    PAIS.update({f'ombro_{l}': 'peito', f'braco_{l}': f'ombro_{l}', f'antebraco_{l}': f'braco_{l}', f'mao_{l}': f'antebraco_{l}', f'dedos_{l}': f'mao_{l}',
                 f'dedos_{l}__ponta': f'dedos_{l}', f'polegar_{l}': f'mao_{l}', f'polegar_{l}__ponta': f'polegar_{l}', f'coxa_{l}': 'quadril',
                 f'canela_{l}': f'coxa_{l}', f'pe_{l}': f'canela_{l}', f'artelho_{l}': f'pe_{l}', f'artelho_{l}__ponta': f'artelho_{l}'})
PAIS['cabeca__ponta'] = 'cabeca'
conf = img.copy()
for n, p in PAIS.items():
    cv2.line(conf, px(J[p]), px(J[n]), (255, 140, 40), 3)
for n, p in J.items():
    if '__ponta' not in n:
        cv2.circle(conf, px(p), 9, (40, 200, 255), -1)
cv2.imwrite(saida.rsplit('.', 1)[0] + '-conferencia.png', conf)
print('juntas:', len(J))
