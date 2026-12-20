# Mocap por vídeo (local): MediaPipe Pose Landmarker (Apache 2.0, modelo heavy em motores/pesos/mediapipe).
# Vídeo de referência → pose 3D em metros por quadro (33 pontos, origem no quadril) → JSON que o
# procedural `mocap` do app aplica no rig. Também gera uma folha de contato com o esqueleto desenhado,
# para auditoria (conferir se a detecção pegou a pessoa certa antes de usar).
#
# Uso: motores/venv/Scripts/python.exe ferramentas/mocap/extrair_pose.py VIDEO SAIDA.json [--de S] [--ate S] [--fps 30] [--suavizar 5]
import argparse, json, os, sys
import cv2, numpy as np
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MODELO = os.path.join(RAIZ, 'motores', 'pesos', 'mediapipe', 'pose_landmarker_heavy.task')
# nomes dos 33 pontos do MediaPipe (só os que o rig usa têm nome; o resto fica no vetor)
NOMES = {0: 'nariz', 7: 'orelha_esq', 8: 'orelha_dir', 11: 'ombro_esq', 12: 'ombro_dir', 13: 'cotovelo_esq', 14: 'cotovelo_dir',
         15: 'pulso_esq', 16: 'pulso_dir', 19: 'indicador_esq', 20: 'indicador_dir', 23: 'quadril_esq', 24: 'quadril_dir',
         25: 'joelho_esq', 26: 'joelho_dir', 27: 'tornozelo_esq', 28: 'tornozelo_dir', 31: 'pe_esq', 32: 'pe_dir'}
LIGACOES = [(11, 12), (11, 13), (13, 15), (12, 14), (14, 16), (11, 23), (12, 24), (23, 24), (23, 25), (25, 27), (24, 26), (26, 28), (27, 31), (28, 32), (0, 7), (0, 8)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('video'); ap.add_argument('saida')
    ap.add_argument('--de', type=float, default=0); ap.add_argument('--ate', type=float, default=1e9)
    ap.add_argument('--fps', type=float, default=30); ap.add_argument('--suavizar', type=int, default=5)
    a = ap.parse_args()
    if a.video.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')):
        return foto(a)
    cap = cv2.VideoCapture(a.video)
    fps_v = cap.get(cv2.CAP_PROP_FPS) or 30
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    opc = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=MODELO), running_mode=vision.RunningMode.VIDEO, num_poses=1,
                                       min_pose_detection_confidence=0.5, min_tracking_confidence=0.5)
    det = vision.PoseLandmarker.create_from_options(opc)
    passo = max(1, round(fps_v / a.fps))
    quadros, imgs = [], []
    i = 0
    while True:
        ok, img = cap.read()
        if not ok: break
        t = i / fps_v; i += 1
        if t < a.de or t > a.ate or (i - 1) % passo: continue
        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        r = det.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), int(t * 1000))
        if not r.pose_world_landmarks:
            quadros.append({'t': round(t - a.de, 4), 'ok': False}); continue
        w = r.pose_world_landmarks[0]; n = r.pose_landmarks[0]
        # MediaPipe: x para a direita da imagem, y para baixo, z para longe da câmera. Saída: y para cima.
        pts = [[round(p.x, 4), round(-p.y, 4), round(-p.z, 4)] for p in w]
        vis = [round(p.visibility, 3) for p in w]
        quadros.append({'t': round(t - a.de, 4), 'ok': True, 'p': pts, 'v': vis, 'img': [[round(p.x, 4), round(p.y, 4)] for p in n]})
        if len(imgs) < 400: imgs.append((t, img, n))
    cap.release()
    # suavização (média móvel centrada) nos pontos 3D: tira o tremor da detecção sem atrasar o movimento
    k = a.suavizar
    if k > 1:
        boas = [q for q in quadros if q['ok']]
        arr = np.array([q['p'] for q in boas])
        sm = arr.copy()
        for j in range(len(arr)):
            lo, hi = max(0, j - k // 2), min(len(arr), j + k // 2 + 1)
            sm[j] = arr[lo:hi].mean(axis=0)
        for q, s in zip(boas, sm): q['p'] = np.round(s, 4).tolist()
    doc = {'fonte': os.path.basename(a.video), 'fps': a.fps, 'de_s': a.de, 'quadros_video': total, 'fps_video': fps_v,
           'pontos': NOMES, 'eixos': 'x direita da imagem, y para cima, z para a câmera; metros; origem entre os quadris',
           'detectados': sum(q['ok'] for q in quadros), 'total': len(quadros), 'quadros': quadros}
    os.makedirs(os.path.dirname(os.path.abspath(a.saida)), exist_ok=True)
    with open(a.saida, 'w', encoding='utf-8') as f: json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    # folha de contato: 8 quadros espalhados, com o esqueleto
    if imgs:
        sel = [imgs[round(j * (len(imgs) - 1) / 7)] for j in range(8)] if len(imgs) >= 8 else imgs
        tiles = []
        for t, img, n in sel:
            h, w_ = img.shape[:2]; im = img.copy()
            for x0, x1 in LIGACOES: cv2.line(im, (int(n[x0].x * w_), int(n[x0].y * h)), (int(n[x1].x * w_), int(n[x1].y * h)), (40, 255, 120), max(2, w_ // 300))
            cv2.putText(im, f'{t - a.de:.2f}s', (10, 40), cv2.FONT_HERSHEY_SIMPLEX, max(1, w_ / 900), (255, 255, 255), 2)
            esc = 360 / h; tiles.append(cv2.resize(im, (int(w_ * esc), 360)))
        cv2.imwrite(os.path.splitext(a.saida)[0] + '-folha.jpg', np.hstack(tiles), [cv2.IMWRITE_JPEG_QUALITY, 80])
    print(f"{doc['detectados']}/{doc['total']} quadros com pose: {a.saida}")



def foto(a):
    """Pose-chave a partir de uma foto (um quadro só, t = 0). Webp e afins passam pelo PIL."""
    from PIL import Image
    rgb = np.array(Image.open(a.video).convert('RGB'))
    det = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=MODELO), running_mode=vision.RunningMode.IMAGE, num_poses=1))
    r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
    if not r.pose_world_landmarks: print('nenhuma pessoa na foto'); return 1
    w = r.pose_world_landmarks[0]; n = r.pose_landmarks[0]
    q = {'t': 0, 'ok': True, 'p': [[round(p.x, 4), round(-p.y, 4), round(-p.z, 4)] for p in w], 'v': [round(p.visibility, 3) for p in w], 'img': [[round(p.x, 4), round(p.y, 4)] for p in n]}
    doc = {'fonte': os.path.basename(a.video), 'fps': a.fps, 'pontos': NOMES, 'eixos': 'x direita da imagem, y para cima, z para a câmera; metros; origem entre os quadris', 'detectados': 1, 'total': 1, 'quadros': [q]}
    with open(a.saida, 'w', encoding='utf-8') as f: json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    img = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR); h, w_ = img.shape[:2]
    for x0, x1 in LIGACOES: cv2.line(img, (int(n[x0].x * w_), int(n[x0].y * h)), (int(n[x1].x * w_), int(n[x1].y * h)), (40, 255, 120), max(2, w_ // 300))
    cv2.imwrite(os.path.splitext(a.saida)[0] + '-folha.jpg', cv2.resize(img, (int(w_ * 480 / h), 480)))
    print(f'pose da foto: {a.saida}')


if __name__ == '__main__':
    sys.exit(main())
