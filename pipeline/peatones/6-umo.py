# 6) Policía de la UMO: los letreros. Tripo los dejó casi bien, pero "MANTENIMIENTO DEL ORDEN", "ECUADOR" y el parche salieron ilegibles y a 1024 no
# caben: se recortan de las vistas limpias (y la franja del escudo, de la lámina de detalles) a una hoja aparte, umo-letras.webp, que el juego pega
# encima (src/umo3d.js), y también se pintan en la textura del cuerpo, que es la que se ve de lejos.
# Uso: python3 -I 6-umo.py 17-umo.glb carpeta-de-referencias/umo carpeta-de-trabajo carpeta-de-salida   (después de 0-texturas.py; necesita numpy y Pillow)
import sys, os, json, importlib.util
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
GLB, REF, TRA, SAL = sys.argv[1:5]
aqui = os.path.dirname(os.path.abspath(__file__)); sys.argv = [sys.argv[0], os.path.dirname(GLB)]
s = importlib.util.spec_from_file_location('zonas', os.path.join(aqui, '2-zonas.py')); Z = importlib.util.module_from_spec(s); s.loader.exec_module(Z); Z.F['umo'] = '17'
V = {k: Image.open(f'{REF}/vistas-limpias/umo-{n}.png').convert('RGB') for k, n in dict(f='1-frente', i='2-izquierda', a='3-atras', d='4-derecha').items()}
V['h'] = Image.open(f'{REF}/originales/detalles.jpeg').convert('RGB')
W, H = 1024, 512
hoja = Image.new('RGBA', (W, H), (24, 24, 27, 255))
# nombre: vista, recorte ahí, sitio en la hoja [x, y, ancho, alto], cómo se recorta el borde
P = {
    'escudo': ('h', (706, 1093, 985, 1208), (4, 4, 504, 208), None),
    'pecho': ('f', (902, 551, 1148, 628), (516, 4, 432, 135), None),
    'espalda': ('a', (889, 524, 1145.7, 632.7), (4, 218, 460, 195), None),
    'policia': ('a', (934.3, 637.7, 1099.3, 682.7), (4, 420, 300, 82), None),
    'bandera': ('d', (933.5, 515, 1019.8, 581.5), (516, 146, 208, 160), 'bandera'),
    'parche': ('i', (1031, 509.6, 1107.6, 589), (732, 146, 176, 182), 'parche'),
    'casco': ('a', (972, 245, 1066, 280.5), (470, 336, 252, 95), 'letra'),
    'condor': ('d', (957, 268, 1005, 312), (732, 336, 160, 147), 'metal'),
}
MUESTRA = {'goma': (28, 28, 31), 'plastico': (40, 41, 45), 'metal': (96, 98, 104), 'claro': (196, 200, 206)} # colores lisos para el tolete, los mangos y el visor
for n, (v, c, (x, y, w, h), modo) in P.items():
    im = V[v].transform((w, h), Image.EXTENT, c, Image.BICUBIC).filter(ImageFilter.UnsharpMask(1.6, 70, 2))
    A = np.full((h, w), 255, np.uint8); L = np.asarray(im.convert('L')).astype(float)
    if modo in ('letra', 'metal'): # solo las letras o el escudo de metal: lo demás es el casco
        lo, hi = (78, 150) if modo == 'letra' else (62, 100); A = (np.clip((L - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)
    if modo == 'bandera':
        m = Image.new('L', (w * 4, h * 4), 0); q = lambda a: [(px * w * 4, py * h * 4) for px, py in a]
        cu = lambda a, b, alto: [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - alto * 4 * t * (1 - t)) for t in np.linspace(0, 1, 20)]
        ImageDraw.Draw(m).polygon(q(cu((.012, .10), (.985, .14), .10) + cu((.985, .985), (.03, .935), .115)), fill=255); A = np.asarray(m.resize((w, h), Image.LANCZOS))
    if modo == 'parche':
        d = ImageDraw.Draw(im); m = Image.new('L', (w, h), 0) # la leyenda de arriba, bien escrita
        F = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 88); R = 1.5 * w
        px = np.asarray(im).astype(float); X, Y = np.meshgrid(np.arange(w), np.arange(h)); ar = lambda y0: y0 + (X / w - .5) ** 2 * .30 * h
        z = (Y > ar(.055 * h)) & (Y < ar(.185 * h)) & (X > .13 * w) & (X < .87 * w); px[z] = (62, 70, 128); im = Image.fromarray(px.astype(np.uint8))
        t = 'ECUADOR'; an = [F.getlength(k) + 12 for k in t]; to = sum(an); k = .60 * w / to; p0 = -to / 2; im = im.convert('RGBA')
        for ch, a in zip(t, an):
            u = (p0 + a / 2) * k; p0 += a; g = Image.new('RGBA', (160, 160), (0, 0, 0, 0)); ImageDraw.Draw(g).text((80, 80), ch, font=F, fill=(226, 224, 212, 255), anchor='mm')
            l = int(160 * k); g = g.rotate(-np.degrees(np.arctan(2 * .30 * h * u / w / w)), Image.BICUBIC).resize((l, l), Image.LANCZOS)
            im.alpha_composite(g, (int(w / 2 + u - l / 2), int(.120 * h + (u / w) ** 2 * .30 * h - l / 2)))
        im = im.convert('RGB'); m = Image.new('L', (w * 4, h * 4), 0)
        ar2 = [(t, .115 - .40 * t * (1 - t)) for t in np.linspace(.015, .985, 24)]
        ImageDraw.Draw(m).polygon([(a * w * 4, b * h * 4) for a, b in ar2 + [(.975, .56), (.90, .74), (.72, .89), (.50, .985), (.28, .89), (.10, .74), (.025, .56)]], fill=255); A = np.asarray(m.resize((w, h), Image.LANCZOS))
    o = np.dstack([np.asarray(im), A])
    if modo: # el color sigue por debajo del borde, para que al achicarse no salga un halo
        b = o[..., 3] < 128; med = np.median(o[~b][:, :3], 0) if modo in ('letra', 'metal') else (22, 22, 26); o[b, :3] = med
    hoja.paste(Image.fromarray(o), (x, y))
