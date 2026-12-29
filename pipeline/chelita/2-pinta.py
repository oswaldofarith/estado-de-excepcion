# 2) retoques sobre lo que trae Tripo, que ya es fiel a la lámina: ojos cafés (salían grises), la esfera del reloj con sus marcas y
#    agujas, y todo en una textura de 1024×1536: el cuerpo arriba, la cara abajo a la izquierda y el reloj a su derecha → chelita.webp
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
L = np.array([.3, .59, .11]); lee = lambda f: np.asarray(Image.open(f)).astype(np.float32)
sua = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def rellena(a, mk):  # extiende el color hacia afuera del recorte, para que no se cuele el fondo en las orillas
    im = Image.fromarray(np.clip(a, 0, 255).astype('uint8')); m = Image.fromarray((mk * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)); o = np.asarray(im).astype(np.float32); ok = np.asarray(m) > 127
    pm = Image.fromarray((o * ok[..., None]).astype('uint8')); hecho = ok.copy()
    for r in (2, 5, 12, 30, 80):
        n = np.asarray(pm.filter(ImageFilter.GaussianBlur(r))).astype(np.float32); d = np.asarray(Image.fromarray((ok * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
        q = ~hecho & (d > .06); o[q] = np.clip(n[q] / d[q][:, None], 0, 255); hecho |= q
    return o
# ---- la cara: el iris pasa a café y lo blanco del ojo pierde el azul
c = lee('carta-cara.ppm'); mk = lee('carta-cara-m.pgm') > 0; yy, xx = np.mgrid[0:1024, 0:1024].astype(np.float32)
niv = [0, 18, 70, 120, 175, 235, 255]; caf = np.array([[8, 5, 4], [20, 12, 9], [84, 52, 30], [128, 86, 54], [176, 150, 128], [232, 221, 208], [250, 244, 236]], np.float32)
for cx, cy in ((302, 412), (742, 412)):
    d = np.hypot((xx - cx) / 105, (yy - cy) / 48); w = (1 - sua(d, .82, 1.05)) * sua(26 - (c[..., 0] - c[..., 2]), 0, 16); l = c @ L
    n = np.stack([np.interp(l, niv, caf[:, k]) for k in range(3)], -1); c = c + (n - c) * w[..., None]
    b = np.clip((7.5 - np.hypot(xx - cx - 14, yy - cy + 14)) / 3, 0, 1) * .9; c = c + (np.array([255, 250, 242.]) - c) * b[..., None]
c = rellena(c, mk)
# huecos de la nariz: venían rotos en pedacitos; se difuminan y se pintan de nuevo, suaves
bl = np.asarray(Image.fromarray(np.clip(c, 0, 255).astype('uint8')).filter(ImageFilter.MedianFilter(25)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32)
for x0, x1, y0, y1 in ((358, 488, 596, 640), (548, 676, 580, 642)):
    d = np.hypot((xx - (x0 + x1) / 2) / ((x1 - x0) / 2), (yy - (y0 + y1) / 2) / ((y1 - y0) / 2)); c = c + (bl - c) * (1 - sua(d, .85, 1.15))[..., None]
for cx in (424, 612): d = np.hypot((xx - cx) / 40, (yy - 622) / 11); c = c + (np.array([84, 46, 34.]) - c) * ((1 - sua(d, .3, 1.15)) * .72)[..., None]
cara = Image.fromarray(np.clip(c, 0, 255).astype('uint8')); cara.save('cara.png')
# ---- el reloj: esfera marfil con marcas y agujas (en el cuadro se ve como en un espejo)
r = Image.fromarray(np.clip(rellena(lee('carta-reloj.ppm'), lee('carta-reloj-m.pgm') > 0), 0, 255).astype('uint8')); S = 2; g = r.resize((1024 * S, 565 * S), Image.LANCZOS); d = ImageDraw.Draw(g); X, Y, A, B = 565, 286, 122, 114
P = lambda a, k: ((X - np.sin(a) * A * k) * S, (Y - np.cos(a) * B * k) * S); caja = lambda k: [(X - A * k) * S, (Y - B * k) * S, (X + A * k) * S, (Y + B * k) * S]
d.ellipse(caja(1.02), fill=(150, 108, 40)); d.ellipse(caja(.96), fill=(238, 231, 214))
for k in range(12): a = k * np.pi / 6; d.line([P(a, .66 if k % 3 == 0 else .74), P(a, .88)], fill=(74, 58, 40), width=(13 if k % 3 == 0 else 7) * S)
for a, k, n in ((-1.03, .46, 13), (.98, .68, 9)): d.line([P(a, 0), P(a, k)], fill=(44, 34, 26), width=n * S)
d.ellipse(caja(.07), fill=(44, 34, 26)); r = g.resize((1024, 565), Image.LANCZOS)
# ---- todo junto
nit = lambda im, p: im.filter(ImageFilter.UnsharpMask(1, p, 2)); T = Image.new('RGB', (1024, 1536), (150, 118, 90))
cu = np.asarray(nit(Image.open('col.ppm').resize((1024, 1024), Image.LANCZOS), 70)).astype(np.float32); by, bx = np.mgrid[0:1024, 0:1024]
for x, y, q in ((63.5, 481, 5.5), (91, 886.5, 6.5)): w = 1 - sua(np.hypot(bx - x, by - y), q * .75, q * 1.25); cu += (np.array([207, 146, 111.]) - cu) * w[..., None]  # dos manchas negras en el cuello, junto a la blusa
T.paste(Image.fromarray(np.clip(cu, 0, 255).astype('uint8')), (0, 0)); T.paste(nit(cara.resize((512, 512), Image.LANCZOS), 60), (0, 1024)); T.paste(nit(r.resize((256, 141), Image.LANCZOS), 40), (512, 1024))
T.save('chelita.webp', quality=int(sys.argv[1]) if len(sys.argv) > 1 else 82, method=6); T.save('atlas.png'); T.save('atlas.ppm')
