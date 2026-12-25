"""Pone cada vista del modelo debajo de la misma vista de la hoja de referencia, a la misma escala
(de la coronilla a la suela), con las líneas guía horizontales de la hoja encima de las dos."""
TAG = __import__('sys').argv[4] if len(__import__('sys').argv) > 4 else 'x'
import sys, numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, '.')
from assemble import assemble
from render import render

REF = sys.argv[1]; OUT = sys.argv[2]
ref = Image.open(REF).convert('RGB'); s = ref.width / 2000
# recuadros de cada vista en la hoja (coordenadas a 2000 de ancho) y su coronilla y suela
boxes = {'front': (80, 160, 540, 1060), 'q': (610, 160, 1030, 1060), 'side': (1110, 160, 1370, 1060), 'back': (1470, 160, 1920, 1060)}
top_y, sole_y = 168, 1042
guides = [300, 325, 468, 610, 778]
o = assemble('/tmp/mh'); V, T, C, K = o['V'], o['T'], o['C'], o['K']
# pose en A como la hoja: los brazos se abren desde el hombro (solo para comparar; en el juego manda la animación)
from rig import IDX
Pk = o['d']['Pk']; I, Wt = o['I'], o['W']
ANG = float(sys.argv[3]) if len(sys.argv) > 3 else 0.26
V = V.copy(); Vn = np.zeros_like(V)
for s_, sg in (('L', 1), ('R', -1)):
    S = Pk[IDX['arm' + s_]]; a = sg * ANG
    R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    bones = [IDX[k + s_] for k in ('arm', 'fore', 'hand', 'fing', 'fing2', 'thumb')]
    wa = sum((I == b) * Wt for b in bones).sum(1)
    Vn += wa[:, None] * ((V - S) @ R.T + S - V)
V = V + Vn
top = V[:, 1].max(); bot = V[:, 1].min()
cols = []
for view, (x0, y0, x1, y1) in boxes.items():
    crop = ref.crop((int(x0 * s), int(y0 * s), int(x1 * s), int(y1 * s)))
    w, h = crop.size
    # misma escala: la figura ocupa de top_y a sole_y en la hoja
    px_per_m = (sole_y - top_y) * s / (top - bot)
    height = h / px_per_m
    cy = top - ((y0 + y1) / 2 - top_y) * s / px_per_m
    render(V, T, C, '/tmp/mh/cmp_%s_%s.png' % (view, TAG), view, size=(w, h), center=np.array([0, cy, 0]), height=height, K=K, UV=o['UV'], tex=o['tex'])
    mine = Image.open('/tmp/mh/cmp_%s_%s.png' % (view, TAG)).resize((w, h))
    col = Image.new('RGB', (w, 2 * h), (235, 235, 235)); col.paste(crop, (0, 0)); col.paste(mine, (0, h))
    d = ImageDraw.Draw(col)
    for g in guides:
        yy = (g - y0) * s
        d.line([(0, yy), (w, yy)], fill=(220, 60, 60), width=2); d.line([(0, yy + h), (w, yy + h)], fill=(220, 60, 60), width=2)
    cols.append(col)
W = sum(c.width for c in cols); out = Image.new('RGB', (W, cols[0].height), (235, 235, 235)); x = 0
for c in cols: out.paste(c, (x, 0)); x += c.width
out.thumbnail((2000, 2000)); out.save(OUT)