D = ImageDraw.Draw(hoja)
for k, (n, c) in enumerate(MUESTRA.items()): D.rectangle((920 + (k % 2) * 48, 150 + (k // 2) * 48, 967 + (k % 2) * 48, 197 + (k // 2) * 48), fill=c + (255,))
# el color del juego (look.js) aplasta los negros: el uniforme se aclara un poco y sin el tinte morado, para que se le noten las piezas como en la lámina
def aclara(im):
    A = np.asarray(im).astype(np.float32); c = A[..., :3]; L = c @ np.array([.299, .587, .114], np.float32); k = np.clip((L - 20) / 90, 0, 1)[..., None]
    c = np.where((c.max(-1) - c.min(-1) < 34)[..., None], L[..., None] + (c - L[..., None]) * (.35 + .65 * k), c); A = A.copy(); A[..., :3] = 255 * (np.clip(c, 0, 255) / 255) ** (.72 + .20 * k); return Image.fromarray(np.clip(A, 0, 255).astype(np.uint8))
aclara(hoja).save(os.path.join(SAL, 'umo-letras.webp'), quality=88, method=6, alpha_quality=90); hoja.save(os.path.join(TRA, 'umo-letras.png'))
print('umo-letras.webp', os.path.getsize(os.path.join(SAL, 'umo-letras.webp')) // 1024, 'KB')
# dónde va cada uno en el cuerpo: lado al que mira, [a la derecha de quien mira: de, a], [alto: de, a] (alto del cuerpo 1, centrado). Igual que en src/umo3d.js
LUGAR = {'pecho': ('f', (-.0688, .0678), (.2228, .2632)), 'espalda': ('a', (-.0762, .0768), (.2197, .2803)), 'policia': ('a', (-.0486, .0442), (.1926, .2184)),
         'bandera': ('d', (-.0448, .0048), (.2442, .2787)), 'parche': ('i', (-.0021, .0427), (.2419, .2828)), 'casco': ('a', (-.0281, .0228), (.4187, .4372)), 'condor': ('d', (-.0360, .0078 - .0156), (.3996, .4235))}
EJE = {'f': (0, 1, 2, -1), 'a': (0, -1, 2, 1), 'd': (2, 1, 0, 1), 'i': (2, -1, 0, -1)} # eje que mira y su signo; eje de la derecha y su signo
pos, nor, uv, tri = Z.carga('umo'); G = 2048
col = np.asarray(Image.open(os.path.join(TRA, 'umo.ppm')).resize((G, G), Image.LANCZOS)).astype(np.float32).copy(); h = np.asarray(hoja).astype(np.float32); cen = pos[tri].mean(1)
for n, (l, (r0, r1), (y0, y1)) in LUGAR.items():
    a, sa, b, sb = EJE[l]; cx = cen[:, b] * sb; m = (cx > r0 - .02) & (cx < r1 + .02) & (cen[:, 1] > y0 - .02) & (cen[:, 1] < y1 + .02) & (nor[tri].mean(1)[:, a] * sa > .25) & (cen[:, a] * sa > .01)
    q, cov = Z.raster(uv * G, tri[m], np.hstack([pos, nor]), G, G); u = (q[..., b] * sb - r0) / (r1 - r0); v = (y1 - q[..., 1]) / (y1 - y0)
    x, y, w, al = P[n][2]; den = cov & (u > 0) & (u < 1) & (v > 0) & (v < 1); X = np.clip((x + u * w).astype(int), 0, W - 1); Y = np.clip((y + v * al).astype(int), 0, H - 1)
    if n in ('bandera', 'parche'): # lo que Tripo pintó por fuera del parche vuelve a ser manga
        c = col; sat = c.max(-1) - c.min(-1); fu = cov & (u > -.35) & (u < 1.35) & (v > -.12) & (v < 1.15) & (sat > 24); col[fu | den] = (27, 26, 31)
    k = (h[Y, X, 3:] / 255) * den[..., None]; col = col * (1 - k) + h[Y, X, :3] * k
im = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)
im.save(os.path.join(TRA, 'umo.ppm')); aclara(im).save(os.path.join(SAL, 'umo.webp'), quality=82, method=6); print('umo.webp', os.path.getsize(os.path.join(SAL, 'umo.webp')) // 1024, 'KB')
