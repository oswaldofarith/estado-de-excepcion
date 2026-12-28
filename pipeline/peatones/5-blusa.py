# 5) Bajo el brazo de la indígena la blusa venía con manchas grises (Tripo no ve esa parte en la hoja): al correr se asomaban. Se pintan del blanco de la blusa.
# Uso: node uv.mjs → triángulos.json (por vértice: u, v, x, y, z, cuánto es brazo) y luego  python3 -I 5-blusa.py triángulos.json entrada.webp salida.webp
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
T = np.array(json.load(open(sys.argv[1]))).reshape(-1, 3, 6); A = np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float); W = A.shape[1]; c = T.mean(1)
s = (c[:, 3] > 1.05) & (c[:, 3] < 1.32) & (np.abs(c[:, 4]) > .12) & (c[:, 2] > -.13) & (c[:, 2] < .17) & (c[:, 5] < .75) # los costados, no el pecho bordado
m = Image.new('L', (W, W)); d = ImageDraw.Draw(m)
for t in T[s]: d.polygon([(p[0] * W, p[1] * W) for p in t], fill=255, outline=255)
M = np.asarray(m) > 0; mx, mn = A.max(2), A.min(2); g = M & (mx - mn < 34) & (mx < 222) & (mx > 62) # gris: ni chal, ni faja, ni trenza
G = Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.6))
w = np.asarray(G).astype(float)[..., None] / 255 * M[..., None] * np.clip((44 - (mx - mn)) / 14, 0, 1)[..., None]
o = A * (1 - w) + np.maximum(A, np.array([232, 232, 224.]) * (.86 + .14 * np.clip(mx[..., None] / 220, 0, 1))) * w
Image.fromarray(o.round().astype(np.uint8)).save(sys.argv[3], 'WEBP', quality=82, method=6)
