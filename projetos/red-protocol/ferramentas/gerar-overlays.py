# Overlays de VFX do RED PROTOCOL: imagens fixas (PNG com alfa) que o estágio de VFX estica no quadro
# (shot.vfx.overlay). Os dados vivos (rumo, altitude, gimbal, telemetria, REC) são desenhados pelo motor
# por cima (hud.tipo 'drone_recon'), alinhados às posições definidas aqui em LAYOUT.
# Uso: motores/venv/Scripts/python.exe projetos/red-protocol/ferramentas/gerar-overlays.py
import json, os
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'vfx', 'overlays')
os.makedirs(RAIZ, exist_ok=True)
W, H = 1080, 1920
COR = (214, 245, 255)
VERM = (255, 59, 59)

def fonte(px, negrito=False):
    for f in (['consolab.ttf', 'consola.ttf'] if negrito else ['consola.ttf']):
        try: return ImageFont.truetype(os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts', f), px)
        except OSError: pass
    return ImageFont.load_default()

# posições relativas (0..1) compartilhadas com o motor (web/js/motor/vfx.js, hud 'drone_recon')
LAYOUT = {
    'margem': 0.06,
    'fita_y': 0.095, 'fita_larg': 0.62,
    'alt_x': 0.085, 'gimbal_x': 0.915, 'escala_y0': 0.36, 'escala_y1': 0.64,
    'telemetria_y': 0.875, 'telemetria_cols': [0.17, 0.39, 0.61, 0.83],
    'rec_x': 0.80, 'rec_y': 0.035, 'tempo_x': 0.94,
}

def drone_recon():
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    a = lambda c, al: c + (al,)
    m = int(LAYOUT['margem'] * W)
    # faixa superior escurecida (legibilidade sobre céu claro)
    for y in range(0, 150):
        g.line([(0, y), (W, y)], fill=(0, 0, 0, int(110 * (1 - y / 150))))
    for y in range(H - 260, H):
        g.line([(0, y), (W, y)], fill=(0, 0, 0, int(120 * ((y - (H - 260)) / 260))))
    # barra de status
    f = fonte(26, True); fp = fonte(22)
    g.text((m, 52), 'HZ RECON-02', font=f, fill=a(COR, 235))
    g.text((m + 230, 55), 'P-GPS', font=fp, fill=a(COR, 200))
    # sinal (barras) e bateria
    bx = m + 340
    for i in range(5): g.rectangle([bx + i * 12, 78 - i * 5, bx + i * 12 + 7, 78], fill=a(COR, 220 if i < 4 else 70))
    g.text((bx + 70, 55), '18', font=fp, fill=a(COR, 200))
    bb = bx + 120
    g.rectangle([bb, 56, bb + 56, 80], outline=a(COR, 220), width=3); g.rectangle([bb + 57, 63, bb + 62, 73], fill=a(COR, 220))
    g.rectangle([bb + 5, 61, bb + 40, 75], fill=a(COR, 220)); g.text((bb + 72, 55), '74%', font=fp, fill=a(COR, 220))
    g.text((int(W * LAYOUT['rec_x']) - 150, 55), '4K 30', font=fp, fill=a(COR, 200))
    # cantos do quadro
    k = 70
    for x, y, sx, sy in [(m, 150, 1, 1), (W - m, 150, -1, 1), (m, H - 300, 1, -1), (W - m, H - 300, -1, -1)]:
        g.line([(x, y + k * sy), (x, y), (x + k * sx, y)], fill=a(COR, 200), width=4)
    # fita de rumo: base e entalhe central
    fy = int(LAYOUT['fita_y'] * H); fl = int(LAYOUT['fita_larg'] * W); cx = W // 2
    g.line([(cx - fl // 2, fy + 32), (cx + fl // 2, fy + 32)], fill=a(COR, 120), width=2)
    g.polygon([(cx, fy + 36), (cx - 10, fy + 52), (cx + 10, fy + 52)], fill=a(COR, 230))
    # réguas de altitude (esq.) e gimbal (dir.)
    y0, y1 = int(LAYOUT['escala_y0'] * H), int(LAYOUT['escala_y1'] * H)
    for nome, x, lado in [('ALT', int(LAYOUT['alt_x'] * W), 1), ('GIMBAL', int(LAYOUT['gimbal_x'] * W), -1)]:
        g.line([(x, y0), (x, y1)], fill=a(COR, 150), width=2)
        for i in range(0, 21):
            y = y0 + (y1 - y0) * i / 20
            g.line([(x, y), (x + lado * (18 if i % 5 == 0 else 9), y)], fill=a(COR, 150), width=2)
        tw = g.textlength(nome, font=fp)
        g.text((x - (0 if lado > 0 else tw), y0 - 40), nome, font=fp, fill=a(COR, 210))
    # retícula central fina e linhas do horizonte
    cy = H // 2; r = 34
    for (x0, y0_, x1, y1_) in [(cx - 3 * r, cy, cx - r, cy), (cx + r, cy, cx + 3 * r, cy), (cx, cy - 3 * r, cx, cy - r), (cx, cy + r, cx, cy + 3 * r)]:
        g.line([(x0, y0_), (x1, y1_)], fill=a(COR, 210), width=3)
    g.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=a(COR, 230))
    for s in (-1, 1): g.line([(cx + s * 160, cy), (cx + s * 260, cy)], fill=a(COR, 110), width=2)
    # painel de telemetria
    ty = int(LAYOUT['telemetria_y'] * H)
    g.rounded_rectangle([m, ty - 18, W - m, ty + 96], radius=14, fill=(8, 14, 20, 120), outline=a(COR, 90), width=2)
    for rot, x in zip(['H', 'D', 'H.S', 'V.S'], LAYOUT['telemetria_cols']):
        tw = g.textlength(rot, font=fp); g.text((int(x * W) - tw / 2, ty - 6), rot, font=fp, fill=a(COR, 170))
    g.text((m, H - 120), 'ZEZTZ // HAZE DRONE NET', font=fonte(20), fill=a(COR, 150))
    g.text((W - m - g.textlength('LINK 5.8G', font=fonte(20)), H - 120), 'LINK 5.8G', font=fonte(20), fill=a(COR, 150))
    return im

saidas = {'drone-recon.png': drone_recon()}
for nome, im in saidas.items():
    im.save(os.path.join(RAIZ, nome))
with open(os.path.join(RAIZ, 'overlays.json'), 'w', encoding='utf-8') as f:
    json.dump({'drone-recon.png': {'descricao': 'HUD de drone de reconhecimento (SH010, SH020): status, cantos, fita de rumo, réguas de altitude e gimbal, retícula, painel de telemetria. Dados vivos: hud.tipo drone_recon', 'tamanho': [W, H], 'layout': LAYOUT}}, f, ensure_ascii=False, indent=1)
print('overlays:', ', '.join(saidas))
